// My Care rules, the same as the website (nx-care.js): warning signs, medicine safety check, this week,
// refills, food tips and missed-dose help. Fixed, checked medical guidance (no AI), so it works offline.
// The tables and the English/Malayalam words come from assets/care_data.json, made from the website's code
// by tool/gen_care.js, so both always say the same thing. Nothing here ever tells anyone to stop a medicine.
import 'dart:convert';

import 'package:flutter/services.dart';

import 'data.dart';
import 'reports.dart';

class SafetyIssue {
  final String level, title, text; // level: high | check
  SafetyIssue(this.level, this.title, this.text);
}

class Refill {
  final String key, name, strength;
  final double perDay;
  final int? count, daysLeft;
  final double? left;
  final String? runsOut;
  Refill({required this.key, required this.name, required this.strength, required this.perDay, this.count, this.left, this.daysLeft, this.runsOut});
  bool get low => daysLeft != null && daysLeft! <= 5;
}

class Care {
  static Map<String, dynamic> _d = {};
  static Future<void> load() async {
    try {
      _d = jsonDecode(await rootBundle.loadString('assets/care_data.json')) as Map<String, dynamic>;
    } catch (_) {}
  }

  /// English text -> Malayalam (from the website) when the app is in Malayalam. {0}, {1}… are filled from [a].
  static String tr(String en, [List<Object?> a = const []]) {
    var t = en;
    if (Data.malayalam) {
      final m = _d['ml'];
      if (m is Map && m[en] is String) t = m[en] as String;
    }
    for (var i = 0; i < a.length; i++) {
      t = t.replaceAll('{$i}', '${a[i] ?? ''}');
    }
    return t;
  }

  static String _pick(dynamic pair) => pair is List && pair.isNotEmpty ? '${Data.malayalam && pair.length > 1 ? pair[1] : pair[0]}' : '';
  static Map<String, dynamic> _map(String k) => _d[k] is Map ? Map<String, dynamic>.from(_d[k]) : {};
  static List<String> _group(String g) => ((_map('groups')[g] as List?) ?? []).map((e) => '$e').toList();

  // ---------- names ----------
  static String norm(String s) => s.toLowerCase().replaceAll(RegExp(r'[^a-z0-9ഀ-ൿ.]+'), ' ').trim();
  static final _junk = RegExp(r'\b(tab|tablet|tabs|cap|capsule|caps|inj|injection|syp|syr|syrup|oint|ointment|drops?|sr|xl|er|cr|od|mg|mcg|ml|g|iu|units?)\b');
  static List<String> keyWords(String name) =>
      norm(name).replaceAll(_junk, ' ').split(RegExp(r'\s+')).where((w) => w.length >= 3 && !RegExp(r'^\d').hasMatch(w)).toList();

  static String generic(String name) {
    final words = keyWords(name);
    final brands = _map('brands');
    for (final w in words) {
      if (brands[w] != null) return '${brands[w]}';
    }
    final n = norm(name);
    if (n.contains('isosorbide')) return n.contains('mono') ? 'isosorbide mononitrate' : 'isosorbide dinitrate';
    return words.isNotEmpty ? words.first : n;
  }

  static double? strengthMg(String? s) {
    final m = RegExp(r'(\d+(?:\.\d+)?)\s*(mg|mcg|µg|g)\b').firstMatch((s ?? '').toLowerCase().replaceAll(',', ''));
    if (m == null) return null;
    final n = double.parse(m[1]!);
    return m[2] == 'g' ? n * 1000 : (m[2] == 'mcg' || m[2] == 'µg') ? n / 1000 : n;
  }

  static double unitsPerDose(Map d) {
    final s = '${d['dose'] ?? ''}'.toLowerCase();
    if (RegExp(r'half|½|0\.5').hasMatch(s)) return .5;
    final m = RegExp(r'(\d+(?:\.\d+)?)').firstMatch(s);
    return m == null ? 1 : double.parse(m[1]!);
  }

  // ---------- medicine safety check ----------
  static List<SafetyIssue> safety(List<Map<String, dynamic>> doses) {
    final out = <SafetyIssue>[];
    final names = <String, Set<String>>{};
    final byG = <String, List<Map<String, dynamic>>>{};
    for (final d in doses) {
      final g = generic('${d['medicine'] ?? ''}');
      if (g.isEmpty) continue;
      names.putIfAbsent(g, () => {}).add('${d['medicine']}'.trim());
      byG.putIfAbsent(g, () => []).add(d);
    }
    final gs = byG.keys.toSet();
    // 1. unusual doses
    final maxDose = _map('maxDose');
    byG.forEach((g, ds) {
      final max = (maxDose[g] as num?)?.toDouble();
      if (max == null) return;
      for (final d in ds) {
        final mg = strengthMg('${d['strength'] ?? ''}');
        if (mg == null) continue;
        if (mg * unitsPerDose(d) > max * 1.001) {
          final maxTxt = max >= 1 ? '${_num(max)} mg' : '${_num(max * 1000)} mcg';
          out.add(SafetyIssue('check', tr('Unusual dose: {0} {1}', [d['medicine'], d['strength']]),
              tr('This is more than the usual maximum single dose for adults ({0}). It may be right for you, but please confirm it with your doctor or pharmacist before you take it.', [maxTxt])));
        }
      }
    });
    // 2. the same medicine under two names, or twice at the same time
    byG.forEach((g, ds) {
      final n = names[g]!;
      if (n.length > 1) {
        out.add(SafetyIssue('high', tr('Same medicine twice? {0}', [n.join(' + ')]),
            tr('These look like the same medicine ({0}) under different names. Taking both could mean a double dose. Ask your pharmacist before taking both.', [g])));
      }
      final slots = <String, int>{};
      for (final d in ds) {
        slots['${d['slot']}'] = (slots['${d['slot']}'] ?? 0) + 1;
      }
      if (n.length == 1 && slots.values.any((c) => c > 1)) {
        out.add(SafetyIssue('check', tr('{0} is listed twice at the same time', [n.first]), tr('Check with your pharmacist whether this should be one dose or two.')));
      }
    });
    // 3. well-known risky combinations (often on purpose: always "confirm", never "stop")
    List<String> has(String g) => gs.where(_group(g).contains).toList();
    for (final p in (_d['pairs'] as List? ?? []).whereType<Map>()) {
      final a = has('${p['a']}'), b = has('${p['b']}');
      if (a.isNotEmpty && b.isNotEmpty && (p['a'] != p['b'] || a.length > 1)) {
        final words = Data.malayalam ? p['ml'] : p['en'];
        out.add(SafetyIssue('${p['level']}', '${words[0]}', '${words[1]}'));
      }
    }
    final why = tr(' Doctors sometimes prescribe this on purpose. Do not stop anything yourself: ask your doctor or pharmacist to confirm.');
    if ((has('acei').isNotEmpty || has('arb').isNotEmpty) && has('ksparing').isNotEmpty) {
      out.add(SafetyIssue('check', tr('Can raise potassium'), tr(_longText('This combination is common'))));
    }
    if (gs.contains('clopidogrel') && has('ppiWeak').isNotEmpty) {
      out.add(SafetyIssue('check', tr('Clopidogrel with omeprazole / esomeprazole'), tr(_longText('Omeprazole and esomeprazole'))));
    }
    if (has('statinCyp').isNotEmpty && gs.contains('clarithromycin')) {
      out.add(SafetyIssue('check', tr('Statin with clarithromycin'), tr(_longText('Clarithromycin can raise')) + why));
    }
    out.sort((x, y) => (x.level == 'high' ? 0 : 1).compareTo(y.level == 'high' ? 0 : 1));
    return out;
  }

  /// The full English key that starts with these words (long texts live only in care_data.json).
  static String keyStarting(String start) => _longText(start);
  static String _longText(String start) {
    final m = _d['ml'];
    if (m is Map) {
      for (final k in m.keys) {
        if ('$k'.startsWith(start)) return '$k';
      }
    }
    return start;
  }

  static String _num(double v) => v == v.roundToDouble() ? '${v.round()}' : '$v';

  // ---------- conditions in the report ----------
  static String reportTextAll() {
    final r = Data.report();
    if (r == null) return '';
    final sums = r['summaries'] is Map ? (r['summaries'] as Map).values.join(' ') : '';
    final fol = Reports.followups().map((f) => '${f['text'] ?? ''}').join(' ');
    return '$sums ${r['reportText'] ?? ''} $fol'.toLowerCase();
  }

  static List<Map<String, dynamic>> medsNow() {
    final s = Data.schedule();
    return s == null ? [] : Data.dosesForDay(s, Data.dayKey(DateTime.now()));
  }

  static List<Map<String, dynamic>> conditions() {
    final t = reportTextAll();
    final list = (_d['conditions'] as List? ?? []).whereType<Map>().map((c) => Map<String, dynamic>.from(c)).where((c) => RegExp('${c['re']}').hasMatch(t)).toList();
    final meds = medsNow().map((d) => generic('${d['medicine']}')).toSet();
    final thin = [..._group('anticoag'), ..._group('antiplatelet')];
    if (meds.any(thin.contains) || RegExp(r'warfarin|apixaban|rivaroxaban|dabigatran|clopidogrel|ticagrelor|acitrom|heparin|enoxaparin').hasMatch(t)) {
      if (_d['bleed'] is Map) list.add(Map<String, dynamic>.from(_d['bleed']));
    }
    return list;
  }

  static Set<String> conditionKeys() => conditions().map((c) => '${c['key']}').toSet();

  /// [{name, signs}] for "When to get help now".
  static List<({String name, List<String> signs})> warnings() => conditions()
      .map((c) => (name: _pick(c['name']), signs: (c['signs'] as List? ?? []).map(_pick).toList()))
      .toList();

  static List<String> generalSigns() => [
        tr('Fainting, or suddenly very confused or drowsy'),
        tr('Severe breathlessness or chest pain'),
        tr('Anything that feels like an emergency'),
      ];

  /// Readings saved in the tracker that need help now.
  static List<String> urgentReadings() {
    final list = Data.tracker();
    if (list.isEmpty) return [];
    final last = list.last;
    final at = DateTime.tryParse('${last['at']}');
    if (at == null || DateTime.now().difference(at).inHours > 48) return [];
    final out = <String>[];
    final bp = RegExp(r'(\d{2,3})\s*/\s*(\d{2,3})').firstMatch('${last['bp'] ?? ''}');
    if (bp != null && (int.parse(bp[1]!) >= 180 || int.parse(bp[2]!) >= 120)) {
      out.add(tr(_longText('Your last blood pressure was'), [bp[1], bp[2]]));
    }
    final sugar = double.tryParse('${last['sugar'] ?? ''}');
    if (sugar != null && sugar > 0 && sugar < 70) out.add(tr('Your last sugar was {0} mg/dL (low). Take sugar or glucose now and check again in 15 minutes. Get help if it stays low or you feel confused.', [_num(sugar)]));
    if (sugar != null && sugar > 300) out.add(tr('Your last sugar was {0} mg/dL (very high). Call your doctor today, and get help now if you are vomiting, very drowsy or breathing fast.', [_num(sugar)]));
    final temp = double.tryParse('${last['temp'] ?? ''}');
    if (temp != null && ((temp > 45 && temp >= 103) || (temp <= 45 && temp >= 39.4))) {
      out.add(tr('Your last temperature was {0}. A high fever after a hospital stay needs a call to your doctor today.', [_num(temp)]));
    }
    return out;
  }

  // ---------- lines from the report itself ----------
  static List<String> source(List<String> terms) {
    final ts = terms.map(norm).where((t) => t.isNotEmpty).toList();
    if (ts.isEmpty) return [];
    final r = Data.report();
    if (r == null) return [];
    final texts = ['${r['reportText'] ?? ''}', '${r['billText'] ?? ''}', ...Reports.followups().map((f) => '${f['text'] ?? ''}')];
    final hits = <({double score, String line})>[];
    for (final text in texts) {
      for (final line in text.split(RegExp(r'\n+')).map((l) => l.trim()).where((l) => l.isNotEmpty)) {
        final n = norm(line);
        final found = ts.where(n.contains).length;
        if (found == 0) continue;
        if (found < (ts.length < 2 ? ts.length : 2) && ts.length > 1 && !n.contains(ts.first)) continue;
        hits.add((score: found * 10 + (n.contains(ts.first) ? 5 : 0) - (line.length > 300 ? 300 : line.length) / 100, line: line));
      }
    }
    hits.sort((a, b) => b.score.compareTo(a.score));
    final seen = <String>{};
    return hits.map((h) => h.line).where(seen.add).take(3).toList();
  }

  // ---------- food tips ----------
  static ({List<String> tips, List<String> said}) diet() {
    final t = '${reportTextAll()} ${medsNow().map((d) => '${d['medicine']}').join(' ').toLowerCase()}';
    final tips = <String>[];
    for (final d in (_d['diet'] as List? ?? []).whereType<Map>()) {
      if (RegExp('${d['re']}').hasMatch(t)) {
        for (final x in (d['tips'] as List? ?? [])) {
          final s = _pick(x);
          if (!tips.contains(s)) tips.add(s);
        }
      }
    }
    final said = <String>[];
    for (final w in ['diet', 'salt', 'fluid']) {
      for (final l in source([w])) {
        if (!said.contains(l)) said.add(l);
      }
    }
    return (tips: tips, said: said.take(4).toList());
  }

  // ---------- this week ----------
  static ({List<({String day, int due, int taken})> days, int due, int taken, int? pct})? adherence(int n) {
    final s = Data.schedule();
    if (s == null) return null;
    final today = Data.dayKey(DateTime.now());
    final start = '${s['startDate'] ?? today}';
    final days = <({String day, int due, int taken})>[];
    for (var i = n - 1; i >= 0; i--) {
      final k = Data.dayKeyShift(today, -i);
      if (k.compareTo(start) < 0) continue;
      final ds = Data.dosesForDay(s, k);
      final t = Data.ticks(s, k);
      days.add((day: k, due: ds.length, taken: ds.where((d) => t.containsKey('${d['id']}')).length));
    }
    final past = days.where((d) => d.day.compareTo(today) < 0);
    final due = past.fold<int>(0, (a, d) => a + d.due), taken = past.fold<int>(0, (a, d) => a + d.taken);
    return (days: days, due: due, taken: taken, pct: due == 0 ? null : (taken / due * 100).round());
  }

  // ---------- refills ----------
  static List<Refill> refills() {
    final saved = Data.get('neutrixRefills') is Map ? Map<String, dynamic>.from(Data.get('neutrixRefills')) : <String, dynamic>{};
    final by = <String, ({String name, String strength, double perDay})>{};
    for (final d in medsNow()) {
      final k = generic('${d['medicine']}');
      final e = by[k];
      by[k] = (name: e?.name ?? '${d['medicine']}', strength: e?.strength ?? '${d['strength'] ?? ''}', perDay: (e?.perDay ?? 0) + unitsPerDose(d));
    }
    final today = Data.dayKey(DateTime.now());
    return by.entries.map((en) {
      final e = en.value, s = saved[en.key];
      final count = s is Map ? (s['count'] as num?)?.toDouble() : null;
      if (count == null || count == 0 || e.perDay == 0) return Refill(key: en.key, name: e.name, strength: e.strength, perDay: e.perDay);
      final since = Data.keyToDate(today).difference(Data.keyToDate('${s['setOn'] ?? today}')).inDays;
      final left = (count - e.perDay * (since < 0 ? 0 : since)).clamp(0, double.infinity).toDouble();
      final daysLeft = (left / e.perDay).floor();
      return Refill(key: en.key, name: e.name, strength: e.strength, perDay: e.perDay, count: count.round(), left: (left * 10).round() / 10,
          daysLeft: daysLeft, runsOut: Data.dayKeyShift(today, daysLeft));
    }).toList();
  }

  static void setRefill(String key, String count) {
    final saved = Data.get('neutrixRefills') is Map ? Map<String, dynamic>.from(Data.get('neutrixRefills')) : <String, dynamic>{};
    final n = num.tryParse(count.trim());
    if (n == null || n <= 0) {
      saved.remove(key);
    } else {
      saved[key] = {'count': n, 'setOn': Data.dayKey(DateTime.now())};
    }
    Data.put('neutrixRefills', saved);
  }

  // ---------- missed dose ----------
  static ({List<String> said, List<String> tips}) missedHelp(Map dose) {
    final name = '${dose['medicine'] ?? ''}';
    final g = generic(name);
    final said = <String>[];
    for (final l in [...source([...keyWords(name).take(1), 'miss']), ...source(['missed', 'dose'])]) {
      if (!said.contains(l)) said.add(l);
    }
    final tips = [tr('Do not take two doses at once to make up for the one you missed.'), tr(_longText('For many medicines, the leaflet says'))];
    if (['metformin', 'glimepiride', 'gliclazide', 'sitagliptin', 'vildagliptin', 'empagliflozin', 'dapagliflozin'].contains(g) || norm(name).contains('insulin')) {
      tips.add(tr('Sugar medicines and insulin: never take extra to catch up, and do not take them without food. Ask your doctor what to do.'));
    }
    if (_group('anticoag').contains(g) || _group('antiplatelet').contains(g)) {
      tips.add(tr('Blood thinners: these are especially important. If you miss more than one dose, call your doctor.'));
    }
    return (said: said.take(2).toList(), tips: tips);
  }
}
