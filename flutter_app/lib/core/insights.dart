// Small "insight" rules shared by several screens (the same as the website's nx-extras.js / nx-charts.js):
//  - Profile completeness (#14): % filled in + the one next thing to add.
//  - Duplicate test detector (#12): the same test again within 30 days, from the report dates.
//  - Explain this chart (#13): a plain-language summary worked out from the chart's own numbers (no AI).
import 'data.dart';
import 'kv.dart';

class Completeness {
  final int pct;
  final String? next;
  final String nextWhere; // profile | doctor | issues | medicines
  Completeness(this.pct, this.next, this.nextWhere);
}

class DupTest {
  final String name, first, second, unit, v1, v2;
  final int days;
  DupTest(this.name, this.first, this.second, this.days, this.v1, this.v2, this.unit);
}

class Insights {
  static String _l(String en, String ml) => Data.L(en, ml);

  static Completeness completeness() {
    final p = Data.profile();
    bool has(Object? v) {
      final s = '${v ?? ''}'.trim();
      return s.isNotEmpty && !RegExp(r'^(not provided|none reported|select|unknown)$', caseSensitive: false).hasMatch(s);
    }

    final mine = Data.issuesOf(Data.activePerson());
    final anySchedule = mine.any((i) => Data.schedule(i.id) != null);
    final items = <(bool, String, String)>[
      (has(p['patientName']), _l('Add your name', 'പേര് ചേർക്കുക'), 'profile'),
      (has(p['dob']) || has(p['age']), _l('Add your date of birth', 'ജനന തീയതി ചേർക്കുക'), 'profile'),
      (has(p['gender']), _l('Add your gender', 'ലിംഗം ചേർക്കുക'), 'profile'),
      (has(p['bloodGroup']), _l('Add your blood group (it goes on your emergency card)', 'രക്ത ഗ്രൂപ്പ് ചേർക്കുക (എമർജൻസി കാർഡിൽ വരും)'), 'profile'),
      (has(p['patientPhone']), _l('Add your phone number', 'ഫോൺ നമ്പർ ചേർക്കുക'), 'profile'),
      (has(p['allergies']), _l('Add your allergies, or write "None"', 'അലർജികൾ ചേർക്കുക, ഇല്ലെങ്കിൽ "None" എഴുതുക'), 'profile'),
      (has(p['caregiverName']) && has(p['caregiverPhone']), _l('Add an emergency contact (name and phone)', 'അടിയന്തര ബന്ധം ചേർക്കുക (പേരും ഫോണും)'), 'profile'),
      (has(KV.i.get(Data.personKey('neutrixDoctorEmail'))), _l('Add your doctor’s email (in Ask Doctor)', 'ഡോക്ടറുടെ ഇമെയിൽ ചേർക്കുക (ഡോക്ടറോട് ചോദിക്കുക)'), 'doctor'),
      (mine.isNotEmpty, _l('Add a medical issue and upload its report', 'ഒരു മെഡിക്കൽ പ്രശ്നം ചേർത്ത് റിപ്പോർട്ട് അപ്‌ലോഡ് ചെയ്യുക'), 'issues'),
      (anySchedule, _l('Make your medicine schedule from the report', 'റിപ്പോർട്ടിൽ നിന്ന് മരുന്ന് ഷെഡ്യൂൾ ഉണ്ടാക്കുക'), 'medicines'),
    ];
    final done = items.where((x) => x.$1).length;
    final next = items.where((x) => !x.$1).firstOrNull;
    return Completeness((done / items.length * 100).round(), next?.$2, next?.$3 ?? '');
  }

  static List<DupTest> duplicateTests([Map? data]) {
    final saved = data ?? (Data.get('neutrixLabTrends') is Map ? (Data.get('neutrixLabTrends') as Map)['data'] : null);
    final out = <DupTest>[];
    if (saved is! Map) return out;
    for (final t in (saved['tests'] as List? ?? []).whereType<Map>()) {
      final pts = (t['points'] as List? ?? []).whereType<Map>().where((p) => RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch('${p['date'] ?? ''}')).toList()
        ..sort((a, b) => '${a['date']}'.compareTo('${b['date']}'));
      for (var i = 1; i < pts.length; i++) {
        final a = pts[i - 1], b = pts[i];
        if (a['date'] == b['date']) continue;
        final days = DateTime.parse('${b['date']}').difference(DateTime.parse('${a['date']}')).inDays;
        if (days > 0 && days <= 30) out.add(DupTest('${t['name']}', '${a['date']}', '${b['date']}', days, '${a['value']}', '${b['value']}', '${t['unit'] ?? ''}'));
      }
    }
    return out;
  }

  static String niceDate(String iso) {
    final d = DateTime.tryParse(iso);
    if (d == null) return iso;
    return '${d.day} ${const ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.month - 1]}';
  }

  static String duplicateText(DupTest x) => _l(
      '${x.name} was done on ${niceDate(x.first)} and again on ${niceDate(x.second)} (${x.days} days apart). Before the next one, ask your doctor whether a repeat is really needed.',
      '${x.name} ${niceDate(x.first)}-നും വീണ്ടും ${niceDate(x.second)}-നും ചെയ്തു (${x.days} ദിവസം ഇടവിട്ട്). അടുത്ത തവണ, വീണ്ടും ചെയ്യേണ്ടതുണ്ടോ എന്ന് ഡോക്ടറോട് ചോദിക്കുക.');

  static String _f(double v) => v.abs() >= 100 || v == v.roundToDouble() ? '${v.round()}' : v.toStringAsFixed(1);

  /// Doses not ticked in the 3 days before [day] (null when there is no schedule).
  static (int missed, int due)? missedBefore(DateTime day) {
    final s = Data.schedule();
    if (s == null) return null;
    var missed = 0, due = 0;
    for (var i = 1; i <= 3; i++) {
      final k = Data.dayKey(DateTime(day.year, day.month, day.day - i));
      if ('${s['startDate'] ?? ''}'.isNotEmpty && k.compareTo('${s['startDate']}') < 0) continue;
      final ds = Data.dosesForDay(s, k), t = Data.ticks(s, k);
      due += ds.length;
      missed += ds.where((d) => !t.containsKey('${d['id']}')).length;
    }
    return due == 0 ? null : (missed, due);
  }

  /// One plain-language explanation of a chart. [series]: (name, points (date, value)).
  static String explain(String title, String unit, List<(String, List<(DateTime, double)>)> series, {String better = '', bool dates = true}) {
    final out = <String>[];
    final u = unit.isEmpty ? '' : ' $unit';
    String lab(DateTime d) => niceDate(d.toIso8601String());
    for (final s in series.take(2)) {
      final pts = s.$2;
      if (pts.isEmpty) continue;
      final name = series.length > 1 ? s.$1 : title;
      if (pts.length < 2) {
        out.add(_l('$name: only one reading so far (${_f(pts.first.$2)}$u), so there is no trend yet.', '$name: ഇതുവരെ ഒരു റീഡിംഗ് മാത്രം (${_f(pts.first.$2)}$u), അതിനാൽ മാറ്റം പറയാനാവില്ല.'));
        continue;
      }
      final a = pts.first, b = pts.last;
      final change = b.$2 - a.$2, rel = change.abs() / (a.$2.abs() == 0 ? 1 : a.$2.abs());
      final dirEn = rel < .03 ? 'stayed about the same' : change < 0 ? 'went down' : 'went up';
      final dirMl = rel < .03 ? 'ഏകദേശം അതേപടി തുടർന്നു' : change < 0 ? 'കുറഞ്ഞു' : 'കൂടി';
      out.add(_l('$name $dirEn: ${_f(a.$2)} on ${lab(a.$1)} → ${_f(b.$2)}$u on ${lab(b.$1)}.', '$name $dirMl: ${lab(a.$1)} ${_f(a.$2)} → ${lab(b.$1)} ${_f(b.$2)}$u.'));
      if (pts.length >= 3) {
        var hi = pts.first, lo = pts.first;
        for (final p in pts) {
          if (p.$2 > hi.$2) hi = p;
          if (p.$2 < lo.$2) lo = p;
        }
        if (hi != a && hi != b) out.add(_l('Highest: ${_f(hi.$2)} on ${lab(hi.$1)}.', 'ഏറ്റവും കൂടുതൽ: ${lab(hi.$1)} ${_f(hi.$2)}.'));
        if (lo != a && lo != b) out.add(_l('Lowest: ${_f(lo.$2)} on ${lab(lo.$1)}.', 'ഏറ്റവും കുറവ്: ${lab(lo.$1)} ${_f(lo.$2)}.'));
        final range = hi.$2 - lo.$2;
        (DateTime, double, double)? jump;
        for (var k = 1; k < pts.length; k++) {
          final d = pts[k].$2 - pts[k - 1].$2;
          if (jump == null || d.abs() > (jump.$3 - jump.$2).abs()) jump = (pts[k].$1, pts[k - 1].$2, pts[k].$2);
        }
        if (jump != null && range > 0 && (jump.$3 - jump.$2).abs() >= range * .4 && (jump.$3 - jump.$2).abs() / (jump.$2.abs() == 0 ? 1 : jump.$2.abs()) >= .08) {
          var line = _l('The biggest change was on ${lab(jump.$1)}: ${_f(jump.$2)} → ${_f(jump.$3)}.', 'ഏറ്റവും വലിയ മാറ്റം ${lab(jump.$1)}-ന്: ${_f(jump.$2)} → ${_f(jump.$3)}.');
          final m = dates ? missedBefore(jump.$1) : null;
          if (m != null && m.$1 > 0) {
            line += ' ${_l('In the 3 days before it, ${m.$1} of ${m.$2} medicine doses were not ticked as taken.', 'അതിന് മുമ്പുള്ള 3 ദിവസം ${m.$2}-ൽ ${m.$1} ഡോസുകൾ കഴിച്ചതായി ടിക്ക് ചെയ്തിട്ടില്ല.')}';
          } else if (m != null) {
            line += ' ${_l('All medicine doses were ticked in the 3 days before it.', 'അതിന് മുമ്പുള്ള 3 ദിവസം എല്ലാ ഡോസുകളും ടിക്ക് ചെയ്തിരുന്നു.')}';
          }
          out.add(line);
        }
      }
      if ((better == 'lower' || better == 'higher') && rel >= .03) {
        final good = better == 'lower' ? change < 0 : change > 0;
        out.add(good ? _l('For this test, that direction is usually a good sign.', 'ഈ പരിശോധനയ്ക്ക് ഈ ദിശ സാധാരണ നല്ല സൂചനയാണ്.') : _l('For this test, that direction usually needs a word with your doctor.', 'ഈ പരിശോധനയ്ക്ക് ഈ ദിശ സാധാരണ ഡോക്ടറോട് സംസാരിക്കേണ്ടതാണ്.'));
      }
    }
    if (out.isEmpty) return '';
    out.add(_l('Ask your doctor what these numbers mean for you.', 'ഈ സംഖ്യകളുടെ അർത്ഥം ഡോക്ടറോട് ചോദിക്കുക.'));
    return out.join(' ');
  }
}
