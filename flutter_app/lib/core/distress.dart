// Distress button, the same as the website (distress.js): shares the person's LIVE location with their trusted person
// (emergency contact) and, if they choose, everyone in Family Sharing. Our own live map (distress.html): Firestore
// distress/{id} (a long random id = the secret in the link). The phone sends a new point when they move, or every
// minute. Stops by itself after 4 hours; stopping clears the trail and keeps only the last point, marked "stopped".
import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:battery_plus/battery_plus.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;
import 'package:url_launcher/url_launcher.dart';

import 'cloud.dart';
import 'data.dart';
import 'family.dart';
import 'kv.dart';
import 'native.dart';
import 'push.dart';
import 'remind.dart';

class Distress {
  Distress._();
  static const _key = 'nxDistress';
  static const hours = 4;

  /// The Distress state now (null = off). Screens listen to this.
  static final state = ValueNotifier<Map<String, dynamic>?>(_load());

  static Map<String, dynamic>? _load() {
    try {
      final s = KV.i.get(_key);
      return s == null ? null : (jsonDecode(s) as Map).cast<String, dynamic>();
    } catch (_) {
      return null;
    }
  }

  static void _save(Map<String, dynamic>? s) {
    KV.i.set(_key, s == null ? null : jsonEncode(s));
    state.value = s;
  }

  static bool get on {
    final s = state.value;
    return s != null && s['active'] == true && DateTime.now().millisecondsSinceEpoch < ((s['until'] as num?) ?? 0);
  }

  static String link(String id) => '$kServer/distress.html?id=$id';

  static String newId() => _newId();
  static String _newId() {
    const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    final r = Random.secure();
    return List.generate(24, (_) => a[r.nextInt(a.length)]).join();
  }

  /// The trusted person typed in the profile (else the caregiver).
  static ({String name, String phone}) contact() {
    final p = Data.profile();
    final trusted = '${p['trustedPhone'] ?? ''}'.trim();
    final care = '${p['caregiverPhone'] ?? ''}'.trim();
    final phone = trusted.isNotEmpty ? trusted : (care == 'Not provided' ? '' : care);
    var name = '${(trusted.isNotEmpty ? p['trustedName'] : p['caregiverName']) ?? ''}'.trim();
    if (name == 'Not provided') name = '';
    return (name: name, phone: phone.replaceAll(RegExp(r'[^+\d]'), ''));
  }

  static String myName() {
    final n = Data.firstName();
    return n.isEmpty ? 'Someone' : (n.length > 40 ? n.substring(0, 40) : n);
  }

  static String message(String id) => Data.L(
      '🆘 ${myName()} pressed the Distress button and may need help. See where they are right now (live map): ${link(id)}',
      '🆘 ${myName()} ഡിസ്ട്രസ് ബട്ടൺ അമർത്തി, സഹായം വേണ്ടിവന്നേക്കാം. ഇപ്പോൾ എവിടെയാണെന്ന് കാണുക (ലൈവ് മാപ്പ്): ${link(id)}');

  static DocumentReference<Map<String, dynamic>> _doc(String id) => FirebaseFirestore.instance.collection('distress').doc(id);

  static StreamSubscription<Position>? _sub;
  static Timer? _beat;
  static Position? _last;
  static int _sentAt = 0;
  static bool _sending = false;

  /// Throws 'signin' | 'denied' | 'off' | 'nofix'.
  static int _bat = -1;
  static Future<int> _battery() async {
    try {
      _bat = await Battery().batteryLevel;
    } catch (_) {}
    return _bat;
  }

  /// Blood group, age and allergies, for whoever comes to help (only if the person chose to show it).
  static String medLine() {
    final p = Data.profile(), out = <String>[];
    final bg = '${p['bloodGroup'] ?? ''}'.trim(), age = '${p['age'] ?? ''}'.trim(), al = '${p['allergies'] ?? ''}'.trim(), co = '${p['conditions'] ?? ''}'.trim();
    if (bg.isNotEmpty && bg != 'Not provided') out.add('Blood $bg');
    if (age.isNotEmpty) out.add('$age yrs');
    if (al.isNotEmpty && !RegExp(r'^(none|no|nil|not provided)$', caseSensitive: false).hasMatch(al)) out.add('Allergies: $al');
    if (co.isNotEmpty) out.add(co);
    final t = out.join(' · ');
    return t.length > 300 ? t.substring(0, 300) : t;
  }

  // ---------- No internet: SMS with the location (sent by the phone itself after asking once; else the SMS app opens) ----------
  static List<String> smsNumbers() {
    final p = Data.profile(), out = <String>[];
    for (final n in [p['trustedPhone'], p['caregiverPhone']]) {
      final d = '${n ?? ''}'.replaceAll(RegExp(r'[^+\d]'), '');
      if (d.length >= 6 && !out.contains(d)) out.add(d);
    }
    return out;
  }

  /// 'sent', 'opened' (SMS app open with the message ready) or 'nonumber'
  static Future<String> smsFallback() async {
    final nums = smsNumbers();
    if (nums.isEmpty) return 'nonumber';
    final p = _last;
    final where = p != null ? 'https://maps.google.com/?q=${_r(p.latitude)},${_r(p.longitude)} (±${p.accuracy.round()} m)' : Data.L('location not found', 'ലൊക്കേഷൻ കിട്ടിയില്ല');
    final text = Data.L('🆘 ${myName()} pressed the Distress button and needs help. No internet, so this came by SMS. Location: $where',
        '🆘 ${myName()} ഡിസ്ട്രസ് ബട്ടൺ അമർത്തി, സഹായം വേണം. ഇന്റർനെറ്റ് ഇല്ലാത്തതിനാൽ SMS ആയി അയച്ചു. ലൊക്കേഷൻ: $where');
    if (!await Native.smsAllowed()) await Native.askSms();
    if (await Native.sendSms(nums, text) == 'sent') return 'sent';
    try {
      await launchUrl(Uri.parse('sms:${nums.join(',')}?body=${Uri.encodeComponent(text)}'), mode: LaunchMode.externalApplication);
    } catch (_) {}
    return 'opened';
  }

  static Future<bool> _online() async {
    try {
      final r = await InternetAddress.lookup('firestore.googleapis.com').timeout(const Duration(seconds: 3));
      return r.isNotEmpty;
    } catch (_) {
      return false;
    }
  }

  /// Returns null normally; with no internet: the SMS result ('sent' / 'opened' / 'nonumber'). The live map then starts by
  /// itself when the internet is back (the saves wait on the phone).
  static Future<String?> start({required bool toContact, required bool toFamily, String? id, bool med = false}) async {
    final u = Cloud.i.user;
    if (u == null) throw 'signin';
    if (!await Geolocator.isLocationServiceEnabled()) throw 'off';
    var perm = await Geolocator.checkPermission();
    if (perm == LocationPermission.denied) perm = await Geolocator.requestPermission();
    if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) throw 'denied';
    final Position p;
    try {
      p = await _bestFix();
    } catch (_) {
      throw 'nofix';
    }
    _last = p;
    final did = id ?? _newId();
    final now = DateTime.now().millisecondsSinceEpoch;
    final until = now + hours * 3600000;
    final pt = {'a': _r(p.latitude), 'o': _r(p.longitude), 't': now};
    final online = await _online();
    var queued = !online;
    final save = _doc(did).set({
      'owner': u.uid, 'name': myName(), 'active': true, 'startedAt': FieldValue.serverTimestamp(), 'updatedAt': FieldValue.serverTimestamp(),
      'until': Timestamp.fromMillisecondsSinceEpoch(until),
      'lat': _r(p.latitude), 'lng': _r(p.longitude), 'acc': p.accuracy.round(), 'trail': [pt],
      'to': {'contact': toContact, 'family': toFamily},
      'bat': await _battery(),
      if (med && medLine().isNotEmpty) 'med': medLine(),
    });
    try {
      await save.timeout(Duration(seconds: online ? 12 : 2));
    } on TimeoutException {
      queued = true;     // kept on the phone; sent when the internet is back
    }
    _sentAt = now;
    _save({'id': did, 'active': true, 'startedAt': now, 'until': until, 'contact': toContact, 'family': toFamily, 'trail': [pt], 'sentAt': now});
    if (toFamily) {
      final sh = Family.share();
      if (sh != null) {
        try {
          await Family.update().timeout(const Duration(seconds: 8));
        } catch (_) {}
        Push.ask('distress', '${sh['id']}');
      }
    }
    _track();
    return queued ? await smsFallback() : null;
  }

  static double _r(double x) => double.parse(x.toStringAsFixed(6));

  static double _dist(double la1, double lo1, double la2, double lo2) => Geolocator.distanceBetween(la1, lo1, la2, lo2);

  static Future<void> _send() async {
    final s = state.value, p = _last;
    if (s == null || s['active'] != true || p == null || _sending) return;
    if (DateTime.now().millisecondsSinceEpoch > ((s['until'] as num?) ?? 0)) {
      await stop();
      return;
    }
    _sending = true;
    try {
      final trail = [for (final x in (s['trail'] as List? ?? [])) (x as Map).cast<String, dynamic>()];
      final last = trail.isEmpty ? null : trail.last;
      if (last == null || _dist((last['a'] as num).toDouble(), (last['o'] as num).toDouble(), p.latitude, p.longitude) > (p.accuracy / 2).clamp(5, 15)) {
        trail.add({'a': _r(p.latitude), 'o': _r(p.longitude), 't': DateTime.now().millisecondsSinceEpoch});
      }
      final keep = trail.length > 150 ? trail.sublist(trail.length - 150) : trail;
      await _doc('${s['id']}').update({'lat': _r(p.latitude), 'lng': _r(p.longitude), 'acc': p.accuracy.round(), 'spd': double.parse(p.speed.clamp(0, 99).toStringAsFixed(1)), 'hdg': p.heading.isFinite ? p.heading.round() : 0, 'bat': await _battery(), 'trail': keep, 'active': true, 'updatedAt': FieldValue.serverTimestamp()});
      _sentAt = DateTime.now().millisecondsSinceEpoch;
      _save({...s, 'trail': keep, 'sentAt': _sentAt});
    } catch (e) {
      debugPrint('[distress] send $e');
    }
    _sending = false;
  }

  /// The most accurate GPS settings; on Android a foreground service keeps it going with the app in the background.
  static LocationSettings _settings() {
    if (Platform.isAndroid) {
      return AndroidSettings(
        accuracy: LocationAccuracy.bestForNavigation,
        distanceFilter: 0,
        intervalDuration: const Duration(seconds: 4),
        forceLocationManager: false,
        foregroundNotificationConfig: ForegroundNotificationConfig(
          notificationTitle: Data.L('Distress: sharing your live location', 'ഡിസ്ട്രസ്: ലൈവ് ലൊക്കേഷൻ പങ്കിടുന്നു'),
          notificationText: Data.L('Your people can see where you are. Open Neutrix to stop.', 'നിങ്ങൾ എവിടെയാണെന്ന് അവർക്ക് കാണാം. നിർത്താൻ Neutrix തുറക്കുക.'),
          enableWakeLock: true,
          setOngoing: true,
        ),
      );
    }
    return const LocationSettings(accuracy: LocationAccuracy.bestForNavigation, distanceFilter: 0);
  }

  /// First fix: take readings for up to 8 seconds and keep the most accurate (stop early once within 20 m).
  static Future<Position> _bestFix() async {
    Position? best;
    final done = Completer<Position>();
    StreamSubscription<Position>? sub;
    Timer? t;
    void finish() {
      sub?.cancel();
      t?.cancel();
      if (!done.isCompleted) best != null ? done.complete(best) : done.completeError('nofix');
    }
    sub = Geolocator.getPositionStream(locationSettings: const LocationSettings(accuracy: LocationAccuracy.bestForNavigation, distanceFilter: 0)).listen((p) {
      if (best == null || p.accuracy < best!.accuracy) best = p;
      if (p.accuracy <= 20) finish();
    }, onError: (_) {});
    t = Timer(const Duration(seconds: 8), () async {
      if (best == null) {
        try {
          best = await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 20)));
        } catch (_) {}
      }
      finish();
    });
    return done.future;
  }

  /// Keep a fix only if it is good, or no better one came in the last 20 s (a bad indoor jump is ignored).
  static bool _better(Position n) {
    final o = _last;
    if (o == null) return true;
    final age = DateTime.now().difference(o.timestamp).inSeconds;
    if (n.accuracy <= 30) return true;
    if (n.accuracy <= o.accuracy * 1.5) return true;
    return age > 20;
  }

  /// People who opened the link and share their place back ("coming to you").
  static final helpers = ValueNotifier<List<({String name, double? km})>>([]);
  static StreamSubscription? _help;
  static void Function(String names)? onHelperJoined;
  static void _watchHelpers() {
    final s = state.value;
    if (s == null || _help != null) return;
    _help = _doc('${s['id']}').collection('helpers').snapshots().listen((q) {
      final now = DateTime.now().millisecondsSinceEpoch, list = <({String name, double? km})>[];
      for (final d in q.docs) {
        final h = d.data();
        final up = h['updatedAt'] is Timestamp ? (h['updatedAt'] as Timestamp).millisecondsSinceEpoch : now;
        if (h['lat'] is! num || now - up > 15 * 60000) continue;
        final p = _last;
        list.add((name: '${h['name'] ?? 'Someone'}', km: p == null ? null : _dist(p.latitude, p.longitude, (h['lat'] as num).toDouble(), (h['lng'] as num).toDouble()) / 1000));
      }
      final fresh = list.where((x) => !helpers.value.any((y) => y.name == x.name)).map((x) => x.name).toList();
      helpers.value = list;
      if (fresh.isNotEmpty) onHelperJoined?.call(fresh.join(', '));
    }, onError: (_) {});
  }

  static int? get accuracy => _last?.accuracy.round();

  static String helpText() {
    final l = helpers.value;
    if (l.isEmpty) return '';
    String d(double? k) => k == null ? '' : ' (${k < 1 ? '${(k * 1000).round()} m' : '${k.toStringAsFixed(1)} km'})';
    return '👥 ${l.map((h) => '${h.name}${d(h.km)}').join(', ')} ${Data.L(l.length > 1 ? 'are coming' : 'is coming', 'വരുന്നു')}';
  }

  static void _track() {
    if (_sub != null || !on) return;
    _watchHelpers();
    _sub = Geolocator.getPositionStream(locationSettings: _settings()).listen((p) {
      if (!_better(p)) return;
      final o = _last;
      final moved = o == null ? 999.0 : _dist(o.latitude, o.longitude, p.latitude, p.longitude);
      final sharper = o != null && p.accuracy < o.accuracy * .7;
      _last = p;
      final since = DateTime.now().millisecondsSinceEpoch - _sentAt;
      // moving: every ~4 s; better accuracy: at once; standing still: the 1-minute beat below
      if ((moved > (p.accuracy / 2).clamp(5, 25) && since > 3500) || (sharper && since > 2000)) _send();
    }, onError: (_) {});
    // even when they don't move: a fresh "updated" time every minute, so family know the phone is still on
    _beat = Timer.periodic(const Duration(seconds: 15), (_) async {
      if (DateTime.now().millisecondsSinceEpoch - _sentAt > 55000) {
        _last ??= await Geolocator.getLastKnownPosition();
        _send();
      }
      state.value = state.value == null ? null : {...state.value!};
    });
  }

  static Future<void> stop() async {
    final s = state.value;
    await _sub?.cancel();
    _sub = null;
    await _help?.cancel();
    _help = null;
    helpers.value = [];
    _beat?.cancel();
    _beat = null;
    if (s == null) return;
    _save(null);
    try {
      await _doc('${s['id']}').update({'active': false, 'trail': [], 'endedAt': FieldValue.serverTimestamp(), 'updatedAt': FieldValue.serverTimestamp()});
    } catch (e) {
      debugPrint('[distress] stop $e');
    }
    if (s['family'] == true) Family.update();
  }

  /// After the app opens again: carry on (or stop if 4 hours have passed).
  static void resume() {
    state.value = _load();
    final s = state.value;
    if (s == null) return;
    if (!on) {
      stop();
      return;
    }
    _sentAt = ((s['sentAt'] as num?) ?? 0).toInt();
    _track();
  }
  // ---------- Send to Neutrix users by email (others get a Gmail) ----------
  static Future<({List<String> found, List<String> other})> sendTo(String raw) async {
    final s = state.value, u = Cloud.i.user;
    final emails = raw.toLowerCase().split(RegExp(r'[\s,;]+')).map((e) => e.trim()).where((e) => RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(e)).toSet().take(10).toList();
    final found = <String>[], other = <String>[], uids = <String>[];
    if (s == null || u == null) return (found: found, other: emails);
    final db = FirebaseFirestore.instance;
    for (final e in emails) {
      try {
        final d = await db.collection('userByEmail').doc(e).get();
        final to = d.data()?['uid'];
        if (to is! String || to.isEmpty || to == u.uid) {
          other.add(e);
          continue;
        }
        await db.collection('inbox').doc(to).collection('items').add({'from': u.uid, 'name': myName(), 'kind': 'distress', 'dz': '${s['id']}', 'seen': false, 'at': FieldValue.serverTimestamp()});
        found.add('${d.data()?['name'] ?? e}');
        uids.add(to);
      } catch (_) {
        other.add(e);
      }
    }
    if (uids.isNotEmpty) {
      try {
        final t = await u.getIdToken();
        http.post(Uri.parse('$kServer/api/push/distress-to'),
            headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer $t'}, body: jsonEncode({'dz': '${s['id']}', 'to': uids})).catchError((_) => http.Response('', 0));
      } catch (_) {}
    }
    return (found: found, other: other);
  }

  // ---------- Distress sent to ME by email: alarm + a big alert in the app ----------
  static void Function(String name, String dz)? onIncoming;
  static StreamSubscription? _inbox;
  static String? _inboxUid;
  static void listen() {
    final u = Cloud.i.user;
    if (u == null || _inboxUid == u.uid) return;
    _inbox?.cancel();
    _inboxUid = u.uid;
    final email = (u.email ?? '').toLowerCase();
    final today = DateTime.now().toIso8601String().substring(0, 10);
    if (email.isNotEmpty && KV.i.get('nxEmailReg') != '$email$today') {
      FirebaseFirestore.instance.collection('userByEmail').doc(email).set({'uid': u.uid, 'name': myName(), 'at': FieldValue.serverTimestamp()}).then((_) => KV.i.set('nxEmailReg', '$email$today')).catchError((_) {});
    }
    _inbox = FirebaseFirestore.instance.collection('inbox').doc(u.uid).collection('items').where('seen', isEqualTo: false).snapshots().listen((q) {
      for (final ch in q.docChanges) {
        if (ch.type != DocumentChangeType.added) continue;
        final d = ch.doc.data() ?? {};
        final name = '${d['name'] ?? 'Someone'}', dz = '${d['dz'] ?? ''}';
        Remind.now('dzin|${ch.doc.id}', '🆘 ${Data.L('$name needs help (Distress)', '$name-ന് സഹായം വേണം')}',
            Data.L('Tap to see their live location.', 'ലൈവ് ലൊക്കേഷൻ കാണാൻ തൊടുക.'), where: 'page:distress.html?id=$dz', distress: true);
        onIncoming?.call(name, dz);
        ch.doc.reference.update({'seen': true}).catchError((_) {});
      }
    }, onError: (_) {});
  }
}
