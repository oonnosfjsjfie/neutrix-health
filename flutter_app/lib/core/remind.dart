// Phone notifications: medicine reminders for the next 2 days (every medical issue, grouped by time),
// plus a refill warning. Redone whenever the data changes or the app goes to the background, so ticked doses
// are skipped. Same times as the website app: 8 AM, 1 PM, 6 PM, 9 PM.
import 'dart:async';

import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:timezone/data/latest_all.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;

import 'care.dart';
import 'data.dart';
import 'kv.dart';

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

  static const _details = NotificationDetails(
    android: AndroidNotificationDetails('meds', 'Medicine reminders',
        channelDescription: 'Reminders to take your medicines', importance: Importance.high, priority: Priority.high),
  );

  static bool _busy = false;
  static Future<void> sync() async {
    if (!_ready || _busy) return;
    _busy = true;
    try {
      await _n.cancelAll();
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
            final body = '${names.take(3).join(', ')}${names.length > 3 ? ' +${names.length - 3}' : ''} · ${issue.title}';
            list.add((id++, '💊 ${Data.L('${kSlots[slot]![3]} medicines', '${kSlots[slot]![3]} മരുന്നുകൾ')}', body, at, 'medicines'));
          });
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
      for (final x in list.take(60)) {
        await _n.zonedSchedule(x.$1, x.$2, x.$3, tz.TZDateTime.from(x.$4.toUtc(), tz.UTC), _details,
            androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle, payload: x.$5);
      }
    } catch (_) {
    } finally {
      _busy = false;
    }
  }
}
