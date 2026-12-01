// The rest of the main app's features: symptom diary, "check you understood" quiz, My Improvements (lab trends),
// pill photo check, calendar reminders, and Privacy & data (with "Delete all my data").
// Same saved data as the website: neutrixSymptoms, neutrixTeachBack, neutrixLabTrends, neutrixShare.
import 'dart:convert';
import 'dart:io';
import 'dart:math' as math;
import 'web_feature.dart';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/api.dart';
import '../core/care.dart';
import '../core/cloud.dart';
import '../core/data.dart';
import '../core/kv.dart';
import '../core/reports.dart';
import '../ui/chrome.dart';
import '../core/insights.dart';
import 'more_features.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

String _L(String en, String ml) => Data.L(en, ml);
void _push(BuildContext c, Widget w) => Navigator.push(c, MaterialPageRoute(builder: (_) => w));
String _when(String iso) {
  final d = DateTime.tryParse(iso)?.toLocal();
  if (d == null) return '';
  return '${d.day} ${const ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.month - 1]}, ${d.hour % 12 == 0 ? 12 : d.hour % 12}:${d.minute.toString().padLeft(2, '0')} ${d.hour < 12 ? 'am' : 'pm'}';
}

// =====================================================================================================
// Symptom diary (on the Tracker tab)
// =====================================================================================================
const _chips = [
  ['Chest pain', 'നെഞ്ചുവേദന', 1], ['Breathlessness', 'ശ്വാസംമുട്ടൽ', 1], ['Fainting', 'ബോധക്ഷയം', 1], ['Bleeding', 'രക്തസ്രാവം', 1],
  ['Face / arm weakness', 'മുഖം / കൈ ബലക്കുറവ്', 1], ['Dizziness', 'തലകറക്കം', 0], ['Palpitations', 'നെഞ്ചിടിപ്പ്', 0], ['Swelling', 'നീര്', 0],
  ['Fever', 'പനി', 0], ['Cough', 'ചുമ', 0], ['Tiredness', 'ക്ഷീണം', 0], ['Headache', 'തലവേദന', 0], ['Nausea / vomiting', 'ഓക്കാനം / ഛർദ്ദി', 0],
  ['Pain at wound', 'മുറിവിൽ വേദന', 0], ['Poor sleep', 'ഉറക്കക്കുറവ്', 0], ['Low mood', 'മനസ്സ് വിഷമം', 0],
];
const _sev = [['mild', 'Mild', 'നേരിയ'], ['moderate', 'Moderate', 'ഇടത്തരം'], ['severe', 'Severe', 'കഠിനം']];

class SymptomDiary extends StatefulWidget {
  const SymptomDiary({super.key});
  @override
  State<SymptomDiary> createState() => _SymptomDiaryState();
}

class _SymptomDiaryState extends State<SymptomDiary> {
  final picked = <String>{};
  String sev = 'mild';
  bool danger = false;
  final note = TextEditingController();

  List<Map<String, dynamic>> _list() {
    final l = Data.get('neutrixSymptoms');
    return l is List ? l.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : [];
  }

  void _save() {
    if (picked.isEmpty) return;
    final all = _list()..add({'at': DateTime.now().toUtc().toIso8601String(), 'symptoms': picked.toList(), 'severity': sev, 'note': note.text.trim()});
    Data.put('neutrixSymptoms', all.length > 300 ? all.sublist(all.length - 300) : all);
    setState(() {
      danger = picked.any((p) => _chips.any((c) => c[0] == p && c[2] == 1)) || sev == 'severe';
      picked.clear();
      sev = 'mild';
      note.clear();
    });
    FocusScope.of(context).unfocus();
    toast(context, _L('Saved ✓', 'സേവ് ചെയ്തു ✓'));
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final entries = _list().reversed.take(10).toList();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      SectionTitle(_L('Symptom diary', 'ലക്ഷണ ഡയറി')),
      Text(_L('Tap what you feel, how bad it is, and save. Your doctor sees these in the Doctor Card and in messages.', 'അനുഭവപ്പെടുന്നത്, എത്ര കഠിനം എന്ന് തിരഞ്ഞെടുത്ത് സേവ് ചെയ്യുക. ഡോക്ടർ കാർഡിലും സന്ദേശങ്ങളിലും ഡോക്ടർക്ക് കാണാം.'),
          style: TextStyle(color: m.muted, height: 1.4)),
      const SizedBox(height: 12),
      Wrap(spacing: 8, runSpacing: 8, children: [
        for (final c in _chips)
          FilterChip(
            label: Text(Data.malayalam ? '${c[1]}' : '${c[0]}'),
            selected: picked.contains(c[0]),
            showCheckmark: false,
            selectedColor: c[2] == 1 ? m.coral.withValues(alpha: .25) : m.mint.withValues(alpha: .25),
            side: BorderSide(color: c[2] == 1 ? m.coral.withValues(alpha: .6) : m.line),
            shape: const StadiumBorder(),
            onSelected: (v) => setState(() => v ? picked.add('${c[0]}') : picked.remove(c[0])),
          ),
      ]),
      const SizedBox(height: 12),
      Row(children: [
        Text(_L('How bad?', 'എത്ര കഠിനം?'), style: const TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(width: 10),
        Expanded(
          child: Wrap(spacing: 6, children: [
            for (final s in _sev)
              ChoiceChip(label: Text(Data.malayalam ? s[2] : s[1]), selected: sev == s[0], showCheckmark: false, shape: const StadiumBorder(), onSelected: (_) => setState(() => sev = s[0])),
          ]),
        ),
      ]),
      const SizedBox(height: 10),
      TextField(controller: note, maxLength: 200, decoration: InputDecoration(hintText: _L('Anything else? (optional)', 'മറ്റെന്തെങ്കിലും? (ഐച്ഛികം)'), counterText: '')),
      const SizedBox(height: 10),
      FilledButton(onPressed: picked.isEmpty ? null : _save, child: Text(_L('Save symptom', 'ലക്ഷണം സേവ് ചെയ്യുക'))),
      if (danger)
        Padding(
          padding: const EdgeInsets.only(top: 14),
          child: AlertCard(
            level: 'red',
            title: '⚠️ ${_L('This can be serious', 'ഇത് ഗുരുതരമാകാം')}',
            text: _L('If it is happening now, is severe, or does not go away, call 108 or go to the nearest emergency department.', 'ഇപ്പോൾ സംഭവിക്കുന്നുണ്ടെങ്കിൽ, കഠിനമാണെങ്കിൽ, മാറുന്നില്ലെങ്കിൽ 108 വിളിക്കുക അല്ലെങ്കിൽ അടുത്തുള്ള എമർജൻസിയിലേക്ക് പോകുക.'),
            children: const [CallRow()],
          ),
        ),
      for (final e in entries)
        Container(
          margin: const EdgeInsets.only(top: 10),
          padding: const EdgeInsets.fromLTRB(14, 10, 4, 10),
          decoration: BoxDecoration(color: m.surface, borderRadius: BorderRadius.circular(16), border: Border.all(color: m.line)),
          child: Row(children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('${(e['symptoms'] as List? ?? []).join(', ')} · ${e['severity']}', style: TextStyle(fontWeight: FontWeight.w700, color: e['severity'] == 'severe' ? m.coral : m.text)),
                Text([_when('${e['at']}'), if ('${e['note'] ?? ''}'.isNotEmpty) '${e['note']}'].join(' · '), style: TextStyle(color: m.muted, fontSize: 12.5)),
              ]),
            ),
            IconButton(
              tooltip: _L('Delete', 'ഇല്ലാതാക്കുക'),
              icon: Icon(Icons.close, color: m.muted, size: 20),
              onPressed: () => setState(() => Data.put('neutrixSymptoms', _list().where((x) => x['at'] != e['at']).toList())),
            ),
          ]),
        ),
    ]);
  }
}

// =====================================================================================================
// Check you understood (teach-back): 3 questions from the person's own data, never AI
// =====================================================================================================
class _Q {
  final String q, simple, good;
  final List<(String, bool)> opts;
  _Q(this.q, this.opts, this.simple, this.good);
}

void openTeachBack(BuildContext c) => openPage(c, 'report.html#teachBack', Data.L('Check you understood', 'മനസ്സിലായോ എന്ന് നോക്കാം'));

class TeachBackScreen extends StatefulWidget {
  const TeachBackScreen({super.key});
  @override
  State<TeachBackScreen> createState() => _TeachBackScreenState();
}

class _TeachBackScreenState extends State<TeachBackScreen> {
  final r = math.Random();
  List<_Q> qs = [];
  int i = 0, right = 0;
  int? chosen;
  bool again = false, done = false;

  List<T> _shuffle<T>(List<T> a) => (a.toList()..shuffle(r));
  static const _slotW = {'morning': ['Morning', 'രാവിലെ'], 'afternoon': ['Afternoon', 'ഉച്ചയ്ക്ക്'], 'evening': ['Evening', 'വൈകുന്നേരം'], 'night': ['Night', 'രാത്രി']};
  String _words(List<String> k) {
    final w = k.map((x) => _L(_slotW[x]![0], _slotW[x]![1])).toList();
    return w.length > 1 ? '${w.sublist(0, w.length - 1).join(', ')}${_L(' and ', ' ഒപ്പം ')}${w.last}' : w.first;
  }

  _Q? _med() {
    final g = Data.medGroups(Care.medsNow()).where((x) => x.slots.any(_slotW.containsKey)).toList();
    if (g.isEmpty) return null;
    final x = g[r.nextInt(g.length)];
    final rightS = x.slots.where(_slotW.containsKey).toList();
    const combos = [['morning'], ['afternoon'], ['evening'], ['night'], ['morning', 'night'], ['morning', 'evening'], ['morning', 'afternoon', 'night']];
    final wrong = _shuffle(combos.where((c) => c.join('+') != rightS.join('+')).toList()).take(3);
    final name = '${x.name} ${x.strength}'.trim();
    final times = _words(rightS).toLowerCase();
    return _Q(_L('When do you take $name?', '$name എപ്പോഴാണ് കഴിക്കേണ്ടത്?'),
        _shuffle([(_words(rightS), true), ...wrong.map((c) => (_words(c), false))]),
        _L('$name: ${x.dose.isNotEmpty ? '${x.dose}, ' : ''}$times. Every day at the same time. Tip: keep the strip where you will see it at that time, like next to your toothbrush or your plate.',
            '$name: ${x.dose.isNotEmpty ? '${x.dose}, ' : ''}$times. എല്ലാ ദിവസവും ഒരേ സമയത്ത്. ടിപ്പ്: ആ സമയത്ത് കാണുന്നിടത്ത് സ്ട്രിപ്പ് വെക്കുക.'),
        _L('Right. $name is taken $times.', 'ശരി. $name $times കഴിക്കണം.'));
  }

  _Q? _sign() {
    final w = Care.warnings().where((c) => c.signs.isNotEmpty).toList();
    if (w.isEmpty) return null;
    final c = w[r.nextInt(w.length)];
    final sign = c.signs[r.nextInt(c.signs.length)];
    final calm = _shuffle([
      _L('Feeling a bit sleepy after lunch', 'ഉച്ചഭക്ഷണത്തിന് ശേഷം അൽപം ഉറക്കം വരുന്നത്'),
      _L('Feeling hungry before dinner', 'അത്താഴത്തിന് മുമ്പ് വിശക്കുന്നത്'),
      _L('Wanting to sit down after a long walk', 'നീണ്ട നടത്തത്തിന് ശേഷം ഇരിക്കാൻ തോന്നുന്നത്'),
      _L('A slightly dry mouth on a hot day', 'ചൂടുള്ള ദിവസം വായ അൽപം വരളുന്നത്'),
    ]).take(3);
    return _Q(_L('Which of these means you should get help at once (call 108)?', 'ഇവയിൽ ഏതാണ് ഉടൻ സഹായം തേടേണ്ട (108 വിളിക്കേണ്ട) ലക്ഷണം?'),
        _shuffle([(sign, true), ...calm.map((t) => (t, false))]),
        _L('Because of your ${c.name.toLowerCase()}, these signs are an emergency: ${c.signs.join('; ')}. If any of them happens, call 108 straight away. Don’t wait to see if it passes.',
            'നിങ്ങളുടെ ${c.name} കാരണം ഈ ലക്ഷണങ്ങൾ അടിയന്തരമാണ്: ${c.signs.join('; ')}. ഇവയിൽ ഏതെങ്കിലും ഉണ്ടായാൽ ഉടൻ 108 വിളിക്കുക.'),
        _L('Right. "$sign" means call 108 at once.', 'ശരി. "$sign" ഉണ്ടായാൽ ഉടൻ 108 വിളിക്കുക.'));
  }

  _Q _missed() => _Q(
      _L('You forgot a dose. What should you usually do?', 'ഒരു ഡോസ് മറന്നു. സാധാരണ എന്ത് ചെയ്യണം?'),
      _shuffle([
        (_L('Take it when I remember, unless the next dose is nearly due. Never two together.', 'ഓർക്കുമ്പോൾ കഴിക്കുക, അടുത്ത ഡോസ് അടുത്താണെങ്കിൽ ഒഴിവാക്കുക. ഒരിക്കലും രണ്ടെണ്ണം ഒരുമിച്ച് അരുത്.'), true),
        (_L('Take two at the next time to catch up', 'അടുത്ത സമയത്ത് രണ്ടെണ്ണം കഴിക്കുക'), false),
        (_L('Stop the medicine for the day', 'അന്നത്തേക്ക് മരുന്ന് നിർത്തുക'), false),
      ]),
      _L('Never take two doses together to catch up. For most medicines: take it when you remember, but skip it if the next dose is nearly due. Some medicines differ, so check the leaflet or ask your pharmacist.',
          'പിടിച്ചെത്താൻ ഒരിക്കലും രണ്ട് ഡോസ് ഒരുമിച്ച് കഴിക്കരുത്. മിക്ക മരുന്നുകൾക്കും: ഓർക്കുമ്പോൾ കഴിക്കുക, അടുത്ത ഡോസ് അടുത്താണെങ്കിൽ ഒഴിവാക്കുക.'),
      _L('Right. Never double up.', 'ശരി. ഒരിക്കലും ഇരട്ടിയാക്കരുത്.'));

  void _start() {
    final l = [_med(), _sign()].whereType<_Q>().toList();
    while (l.length < 3) {
      l.add(l.length == 2 ? _missed() : (_med() ?? _missed()));
    }
    setState(() {
      qs = l.take(3).toList();
      i = 0;
      right = 0;
      chosen = null;
      again = false;
      done = false;
    });
  }

  void _next() {
    if (i + 1 < qs.length) {
      setState(() {
        i++;
        chosen = null;
        again = false;
      });
      return;
    }
    final r0 = Data.report();
    Data.put('neutrixTeachBack', {'version': r0 == null ? '' : Reports.version(r0), 'at': DateTime.now().toUtc().toIso8601String(), 'right': right, 'total': qs.length});
    setState(() => done = true);
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final saved = Data.get('neutrixTeachBack');
    Widget body;
    if (qs.isEmpty) {
      body = Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const Text('🎓', style: TextStyle(fontSize: 48), textAlign: TextAlign.center),
        const SizedBox(height: 10),
        Text(_L('Check you understood', 'മനസ്സിലായോ എന്ന് നോക്കാം'), style: display(26, m.text), textAlign: TextAlign.center),
        const SizedBox(height: 10),
        Text(
          saved is Map
              ? _L('Last time you got ${saved['right']} of ${saved['total']} right first time. Try again any time.', 'കഴിഞ്ഞ തവണ ${saved['total']}-ൽ ${saved['right']} ആദ്യ ശ്രമത്തിൽ ശരിയായി.')
              : _L('3 quick questions about your own medicines and care. If something is unclear, it explains it again more simply.', 'നിങ്ങളുടെ മരുന്നുകളെയും പരിചരണത്തെയും കുറിച്ച് 3 ചെറിയ ചോദ്യങ്ങൾ. വ്യക്തമല്ലെങ്കിൽ ലളിതമായി വീണ്ടും വിശദീകരിക്കും.'),
          style: TextStyle(color: m.muted, height: 1.45),
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: 22),
        FilledButton(onPressed: _start, child: Text(saved is Map ? _L('Try again', 'വീണ്ടും ശ്രമിക്കുക') : _L('Start', 'തുടങ്ങുക'))),
      ]);
    } else if (done) {
      final all = right == qs.length;
      body = Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(all ? '🎉' : '👍', style: const TextStyle(fontSize: 52), textAlign: TextAlign.center),
        const SizedBox(height: 10),
        Text(all ? _L('$right of ${qs.length}: you’ve got it.', '${qs.length}-ൽ $right: നിങ്ങൾക്ക് മനസ്സിലായി.') : _L('$right of ${qs.length} right first time. That’s fine: you went over the rest, and that’s how it sticks.', '${qs.length}-ൽ $right ആദ്യ ശ്രമത്തിൽ ശരി. കുഴപ്പമില്ല: ബാക്കിയും പഠിച്ചു.'),
            style: display(22, m.text, weight: FontWeight.w700), textAlign: TextAlign.center),
        const SizedBox(height: 10),
        Text(_L('Unsure about anything? Ask your doctor or pharmacist, or ask Emma.', 'എന്തെങ്കിലും സംശയമുണ്ടോ? ഡോക്ടറോടോ ഫാർമസിസ്റ്റിനോടോ എമ്മയോടോ ചോദിക്കുക.'), style: TextStyle(color: m.muted), textAlign: TextAlign.center),
        const SizedBox(height: 20),
        OutlinedButton(onPressed: _start, child: Text(_L('Try new questions', 'പുതിയ ചോദ്യങ്ങൾ'))),
      ]);
    } else {
      final q = qs[i];
      final answered = chosen != null;
      final ok = answered && q.opts[chosen!].$2;
      body = Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text('${_L('Question ${i + 1} of ${qs.length}', 'ചോദ്യം ${i + 1} / ${qs.length}')}${again ? ' · ${_L('one more try', 'ഒരിക്കൽ കൂടി')}' : ''}', style: TextStyle(color: m.muted, fontWeight: FontWeight.w700)),
        const SizedBox(height: 10),
        Text(q.q, style: display(22, m.text, weight: FontWeight.w700)),
        const SizedBox(height: 16),
        for (var n = 0; n < q.opts.length; n++)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: OutlinedButton(
              style: OutlinedButton.styleFrom(
                alignment: Alignment.centerLeft,
                padding: const EdgeInsets.all(16),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                foregroundColor: m.text,
                backgroundColor: answered && q.opts[n].$2 ? m.mint.withValues(alpha: .15) : answered && n == chosen ? m.coral.withValues(alpha: .12) : null,
                side: BorderSide(color: answered && q.opts[n].$2 ? m.mint : answered && n == chosen ? m.coral : m.line, width: 1.5),
              ),
              onPressed: answered
                  ? null
                  : () => setState(() {
                        chosen = n;
                        if (q.opts[n].$2 && !again) right++;
                      }),
              child: Text(q.opts[n].$1, style: const TextStyle(fontWeight: FontWeight.w600, height: 1.35)),
            ),
          ),
        if (answered) ...[
          const SizedBox(height: 6),
          if (ok)
            Text('✅ ${q.good}', style: TextStyle(color: m.mint, fontWeight: FontWeight.w700, height: 1.4))
          else
            AlertCard(level: 'amber', title: '💡 ${_L('Let me explain it more simply', 'ലളിതമായി വിശദീകരിക്കാം')}', text: q.simple),
          const SizedBox(height: 14),
          if (!ok && !again)
            FilledButton(
                onPressed: () => setState(() {
                      again = true;
                      chosen = null;
                      q.opts.shuffle(r);
                    }),
                child: Text(_L('Try this question again', 'ഈ ചോദ്യം വീണ്ടും')))
          else
            FilledButton(onPressed: _next, child: Text(i + 1 < qs.length ? _L('Next question', 'അടുത്ത ചോദ്യം') : _L('See result', 'ഫലം കാണുക'))),
        ],
      ]);
    }
    return Scaffold(
      appBar: NxAppBar(title: _L('Check you understood', 'മനസ്സിലായോ')),
      body: ListView(padding: const EdgeInsets.fromLTRB(20, 24, 20, 48), children: [body]),
    );
  }
}

// =====================================================================================================
// My Improvements: test results across reports (from the AI, copied never calculated) + report history
// =====================================================================================================
void openImprovements(BuildContext c) => openPage(c, 'improvements.html', Data.L('My Improvements', 'എന്റെ മെച്ചപ്പെടലുകൾ'));

class ImprovementsScreen extends StatefulWidget {
  const ImprovementsScreen({super.key});
  @override
  State<ImprovementsScreen> createState() => _ImprovementsScreenState();
}

class _ImprovementsScreenState extends State<ImprovementsScreen> {
  Map<String, dynamic>? data;
  bool loading = false, failed = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load({bool force = false}) async {
    final r = Data.report();
    if (r == null) return;
    final version = Reports.version(r);
    final saved = Data.get('neutrixLabTrends');
    if (!force && saved is Map && saved['version'] == version && saved['data'] is Map) {
      setState(() => data = Map<String, dynamic>.from(saved['data']));
      return;
    }
    setState(() {
      loading = true;
      failed = false;
    });
    try {
      final d = await Api.post('/api/lab-trends', {'report': Reports.fullText(r)});
      if (d['tests'] is! List) throw Exception('no tests');
      Data.put('neutrixLabTrends', {'version': version, 'data': d, 'at': DateTime.now().toUtc().toIso8601String()});
      data = d;
    } catch (_) {
      failed = true;
    }
    if (mounted) setState(() => loading = false);
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final r = Data.report();
    final tests = ((data?['tests'] as List?) ?? []).whereType<Map>().toList();
    final hist = <(String, String)>[
      if (r != null) ('${r['createdAt'] ?? ''}', _L('First report', 'ആദ്യ റിപ്പോർട്ട്')),
      ...Reports.followups().map((f) => ('${f['createdAt'] ?? ''}', f['comparison'] != null ? _L('New report compared', 'പുതിയ റിപ്പോർട്ട് താരതമ്യം') : _L('Report added', 'റിപ്പോർട്ട് ചേർത്തു'))),
    ];
    return Scaffold(
      appBar: NxAppBar(title: _L('My Improvements', 'എന്റെ മെച്ചപ്പെടലുകൾ'), actions: [if (r != null) IconButton(onPressed: () => _load(force: true), icon: const Icon(Icons.refresh), tooltip: 'Read again')]),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 16, 16, 48), children: [
        if (r == null) Text(_L('Upload your report first.', 'ആദ്യം റിപ്പോർട്ട് അപ്‌ലോഡ് ചെയ്യുക.'), style: TextStyle(color: m.muted)),
        if (r != null) ...[
          Text(_L('Test results', 'പരിശോധനാ ഫലങ്ങൾ'), style: display(22, m.text)),
          const SizedBox(height: 4),
          Text(_L('Every number in your reports with its date, copied exactly. Compare them with your doctor.', 'റിപ്പോർട്ടുകളിലെ ഓരോ ഫലവും തീയതിയോടെ. ഡോക്ടറുമായി താരതമ്യം ചെയ്യുക.'), style: TextStyle(color: m.muted, height: 1.4)),
          const SizedBox(height: 14),
          if (loading) const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator())),
          if (failed && data == null) AlertCard(level: 'amber', title: _L('Could not read the test results. Check the internet.', 'ഫലങ്ങൾ വായിക്കാനായില്ല. ഇന്റർനെറ്റ് പരിശോധിക്കുക.'), action: _L('Try again', 'വീണ്ടും ശ്രമിക്കുക'), onTap: () => _load(force: true)),
          if (data != null && tests.isEmpty) Text(_L('No test results with numbers were found in your reports.', 'റിപ്പോർട്ടുകളിൽ സംഖ്യാ ഫലങ്ങൾ കണ്ടില്ല.'), style: TextStyle(color: m.muted)),
          if (data != null && Insights.duplicateTests(data).isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(bottom: 14),
              child: AlertCard(
                level: 'amber',
                title: '🔁 ${_L('Same test repeated', 'ഒരേ പരിശോധന വീണ്ടും')}',
                text: [...Insights.duplicateTests(data).map(Insights.duplicateText), _L('Some tests do need repeating, and your doctor decides. This is only a reminder that can save money.', 'ചില പരിശോധനകൾ വീണ്ടും ചെയ്യേണ്ടി വരും; ഡോക്ടറാണ് തീരുമാനിക്കേണ്ടത്.')].join('\n\n'),
              ),
            ),
          for (final t in tests) Padding(padding: const EdgeInsets.only(bottom: 12), child: _TestCard(t: Map<String, dynamic>.from(t))),
          const SizedBox(height: 10),
          Text(_L('Report history', 'റിപ്പോർട്ട് ചരിത്രം'), style: display(22, m.text)),
          const SizedBox(height: 10),
          for (final h in hist)
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: Icon(Icons.description_outlined, color: m.mint),
              title: Text(h.$2, style: const TextStyle(fontWeight: FontWeight.w700)),
              subtitle: Text(_when(h.$1), style: TextStyle(color: m.muted)),
            ),
        ],
      ]),
    );
  }
}

class _TestCard extends StatelessWidget {
  final Map<String, dynamic> t;
  const _TestCard({required this.t});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final pts = ((t['points'] as List?) ?? []).whereType<Map>().toList()
      ..sort((a, b) => '${a['date'] ?? ''}'.compareTo('${b['date'] ?? ''}'));
    final vals = pts.map((p) => double.tryParse('${p['value']}'.split('/').first.replaceAll(RegExp(r'[^0-9.]'), ''))).toList();
    String trend = _L('Same', 'മാറ്റമില്ല');
    Color tc = m.muted;
    if (vals.length >= 2 && vals.first != null && vals.last != null && vals.first != vals.last) {
      if (t['better'] == 'lower' || t['better'] == 'higher') {
        final good = t['better'] == 'lower' ? vals.last! < vals.first! : vals.last! > vals.first!;
        trend = good ? _L('Better', 'മെച്ചപ്പെട്ടു') : _L('Worse', 'മോശമായി');
        tc = good ? m.mint : m.coral;
      } else {
        trend = _L('Changed', 'മാറി');
        tc = m.saffronInk;
      }
    }
    return MCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: Text('${t['name']}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
          if (pts.length >= 2)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(color: tc.withValues(alpha: .14), borderRadius: BorderRadius.circular(10)),
              child: Text(trend, style: TextStyle(color: tc, fontWeight: FontWeight.w800, fontSize: 12.5)),
            ),
        ]),
        const SizedBox(height: 8),
        Wrap(spacing: 6, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
          for (var i = 0; i < pts.length; i++) ...[
            if (i > 0) Icon(Icons.arrow_forward, size: 14, color: m.muted),
            Text.rich(TextSpan(children: [
              TextSpan(text: '${pts[i]['date'] ?? _L('Report ${pts[i]['doc'] ?? ''}', 'റിപ്പോർട്ട് ${pts[i]['doc'] ?? ''}')}: ', style: TextStyle(color: m.muted, fontSize: 13)),
              TextSpan(text: '${pts[i]['value']} ${t['unit'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w800)),
            ])),
          ],
        ]),
        if ('${t['normal'] ?? ''}'.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text('${_L('Normal', 'സാധാരണ')}: ${t['normal']}', style: TextStyle(color: m.muted, fontSize: 12.5))),
        if (pts.length >= 2 && pts.every((p) => DateTime.tryParse('${p['date']}') != null))
          ExplainChart(Insights.explain('${t['name']}', '${t['unit'] ?? ''}', [
            ('${t['name']}', [
              for (final p in pts)
                if (double.tryParse('${p['value']}'.split('/').first) != null) (DateTime.parse('${p['date']}'), double.parse('${p['value']}'.split('/').first))
            ])
          ], better: '${t['better'] ?? ''}', dates: false)),
      ]),
    );
  }
}

// =====================================================================================================
// Pill photo check: is this strip one of my medicines? (AI reads the label; safety check against today's list)
// =====================================================================================================
void openPillCheck(BuildContext c) => _push(c, const PillCheckScreen());

class PillCheckScreen extends StatefulWidget {
  const PillCheckScreen({super.key});
  @override
  State<PillCheckScreen> createState() => _PillCheckScreenState();
}

class _PillCheckScreenState extends State<PillCheckScreen> {
  Map<String, dynamic>? res;
  String? error;
  bool busy = false;
  File? photo;

  Future<void> _take(ImageSource src) async {
    final x = await ImagePicker().pickImage(source: src, maxWidth: 1400, imageQuality: 82);
    if (x == null) return;
    setState(() {
      photo = File(x.path);
      busy = true;
      res = null;
      error = null;
    });
    try {
      final bytes = await x.readAsBytes();
      final meds = Care.medsNow().map((d) => Data.doseName(d)).toSet().toList();
      final d = await Api.post('/api/pill-check', {'image': 'data:image/jpeg;base64,${base64Encode(bytes)}', 'medicines': meds}, timeout: const Duration(seconds: 60));
      res = d;
    } catch (_) {
      error = _L('Sorry, I couldn’t check the photo right now. It needs the internet. Please try again.', 'ക്ഷമിക്കണം, ഇപ്പോൾ ഫോട്ടോ പരിശോധിക്കാനായില്ല. ഇന്റർനെറ്റ് വേണം.');
    }
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final d = res;
    List<SafetyIssue> safety = [];
    if (d != null && d['readable'] == true) {
      final parts = '${d['generic'] ?? ''}'.split(RegExp(r'\s*(?:\+|,|/|\band\b)\s*', caseSensitive: false)).map((x) => x.trim()).where((x) => x.isNotEmpty).toList();
      final names = parts.isNotEmpty ? parts : ['${d['label_text'] ?? ''}'.split(RegExp(r'[,;]')).first.trim()];
      final extra = names.where((n) => n.isNotEmpty).map((n) => <String, dynamic>{'medicine': n, 'strength': '', 'slot': 'photo'}).toList();
      safety = Care.safety([...Care.medsNow(), ...extra]).where((s) => names.any((n) => s.title.toLowerCase().contains(n.toLowerCase().split(' ').first)) || s.title.contains('+')).toList();
    }
    return Scaffold(
      appBar: NxAppBar(title: _L('Check a medicine with a photo', 'ഫോട്ടോ എടുത്ത് മരുന്ന് പരിശോധിക്കുക')),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 16, 16, 48), children: [
        Text(_L('Take a photo of the strip or box label. Neutrix reads it and tells you if it is one of your medicines, with the right strength.', 'സ്ട്രിപ്പിന്റെയോ ബോക്സിന്റെയോ ലേബൽ ഫോട്ടോ എടുക്കുക. ഇത് നിങ്ങളുടെ മരുന്നാണോ, ശരിയായ അളവാണോ എന്ന് പറയും.'),
            style: TextStyle(color: m.muted, height: 1.4)),
        const SizedBox(height: 14),
        Row(children: [
          Expanded(child: FilledButton.icon(onPressed: busy ? null : () => _take(ImageSource.camera), icon: const Icon(Icons.photo_camera), label: Text(_L('Take photo', 'ഫോട്ടോ എടുക്കുക')))),
          const SizedBox(width: 10),
          IconButton.outlined(onPressed: busy ? null : () => _take(ImageSource.gallery), icon: const Icon(Icons.photo_library_outlined), tooltip: _L('From gallery', 'ഗാലറിയിൽ നിന്ന്')),
        ]),
        if (photo != null) Padding(padding: const EdgeInsets.only(top: 14), child: ClipRRect(borderRadius: BorderRadius.circular(18), child: Image.file(photo!, height: 200, fit: BoxFit.cover))),
        if (busy) Padding(padding: const EdgeInsets.all(20), child: Column(children: [const Orb(size: 50, fast: true), const SizedBox(height: 10), Text(_L('Reading the label…', 'ലേബൽ വായിക്കുന്നു…'))])),
        if (error != null) Padding(padding: const EdgeInsets.only(top: 14), child: AlertCard(level: 'amber', title: error!)),
        if (d != null) ...[
          const SizedBox(height: 14),
          if (d['readable'] != true)
            AlertCard(level: 'amber', title: '📷 ${_L('I couldn’t read a printed label', 'അച്ചടിച്ച ലേബൽ വായിക്കാനായില്ല')}', text: _L('Take the photo again in good light, close to the printed name and strength.', 'നല്ല വെളിച്ചത്തിൽ, പേരിനും അളവിനും അടുത്ത് വീണ്ടും ഫോട്ടോ എടുക്കുക.'))
          else if (d['match'] != null && d['same_strength'] != false)
            AlertCard(level: 'none', title: '✅ ${_L('This looks like ${d['match']}, which is in your schedule.', 'ഇത് ${d['match']} ആണെന്ന് തോന്നുന്നു, ഷെഡ്യൂളിലുണ്ട്.')}', text: _label(d))
          else if (d['match'] != null)
            AlertCard(level: 'red', title: '⚠️ ${_L('Different strength from your schedule (${d['match']})', 'ഷെഡ്യൂളിലുള്ളതിൽ (${d['match']}) നിന്ന് വ്യത്യസ്ത അളവ്')}', text: '${_label(d)}\n${_L('Ask your pharmacist before taking it.', 'കഴിക്കുന്നതിന് മുമ്പ് ഫാർമസിസ്റ്റിനോട് ചോദിക്കുക.')}')
          else
            AlertCard(level: 'red', title: '⚠️ ${_L('This is not one of your medicines', 'ഇത് നിങ്ങളുടെ മരുന്നുകളിൽ ഒന്നല്ല')}', text: '${_label(d)}\n${_L('Check with your pharmacist or doctor before taking it.', 'കഴിക്കുന്നതിന് മുമ്പ് ഫാർമസിസ്റ്റിനോടോ ഡോക്ടറോടോ ചോദിക്കുക.')}'),
          for (final s in safety) Padding(padding: const EdgeInsets.only(top: 10), child: AlertCard(level: s.level == 'high' ? 'red' : 'amber', title: s.title, text: s.text)),
        ],
      ]),
    );
  }

  String _label(Map d) => [
        if ('${d['label_text'] ?? ''}'.isNotEmpty) '${_L('Label says', 'ലേബലിൽ')}: “${d['label_text']}”',
        if ('${d['expiry'] ?? ''}'.isNotEmpty) '${_L('Expiry', 'കാലാവധി')}: ${d['expiry']}',
      ].join(' · ');
}

// =====================================================================================================
// Calendar reminders (kept alongside the app's own notifications): Google Calendar, or iPhone / other (.ics)
// =====================================================================================================
void openCalendar(BuildContext context) {
  final m = MX.of(context);
  final s = Data.schedule();
  final now = DateTime.now(), today = Data.dayKey(now);
  final doses = s == null ? <Map<String, dynamic>>[] : Data.dosesForDay(s, today);
  String compact(DateTime d) => '${d.year}${d.month.toString().padLeft(2, '0')}${d.day.toString().padLeft(2, '0')}T${d.hour.toString().padLeft(2, '0')}${d.minute.toString().padLeft(2, '0')}00';
  final slots = kSlots.keys.where((k) => doses.any((d) => d['slot'] == k)).toList();
  showModalBottomSheet(
    context: context,
    showDragHandle: true,
    isScrollControlled: true,
    builder: (ctx) => SafeArea(
      child: ListView(shrinkWrap: true, padding: const EdgeInsets.fromLTRB(20, 0, 20, 24), children: [
        Text(_L('Add to my calendar', 'എന്റെ കലണ്ടറിൽ ചേർക്കുക'), style: display(22, m.text)),
        const SizedBox(height: 6),
        Text(_L('The app already reminds you itself. You can also put your medicine times in your calendar.', 'ആപ്പ് തന്നെ ഓർമ്മിപ്പിക്കും. മരുന്ന് സമയങ്ങൾ കലണ്ടറിലും ചേർക്കാം.'), style: TextStyle(color: m.muted, height: 1.4)),
        const SizedBox(height: 16),
        Text('Google Calendar', style: const TextStyle(fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        if (slots.isEmpty) Text(_L('No medicine times yet.', 'മരുന്ന് സമയങ്ങൾ ഇല്ല.'), style: TextStyle(color: m.muted)),
        for (final k in slots)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: OutlinedButton.icon(
              icon: const Icon(Icons.event_available),
              label: Text('${kSlots[k]![Data.malayalam ? 2 : 1]} · ${kSlots[k]![3]}'),
              onPressed: () {
                final ds = doses.where((d) => d['slot'] == k).toList();
                final ends = ds.map((d) => Data.doseEndDay(d, today)).toList();
                final end = ends.contains(null) ? null : (ends.whereType<String>().toList()..sort()).last;
                final at = DateTime(now.year, now.month, now.day, kSlots[k]![0] as int);
                final u = Uri.https('calendar.google.com', '/calendar/render', {
                  'action': 'TEMPLATE',
                  'text': '💊 ${kSlots[k]![1]} medicines',
                  'dates': '${compact(at)}/${compact(at.add(const Duration(minutes: 10)))}',
                  'ctz': 'Asia/Kolkata',
                  'details': ds.map(Data.doseName).join('\n'),
                  'recur': 'RRULE:FREQ=DAILY${end == null ? '' : ';UNTIL=${end.replaceAll('-', '')}T235959Z'}',
                });
                launchUrl(u, mode: LaunchMode.externalApplication);
              },
            ),
          ),
        const SizedBox(height: 10),
        Text(_L('iPhone or another calendar', 'iPhone അല്ലെങ്കിൽ മറ്റ് കലണ്ടർ'), style: const TextStyle(fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        FilledButton.icon(
          icon: const Icon(Icons.ios_share),
          label: Text(_L('All medicine times + check-ups (.ics)', 'എല്ലാ മരുന്ന് സമയങ്ങളും ചെക്കപ്പുകളും (.ics)')),
          onPressed: () {
            Navigator.pop(ctx);
            shareCalendar(context);
          },
        ),
      ]),
    ),
  );
}

Future<void> shareCalendar(BuildContext context) async {
  final s = Data.schedule();
  final now = DateTime.now();
  final today = Data.dayKey(now);
  String esc(String x) => x.replaceAll('\\', '\\\\').replaceAll(';', '\\;').replaceAll(',', '\\,').replaceAll('\n', '\\n');
  String stamp(DateTime d) => '${d.year}${d.month.toString().padLeft(2, '0')}${d.day.toString().padLeft(2, '0')}T${d.hour.toString().padLeft(2, '0')}${d.minute.toString().padLeft(2, '0')}00';
  final lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Neutrix Health//EN', 'CALSCALE:GREGORIAN'];
  var n = 0;
  if (s != null) {
    final doses = Data.dosesForDay(s, today);
    for (final slot in kSlots.keys) {
      final ds = doses.where((d) => d['slot'] == slot).toList();
      if (ds.isEmpty) continue;
      final ends = ds.map((d) => Data.doseEndDay(d, today)).toList();
      final end = ends.contains(null) ? null : (ends.whereType<String>().toList()..sort()).last;
      final at = DateTime(now.year, now.month, now.day, kSlots[slot]![0] as int);
      lines.addAll([
        'BEGIN:VEVENT', 'UID:nx-$slot-${now.millisecondsSinceEpoch}@neutrix', 'DTSTAMP:${stamp(DateTime.now().toUtc())}Z',
        'DTSTART:${stamp(at)}', 'DTEND:${stamp(at.add(const Duration(minutes: 15)))}',
        'RRULE:FREQ=DAILY${end == null ? '' : ';UNTIL=${end.replaceAll('-', '')}T235959'}',
        'SUMMARY:${esc('💊 ${kSlots[slot]![1]} medicines')}', 'DESCRIPTION:${esc(ds.map(Data.doseName).join('\n'))}',
        'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:${esc('Time for your medicines')}', 'END:VALARM', 'END:VEVENT',
      ]);
      n++;
    }
  }
  final ck = Data.get('neutrixCheckups');
  final md = ck is Map && ck['content'] is Map ? '${(ck['content'] as Map)['English'] ?? (ck['content'] as Map).values.first}' : '';
  for (final l in md.split('\n').where((l) => l.startsWith('###'))) {
    final mm = RegExp(r'(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})').firstMatch(l);
    if (mm == null) continue;
    final d = DateTime(int.parse(mm[3]!), int.parse(mm[2]!), int.parse(mm[1]!), 9);
    if (d.isBefore(now)) continue;
    final what = l.replaceAll(RegExp(r'^###\s*(📅\s*)?'), '').replaceAll('**', '').replaceAll(mm[0]!, '').replaceAll(RegExp(r'^[\s—–:-]+|[\s—–:-]+$'), '');
    lines.addAll([
      'BEGIN:VEVENT', 'UID:nx-ck-${d.millisecondsSinceEpoch}@neutrix', 'DTSTAMP:${stamp(DateTime.now().toUtc())}Z',
      'DTSTART;VALUE=DATE:${stamp(d).substring(0, 8)}', 'SUMMARY:${esc('📅 Check-up: ${what.isEmpty ? 'doctor visit' : what}')}',
      'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:${esc('Check-up tomorrow')}', 'END:VALARM', 'END:VEVENT',
    ]);
    n++;
  }
  lines.add('END:VCALENDAR');
  if (n == 0) {
    if (context.mounted) toast(context, _L('No medicine times or check-ups to add yet.', 'ചേർക്കാൻ മരുന്ന് സമയങ്ങളോ ചെക്കപ്പുകളോ ഇല്ല.'));
    return;
  }
  final dir = await getTemporaryDirectory();
  final f = File('${dir.path}/Neutrix-reminders.ics');
  await f.writeAsString(lines.join('\r\n'));
  await Share.shareXFiles([XFile(f.path, mimeType: 'text/calendar')], text: _L('Open with your Calendar app to add the reminders.', 'റിമൈൻഡറുകൾ ചേർക്കാൻ കലണ്ടർ ആപ്പിൽ തുറക്കുക.'));
}

// =====================================================================================================
// Privacy & data
// =====================================================================================================
void openPrivacy(BuildContext c) => openPage(c, 'privacy.html', Data.L('Privacy & data', 'സ്വകാര്യതയും ഡാറ്റയും'));

class PrivacyScreen extends StatefulWidget {
  const PrivacyScreen({super.key});
  @override
  State<PrivacyScreen> createState() => _PrivacyScreenState();
}

class _PrivacyScreenState extends State<PrivacyScreen> {
  bool sure = false, busy = false;
  String status = '';

  Future<void> _deleteAll() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(_L('Delete everything?', 'എല്ലാം ഇല്ലാതാക്കണോ?')),
        content: Text(_L('All your medical issues, reports, plans, ticks, readings and symptoms will be deleted from this phone and your Neutrix account. This cannot be undone.', 'എല്ലാ മെഡിക്കൽ വിവരങ്ങളും ഈ ഫോണിൽ നിന്നും അക്കൗണ്ടിൽ നിന്നും ഇല്ലാതാകും. ഇത് തിരിച്ചെടുക്കാനാവില്ല.')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(_L('Cancel', 'റദ്ദാക്കുക'))),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: const Color(0xFFDC2626), foregroundColor: Colors.white), onPressed: () => Navigator.pop(ctx, true), child: Text(_L('Delete', 'ഇല്ലാതാക്കുക'))),
        ],
      ),
    );
    if (ok != true) return;
    setState(() {
      busy = true;
      status = _L('Deleting…', 'ഇല്ലാതാക്കുന്നു…');
    });
    final u = Cloud.i.user;
    try {
      final codes = KV.i.keys.where((k) => RegExp(r'^neutrixShare(::|$)').hasMatch(k)).map((k) => KV.i.json(k)).whereType<Map>().map((m) => '${m['code'] ?? ''}').where((c) => c.isNotEmpty).toList();
      KV.i.remove('neutrixCloudDirty', fromSync: true);
      if (u != null) {
        final db = FirebaseFirestore.instance;
        for (final col in ['store', 'chunks']) {
          final snap = await db.collection('users').doc(u.uid).collection(col).get();
          for (var i = 0; i < snap.docs.length; i += 400) {
            final b = db.batch();
            for (final d in snap.docs.skip(i).take(400)) {
              b.delete(d.reference);
            }
            await b.commit();
          }
        }
        await db.collection('users').doc(u.uid).delete().catchError((_) {});
        await db.collection('contacts').doc(u.uid).delete().catchError((_) {});
        for (final c in codes) {
          await db.collection('shares').doc(c).delete().catchError((_) {});
        }
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          busy = false;
          status = _L('Could not delete the copy in your account (check the internet). Nothing was signed out; please try again.', 'അക്കൗണ്ടിലെ പകർപ്പ് ഇല്ലാതാക്കാനായില്ല (ഇന്റർനെറ്റ് പരിശോധിക്കുക). വീണ്ടും ശ്രമിക്കുക.');
        });
      }
      return;
    }
    setState(() => status = _L('All your data is deleted. Signing out…', 'എല്ലാ ഡാറ്റയും ഇല്ലാതാക്കി. സൈൻ ഔട്ട് ചെയ്യുന്നു…'));
    await Future.delayed(const Duration(milliseconds: 900));
    for (final k in KV.i.keys.where((k) => k.startsWith('nx')).toList()) {
      KV.i.remove(k, fromSync: true);
    }
    await Cloud.i.signOut();
    if (mounted) Navigator.of(context).popUntil((r) => r.isFirst);
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    Widget sec(String title, List<String> items) => Padding(
          padding: const EdgeInsets.only(bottom: 14),
          child: MCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: display(18, m.text, weight: FontWeight.w700)),
              const SizedBox(height: 8),
              for (final x in items) Padding(padding: const EdgeInsets.only(bottom: 6), child: Text('•  $x', style: const TextStyle(height: 1.4))),
            ]),
          ),
        );
    return Scaffold(
      appBar: NxAppBar(title: _L('Privacy & data', 'സ്വകാര്യതയും ഡാറ്റയും')),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 16, 16, 48), children: [
        sec(_L('What Neutrix keeps', 'Neutrix സൂക്ഷിക്കുന്നത്'), [
          _L('Your reports, summaries, medicine plans, ticks, readings and symptoms.', 'റിപ്പോർട്ടുകൾ, സംഗ്രഹങ്ങൾ, മരുന്ന് പ്ലാനുകൾ, ടിക്കുകൾ, റീഡിംഗുകൾ, ലക്ഷണങ്ങൾ.'),
          _L('On this phone, and in your own Neutrix account so it syncs with the website.', 'ഈ ഫോണിലും വെബ്സൈറ്റുമായി സിങ്ക് ചെയ്യാൻ നിങ്ങളുടെ അക്കൗണ്ടിലും.'),
          _L('Only you can read your medical data. The Neutrix team sees only your email, phone and gender.', 'നിങ്ങളുടെ മെഡിക്കൽ ഡാറ്റ നിങ്ങൾക്ക് മാത്രം. Neutrix ടീം ഇമെയിൽ, ഫോൺ, ലിംഗം മാത്രം കാണും.'),
        ]),
        sec(_L('Where it goes', 'എവിടേക്ക് പോകുന്നു'), [
          _L('Report text and photos go to Google’s Gemini AI to make summaries and answers. Neutrix does not keep those copies.', 'സംഗ്രഹം ഉണ്ടാക്കാൻ റിപ്പോർട്ട് Google Gemini AI-ലേക്ക് പോകുന്നു. Neutrix അവ സൂക്ഷിക്കുന്നില്ല.'),
          _L('Nothing is shared unless you turn on family sharing or send something yourself.', 'കുടുംബവുമായി പങ്കിടൽ ഓണാക്കുകയോ നിങ്ങൾ അയയ്ക്കുകയോ ചെയ്യാതെ ഒന്നും പങ്കിടില്ല.'),
        ]),
        sec(_L('Your rights', 'നിങ്ങളുടെ അവകാശങ്ങൾ'), [
          _L('You can see, change or delete your data at any time. India’s Digital Personal Data Protection Act gives you these rights.', 'എപ്പോൾ വേണമെങ്കിലും ഡാറ്റ കാണാം, മാറ്റാം, ഇല്ലാതാക്കാം.'),
        ]),
        OutlinedButton.icon(
          onPressed: () => launchUrl(Uri.parse('$kServer/privacy-policy.html'), mode: LaunchMode.externalApplication),
          icon: const Icon(Icons.policy_outlined),
          label: Text(_L('Read the full privacy policy', 'സ്വകാര്യതാ നയം വായിക്കുക')),
        ),
        const SizedBox(height: 22),
        if (Cloud.i.user != null)
          AlertCard(
            level: 'red',
            title: '🗑 ${_L('Delete all my data', 'എന്റെ എല്ലാ ഡാറ്റയും ഇല്ലാതാക്കുക')}',
            text: _L('This deletes all your medical issues, reports, plans, ticks, readings and symptoms from this phone and from your Neutrix account, stops family sharing, and signs you out. Your sign-in itself stays; to remove it too, use Report a problem on the website.',
                'എല്ലാ മെഡിക്കൽ വിവരങ്ങളും ഈ ഫോണിൽ നിന്നും അക്കൗണ്ടിൽ നിന്നും ഇല്ലാതാക്കി, കുടുംബ പങ്കിടൽ നിർത്തി, സൈൻ ഔട്ട് ചെയ്യും.'),
            children: [
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                value: sure,
                onChanged: busy ? null : (v) => setState(() => sure = v ?? false),
                title: Text(_L('I understand this cannot be undone', 'ഇത് തിരിച്ചെടുക്കാനാവില്ലെന്ന് മനസ്സിലായി')),
                controlAffinity: ListTileControlAffinity.leading,
              ),
              FilledButton(
                style: FilledButton.styleFrom(backgroundColor: const Color(0xFFDC2626), foregroundColor: Colors.white),
                onPressed: sure && !busy ? _deleteAll : null,
                child: Text(_L('Delete everything', 'എല്ലാം ഇല്ലാതാക്കുക')),
              ),
              if (status.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Text(status, style: TextStyle(color: m.muted))),
            ],
          ),
      ]),
    );
  }
}
