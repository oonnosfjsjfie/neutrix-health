// Recovery tracker: add BP / sugar / weight / temperature / symptoms; same list as the website.
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/data.dart';
import '../core/kv.dart';
import '../ui/chrome.dart';
import '../ui/ml.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import '../core/pdfs.dart';
import 'extras.dart';
import 'charts.dart';

class TrackerScreen extends StatefulWidget {
  const TrackerScreen({super.key});
  @override
  State<TrackerScreen> createState() => _TrackerScreenState();
}

class _TrackerScreenState extends State<TrackerScreen> {
  String meds = 'Yes';
  final bp = TextEditingController(), sugar = TextEditingController(), weight = TextEditingController(), temp = TextEditingController(), sym = TextEditingController();

  void save() {
    final has = [bp, sugar, weight, temp, sym].any((c) => c.text.trim().isNotEmpty);
    if (!has) {
      toast(context, T('Type at least one reading.'));
      return;
    }
    if (bp.text.trim().isNotEmpty && !RegExp(r'^\d{2,3}\s*/\s*\d{2,3}$').hasMatch(bp.text.trim())) {
      toast(context, 'Write blood pressure like 130/85.');
      return;
    }
    Data.addReading({
      'at': DateTime.now().toUtc().toIso8601String(),
      'bp': bp.text.trim(), 'sugar': sugar.text.trim(), 'weight': weight.text.trim(), 'temp': temp.text.trim(),
      'symptoms': sym.text.trim().isEmpty ? 'None' : sym.text.trim(),
      'meds': meds,
    });
    for (final c in [bp, sugar, weight, temp, sym]) {
      c.clear();
    }
    HapticFeedback.mediumImpact();
    FocusScope.of(context).unfocus();
    final alerts = Data.readingAlerts().where((a) => a[0] == 'red').toList();
    if (alerts.isNotEmpty) {
      showDialog(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Text('${alerts.first[1]} — ${alerts.first[2]}'),
          content: const Text('If you also have chest pain, breathlessness, confusion, a bad headache or blurred vision, get help now (108). Otherwise rest and measure again in 5 minutes; if it stays this way, call your doctor today.'),
          actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('OK'))],
        ),
      );
    } else {
      toast(context, T('Saved ✓'));
    }
  }

  Widget _label(String t) => Padding(
        padding: const EdgeInsets.fromLTRB(2, 18, 2, 8),
        child: Text(t, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15.5)),
      );

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return ListenableBuilder(
      listenable: KV.i,
      builder: (context, _) {
        final list = Data.tracker().reversed.toList();
        return SafeArea(
          bottom: false,
          child: ListView(padding: const EdgeInsets.fromLTRB(16, 18, 16, 150), children: [
            Text(T('Add today’s readings. Your family and doctor see the trend.'), style: TextStyle(color: m.muted, height: 1.4)),
            const SizedBox(height: 18),
            _label(Data.L('Temperature (°F)', 'താപനില (°F)')),
            TextField(controller: temp, decoration: const InputDecoration(hintText: '98.6'), keyboardType: const TextInputType.numberWithOptions(decimal: true)),
            _label(Data.L('Blood Pressure (e.g., 120/80)', 'രക്തസമ്മർദ്ദം (ഉദാ. 120/80)')),
            TextField(controller: bp, decoration: const InputDecoration(hintText: '120/80'), keyboardType: TextInputType.datetime),
            _label(Data.L('Blood Sugar (mg/dL)', 'ഷുഗർ (mg/dL)')),
            TextField(controller: sugar, decoration: const InputDecoration(hintText: '100'), keyboardType: TextInputType.number),
            _label(Data.L('Weight (kg)', 'ഭാരം (kg)')),
            TextField(controller: weight, decoration: const InputDecoration(hintText: '60.0'), keyboardType: const TextInputType.numberWithOptions(decimal: true)),
            _label(Data.L('New or Noticeable Symptoms (e.g., chest pain, high fever, cough)', 'പുതിയ ലക്ഷണങ്ങൾ (ഉദാ. നെഞ്ചുവേദന, പനി, ചുമ)')),
            TextField(controller: sym, decoration: InputDecoration(hintText: Data.L('Describe any discomfort, changes, or unusual signs...', 'എന്തെങ്കിലും അസ്വസ്ഥതകൾ എഴുതുക...')), maxLines: 3, minLines: 3),
            _label(Data.L('Did the patient take today’s prescribed medicines?', 'ഇന്നത്തെ മരുന്നുകൾ കഴിച്ചോ?')),
            Wrap(spacing: 10, children: [
              for (final o in const ['Yes', 'No', 'Partially'])
                ChoiceChip(
                  label: Text(o == 'Yes' ? Data.L('Yes', 'അതെ') : o == 'No' ? Data.L('No', 'ഇല്ല') : Data.L('Partially', 'ഭാഗികമായി'),
                      style: TextStyle(fontWeight: FontWeight.w700, color: meds == o ? const Color(0xFF052A23) : m.text)),
                  selected: meds == o,
                  showCheckmark: false,
                  selectedColor: m.mint,
                  backgroundColor: m.surface,
                  shape: StadiumBorder(side: BorderSide(color: meds == o ? m.mint : m.line)),
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  onSelected: (_) => setState(() => meds = o),
                ),
            ]),
            const SizedBox(height: 22),
            FilledButton(onPressed: save, child: Text(Data.L('Save Recovery Details', 'വിവരങ്ങൾ സേവ് ചെയ്യുക'))),
            const SizedBox(height: 8),
            const SymptomDiary(),
            SectionTitle(Data.L('Your recovery history', 'നിങ്ങളുടെ റിക്കവറി ചരിത്രം')),
            if (list.isEmpty) Text(T('Nothing saved yet.'), style: TextStyle(color: m.muted)),
            if (list.isNotEmpty) Padding(padding: const EdgeInsets.only(bottom: 12), child: OutlinedButton.icon(onPressed: () => openCharts(context), icon: const Icon(Icons.show_chart), label: Text(Data.L('See charts', 'ചാർട്ടുകൾ കാണുക')))),
            for (var n = 0; n < list.length && n < 30; n++) Padding(padding: const EdgeInsets.only(bottom: 12), child: Rise(index: n, child: _Row(r: list[n]))),
            const SizedBox(height: 8),
            MCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text(Data.L('Download all your saved readings and symptoms to show your doctor.', 'സേവ് ചെയ്ത എല്ലാ റീഡിംഗുകളും ലക്ഷണങ്ങളും ഡോക്ടറെ കാണിക്കാൻ ഡൗൺലോഡ് ചെയ്യുക.'), style: TextStyle(color: m.muted, height: 1.4)),
                const SizedBox(height: 12),
                FilledButton(onPressed: () async => Pdfs.share(await Pdfs.recoveryReport()), child: Text('📥 ${Data.L('Download Recovery Report (PDF)', 'റിക്കവറി റിപ്പോർട്ട് (PDF)')}')),
              ]),
            ),
            const SizedBox(height: 16),
            const LabelsNotice(),
          ]),
        );
      },
    );
  }
}

class _Row extends StatelessWidget {
  final Map<String, dynamic> r;
  const _Row({required this.r});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final at = DateTime.tryParse('${r['at']}')?.toLocal();
    final bp = RegExp(r'(\d{2,3})\s*/\s*(\d{2,3})').firstMatch('${r['bp'] ?? ''}');
    final high = bp != null && (int.parse(bp[1]!) >= 180 || int.parse(bp[2]!) >= 120);
    final bits = <String>[
      if ('${r['bp'] ?? ''}'.isNotEmpty) 'BP ${r['bp']}',
      if ('${r['sugar'] ?? ''}'.isNotEmpty) 'Sugar ${r['sugar']}',
      if ('${r['weight'] ?? ''}'.isNotEmpty) '${r['weight']} kg',
      if ('${r['temp'] ?? ''}'.isNotEmpty) '${r['temp']}°',
    ];
    return MCard(
      border: high ? m.coral.withValues(alpha: .6) : null,
      padding: const EdgeInsets.all(14),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(at == null ? '' : '${at.day}/${at.month}/${at.year}  ${at.hour.toString().padLeft(2, '0')}:${at.minute.toString().padLeft(2, '0')}', style: TextStyle(color: m.muted, fontSize: 12)),
        const SizedBox(height: 4),
        Text(bits.isEmpty ? '—' : bits.join('   '), style: TextStyle(fontWeight: FontWeight.w700, color: high ? m.coral : m.text)),
        if ('${r['symptoms'] ?? ''}'.isNotEmpty && r['symptoms'] != 'None') Text('${r['symptoms']}', style: TextStyle(color: m.muted, fontSize: 13)),
      ]),
    );
  }
}
