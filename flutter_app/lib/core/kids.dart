// Parental controls in the phone app (the same rules as the website's nx-kids.js).
// An under-18 account (own profile's date of birth, or linked to a parent) gets the parent's choices from the server;
// every place that opens a feature asks Kids.allowPage / Kids.allowFeature first, and a blocked one shows
// "Your parent turned this off" instead. The choices are also given to the in-app web pages, and every request to the
// Neutrix server carries the sign-in so the server refuses switched-off features too. With monitoring on, the app sends
// the parent today's doses, the latest reading and recent symptoms (at most every 10 minutes).
import 'dart:convert';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;

import 'cloud.dart' show kServer;
import 'data.dart';
import 'kv.dart';

class Kids {
  static const kidPages = {
    'index.html', 'schedule.html', 'medplan.html', 'checkups.html', 'quest.html', 'tracking.html', 'emergency-card.html', 'distress.html',
    'injury.html', 'issues.html', 'profile.html', 'settings.html', 'parent.html', 'signin.html', 'care.html', 'exercise.html', 'report.html',
    'careflow.html', 'privacy.html', 'privacy-policy.html', 'home.html'
  };
  static const featureOf = {
    'briefing.html': 'doctor', 'summary.html': 'upload', 'foodcheck.html': 'food', 'refills.html': 'refills', 'trusted.html': 'sharing',
    'family.html': 'sharing', 'caregiver.html': 'sharing', 'body3d.html': 'body3d', 'doctor-card.html': 'doctor', 'improvements.html': 'upload',
    'progress.html': 'doctor'
  };

  static Map<String, dynamic>? get status {
    final s = KV.i.json('neutrixKidStatus');
    return s is Map ? Map<String, dynamic>.from(s) : null;
  }

  static int? ownerAge() {
    final p = KV.i.json('neutrix_hospital_profile');
    final dob = p is Map ? DateTime.tryParse('${p['dob'] ?? ''}') : null;
    if (dob == null) return null;
    final n = DateTime.now();
    var a = n.year - dob.year;
    if (n.month < dob.month || (n.month == dob.month && n.day < dob.day)) a--;
    return a;
  }

  static bool get linked => status?['linked'] == true;

  /// A phone that a child's account used remembers it (this phone only): another account here stays locked until the
  /// child's parent allows it, so signing out or making a new account doesn't escape the lock.
  static Map<String, dynamic>? get device {
    final d = KV.i.json('neutrixDeviceKid');
    return d is Map ? Map<String, dynamic>.from(d) : null;
  }

  static bool get otherOnKidDevice {
    final d = device;
    if (d == null || linked) return false;
    final me = FirebaseAuth.instance.currentUser?.uid;
    return me != d['uid'] && me != d['parentUid'];
  }

  static bool get isKid {
    final a = ownerAge();
    return KV.i.get('neutrixAgeGroup') == 'kid' || (a != null && a >= 0 && a < 18) || linked || status?['minor'] == true || otherOnKidDevice;
  }

  /// Under 18 and no parent yet: everything waits for a parent (except emergency help and linking a parent)
  static bool get unlinked => isKid && !linked;
  static const unlinkedPages = {
    'parent.html', 'distress.html', 'emergency-card.html', 'signin.html', 'settings.html', 'profile.html', 'privacy.html', 'privacy-policy.html', 'home.html'
  };

  static Map<String, dynamic>? get _limits {
    final s = status;
    if (!isKid || s == null || s['linked'] != true || s['controls'] is! Map) return null;
    final c = Map<String, dynamic>.from(s['controls']);
    return c['full'] == true ? null : c;
  }

  static bool allowFeature(String f) {
    if (unlinked) return false;
    final c = _limits;
    if (c == null) return true;
    final feats = c['features'] is Map ? Map<String, dynamic>.from(c['features']) : <String, dynamic>{};
    return feats[f] == true;
  }

  static bool allowPage(String page) {
    final file = page.split(RegExp(r'[?#]')).first;
    if (unlinked) return unlinkedPages.contains(file);
    if (_limits == null || kidPages.contains(file)) return true;
    final f = featureOf[file];
    return f != null && allowFeature(f);
  }

  /// Shows the lock sheet and returns false when blocked
  static bool guard(BuildContext context, {String? page, String? feature}) {
    final ok = page != null ? allowPage(page) : allowFeature(feature ?? '');
    if (ok) return true;
    final who = '${status?['parentName'] ?? ''}'.trim();
    showModalBottomSheet(
      context: context,
      showDragHandle: true,
      builder: (c) => Padding(
        padding: const EdgeInsets.fromLTRB(24, 0, 24, 32),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          const Text('🔒', style: TextStyle(fontSize: 56)),
          const SizedBox(height: 8),
          Text(otherOnKidDevice ? Data.L('This phone is used by a child', 'ഈ ഫോൺ ഒരു കുട്ടിയുടേതാണ്')
              : unlinked ? Data.L('Ask a parent to unlock Neutrix', 'ന്യൂട്രിക്സ് തുറക്കാൻ രക്ഷിതാവിനോട് പറയുക')
              : Data.L('Your parent turned this off', 'ഇത് നിങ്ങളുടെ രക്ഷിതാവ് ഓഫാക്കി'),
              textAlign: TextAlign.center, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
          const SizedBox(height: 6),
          Text(otherOnKidDevice
                  ? Data.L('A child\'s account was used on this phone. Sign in with that account, or the child\'s parent can sign in and allow other accounts.',
                      'ഒരു കുട്ടിയുടെ അക്കൗണ്ട് ഈ ഫോണിൽ ഉപയോഗിച്ചു. രക്ഷിതാവിന് സൈൻ ഇൻ ചെയ്ത് അനുവദിക്കാം.')
                  : unlinked
                  ? Data.L('You\'re under 18, so a parent needs to link to your account first. Open Parental controls, make a code, and they type it on their phone. Emergency help always works.',
                      '18 വയസ്സിൽ താഴെ ആയതിനാൽ ആദ്യം ഒരു രക്ഷിതാവ് ബന്ധിപ്പിക്കണം. അടിയന്തര സഹായം എപ്പോഴും പ്രവർത്തിക്കും.')
                  : Data.L('${who.isEmpty ? 'Your parent' : who} chose what you can use in Neutrix. Ask them if you need this.',
                      '${who.isEmpty ? 'രക്ഷിതാവ്' : who} ആണ് തീരുമാനിച്ചത്. ആവശ്യമെങ്കിൽ അവരോട് ചോദിക്കുക.'),
              textAlign: TextAlign.center),
          const SizedBox(height: 16),
          FilledButton(onPressed: () => Navigator.pop(c), child: Text(Data.L('OK', 'ശരി'))),
        ]),
      ),
    );
    tamper(page ?? feature ?? '');
    return false;
  }

  static Future<Map<String, dynamic>?> _api(Map<String, dynamic> body) async {
    final u = FirebaseAuth.instance.currentUser;
    if (u == null) return null;
    final r = await http.post(Uri.parse('$kServer/api/parental'),
        headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer ${await u.getIdToken()}'},
        body: jsonEncode({'name': '${Data.profile()['patientName'] ?? ''}'.trim(), ...body})).timeout(const Duration(seconds: 30));
    final j = jsonDecode(utf8.decode(r.bodyBytes));
    return j is Map && j['ok'] == true ? Map<String, dynamic>.from(j) : null;
  }

  /// Fresh choices from the server (kept when offline: blocked stays blocked)
  static Future<void> refresh({bool force = false}) async {
    final age = ownerAge();
    final young = age != null && age >= 0 && age < 18;
    if (age != null && KV.i.get('neutrixAgeGroup') != (young ? 'kid' : 'adult')) KV.i.set('neutrixAgeGroup', young ? 'kid' : 'adult');
    if (!isKid && device == null) return;
    final at = int.tryParse(KV.i.get('neutrixKidStatusAt') ?? '') ?? 0;
    if (!force && !young && DateTime.now().millisecondsSinceEpoch - at < 60000) return;
    try {
      // tell the server once when this account's own birth date says under 18 (it remembers, so editing the date later doesn't unlock)
      final p = KV.i.json('neutrix_hospital_profile');
      final j = await _api(young && status?['minor'] != true ? {'action': 'minor', 'dob': p is Map ? '${p['dob'] ?? ''}' : ''} : {'action': 'status'});
      if (j == null) return;
      KV.i.setJson('neutrixKidStatus', {'linked': j['linked'] == true, 'minor': j['minor'] == true, 'parentName': j['parentName'] ?? '',
        'parentUid': j['parentUid'] ?? '', 'controls': j['controls']});
      KV.i.set('neutrixKidStatusAt', '${DateTime.now().millisecondsSinceEpoch}');
      final me = FirebaseAuth.instance.currentUser?.uid;
      final d = device;
      if (j['linked'] == true || j['minor'] == true) {
        final fromServer = '${j['parentUid'] ?? ''}';
        final kept = (d != null && d['uid'] == me) ? '${d['parentUid'] ?? ''}' : '';
        KV.i.setJson('neutrixDeviceKid', {'uid': me, 'parentUid': fromServer.isNotEmpty ? fromServer : kept, 'at': DateTime.now().millisecondsSinceEpoch});
      } else if (d != null && d['uid'] == me) {
        KV.i.remove('neutrixDeviceKid');
      }
    } catch (_) {}
    ping();
  }

  /// What the parent sees (only when monitoring is on)
  static Future<void> ping({String page = 'app', String? tried}) async {
    final s = status;
    if (!isKid || s == null || s['linked'] != true || !(s['controls'] is Map && s['controls']['monitor'] == true)) return;
    final at = int.tryParse(KV.i.get('nxKidPingAt') ?? '') ?? 0;
    if (tried == null && DateTime.now().millisecondsSinceEpoch - at < 10 * 60000) return;
    KV.i.set('nxKidPingAt', '${DateTime.now().millisecondsSinceEpoch}');
    final a = <String, dynamic>{'page': page};
    try {
      final tr = KV.i.json('neutrixTracker');
      if (tr is List && tr.isNotEmpty && tr.last is Map) {
        final r = Map<String, dynamic>.from(tr.last);
        a['reading'] = {for (final k in ['bp', 'sugar', 'pulse', 'spo2', 'temp', 'weight', 'at']) k: '${r[k] ?? ''}'};
      }
      final sy = KV.i.json('neutrixSymptoms');
      if (sy is List) {
        final cut = DateTime.now().subtract(const Duration(days: 2));
        a['symptoms'] = sy.whereType<Map>().where((x) => (DateTime.tryParse('${x['at']}') ?? DateTime(2000)).isAfter(cut))
            .expand((x) => (x['symptoms'] as List? ?? const [])).map((e) => '$e').toSet().take(6).toList();
      }
      if (tried != null) a['tried'] = tried;
    } catch (_) {}
    try {
      await _api({'action': 'ping', 'activity': a});
    } catch (_) {}
  }

  /// A blocked feature was tried: the parent is told (once a minute at most)
  static void tamper(String what) {
    final at = int.tryParse(KV.i.get('nxKidTriedAt') ?? '') ?? 0;
    if (DateTime.now().millisecondsSinceEpoch - at < 60000) return;
    KV.i.set('nxKidTriedAt', '${DateTime.now().millisecondsSinceEpoch}');
    ping(tried: what);
  }

  /// Sign-in header for requests to the Neutrix server (so the server can apply the parent's choices)
  static Future<Map<String, String>> authHeader() async {
    if (!isKid) return {};
    final u = FirebaseAuth.instance.currentUser;
    if (u == null) return {};
    try {
      return {'Authorization': 'Bearer ${await u.getIdToken()}'};
    } catch (_) {
      return {};
    }
  }
}
