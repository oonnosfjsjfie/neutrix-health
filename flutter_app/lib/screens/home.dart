import 'package:flutter/material.dart';

import '../core/care.dart';
import '../core/cloud.dart';
import '../core/data.dart';
import '../core/kv.dart';
import '../ui/ml.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'ask_doctor.dart';
import 'care.dart';
import 'charts.dart';
import 'emergency_card.dart';
import 'family.dart';
import 'profile.dart';
import 'web_feature.dart';
import 'doc_view.dart';
import 'reports.dart';
import 'shell.dart';
import 'sos.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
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
        final chips = Data.readingAlerts();
        final risky = Care.safety(doses).where((x) => x.level == 'high').toList();
        if (risky.isNotEmpty) chips.insert(0, ['red', Data.L('Medicine check', 'മരുന്ന് പരിശോധന'), risky.first.title]);
        if (Care.urgentReadings().isNotEmpty && chips.every((c) => c[0] != 'red')) chips.insert(0, ['red', Data.L('Check this now', 'ഇപ്പോൾ ശ്രദ്ധിക്കുക'), Data.L('Open My Care', 'എന്റെ പരിചരണം തുറക്കുക')]);
        final lowRefill = Care.refills().where((r) => r.low).toList();
        if (lowRefill.isNotEmpty) chips.add(['amber', Data.L('Refill soon', 'മരുന്ന് തീരാറായി'), lowRefill.map((r) => Data.shortName({'medicine': r.name})).join(', ')]);
        if (missed.isNotEmpty) {
          chips.add(['amber', '${missed.length} missed dose${missed.length > 1 ? 's' : ''}', '${Data.shortName(missed.first)}${missed.length > 1 ? ' +${missed.length - 1}' : ''}']);
        }
        if (chips.isEmpty && doses.isNotEmpty) chips.add(['ok', T('All good'), T('No alerts right now')]);
        var i = 0;

        return SafeArea(
          bottom: false,
          child: RefreshIndicator(
            onRefresh: () => Cloud.i.pull(),
            child: ListView(padding: const EdgeInsets.fromLTRB(20, 16, 20, 150), children: [
              Rise(
                index: i++,
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('${_weekday(now)}, ${now.day} ${_month(now)}${issue != null ? ' · ${issue.title}' : ''}', style: TextStyle(color: m.muted, fontSize: 13)),
                      const SizedBox(height: 6),
                      Text.rich(TextSpan(children: [
                        TextSpan(text: name.isEmpty ? '$part.' : '$part,\n'),
                        if (name.isNotEmpty) TextSpan(text: name, style: TextStyle(color: m.mint)),
                        if (name.isNotEmpty) const TextSpan(text: '.'),
                      ]), style: display(34, m.text)),
                    ]),
                  ),
                  _SosPill(onTap: () => openSOS(context)),
                ]),
              ),
              const SizedBox(height: 22),
              if (s == null)
                Rise(index: i++, child: _NoSchedule(m: m))
              else if (doses.isNotEmpty)
                Rise(
                  index: i++,
                  child: MCard(
                    padding: const EdgeInsets.fromLTRB(16, 18, 16, 18),
                    child: Row(children: [
                      DoseRing(done: done, total: doses.length),
                      const SizedBox(width: 16),
                      Expanded(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          if (next == null) ...[
                            Text(T('ALL DONE TODAY'), style: TextStyle(color: m.mint, fontWeight: FontWeight.w800, fontSize: 11, letterSpacing: 1.3)),
                            const SizedBox(height: 4),
                            Text('Well done! 🎉', style: display(20, m.text, weight: FontWeight.w700)),
                          ] else ...[
                            Text('${isLate(next) ? T('MISSED') : T('NEXT')} · ${kSlots[next['slot']]![3]}',
                                style: TextStyle(color: m.saffronInk, fontWeight: FontWeight.w800, fontSize: 11, letterSpacing: 1.3)),
                            const SizedBox(height: 4),
                            Text(Data.doseName(next), style: display(20, m.text, weight: FontWeight.w700), maxLines: 2, overflow: TextOverflow.ellipsis),
                            Text([if (next['dose'] != null) '${next['dose']}', if (missed.isNotEmpty && !isLate(next)) '${missed.length} missed earlier'].join(' · '),
                                style: TextStyle(color: m.muted, fontSize: 13)),
                          ],
                          const SizedBox(height: 10),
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
                ),
              if (chips.isNotEmpty) ...[
                const SizedBox(height: 14),
                Rise(
                  index: i++,
                  child: Row(children: [
                    for (var n = 0; n < chips.length && n < 2; n++) ...[
                      if (n > 0) const SizedBox(width: 8),
                      Expanded(child: AlertChip(level: chips[n][0], title: chips[n][1], sub: chips[n][2], onTap: () => chips[n][1].contains('missed') ? Shell.goTab(context, 1) : chips[n][0] == 'ok' && doses.isNotEmpty ? Shell.goTab(context, 2) : openCare(context))),
                    ],
                  ]),
                ),
              ],
              if (doses.isNotEmpty) ...[
                SectionTitle(T('Your day'), action: T('See all'), onAction: () => Shell.goTab(context, 1)),
                Rise(index: i++, child: _YourDay(doses: doses, ticks: ticks, hour: h)),
              ],
              SectionTitle(T('Your tools')),
              Rise(
                index: i++,
                child: GridView.count(
                  crossAxisCount: 3, mainAxisSpacing: 12, crossAxisSpacing: 12, childAspectRatio: .9,
                  shrinkWrap: true, physics: const NeverScrollableScrollPhysics(),
                  children: [
                    _Tool('📄', T('Reports'), () => openReports(context)),
                    _Tool('💊', T('Medicine plan'), () => openDoc(context, DocKind.plan)),
                    _Tool('📅', T('Check-ups'), () => openDoc(context, DocKind.checkups)),
                    _Tool('🩺', Data.L('My Care', 'എന്റെ പരിചരണം'), () => openCare(context)),
                    _Tool('📈', T('Progress'), () => openCharts(context)),
                    _Tool('🧑‍⚕️', T('Ask Doctor'), () => openAskDoctor(context)),
                    _Tool('👨‍👩‍👧', T('Family'), () => openFamily(context)),
                    _Tool('🆘', T('QR card'), () => openEmergencyCard(context)),
                    _Tool('🧍', T('3D View'), () => openBody3d(context)),
                    _Tool('🏃', T('Exercise coach'), () => openCoach(context)),
                    _Tool('🪪', T('Profile'), () => openProfile(context)),
                  ],
                ),
              ),
            ]),
          ),
        );
      },
    );
  }

  static String _weekday(DateTime d) => const ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][d.weekday - 1];
  static String _month(DateTime d) => const ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.month - 1];
}

class _SosPill extends StatefulWidget {
  final VoidCallback onTap;
  const _SosPill({required this.onTap});
  @override
  State<_SosPill> createState() => _SosPillState();
}

class _SosPillState extends State<_SosPill> with SingleTickerProviderStateMixin {
  late final AnimationController c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1600))..repeat(reverse: true);
  @override
  void dispose() {
    c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return Semantics(
      button: true,
      label: T('Emergency'),
      child: Material(
        color: m.coral,
        shape: const StadiumBorder(),
        child: InkWell(
          customBorder: const StadiumBorder(),
          onTap: widget.onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              FadeTransition(opacity: Tween(begin: .3, end: 1.0).animate(c), child: Container(width: 8, height: 8, decoration: const BoxDecoration(color: Color(0xFF1A0606), shape: BoxShape.circle))),
              const SizedBox(width: 6),
              const Text('SOS', style: TextStyle(color: Color(0xFF1A0606), fontWeight: FontWeight.w800, letterSpacing: .5)),
            ]),
          ),
        ),
      ),
    );
  }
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
      cards.add(Container(
        width: 108,
        margin: const EdgeInsets.only(right: 10),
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
      ));
    }
    return SizedBox(height: 100, child: ListView(scrollDirection: Axis.horizontal, clipBehavior: Clip.none, children: cards));
  }
}

class _Tool extends StatelessWidget {
  final String icon, label;
  final VoidCallback onTap;
  const _Tool(this.icon, this.label, this.onTap);
  @override
  Widget build(BuildContext context) => MCard(
        padding: const EdgeInsets.fromLTRB(6, 14, 6, 10),
        onTap: onTap,
        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
          Text(icon, style: const TextStyle(fontSize: 26)),
          const SizedBox(height: 8),
          Text(label, textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 12.5), maxLines: 2),
        ]),
      );
}
