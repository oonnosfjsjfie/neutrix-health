// Every alert also pops up in the phone's notification bar (like the medicine reminders):
// urgent readings, medicine safety checks, refills, weather and air, family alerts and app updates.
// Each alert shows once (Remind.now remembers it); tapping it opens the right screen.
import 'dart:async';

import 'care.dart';
import 'cloud.dart';
import 'data.dart';
import 'env.dart';
import 'health_import.dart';
import 'family.dart';
import 'push.dart';
import 'insights.dart';
import 'api.dart';
import 'reports.dart';
import 'kv.dart';
import 'remind.dart';
import 'updater.dart';
import 'trusted.dart';

class Alerts {
  static Timer? _t;
  static final Map<String, StreamSubscription> _subs = {};

  static void start() {
    KV.i.addListener(_soon);
    Cloud.i.addListener(_family);
    Timer.periodic(const Duration(minutes: 30), (_) => check(fresh: true));   // weather and air: every 30 minutes
    Timer.periodic(const Duration(hours: 6), (_) => _update());
    Timer.periodic(const Duration(minutes: 2), (_) => _inbox());    // the bell: requests, shares, family alerts
    Timer(const Duration(seconds: 8), () {
      check(fresh: true);   // the app was opened: fresh weather and air
      _update();
    });
  }

  static void _soon() {
    _t?.cancel();
    _t = Timer(const Duration(seconds: 6), check);
  }

  static Future<void> check({bool fresh = false}) async {
    try {
      final day = Data.dayKey(DateTime.now());
      for (final u in Care.urgentReadings()) {
        await Remind.now('urgent|$day|${u.hashCode}', '⚠️ ${Data.L('Check this now', 'ഇപ്പോൾ ശ്രദ്ധിക്കുക')}', u);
      }
      for (final x in Care.safety(Care.medsNow()).where((x) => x.level == 'high')) {
        await Remind.now('safety|${x.title}', '💊 ${Data.L('Medicine safety check', 'മരുന്ന് സുരക്ഷാ പരിശോധന')}', x.title);
      }
      for (final r in Care.refills().where((r) => r.low)) {
        await Remind.now('refill|$day|${r.key}', '🔁 ${Data.L('Refill soon', 'ഉടൻ വാങ്ങുക')}: ${r.name}', Data.L('About ${r.daysLeft} days left', 'ഏകദേശം ${r.daysLeft} ദിവസം ബാക്കി'));
      }
      HealthImport.sync();
      Env.syncWatch();
      if (Env.place() != null) {
        final d = await Env.load(force: fresh);
        if (d != null && !d.stale) {
          final byServer = Env.serverSends();
          for (final a in Env.alerts(d)) {
            // once a day per kind (air, heat, humid, cold); again only if it gets worse (amber → red).
            // When the server sends them as push (app closed too), here they only go into the bell's list.
            await Remind.now('env|$day|${a.icon}|${a.level}', '${a.icon} ${a.title}', a.text, quiet: byServer);
          }
        }
      }
      await _repeatTests();
      _family();
      await _inbox();
    } catch (_) {}
  }

  // From the server (the same bell list as the website): new ones pop up, older ones go into the list quietly
  static bool _pulling = false;
  static Future<void> _inbox() async {
    if (_pulling) return;
    _pulling = true;
    try {
      final since = int.tryParse('${KV.i.get('neutrixInboxSince') ?? 0}') ?? 0;
      var top = since;
      final items = await Trusted.inbox(since);
      for (final x in items.reversed) {
        final at = (x['at'] is num) ? (x['at'] as num).toInt() : 0;
        if (at > top) top = at;
        final page = '${x['page'] ?? ''}';
        await Remind.now('srv|${x['id']}', '${x['title'] ?? ''}', '${x['body'] ?? ''}',
            where: page.isEmpty ? 'care' : 'page:$page', quiet: DateTime.now().millisecondsSinceEpoch - at > 15 * 60000);
      }
      if (top > since) KV.i.set('neutrixInboxSince', '$top');
    } catch (_) {} finally {
      _pulling = false;
    }
  }

  // Same test done again within 30 days (#12). With 2+ reports, the test results are read once per report
  // change in the background, so the warning comes even if My Improvements is never opened.
  static String? _labTried;
  static Future<void> _repeatTests() async {
    final r = Data.report();
    if (r == null) return;
    final saved = Data.get('neutrixLabTrends');
    final version = Reports.version(r);
    if ((saved is! Map || saved['version'] != version) && Reports.followups().isNotEmpty && _labTried != version) {
      _labTried = version;
      try {
        final d = await Api.post('/api/lab-trends', {'report': Reports.fullText(r)});
        if (d['tests'] is List) Data.put('neutrixLabTrends', {'version': version, 'data': d, 'at': DateTime.now().toUtc().toIso8601String()});
      } catch (_) {}
    }
    for (final x in Insights.duplicateTests()) {
      await Remind.now('duptest|${x.name}|${x.second}', '🔁 ${Data.L('Same test done twice', 'ഒരേ പരിശോധന രണ്ടുതവണ')}', Insights.duplicateText(x));
    }
  }

  // Family alerts for the people I look after (live while the app is running)
  static void _family() {
    if (Cloud.i.user == null) return;
    final codes = Family.watching().map((e) => '${e['id']}').toSet();
    final names = {for (final e in Family.watching()) '${e['id']}': '${e['name'] ?? ''}'};
    for (final c in _subs.keys.where((c) => !codes.contains(c)).toList()) {
      _subs.remove(c)?.cancel();
    }
    for (final c in codes.where((c) => !_subs.containsKey(c))) {
      _subs[c] = Family.watch(c).listen((d) {
        if (d == null) return;
        final name = '${d['name'] ?? ''}'.isNotEmpty ? '${d['name']}' : (names[c] ?? '').isNotEmpty ? names[c]! : Data.L('Family member', 'കുടുംബാംഗം');
        for (final a in (Push.on ? const [] : (d['alerts'] as List? ?? []))) {
          Remind.now('fam|$c|$a', '👨‍👩‍👧 $name', '$a', where: 'family');
        }
        final dz = d['distress'];
        if (!Push.on && dz is Map && '${dz['id'] ?? ''}'.isNotEmpty) {
          Remind.now('dz|${dz['id']}', '🆘 ${Data.L('$name pressed the Distress button', '$name ഡിസ്ട്രസ് ബട്ടൺ അമർത്തി')}',
              Data.L('Tap to see where they are right now (live map).', 'ഇപ്പോൾ എവിടെയാണെന്ന് കാണാൻ തൊടുക (ലൈവ് മാപ്പ്).'), where: 'page:distress.html?id=${dz['id']}', distress: true);
        }
        final low = (d['low'] as List? ?? []);
        if (low.isNotEmpty) Remind.now('famlow|$c|${d['day']}', '🔁 $name: ${Data.L('medicines running low', 'മരുന്ന് തീരാറായി')}', low.join(', '), where: 'family');
      }, onError: (_) {});
    }
  }

  static Future<void> _update() async {
    final v = await Updater.latest();
    if (v != null) {
      await Remind.now('update|$v', '⬆️ ${Data.L('Update available', 'അപ്ഡേറ്റ് ലഭ്യമാണ്')}',
          Data.L('A new version of Neutrix Flutter is ready. Tap to update.', 'Neutrix Flutter-ന്റെ പുതിയ പതിപ്പ് തയ്യാർ. അപ്ഡേറ്റ് ചെയ്യാൻ അമർത്തുക.'),
          where: 'update', update: true);
    }
  }
}

