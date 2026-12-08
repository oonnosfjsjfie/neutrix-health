// Reports and the AI pages made from them, saved in exactly the same shape as the website
// (summary.js, history.js, ai-sections.js, visuals.js), so both stay in step.
import 'dart:convert';
import 'dart:typed_data';

import 'package:http/http.dart' as http;

import 'api.dart';
import 'cloud.dart';
import 'data.dart';
import 'tr.dart';

class ReportFile {
  final String name;
  final Uint8List bytes;
  ReportFile(this.name, this.bytes);
  bool get isImage => RegExp(r'\.(jpe?g|png|webp|heic|heif)$', caseSensitive: false).hasMatch(name);
  Map<String, dynamic> get info => {'name': name, 'size': bytes.length};
}

class Reports {
  // shown in: English / Malayalam / Hindi / Tamil (Hindi and Tamil are translated from the English)
  static String get lang => Tr.ui ?? genLang;
  // made in (the AI writes English or Malayalam; the same copy the website keeps)
  static String get genLang => Data.malayalam ? 'Malayalam' : 'English';
  static String now() => DateTime.now().toUtc().toIso8601String();

  // ---------- helpers shared with the website ----------
  static List<Map<String, dynamic>> followups() {
    final l = Data.get('neutrixFollowups');
    return l is List ? l.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : [];
  }

  static String fullText(Map<String, dynamic> r) {
    final sb = StringBuffer('${r['reportText'] ?? ''}');
    for (final f in followups()) {
      final date = '${f['createdAt'] ?? ''}';
      sb.write('\n\n===== LATER REPORT (added ${date.length >= 10 ? date.substring(0, 10) : date}) =====\n${f['text'] ?? ''}');
    }
    return sb.toString();
  }

  static String version(Map<String, dynamic> r, {bool legacy = false}) {
    if (legacy) return '${r['createdAt']}|0';
    return '${r['updatedAt'] ?? r['createdAt']}|${followups().length}';
  }

  // ---------- server calls with files ----------
  static Future<Map<String, dynamic>> _multipart(String path, Map<String, List<ReportFile>> files, Map<String, String> fields) async {
    final req = http.MultipartRequest('POST', Uri.parse('$kServer$path'));
    files.forEach((field, list) {
      for (final f in list) {
        req.files.add(http.MultipartFile.fromBytes(field, f.bytes, filename: f.name));
      }
    });
    req.fields.addAll(fields);
    final res = await http.Response.fromStream(await req.send().timeout(const Duration(seconds: 180)));
    if (res.statusCode >= 400) throw Exception('Server error ${res.statusCode}');
    return Map<String, dynamic>.from(jsonDecode(utf8.decode(res.bodyBytes)));
  }

  /// Photo check before use: 'ok', or a problem the person should fix (blurry, cut off...).
  static Future<Map<String, dynamic>> checkPhoto(ReportFile f) async {
    try {
      return await _multipart('/api/check-photo', {'file': [f]}, {});
    } catch (_) {
      return {'status': 'error'};
    }
  }

  // ---------- first upload ----------
  static Future<String?> summarizeFirst(List<ReportFile> reports, List<ReportFile> bills) async {
    final d = await _multipart('/api/summarize', {'files': reports, 'bills': bills}, {'language': genLang});
    if (d['ok'] == false) return '${d['summary'] ?? 'The AI could not read these files.'}';
    final t = now();
    final record = {
      'summaries': {genLang: d['summary']},
      'reportText': d['transcription'] ?? '',
      'billText': d['bill_text'] ?? '',
      'language': genLang,
      'files': reports.map((f) => f.info).toList(),
      'bills': bills.map((f) => f.info).toList(),
      'dischargeName': reports.map((f) => f.name).join(', '),
      'billName': bills.map((f) => f.name).join(', '),
      'createdAt': t,
      'firstSummary': {genLang: d['summary']},
      'firstFiles': reports.map((f) => f.info).toList(),
      'firstBills': bills.map((f) => f.info).toList(),
      'updates': [],
      'summaryHistory': [
        {'kind': 'first', 'createdAt': t, 'files': [...reports, ...bills].map((f) => f.name).join(', '), 'summary': {genLang: d['summary']}}
      ],
    };
    Data.put('neutrixReport', record);
    Data.put('neutrixPlan', null);
    Data.put('neutrixCheckups', null);
    Data.put('neutrixFollowups', null);
    Data.put('neutrixVisuals', null);
    await _visuals(reports, '', 'first');
    return null;
  }

  // ---------- add more files to the same summary ----------
  static Future<String?> addMore(List<ReportFile> reports, List<ReportFile> bills) async {
    final saved = Data.report();
    if (saved == null) return 'No report yet.';
    final d = await _multipart('/api/summarize', {'files': reports, 'bills': bills}, {
      'language': genLang, 'previous_text': '${saved['reportText'] ?? ''}', 'previous_bill_text': '${saved['billText'] ?? ''}',
    });
    if (d['ok'] == false) return '${d['summary'] ?? 'The AI could not read these files.'}';
    final t = now();
    final files = [...(saved['files'] as List? ?? []), ...reports.map((f) => f.info)];
    final billsAll = [...(saved['bills'] as List? ?? []), ...bills.map((f) => f.info)];
    final record = Map<String, dynamic>.from(saved)
      ..['summaries'] = {genLang: d['summary']}
      ..['reportText'] = (d['transcription'] ?? '').toString().isNotEmpty ? d['transcription'] : saved['reportText']
      ..['billText'] = (d['bill_text'] ?? '').toString().isNotEmpty ? d['bill_text'] : saved['billText']
      ..['language'] = genLang
      ..['files'] = files
      ..['bills'] = billsAll
      ..['dischargeName'] = files.map((f) => (f as Map)['name']).join(', ')
      ..['billName'] = billsAll.map((f) => (f as Map)['name']).join(', ')
      ..['updatedAt'] = t;
    record['firstSummary'] ??= Map<String, dynamic>.from(saved['summaries'] ?? {});
    final hist = (saved['summaryHistory'] as List? ?? []).toList()
      ..add({'kind': 'update', 'createdAt': t, 'files': [...reports, ...bills].map((f) => f.name).join(', '), 'summary': {genLang: d['summary']}});
    record['summaryHistory'] = hist;
    record['updates'] = [
      ...(saved['updates'] as List? ?? []),
      {'createdAt': t, 'files': reports.map((f) => f.info).toList(), 'bills': bills.map((f) => f.info).toList(), 'summary': {genLang: d['summary']}}
    ];
    record['summaryVersion'] = followups().isNotEmpty ? 'partial' : version(record);
    Data.put('neutrixReport', record);
    Data.put('neutrixPlan', null);
    Data.put('neutrixCheckups', null);
    await _visuals(reports, '${saved['reportText'] ?? ''}', 'u${(saved['updates'] as List? ?? []).length}');
    return null;
  }

  // ---------- a new, later report: compare with the earlier ones ----------
  static Future<String?> compareNew(List<ReportFile> files) async {
    final saved = Data.report();
    if (saved == null) return 'No report yet.';
    final d = await _multipart('/api/compare', {'files': files}, {'previous_text': fullText(saved), 'language': genLang});
    if (d['ok'] == false) return '${d['comparison'] ?? 'The AI could not compare these files.'}';
    final id = 'f${DateTime.now().millisecondsSinceEpoch.toRadixString(36)}';
    final list = followups()
      ..add({'id': id, 'createdAt': now(), 'files': files.map((f) => f.info).toList(), 'text': d['new_text'] ?? '', 'comparison': {genLang: d['comparison']}});
    Data.put('neutrixFollowups', list);
    final hint = '${saved['reportText'] ?? ''}';
    await _visuals(files, hint.length > 3000 ? hint.substring(0, 3000) : hint, id);
    return null;
  }

  // ---------- pictures inside PDF reports (X-ray, scans, ECG) ----------
  static Future<void> _visuals(List<ReportFile> files, String hint, String group) async {
    final pdfs = files.where((f) => !f.isImage).toList();
    if (pdfs.isEmpty) return;
    try {
      final d = await _multipart('/api/visuals', {'files': pdfs}, {'report_text': hint.length > 6000 ? hint.substring(0, 6000) : hint});
      final got = (d['visuals'] as List? ?? []).whereType<Map>().toList();
      if (got.isEmpty) return;
      final cur = Data.get('neutrixVisuals');
      final items = ((cur is Map ? cur['items'] : null) as List? ?? []).whereType<Map>().where((v) => v['group'] != group).toList();
      final stamp = DateTime.now().millisecondsSinceEpoch.toRadixString(36);
      for (var i = 0; i < got.length; i++) {
        items.add({...got[i], 'group': group, 'id': '$group-$stamp-$i'});
      }
      Data.put('neutrixVisuals', {'items': items.length > 10 ? items.sublist(items.length - 10) : items});
    } catch (_) {}
  }

  static List<Map<String, dynamic>> visuals() {
    final v = Data.get('neutrixVisuals');
    final l = v is Map ? v['items'] : null;
    return l is List ? l.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : [];
  }

  // ---------- summary in the chosen language ----------
  static Future<String> summaryText() async {
    final r = Data.report();
    if (r == null) return '';
    final map = Map<String, dynamic>.from(r['summaries'] ?? {});
    if ((map[lang] ?? '').toString().isNotEmpty) return '${map[lang]}';
    final src = '${map['English'] ?? map['Malayalam'] ?? ''}';
    if (src.isEmpty) return '';
    final t = await translate(src);
    if (t != null) {
      map[lang] = t;
      r['summaries'] = map;
      Data.put('neutrixReport', r);
      return t;
    }
    return src;
  }

  static Future<String?> translate(String text) async {
    try {
      final d = await Api.post('/api/translate', {'text': text, 'target_language': lang}, timeout: const Duration(seconds: 120));
      return d['ok'] == false ? null : '${d['text'] ?? ''}';
    } catch (_) {
      return null;
    }
  }

  // ---------- medicine plan and check-ups (made once, remade when the reports change) ----------
  static Future<String> aiPage(String storeKey, String url, String field, {bool remake = false}) async {
    final r = Data.report();
    if (r == null) return '';
    final cur = Data.get(storeKey);
    final ver = version(r);
    if (!remake && cur is Map && cur['content'] is Map && cur['version'] == ver) {
      final map = Map<String, dynamic>.from(cur['content']);
      if ((map[lang] ?? '').toString().isNotEmpty) return '${map[lang]}';
      final src = '${map['English'] ?? map['Malayalam'] ?? ''}';
      final t = await translate(src);
      if (t != null) {
        map[lang] = t;
        Data.put(storeKey, {...Map<String, dynamic>.from(cur), 'content': map});
        return t;
      }
      return src;
    }
    final d = await Api.post(url, {'report_text': fullText(r), 'bill_text': '${r['billText'] ?? ''}', 'language': genLang}, timeout: const Duration(seconds: 150));
    if (d['ok'] == false) throw Exception('${d[field] ?? 'The AI could not make this page.'}');
    Data.put(storeKey, {'createdAt': r['createdAt'], 'version': ver, 'madeAt': now(), 'content': {genLang: d[field]}});
    if (lang != genLang) return aiPage(storeKey, url, field);     // Hindi / Tamil: translated from the copy just made
    return '${d[field] ?? ''}';
  }

  // ---------- medicine schedule from the reports (same rules as the website) ----------
  static String _doseKey(Map d) => '${d['medicine']}|${d['strength']}|${d['dose']}|${d['slot']}|${d['duration']}'.toLowerCase();
  static Future<void>? _syncing;

  static Future<void> syncSchedule() {
    final s = _syncing;
    if (s != null) return s;
    final run = _doSync().whenComplete(() => _syncing = null);
    _syncing = run;
    return run;
  }

  static Future<void> _doSync() async {
    final r = Data.report();
    if (r == null) return;
    final saved = Data.schedule();
    final sameIssue = saved != null && saved['reportId'] == r['createdAt'] && Data.versions(saved).any((v) => (v['doses'] as List? ?? []).isNotEmpty);
    final ver = version(r);
    if (sameIssue && (saved!['version'] ?? version(r, legacy: true)) == ver) return;
    final d = await Api.post('/api/schedule', {'report_text': fullText(r), 'bill_text': '${r['billText'] ?? ''}', 'language': genLang}, timeout: const Duration(seconds: 150));
    if (d['ok'] == false) throw Exception('${d['message'] ?? 'Could not make the schedule.'}');
    final doses = (d['doses'] as List? ?? []).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
    final today = Data.dayKey(DateTime.now());
    if (!sameIssue) {
      Data.put('neutrixSchedule', {
        'reportId': r['createdAt'], 'version': ver, 'createdAt': now(), 'startDate': today,
        'versions': [
          {'from': today, 'at': now(), 'doses': [for (var i = 0; i < doses.length; i++) {...doses[i], 'id': 'v0d$i'}]}
        ],
        'ticks': {},
      });
      return;
    }
    final sv = saved!;
    final versions = Data.versions(sv);
    final current = Data.dosesForDay(sv, today);
    final a = doses.map(_doseKey).toList()..sort();
    final b = current.map(_doseKey).toList()..sort();
    if (a.join() != b.join()) {
      final n = versions.length;
      final newDoses = [for (var i = 0; i < doses.length; i++) {...doses[i], 'id': 'v${n}d$i'}];
      var from = today;
      final lastFrom = '${versions.last['from']}';
      if (from.compareTo(lastFrom) < 0) from = lastFrom;
      final ticks = Map<String, dynamic>.from(sv['ticks'] ?? {});
      for (final k in ticks.keys.where((k) => k.compareTo(from) >= 0).toList()) {
        final day = Map<String, dynamic>.from(ticks[k] ?? {});
        final carried = <String, dynamic>{};
        for (final nd in newDoses) {
          for (final od in current) {
            if (od['medicine'] == nd['medicine'] && od['slot'] == nd['slot'] && day[od['id']] != null) {
              carried['${nd['id']}'] = day[od['id']];
              break;
            }
          }
        }
        ticks[k] = carried;
      }
      sv['ticks'] = ticks;
      versions.add({'from': from, 'at': now(), 'doses': newDoses});
      sv['versions'] = versions;
    }
    sv['version'] = ver;
    Data.put('neutrixSchedule', sv);
  }

  // ---------- "Where it says this": the lines of the report that mention something ----------
  static List<String> whereItSays(String words) {
    final r = Data.report();
    if (r == null) return [];
    final keys = words.toLowerCase().replaceAll(RegExp(r'^(tab|cap|inj|syp|syr)\.?\s+'), '').split(RegExp(r'\s+')).where((w) => w.length >= 3).toList();
    if (keys.isEmpty) return [];
    final lines = fullText(r).split('\n').map((l) => l.trim()).where((l) => l.isNotEmpty).toList();
    return lines.where((l) => l.toLowerCase().contains(keys.first)).take(6).toList();
  }
}
