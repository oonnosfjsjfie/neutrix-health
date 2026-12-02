// Family sharing, the same as the website (family.js): private, per person. The patient's phone keeps a small summary
// at shares/{id} (a long secret id) and, for people allowed "everything", shareMore/{id}. Each family member gets their
// own one-time invite code (invites/{code}: works once, for 24 hours, a new code every time); using it adds them to
// shares/{id}/viewers/{uid}, and only people on that list can read. The patient can remove anyone at any time.
import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:cloud_firestore/cloud_firestore.dart';

import 'care.dart';
import 'cloud.dart';
import 'data.dart';
import 'kv.dart';
import 'push.dart';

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
    return s is Map && s['id'] is String ? Map<String, dynamic>.from(s) : null;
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
    // Red flags from the Recovery Tracker (danger signs typed in the last 3 days) go first
    final danger = RegExp(r'chest pain|difficulty breathing|breathless|severe bleeding|faint|unconscious|severe stomach pain|blood in stool|high fever', caseSensitive: false);
    final flags = Data.tracker().where((t) {
      final at = DateTime.tryParse('${t['at']}');
      return at != null && at.isAfter(since) && danger.hasMatch('${t['symptoms'] ?? ''}');
    }).toList();
    for (final t in flags.skip(flags.length > 2 ? flags.length - 2 : 0)) {
      final at = DateTime.parse('${t['at']}').toLocal();
      final h = at.hour % 12 == 0 ? 12 : at.hour % 12, mm = at.minute.toString().padLeft(2, '0');
      alerts.insert(0, _cut('🚩 Red flag: ${_cut('${t['symptoms']}', 80)} (${at.day} ${_mon[at.month - 1]}, $h:$mm ${at.hour < 12 ? 'am' : 'pm'}). Told to get urgent care.', 140));
    }
    out['alerts'] = alerts.take(5).toList();
    // Healing Score (daily check-in) for family
    try {
      final hz = Data.get('neutrixHealing');
      final days = hz is Map && hz['days'] is Map ? hz['days'] as Map : const {};
      final now = DateTime.now();
      final t = days[Data.dayKey(now)];
      out['heal'] = t is Map ? (t['s'] as num).toInt() : -1;
      out['healPain'] = t is Map ? (t['p'] as num).toInt() : -1;
      out['healWeek'] = [for (var i = 6; i >= 0; i--) (days[Data.dayKey(now.subtract(Duration(days: i)))] is Map ? ((days[Data.dayKey(now.subtract(Duration(days: i)))] as Map)['s'] as num).toInt() : -1)];
      if ((out['healPain'] as int) >= 8) {
        out['alerts'] = ['Very strong pain today (${out['healPain']}/10)', ...(out['alerts'] as List)].take(5).toList();
      }
    } catch (_) {}
    // Shopping list (safe foods) for whoever goes to the shop
    try {
      final sh = Data.get('neutrixShopping');
      out['shop'] = [for (final x in (sh is Map && sh['items'] is List ? sh['items'] as List : const [])) if (x is Map && x['done'] != true) _cut('${x['n'] ?? ''}', 60)].take(30).toList();
    } catch (_) {
      out['shop'] = [];
    }
    // Distress button on: family get the link to the live map
    try {
      final dz = KV.i.get('nxDistress');
      final d = dz == null ? null : jsonDecode(dz) as Map;
      if (d != null && d['active'] == true && d['family'] == true && DateTime.now().millisecondsSinceEpoch < ((d['until'] as num?) ?? 0)) {
        out['distress'] = {'id': d['id'], 'at': d['startedAt']};
      }
    } catch (_) {}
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
      await _more.doc(code).set({...m, 'owner': uid, 'v': 2, 'updatedAt': FieldValue.serverTimestamp()});
      _lastMore = key;
    } catch (_) {}
  }

  static const _mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  static String _cut(String s, int n) => s.length > n ? s.substring(0, n) : s;

  static String newId() {
    final r = Random.secure();
    return List.generate(20, (_) => _alpha[r.nextInt(_alpha.length)]).join();
  }

  static String _firstName() => Data.firstName();

  /// Turns sharing on (nobody sees anything until they use an invite code). Returns the share id.
  static Future<String> start() async {
    final u = Cloud.i.user;
    if (u == null) throw Exception('not-signed-in');
    final old = share();
    if (old != null) return '${old['id']}';
    final id = newId();
    await _shares.doc(id).set({...summary(), 'owner': u.uid, 'v': 2, 'updatedAt': FieldValue.serverTimestamp()});
    Data.put('neutrixShare', {'id': id, 'since': DateTime.now().toUtc().toIso8601String(), 'invites': []});
    _pushMore(id, u.uid);
    watchMine();
    return id;
  }

  /// A new one-time code for one person (works once, for 24 hours).
  static Future<String> invite({String label = '', String level = 'full'}) async {
    final id = await start();
    final u = Cloud.i.user!;
    final code = newCode();
    final exp = DateTime.now().add(const Duration(hours: 24));
    await FirebaseFirestore.instance.collection('invites').doc(code).set({
      'owner': u.uid, 'share': id, 'name': _cut(_firstName(), 40), 'issue': _cut(Data.active()?.title ?? '', 80),
      'level': level == 'basic' ? 'basic' : 'full', 'label': _cut(label, 40), 'used': false, 'usedBy': '',
      'expires': Timestamp.fromDate(exp), 'createdAt': FieldValue.serverTimestamp(),
    });
    final sh = share()!;
    final list = [
      {'code': code, 'exp': exp.millisecondsSinceEpoch, 'level': level, 'label': _cut(label, 40)},
      ...((sh['invites'] as List?) ?? []).whereType<Map>().where((x) => ((x['exp'] as num?) ?? 0) > DateTime.now().millisecondsSinceEpoch),
    ].take(10).toList();
    Data.put('neutrixShare', {...sh, 'invites': list});
    return code;
  }

  /// Type a code: adds me to their viewers (the code is used up). Returns {id, name, issue, level}.
  static Future<Map<String, dynamic>> redeem(String raw) async {
    final code = clean(raw);
    if (code.length != 10) throw 'code';
    final u = Cloud.i.user;
    if (u == null) throw 'signin';
    final db = FirebaseFirestore.instance;
    final ref = db.collection('invites').doc(code);
    final snap = await ref.get();
    if (!snap.exists) throw 'nocode';
    final inv = snap.data()!;
    if (inv['owner'] == u.uid) throw 'own';
    if (inv['used'] == true) {
      if (inv['usedBy'] != u.uid) throw 'used';
    } else {
      final exp = inv['expires'];
      if (exp is Timestamp && exp.toDate().isBefore(DateTime.now())) throw 'expired';
      final name = '${Data.profile()['patientName'] ?? ''}'.trim().isNotEmpty ? '${Data.profile()['patientName']}'.trim() : (u.displayName ?? (u.email ?? '').split('@').first);
      final batch = db.batch();
      batch.update(ref, {'used': true, 'usedBy': u.uid, 'usedAt': FieldValue.serverTimestamp()});
      batch.set(_shares.doc('${inv['share']}').collection('viewers').doc(u.uid), {
        'name': _cut(name.isEmpty ? 'Family member' : name, 60), 'email': _cut(u.email ?? '', 120), 'invite': code,
        'level': inv['level'] == 'basic' ? 'basic' : 'full', 'addedAt': FieldValue.serverTimestamp(), 'lastSeen': FieldValue.serverTimestamp(),
      });
      await batch.commit();
      Push.ask('joined', '${inv['share']}');
    }
    final entry = {'id': '${inv['share']}', 'name': _cut('${inv['name'] ?? ''}', 40), 'issue': _cut('${inv['issue'] ?? ''}', 80), 'level': '${inv['level'] ?? 'full'}'};
    setWatching([entry, ...watching().where((x) => x['id'] != entry['id'])]);
    return entry;
  }

  static Future<void> leave(String id) async {
    final u = Cloud.i.user;
    if (u != null) {
      try {
        await _shares.doc(id).collection('viewers').doc(u.uid).delete();
      } catch (_) {}
    }
    setWatching(watching().where((x) => x['id'] != id).toList());
  }

  /// Stop sharing with everyone: everything shared is deleted, every code stops working.
  static Future<void> stop() async {
    final s = Data.get('neutrixShare');
    if (s is Map) {
      final id = '${s['id'] ?? s['code'] ?? ''}';
      if (id.isNotEmpty) {
        try {
          final v = await _shares.doc(id).collection('viewers').get();
          for (final d in v.docs) {
            await d.reference.delete();
          }
        } catch (_) {}
        for (final x in ((s['invites'] as List?) ?? []).whereType<Map>()) {
          try {
            await FirebaseFirestore.instance.collection('invites').doc('${x['code']}').delete();
          } catch (_) {}
        }
        try {
          await _more.doc(id).delete();
        } catch (_) {}
        try {
          await _shares.doc(id).delete();
        } catch (_) {}
      }
    }
    Data.put('neutrixShare', null);
    _mine?.cancel();
    _mine = null;
  }

  /// Old one-code sharing (from before invites): switched to the new private sharing.
  static Future<void> upgradeOld() async {
    final s = Data.get('neutrixShare');
    if (s is! Map || s['id'] != null || s['code'] == null) return;
    await stop();
    KV.i.set('nxShareUpgraded', '1');
    await start();
  }

  /// On the patient's phone: a notification when someone new can see, or a family member sent a reminder.
  static StreamSubscription? _mine;
  static void watchMine() {
    final s = share(), u = Cloud.i.user;
    if (s == null || u == null || _mine != null) return;
    _mine = _shares.doc('${s['id']}').collection('viewers').snapshots().listen((q) {
      final known = (KV.i.json('nxShareKnown') as Map?)?.cast<String, dynamic>() ?? {};
      for (final d in q.docs) {
        final v = d.data();
        final k = (known[d.id] as Map?) ?? {};
        final name = '${v['name'] ?? v['email'] ?? Data.L('A family member', 'ഒരു കുടുംബാംഗം')}';
        if (k['seen'] != 1) {
          onNotice?.call('share|join|${d.id}', '👀 ${Data.L('$name can now see your medicines', '$name ഇപ്പോൾ നിങ്ങളുടെ മരുന്നുകൾ കാണുന്നു')}',
              Data.L('You can stop it for them any time in Family Sharing.', 'Family Sharing-ൽ എപ്പോൾ വേണമെങ്കിലും നിർത്താം.'));
        }
        final n = v['nudge'];
        final at = n is Map && n['at'] is Timestamp ? (n['at'] as Timestamp).millisecondsSinceEpoch : 0;
        if (at > ((k['nudge'] as num?) ?? 0)) {
          onNotice?.call('share|nudge|${d.id}|$at', '💌 ${Data.L('$name sent you a reminder', '$name ഓർമ്മപ്പെടുത്തൽ അയച്ചു')}', '${(n as Map)['text'] ?? ''}');
        }
        known[d.id] = {'seen': 1, 'nudge': at > ((k['nudge'] as num?) ?? 0) ? at : ((k['nudge'] as num?) ?? 0)};
      }
      KV.i.setJson('nxShareKnown', known);
    }, onError: (_) {});
  }

  /// Set by the app: shows a notification (id, title, text).
  static void Function(String id, String title, String text)? onNotice;

  static String? _lastPushed;
  static String _lastAlerts = '';
  static Future<bool> update() async {
    final s = share(), u = Cloud.i.user;
    if (s == null || u == null) return false;
    final sum = summary();
    final key = jsonEncode(sum);
    _pushMore('${s['id']}', u.uid);
    watchMine();
    if (key == _lastPushed) return true;
    try {
      await _shares.doc('${s['id']}').set({...sum, 'owner': u.uid, 'v': 2, 'updatedAt': FieldValue.serverTimestamp()});
      final al = jsonEncode(sum['alerts'] ?? []);
      if ((sum['alerts'] as List? ?? []).isNotEmpty && al != _lastAlerts) Push.ask('alerts', '${s['id']}');
      _lastAlerts = al;
      _lastPushed = key;
      return true;
    } catch (_) {
      return false;
    }
  }

  /// Keeps the shared copy fresh when doses are ticked or readings, symptoms or refills change.
  static Timer? _t;
  static void watchChanges() {
    Future.delayed(const Duration(seconds: 3), () async {
      try {
        await upgradeOld();
      } catch (_) {}
      if (share() != null) {
        update();
        watchMine();
      }
    });
    // A new day (and every 30 minutes while the app is open): family see today's doses, not yesterday's
    Timer.periodic(const Duration(minutes: 30), (_) {
      if (share() != null) update();
    });
    KV.i.addListener(() {
        if (share() == null) return;
        _t?.cancel();
        _t = Timer(const Duration(seconds: 4), update);
      });
  }

  static Stream<Map<String, dynamic>?> watch(String id) => _shares.doc(id).snapshots().map((s) => s.exists ? s.data() : null);
  static Future<Map<String, dynamic>?> read(String id) async {
    final s = await _shares.doc(id).get();
    return s.exists ? s.data() : null;
  }

  // people I look after (same list as the website): [{id, name, issue, level}]; old plain codes are left out
  static List<Map<String, dynamic>> watching() {
    final l = KV.i.json('neutrixWatching');
    return l is List ? l.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).where((e) => '${e['id'] ?? ''}'.length == 20).toList() : [];
  }

  static void setWatching(List<Map<String, dynamic>> l) {
    final old = KV.i.json('neutrixWatching');
    final legacy = old is List ? old.whereType<String>().toList() : <String>[];
    KV.i.setJson('neutrixWatching', [...l, ...legacy].take(10).toList());
  }
}
