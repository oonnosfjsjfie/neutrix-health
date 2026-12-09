import 'package:flutter/material.dart';

import '../core/care.dart';
import '../core/cloud.dart';
import '../core/data.dart';
import '../core/kv.dart';
import '../core/reports.dart';
import '../ui/chrome.dart';
import '../ui/ml.dart';
import 'more_features.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'extras.dart';
import 'ask_doctor.dart';
import 'care.dart';
import 'charts.dart';
import 'family.dart';
import 'web_feature.dart';
import 'doc_view.dart';
import 'reports.dart';
import 'shell.dart';
import 'issues.dart';
import 'recovery.dart';
import 'elder.dart';
import '../core/safety.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: Listenable.merge([KV.i, ElderHome.showFull]),
        builder: (context, _) {
          if (!Safety.elder) return _full(context);
          if (!ElderHome.showFull.value) return const ElderHome();
          // elder mode, full home for now: a big way back to "My day"
          return Stack(children: [
            _full(context),
            Positioned(
              left: 16, bottom: 104,
              child: FilledButton.icon(
                style: FilledButton.styleFrom(backgroundColor: const Color(0xFF0F766E), foregroundColor: Colors.white, minimumSize: const Size(0, 52)),
                onPressed: () => ElderHome.showFull.value = false,
                icon: const Text('👵', style: TextStyle(fontSize: 20)),
                label: Text(tl('My day', 'എന്റെ ദിവസം'), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
              ),
            ),
          ]);
        },
      );

  Widget _full(BuildContext context) {
    final m = MX.of(context);
    return ListenableBuilder(
      listenable: KV.i,
      builder: (context, _) {
        final issue = Data.active();
        final now = DateTime.now();
        final h = now.hour;
        final part = h < 5 ? T('Good night') : h < 12 ? T('Morning') : h < 17 ? T('Afternoon') : T('Evening');
        final name = Data.firstName();
        final s = Data.schedule();
        final today = Data.dayKey(now);
        final doses = s == null ? <Map<String, dynamic>>[] : Data.dosesForDay(s, today).where((d) => kSlots.containsKey(d['slot'])).toList();
        final ticks = s == null ? <String, dynamic>{} : Data.ticks(s, today);
        final done = doses.where((d) => ticks.containsKey('${d['id']}')).length;
        final left = doses.where((d) => !ticks.containsKey('${d['id']}')).toList()
          ..sort((a, b) => (kSlots[a['slot']]![0] as int).compareTo(kSlots[b['slot']]![0] as int));
        bool isLate(Map d) => h >= (kSlots[d['slot']]![0] as int) + 3;
        final missed = left.where(isLate).toList();
        final next = left.where((d) => !isLate(d)).firstOrNull ?? left.firstOrNull;
        final sameSlot = next == null ? 0 : left.where((d) => d['slot'] == next['slot']).length - 1;
        final chips = Data.readingAlerts();
        final lowRefill = Care.refills().where((r) => r.low).toList();
        if (lowRefill.isNotEmpty) chips.add(['amber', Data.L('Refill soon', 'മരുന്ന് തീരാറായി'), lowRefill.map((r) => Data.shortName({'medicine': r.name})).join(', ')]);
        if (missed.isNotEmpty) {
          chips.add(['amber', '${missed.length} missed dose${missed.length > 1 ? 's' : ''}', '${Data.shortName(missed.first)}${missed.length > 1 ? ' +${missed.length - 1}' : ''}']);
        }
        final urgent = Care.urgentReadings();
        final safety = Care.safety(Care.medsNow());
        final hasWarn = Care.warnings().isNotEmpty;
        var i = 0;

        return FocusLayer(child: RefreshIndicator(
          onRefresh: () => Cloud.i.pull(),
          child: ListView(padding: const EdgeInsets.fromLTRB(16, 26, 16, 150), children: [
            Rise(
              index: i++,
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 4),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Expanded(child: Text('${_weekday(now)}, ${now.day} ${_month(now)}${issue != null ? ' · ${issue.title}' : ''}', style: TextStyle(color: m.muted, fontSize: 14))),
                    const FocusButton(),
                  ]),
                  const SizedBox(height: 6),
                  Text.rich(TextSpan(children: [
                    TextSpan(text: name.isEmpty ? '$part.' : '$part,\n'),
                    if (name.isNotEmpty) TextSpan(text: name, style: TextStyle(color: m.mint)),
                    if (name.isNotEmpty) const TextSpan(text: '.'),
                  ]), style: display(40, m.text)),
                ]),
              ),
            ),
            const SizedBox(height: 22),
            const ProfileRing(compact: true),
            if (s == null)
              Rise(index: i++, child: _NoSchedule(m: m))
            else if (doses.isNotEmpty)
              Rise(
                index: i++,
                child: Container(
                  decoration: BoxDecoration(color: m.surface, borderRadius: BorderRadius.circular(28), border: Border.all(color: m.line)),
                  clipBehavior: Clip.antiAlias,
                  child: Column(children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(18, 20, 18, 4),
                      child: Row(children: [
                        DoseRing(done: done, total: doses.length, size: 112),
                        const SizedBox(width: 18),
                        Expanded(
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            if (next == null) ...[
                              Text(T('ALL DONE TODAY'), style: TextStyle(color: m.mint, fontWeight: FontWeight.w800, fontSize: 12, letterSpacing: 1.6)),
                              const SizedBox(height: 6),
                              Text('Well done! 🎉', style: display(22, m.text, weight: FontWeight.w700)),
                            ] else ...[
                              Text('${isLate(next) ? T('MISSED') : T('NEXT')} · ${kSlots[next['slot']]![3]}',
                                  style: TextStyle(color: m.saffronInk, fontWeight: FontWeight.w800, fontSize: 12, letterSpacing: 1.6)),
                              const SizedBox(height: 6),
                              Text('${Data.doseName(next)}${sameSlot > 0 ? ' +$sameSlot' : ''}', style: display(21, m.text, weight: FontWeight.w700), maxLines: 2, overflow: TextOverflow.ellipsis),
                              if (next['dose'] != null) Padding(padding: const EdgeInsets.only(top: 2), child: Text('${next['dose']}', style: TextStyle(color: m.muted, fontSize: 14))),
                            ],
                            const SizedBox(height: 14),
                            SizedBox(
                              width: double.infinity,
                              child: next == null
                                  ? OutlinedButton(onPressed: () => Shell.goTab(context, 1), child: Text(T('See schedule')))
                                  : FilledButton(onPressed: () => isLate(next) ? showMissedHelp(context, next) : Shell.goTab(context, 1), child: Text(isLate(next) ? T('What should I do?') : T('Take now'))),
                            ),
                          ]),
                        ),
                      ]),
                    ),
                    const EcgLine(),
                  ]),
                ),
              ),
            const SizedBox(height: 12),
            Rise(index: i++, child: const HealCard()),
            // status chips two in a row, like the main app
            for (var k = 0; k < chips.take(4).length; k += 2) ...[
              const SizedBox(height: 12),
              Rise(
                index: i++,
                child: IntrinsicHeight(
                  child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    for (final c in chips.skip(k).take(2)) ...[
                      if (c != chips[k]) const SizedBox(width: 10),
                      Expanded(child: AlertChip(level: c[0], title: c[1], sub: c[2], onTap: () => c[1].contains('missed') ? Shell.goTab(context, 1) : openCare(context))),
                    ],
                    if (chips.length == k + 1) ...[const SizedBox(width: 10), const Expanded(child: SizedBox())],
                  ]),
                ),
              ),
            ],
            if (doses.isNotEmpty) ...[
              SectionTitle(T('Your day'), action: T('See all'), onAction: () => Shell.goTab(context, 1)),
              Rise(index: i++, child: _YourDay(doses: doses, ticks: ticks, hour: h)),
            ],
            if (urgent.isNotEmpty) ...[
              const SizedBox(height: 18),
              Rise(index: i++, child: AlertCard(level: 'red', title: '⚠️ ${urgent.first}', children: const [CallRow()])),
            ],
            if (safety.isNotEmpty) ...[
              const SizedBox(height: 14),
              Rise(
                index: i++,
                child: AlertCard(
                  level: safety.any((x) => x.level == 'high') ? 'red' : 'amber',
                  title: '💊 ${Data.L('Medicine safety check: ${safety.length} thing${safety.length > 1 ? 's' : ''} to confirm with your doctor or pharmacist', 'മരുന്ന് സുരക്ഷാ പരിശോധന: ഡോക്ടറോടോ ഫാർമസിസ്റ്റിനോടോ ഉറപ്പാക്കേണ്ട ${safety.length} കാര്യങ്ങൾ')}',
                  action: Data.L('See details', 'വിശദാംശങ്ങൾ കാണുക'),
                  onTap: () => openCare(context),
                ),
              ),
            ],
            if (Data.report() != null && Care.medsNow().isNotEmpty) ...[
              const SizedBox(height: 14),
              Rise(
                index: i++,
                child: AlertCard(
                  level: 'none',
                  title: '🎓 ${Data.L('3 quick questions to check you understood your medicines and care.', 'മരുന്നുകളും പരിചരണവും മനസ്സിലായോ എന്ന് നോക്കാൻ 3 ചെറിയ ചോദ്യങ്ങൾ.')}',
                  action: Data.L('Start', 'തുടങ്ങുക'),
                  onTap: () => openTeachBack(context),
                ),
              ),
            ],
            if (hasWarn) ...[
              const SizedBox(height: 14),
              Rise(
                index: i++,
                child: AlertCard(
                  level: 'none',
                  title: '🚨 ${Data.L('Know the warning signs for your condition, and when to call 108.', 'നിങ്ങളുടെ അസുഖത്തിന്റെ അപകട ലക്ഷണങ്ങളും 108 വിളിക്കേണ്ടത് എപ്പോഴെന്നും അറിയുക.')}',
                  action: Data.L('Warning signs', 'അപകട ലക്ഷണങ്ങൾ'),
                  onTap: () => openCare(context),
                ),
              ),
            ],
            SectionTitle(Data.L('Your Recovery Tools', 'നിങ്ങളുടെ റിക്കവറി ടൂളുകൾ')),
            Rise(
              index: i++,
              child: GridView.count(
                crossAxisCount: 3, mainAxisSpacing: 10, crossAxisSpacing: 10, childAspectRatio: .86,
                shrinkWrap: true, physics: const NeverScrollableScrollPhysics(), padding: EdgeInsets.zero,
                // Same tools, same order, same rules as the website's dashboard: tools that need a report
                // (or report comparisons / exercises) only appear once there is one
                children: [
                  ToolTile('🧠', Data.L('AI Discharge Summary', 'AI ഡിസ്ചാർജ് സംഗ്രഹം'), () => openDoc(context, DocKind.summary)),
                  if (Unlock.report) ToolTile('📋', Data.L('AI Patient Reports Portal', 'AI റിപ്പോർട്ട് പോർട്ടൽ'), () => openReports(context)),
                  if (Unlock.report) ToolTile('🫀', T('3D View'), () => openBody3d(context)),
                  if (Unlock.report) ToolTile('💊', Data.L('Medicine Plan & Schedule', 'മരുന്ന് പ്ലാനും ഷെഡ്യൂളും'), () => openDoc(context, DocKind.plan)),
                  if (Unlock.report) ToolTile('📅', Data.L('Upcoming Check-ups', 'വരാനിരിക്കുന്ന ചെക്കപ്പുകൾ'), () => openDoc(context, DocKind.checkups)),
                  if (Unlock.progress) ToolTile('🌱', Data.L('My Improvements', 'എന്റെ പുരോഗതി'), () => openImprovements(context)),
                  if (Unlock.exercise) ToolTile('🏃', Data.L('Exercise', 'വ്യായാമം'), () => openCoach(context)),
                  ToolTile('📈', Data.L('Recovery Tracker', 'റിക്കവറി ട്രാക്കർ'), () => Shell.goTab(context, 2)),
                  ToolTile('🧑‍⚕️', T('Ask Doctor'), () => openAskDoctor(context)),
                  if (Unlock.report) ToolTile('🛡️', Data.L('My Care', 'എന്റെ പരിചരണം'), () => openCare(context)),
                  if (Unlock.report) ToolTile('🧭', Data.L('My Recovery Path', 'രോഗമുക്തി വഴി'), () => openCareFlow(context)),
                  ToolTile('🍽️', Data.L('Food Checker', 'ഭക്ഷണ പരിശോധന'), () => openFoodCheck(context)),
                  if (Unlock.report) ToolTile('🪪', Data.L('Doctor Card', 'ഡോക്ടർ കാർഡ്'), () => shareDoctorCard(context)),
                  ToolTile('👨‍👩‍👧', Data.L('Family Sharing', 'കുടുംബവുമായി പങ്കിടൽ'), () => openFamily(context)),
                  if (Unlock.report) ToolTile('📊', Data.L('Download Overall Progress', 'മൊത്തം പുരോഗതി'), () => openCharts(context)),
                ],
              ),
            ),
            const SizedBox(height: 30),
            Text(Data.L('This issue', 'ഈ പ്രശ്നം'), style: display(22, m.text)),
            const SizedBox(height: 14),
            Text(Data.L('Issue', 'പ്രശ്നം'), style: TextStyle(color: m.muted, fontSize: 13)),
            const SizedBox(height: 2),
            Text('${issue?.icon ?? ''} ${issue?.title ?? ''}'.trim(), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
            const SizedBox(height: 14),
            OutlinedButton.icon(
              onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const IssuesScreen())),
              style: OutlinedButton.styleFrom(foregroundColor: m.text, side: BorderSide(color: m.line, width: 1.5)),
              icon: const Text('🗂'),
              label: Text(Data.L('Switch medical issue', 'മെഡിക്കൽ പ്രശ്നം മാറ്റുക')),
            ),
            const SizedBox(height: 18),
            const LabelsNotice(),
          ]),
        ));
      },
    );
  }

  static String _weekday(DateTime d) => const ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][d.weekday - 1];
  static String _month(DateTime d) => const ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.month - 1];
}

class _NoSchedule extends StatelessWidget {
  final MX m;
  const _NoSchedule({required this.m});
  @override
  Widget build(BuildContext context) => MCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(Data.report() == null ? T('Start with your report') : T('No medicine schedule yet'), style: display(19, m.text, weight: FontWeight.w700)),
          const SizedBox(height: 6),
          Text(Data.report() == null
              ? 'Upload your discharge summary or prescription. The AI explains it and makes your medicine schedule.'
              : T('Open Medicines to make your schedule from your report.'), style: TextStyle(color: m.muted, height: 1.4)),
          const SizedBox(height: 12),
          SizedBox(
            width: double.infinity,
            child: Data.report() == null
                ? FilledButton.icon(onPressed: () => openReports(context), icon: Icon(Icons.upload_file), label: Text(T('Upload report')))
                : FilledButton(onPressed: () => Shell.goTab(context, 1), child: Text(T('Open Medicines'))),
          ),
        ]),
      );
}

class _YourDay extends StatelessWidget {
  final List<Map<String, dynamic>> doses;
  final Map<String, dynamic> ticks;
  final int hour;
  const _YourDay({required this.doses, required this.ticks, required this.hour});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    var nextSeen = false;
    final cards = <Widget>[];
    for (final slot in kSlots.keys) {
      final ds = doses.where((d) => d['slot'] == slot).toList();
      if (ds.isEmpty) continue;
      final dn = ds.where((d) => ticks.containsKey('${d['id']}')).length;
      String st;
      if (dn == ds.length) {
        st = T('Done');
      } else if (hour >= (kSlots[slot]![0] as int) + 3) {
        st = T('Missed');
      } else if (!nextSeen) {
        nextSeen = true;
        st = T('Next');
      } else {
        st = T('Later');
      }
      final c = st == T('Done') ? m.mint : st == T('Missed') ? m.coral : st == T('Next') ? m.saffronInk : m.muted;
      if (cards.isNotEmpty) cards.add(const SizedBox(width: 10));
      cards.add(Expanded(child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: st == T('Next') ? m.saffron.withValues(alpha: .09) : m.surface,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: st == T('Next') ? m.saffron : m.line),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('${kSlots[slot]![3]}', style: TextStyle(fontSize: 12, color: st == T('Next') ? m.saffronInk : m.muted)),
          const SizedBox(height: 4),
          Text('${kSlots[slot]![1]}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
          const SizedBox(height: 4),
          Text('$st · $dn/${ds.length}', style: TextStyle(fontSize: 12, color: c)),
        ]),
      )));
    }
    return IntrinsicHeight(child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: cards));
  }
}


/// Which tools are open yet (same rules as the website's NX_UNLOCKED and the main app's More sheet).
class Unlock {
  static bool get report => Data.report() != null;
  static bool get progress => Reports.followups().any((f) => f['comparison'] != null);
  static bool get exercise {
    final e = Data.get('neutrixExercises');
    return report && e is Map && e['exercises'] is List && (e['exercises'] as List).isNotEmpty;
  }
}
