// Health Connect (Android): BP, blood sugar, weight, temperature and pulse from watches, smart BP machines and
// glucometer apps go into the Recovery Tracker by themselves, plus today's steps. Read only; nothing is written
// back. Each reading is added once (its Health Connect id is remembered). Checked when the app opens and every
// 30 minutes while it is open, once the person has turned it on in the tracker.
import 'package:health/health.dart';

import 'data.dart';
import 'kv.dart';

class HealthImport {
  static final _h = Health();
  static bool _configured = false;
  static bool _busy = false;

  static const types = [
    HealthDataType.BLOOD_PRESSURE_SYSTOLIC,
    HealthDataType.BLOOD_PRESSURE_DIASTOLIC,
    HealthDataType.BLOOD_GLUCOSE,
    HealthDataType.WEIGHT,
    HealthDataType.BODY_TEMPERATURE,
    HealthDataType.HEART_RATE,
    HealthDataType.STEPS,
  ];

  static bool get on => KV.i.get('nxHealthOn') == '1';

  static Future<void> _cfg() async {
    if (_configured) return;
    await _h.configure();
    _configured = true;
  }

  /// 'ok', 'missing' (Health Connect app not installed / needs update) or 'unsupported'
  static Future<String> available() async {
    try {
      await _cfg();
      final st = await _h.getHealthConnectSdkStatus();
      if (st == HealthConnectSdkStatus.sdkAvailable) return 'ok';
      if (st == HealthConnectSdkStatus.sdkUnavailableProviderUpdateRequired) return 'missing';
      return 'missing';
    } catch (_) {
      return 'unsupported';
    }
  }

  static Future<void> install() async {
    try {
      await _cfg();
      await _h.installHealthConnect();
    } catch (_) {}
  }

  /// Asks Health Connect for read access. Returns true when allowed (then imports straight away).
  static Future<bool> connect() async {
    try {
      await _cfg();
      final ok = await _h.requestAuthorization(types, permissions: types.map((_) => HealthDataAccess.READ).toList());
      if (!ok) return false;
      KV.i.set('nxHealthOn', '1');
      await sync(force: true);
      return true;
    } catch (_) {
      return false;
    }
  }

  static void disconnect() => KV.i.set('nxHealthOn', '0');

  static double? _num(HealthDataPoint p) {
    final v = p.value;
    return v is NumericHealthValue ? v.numericValue.toDouble() : null;
  }

  static String _fmt(double v, [int digits = 1]) => v == v.roundToDouble() ? v.round().toString() : v.toStringAsFixed(digits);

  /// Adds new readings from the last 7 days. Returns how many were added.
  static Future<int> sync({bool force = false}) async {
    if (!on || _busy) return 0;
    final last = int.tryParse(KV.i.get('nxHealthAt') ?? '') ?? 0;
    if (!force && DateTime.now().millisecondsSinceEpoch - last < 10 * 60 * 1000) return 0;
    _busy = true;
    try {
      await _cfg();
      final now = DateTime.now();
      final from = now.subtract(const Duration(days: 7));
      var pts = await _h.getHealthDataFromTypes(types: types.where((t) => t != HealthDataType.STEPS).toList(), startTime: from, endTime: now);
      pts = _h.removeDuplicates(pts);
      final seenRaw = KV.i.json('nxHealthSeen');
      final seen = seenRaw is List ? seenRaw.map((e) => '$e').toSet() : <String>{};
      final sys = pts.where((p) => p.type == HealthDataType.BLOOD_PRESSURE_SYSTOLIC).toList();
      final dia = pts.where((p) => p.type == HealthDataType.BLOOD_PRESSURE_DIASTOLIC).toList();
      final hr = pts.where((p) => p.type == HealthDataType.HEART_RATE).toList();
      final added = <Map<String, dynamic>>[];
      Map<String, dynamic> entry(DateTime at) => {'at': at.toUtc().toIso8601String(), 'symptoms': 'None', 'meds': '', 'source': 'Health Connect'};
      String? pulseNear(DateTime at) {
        final near = hr.where((p) => p.dateFrom.difference(at).inMinutes.abs() <= 10).toList();
        if (near.isEmpty) return null;
        final v = _num(near.first);
        return v == null ? null : v.round().toString();
      }

      // blood pressure: systolic + diastolic taken together
      for (final s in sys) {
        final id = 'bp|${s.uuid}';
        if (seen.contains(id)) continue;
        final d = dia.where((x) => x.dateFrom.difference(s.dateFrom).inSeconds.abs() <= 60).toList();
        final sv = _num(s), dv = d.isEmpty ? null : _num(d.first);
        if (sv == null || dv == null) continue;
        final e = entry(s.dateFrom)..['bp'] = '${sv.round()}/${dv.round()}';
        final p = pulseNear(s.dateFrom);
        if (p != null) e['pulse'] = p;
        added.add(e);
        seen.add(id);
      }
      for (final p in pts) {
        final id = '${p.type.name}|${p.uuid}';
        if (seen.contains(id)) continue;
        final v = _num(p);
        if (v == null) continue;
        Map<String, dynamic>? e;
        if (p.type == HealthDataType.BLOOD_GLUCOSE) {
          // Health Connect gives mg/dL on Android; very small numbers are mmol/L
          final mg = v < 35 ? v * 18 : v;
          e = entry(p.dateFrom)..['sugar'] = mg.round().toString();
        } else if (p.type == HealthDataType.WEIGHT) {
          e = entry(p.dateFrom)..['weight'] = _fmt(v);
        } else if (p.type == HealthDataType.BODY_TEMPERATURE) {
          e = entry(p.dateFrom)..['temp'] = _fmt(v * 9 / 5 + 32);   // the tracker uses °F
        }
        if (e != null) {
          added.add(e);
          seen.add(id);
        }
      }
      // today's steps (shown in the tracker; one number per day)
      try {
        final start = DateTime(now.year, now.month, now.day);
        final steps = await _h.getTotalStepsInInterval(start, now);
        if (steps != null) {
          final m = KV.i.json('neutrixSteps');
          final map = m is Map ? Map<String, dynamic>.from(m) : <String, dynamic>{};
          map[Data.dayKey(now)] = steps;
          final keep = map.keys.toList()..sort();
          for (final k in keep.take(keep.length > 60 ? keep.length - 60 : 0)) {
            map.remove(k);
          }
          KV.i.setJson('neutrixSteps', map);
        }
      } catch (_) {}
      if (added.isNotEmpty) {
        added.sort((a, b) => '${a['at']}'.compareTo('${b['at']}'));
        final l = Data.tracker()..addAll(added);
        l.sort((a, b) => '${a['at']}'.compareTo('${b['at']}'));
        Data.put('neutrixTracker', l);
      }
      KV.i.setJson('nxHealthSeen', seen.toList().reversed.take(800).toList());
      KV.i.set('nxHealthAt', '${DateTime.now().millisecondsSinceEpoch}');
      return added.length;
    } catch (_) {
      return 0;
    } finally {
      _busy = false;
    }
  }

  static int? stepsToday() {
    final m = KV.i.json('neutrixSteps');
    final v = m is Map ? m[Data.dayKey(DateTime.now())] : null;
    return v is num ? v.toInt() : null;
  }
}
