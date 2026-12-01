// Ask Doctor: write a clear update (always in English, for the doctor), then email it through the Neutrix server,
// share it (WhatsApp, etc.) or save it as a PDF. Same message and sent list as the website (neutrixBriefLog).
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:share_plus/share_plus.dart';

import '../core/api.dart';
import '../core/care.dart';
import '../core/data.dart';
import '../core/kv.dart';
import '../core/pdfs.dart';
import '../ui/chrome.dart';
import '../ui/ml.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

void openAskDoctor(BuildContext context) => Navigator.push(context, MaterialPageRoute(builder: (_) => const AskDoctorScreen()));

class AskDoctorScreen extends StatefulWidget {
  const AskDoctorScreen({super.key});
  @override
  State<AskDoctorScreen> createState() => _AskDoctorScreenState();
}

class _AskDoctorScreenState extends State<AskDoctorScreen> {
  final concern = TextEditingController(), symptoms = TextEditingController(), questions = TextEditingController();
  final message = TextEditingController();
  late final email = TextEditingController(text: KV.i.get(Data.personKey('neutrixDoctorEmail')) ?? '');
  String meds = 'Yes';
  bool include = true, sending = false;
  String status = '';
  bool ok = false;

  String get patient => '${Data.profile()['patientName'] ?? KV.i.get(Data.personKey('neutrix_patient_name')) ?? ''}'.trim();
  String get subject {
    final i = Data.active();
    return 'Patient update${patient.isEmpty ? '' : ' – $patient'}${i == null ? '' : ' (${i.title})'}';
  }

  List<String> _facts() {
    final out = <String>[];
    final meds = Data.medGroups(Care.medsNow());
    if (meds.isNotEmpty) {
      out.add('- Current medicines:');
      out.addAll(meds.map((g) => '    • ${g.name}: ${[g.strength, g.dose, g.slots.join(', ')].where((x) => x.isNotEmpty).join(', ')}'));
    }
    final a = Care.adherence(7);
    if (a != null && a.pct != null) out.add('- Doses ticked as taken in the last days: ${a.taken} of ${a.due} (${a.pct}%)');
    final r = Data.tracker().reversed.take(3).toList();
    if (r.isNotEmpty) {
      out.add('- Latest readings:');
      for (final x in r) {
        final at = DateTime.tryParse('${x['at']}')?.toLocal();
        final bits = [
          if ('${x['bp'] ?? ''}'.isNotEmpty) 'BP ${x['bp']}',
          if ('${x['sugar'] ?? ''}'.isNotEmpty) 'sugar ${x['sugar']} mg/dL',
          if ('${x['weight'] ?? ''}'.isNotEmpty) 'weight ${x['weight']} kg',
          if ('${x['temp'] ?? ''}'.isNotEmpty) 'temp ${x['temp']}',
          if ('${x['symptoms'] ?? ''}'.isNotEmpty && x['symptoms'] != 'None') '"${x['symptoms']}"',
        ];
        if (bits.isNotEmpty) out.add('    • ${at == null ? '' : '${at.day}/${at.month}: '}${bits.join(', ')}');
      }
    }
    final s = Care.safety(Care.medsNow());
    if (s.isNotEmpty) out.add('- Automatic medicine checks to confirm: ${s.map((x) => x.title).join('; ')}');
    return out;
  }

  void _make() {
    if (concern.text.trim().isEmpty) {
      toast(context, T('Write your main concern first.'));
      return;
    }
    final i = Data.active();
    final d = DateTime.now();
    final lines = <String>[
      'Dear Doctor,', '', 'I am writing with an update on my recovery after discharge.', '',
      'Patient: ${patient.isEmpty ? 'Not stated' : patient}',
      'Condition: ${i?.title ?? 'Not stated'}',
      if ((i?.hospital ?? '').isNotEmpty) 'Hospital / doctor: ${i!.hospital}',
      'Date: ${d.day} ${const ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][d.month - 1]} ${d.year}',
      '', 'MAIN CONCERN:\n${concern.text.trim()}',
      '', 'NEW OR NOTICEABLE SYMPTOMS:\n${symptoms.text.trim().isEmpty ? 'None reported' : symptoms.text.trim()}',
      '', 'MEDICINES TAKEN AS ADVISED: $meds',
      '', 'QUESTIONS FOR THE DOCTOR:\n${questions.text.trim().isEmpty ? 'None' : questions.text.trim()}', '',
    ];
    if (include) {
      final f = _facts();
      if (f.isNotEmpty) lines.addAll(['FROM MY MEDICAL RECORDS (prepared by the Neutrix app from my uploaded reports and readings):', ...f, '']);
    }
    lines.addAll(['Thank you for your time.', patient.isEmpty ? 'Regards' : 'Regards,\n$patient']);
    setState(() {
      message.text = lines.join('\n');
      status = '';
    });
    FocusScope.of(context).unfocus();
  }

  Future<void> _send() async {
    final to = email.text.trim();
    if (!RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(to)) {
      setState(() {
        ok = false;
        status = T('Please type the doctor’s email correctly.');
      });
      return;
    }
    setState(() => sending = true);
    try {
      final r = await Api.post('/api/send-email', {'to': to, 'subject': subject, 'body': message.text, 'patient_name': patient}, timeout: const Duration(seconds: 60));
      ok = r['ok'] == true;
      status = '${ok ? '✅' : '⚠️'} ${r['message'] ?? ''}';
      if (ok) {
        KV.i.set(Data.personKey('neutrixDoctorEmail'), to);
        final log = Data.get('neutrixBriefLog');
        final l = log is List ? log.toList() : [];
        l.add({'at': DateTime.now().toUtc().toIso8601String(), 'to': to, 'subject': subject, 'text': message.text.length > 12000 ? message.text.substring(0, 12000) : message.text});
        Data.put('neutrixBriefLog', l.length > 200 ? l.sublist(l.length - 200) : l);
      }
    } catch (_) {
      ok = false;
      status = '⚠️ Could not reach the server. Try again, or use Share instead.';
    }
    if (mounted) setState(() => sending = false);
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final log = Data.get('neutrixBriefLog');
    final sent = (log is List ? log.whereType<Map>().toList() : <Map>[]).reversed.take(10).toList();
    return Scaffold(
      appBar: NxAppBar(title: T('Ask Doctor')),
      body: ListView(padding: const EdgeInsets.fromLTRB(20, 4, 20, 48), children: [
        Text('Write a clear update for your doctor. It is always in English, so any doctor can read it.', style: TextStyle(color: m.muted, height: 1.4)),
        const SizedBox(height: 16),
        if (message.text.isNotEmpty) ...[
          MCard(
            border: m.mint,
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Text('Your message', style: display(19, m.text, weight: FontWeight.w700)),
              const SizedBox(height: 10),
              TextField(controller: message, maxLines: 14, minLines: 6, style: const TextStyle(fontSize: 14, height: 1.4)),
              const SizedBox(height: 14),
              TextField(controller: email, keyboardType: TextInputType.emailAddress, decoration: InputDecoration(labelText: T('Doctor’s email'), hintText: 'doctor@hospital.com')),
              const SizedBox(height: 12),
              FilledButton.icon(onPressed: sending ? null : _send, icon: Icon(Icons.send), label: Text(sending ? T('Sending…') : T('Send to doctor'))),
              if (status.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Text(status, style: TextStyle(color: ok ? m.mint : m.saffronInk, fontWeight: FontWeight.w600))),
              const SizedBox(height: 10),
              Row(children: [
                Expanded(child: OutlinedButton.icon(onPressed: () => Share.share(message.text, subject: subject), icon: const Icon(Icons.share, size: 18), label: const Text('Share'))),
                const SizedBox(width: 8),
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () async => Pdfs.share(await Pdfs.message(subject, message.text)),
                    icon: const Icon(Icons.picture_as_pdf_outlined, size: 18),
                    label: const Text('PDF'),
                  ),
                ),
                const SizedBox(width: 8),
                IconButton.outlined(
                  tooltip: T('Copy'),
                  onPressed: () {
                    Clipboard.setData(ClipboardData(text: message.text));
                    toast(context, T('Copied.'));
                  },
                  icon: const Icon(Icons.copy, size: 18),
                ),
              ]),
            ]),
          ),
          const SizedBox(height: 16),
        ],
        MCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            TextField(controller: concern, maxLines: 3, minLines: 2, textCapitalization: TextCapitalization.sentences,
                decoration: InputDecoration(labelText: T('Main concern'), hintText: T('Why are you contacting the doctor today?'))),
            const SizedBox(height: 14),
            TextField(controller: symptoms, maxLines: 3, minLines: 2, textCapitalization: TextCapitalization.sentences,
                decoration: InputDecoration(labelText: T('New or noticeable symptoms'), hintText: T('Changes, pain level, swelling…'))),
            const SizedBox(height: 16),
            const Text('Were the medicines taken exactly as advised?', style: TextStyle(fontWeight: FontWeight.w700)),
            const SizedBox(height: 8),
            SegmentedButton<String>(
              segments: const [ButtonSegment(value: 'Yes', label: Text('Yes')), ButtonSegment(value: 'No', label: Text('No')), ButtonSegment(value: 'Partially', label: Text('Partly'))],
              selected: {meds},
              onSelectionChanged: (s) => setState(() => meds = s.first),
            ),
            const SizedBox(height: 16),
            TextField(controller: questions, maxLines: 3, minLines: 2, textCapitalization: TextCapitalization.sentences,
                decoration: InputDecoration(labelText: T('Questions for the doctor'), hintText: T('Dosage, side effects, diet, activity…'))),
            const SizedBox(height: 8),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              value: include,
              onChanged: (v) => setState(() => include = v),
              title: const Text('Add my medicines, readings and dose record'),
            ),
            const SizedBox(height: 6),
            FilledButton(onPressed: _make, child: Text(message.text.isEmpty ? T('Create doctor message') : T('Make it again'))),
          ]),
        ),
        if (sent.isNotEmpty) ...[
          SectionTitle('Sent (${sent.length})'),
          for (final s in sent)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: MCard(
                padding: const EdgeInsets.all(14),
                onTap: () => setState(() {
                  message.text = '${s['text'] ?? ''}';
                  if ('${s['to'] ?? ''}'.isNotEmpty) email.text = '${s['to']}';
                  status = '';
                }),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${(DateTime.tryParse('${s['at']}')?.toLocal().toString() ?? '').split('.').first} · to ${s['to'] ?? ''}', style: TextStyle(color: m.muted, fontSize: 12.5)),
                  const SizedBox(height: 4),
                  Text('${s['text'] ?? ''}'.split('MAIN CONCERN:').last.trim().split('\n').first, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600)),
                  Text('Tap to use again', style: TextStyle(color: m.mint, fontSize: 12.5)),
                ]),
              ),
            ),
        ],
      ]),
    );
  }
}
