// Family sharing, the same as the website (family.js): the patient turns sharing on for one medical issue and
// gets a code. The phone keeps a small summary in Firestore at shares/{code}: today's doses, the last 7 days,
// medicines running low and serious symptoms or readings. Never reports or documents.
// A family member signed in to Neutrix types the code and sees that summary, live.
import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:cloud_firestore/cloud_firestore.dart';

import 'care.dart';
import 'cloud.dart';
import 'data.dart';
import 'kv.dart';

class Family {
  static const _alpha = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
  static String newCode() {
    final r = Random.secure();
    return List.generate(10, (_) => _alpha[r.nextInt(_alpha.length)]).join();
  }

  static String fmt(String c) => c.length == 10 ? '${c.substring(0, 5)}-${c.substring(5)}' : c;
  static String clean(String c) {
    final s = c.toUpperCase().replaceAll(RegExp(r'[^A-Z0-9]'), '');
    return s.length > 10 ? s.substring(0, 10) : s;
  }

  static CollectionReference<Map<String, dynamic>> get _shares => FirebaseFirestore.instance.collection('shares');

  static Map<String, dynamic>? share() {
    final s = Data.get('neutrixShare');
    return s is Map && s['code'] is String ? Map<String, dynamic>.from(s) : null;
  }

  /// What family can see (built on this phone).
  static Map<String, dynamic> summary() {
    final today = Data.dayKey(DateTime.now());
    final out = <String, dynamic>{
      'name': _cut(Data.firstName(), 40), 'issue': _cut(Data.active()?.title ?? '', 80), 'day': today,
      'due': 0, 'taken': 0, 'pending': [], 'week': [], 'pct': -1, 'low': [], 'alerts': [],
    };
    final s = Data.schedule();
    if (s != null) {
      final doses = Data.dosesForDay(s, today), ticks = Data.ticks(s, today);
      out['due'] = doses.length;
      out['taken'] = doses.where((d) => ticks.containsKey('${d['id']}')).length;
      out['pending'] = doses.where((d) => !ticks.containsKey('${d['id']}')).take(20).map((d) => {'m': _cut(Data.doseName(d), 60), 's': d['slot'] ?? 'unclear'}).toList();
    }
    final a = Care.adherence(7);
    if (a != null) {
      out['week'] = a.days.map((d) => {'d': d.day, 'due': d.due, 'taken': d.taken}).toList();
      out['pct'] = a.pct ?? -1;
    }
    out['low'] = Care.refills().where((r) => r.low).take(10).map((r) => _cut('${r.name} (${r.daysLeft}d)', 60)).toList();
    final alerts = Care.urgentReadings().take(3).map((x) => _cut(x.split('.').first, 140)).toList();
    final since = DateTime.now().subtract(const Duration(days: 3));
    final sym = Data.get('neutrixSymptoms');
    if (sym is List) {
      final serious = sym.whereType<Map>().where((x) {
        final at = DateTime.tryParse('${x['at']}');
        final words = (x['symptoms'] is List ? (x['symptoms'] as List).join(' ') : '${x['symptoms'] ?? ''}');
        return at != null && at.isAfter(since) && (x['severity'] == 'severe' || RegExp(r'chest pain|breathless|faint|bleeding|weakness', caseSensitive: false).hasMatch(words));
      }).toList();
      for (final x in serious.skip(serious.length > 3 ? serious.length - 3 : 0)) {
        final at = DateTime.parse('${x['at']}').toLocal();
        final words = x['symptoms'] is List ? (x['symptoms'] as List).join(', ') : '${x['symptoms']}';
        alerts.add(_cut('$words (${x['severity']}, ${at.day} ${_mon[at.month - 1]})', 140));
      }
    }
    // red-flag medicine safety warnings are shown to family too
    final today2 = Data.dayKey(DateTime.now());
    final s2 = Data.schedule();
    if (s2 != null) {
      for (final x in Care.safety(Data.dosesForDay(s2, today2)).where((x) => x.level == 'high').take(2)) {
        alerts.add(_cut('💊 ${x.title}', 140));
      }
    }
    out['alerts'] = alerts.take(5).toList();
    return out;
  }

  /// More for family (never the patient profile): reports, the progress report, exercise history, the 3D
  /// view's body areas and messages sent to the doctor (same as the website, at shareMore/{code}).
  static Map<String, dynamic> more() {
    String pick(dynamic m) => m is Map ? '${m['English'] ?? m['Malayalam'] ?? (m.values.isEmpty ? '' : m.values.first)}' : '${m ?? ''}';
    final out = <String, dynamic>{'reports': [], 'progress': null, 'exercise': [], 'body': null, 'sex': 'neutral', 'doctor': []};
    final r = Data.report();
    if (r != null) {
      final h = r['summaryHistory'];
      if (h is List && h.isNotEmpty) {
        out['reports'] = h.whereType<Map>().where((x) => x['summary'] != null).toList().reversed.take(6).toList().reversed
            .map((x) => {'at': _cut('${x['createdAt'] ?? ''}', 30), 'kind': _cut('${x['kind'] ?? ''}', 12), 'files': _cut('${x['files'] ?? ''}', 200), 'text': _cut(pick(x['summary']), 6000)})
            .toList();
      } else if (r['summaries'] != null) {
        out['reports'] = [{'at': _cut('${r['createdAt'] ?? ''}', 30), 'kind': 'first', 'files': '', 'text': _cut(pick(r['summaries']), 6000)}];
      }
    }
    final p = Data.get('neutrixProgressReport');
    if (p is Map && p['markdown'] != null) out['progress'] = {'at': _cut('${p['createdAt'] ?? ''}', 30), 'text': _cut('${p['markdown']}', 9000)};
    final log = Data.get('neutrixExerciseLog');
    if (log is Map) {
      final days = log.keys.map((k) => '$k').toList()..sort();
      out['exercise'] = days.skip(days.length > 30 ? days.length - 30 : 0).map((d) {
        final items = log[d] is Map ? (log[d] as Map).values.whereType<Map>().take(8).map((e) => {'n': _cut('${e['name_en'] ?? e['name'] ?? 'Exercise'}', 60), 's': e['sessions'] ?? 0, 'r': e['reps'] ?? 0}).toList() : [];
        return {'d': d, 'items': items};
      }).toList();
    }
    final b = Data.get('neutrixBodyMap');
    final data = b is Map ? (b['data'] ?? (b['maps'] is Map ? (b['maps'] as Map)[b['key']] : null)) : null;
    if (data is Map && data['areas'] is List) {
      final body = {'overview': _cut('${data['overview'] ?? ''}', 600), 'areas': (data['areas'] as List).take(12).toList()};
      if (jsonEncode(body).length <= 60000) out['body'] = body;
    }
    final g = '${Data.profile()['gender'] ?? ''}'.toLowerCase();
    out['sex'] = g.startsWith('f') ? 'female' : g.startsWith('m') ? 'male' : 'neutral';
    final briefs = Data.get('neutrixBriefLog');
    if (briefs is List) {
      out['doctor'] = briefs.whereType<Map>().toList().reversed.take(20).toList().reversed
          .map((m) => {'at': _cut('${m['at'] ?? ''}', 30), 'subject': _cut('${m['subject'] ?? ''}', 160), 'text': _cut('${m['text'] ?? ''}', 3000)})
          .toList();
    }
    return out;
  }

  static CollectionReference<Map<String, dynamic>> get _more => FirebaseFirestore.instance.collection('shareMore');
  static String? _lastMore;
  static Future<void> _pushMore(String code, String uid) async {
    final m = more();
    final key = jsonEncode(m);
    if (key == _lastMore) return;
    try {
      await _more.doc(code).set({...m, 'owner': uid, 'v': 1, 'updatedAt': FieldValue.serverTimestamp()});
      _lastMore = key;
    } catch (_) {}
  }

  static const _mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  static String _cut(String s, int n) => s.length > n ? s.substring(0, n) : s;

  static Future<String> start() async {
    final u = Cloud.i.user;
    if (u == null) throw Exception('not-signed-in');
    final code = newCode();
    await _shares.doc(code).set({...summary(), 'owner': u.uid, 'v': 1, 'updatedAt': FieldValue.serverTimestamp()});
    Data.put('neutrixShare', {'code': code, 'since': DateTime.now().toUtc().toIso8601String()});
    _pushMore(code, u.uid);
    return code;
  }

  static Future<void> stop() async {
    final s = share();
    if (s != null) {
      try {
        await _more.doc(s['code']).delete();
      } catch (_) {}
      try {
        await _shares.doc(s['code']).delete();
      } catch (_) {}
    }
    Data.put('neutrixShare', null);
  }

  static String? _lastPushed;
  static Future<bool> update() async {
    final s = share(), u = Cloud.i.user;
    if (s == null || u == null) return false;
    final sum = summary();
    final key = jsonEncode(sum);
    _pushMore('${s['code']}', u.uid);
    if (key == _lastPushed) return true;
    try {
      await _shares.doc(s['code']).set({...sum, 'owner': u.uid, 'v': 1, 'updatedAt': FieldValue.serverTimestamp()});
      _lastPushed = key;
      return true;
    } catch (_) {
      return false;
    }
  }

  /// Keeps the shared copy fresh when doses are ticked or readings, symptoms or refills change.
  static Timer? _t;
  static void watchChanges() => KV.i.addListener(() {
        if (share() == null) return;
        _t?.cancel();
        _t = Timer(const Duration(seconds: 4), update);
      });

  static Stream<Map<String, dynamic>?> watch(String code) => _shares.doc(clean(code)).snapshots().map((s) => s.exists ? s.data() : null);
  static Future<Map<String, dynamic>?> read(String code) async {
    final s = await _shares.doc(clean(code)).get();
    return s.exists ? s.data() : null;
  }

  // people I look after: their share codes (same list as the website)
  static List<String> watching() {
    final l = KV.i.json('neutrixWatching');
    return l is List ? l.map((e) => '$e').where((c) => c.length == 10).toList() : [];
  }

  static void setWatching(List<String> l) => KV.i.setJson('neutrixWatching', l.take(10).toList());
}
