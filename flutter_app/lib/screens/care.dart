// My Care: check now, when to get help, weather and air, medicine safety check, this week, refills, food tips.
// Same rules and words as the website's My Care page (lib/core/care.dart, lib/core/env.dart).
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/safety.dart';
import 'web_feature.dart';

import '../core/care.dart';
import '../core/data.dart';
import '../core/env.dart';
import '../core/kv.dart';
import '../ui/chrome.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

void openCare(BuildContext context) => openPage(context, 'care.html', Data.L('My Care', 'എന്റെ പരിചരണം'));

class CareScreen extends StatefulWidget {
  const CareScreen({super.key});
  @override
  State<CareScreen> createState() => _CareScreenState();
}

class _CareScreenState extends State<CareScreen> {
  EnvData? env;
  bool envLoading = false;

  @override
  void initState() {
    super.initState();
    _loadEnv();
  }

  Future<void> _loadEnv({bool force = false}) async {
    if (Env.place() == null) return;
    setState(() => envLoading = true);
    if (await Env.refreshLocation()) force = true;
    final d = await Env.load(force: force);
    if (mounted) setState(() {
      env = d;
      envLoading = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return Scaffold(
      appBar: NxAppBar(title: Data.L('My Care', 'എന്റെ പരിചരണം')),
      body: ListenableBuilder(
        listenable: KV.i,
        builder: (context, _) {
          final hasReport = Data.report() != null;
          final urgent = Care.urgentReadings();
          var i = 0;
          return RefreshIndicator(
            onRefresh: () => _loadEnv(force: true),
            child: ListView(padding: const EdgeInsets.fromLTRB(20, 4, 20, 48), children: [
              if (urgent.isNotEmpty) Rise(index: i++, child: _Urgent(lines: urgent)),
              if (!hasReport)
                Rise(
                  index: i++,
                  child: Padding(
                    padding: const EdgeInsets.only(bottom: 16),
                    child: Text(Care.tr('Upload your discharge summary first, then this page shows your warning signs, a medicine safety check and more.'),
                        style: TextStyle(color: m.muted, height: 1.45)),
                  ),
                ),
              Rise(index: i++, child: const _Warnings()),
              _gap(),
              Rise(index: i++, child: _EnvCard(env: env, loading: envLoading, onChanged: () => _loadEnv(force: true))),
              if (hasReport) ...[
                _gap(),
                Rise(index: i++, child: const _Safety()),
                const _Week(),
                const _Refills(),
                const _Diet(),
              ],
            ]),
          );
        },
      ),
    );
  }
}

Widget _gap() => const SizedBox(height: 16);

/// Card with an emoji heading and a short line under it.
class _Section extends StatelessWidget {
  final String icon, title;
  final String? sub;
  final Widget? trailing;
  final List<Widget> children;
  final Color? border;
  const _Section({required this.icon, required this.title, this.sub, this.trailing, required this.children, this.border});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return MCard(
      border: border,
      padding: const EdgeInsets.fromLTRB(18, 18, 18, 16),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(icon, style: const TextStyle(fontSize: 22)),
          const SizedBox(width: 10),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: display(19, m.text, weight: FontWeight.w700)),
              if (sub != null) ...[const SizedBox(height: 4), Text(sub!, style: TextStyle(color: m.muted, fontSize: 13.5, height: 1.4))],
            ]),
          ),
          if (trailing != null) ...[const SizedBox(width: 8), trailing!],
        ]),
        const SizedBox(height: 14),
        ...children,
      ]),
    );
  }
}

class _Bullets extends StatelessWidget {
  final List<String> items;
  const _Bullets(this.items);
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      for (final s in items)
        Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Padding(padding: const EdgeInsets.only(top: 7), child: Container(width: 6, height: 6, decoration: BoxDecoration(color: m.mint, shape: BoxShape.circle))),
            const SizedBox(width: 10),
            Expanded(child: Text(s, style: const TextStyle(height: 1.45))),
          ]),
        ),
    ]);
  }
}

class _Quote extends StatelessWidget {
  final List<String> lines;
  const _Quote(this.lines);
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: m.surface2, borderRadius: BorderRadius.circular(14), border: Border(left: BorderSide(color: m.mint, width: 3))),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(Care.tr('What your report says'), style: TextStyle(color: m.mint, fontSize: 12, fontWeight: FontWeight.w700)),
        const SizedBox(height: 6),
        for (final l in lines) Padding(padding: const EdgeInsets.only(bottom: 4), child: Text(l, style: const TextStyle(height: 1.4))),
      ]),
    );
  }
}

class _Issue extends StatelessWidget {
  final String level, title, text;
  const _Issue({required this.level, required this.title, required this.text});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final c = level == 'high' || level == 'red' ? m.coral : m.saffronInk;
    final b = level == 'high' || level == 'red' ? m.coral : m.saffron;
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: b.withValues(alpha: .1), borderRadius: BorderRadius.circular(16), border: Border.all(color: b.withValues(alpha: .5))),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(title, style: TextStyle(color: c, fontWeight: FontWeight.w800, height: 1.3)),
        const SizedBox(height: 6),
        Text(text, style: const TextStyle(height: 1.45, fontSize: 14)),
      ]),
    );
  }
}

class CallButtons extends StatelessWidget {
  const CallButtons({super.key});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return Wrap(spacing: 10, runSpacing: 10, children: [
      FilledButton.icon(
        style: FilledButton.styleFrom(backgroundColor: m.coral, foregroundColor: const Color(0xFF1A0606)),
        onPressed: () => launchUrl(Uri.parse('tel:108')),
        icon: const Icon(Icons.call),
        label: Text(Care.tr('Call 108 (ambulance)')),
      ),
      OutlinedButton.icon(
        style: OutlinedButton.styleFrom(foregroundColor: m.coral, side: BorderSide(color: m.coral, width: 1.5)),
        onPressed: () => launchUrl(Uri.parse('tel:112')),
        icon: const Icon(Icons.sos),
        label: Text(Care.tr('Call 112 (emergency)')),
      ),
    ]);
  }
}

class _Urgent extends StatelessWidget {
  final List<String> lines;
  const _Urgent({required this.lines});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: _Section(icon: '⚠️', title: Care.tr('Check this now'), border: m.coral, children: [
        for (final l in lines) Padding(padding: const EdgeInsets.only(bottom: 10), child: Text(l, style: const TextStyle(height: 1.45))),
        const CallButtons(),
      ]),
    );
  }
}

class _Warnings extends StatelessWidget {
  const _Warnings();
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final list = Care.warnings();
    final general = Care.generalSigns();
    final groups = list.isEmpty ? [(name: Care.tr('Always'), signs: general)] : [...list, (name: Care.tr('Always'), signs: general)];
    return _Section(
      icon: '🚨',
      title: Care.tr('When to get help now'),
      sub: Care.tr('If you notice any of these, call an ambulance or go to the nearest emergency department. Do not wait.'),
      children: [
        const CallButtons(),
        const SizedBox(height: 14),
        for (final g in groups) ...[
          Text(g.name, style: TextStyle(fontWeight: FontWeight.w800, color: m.text)),
          const SizedBox(height: 8),
          _Bullets(g.signs),
          const SizedBox(height: 6),
        ],
        Text(Care.tr('These are the common warning signs for the conditions in your report. Your doctor may have told you others: follow what they said.'),
            style: TextStyle(color: m.muted, fontSize: 12.5, height: 1.4)),
      ],
    );
  }
}

class _EnvCard extends StatefulWidget {
  final EnvData? env;
  final bool loading;
  final VoidCallback onChanged;
  const _EnvCard({required this.env, required this.loading, required this.onChanged});
  @override
  State<_EnvCard> createState() => _EnvCardState();
}

class _EnvCardState extends State<_EnvCard> {
  final town = TextEditingController();
  String msg = '';
  bool busy = false;

  Future<void> _run(Future<String?> Function() f, String working) async {
    setState(() {
      busy = true;
      msg = working;
    });
    final err = await f();
    if (!mounted) return;
    setState(() {
      busy = false;
      msg = err ?? '';
    });
    if (err == null) widget.onChanged();
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final p = Env.place();
    if (p == null) {
      return _Section(
        icon: '🌤️',
        title: Care.tr('Weather and air alerts for your health'),
        sub: Care.tr(_long('Get a heads-up on bad air')),
        children: [
          FilledButton.icon(
            onPressed: busy ? null : () => _run(Env.useLocation, Care.tr('Finding your town…')),
            icon: const Icon(Icons.my_location),
            label: Text(Care.tr('Use my location')),
          ),
          const SizedBox(height: 12),
          Row(children: [
            Expanded(
              child: TextField(
                controller: town,
                textInputAction: TextInputAction.search,
                decoration: InputDecoration(labelText: Care.tr('or type your town, e.g. Kochi')),
                onSubmitted: (_) => _find(),
              ),
            ),
            const SizedBox(width: 10),
            IconButton.filledTonal(onPressed: busy ? null : _find, icon: const Icon(Icons.search), tooltip: Data.L('Find', 'തിരയുക')),
          ]),
          if (msg.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Text(msg, style: TextStyle(color: m.muted))),
        ],
      );
    }
    final d = widget.env;
    final list = Env.alerts(d);
    final at = d == null ? null : DateTime.fromMillisecondsSinceEpoch(d.at);
    final when = at == null ? '' : ' · ${Care.tr('updated')} ${at.hour % 12 == 0 ? 12 : at.hour % 12}:${at.minute.toString().padLeft(2, '0')} ${at.hour < 12 ? 'am' : 'pm'}';
    final now = d == null
        ? ''
        : [
            if (d.temp != null) '🌡️ ${d.temp!.round()}°C${d.feels != null ? ' (${Care.tr('feels')} ${d.feels!.round()}°C)' : ''}',
            if (d.hum != null) '💧 ${d.hum!.round()}%',
            if (d.aqi != null) '🌫️ AQI ${d.aqi!.round()} · ${Env.aqiWord(d.aqi!)}',
          ].join('\n');
    return _Section(
      icon: '🌤️',
      title: Care.tr('Weather and air today'),
      sub: '${p['name']}$when${d != null && d.stale ? ' · ${Care.tr('offline, last saved')}' : ''}',
      trailing: TextButton(
        onPressed: () {
          Env.clearPlace();
          setState(() => msg = '');
        },
        child: Text(Data.L('Change', 'മാറ്റുക'), style: TextStyle(color: m.mint)),
      ),
      children: [
        if (widget.loading && d == null) const Padding(padding: EdgeInsets.all(12), child: Center(child: CircularProgressIndicator())),
        if (now.isNotEmpty) Padding(padding: const EdgeInsets.only(bottom: 12), child: Text(now, style: const TextStyle(fontWeight: FontWeight.w700, height: 1.7))),
        if (!widget.loading && d == null) Text(Care.tr('Could not get the weather right now.'), style: TextStyle(color: m.muted)),
        for (final a in list) _Issue(level: a.level, title: '${a.icon} ${a.title}', text: a.text),
        if (d != null && list.isEmpty) Text('✅ ${Care.tr(_long('Nothing in today'))}', style: const TextStyle(height: 1.45)),
        const SizedBox(height: 10),
        Text('${Care.tr('Weather and air data: ')}Open-Meteo.com. ${Care.tr(_long('General advice only'))}', style: TextStyle(color: m.muted, fontSize: 12)),
      ],
    );
  }

  void _find() {
    final q = town.text.trim();
    if (q.isEmpty || busy) return;
    FocusScope.of(context).unfocus();
    _run(() => Env.findTown(q), Care.tr('Looking it up…'));
  }
}

/// A long English sentence from the website, found by how it starts.
String _long(String start) => Care.keyStarting(start);

class _Safety extends StatelessWidget {
  const _Safety();
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final doses = Care.medsNow();
    if (doses.isEmpty) {
      return _Section(icon: '💊', title: Care.tr('Medicine safety check'), sub: Care.tr(_long('Today’s medicines, checked')), children: [
        Text(Data.L('Make your medicine schedule in Medicines first, then your medicines are checked here.', 'ആദ്യം മരുന്നുകളിൽ ഷെഡ്യൂൾ ഉണ്ടാക്കുക, പിന്നെ ഇവിടെ പരിശോധിക്കും.'),
            style: TextStyle(color: m.muted)),
      ]);
    }
    final issues = Care.safety(doses);
    final seen = <String>{};
    final meds = <Map<String, dynamic>>[];
    for (final d in doses) {
      if (seen.add('${d['medicine']}${d['strength']}'.toLowerCase())) meds.add(d);
    }
    return _Section(
      icon: '💊',
      title: Care.tr('Medicine safety check'),
      sub: Care.tr(_long('Today’s medicines, checked')),
      children: [
        if (issues.isEmpty)
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(color: m.mint.withValues(alpha: .1), borderRadius: BorderRadius.circular(16), border: Border.all(color: m.mint.withValues(alpha: .5))),
            child: Text('✅ ${Care.tr('No common problems found in today’s medicines.')}', style: const TextStyle(fontWeight: FontWeight.w600)),
          ),
        for (final x in issues) _Issue(level: x.level, title: '${x.level == 'high' ? '⛔' : '⚠️'} ${x.title}', text: x.text),
        const SizedBox(height: 8),
        Text(Care.tr(_long('This checks for common problems only')), style: TextStyle(color: m.muted, fontSize: 12.5, height: 1.4)),
        const SizedBox(height: 16),
        Text(Care.tr('Your medicines today'), style: const TextStyle(fontWeight: FontWeight.w800)),
        const SizedBox(height: 6),
        for (final d in meds)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(Data.doseName(d), style: const TextStyle(fontWeight: FontWeight.w700)),
                  Text(doses.where((x) => '${x['medicine']}${x['strength']}'.toLowerCase() == '${d['medicine']}${d['strength']}'.toLowerCase()).map((x) => kSlots[x['slot']]?[1] ?? x['slot']).join(', '),
                      style: TextStyle(color: m.muted, fontSize: 13)),
                ]),
              ),
              TextButton(onPressed: () => showWhereItSays(context, Data.doseName(d), [...Care.keyWords('${d['medicine']}').take(1), '${d['strength'] ?? ''}'.trim()]), child: Text('🔎', style: TextStyle(color: m.mint))),
            ]),
          ),
      ],
    );
  }
}

class _Week extends StatelessWidget {
  const _Week();
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final a = Care.adherence(7);
    if (a == null || a.days.isEmpty) return const SizedBox.shrink();
    final max = a.days.map((d) => d.due).fold<int>(1, (x, y) => x > y ? x : y);
    final today = Data.dayKey(DateTime.now());
    final pct = a.pct;
    final pc = pct == null ? m.muted : pct >= 90 ? m.mint : pct >= 70 ? m.saffronInk : m.coral;
    return Padding(
      padding: const EdgeInsets.only(top: 16),
      child: _Section(
        icon: '📅',
        title: Care.tr('This week'),
        sub: pct == null ? Care.tr(_long('Tick your doses on the schedule')) : Care.tr('You took {0} of {1} doses ({2}%) in the last days.', [a.taken, a.due, pct]),
        trailing: pct == null ? null : Text('$pct%', style: display(24, pc)),
        children: [
          SizedBox(
            height: 130,
            child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
              for (final d in a.days)
                Expanded(
                  child: Column(mainAxisAlignment: MainAxisAlignment.end, children: [
                    Expanded(
                      child: Align(
                        alignment: Alignment.bottomCenter,
                        child: FractionallySizedBox(
                          heightFactor: d.due == 0 ? .04 : d.due / max,
                          child: Container(
                            width: 22,
                            decoration: BoxDecoration(color: m.surface2, borderRadius: BorderRadius.circular(8)),
                            alignment: Alignment.bottomCenter,
                            child: FractionallySizedBox(
                              heightFactor: d.due == 0 ? 0 : d.taken / d.due,
                              child: Container(decoration: BoxDecoration(color: m.mint, borderRadius: BorderRadius.circular(8))),
                            ),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(const ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][Data.keyToDate(d.day).weekday - 1],
                        style: TextStyle(fontSize: 11.5, fontWeight: d.day == today ? FontWeight.w800 : FontWeight.w500, color: d.day == today ? m.text : m.muted)),
                    Text('${d.taken}/${d.due}', style: TextStyle(fontSize: 11, color: m.muted)),
                  ]),
                ),
            ]),
          ),
          if (pct != null) ...[
            const SizedBox(height: 12),
            Text(pct >= 90 ? Care.tr('Great work. Keep going!') : pct >= 70 ? Care.tr('Good, but some doses were missed. A phone alarm can help.') : Care.tr(_long('Many doses were missed')),
                style: TextStyle(color: m.muted, fontSize: 13, height: 1.4)),
          ],
        ],
      ),
    );
  }
}

class _Refills extends StatelessWidget {
  const _Refills();
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final list = Care.refills();
    if (list.isEmpty) return const SizedBox.shrink();
    String day(String k) {
      final d = Data.keyToDate(k);
      return '${d.day} ${const ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.month - 1]}';
    }

    return Padding(
      padding: const EdgeInsets.only(top: 16),
      child: _Section(
        icon: '🔁',
        title: Care.tr('Refills'),
        sub: Care.tr(_long('Count the tablets you have')),
        children: [
          for (final r in list)
            Container(
              margin: const EdgeInsets.only(bottom: 10),
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: r.low ? m.saffron.withValues(alpha: .08) : m.surface2.withValues(alpha: .5),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: r.low ? m.saffron : m.line),
              ),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text(r.name, style: const TextStyle(fontWeight: FontWeight.w800)),
                Text('${r.strength.isEmpty ? '' : '${r.strength} · '}${Care.tr('{0} a day', [r.perDay == r.perDay.roundToDouble() ? r.perDay.round() : r.perDay])}', style: TextStyle(color: m.muted, fontSize: 13)),
                const SizedBox(height: 6),
                Text(
                  r.count == null
                      ? Care.tr('Not counted yet')
                      : Care.tr('About {0} left · lasts {1} day{2} (until {3})', [r.left == r.left!.roundToDouble() ? r.left!.round() : r.left, r.daysLeft, r.daysLeft == 1 ? '' : 's', day(r.runsOut!)]) +
                          (r.low ? ' ⚠️ ${Care.tr('Get more soon')}' : ''),
                  style: TextStyle(color: r.low ? m.saffronInk : m.text, fontWeight: r.low ? FontWeight.w700 : FontWeight.w500, height: 1.4),
                ),
                const SizedBox(height: 10),
                TextField(
                  key: ValueKey('${r.key}|${r.count}|${r.left}'),
                  controller: TextEditingController(text: r.count == null ? '' : '${r.left == r.left!.roundToDouble() ? r.left!.round() : r.left}'),
                  keyboardType: TextInputType.number,
                  textInputAction: TextInputAction.done,
                  decoration: InputDecoration(labelText: Care.tr('Tablets I have now'), isDense: true),
                  onSubmitted: (v) => Care.setRefill(r.key, v),
                  onTapOutside: (_) => FocusScope.of(context).unfocus(),
                ),
                // one-tap refills (switched on in Profile): straight to the pharmacy app, or WhatsApp to your pharmacy
                if (Safety.refillOn && (r.low || r.count == null)) ...[
                  const SizedBox(height: 10),
                  FilledButton.icon(
                    style: FilledButton.styleFrom(backgroundColor: const Color(0xFFF97316), foregroundColor: Colors.white, minimumSize: const Size(0, 46)),
                    onPressed: () => Safety.order(r.name, r.strength),
                    icon: const Text('🛒', style: TextStyle(fontSize: 18)),
                    label: Text(Safety.refillLabel(), style: const TextStyle(fontWeight: FontWeight.w800)),
                  ),
                ],
              ]),
            ),
        ],
      ),
    );
  }
}

class _Diet extends StatelessWidget {
  const _Diet();
  @override
  Widget build(BuildContext context) {
    final d = Care.diet();
    if (d.tips.isEmpty && d.said.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 16),
      child: _Section(
        icon: '🥗',
        title: Care.tr('Food tips for your conditions'),
        sub: Care.tr(_long('Only for the conditions in your report')),
        children: [if (d.said.isNotEmpty) _Quote(d.said), _Bullets(d.tips)],
      ),
    );
  }
}

/// "Where it says this": the matching lines in the patient's own report.
void showWhereItSays(BuildContext context, String what, List<String> terms) {
  final lines = Care.source(terms.where((t) => t.isNotEmpty).toList());
  final m = MX.of(context);
  showModalBottomSheet(
    context: context,
    showDragHandle: true,
    isScrollControlled: true,
    builder: (_) => SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(what, style: display(20, m.text, weight: FontWeight.w700)),
          const SizedBox(height: 12),
          if (lines.isEmpty) Text(Data.L('Not found word for word in your report. Check your paper report or ask your doctor.', 'റിപ്പോർട്ടിൽ അതേ വാക്കുകളിൽ കണ്ടില്ല. പേപ്പർ റിപ്പോർട്ട് നോക്കുക, ഡോക്ടറോട് ചോദിക്കുക.'), style: TextStyle(color: m.muted)),
          if (lines.isNotEmpty) _Quote(lines),
        ]),
      ),
    ),
  );
}

/// "Missed a dose?": the report's own words first, then safe general advice.
void showMissedHelp(BuildContext context, Map dose) {
  final h = Care.missedHelp(dose);
  final m = MX.of(context);
  showModalBottomSheet(
    context: context,
    showDragHandle: true,
    isScrollControlled: true,
    builder: (_) => SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('💊 ${Care.tr('Missed a dose?')}', style: display(22, m.text)),
          const SizedBox(height: 6),
          Text(Data.doseName(dose), style: TextStyle(color: m.muted, fontWeight: FontWeight.w700)),
          const SizedBox(height: 14),
          if (h.said.isNotEmpty) _Quote(h.said),
          _Bullets(h.tips),
          const SizedBox(height: 6),
          Text(Care.tr(_long('If you are unsure, call your pharmacist')), style: TextStyle(color: m.muted, fontSize: 13, height: 1.4)),
        ]),
      ),
    ),
  );
}
