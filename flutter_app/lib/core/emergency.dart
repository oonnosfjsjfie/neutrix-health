// Emergency card data and link, the same as the website (doctor-card.js): covers ALL medical issues.
// The details go inside the link after "#" (deflate + base64url), so nothing is stored online. Scanning the QR
// opens the website's emergency.html, which shows them to whoever is helping.
import 'dart:convert';
import 'dart:io';

import 'care.dart';
import 'cloud.dart';
import 'data.dart';
import 'reports.dart';

class Emergency {
  static List<({String title, List<String> found, List<({String name, String strength, String dose, List<String> slots})> meds, String text})> allIssues() {
    final today = Data.dayKey(DateTime.now());
    return Data.issuesOf(Data.activePerson()).map((iss) {
      final rec = Data.get('neutrixReport', iss.id);
      final sch = Data.schedule(iss.id);
      var meds = <({String name, String strength, String dose, List<String> slots})>[];
      if (rec is Map && sch != null) meds = Data.medGroups(Data.dosesForDay(sch, today));
      var text = '';
      try {
        if (rec is Map) text = Reports.fullText(Map<String, dynamic>.from(rec));
      } catch (_) {}
      final bm = Data.get('neutrixBodyMap', iss.id);
      final areas = bm is Map && bm['data'] is Map && bm['data']['areas'] is List ? bm['data']['areas'] as List : const [];
      final found = areas.whereType<Map>().map((a) => '${a['label'] ?? ''}').where((x) => x.isNotEmpty).toList();
      return (title: iss.title.trim(), found: found, meds: meds, text: text);
    }).toList();
  }

  static bool _bad(String x) => x.isEmpty || RegExp(r'^(none|other|select|not provided)', caseSensitive: false).hasMatch(x);

  static Map<String, dynamic> data() {
    final p = Data.profile();
    final iss = allIssues();
    final seen = <String>{};
    final all = <({String name, String strength, String dose, List<String> slots})>[];
    for (final i in iss) {
      for (final m in i.meds) {
        if (seen.add('${m.name}|${m.strength}'.toLowerCase().replaceAll(RegExp(r'\s+'), ' '))) all.add(m);
      }
    }
    final meds = all.take(20).map((m) => [
          '${m.name.replaceFirst(RegExp(r'^(tab|cap|inj|syp|syr)\.?\s+', caseSensitive: false), '')} ${m.strength}'.trim(),
          [m.dose, m.slots.where((s) => s != 'unclear').join(' & ')].where((x) => x.isNotEmpty).join(', '),
        ]).toList();
    final lines = iss.map((i) {
      final extra = i.found.map((x) => x.trim()).where((x) => !_bad(x) && x.toLowerCase() != i.title.toLowerCase()).toSet().toList();
      return i.title.isNotEmpty ? i.title + (extra.isNotEmpty ? ': ${extra.join(', ')}' : '') : extra.join(', ');
    }).where((l) => l.isNotEmpty).toList();
    final pc = '${p['condition'] ?? p['conditions'] ?? ''}'.trim();
    if (!_bad(pc) && !lines.any((l) => l.toLowerCase().contains(pc.toLowerCase()))) lines.insert(0, pc);
    var cond = lines.join('\n');
    if (cond.length > 450) cond = cond.substring(0, 450);
    final d = <String, dynamic>{
      'n': p['patientName'] ?? '', 'g': p['gender'] ?? '', 'a': '${p['age'] ?? ''}', 'b': p['dob'] ?? '', 'bg': p['bloodGroup'] ?? '',
      'al': '${p['allergies'] ?? ''}'.isEmpty ? 'Not recorded' : p['allergies'], 'c': cond, 'm': meds, 'u': DateTime.now().toIso8601String().substring(0, 10),
    };
    // short alerts for whoever helps, only from the medicines and reports
    final gen = all.map((m) => Care.generic(m.name)).toList();
    final thin = gen.where(['aspirin', 'clopidogrel', 'ticagrelor', 'prasugrel', 'warfarin', 'acenocoumarol', 'apixaban', 'rivaroxaban', 'dabigatran'].contains).toSet().toList();
    final lowSugar = gen.where(['glimepiride', 'gliclazide', 'glibenclamide', 'glipizide'].contains).toSet().toList();
    if (all.any((m) => RegExp(r'insulin|mixtard|lantus|huminsulin|novomix|actrapid', caseSensitive: false).hasMatch(m.name))) lowSugar.add('insulin');
    final rtext = iss.map((i) => i.text).join('\n');
    final devices = [
      ['stent', r'\bstent'], ['pacemaker', r'pacemaker'], ['ICD (defibrillator)', r'\bicd\b|defibrillator implant'],
      ['artificial heart valve', r'valve replacement|\b(avr|mvr)\b|prosthetic valve'], ['joint replacement', r'(knee|hip|joint) replacement|arthroplasty'],
    ].where((x) => RegExp(x[1], caseSensitive: false).hasMatch(rtext)).map((x) => x[0]).toList();
    final w = [
      if (thin.isNotEmpty) ['bleed', thin.join(', ')],
      if (lowSugar.isNotEmpty) ['sugar', lowSugar.toSet().join(', ')],
      if (devices.isNotEmpty) ['device', devices.join(', ')],
    ];
    if (w.isNotEmpty) d['w'] = w;
    final cgPhone = '${p['caregiverPhone'] ?? ''}' == 'Not provided' ? '' : '${p['caregiverPhone'] ?? ''}';
    if ('${p['caregiverName'] ?? ''}'.isNotEmpty || cgPhone.isNotEmpty || '${p['caregiverEmail'] ?? ''}'.isNotEmpty) {
      d['cg'] = {'n': p['caregiverName'] ?? '', 'p': cgPhone, 'e': p['caregiverEmail'] ?? ''};
    }
    // Trusted person (optional, from the profile): only when a number was typed
    final tPhone = '${p['trustedPhone'] ?? ''}'.trim();
    if (tPhone.isNotEmpty) d['tc'] = {'n': '${p['trustedName'] ?? ''}'.trim(), 'p': tPhone};
    d.removeWhere((k, v) => v == '' || (v is List && v.isEmpty));
    return d;
  }

  static String link(Map<String, dynamic> d) {
    final raw = utf8.encode(jsonEncode(d));
    var tag = 'j';
    List<int> bytes = raw;
    try {
      final z = ZLibCodec(raw: true, level: 9).encode(raw);
      if (z.length < raw.length) {
        tag = 'z';
        bytes = z;
      }
    } catch (_) {}
    return '$kServer/emergency.html#$tag.${base64Url.encode(bytes).replaceAll('=', '')}';
  }

  /// What is missing from the card (so the person can fill it in).
  static List<String> missing(Map<String, dynamic> d) => [
        if (d['n'] == null) 'Your name',
        if (d['bg'] == null) 'Blood group',
        if (d['al'] == null || d['al'] == 'Not recorded' || d['al'] == 'None reported') 'Allergies (write "None" if you have none)',
        if (d['m'] == null) 'Your medicines (make the schedule in Medicines)',
      ];
}
