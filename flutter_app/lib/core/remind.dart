// Phone notifications: medicine reminders for the next 2 days (every medical issue, grouped by time),
// plus a refill warning. Redone whenever the data changes or the app goes to the background, so ticked doses
// are skipped. Same times as the website app: 8 AM, 1 PM, 6 PM, 9 PM.
import 'dart:async';
import 'dart:typed_data';

import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:timezone/data/latest_all.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;

import 'care.dart';
import 'data.dart';
import 'kv.dart';
import 'native.dart';
import 'notes.dart';

class Remind {
  static final _n = FlutterLocalNotificationsPlugin();
  static bool _ready = false;
  static Timer? _t;

  /// Set from the app: opens a screen when a notification is tapped ('medicines' or 'care').
  static void Function(String where)? onOpen;

  static bool get on => KV.i.get('nxReminders') != '0';

  static Future<void> init() async {
    if (_ready) return;
    try {
      tzdata.initializeTimeZones();
      await _n.initialize(
        const InitializationSettings(android: AndroidInitializationSettings('@mipmap/ic_launcher')),
        onDidReceiveNotificationResponse: _response,
        onDidReceiveBackgroundNotificationResponse: remindBackground,
      );
      _ready = true;
      // the channel phone pushes from family sharing use (shown even when the app is closed)
      try {
        await _n.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()?.createNotificationChannel(
            const AndroidNotificationChannel('family', 'Family', description: 'Reminders and alerts from family sharing', importance: Importance.max));
        // Distress alerts only: a loud siren at alarm volume, so it wakes people up
        await _n.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()?.createNotificationChannel(const AndroidNotificationChannel(
            'distress', 'Distress alerts',
            description: 'Loud alarm when someone you look after presses the Distress button',
            importance: Importance.max,
            playSound: true,
            sound: RawResourceAndroidNotificationSound('distress'),
            enableVibration: true,
            audioAttributesUsage: AudioAttributesUsage.alarm));
      } catch (_) {}
      final launch = await _n.getNotificationAppLaunchDetails();
      if (launch?.didNotificationLaunchApp == true) {
        final r = launch!.notificationResponse;
        Timer(const Duration(milliseconds: 900), () => r != null ? _response(r) : onOpen?.call('medicines'));
      }
      KV.i.addListener(_soon);
      _soon();
    } catch (_) {}
  }

  static void _soon() {
    _t?.cancel();
    _t = Timer(const Duration(seconds: 3), sync);
  }

  /// Asks Android for permission to show notifications (Android 13+). Returns true when allowed.
  static Future<bool> ask() async {
    final a = _n.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    if (a == null) return false;
    final ok = await a.areNotificationsEnabled() ?? false;
    if (ok) return true;
    return await a.requestNotificationsPermission() ?? false;
  }

  // In the background: ask only once; after that, the More -> Reminders switch asks again.
  static Future<bool> _allowed() async {
    final a = _n.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    if (a == null) return false;
    if (await a.areNotificationsEnabled() ?? false) return true;
    if (KV.i.get('nxNotifAsked') == '1') return false;
    KV.i.set('nxNotifAsked', '1');
    return await a.requestNotificationsPermission() ?? false;
  }

  static Future<void> setOn(bool v) async {
    KV.i.set('nxReminders', v ? '1' : '0');
    if (v) await ask();
    await sync();
  }

  static const _alertDetails = NotificationDetails(
    android: AndroidNotificationDetails('alerts', 'Health alerts',
        channelDescription: 'Readings, medicine checks, refills, weather and family alerts', importance: Importance.high, priority: Priority.high),
  );
  static const _updateDetails = NotificationDetails(
    android: AndroidNotificationDetails('updates', 'App updates', channelDescription: 'A new version of the app is ready', importance: Importance.defaultImportance),
  );

  // Distress: the siren repeats until it is opened (FLAG_INSISTENT), shown on the lock screen
  static final _distressDetails = NotificationDetails(
    android: AndroidNotificationDetails('distress', 'Distress alerts',
        channelDescription: 'Loud alarm when someone you look after presses the Distress button',
        importance: Importance.max,
        priority: Priority.max,
        category: AndroidNotificationCategory.alarm,
        visibility: NotificationVisibility.public,
        playSound: true,
        sound: const RawResourceAndroidNotificationSound('distress'),
        audioAttributesUsage: AudioAttributesUsage.alarm,
        enableVibration: true,
        vibrationPattern: Int64List.fromList([0, 800, 300, 800, 300, 800]),
        additionalFlags: Int32List.fromList([4]),
        ticker: 'Distress'),
  );

  /// Shows a notification now, once per [key] (so the same alert doesn't repeat). where: medicines | care | update | family
  static Future<void> now(String key, String title, String body, {String where = 'care', bool update = false, bool distress = false, bool quiet = false}) async {
    // also kept in the bell's history (like the main app)
    try {
      Notes.add(id: key, title: title, text: body, level: distress ? 'red' : 'amber', icon: distress ? '🆘' : '',
          href: where.startsWith('page:') ? where.substring(5) : (where == 'family' ? 'family.html' : ''));
    } catch (_) {}
    if (!_ready || quiet) return;
    try {
      final seen = KV.i.json('nxNotified');
      final m = seen is Map ? Map<String, dynamic>.from(seen) : <String, dynamic>{};
      if (m.containsKey(key)) return;
      if (!await _allowed()) return;
      m[key] = DateTime.now().millisecondsSinceEpoch;
      // keep the newest 200
      final keep = m.entries.toList()..sort((a, b) => (b.value as num).compareTo(a.value as num));
      KV.i.setJson('nxNotified', Map.fromEntries(keep.take(200)));
      await _n.show(80000 + key.hashCode.abs() % 9000, title, body, distress ? _distressDetails : (update ? _updateDetails : _alertDetails), payload: where);
    } catch (_) {}
  }

  // Medicine reminders with two buttons: "Taken" ticks those doses, "Snooze 15 min" reminds again
  static NotificationDetails get _details => NotificationDetails(
        android: AndroidNotificationDetails('meds', 'Medicine reminders',
            channelDescription: 'Reminders to take your medicines', importance: Importance.high, priority: Priority.high,
            category: AndroidNotificationCategory.reminder,
            actions: [
              AndroidNotificationAction('taken', Data.L('✓ Taken', '✓ കഴിച്ചു'), showsUserInterface: true, cancelNotification: true),
              AndroidNotificationAction('snooze', Data.L('Snooze 15 min', '15 മിനിറ്റ് കഴിഞ്ഞ്'), showsUserInterface: false, cancelNotification: true),
            ]),
      );

  // At the exact minute when Android allows it (Android 12+ may need "Alarms & reminders" allowed), otherwise close to it
  static Future<AndroidScheduleMode> _mode() async {
    try {
      final a = _n.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
      if (await a?.canScheduleExactNotifications() ?? false) return AndroidScheduleMode.exactAllowWhileIdle;
    } catch (_) {}
    return AndroidScheduleMode.inexactAllowWhileIdle;
  }

  /// "Taken" on a medicine notification: ticks those doses for that issue (saved online like a normal tick).
  static bool tickFromPayload(String p) {
    final parts = p.split('|');
    if (parts.length < 4 || parts[0] != 'med') return false;
    final issueId = parts[1], day = parts[2], ids = parts[3].split(',').where((x) => x.isNotEmpty).toList();
    final s = Data.schedule(issueId);
    if (s == null || ids.isEmpty) return false;
    final all = s['ticks'] is Map ? Map<String, dynamic>.from(s['ticks']) : <String, dynamic>{};
    final dayTicks = all[day] is Map ? Map<String, dynamic>.from(all[day]) : <String, dynamic>{};
    final at = DateTime.now().toUtc().toIso8601String();
    for (final id in ids) {
      dayTicks.putIfAbsent(id, () => at);
    }
    all[day] = dayTicks;
    s['ticks'] = all;
    Data.put('neutrixSchedule', s, issueId);
    return true;
  }

  static Future<void> _response(NotificationResponse r) async {
    final p = r.payload ?? 'medicines';
    if (r.actionId == 'taken') {
      final ok = tickFromPayload(p);
      onTaken?.call(ok);
      if (!ok) onOpen?.call('medicines');
      return;
    }
    if (r.actionId == 'snooze') {
      await snooze(r.id ?? 79800, p);
      return;
    }
    onOpen?.call(p.startsWith('med|') ? 'medicines' : p);
  }

  /// Set from the app: shows "Marked as taken" (or opens the medicines if it couldn't).
  static void Function(bool ok)? onTaken;

  static Future<void> snooze(int id, String payload) async {
    final at = tz.TZDateTime.now(tz.UTC).add(const Duration(minutes: 15));
    await _n.zonedSchedule(79800 + id % 150, '⏰ ${Data.L('Medicines (snoozed)', 'മരുന്നുകൾ (വീണ്ടും)')}', Data.L('Time to take them now.', 'ഇപ്പോൾ കഴിക്കാനുള്ള സമയം.'),
        at, _details, androidScheduleMode: await _mode(), payload: payload);
  }

  static bool _busy = false;
  static Future<void> sync() async {
    if (!_ready || _busy) return;
    _busy = true;
    try {
      // only the scheduled ones (alerts already shown stay in the notification bar)
      for (final p in await _n.pendingNotificationRequests()) {
        await _n.cancel(p.id);
      }
      if (!on) {
        Native.speakAt([]);
        return;
      }
      final now = DateTime.now();
      final list = <(int, String, String, DateTime, String)>[];
      final speech = <(DateTime, String, List<String>)>[];   // said out loud too (core/native.dart)
      var id = 70000;
      for (final issue in Data.issues()) {
        final s = Data.schedule(issue.id);
        if (s == null) continue;
        for (final off in [0, 1]) {
          final day = DateTime(now.year, now.month, now.day + off);
          final key = Data.dayKey(day);
          final ticks = Data.ticks(s, key);
          final by = <String, List<Map<String, dynamic>>>{};
          for (final d in Data.dosesForDay(s, key)) {
            if (kSlots.containsKey(d['slot']) && !ticks.containsKey('${d['id']}')) by.putIfAbsent('${d['slot']}', () => []).add(d);
          }
          by.forEach((slot, ds) {
            final at = DateTime(day.year, day.month, day.day, kSlots[slot]![0] as int);
            if (!at.isAfter(now)) return;
            final names = ds.map(Data.doseName).toList();
            final who = issue.person == 'me' ? '' : '${Data.allPeople().firstWhere((p) => p['id'] == issue.person, orElse: () => {'name': ''})['name']} · ';
            final body = '$who${names.take(3).join(', ')}${names.length > 3 ? ' +${names.length - 3}' : ''} · ${issue.title}';
            list.add((id++, '💊 ${Data.L('${kSlots[slot]![3]} medicines', '${kSlots[slot]![3]} മരുന്നുകൾ')}', body, at,
                'med|${issue.id}|$key|${ds.map((d) => d['id']).join(',')}'));
            speech.add((at, slot, names));
          });
        }
      }
      // still not taken 2 hours later (cancelled automatically when ticked: the list is redone on every change)
      for (final x in list.toList()) {
        if (!x.$5.startsWith('med|')) continue;
        list.add((x.$1 + 5000, '⏰ ${Data.L('Still to take', 'ഇനിയും കഴിക്കാനുണ്ട്')}', x.$3, x.$4.add(const Duration(hours: 2)), x.$5));
      }
      // check-ups: 9 AM the day before
      var cid = 79000;
      for (final issue in Data.issues()) {
        final ck = Data.get('neutrixCheckups', issue.id);
        final md = ck is Map && ck['content'] is Map ? '${(ck['content'] as Map)['English'] ?? (ck['content'] as Map).values.first}' : '';
        for (final l in md.split('\n').where((l) => l.startsWith('###'))) {
          final mm = RegExp(r'(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})').firstMatch(l);
          if (mm == null) continue;
          final at = DateTime(int.parse(mm[3]!), int.parse(mm[2]!), int.parse(mm[1]!) - 1, 9);
          if (!at.isAfter(now) || at.difference(now).inDays > 60) continue;
          final what = l.replaceAll(RegExp(r'^###\s*(📅\s*)?'), '').replaceAll('**', '').replaceAll(mm[0]!, '').replaceAll(RegExp(r'^[\s—–:-]+|[\s—–:-]+$'), '');
          list.add((cid++, '📅 ${Data.L('Check-up tomorrow', 'നാളെ ചെക്കപ്പ്')}', '${what.isEmpty ? Data.L('Doctor visit', 'ഡോക്ടറെ കാണൽ') : what} · ${issue.title}', at, 'care'));
        }
      }
      // refills running out: one note at 10 AM tomorrow
      final low = Care.refills().where((r) => r.low).toList();
      if (low.isNotEmpty) {
        final at = DateTime(now.year, now.month, now.day + 1, 10);
        list.add((79990, '🔁 ${Data.L('Medicines running out', 'മരുന്ന് തീരാറായി')}', '${low.map((r) => r.name).join(', ')} · ${Care.tr('Get more soon')}', at, 'care'));
      }
      speech.sort((a, b) => a.$1.compareTo(b.$1));
      Native.speakAt(speech);
      if (list.isEmpty) return;
      if (!await _allowed()) return;
      for (final x in list.take(120)) {
        await _n.zonedSchedule(x.$1, x.$2, x.$3, tz.TZDateTime.from(x.$4.toUtc(), tz.UTC), x.$5.startsWith('med|') ? _details : _alertDetails,
            androidScheduleMode: await _mode(), payload: x.$5);
      }
    } catch (_) {
    } finally {
      _busy = false;
    }
  }
}


/// "Snooze 15 min" pressed while the app is closed: runs on its own, without opening the app.
@pragma('vm:entry-point')
Future<void> remindBackground(NotificationResponse r) async {
  if (r.actionId != 'snooze') return;
  try {
    tzdata.initializeTimeZones();
    final n = FlutterLocalNotificationsPlugin();
    await n.initialize(const InitializationSettings(android: AndroidInitializationSettings('@mipmap/ic_launcher')));
    final a = n.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    final exact = await a?.canScheduleExactNotifications() ?? false;
    await n.zonedSchedule((r.id ?? 0) % 150 + 79800, '⏰ Medicines (snoozed)', 'Time to take them now.', tz.TZDateTime.now(tz.UTC).add(const Duration(minutes: 15)),
        const NotificationDetails(android: AndroidNotificationDetails('meds', 'Medicine reminders', channelDescription: 'Reminders to take your medicines',
            importance: Importance.high, priority: Priority.high, actions: [
              AndroidNotificationAction('taken', '✓ Taken', showsUserInterface: true, cancelNotification: true),
              AndroidNotificationAction('snooze', 'Snooze 15 min', showsUserInterface: false, cancelNotification: true),
            ])),
        androidScheduleMode: exact ? AndroidScheduleMode.exactAllowWhileIdle : AndroidScheduleMode.inexactAllowWhileIdle, payload: r.payload);
  } catch (_) {}
}
