// Distress button, the same as the website (distress.js): shares the person's LIVE location with their trusted person
// (emergency contact) and, if they choose, everyone in Family Sharing. Our own live map (distress.html): Firestore
// distress/{id} (a long random id = the secret in the link). The phone sends a new point when they move, or every
// minute. Stops by itself after 4 hours; stopping clears the trail and keeps only the last point, marked "stopped".
import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';

import 'cloud.dart';
import 'data.dart';
import 'family.dart';
import 'kv.dart';
import 'push.dart';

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
  static Future<void> start({required bool toContact, required bool toFamily}) async {
    final u = Cloud.i.user;
    if (u == null) throw 'signin';
    if (!await Geolocator.isLocationServiceEnabled()) throw 'off';
    var perm = await Geolocator.checkPermission();
    if (perm == LocationPermission.denied) perm = await Geolocator.requestPermission();
    if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) throw 'denied';
    final Position p;
    try {
      p = await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 25)));
    } catch (_) {
      throw 'nofix';
    }
    _last = p;
    final id = _newId();
    final now = DateTime.now().millisecondsSinceEpoch;
    final until = now + hours * 3600000;
    final pt = {'a': _r(p.latitude), 'o': _r(p.longitude), 't': now};
    await _doc(id).set({
      'owner': u.uid, 'name': myName(), 'active': true, 'startedAt': FieldValue.serverTimestamp(), 'updatedAt': FieldValue.serverTimestamp(),
      'until': Timestamp.fromMillisecondsSinceEpoch(until),
      'lat': _r(p.latitude), 'lng': _r(p.longitude), 'acc': p.accuracy.round(), 'trail': [pt],
      'to': {'contact': toContact, 'family': toFamily},
    });
    _sentAt = now;
    _save({'id': id, 'active': true, 'startedAt': now, 'until': until, 'contact': toContact, 'family': toFamily, 'trail': [pt], 'sentAt': now});
    if (toFamily) {
      final sh = Family.share();
      if (sh != null) {
        await Family.update();
        Push.ask('distress', '${sh['id']}');
      }
    }
    _track();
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
      if (last == null || _dist((last['a'] as num).toDouble(), (last['o'] as num).toDouble(), p.latitude, p.longitude) > 15) {
        trail.add({'a': _r(p.latitude), 'o': _r(p.longitude), 't': DateTime.now().millisecondsSinceEpoch});
      }
      final keep = trail.length > 80 ? trail.sublist(trail.length - 80) : trail;
      await _doc('${s['id']}').update({'lat': _r(p.latitude), 'lng': _r(p.longitude), 'acc': p.accuracy.round(), 'trail': keep, 'active': true, 'updatedAt': FieldValue.serverTimestamp()});
      _sentAt = DateTime.now().millisecondsSinceEpoch;
      _save({...s, 'trail': keep, 'sentAt': _sentAt});
    } catch (e) {
      debugPrint('[distress] send $e');
    }
    _sending = false;
  }

  static void _track() {
    if (_sub != null || !on) return;
    _sub = Geolocator.getPositionStream(locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, distanceFilter: 20)).listen((p) {
      _last = p;
      if (DateTime.now().millisecondsSinceEpoch - _sentAt > 8000) _send();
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
}
