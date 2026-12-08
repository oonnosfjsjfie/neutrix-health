// Recovery tracker: add BP / sugar / weight / temperature / symptoms; same list as the website.
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/data.dart';
import '../core/health_import.dart';
import '../core/kv.dart';
import '../ui/chrome.dart';
import '../ui/ml.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import '../core/pdfs.dart';
import 'extras.dart';
import 'ask_doctor.dart';

class TrackerScreen extends StatefulWidget {
  const TrackerScreen({super.key});
  @override
  State<TrackerScreen> createState() => _TrackerScreenState();
}

class _TrackerScreenState extends State<TrackerScreen> {
  String meds = 'Yes';
  String histDay = Data.dayKey(DateTime.now());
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
            const SizedBox(height: 14),
            const _HealthCard(),
            const SizedBox(height: 4),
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
            Text(Data.L('Tap a day to see the readings saved that day.', 'ആ ദിവസം സേവ് ചെയ്ത റീഡിംഗുകൾ കാണാൻ ദിവസത്തിൽ തൊടുക.'), style: TextStyle(color: m.muted, fontSize: 13.5)),
            const SizedBox(height: 12),
            _HistWeek(list: list, day: histDay, onDay: (k) => setState(() => histDay = k)),
            const SizedBox(height: 12),
            _DayCard(day: histDay, rows: list.where((r) => _key(r) == histDay).toList()),
            const SizedBox(height: 16),
            MCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text(Data.L('Download all your saved readings and symptoms to show your doctor.', 'സേവ് ചെയ്ത എല്ലാ റീഡിംഗുകളും ലക്ഷണങ്ങളും ഡോക്ടറെ കാണിക്കാൻ ഡൗൺലോഡ് ചെയ്യുക.'), style: TextStyle(color: m.muted, height: 1.4)),
                const SizedBox(height: 12),
                FilledButton(onPressed: () async => Pdfs.share(await Pdfs.recoveryReport()), child: Text('📥 ${Data.L('Download Recovery Report (PDF)', 'റിക്കവറി റിപ്പോർട്ട് (PDF)')}')),
              ]),
            ),
            const SizedBox(height: 30),
            Row(children: [
              Expanded(child: Text(Data.L('Daily tracking', 'ദിവസേനയുള്ള ട്രാക്കിംഗ്'), style: display(22, m.text))),
              Container(width: 36, height: 36, alignment: Alignment.center, decoration: BoxDecoration(color: m.surface2, borderRadius: BorderRadius.circular(10)), child: const Text('📈')),
            ]),
            const SizedBox(height: 14),
            for (final (n, t) in [
              (1, Data.L('Fill this in at the same time each day.', 'എല്ലാ ദിവസവും ഒരേ സമയത്ത് ഇത് പൂരിപ്പിക്കുക.')),
              (2, Data.L('Leave a box empty if you could not measure it.', 'അളക്കാൻ കഴിഞ്ഞില്ലെങ്കിൽ ബോക്സ് ഒഴിച്ചിടുക.')),
              (3, Data.L('Write any new symptom, even if it seems small.', 'ചെറുതാണെന്ന് തോന്നിയാലും പുതിയ ലക്ഷണം എഴുതുക.')),
            ])
              Padding(padding: const EdgeInsets.only(bottom: 8, left: 4), child: Text('$n.  $t', style: const TextStyle(height: 1.4))),
            const SizedBox(height: 12),
            OutlinedButton(
              onPressed: () => openAskDoctor(context),
              style: OutlinedButton.styleFrom(foregroundColor: m.text, side: BorderSide(color: m.line, width: 1.5)),
              child: Text('🧑‍⚕️ ${Data.L('Message my doctor', 'ഡോക്ടർക്ക് സന്ദേശം അയയ്ക്കുക')}'),
            ),
            const SizedBox(height: 16),
            const LabelsNotice(),
          ]),
        );
      },
    );
  }
}

String _key(Map r) {
  final at = DateTime.tryParse('${r['at']}')?.toLocal();
  return at == null ? '' : Data.dayKey(at);
}

/// The last 7 days: how many readings were saved each day (like the main app).
class _HistWeek extends StatelessWidget {
  final List<Map<String, dynamic>> list;
  final String day;
  final void Function(String) onDay;
  const _HistWeek({required this.list, required this.day, required this.onDay});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final today = Data.dayKey(DateTime.now());
    return Row(children: [
      for (var i = 6; i >= 0; i--)
        Builder(builder: (_) {
          final k = Data.dayKeyShift(today, -i);
          final n = list.where((r) => _key(r) == k).length;
          return Expanded(
            child: GestureDetector(
              onTap: () => onDay(k),
              child: Container(
                padding: const EdgeInsets.symmetric(vertical: 8),
                decoration: BoxDecoration(color: k == day ? m.surface2 : null, borderRadius: BorderRadius.circular(12)),
                child: Column(children: [
                  Text(const ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][Data.keyToDate(k).weekday - 1], style: TextStyle(color: m.muted, fontSize: 12)),
                  const SizedBox(height: 6),
                  Container(
                    width: 34,
                    height: 34,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(shape: BoxShape.circle, color: n > 0 ? m.mint : null, border: Border.all(color: n > 0 ? m.mint : m.muted, width: 2)),
                    child: Text(n > 0 ? '$n' : '–', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: n > 0 ? const Color(0xFF052A23) : m.text)),
                  ),
                ]),
              ),
            ),
          );
        }),
    ]);
  }
}

/// The readings saved on one day.
class _DayCard extends StatelessWidget {
  final String day;
  final List<Map<String, dynamic>> rows;
  const _DayCard({required this.day, required this.rows});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final today = Data.dayKey(DateTime.now());
    final d = Data.keyToDate(day);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    final title = day == today ? Data.L('Today', 'ഇന്ന്') : '${d.day} ${months[d.month - 1]}';
    Widget kv(String k, String v, {Color? c}) => Text.rich(TextSpan(children: [
          TextSpan(text: '$k ', style: TextStyle(color: m.muted)),
          TextSpan(text: v.isEmpty ? '–' : v, style: TextStyle(fontWeight: FontWeight.w600, color: c ?? m.text)),
        ]), style: const TextStyle(fontSize: 14));
    return MCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(title, style: display(19, m.text)),
        const SizedBox(height: 10),
        Divider(height: 1, color: m.line),
        if (rows.isEmpty) Padding(padding: const EdgeInsets.only(top: 12), child: Text(Data.L('Nothing saved on this day.', 'ഈ ദിവസം ഒന്നും സേവ് ചെയ്തിട്ടില്ല.'), style: TextStyle(color: m.muted))),
        for (final r in rows.reversed)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              SizedBox(
                width: 72,
                child: Builder(builder: (_) {
                  final at = DateTime.tryParse('${r['at']}')?.toLocal();
                  return Text(at == null ? '' : '${at.hour % 12 == 0 ? 12 : at.hour % 12}:${at.minute.toString().padLeft(2, '0')} ${at.hour < 12 ? 'am' : 'pm'}', style: const TextStyle(fontWeight: FontWeight.w700));
                }),
              ),
              Expanded(
                child: Builder(builder: (_) {
                  final bp = RegExp(r'(\d{2,3})\s*/\s*(\d{2,3})').firstMatch('${r['bp'] ?? ''}');
                  final high = bp != null && (int.parse(bp[1]!) >= 140 || int.parse(bp[2]!) >= 90);
                  final sym = '${r['symptoms'] ?? ''}';
                  return Wrap(spacing: 14, runSpacing: 6, children: [
                    kv('Temp', '${r['temp'] ?? ''}'.isEmpty ? '' : '${r['temp']} °F'),
                    kv('BP', '${r['bp'] ?? ''}', c: high ? m.coral : null),
                    kv(Data.L('Sugar', 'ഷുഗർ'), '${r['sugar'] ?? ''}'),
                    kv(Data.L('Weight', 'ഭാരം'), '${r['weight'] ?? ''}'.isEmpty ? '' : '${r['weight']} kg'),
                    kv(Data.L('Medicines', 'മരുന്നുകൾ'), '${r['meds'] ?? ''}'),
                    if (sym.isNotEmpty && sym != 'None') kv(Data.L('Symptoms:', 'ലക്ഷണങ്ങൾ:'), sym, c: m.saffronInk),
                  ]);
                }),
              ),
            ]),
          ),
      ]),
    );
  }
}


/// Health Connect: readings from watches, BP machines and glucometer apps come in by themselves.
class _HealthCard extends StatefulWidget {
  const _HealthCard();
  @override
  State<_HealthCard> createState() => _HealthCardState();
}

class _HealthCardState extends State<_HealthCard> {
  String? status; // ok | missing | unsupported
  bool busy = false;

  @override
  void initState() {
    super.initState();
    HealthImport.available().then((s) { if (mounted) setState(() => status = s); });
  }

  Future<void> _connect() async {
    setState(() => busy = true);
    if (status == 'missing') {
      await HealthImport.install();
      final s = await HealthImport.available();
      if (mounted) setState(() { status = s; busy = false; });
      return;
    }
    final ok = await HealthImport.connect();
    if (!mounted) return;
    setState(() => busy = false);
    toast(context, ok ? Data.L('Connected. New readings will come in by themselves.', 'ബന്ധിപ്പിച്ചു. പുതിയ റീഡിംഗുകൾ തനിയെ വരും.')
        : Data.L('Not allowed. You can allow it in the Health Connect app.', 'അനുവദിച്ചില്ല. Health Connect ആപ്പിൽ അനുവദിക്കാം.'));
  }

  Future<void> _now() async {
    setState(() => busy = true);
    final n = await HealthImport.sync(force: true);
    if (!mounted) return;
    setState(() => busy = false);
    toast(context, n == 0 ? Data.L('No new readings.', 'പുതിയ റീഡിംഗുകൾ ഇല്ല.') : Data.L('$n new reading${n > 1 ? 's' : ''} added.', '$n പുതിയ റീഡിംഗ് ചേർത്തു.'));
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    if (status == null || status == 'unsupported') return const SizedBox.shrink();
    final on = HealthImport.on && status == 'ok';
    final steps = HealthImport.stepsToday();
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: m.surface2, borderRadius: BorderRadius.circular(20), border: Border.all(color: m.line)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          const Text('⌚', style: TextStyle(fontSize: 22)),
          const SizedBox(width: 10),
          Expanded(child: Text(on ? Data.L('Health Connect is on', 'Health Connect ഓണാണ്') : Data.L('Bring readings in automatically', 'റീഡിംഗുകൾ തനിയെ കൊണ്ടുവരിക'),
              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15.5))),
        ]),
        const SizedBox(height: 6),
        Text(on
            ? '${Data.L('BP, sugar, weight, temperature and pulse from your watch or BP machine are added here by themselves.', 'വാച്ചിൽ നിന്നോ BP മെഷീനിൽ നിന്നോ BP, ഷുഗർ, ഭാരം, താപനില, പൾസ് തനിയെ ഇവിടെ ചേർക്കും.')}${steps != null ? '  🚶 ${Data.L('Steps today', 'ഇന്നത്തെ ചുവടുകൾ')}: $steps' : ''}'
            : status == 'missing'
                ? Data.L('Install Health Connect (free, from Google) to bring in readings from your watch, BP machine or glucometer apps.', 'വാച്ച്, BP മെഷീൻ, ഗ്ലൂക്കോമീറ്റർ ആപ്പുകളിൽ നിന്ന് റീഡിംഗുകൾ കൊണ്ടുവരാൻ Health Connect (സൗജന്യം) ഇൻസ്റ്റാൾ ചെയ്യുക.')
                : Data.L('Connect Health Connect and readings from your watch, BP machine or glucometer apps come in by themselves. Read only.', 'Health Connect ബന്ധിപ്പിച്ചാൽ വാച്ച്, BP മെഷീൻ, ഗ്ലൂക്കോമീറ്റർ ആപ്പുകളിലെ റീഡിംഗുകൾ തനിയെ വരും. വായിക്കാൻ മാത്രം.'),
            style: TextStyle(color: m.muted, fontSize: 13, height: 1.4)),
        const SizedBox(height: 10),
        Row(children: [
          if (on) ...[
            Expanded(child: FilledButton(onPressed: busy ? null : _now, child: Text(busy ? '…' : Data.L('Import now', 'ഇപ്പോൾ കൊണ്ടുവരിക')))),
            const SizedBox(width: 8),
            OutlinedButton(onPressed: busy ? null : () => setState(HealthImport.disconnect), child: Text(Data.L('Turn off', 'ഓഫ്'))),
          ] else
            Expanded(child: FilledButton(onPressed: busy ? null : _connect,
                child: Text(busy ? '…' : status == 'missing' ? Data.L('Get Health Connect', 'Health Connect നേടുക') : Data.L('Connect Health Connect', 'Health Connect ബന്ധിപ്പിക്കുക')))),
        ]),
      ]),
    );
  }
}
