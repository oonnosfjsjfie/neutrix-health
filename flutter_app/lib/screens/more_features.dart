// My Recovery Path (#16), WhatsApp summary card (#10), profile ring (#14) and "Explain this chart" (#13):
// the same features as the website, built natively.
import 'dart:io';
import 'dart:math' as math;
import 'dart:ui' as ui;
import 'web_feature.dart';

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/api.dart';
import '../core/care.dart';
import '../core/data.dart';
import '../core/insights.dart';
import '../core/reports.dart';
import '../ui/chrome.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'ask_doctor.dart';
import 'issues.dart';
import 'profile.dart';
import 'shell.dart';

String _L(String en, String ml) => Data.L(en, ml);

// =====================================================================================================
// #14 Profile completeness ring
// =====================================================================================================
class ProfileRing extends StatelessWidget {
  final bool compact;
  const ProfileRing({super.key, this.compact = false});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final c = Insights.completeness();
    if (compact && c.pct >= 100) return const SizedBox.shrink();
    final col = c.pct >= 100 ? m.mint : c.pct >= 60 ? m.saffronInk : m.coral;
    void go() {
      switch (c.nextWhere) {
        case 'doctor':
          openAskDoctor(context);
        case 'issues':
          Navigator.push(context, MaterialPageRoute(builder: (_) => const IssuesScreen()));
        case 'medicines':
          Shell.goTab(context, 1);
        default:
          openProfile(context);
      }
    }

    return Padding(
      padding: EdgeInsets.only(bottom: compact ? 16 : 18),
      child: MCard(
        onTap: c.next == null ? null : go,
        child: Row(children: [
          SizedBox(
            width: 72,
            height: 72,
            child: Stack(alignment: Alignment.center, children: [
              SizedBox(width: 72, height: 72, child: CircularProgressIndicator(value: c.pct / 100, strokeWidth: 8, color: col, backgroundColor: m.line, strokeCap: StrokeCap.round)),
              Text('${c.pct}%', style: TextStyle(fontWeight: FontWeight.w800, color: col)),
            ]),
          ),
          const SizedBox(width: 16),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(_L('Profile ${c.pct}% complete', 'പ്രൊഫൈൽ ${c.pct}% പൂർത്തിയായി'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
              const SizedBox(height: 3),
              if (c.next != null)
                Text.rich(TextSpan(children: [
                  TextSpan(text: '${_L('Next:', 'അടുത്തത്:')} ', style: TextStyle(color: m.muted)),
                  TextSpan(text: c.next, style: TextStyle(color: m.mint, fontWeight: FontWeight.w700)),
                ]))
              else
                Text(_L('Everything is filled in. Your emergency card and doctor card are complete.', 'എല്ലാം പൂരിപ്പിച്ചു. എമർജൻസി കാർഡും ഡോക്ടർ കാർഡും പൂർണ്ണമാണ്.'), style: TextStyle(color: m.muted, height: 1.4)),
            ]),
          ),
          if (c.next != null) Icon(Icons.chevron_right, color: m.muted),
        ]),
      ),
    );
  }
}

// =====================================================================================================
// #13 Explain this chart
// =====================================================================================================
class ExplainChart extends StatefulWidget {
  final String text;
  const ExplainChart(this.text, {super.key});
  @override
  State<ExplainChart> createState() => _ExplainChartState();
}

class _ExplainChartState extends State<ExplainChart> {
  bool open = false;
  @override
  Widget build(BuildContext context) {
    if (widget.text.isEmpty) return const SizedBox.shrink();
    final m = MX.of(context);
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const SizedBox(height: 8),
      OutlinedButton.icon(
        style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40), foregroundColor: m.mint, side: BorderSide(color: m.line), backgroundColor: open ? m.mint.withValues(alpha: .1) : null),
        onPressed: () => setState(() => open = !open),
        icon: const Text('💡'),
        label: Text(_L('Explain this chart', 'ഈ ചാർട്ട് വിശദീകരിക്കുക')),
      ),
      AnimatedSize(
        duration: const Duration(milliseconds: 220),
        child: open ? Padding(padding: const EdgeInsets.only(top: 10), child: Text(widget.text, style: const TextStyle(height: 1.5))) : const SizedBox(width: double.infinity),
      ),
    ]);
  }
}

// =====================================================================================================
// #16 My Recovery Path: the report's own advice as ordered steps + "if this happens" branches
// =====================================================================================================
void openCareFlow(BuildContext c) => openPage(c, 'careflow.html', Data.L('My Recovery Path', 'രോഗമുക്തി വഴി'));

class CareFlowScreen extends StatefulWidget {
  const CareFlowScreen({super.key});
  @override
  State<CareFlowScreen> createState() => _CareFlowScreenState();
}

class _CareFlowScreenState extends State<CareFlowScreen> {
  Map<String, dynamic>? data;
  bool loading = false, failed = false;

  String get lang => Data.malayalam ? 'Malayalam' : 'English';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load({bool force = false}) async {
    final r = Data.report();
    if (r == null) return;
    final version = Reports.version(r);
    final all = Data.get('neutrixCareFlow') is Map ? Map<String, dynamic>.from(Data.get('neutrixCareFlow')) : <String, dynamic>{};
    final mine = all[lang];
    if (!force && mine is Map && mine['version'] == version && mine['data'] is Map) {
      setState(() => data = Map<String, dynamic>.from(mine['data']));
      return;
    }
    setState(() {
      loading = true;
      failed = false;
    });
    try {
      final d = await Api.post('/api/care-flow', {'report': Reports.fullText(r), 'language': lang}, timeout: const Duration(seconds: 70));
      if (d['steps'] is! List) throw Exception('bad answer');
      all[lang] = {'version': version, 'data': d, 'at': DateTime.now().toUtc().toIso8601String()};
      Data.put('neutrixCareFlow', all);
      data = d;
    } catch (_) {
      if (mine is Map && mine['data'] is Map) {
        data = Map<String, dynamic>.from(mine['data']);
      } else {
        failed = true;
      }
    }
    if (mounted) setState(() => loading = false);
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final steps = ((data?['steps'] as List?) ?? []).whereType<Map>().toList();
    final warns = ((data?['warnings'] as List?) ?? []).whereType<Map>().toList();
    Widget node(Widget dot, Widget card, {bool line = true}) => IntrinsicHeight(
          child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            SizedBox(
              width: 44,
              child: Column(children: [
                dot,
                if (line) Expanded(child: Container(width: 3, color: m.mint.withValues(alpha: .45))),
                if (line) Icon(Icons.arrow_drop_down, color: m.mint.withValues(alpha: .7)),
              ]),
            ),
            const SizedBox(width: 10),
            Expanded(child: Padding(padding: const EdgeInsets.only(bottom: 14), child: card)),
          ]),
        );
    Widget dot(String t, Color c) => Container(width: 34, height: 34, alignment: Alignment.center, decoration: BoxDecoration(color: c, shape: BoxShape.circle),
        child: Text(t, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800)));
    return Scaffold(
      appBar: NxAppBar(title: _L('My Recovery Path', 'രോഗമുക്തി വഴി'), actions: [if (data != null) IconButton(onPressed: () => _load(force: true), icon: const Icon(Icons.refresh), tooltip: _L('Make it again', 'വീണ്ടും ഉണ്ടാക്കുക'))]),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 16, 16, 48), children: [
        Text(_L('Your doctor’s advice from the report, as steps in order. Tap “What your report says” to see where it comes from.', 'റിപ്പോർട്ടിലെ ഡോക്ടറുടെ നിർദ്ദേശങ്ങൾ, ക്രമത്തിലുള്ള ഘട്ടങ്ങളായി.'),
            style: TextStyle(color: m.muted, height: 1.4)),
        const SizedBox(height: 18),
        if (Data.report() == null) Text(_L('Upload your discharge summary first, then your recovery path appears here.', 'ആദ്യം ഡിസ്ചാർജ് സമ്മറി അപ്‌ലോഡ് ചെയ്യുക.'), style: TextStyle(color: m.muted)),
        if (loading) Padding(padding: const EdgeInsets.all(24), child: Column(children: [const Orb(size: 56, fast: true), const SizedBox(height: 12), Text(_L('Reading your report… (about 20 seconds)', 'റിപ്പോർട്ട് വായിക്കുന്നു…'))])),
        if (failed && data == null)
          AlertCard(level: 'amber', title: _L('Could not make your recovery path. Check the internet and try again.', 'വഴി ഉണ്ടാക്കാനായില്ല. ഇന്റർനെറ്റ് പരിശോധിക്കുക.'), action: _L('Try again', 'വീണ്ടും ശ്രമിക്കുക'), onTap: () => _load(force: true)),
        if (data != null && steps.isEmpty && warns.isEmpty)
          Text(_L('Your report has no discharge or follow-up advice to show as steps. Follow what your doctor told you.', 'ഘട്ടങ്ങളായി കാണിക്കാൻ റിപ്പോർട്ടിൽ നിർദ്ദേശങ്ങളില്ല.'), style: TextStyle(color: m.muted)),
        if (steps.isNotEmpty) ...[
          node(dot('🏥', m.muted), MCard(child: Text(_L('Discharge', 'ഡിസ്ചാർജ്'), style: display(18, m.text, weight: FontWeight.w700)))),
          for (var i = 0; i < steps.length; i++)
            node(
              dot('${i + 1}', m.mint),
              MCard(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${steps[i]['when'] ?? ''}'.isEmpty ? _L('Timing not given in the report', 'റിപ്പോർട്ടിൽ സമയം പറഞ്ഞിട്ടില്ല') : '${steps[i]['when']}'.toUpperCase(),
                      style: TextStyle(color: '${steps[i]['when'] ?? ''}'.isEmpty ? m.muted : m.mint, fontWeight: FontWeight.w800, fontSize: 12, letterSpacing: .8)),
                  const SizedBox(height: 4),
                  Text('${steps[i]['title']}', style: display(18, m.text, weight: FontWeight.w700)),
                  const SizedBox(height: 6),
                  for (final x in (steps[i]['do'] as List? ?? [])) Padding(padding: const EdgeInsets.only(bottom: 4), child: Text('•  $x', style: const TextStyle(height: 1.4))),
                  if ('${steps[i]['from'] ?? ''}'.isNotEmpty)
                    Theme(
                      data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
                      child: ExpansionTile(
                        tilePadding: EdgeInsets.zero,
                        title: Text('🔎 ${_L('What your report says', 'റിപ്പോർട്ടിൽ പറയുന്നത്')}', style: TextStyle(color: m.mint, fontWeight: FontWeight.w700, fontSize: 14)),
                        children: [
                          Container(
                            width: double.infinity,
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(color: m.surface2, borderRadius: BorderRadius.circular(10), border: Border(left: BorderSide(color: m.mint, width: 3))),
                            child: Text('“${steps[i]['from']}”', style: const TextStyle(height: 1.4)),
                          ),
                        ],
                      ),
                    ),
                ]),
              ),
              line: i < steps.length - 1,
            ),
        ],
        if (warns.isNotEmpty) ...[
          const SizedBox(height: 10),
          Text('⚠️ ${_L('If this happens', 'ഇങ്ങനെ സംഭവിച്ചാൽ')}', style: display(19, m.text, weight: FontWeight.w700)),
          const SizedBox(height: 10),
          for (final w in warns)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: AlertCard(
                level: w['urgent'] == true ? 'red' : 'amber',
                title: '${w['urgent'] == true ? '🚨 ' : ''}${w['sign']}  →  ${w['action']}',
                text: '${w['from'] ?? ''}'.isEmpty ? null : '“${w['from']}”',
                children: [
                  if (w['urgent'] == true)
                    Padding(
                      padding: const EdgeInsets.only(top: 10),
                      child: FilledButton.icon(
                        style: FilledButton.styleFrom(backgroundColor: const Color(0xFFDC2626), foregroundColor: Colors.white),
                        onPressed: () => launchUrl(Uri.parse('tel:108')),
                        icon: const Icon(Icons.call),
                        label: Text(_L('Call 108', '108 വിളിക്കുക')),
                      ),
                    ),
                ],
              ),
            ),
        ],
        if (data != null) ...[
          const SizedBox(height: 14),
          Text(_L('Made by AI from your report. It does not add new advice. Always follow your doctor.', 'റിപ്പോർട്ടിൽ നിന്ന് AI ഉണ്ടാക്കിയത്. പുതിയ നിർദ്ദേശങ്ങൾ ചേർക്കുന്നില്ല.'), style: TextStyle(color: m.muted, fontSize: 12.5)),
        ],
      ]),
    );
  }
}

// =====================================================================================================
// #10 WhatsApp summary card: the report as one picture for the family group
// =====================================================================================================
void openSummaryCard(BuildContext c) => Navigator.push(c, MaterialPageRoute(builder: (_) => const SummaryCardScreen()));

class SummaryCardScreen extends StatefulWidget {
  const SummaryCardScreen({super.key});
  @override
  State<SummaryCardScreen> createState() => _SummaryCardScreenState();
}

class _SummaryCardScreenState extends State<SummaryCardScreen> {
  final key = GlobalKey();
  bool busy = false;

  ({String name, String issue, String icon, String what, List<String> meds, int more, String next, List<String> warn})? _parts() {
    final r = Data.report();
    if (r == null) return null;
    final md = Data.localized(r['summaries']);
    var first = md.split(RegExp(r'\n##\s')).first.replaceFirst(RegExp(r'^##\s.*\n'), '');
    first = first.replaceAll(RegExp(r'[#*_>`|]'), '').replaceAllMapped(RegExp(r'\[(.*?)\]\(.*?\)'), (x) => x[1]!).replaceAll(RegExp(r'\s+'), ' ').trim();
    final sentences = RegExp(r'[^.!?।]+[.!?।]+').allMatches(first).map((x) => x[0]!).toList();
    var what = '';
    for (final s in sentences.isEmpty ? [first] : sentences) {
      if ((what + s).length > 260) break;
      what += s;
    }
    if (what.isEmpty) what = first.length > 240 ? '${first.substring(0, 240)}…' : first;
    final groups = Data.medGroups(Care.medsNow());
    const sl = {'morning': ['Morning', 'രാവിലെ'], 'afternoon': ['Afternoon', 'ഉച്ച'], 'evening': ['Evening', 'വൈകുന്നേരം'], 'night': ['Night', 'രാത്രി']};
    final meds = groups.take(7).map((g) {
      final times = g.slots.where(sl.containsKey).map((s) => _L(sl[s]![0], sl[s]![1])).join(', ');
      return '${g.name.replaceFirst(RegExp(r'^(tab|cap|inj|syp|syr)\.?\s+', caseSensitive: false), '')} ${g.strength}'.trim() + ' · ${times.isEmpty ? _L('as needed', 'ആവശ്യത്തിന്') : times}';
    }).toList();
    var next = '';
    final ck = Data.get('neutrixCheckups');
    final ckmd = ck is Map ? Data.localized(ck['content']) : '';
    final today = DateTime.now();
    for (final l in ckmd.split('\n').where((l) => l.startsWith('###'))) {
      final mm = RegExp(r'(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})').firstMatch(l);
      if (mm == null) continue;
      final d = DateTime(int.parse(mm[3]!), int.parse(mm[2]!), int.parse(mm[1]!));
      if (!d.isBefore(DateTime(today.year, today.month, today.day))) {
        next = l.replaceAll(RegExp(r'^###\s*(📅\s*)?'), '').replaceAll('**', '').trim();
        break;
      }
    }
    final warn = Care.warnings().expand((c) => c.signs).take(3).toList();
    final i = Data.active();
    return (name: Data.firstName(), issue: i?.title ?? '', icon: i?.icon ?? '🩺', what: what, meds: meds, more: math.max(0, groups.length - 7), next: next, warn: warn);
  }

  Future<void> _share() async {
    setState(() => busy = true);
    try {
      final b = key.currentContext!.findRenderObject() as RenderRepaintBoundary;
      final img = await b.toImage(pixelRatio: 3);
      final png = await img.toByteData(format: ui.ImageByteFormat.png);
      final dir = await getTemporaryDirectory();
      final f = File('${dir.path}/Neutrix-summary.png');
      await f.writeAsBytes(png!.buffer.asUint8List());
      await Share.shareXFiles([XFile(f.path, mimeType: 'image/png')], text: _L('My report, explained simply by Neutrix.', 'എന്റെ റിപ്പോർട്ട്, Neutrix ലളിതമായി വിശദീകരിച്ചത്.'));
    } catch (_) {
      if (mounted) toast(context, _L('Could not make the picture.', 'ചിത്രം ഉണ്ടാക്കാനായില്ല.'));
    }
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final d = _parts();
    const mint = Color(0xFF4FE0C1), text = Color(0xFFEAF6F4), soft = Color(0xFFA7C8C4);
    Widget head(String t, [Color c = mint]) => Padding(padding: const EdgeInsets.only(top: 18, bottom: 6), child: Text(t, style: TextStyle(color: c, fontWeight: FontWeight.w800, fontSize: 12.5, letterSpacing: 1.2)));
    return Scaffold(
      appBar: NxAppBar(title: _L('WhatsApp card', 'WhatsApp കാർഡ്')),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 16, 16, 48), children: [
        if (d == null) Text(_L('Upload your report first.', 'ആദ്യം റിപ്പോർട്ട് അപ്‌ലോഡ് ചെയ്യുക.')),
        if (d != null) ...[
          RepaintBoundary(
            key: key,
            child: Container(
              padding: const EdgeInsets.fromLTRB(22, 0, 22, 20),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(22),
                gradient: const LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF0B2A2F), Color(0xFF071417)]),
              ),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Container(height: 5, margin: const EdgeInsets.only(bottom: 16), decoration: const BoxDecoration(color: mint, borderRadius: BorderRadius.vertical(bottom: Radius.circular(4)))),
                const Text('NEUTRIX HEALTH', style: TextStyle(color: mint, fontWeight: FontWeight.w800, fontSize: 12, letterSpacing: 1.4)),
                const SizedBox(height: 10),
                Text('${d.icon} ${d.issue.isEmpty ? _L('My report', 'എന്റെ റിപ്പോർട്ട്') : d.issue}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 24)),
                if (d.name.isNotEmpty) Text(_L('For ${d.name}', '${d.name}-ന്'), style: const TextStyle(color: soft, fontSize: 15)),
                head(_L('WHAT HAPPENED', 'എന്താണ് സംഭവിച്ചത്')),
                Text(d.what, style: const TextStyle(color: text, fontSize: 15.5, height: 1.4)),
                if (d.meds.isNotEmpty) ...[
                  head(_L('MEDICINES', 'മരുന്നുകൾ')),
                  for (final x in d.meds) Padding(padding: const EdgeInsets.only(bottom: 4), child: Text('💊 $x', style: const TextStyle(color: text, fontSize: 14.5))),
                  if (d.more > 0) Text(_L('+${d.more} more', '+${d.more} കൂടി'), style: const TextStyle(color: soft)),
                ],
                if (d.next.isNotEmpty) ...[head(_L('NEXT VISIT', 'അടുത്ത സന്ദർശനം')), Text('📅 ${d.next}', style: const TextStyle(color: Color(0xFFFFB547), fontWeight: FontWeight.w700, fontSize: 15.5))],
                if (d.warn.isNotEmpty) ...[
                  head(_L('CALL 108 AT ONCE IF', 'ഉടൻ 108 വിളിക്കുക'), const Color(0xFFFF8A8A)),
                  for (final w in d.warn) Padding(padding: const EdgeInsets.only(bottom: 4), child: Text('⚠️ $w', style: const TextStyle(color: Color(0xFFFFD0D0), fontSize: 14))),
                ],
                const SizedBox(height: 16),
                Container(height: 1, color: Colors.white12),
                const SizedBox(height: 10),
                Text(_L('Explained simply by Neutrix from the hospital report. Not medical advice: always follow the doctor and check medicine labels.', 'ആശുപത്രി റിപ്പോർട്ടിൽ നിന്ന് Neutrix ലളിതമായി വിശദീകരിച്ചത്. ഡോക്ടറെ അനുസരിക്കുക, മരുന്ന് ലേബലുകൾ പരിശോധിക്കുക.'),
                    style: const TextStyle(color: Color(0xFF8FB3B0), fontSize: 11.5, height: 1.4)),
              ]),
            ),
          ),
          const SizedBox(height: 16),
          FilledButton.icon(onPressed: busy ? null : _share, icon: const Icon(Icons.share), label: Text(busy ? _L('Making the card…', 'കാർഡ് ഉണ്ടാക്കുന്നു…') : _L('Share on WhatsApp', 'WhatsApp-ൽ പങ്കിടുക'))),
          const SizedBox(height: 8),
          Text(_L('Pick WhatsApp in the share list, then your family group.', 'ഷെയർ ലിസ്റ്റിൽ WhatsApp, പിന്നെ കുടുംബ ഗ്രൂപ്പ് തിരഞ്ഞെടുക്കുക.'), style: TextStyle(color: MX.of(context).muted, fontSize: 13)),
        ],
      ]),
    );
  }
}

