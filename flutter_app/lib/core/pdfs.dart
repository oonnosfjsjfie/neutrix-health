// PDFs made on the phone (no internet needed): the Doctor Card, one page for any doctor, always in English,
// and the Ask Doctor message. Shared through the phone's share sheet (WhatsApp, email, Files, print).
import 'dart:io';

import 'package:path_provider/path_provider.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:share_plus/share_plus.dart';

import 'care.dart';
import 'data.dart';
import 'emergency.dart';

class Pdfs {
  // The built-in PDF font only has Western letters: anything else becomes a plain stand-in.
  static String _t(Object? s) => '${s ?? ''}'
      .replaceAll('•', '-')
      .replaceAll(RegExp('[‘’]'), "'")
      .replaceAll(RegExp('[“”]'), '"')
      .replaceAll(RegExp('[–—]'), '-')
      .replaceAll('→', '->')
      .replaceAll(RegExp(r'[^\x09\x0A\x0D\x20-\xFF]'), '');

  static final _teal = PdfColor.fromHex('#0c9b80');
  static final _muted = PdfColor.fromHex('#5f7f7e');

  static pw.Widget _h(String s) => pw.Padding(
        padding: const pw.EdgeInsets.only(top: 14, bottom: 6),
        child: pw.Text(_t(s), style: pw.TextStyle(fontSize: 13, fontWeight: pw.FontWeight.bold, color: _teal)),
      );

  static pw.Widget _kv(String k, String v) => pw.Padding(
        padding: const pw.EdgeInsets.only(bottom: 3),
        child: pw.Row(crossAxisAlignment: pw.CrossAxisAlignment.start, children: [
          pw.SizedBox(width: 110, child: pw.Text(_t(k), style: pw.TextStyle(color: _muted, fontSize: 10))),
          pw.Expanded(child: pw.Text(_t(v.isEmpty ? '-' : v), style: const pw.TextStyle(fontSize: 10.5))),
        ]),
      );

  static String _date(DateTime d) => '${d.day} ${const ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.month - 1]} ${d.year}';

  static Future<File> doctorCard() async {
    final p = Data.profile();
    final e = Emergency.data();
    final issues = Emergency.allIssues();
    final doc = pw.Document(title: 'Doctor Card', author: 'Neutrix Health');
    final readings = Data.tracker().reversed.take(6).toList();
    final week = Care.adherence(7);
    final safety = Care.safety(Care.medsNow());
    doc.addPage(pw.MultiPage(
      pageFormat: PdfPageFormat.a4,
      margin: const pw.EdgeInsets.all(36),
      build: (_) => [
        pw.Row(mainAxisAlignment: pw.MainAxisAlignment.spaceBetween, children: [
          pw.Text('Doctor Card', style: pw.TextStyle(fontSize: 22, fontWeight: pw.FontWeight.bold)),
          pw.Text('Neutrix Health · ${_date(DateTime.now())}', style: pw.TextStyle(color: _muted, fontSize: 10)),
        ]),
        pw.Text('Prepared by the patient with the Neutrix app from their own records. Please confirm with the original reports.',
            style: pw.TextStyle(color: _muted, fontSize: 9)),
        _h('Patient'),
        _kv('Name', '${p['patientName'] ?? ''}'),
        _kv('Age / gender', [if ('${p['age'] ?? ''}'.isNotEmpty) '${p['age']} years', '${p['gender'] ?? ''}'].where((x) => x.isNotEmpty).join(', ')),
        _kv('Date of birth', '${p['dob'] ?? ''}'),
        _kv('Blood group', '${p['bloodGroup'] ?? ''}'),
        if ('${p['abha'] ?? ''}'.isNotEmpty) _kv('ABHA', '${p['abha']}'),
        _kv('Phone', '${p['patientPhone'] ?? ''}'),
        _kv('Allergies', '${e['al'] ?? 'Not recorded'}'),
        if (e['cg'] is Map) _kv('Emergency contact', [e['cg']['n'], e['cg']['p'], e['cg']['e']].where((x) => '${x ?? ''}'.isNotEmpty).join(', ')),
        _h('Conditions'),
        pw.Text(_t(e['c'] ?? 'Not recorded'), style: const pw.TextStyle(fontSize: 10.5)),
        if (e['w'] is List)
          for (final w in e['w'] as List)
            pw.Text(_t('Note: ${w[0] == 'bleed' ? 'takes blood thinners' : w[0] == 'sugar' ? 'takes sugar-lowering medicine' : 'has'} (${w[1]})'),
                style: pw.TextStyle(fontSize: 10.5, fontWeight: pw.FontWeight.bold)),
        for (final i in issues.where((i) => i.meds.isNotEmpty)) ...[
          _h('Current medicines${issues.length > 1 ? ' - ${i.title}' : ''}'),
          pw.TableHelper.fromTextArray(
            headers: ['Medicine', 'Strength', 'Dose', 'When'],
            data: i.meds.map((m) => [_t(m.name), _t(m.strength), _t(m.dose), _t(m.slots.join(', '))]).toList(),
            headerStyle: pw.TextStyle(fontWeight: pw.FontWeight.bold, fontSize: 10),
            cellStyle: const pw.TextStyle(fontSize: 10),
            headerDecoration: pw.BoxDecoration(color: PdfColor.fromHex('#e7f2ef')),
            cellAlignment: pw.Alignment.centerLeft,
          ),
        ],
        if (safety.isNotEmpty) ...[
          _h('Automatic checks (for the doctor to confirm)'),
          for (final s in safety) pw.Bullet(text: _t(s.title), style: const pw.TextStyle(fontSize: 10)),
        ],
        if (week != null && week.pct != null) ...[
          _h('Taking medicines'),
          pw.Text(_t('Last days: ${week.taken} of ${week.due} doses ticked as taken (${week.pct}%).'), style: const pw.TextStyle(fontSize: 10.5)),
        ],
        if (readings.isNotEmpty) ...[
          _h('Recent readings'),
          pw.TableHelper.fromTextArray(
            headers: ['Date', 'BP', 'Sugar', 'Weight', 'Temp', 'Symptoms'],
            data: readings.map((r) {
              final at = DateTime.tryParse('${r['at']}')?.toLocal();
              return [at == null ? '' : _date(at), _t(r['bp']), _t(r['sugar']), _t(r['weight']), _t(r['temp']), _t(r['symptoms'] == 'None' ? '' : r['symptoms'])];
            }).toList(),
            headerStyle: pw.TextStyle(fontWeight: pw.FontWeight.bold, fontSize: 9.5),
            cellStyle: const pw.TextStyle(fontSize: 9.5),
            headerDecoration: pw.BoxDecoration(color: PdfColor.fromHex('#e7f2ef')),
            cellAlignment: pw.Alignment.centerLeft,
          ),
        ],
      ],
    ));
    return _save(doc, 'Neutrix-Doctor-Card');
  }

  /// Every dose ticked, with the date and time (last 30 days), for the doctor.
  static Future<File> intakeReport() async {
    final p = Data.profile();
    final s = Data.schedule();
    final doc = pw.Document(title: 'Medicine Intake Report', author: 'Neutrix Health');
    final today = Data.dayKey(DateTime.now());
    final rows = <List<String>>[];
    var due = 0, taken = 0;
    if (s != null) {
      final start = '${s['startDate'] ?? today}';
      for (var i = 0; i < 30; i++) {
        final k = Data.dayKeyShift(today, -i);
        if (k.compareTo(start) < 0) break;
        final t = Data.ticks(s, k);
        for (final d in Data.dosesForDay(s, k)) {
          final at = t['${d['id']}'];
          final when = at == null ? null : DateTime.tryParse('$at')?.toLocal();
          if (k != today) {
            due++;
            if (at != null) taken++;
          }
          rows.add([_date(Data.keyToDate(k)), _t(Data.doseName(d)), _t(d['dose'] ?? ''), _t(kSlots[d['slot']]?[1] ?? 'When needed'),
            at == null ? (k == today ? '-' : 'Not ticked') : 'Taken${when == null ? '' : ' ${when.hour.toString().padLeft(2, '0')}:${when.minute.toString().padLeft(2, '0')}'}']);
        }
      }
    }
    doc.addPage(pw.MultiPage(
      pageFormat: PdfPageFormat.a4,
      margin: const pw.EdgeInsets.all(32),
      build: (_) => [
        pw.Text('Medicine Intake Report', style: pw.TextStyle(fontSize: 20, fontWeight: pw.FontWeight.bold)),
        pw.Text(_t('${p['patientName'] ?? ''} · ${Data.active()?.title ?? ''} · ${_date(DateTime.now())}'), style: pw.TextStyle(color: _muted, fontSize: 10)),
        pw.SizedBox(height: 8),
        pw.Text(_t(due == 0 ? 'No past doses yet.' : 'Taken: $taken of $due doses (${(taken / due * 100).round()}%) in the last days.'), style: pw.TextStyle(fontWeight: pw.FontWeight.bold)),
        pw.SizedBox(height: 10),
        if (rows.isNotEmpty)
          pw.TableHelper.fromTextArray(
            headers: ['Day', 'Medicine', 'Dose', 'Time of day', 'Ticked'],
            data: rows,
            headerStyle: pw.TextStyle(fontWeight: pw.FontWeight.bold, fontSize: 9.5),
            cellStyle: const pw.TextStyle(fontSize: 9),
            headerDecoration: pw.BoxDecoration(color: PdfColor.fromHex('#e7f2ef')),
            cellAlignment: pw.Alignment.centerLeft,
          ),
        pw.SizedBox(height: 10),
        pw.Text('Ticks are entered by the patient in the Neutrix app.', style: pw.TextStyle(color: _muted, fontSize: 9)),
      ],
    ));
    return _save(doc, 'Neutrix-Medicine-Intake');
  }

  /// All readings and symptoms, for the doctor.
  static Future<File> recoveryReport() async {
    final p = Data.profile();
    final doc = pw.Document(title: 'Recovery Report', author: 'Neutrix Health');
    final readings = Data.tracker().reversed.toList();
    final sym = Data.get('neutrixSymptoms');
    final symptoms = (sym is List ? sym.whereType<Map>().toList() : <Map>[]).reversed.toList();
    String dt(Object? iso) {
      final d = DateTime.tryParse('$iso')?.toLocal();
      return d == null ? '' : '${_date(d)} ${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}';
    }
    doc.addPage(pw.MultiPage(
      pageFormat: PdfPageFormat.a4,
      margin: const pw.EdgeInsets.all(32),
      build: (_) => [
        pw.Text('Recovery Report', style: pw.TextStyle(fontSize: 20, fontWeight: pw.FontWeight.bold)),
        pw.Text(_t('${p['patientName'] ?? ''} · ${Data.active()?.title ?? ''} · ${_date(DateTime.now())}'), style: pw.TextStyle(color: _muted, fontSize: 10)),
        _h('Readings'),
        if (readings.isEmpty) pw.Text('No readings saved.'),
        if (readings.isNotEmpty)
          pw.TableHelper.fromTextArray(
            headers: ['When', 'BP', 'Sugar', 'Weight', 'Temp', 'Medicines', 'Symptoms'],
            data: readings.map((r) => [dt(r['at']), _t(r['bp']), _t(r['sugar']), _t(r['weight']), _t(r['temp']), _t(r['meds']), _t(r['symptoms'] == 'None' ? '' : r['symptoms'])]).toList(),
            headerStyle: pw.TextStyle(fontWeight: pw.FontWeight.bold, fontSize: 9),
            cellStyle: const pw.TextStyle(fontSize: 8.5),
            headerDecoration: pw.BoxDecoration(color: PdfColor.fromHex('#e7f2ef')),
            cellAlignment: pw.Alignment.centerLeft,
          ),
        _h('Symptom diary'),
        if (symptoms.isEmpty) pw.Text('No symptoms saved.'),
        for (final s in symptoms.take(100))
          pw.Bullet(text: _t('${dt(s['at'])}: ${(s['symptoms'] as List? ?? []).join(', ')} (${s['severity']})${'${s['note'] ?? ''}'.isEmpty ? '' : ' - ${s['note']}'}'), style: const pw.TextStyle(fontSize: 9.5)),
      ],
    ));
    return _save(doc, 'Neutrix-Recovery-Report');
  }

  static Future<File> message(String title, String text) async {
    final doc = pw.Document(title: title, author: 'Neutrix Health');
    doc.addPage(pw.MultiPage(
      pageFormat: PdfPageFormat.a4,
      margin: const pw.EdgeInsets.all(40),
      build: (_) => [
        pw.Text(_t(title), style: pw.TextStyle(fontSize: 18, fontWeight: pw.FontWeight.bold)),
        pw.SizedBox(height: 12),
        for (final para in _t(text).split('\n')) pw.Text(para, style: const pw.TextStyle(fontSize: 11, lineSpacing: 2)),
      ],
    ));
    return _save(doc, 'Neutrix-Doctor-Message');
  }

  static Future<File> _save(pw.Document doc, String name) async {
    final dir = await getTemporaryDirectory();
    final f = File('${dir.path}/$name-${Data.dayKey(DateTime.now())}.pdf');
    await f.writeAsBytes(await doc.save());
    return f;
  }

  static Future<void> share(File f, {String? text}) => Share.shareXFiles([XFile(f.path, mimeType: 'application/pdf')], text: text);
}
