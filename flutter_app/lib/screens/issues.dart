// My medical issues: pick one, or add a new one (same list as the website).
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/cloud.dart';
import '../core/data.dart';
import '../core/family.dart';
import '../core/kv.dart';
import '../ui/chrome.dart';
import 'web_feature.dart';
import 'profile.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

const _cats = [
  ['surgery', '🏥', 'Surgery / Operation', 'ശസ്ത്രക്രിയ'], ['heart', '❤️', 'Heart', 'ഹൃദയം'], ['diabetes', '🩸', 'Diabetes / Sugar', 'പ്രമേഹം'],
  ['infection', '🦠', 'Infection / Fever', 'അണുബാധ / പനി'], ['injury', '🦴', 'Injury / Fracture', 'പരിക്ക് / ഒടിവ്'], ['respiratory', '🫁', 'Breathing / Lungs', 'ശ്വാസകോശം'],
  ['pregnancy', '🤰', 'Pregnancy', 'ഗർഭധാരണം'], ['other', '🩺', 'Other', 'മറ്റുള്ളവ'],
];

class IssuesScreen extends StatelessWidget {
  final bool root;
  const IssuesScreen({super.key, this.root = false});

  /// An issue was opened since the app started (until then the app shows My issues first).
  static final picked = ValueNotifier<bool>(false);

  static const _grad = LinearGradient(colors: [Color(0xFFFF007A), Color(0xFFA855F7), Color(0xFF3B82F6), Color(0xFF00F2FE)]);

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return ListenableBuilder(
      listenable: Listenable.merge([KV.i, Cloud.i]),
      builder: (context, _) {
        final who = Data.activePerson();
        final list = Data.issuesOf(who)..sort((a, b) => '${b.raw['createdAt'] ?? ''}'.compareTo('${a.raw['createdAt'] ?? ''}'));
        final activeId = KV.i.get('neutrixActiveIssue');
        final name = '${Data.currentPerson()['name'] ?? ''}'.trim();
        // Someone who shares with you from their OWN account: their issues live there, so none can be added here
        final receive = '${Data.currentPerson()['link']}' == 'receive';
        return Scaffold(
          appBar: NxAppBar(title: Data.L('My issues', 'എന്റെ പ്രശ്നങ്ങൾ'), subtitle: '', sos: true, back: !root),
          body: RefreshIndicator(
            onRefresh: () => Cloud.i.pull(),
            // root: the dock floats over the bottom, so leave room for it
            child: ListView(padding: EdgeInsets.fromLTRB(16, 18, 16, root ? 130 : 40), children: [
              // header, like the main app
              Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
                Expanded(child: Text('🗂️ ${Data.L('My Medical Issues', 'എന്റെ മെഡിക്കൽ പ്രശ്നങ്ങൾ')}', style: display(26, m.text))),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                  decoration: BoxDecoration(borderRadius: BorderRadius.circular(20), border: Border.all(color: m.line)),
                  child: Text(Data.L('${list.length} issue${list.length == 1 ? '' : 's'}', '${list.length} പ്രശ്നങ്ങൾ'), style: TextStyle(color: m.muted, fontSize: 12.5, fontWeight: FontWeight.w700)),
                ),
              ]),
              const SizedBox(height: 8),
              if (receive)
                Text.rich(
                  TextSpan(children: Data.malayalam
                      ? [const TextSpan(text: 'നിങ്ങൾ '), TextSpan(text: name, style: const TextStyle(fontWeight: FontWeight.w800)), const TextSpan(text: '-നെ പരിചരിക്കുന്നു. അവരുടെ മെഡിക്കൽ പ്രശ്നങ്ങൾ അവരുടെ സ്വന്തം അക്കൗണ്ടിലാണ്.')]
                      : [const TextSpan(text: "You're looking after "), TextSpan(text: name, style: const TextStyle(fontWeight: FontWeight.w800)), const TextSpan(text: '. Their medical issues stay in their own account.')]),
                  style: TextStyle(color: m.text.withValues(alpha: .85), fontSize: 15.5, height: 1.45),
                )
              else
              Text.rich(
                TextSpan(children: [
                  TextSpan(text: Data.L('Welcome back, ', 'വീണ്ടും സ്വാഗതം, ')),
                  TextSpan(text: name.isEmpty ? Data.L('there', '') : name, style: const TextStyle(fontWeight: FontWeight.w800)),
                  TextSpan(text: Data.L('! 👋 Pick an issue to continue, or add a new one.', '! 👋 തുടരാൻ ഒരു പ്രശ്നം തിരഞ്ഞെടുക്കുക, അല്ലെങ്കിൽ പുതിയത് ചേർക്കുക.')),
                ]),
                style: TextStyle(color: m.text.withValues(alpha: .85), fontSize: 15.5, height: 1.45),
              ),
              const SizedBox(height: 6),
              Text(Data.L('Each issue keeps its own reports, summary, medicine schedule and chat.', 'ഓരോ പ്രശ്നത്തിനും സ്വന്തം റിപ്പോർട്ടുകളും സംഗ്രഹവും മരുന്ന് ഷെഡ്യൂളും.'),
                  style: TextStyle(color: m.muted, fontSize: 13.5, height: 1.4)),
              const SizedBox(height: 18),
              if (!receive) ...[
                FilledButton(onPressed: () => _edit(context, null), child: Text('+  ${Data.L('Add Medical Issue', 'മെഡിക്കൽ പ്രശ്നം ചേർക്കുക')}')),
              ],
              const SizedBox(height: 22),
              const _PeopleBar(),
              const SizedBox(height: 18),
              if (Cloud.i.syncing && list.isEmpty)
                Padding(padding: const EdgeInsets.all(24), child: Center(child: Text('Getting your data…', style: TextStyle(color: m.muted)))),
              // No issues yet: the main app's empty state (🗂, title, text, orange button)
              if (receive) _receiveCard(context, m, name)
              else ...[
              if (list.isEmpty && !Cloud.i.syncing) _empty(context, m),
              for (var n = 0; n < list.length; n++)
                Padding(padding: const EdgeInsets.only(bottom: 16), child: Rise(index: n, child: _card(context, m, list[n], list[n].id == activeId))),
              // "Add a medical issue" card (dashed, gradient-ring ＋), only when there are issues
              if (list.isNotEmpty)
                GestureDetector(
                  onTap: () => _edit(context, null),
                  child: CustomPaint(
                    painter: _DashBox(m.line),
                    child: SizedBox(
                      height: 91,
                      child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                        Container(
                          width: 58,
                          height: 58,
                          padding: const EdgeInsets.all(2),
                          decoration: const BoxDecoration(shape: BoxShape.circle, gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFFFF007A), Color(0xFFA855F7), Color(0xFF3B82F6), Color(0xFF00F2FE)])),
                          child: Container(
                            alignment: Alignment.center,
                            decoration: BoxDecoration(color: m.surface, shape: BoxShape.circle),
                            child: Text('+', style: TextStyle(fontSize: 30, height: 1, color: m.text, fontWeight: FontWeight.w400)),
                          ),
                        ),
                        const SizedBox(height: 12),
                        Text(Data.L('Add a medical issue', 'മെഡിക്കൽ പ്രശ്നം ചേർക്കുക'), style: TextStyle(color: _sec(m), fontWeight: FontWeight.w700, fontSize: 14.5)),
                      ]),
                    ),
                  ),
                ),
              ],
              _how(m),
            ]),
          ),
        );
      },
    );
  }

  // the main app's --text-secondary
  static Color _sec(MX m) => m.bg.computeLuminance() < .5 ? const Color(0xFFB4CFCC) : const Color(0xFF3C5E5F);

  Widget _receiveCard(BuildContext context, MX m, String name) => Padding(
        padding: const EdgeInsets.fromLTRB(10, 36, 10, 36),
        child: Column(children: [
          const Text('📥', style: TextStyle(fontSize: 48, height: 1.6)),
          const SizedBox(height: 12),
          Text(Data.L('${name.isEmpty ? 'They' : name} shares from their own account', '$name അവരുടെ അക്കൗണ്ടിൽ നിന്ന് പങ്കിടുന്നു'), textAlign: TextAlign.center,
              style: display(23, m.text).copyWith(fontWeight: FontWeight.w800, height: 1.15)),
          const SizedBox(height: 4),
          Text(Data.L('They add their own reports and medicines. Here you see their doses, reports and alerts live.', 'അവരുടെ റിപ്പോർട്ടുകളും മരുന്നുകളും അവർ തന്നെ ചേർക്കുന്നു. ഇവിടെ നിങ്ങൾക്ക് അവരുടെ ഡോസുകളും റിപ്പോർട്ടുകളും അലേർട്ടുകളും തത്സമയം കാണാം.'),
              textAlign: TextAlign.center, style: TextStyle(color: _sec(m), fontSize: 16, height: 1.55)),
          const SizedBox(height: 20),
          FilledButton(
            onPressed: () => openPage(context, 'caregiver.html?code=${Data.currentPerson()['code'] ?? ''}', Data.L('Looking after', 'പരിചരിക്കുന്നവർ')),
            style: FilledButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 26, vertical: 13), textStyle: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w800)),
            child: Text('🟢 ${Data.L('Their doses, reports and alerts (live)', 'അവരുടെ ഡോസുകൾ, റിപ്പോർട്ടുകൾ (തത്സമയം)')}'),
          ),
        ]),
      );

  Widget _empty(BuildContext context, MX m) => Padding(
        padding: const EdgeInsets.fromLTRB(10, 36, 10, 36),
        child: Column(children: [
          const Text('🗂', style: TextStyle(fontSize: 48, height: 1.6)),
          const SizedBox(height: 12),
          Text(Data.L('No medical issues yet', 'ഇതുവരെ ആരോഗ്യ പ്രശ്നങ്ങൾ ഇല്ല'), textAlign: TextAlign.center, style: display(23, m.text).copyWith(fontWeight: FontWeight.w800, height: 1.15)),
          const SizedBox(height: 4),
          Text(
            Data.L('Add your first issue, for example "Heart surgery – Oct 2026", to start uploading reports.',
                'റിപ്പോർട്ടുകൾ അപ്‌ലോഡ് ചെയ്യാൻ തുടങ്ങാൻ നിങ്ങളുടെ ആദ്യ പ്രശ്നം ചേർക്കുക, ഉദാ: "ഹൃദയ ശസ്ത്രക്രിയ – ഒക്ടോ 2026".'),
            textAlign: TextAlign.center,
            style: TextStyle(color: _sec(m), fontSize: 16, height: 1.55),
          ),
          const SizedBox(height: 20),
          FilledButton(
            onPressed: () => _edit(context, null),
            style: FilledButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 26, vertical: 13), textStyle: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w800)),
            child: Text('+ ${Data.L('Add Medical Issue', 'മെഡിക്കൽ പ്രശ്നം ചേർക്കുക')}'),
          ),
        ]),
      );

  // "How it works" strip (issues.html .how-strip), then "Check your labels" and the notice
  Widget _how(MX m) {
    const icons = ['＋', '📂', '🧠', '🗂'];
    final steps = [
      Data.L('Press ＋ to add a medical issue, like a surgery or an illness.', 'ശസ്ത്രക്രിയ അല്ലെങ്കിൽ രോഗം പോലുള്ള ഒരു ആരോഗ്യ പ്രശ്നം ചേർക്കാൻ ＋ അമർത്തുക.'),
      Data.L('Open the issue to reach its dashboard.', 'അതിന്റെ ഡാഷ്ബോർഡിലേക്ക് പോകാൻ പ്രശ്നം തുറക്കുക.'),
      Data.L('Upload reports, get the AI summary, and track medicines for that issue.', 'ആ പ്രശ്നത്തിനായി റിപ്പോർട്ടുകൾ അപ്‌ലോഡ് ചെയ്യുക, AI സംഗ്രഹം നേടുക, മരുന്നുകൾ ട്രാക്ക് ചെയ്യുക.'),
      Data.L('Add more issues anytime. Each one keeps its own data.', 'എപ്പോൾ വേണമെങ്കിലും കൂടുതൽ പ്രശ്നങ്ങൾ ചേർക്കാം. ഓരോന്നിനും അതിന്റേതായ വിവരങ്ങൾ ഉണ്ടാകും.'),
    ];
    final sec = _sec(m);
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(0, 22, 0, 18),
          child: Text(Data.L('HOW IT WORKS', 'ഇത് എങ്ങനെ പ്രവർത്തിക്കുന്നു').toUpperCase(), textAlign: TextAlign.center,
              style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, letterSpacing: 2.5, color: m.muted)),
        ),
        for (var i = 0; i < 4; i++)
          Padding(
            padding: EdgeInsets.only(bottom: i < 3 ? 16 : 0),
            child: Container(
              padding: const EdgeInsets.fromLTRB(18, 20, 18, 18),
              decoration: BoxDecoration(color: m.surface, borderRadius: BorderRadius.circular(16), border: Border.all(color: m.line)),
              child: Stack(clipBehavior: Clip.none, children: [
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Container(
                    width: 40,
                    height: 40,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(color: const Color(0x1A7F7F7F), borderRadius: BorderRadius.circular(12)),
                    child: Text(icons[i], style: TextStyle(fontSize: 19, color: m.text)),
                  ),
                  const SizedBox(height: 14),
                  Text(steps[i], style: TextStyle(fontSize: 13.5, height: 1.55, color: sec)),
                ]),
                Positioned(top: -4, right: 0, child: Text('0${i + 1}', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, letterSpacing: 1, color: m.muted))),
              ]),
            ),
          ),
        const SizedBox(height: 16),
        // ⚠️ Check your labels (amber, thick left edge)
        Container(
          decoration: BoxDecoration(color: const Color(0x14F59E0B), borderRadius: BorderRadius.circular(14), border: Border.all(color: const Color(0x59F59E0B))),
          clipBehavior: Clip.antiAlias,
          child: IntrinsicHeight(
            child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Container(width: 4, color: const Color(0xFFF59E0B)),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(14, 16, 18, 16),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(Data.L('⚠️ Check your labels', '⚠️ ലേബലുകൾ പരിശോധിക്കുക'), style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5, height: 1.6, color: m.text)),
                    const SizedBox(height: 4),
                    Text(Data.L('Always confirm medicine names and doses against the printed pharmacy label.', 'മരുന്നിന്റെ പേരും ഡോസും ഫാർമസിയിൽ നിന്നുള്ള അച്ചടിച്ച ലേബലുമായി എപ്പോഴും ഒത്തുനോക്കുക.'),
                        style: TextStyle(fontSize: 13, height: 1.5, color: sec)),
                  ]),
                ),
              ),
            ]),
          ),
        ),
        const SizedBox(height: 16),
        // Notice
        Container(
          padding: const EdgeInsets.fromLTRB(18, 16, 18, 16),
          decoration: BoxDecoration(borderRadius: BorderRadius.circular(14), border: Border.all(color: m.line)),
          child: Text.rich(
            TextSpan(children: [
              TextSpan(text: Data.L('Notice:', 'അറിയിപ്പ്:'), style: const TextStyle(fontWeight: FontWeight.w700)),
              TextSpan(text: Data.L(' Neutrix organizes and explains medical records. It does not diagnose, prescribe, or replace advice from a qualified doctor. Double-check your physical prescription labels.',
                  ' ന്യൂട്രിക്സ് മെഡിക്കൽ രേഖകൾ ക്രമീകരിക്കുകയും വിശദീകരിക്കുകയും മാത്രമേ ചെയ്യുന്നുള്ളൂ. ഇത് രോഗനിർണയം നടത്തുകയോ മരുന്ന് നിർദ്ദേശിക്കുകയോ യോഗ്യതയുള്ള ഡോക്ടറുടെ ഉപദേശത്തിന് പകരമാവുകയോ ചെയ്യുന്നില്ല. നിങ്ങളുടെ കുറിപ്പടി ലേബലുകൾ വീണ്ടും പരിശോധിക്കുക.')),
            ]),
            style: TextStyle(fontSize: 12.5, height: 1.55, color: m.muted),
          ),
        ),
      ]),
    );
  }

  Widget _card(BuildContext context, MX m, Issue issue, bool active) {
    final cat = _cats.firstWhere((c) => c[0] == '${issue.raw['category'] ?? 'other'}', orElse: () => _cats.last);
    final report = Data.get('neutrixReport', issue.id);
    final sched = Data.get('neutrixSchedule', issue.id);
    final today = Data.dayKey(DateTime.now());
    final doses = sched is Map ? Data.dosesForDay(Map<String, dynamic>.from(sched), today) : <Map<String, dynamic>>[];
    final ticks = sched is Map ? Data.ticks(Map<String, dynamic>.from(sched), today) : <String, dynamic>{};
    final done = doses.where((d) => ticks.containsKey('${d['id']}')).length;
    String since = '';
    if (issue.startDate.isNotEmpty) {
      try {
        final d = Data.keyToDate(issue.startDate);
        const mo = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        since = Data.L('Since ${d.day} ${mo[d.month - 1]} ${d.year}', '${d.day} ${mo[d.month - 1]} ${d.year} മുതൽ');
      } catch (_) {}
    }
    final meta = [Data.malayalam ? cat[3] : cat[2], if (since.isNotEmpty) since, if (issue.hospital.isNotEmpty) issue.hospital].join(' · ');
    Widget tag(String t, {Color? fg, Color? bg}) => Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
          decoration: BoxDecoration(color: bg ?? m.surface2, borderRadius: BorderRadius.circular(20), border: bg == null ? Border.all(color: m.line) : null),
          child: Text(t, style: TextStyle(color: fg ?? m.muted, fontSize: 12.5, fontWeight: FontWeight.w700)),
        );
    final purple = const Color(0xFFA855F7);
    void open() {
      Data.setActive(issue.id);
      IssuesScreen.picked.value = true;
      if (!root) Navigator.of(context).popUntil((r) => r.isFirst);
    }

    return Container(
      decoration: BoxDecoration(
        color: m.bg,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: active ? purple.withValues(alpha: .45) : m.line),
        boxShadow: active ? [BoxShadow(color: purple.withValues(alpha: .10), blurRadius: 24, spreadRadius: -6, offset: const Offset(0, 8))] : null,
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Opacity(opacity: active ? 1 : .35, child: Container(height: 3, decoration: const BoxDecoration(gradient: _grad))),
        Padding(
          padding: const EdgeInsets.fromLTRB(18, 20, 18, 18),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [
              Container(
                width: 56,
                height: 56,
                padding: const EdgeInsets.all(2),
                decoration: BoxDecoration(borderRadius: BorderRadius.circular(15), gradient: const LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFFFF007A), Color(0xFFA855F7), Color(0xFF3B82F6), Color(0xFF00F2FE)])),
                child: Container(alignment: Alignment.center, decoration: BoxDecoration(color: m.surface, borderRadius: BorderRadius.circular(13)), child: Text(cat[1], style: const TextStyle(fontSize: 26))),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(issue.title, style: display(20, m.text)),
                  const SizedBox(height: 4),
                  Text(meta, style: TextStyle(color: m.muted, fontSize: 13.5, height: 1.4)),
                ]),
              ),
            ]),
            if ('${issue.raw['notes'] ?? ''}'.isNotEmpty) ...[
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: m.surface2.withValues(alpha: .6), borderRadius: BorderRadius.circular(10)),
                child: Text('${issue.raw['notes']}', maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(color: m.muted, fontSize: 13.5)),
              ),
            ],
            const SizedBox(height: 14),
            Wrap(spacing: 8, runSpacing: 8, children: [
              if (active) tag('⭐ ${Data.L('Last opened', 'അവസാനം തുറന്നത്')}', fg: const Color(0xFFC4B5FD), bg: purple.withValues(alpha: .14)),
              report != null
                  ? tag('📋 ${Data.L('Summary ready', 'സംഗ്രഹം തയ്യാർ')}', fg: m.mint, bg: m.mint.withValues(alpha: .12))
                  : tag('📄 ${Data.L('No reports yet', 'റിപ്പോർട്ടുകൾ ഇല്ല')}'),
              if (doses.isNotEmpty) tag('💊 $done/${doses.length} ${Data.L('doses today', 'ഇന്നത്തെ ഡോസുകൾ')}', fg: m.mint, bg: m.mint.withValues(alpha: .12)),
            ]),
            const SizedBox(height: 16),
            Row(children: [
              Expanded(child: FilledButton(onPressed: open, child: Text('${Data.L('Open', 'തുറക്കുക')} →'))),
              const SizedBox(width: 8),
              OutlinedButton(
                onPressed: () => _edit(context, issue),
                style: OutlinedButton.styleFrom(foregroundColor: m.text, side: BorderSide(color: m.line, width: 1.5), padding: const EdgeInsets.symmetric(horizontal: 18)),
                child: Text('✏️ ${Data.L('Edit', 'മാറ്റുക')}'),
              ),
              const SizedBox(width: 8),
              _DeleteBtn(onDelete: () => _delete(issue.id)),
            ]),
          ]),
        ),
      ]),
    );
  }

  static void _delete(String id) {
    final list = (KV.i.json('neutrixIssues') as List? ?? []).where((i) => !(i is Map && '${i['id']}' == id)).toList();
    KV.i.setJson('neutrixIssues', list);
    for (final k in KV.i.keys.toList()) {
      if (k.endsWith('::$id')) KV.i.remove(k);
    }
    if (KV.i.get('neutrixActiveIssue') == id) KV.i.remove('neutrixActiveIssue');
  }

  void _edit(BuildContext context, Issue? issue) {
    final title = TextEditingController(text: issue?.title ?? ''), hospital = TextEditingController(text: issue?.hospital ?? '');
    final notes = TextEditingController(text: '${issue?.raw['notes'] ?? ''}');
    var cat = '${issue?.raw['category'] ?? 'surgery'}';
    var err = '';
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, set) => Padding(
          padding: EdgeInsets.fromLTRB(16, 0, 16, MediaQuery.of(ctx).viewInsets.bottom + 20),
          child: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Text(issue == null ? Data.L('Add Medical Issue', 'മെഡിക്കൽ പ്രശ്നം ചേർക്കുക') : Data.L('Edit Medical Issue', 'മെഡിക്കൽ പ്രശ്നം മാറ്റുക'), style: display(22, MX.of(ctx).text)),
              const SizedBox(height: 4),
              Text(Data.L('Give it a name you will recognise later.', 'പിന്നീട് തിരിച്ചറിയാവുന്ന ഒരു പേര് നൽകുക.'), style: TextStyle(color: MX.of(ctx).muted)),
              const SizedBox(height: 14),
              TextField(controller: title, decoration: InputDecoration(labelText: Data.L('Issue name', 'പ്രശ്നത്തിന്റെ പേര്'), hintText: 'e.g. Heart surgery – Oct 2026', errorText: err.isEmpty ? null : err), textCapitalization: TextCapitalization.sentences),
              const SizedBox(height: 12),
              Wrap(spacing: 8, runSpacing: 8, children: [
                for (final c in _cats) ChoiceChip(label: Text('${c[1]} ${Data.malayalam ? c[3] : c[2]}'), selected: cat == c[0], onSelected: (_) => set(() => cat = c[0])),
              ]),
              const SizedBox(height: 12),
              TextField(controller: hospital, decoration: InputDecoration(labelText: Data.L('Hospital or doctor (optional)', 'ആശുപത്രി / ഡോക്ടർ (ഐച്ഛികം)'))),
              const SizedBox(height: 12),
              TextField(controller: notes, decoration: InputDecoration(labelText: Data.L('Notes (optional)', 'കുറിപ്പുകൾ (ഐച്ഛികം)')), maxLines: 2),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: () {
                  if (title.text.trim().isEmpty) {
                    set(() => err = Data.L('Please enter a name for this issue.', 'ഒരു പേര് നൽകുക.'));
                    return;
                  }
                  final c = _cats.firstWhere((x) => x[0] == cat);
                  if (issue == null) {
                    final i = Data.addIssue(title: title.text.trim(), category: cat, icon: c[1], hospital: hospital.text.trim(), notes: notes.text.trim(), startDate: Data.dayKey(DateTime.now()));
                    Data.setActive(i.id);
                    IssuesScreen.picked.value = true;
                    Navigator.pop(ctx);
                    if (!root) Navigator.of(context).popUntil((r) => r.isFirst);
                  } else {
                    final list = (KV.i.json('neutrixIssues') as List? ?? []).map((i) {
                      if (i is Map && '${i['id']}' == issue.id) {
                        return {...i, 'title': title.text.trim(), 'category': cat, 'icon': c[1], 'hospital': hospital.text.trim(), 'notes': notes.text.trim()};
                      }
                      return i;
                    }).toList();
                    KV.i.setJson('neutrixIssues', list);
                    Navigator.pop(ctx);
                  }
                },
                child: Text(issue == null ? Data.L('Add Issue', 'ചേർക്കുക') : Data.L('Save changes', 'സേവ് ചെയ്യുക')),
              ),
            ]),
          ),
        ),
      ),
    );
  }
}

/// Delete in two taps (like the main app): first tap asks "Delete?", the second deletes.
class _DeleteBtn extends StatefulWidget {
  final VoidCallback onDelete;
  const _DeleteBtn({required this.onDelete});
  @override
  State<_DeleteBtn> createState() => _DeleteBtnState();
}

class _DeleteBtnState extends State<_DeleteBtn> {
  bool armed = false;
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return OutlinedButton(
      onPressed: () {
        if (armed) {
          widget.onDelete();
          return;
        }
        setState(() => armed = true);
        Future.delayed(const Duration(seconds: 4), () {
          if (mounted) setState(() => armed = false);
        });
      },
      style: OutlinedButton.styleFrom(
        foregroundColor: m.coral,
        side: BorderSide(color: m.coral, width: 1.5),
        padding: EdgeInsets.symmetric(horizontal: armed ? 14 : 0),
        minimumSize: const Size(52, 48),
        shape: armed ? const StadiumBorder() : const CircleBorder(),
      ),
      child: Text(armed ? Data.L('Delete?', 'ഇല്ലാതാക്കണോ?') : '🗑', style: const TextStyle(fontWeight: FontWeight.w800)),
    );
  }
}

class _DashBox extends CustomPainter {
  final Color color;
  _DashBox(this.color);
  @override
  void paint(Canvas canvas, Size s) {
    final p = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2;
    for (final mt in (Path()..addRRect(RRect.fromRectAndRadius((Offset.zero & s).deflate(1), const Radius.circular(18)))).computeMetrics()) {
      for (double d = 0; d < mt.length; d += 12) {
        canvas.drawPath(mt.extractPath(d, d + 7), p);
      }
    }
  }

  @override
  bool shouldRepaint(_DashBox o) => o.color != color;
}


// ---------- Family Hub: whose health (one login for Mom, Dad, Grandpa…) ----------
const _rel = [
  ['Mother', 'അമ്മ', '👩'], ['Father', 'അച്ഛൻ', '👨'], ['Grandmother', 'മുത്തശ്ശി', '👵'], ['Grandfather', 'മുത്തച്ഛൻ', '👴'],
  ['Wife', 'ഭാര്യ', '👩'], ['Husband', 'ഭർത്താവ്', '👨'], ['Daughter', 'മകൾ', '👧'], ['Son', 'മകൻ', '👦'], ['Other', 'മറ്റൊരാൾ', '🧑'],
];
String _relName(String r) {
  for (final x in _rel) {
    if (x[0] == r) return Data.L(x[0], x[1]);
  }
  return r;
}

class _PeopleBar extends StatelessWidget {
  const _PeopleBar();
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final active = Data.activePerson();
    final all = Data.allPeople();
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(Data.L('WHOSE HEALTH', 'ആരുടെ ആരോഗ്യം'), style: TextStyle(color: m.muted, fontWeight: FontWeight.w800, fontSize: 12, letterSpacing: 1.6)),
      const SizedBox(height: 8),
      SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(children: [
          for (final p in all)
            Padding(
              padding: const EdgeInsets.only(right: 10),
              child: Material(
                color: m.surface,
                shape: StadiumBorder(side: BorderSide(color: p['id'] == active ? m.mint : m.line, width: p['id'] == active ? 2 : 1)),
                child: InkWell(
                  customBorder: const StadiumBorder(),
                  onTap: () => Data.setActivePerson('${p['id']}'),
                  onLongPress: p['me'] == true ? null : () => _personSheet(context, p),
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(8, 8, 16, 8),
                    child: Row(children: [
                      CircleAvatar(radius: 18, backgroundColor: m.mint.withValues(alpha: .15), child: Text('${p['icon'] ?? '🧑'}', style: const TextStyle(fontSize: 18))),
                      const SizedBox(width: 10),
                      Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text('${p['name']}', style: const TextStyle(fontWeight: FontWeight.w800)),
                        Text('${p['me'] == true ? Data.L('You', 'നിങ്ങൾ') : _relName('${p['relation']}')} · ${Data.issuesOf('${p['id']}').length}', style: TextStyle(color: m.muted, fontSize: 12)),
                      ]),
                    ]),
                  ),
                ),
              ),
            ),
          GestureDetector(
            onTap: () => _personSheet(context, null),
            child: CustomPaint(
              painter: _DashBox(m.line),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 16),
                child: Text('+  ${Data.L('Add family member', 'കുടുംബാംഗം ചേർക്കുക')}', style: TextStyle(fontWeight: FontWeight.w800, color: m.text)),
              ),
            ),
          ),
        ]),
      ),
      if (active != 'me')
        Padding(
          padding: const EdgeInsets.only(top: 6),
          child: Wrap(spacing: 8, runSpacing: 8, children: [
            OutlinedButton(
              onPressed: () => _personSheet(context, Data.currentPerson()),
              style: OutlinedButton.styleFrom(foregroundColor: m.text, side: BorderSide(color: m.line), minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 14)),
              child: Text('✏️ ${Data.L('Rename or remove', 'പേര് മാറ്റുക / നീക്കം ചെയ്യുക')}', style: const TextStyle(fontSize: 13.5)),
            ),
            if ('${Data.currentPerson()['link']}' != 'receive')
              OutlinedButton(
                onPressed: () => openProfile(context),
                style: OutlinedButton.styleFrom(foregroundColor: m.text, side: BorderSide(color: m.line), minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 14)),
                child: Text('🪪 ${Data.L('Their profile, allergies, emergency contact', 'ഇവരുടെ പ്രൊഫൈൽ')}', style: const TextStyle(fontSize: 13.5)),
              ),
            if ('${Data.currentPerson()['link']}' == 'receive')
              OutlinedButton(
                onPressed: () => openPage(context, 'caregiver.html?code=${Data.currentPerson()['code'] ?? ''}', Data.L('Looking after', 'പരിചരിക്കുന്നവർ')),
                style: OutlinedButton.styleFrom(foregroundColor: m.text, backgroundColor: m.mint.withValues(alpha: .12), side: BorderSide(color: m.mint.withValues(alpha: .55)), minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 14)),
                child: Text('🟢 ${Data.L('Their doses, reports and alerts (live)', 'അവരുടെ ഡോസുകൾ, റിപ്പോർട്ടുകൾ (തത്സമയം)')}', style: const TextStyle(fontSize: 13.5)),
              ),
          ]),
        ),
    ]);
  }
}

void _personSheet(BuildContext context, Map<String, dynamic>? p) {
  final name = TextEditingController(text: p == null ? '' : '${p['name']}');
  var rel = p == null ? 'Mother' : '${p['relation']}';
  var mode = '${p?['link'] ?? 'share'}' == 'receive' ? 'receive' : 'share';
  final code = TextEditingController(text: mode == 'receive' && '${p?['code'] ?? ''}'.isNotEmpty ? Family.fmt('${p!['code']}') : '');
  String err = '', shown = '';
  var busy = false;
  showModalBottomSheet(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (ctx) => StatefulBuilder(builder: (ctx, set) {
      final m = MX.of(ctx);
      Widget seg(String id, String title, String sub) => Expanded(
            child: GestureDetector(
              onTap: () => set(() {
                mode = id;
                err = '';
              }),
              child: Container(
                padding: const EdgeInsets.fromLTRB(13, 11, 13, 11),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: mode == id ? m.mint : m.line, width: 1.5),
                  color: mode == id ? m.mint.withValues(alpha: .12) : null,
                ),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5)),
                  const SizedBox(height: 3),
                  Text(sub, style: TextStyle(color: m.muted, fontSize: 12, height: 1.3)),
                ]),
              ),
            ),
          );
      final share = mode == 'share';
      final current = shown;
      return Padding(
        padding: EdgeInsets.fromLTRB(20, 0, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
        child: SingleChildScrollView(
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(p == null ? Data.L('Add a family member', 'കുടുംബാംഗത്തെ ചേർക്കുക') : Data.L('Family member', 'കുടുംബാംഗം'), style: display(22, m.text)),
            const SizedBox(height: 6),
            Text(Data.L('Each person gets their own profile, medical issues, reports and medicines. You manage them all from this one login.', 'ഓരോരുത്തർക്കും സ്വന്തം പ്രൊഫൈലും പ്രശ്നങ്ങളും റിപ്പോർട്ടുകളും മരുന്നുകളും.'),
                style: TextStyle(color: m.muted, height: 1.4)),
            const SizedBox(height: 14),
            TextField(controller: name, decoration: InputDecoration(labelText: Data.L('Name', 'പേര്')), textCapitalization: TextCapitalization.words),
            const SizedBox(height: 12),
            Text(Data.L('RELATION', 'ബന്ധം'), style: TextStyle(color: m.muted, fontWeight: FontWeight.w800, fontSize: 12, letterSpacing: 1.4)),
            const SizedBox(height: 8),
            Wrap(spacing: 8, runSpacing: 8, children: [
              for (final r in _rel) ChoiceChip(label: Text('${r[2]} ${Data.L(r[0], r[1])}'), selected: rel == r[0], onSelected: (_) => set(() => rel = r[0])),
            ]),
            const SizedBox(height: 14),
            Text(Data.L('SHARE OR RECEIVE', 'പങ്കിടുക / സ്വീകരിക്കുക'), style: TextStyle(color: m.muted, fontWeight: FontWeight.w800, fontSize: 12, letterSpacing: 1.4)),
            const SizedBox(height: 8),
            Row(children: [
              seg('share', '📤 ${Data.L('Share', 'പങ്കിടുക')}', Data.L('They see my doses and alerts', 'അവർക്ക് എന്റെ ഡോസുകളും അലേർട്ടുകളും കാണാം')),
              const SizedBox(width: 8),
              seg('receive', '📥 ${Data.L('Receive', 'സ്വീകരിക്കുക')}', Data.L('I see their doses and alerts', 'എനിക്ക് അവരുടേത് കാണാം')),
            ]),
            const SizedBox(height: 14),
            Text(Data.L('CODE', 'കോഡ്'), style: TextStyle(color: m.muted, fontWeight: FontWeight.w800, fontSize: 12, letterSpacing: 1.4)),
            const SizedBox(height: 8),
            if (share)
              Row(children: [
                Expanded(
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 15),
                    decoration: BoxDecoration(color: m.surface, borderRadius: BorderRadius.circular(16), border: Border.all(color: m.line)),
                    child: Text(current.isEmpty ? Data.L('A new one-time code is made when you press Add', 'ചേർക്കുമ്പോൾ പുതിയ കോഡ് ഉണ്ടാകും') : Family.fmt(current),
                        style: current.isEmpty ? TextStyle(color: m.muted) : const TextStyle(fontWeight: FontWeight.w800, fontSize: 18, letterSpacing: 2, fontFamily: 'monospace')),
                  ),
                ),
                if (current.isNotEmpty) ...[
                  const SizedBox(width: 8),
                  OutlinedButton(onPressed: () => Clipboard.setData(ClipboardData(text: current)), child: Text(Data.L('Copy', 'കോപ്പി'))),
                ],
              ])
            else
              TextField(
                controller: code,
                textCapitalization: TextCapitalization.characters,
                style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18, letterSpacing: 2, fontFamily: 'monospace'),
                decoration: const InputDecoration(hintText: 'XXXXX-XXXXX'),
                onChanged: (v) {
                  final f = Family.fmt(Family.clean(v));
                  if (f != v) code.value = TextEditingValue(text: f, selection: TextSelection.collapsed(offset: f.length));
                },
              ),
            const SizedBox(height: 6),
            Text(
              share
                  ? (shown.isNotEmpty
                      ? Data.L('Give them this code now: it works once, for 24 hours. In their Neutrix app they choose Receive and type it. You will see them in Family Sharing → Who can see.', 'ഈ കോഡ് ഇപ്പോൾ നൽകുക: ഒരിക്കൽ, 24 മണിക്കൂർ.')
                      : Data.L('A new code just for this person: it works once, for 24 hours. You can see and stop who is watching in Family Sharing. Never your profile.', 'ഈ ആൾക്ക് മാത്രം പുതിയ കോഡ്: ഒരിക്കൽ, 24 മണിക്കൂർ.'))
                  : Data.L('Type the 10-character code from their Neutrix app (Share). You will see their doses and alerts live.', 'അവരുടെ Neutrix-ലെ 10 അക്ഷര കോഡ് ടൈപ്പ് ചെയ്യുക.'),
              style: TextStyle(color: m.muted, fontSize: 12.5, height: 1.4),
            ),
            if (err.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Text(err, style: TextStyle(color: m.coral))),
            const SizedBox(height: 16),
            Row(children: [
              if (p != null && shown.isEmpty) ...[
                Expanded(
                  child: OutlinedButton(
                    onPressed: () {
                      if (!Data.removePerson('${p['id']}')) {
                        set(() => err = Data.L('Delete their medical issues first.', 'ആദ്യം ഇവരുടെ മെഡിക്കൽ പ്രശ്നങ്ങൾ ഇല്ലാതാക്കുക.'));
                        return;
                      }
                      if ('${p['link']}' == 'receive' && '${p['share'] ?? ''}'.isNotEmpty) Family.leave('${p['share']}');
                      Navigator.pop(ctx);
                    },
                    child: Text(Data.L('Remove', 'നീക്കം ചെയ്യുക')),
                  ),
                ),
                const SizedBox(width: 10),
              ],
              Expanded(
                child: FilledButton(
                  onPressed: busy
                      ? null
                      : shown.isNotEmpty
                          ? () => Navigator.pop(ctx)
                          : () async {
                              if (name.text.trim().isEmpty) return;
                              set(() {
                                busy = true;
                                err = '';
                              });
                              final unchanged = p != null && '${p['link'] ?? ''}' == mode; // only renaming: no new code
                              String c = unchanged ? '${p['code'] ?? ''}' : '', shareId = unchanged ? '${p['share'] ?? ''}' : '';
                              if (!unchanged) try {
                                if (share) {
                                  c = await Family.invite(label: name.text.trim());
                                } else {
                                  final en = await Family.redeem(code.text);
                                  shareId = '${en['id']}';
                                  c = '';
                                }
                              } catch (e) {
                                set(() {
                                  busy = false;
                                  err = e == 'code'
                                      ? Data.L('Type the full 10-character code.', '10 അക്ഷര കോഡ് മുഴുവൻ ടൈപ്പ് ചെയ്യുക.')
                                      : e == 'nocode'
                                          ? Data.L('No one is sharing with this code. Check it with them.', 'ഈ കോഡിൽ ആരും പങ്കിടുന്നില്ല.')
                                          : e == 'used'
                                              ? Data.L('That code was already used. Ask them for a new one.', 'ആ കോഡ് ഉപയോഗിച്ചു. പുതിയത് ചോദിക്കുക.')
                                              : e == 'expired'
                                                  ? Data.L('That code was not used within 24 hours. Ask them for a new one. (Once a code is used, sharing stays on until one of you turns it off.)', 'കോഡ് കാലഹരണപ്പെട്ടു.')
                                                  : e == 'own'
                                                      ? Data.L('That is your own code: give it to them instead.', 'ഇത് നിങ്ങളുടെ സ്വന്തം കോഡാണ്.')
                                                      : Data.L('Could not connect. Check the internet and try again.', 'കണക്റ്റ് ചെയ്യാനായില്ല.');
                                });
                                return;
                              }
                              final icon = _rel.firstWhere((r) => r[0] == rel, orElse: () => _rel.last)[2];
                              final fields = {'name': name.text.trim(), 'relation': rel, 'icon': icon, 'link': mode, 'code': c, 'share': shareId};
                              if (p == null) {
                                final id = Data.addPerson(name.text, rel, icon);
                                Data.updatePerson(id, fields);
                                Data.setActivePerson(id);
                              } else {
                                Data.updatePerson('${p['id']}', fields);
                              }
                              if (share && !unchanged) {
                                set(() {
                                  busy = false;
                                  shown = c; // show the code to give them
                                });
                              } else if (ctx.mounted) {
                                Navigator.pop(ctx);
                              }
                            },
                  child: Text(shown.isNotEmpty ? Data.L('Done', 'ശരി') : busy ? '…' : (p == null ? Data.L('Add', 'ചേർക്കുക') : Data.L('Save', 'സേവ്'))),
                ),
              ),
            ]),
          ]),
        ),
      );
    }),
  );
}
