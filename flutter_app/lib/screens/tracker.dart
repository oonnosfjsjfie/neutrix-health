// Recovery tracker: add BP / sugar / weight / temperature / symptoms; same list as the website.
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/data.dart';
import '../core/kv.dart';
import '../ui/ml.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

class TrackerScreen extends StatefulWidget {
  const TrackerScreen({super.key});
  @override
  State<TrackerScreen> createState() => _TrackerScreenState();
}

class _TrackerScreenState extends State<TrackerScreen> {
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

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return ListenableBuilder(
      listenable: KV.i,
      builder: (context, _) {
        final list = Data.tracker().reversed.toList();
        return SafeArea(
          bottom: false,
          child: ListView(padding: const EdgeInsets.fromLTRB(20, 16, 20, 150), children: [
            Text(T('Tracker'), style: display(32, m.text)),
            const SizedBox(height: 4),
            Text(T('Add today’s readings. Your family and doctor see the trend.'), style: TextStyle(color: m.muted)),
            const SizedBox(height: 16),
            MCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Row(children: [
                  Expanded(child: TextField(controller: bp, decoration: const InputDecoration(labelText: 'BP (130/85)'), keyboardType: TextInputType.datetime)),
                  const SizedBox(width: 12),
                  Expanded(child: TextField(controller: sugar, decoration: InputDecoration(labelText: T('Sugar mg/dL')), keyboardType: TextInputType.number)),
                ]),
                const SizedBox(height: 14),
                Row(children: [
                  Expanded(child: TextField(controller: weight, decoration: InputDecoration(labelText: T('Weight kg')), keyboardType: TextInputType.numberWithOptions(decimal: true))),
                  const SizedBox(width: 12),
                  Expanded(child: TextField(controller: temp, decoration: const InputDecoration(labelText: 'Temp °F'), keyboardType: const TextInputType.numberWithOptions(decimal: true))),
                ]),
                const SizedBox(height: 14),
                TextField(controller: sym, decoration: InputDecoration(labelText: T('How do you feel? Any symptoms?')), maxLines: 2),
                const SizedBox(height: 18),
                FilledButton(onPressed: save, child: Text(T('Save readings'))),
              ]),
            ),
            SectionTitle(T('Recent')),
            if (list.isEmpty) Text(T('Nothing saved yet.'), style: TextStyle(color: m.muted)),
            for (var n = 0; n < list.length && n < 30; n++) Padding(padding: const EdgeInsets.only(bottom: 12), child: Rise(index: n, child: _Row(r: list[n]))),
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
