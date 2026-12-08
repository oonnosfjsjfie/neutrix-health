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
        onDidReceiveNotificationResponse: (r) => onOpen?.call(r.payload ?? 'medicines'),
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
        Timer(const Duration(milliseconds: 900), () => onOpen?.call(launch!.notificationResponse?.payload ?? 'medicines'));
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

  static const _details = NotificationDetails(
    android: AndroidNotificationDetails('meds', 'Medicine reminders',
        channelDescription: 'Reminders to take your medicines', importance: Importance.high, priority: Priority.high),
  );

  static bool _busy = false;
  static Future<void> sync() async {
    if (!_ready || _busy) return;
    _busy = true;
    try {
      // only the scheduled ones (alerts already shown stay in the notification bar)
      for (final p in await _n.pendingNotificationRequests()) {
        await _n.cancel(p.id);
      }
      if (!on) return;
      final now = DateTime.now();
      final list = <(int, String, String, DateTime, String)>[];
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
            list.add((id++, '💊 ${Data.L('${kSlots[slot]![3]} medicines', '${kSlots[slot]![3]} മരുന്നുകൾ')}', body, at, 'medicines'));
          });
        }
      }
      // still not taken 2 hours later (cancelled automatically when ticked: the list is redone on every change)
      for (final x in list.toList()) {
        if (x.$5 != 'medicines') continue;
        list.add((x.$1 + 5000, '⏰ ${Data.L('Still to take', 'ഇനിയും കഴിക്കാനുണ്ട്')}', x.$3, x.$4.add(const Duration(hours: 2)), 'medicines'));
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
      if (list.isEmpty) return;
      if (!await _allowed()) return;
      for (final x in list.take(120)) {
        await _n.zonedSchedule(x.$1, x.$2, x.$3, tz.TZDateTime.from(x.$4.toUtc(), tz.UTC), x.$5 == 'medicines' ? _details : _alertDetails,
            androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle, payload: x.$5);
      }
    } catch (_) {
    } finally {
      _busy = false;
    }
  }
}
