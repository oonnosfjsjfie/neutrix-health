// Neutrix data rules, ported from the website (issue-scope.js, common.js) so both read the same saved data.
import 'kv.dart';

const List<String> kPerIssueKeys = [
  'neutrixReport', 'neutrixPlan', 'neutrixCheckups', 'neutrixSchedule', 'neutrixChat', 'neutrixFollowups',
  'neutrix_meds', 'neutrixExercises', 'neutrixExerciseLog', 'neutrixTracker', 'neutrixBriefLog',
  'neutrixProgressReport', 'neutrixVisuals', 'neutrixHistory', 'neutrixBodyMap', 'neutrixCheckupStatus',
  'neutrixLabTrends', 'neutrixSymptoms', 'neutrixRefills', 'neutrixShare', 'neutrixTeachBack',
];

const Map<String, List<Object>> kSlots = {
  // slot: [hour, English label, Malayalam label, time]
  'morning': [8, 'Morning', 'രാവിലെ', '8 AM'],
  'afternoon': [13, 'Afternoon', 'ഉച്ച', '1 PM'],
  'evening': [18, 'Evening', 'വൈകിട്ട്', '6 PM'],
  'night': [21, 'Night', 'രാത്രി', '9 PM'],
};

class Issue {
  final Map<String, dynamic> raw;
  Issue(this.raw);
  String get id => '${raw['id']}';
  String get title => '${raw['title'] ?? ''}';
  String get icon => '${raw['icon'] ?? '🩺'}';
  String get hospital => '${raw['hospital'] ?? ''}';
  String get startDate => '${raw['startDate'] ?? ''}';
}

class Data {
  static bool get malayalam => KV.i.get('neutrixLang') == 'Malayalam';
  static String L(String en, String ml) => malayalam ? ml : en;

  // ---------- issues ----------
  static List<Issue> issues() {
    final l = KV.i.json('neutrixIssues');
    if (l is! List) return [];
    return l.whereType<Map>().map((m) => Issue(Map<String, dynamic>.from(m))).toList();
  }

  static Issue? active() {
    final id = KV.i.get('neutrixActiveIssue');
    for (final i in issues()) {
      if (i.id == id) return i;
    }
    return null;
  }

  static void setActive(String id) => KV.i.set('neutrixActiveIssue', id);

  static String newId() {
    final t = DateTime.now().millisecondsSinceEpoch.toRadixString(36);
    final r = (DateTime.now().microsecond * 7919 % 1679616).toRadixString(36).padLeft(4, '0');
    return 'i$t$r';
  }

  static Issue addIssue({required String title, required String category, required String icon, String startDate = '', String hospital = '', String notes = ''}) {
    final list = (KV.i.json('neutrixIssues') as List?)?.toList() ?? [];
    final issue = {
      'id': newId(),
      'createdAt': DateTime.now().toUtc().toIso8601String(),
      'title': title, 'category': category, 'icon': icon, 'startDate': startDate, 'hospital': hospital, 'notes': notes,
    };
    list.add(issue);
    KV.i.setJson('neutrixIssues', list);
    return Issue(issue);
  }

  // ---------- per-issue keys (key::issueId) ----------
  static String scoped(String key, [String? issueId]) {
    final id = issueId ?? KV.i.get('neutrixActiveIssue');
    return kPerIssueKeys.contains(key) && id != null ? '$key::$id' : key;
  }

  static dynamic get(String key, [String? issueId]) => KV.i.json(scoped(key, issueId));
  static void put(String key, Object? value, [String? issueId]) => KV.i.setJson(scoped(key, issueId), value);

  // ---------- profile ----------
  static Map<String, dynamic> profile() {
    final p = KV.i.json('neutrix_hospital_profile');
    return p is Map ? Map<String, dynamic>.from(p) : {};
  }

  static String firstName() {
    final n = '${profile()['patientName'] ?? ''}'.trim();
    return n.isEmpty ? '' : n.split(RegExp(r'\s+')).first;
  }

  // ---------- report ----------
  static Map<String, dynamic>? report() {
    final r = get('neutrixReport');
    if (r is! Map) return null;
    final m = Map<String, dynamic>.from(r);
    if (m['summaries'] is! Map) {
      m['summaries'] = {if (m['summary'] != null) (m['language'] ?? 'English'): m['summary']};
    }
    return m;
  }

  static String localized(dynamic map) {
    if (map is! Map) return '';
    final lang = malayalam ? 'Malayalam' : 'English';
    return '${map[lang] ?? map['English'] ?? map['Malayalam'] ?? ''}';
  }

  // ---------- dates ----------
  static String dayKey(DateTime d) =>
      '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

  static DateTime keyToDate(String k) {
    final p = k.split('-').map(int.parse).toList();
    return DateTime(p[0], p[1], p[2]);
  }

  static String dayKeyShift(String key, int days) => dayKey(keyToDate(key).add(Duration(days: days)));

  // ---------- medicine schedule ----------
  static Map<String, dynamic>? schedule([String? issueId]) {
    final s = get('neutrixSchedule', issueId);
    return s is Map ? Map<String, dynamic>.from(s) : null;
  }

  static List<Map<String, dynamic>> versions(Map<String, dynamic> s) {
    final v = s['versions'];
    if (v is List) return v.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
    return [
      {'from': s['startDate'], 'doses': s['doses'] ?? []}
    ];
  }

  static String? doseEndDay(Map dose, String fromKey) {
    final text = '${dose['duration'] ?? ''}'.toLowerCase();
    final date = RegExp(r'(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})').firstMatch(text);
    if (date != null) return '${date[3]}-${date[2]!.padLeft(2, '0')}-${date[1]!.padLeft(2, '0')}';
    final n = RegExp(r'(\d+)\s*(day|week|month|year)').firstMatch(text);
    if (n == null) return null;
    final per = {'day': 1, 'week': 7, 'month': 30, 'year': 365}[n[2]]!;
    return dayKeyShift(fromKey, per * int.parse(n[1]!) - 1);
  }

  static List<Map<String, dynamic>> dosesForDay(Map<String, dynamic> s, String key) {
    final vs = versions(s);
    if (vs.isEmpty) return [];
    var version = vs.first;
    for (final v in vs) {
      if ('${v['from']}'.compareTo(key) <= 0) version = v;
    }
    final doses = (version['doses'] as List? ?? []).whereType<Map>().map((e) => Map<String, dynamic>.from(e));
    return doses.where((d) {
      final end = doseEndDay(d, '${version['from']}');
      return end == null || key.compareTo(end) <= 0;
    }).toList();
  }

  static Map<String, dynamic> ticks(Map<String, dynamic> s, String key) {
    final t = s['ticks'];
    if (t is Map && t[key] is Map) return Map<String, dynamic>.from(t[key]);
    return {};
  }

  static void setTicks(String key, Map<String, dynamic> dayTicks) {
    final s = schedule();
    if (s == null) return;
    final all = s['ticks'] is Map ? Map<String, dynamic>.from(s['ticks']) : <String, dynamic>{};
    all[key] = dayTicks;
    s['ticks'] = all;
    put('neutrixSchedule', s);
  }

  static String doseName(Map d) => '${d['medicine'] ?? ''} ${d['strength'] ?? ''}'.trim();
  static String shortName(Map d) => doseName(d).replaceFirst(RegExp(r'^(tab|cap|inj|syp|syr)\.?\s+', caseSensitive: false), '');

  // ---------- tracker ----------
  static List<Map<String, dynamic>> tracker() {
    final l = get('neutrixTracker');
    if (l is! List) return [];
    return l.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
  }

  static void addReading(Map<String, dynamic> r) {
    final l = tracker()..add(r);
    put('neutrixTracker', l);
  }

  /// Warnings for the last reading (same limits as the website's My Care).
  static List<List<String>> readingAlerts() {
    final l = tracker();
    if (l.isEmpty) return [];
    final last = l.last;
    final at = DateTime.tryParse('${last['at']}');
    if (at == null || DateTime.now().difference(at).inDays >= 2) return [];
    final out = <List<String>>[];
    final bp = RegExp(r'(\d{2,3})\s*/\s*(\d{2,3})').firstMatch('${last['bp'] ?? ''}');
    if (bp != null) {
      final s = int.parse(bp[1]!), d = int.parse(bp[2]!);
      if (s >= 180 || d >= 120) {
        out.add(['red', 'BP $s/$d', L('Very high · recheck', 'വളരെ കൂടുതൽ')]);
      } else if (s >= 140 || d >= 90) {
        out.add(['amber', 'BP $s/$d', L('High', 'കൂടുതൽ')]);
      }
    }
    final sugar = double.tryParse('${last['sugar'] ?? ''}');
    if (sugar != null && (sugar < 70 || sugar > 300)) {
      out.add(['red', '${L('Sugar', 'ഷുഗർ')} ${sugar.round()}', sugar < 70 ? L('Low · act now', 'കുറവ്') : L('Very high', 'വളരെ കൂടുതൽ')]);
    }
    return out;
  }

  // ---------- medicines grouped by name (like the website's NxHist.group) ----------
  static const kSlotOrder = ['morning', 'afternoon', 'evening', 'night', 'unclear'];
  static List<({String name, String strength, String dose, List<String> slots})> medGroups(List<Map<String, dynamic>> doses) {
    final m = <String, ({String name, String strength, String dose, Set<String> slots})>{};
    for (final d in doses) {
      final k = '${d['medicine'] ?? ''}'.toLowerCase().replaceAll(RegExp(r'[^a-z0-9]+'), ' ').trim();
      if (k.isEmpty) continue;
      final g = m[k] ?? (name: '${d['medicine']}', strength: '${d['strength'] ?? ''}', dose: '${d['dose'] ?? ''}', slots: <String>{});
      g.slots.add('${d['slot'] ?? 'unclear'}');
      m[k] = g;
    }
    return m.values.map((g) => (name: g.name, strength: g.strength, dose: g.dose, slots: kSlotOrder.where(g.slots.contains).toList())).toList();
  }
}
