// Progress charts: blood pressure, sugar, weight and temperature from the tracker, and doses taken per day.
// Drawn on the phone from the saved data (works offline). The Doctor Card PDF is made from the same data.
import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../core/care.dart';
import '../core/data.dart';
import '../core/kv.dart';
import '../core/pdfs.dart';
import '../ui/chrome.dart';
import '../ui/ml.dart';
import '../core/insights.dart';
import 'more_features.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

void openCharts(BuildContext context) => Navigator.push(context, MaterialPageRoute(builder: (_) => const ChartsScreen()));

class ChartsScreen extends StatefulWidget {
  const ChartsScreen({super.key});
  @override
  State<ChartsScreen> createState() => _ChartsScreenState();
}

class _ChartsScreenState extends State<ChartsScreen> {
  int days = 30;

  List<(DateTime, double)> _series(List<Map<String, dynamic>> l, double? Function(Map r) pick) {
    final from = DateTime.now().subtract(Duration(days: days));
    final out = <(DateTime, double)>[];
    for (final r in l) {
      final at = DateTime.tryParse('${r['at']}')?.toLocal();
      final v = pick(r);
      if (at != null && v != null && at.isAfter(from)) out.add((at, v));
    }
    out.sort((a, b) => a.$1.compareTo(b.$1));
    return out;
  }

  static double? _num(Object? v) => double.tryParse('${v ?? ''}'.replaceAll(RegExp(r'[^0-9.]'), ''));
  static double? _bp(Map r, int i) {
    final m = RegExp(r'(\d{2,3})\s*/\s*(\d{2,3})').firstMatch('${r['bp'] ?? ''}');
    return m == null ? null : double.parse(m[i]!);
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return Scaffold(
      appBar: NxAppBar(title: T('Progress')),
      body: ListenableBuilder(
        listenable: KV.i,
        builder: (context, _) {
          final l = Data.tracker();
          final sys = _series(l, (r) => _bp(r, 1)), dia = _series(l, (r) => _bp(r, 2));
          final sugar = _series(l, (r) => _num(r['sugar'])), weight = _series(l, (r) => _num(r['weight'])), temp = _series(l, (r) => _num(r['temp']));
          final a = Care.adherence(math.min(days, 30));
          var i = 0;
          return ListView(padding: const EdgeInsets.fromLTRB(20, 4, 20, 48), children: [
            SegmentedButton<int>(
              segments: const [ButtonSegment(value: 14, label: Text('2 weeks')), ButtonSegment(value: 30, label: Text('Month')), ButtonSegment(value: 90, label: Text('3 months'))],
              selected: {days},
              onSelectionChanged: (s) => setState(() => days = s.first),
            ),
            const SizedBox(height: 16),
            if (a != null && a.days.isNotEmpty) Rise(index: i++, child: _Adherence(a: a)),
            if (sys.isNotEmpty)
              Rise(index: i++, child: _ChartCard(title: T('Blood pressure'), unit: 'mmHg', lines: [(sys, m.coral, Data.L('Top', 'മുകളിൽ')), (dia, m.sky, T('Bottom'))], bands: const [(140, 'High 140'), (90, '90')], better: 'lower')),
            if (sugar.isNotEmpty) Rise(index: i++, child: _ChartCard(title: T('Sugar'), unit: 'mg/dL', lines: [(sugar, m.saffronInk, T('Sugar'))], bands: const [(180, '180'), (70, 'Low 70')])),
            if (weight.isNotEmpty) Rise(index: i++, child: _ChartCard(title: T('Weight'), unit: 'kg', lines: [(weight, m.mint, T('Weight'))])),
            if (temp.isNotEmpty) Rise(index: i++, child: _ChartCard(title: T('Temperature'), unit: '°', lines: [(temp, m.coral, T('Temp'))])),
            if (sys.isEmpty && sugar.isEmpty && weight.isEmpty && temp.isEmpty)
              MCard(child: Text('No readings in this time yet. Add them in the Tracker tab and your charts appear here.', style: TextStyle(color: m.muted, height: 1.4))),
            const SizedBox(height: 18),
            MCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text('🩺 Doctor Card (PDF)', style: display(19, m.text, weight: FontWeight.w700)),
                const SizedBox(height: 6),
                Text('One page for any doctor, in English: your details, conditions, all medicines, checks, dose record and recent readings.',
                    style: TextStyle(color: m.muted, height: 1.4)),
                const SizedBox(height: 12),
                FilledButton.icon(onPressed: () => shareDoctorCard(context), icon: const Icon(Icons.picture_as_pdf_outlined), label: const Text('Make and share the PDF')),
              ]),
            ),
          ]);
        },
      ),
    );
  }
}

Future<void> shareDoctorCard(BuildContext context) async {
  try {
    final f = await Pdfs.doctorCard();
    await Pdfs.share(f, text: 'Doctor Card from Neutrix Health');
  } catch (_) {
    if (context.mounted) toast(context, T('Could not make the PDF.'));
  }
}

class _Adherence extends StatelessWidget {
  final ({List<({String day, int due, int taken})> days, int due, int taken, int? pct}) a;
  const _Adherence({required this.a});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final pct = a.pct;
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: MCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            Expanded(child: Text('Doses taken', style: display(19, m.text, weight: FontWeight.w700))),
            if (pct != null) Text('$pct%', style: display(24, pct >= 90 ? m.mint : pct >= 70 ? m.saffronInk : m.coral)),
          ]),
          const SizedBox(height: 14),
          SizedBox(
            height: 90,
            child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
              for (final d in a.days)
                Expanded(
                  child: Tooltip(
                    message: '${d.day}: ${d.taken}/${d.due}',
                    child: Container(
                      margin: const EdgeInsets.symmetric(horizontal: 1.5),
                      height: d.due == 0 ? 6 : 12 + 78 * (d.taken / d.due),
                      decoration: BoxDecoration(
                        color: d.due == 0 ? m.surface2 : d.taken >= d.due ? m.mint : d.taken > 0 ? m.saffron : m.coral.withValues(alpha: .7),
                        borderRadius: BorderRadius.circular(4),
                      ),
                    ),
                  ),
                ),
            ]),
          ),
          const SizedBox(height: 8),
          Text('Each bar is a day: green all taken, yellow some, red none.', style: TextStyle(color: m.muted, fontSize: 12.5)),
        ]),
      ),
    );
  }
}

class _ChartCard extends StatelessWidget {
  final String title, unit;
  final List<(List<(DateTime, double)>, Color, String)> lines;
  final List<(double, String)> bands;
  final String better;
  const _ChartCard({required this.title, required this.unit, required this.lines, this.bands = const [], this.better = ''});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final last = lines.first.$1.last;
    final latest = lines.length == 2 && lines[1].$1.isNotEmpty ? '${last.$2.round()}/${lines[1].$1.last.$2.round()}' : _fmt(last.$2);
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: MCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Expanded(child: Text(title, style: display(19, m.text, weight: FontWeight.w700))),
            Text('$latest ', style: display(22, lines.first.$2)),
            Padding(padding: const EdgeInsets.only(bottom: 3), child: Text(unit, style: TextStyle(color: m.muted, fontSize: 12))),
          ]),
          Text('Latest · ${last.$1.day}/${last.$1.month}', style: TextStyle(color: m.muted, fontSize: 12.5)),
          const SizedBox(height: 14),
          SizedBox(height: 170, child: CustomPaint(painter: _LinePainter(lines, bands, m.line, m.muted))),
          ExplainChart(Insights.explain(title, unit, [for (final l in lines) (l.$3, l.$1)], better: better)),
          if (lines.length > 1) ...[
            const SizedBox(height: 8),
            Wrap(spacing: 14, children: [
              for (final l in lines)
                Row(mainAxisSize: MainAxisSize.min, children: [
                  Container(width: 10, height: 10, decoration: BoxDecoration(color: l.$2, shape: BoxShape.circle)),
                  const SizedBox(width: 6),
                  Text(l.$3, style: TextStyle(color: m.muted, fontSize: 12.5)),
                ]),
            ]),
          ],
        ]),
      ),
    );
  }

  static String _fmt(double v) => v == v.roundToDouble() ? '${v.round()}' : v.toStringAsFixed(1);
}

class _LinePainter extends CustomPainter {
  final List<(List<(DateTime, double)>, Color, String)> lines;
  final List<(double, String)> bands;
  final Color grid, label;
  _LinePainter(this.lines, this.bands, this.grid, this.label);

  @override
  void paint(Canvas c, Size s) {
    final pts = lines.expand((l) => l.$1).toList();
    if (pts.isEmpty) return;
    var lo = pts.map((p) => p.$2).reduce(math.min), hi = pts.map((p) => p.$2).reduce(math.max);
    for (final b in bands) {
      if (b.$1 > lo - (hi - lo) * .5 && b.$1 < hi + (hi - lo) * .5) {
        lo = math.min(lo, b.$1);
        hi = math.max(hi, b.$1);
      }
    }
    final pad = math.max((hi - lo) * .12, 1.0);
    lo -= pad;
    hi += pad;
    final t0 = pts.map((p) => p.$1.millisecondsSinceEpoch).reduce(math.min).toDouble();
    final t1 = math.max(pts.map((p) => p.$1.millisecondsSinceEpoch).reduce(math.max).toDouble(), t0 + 1);
    const left = 34.0;
    double x(DateTime t) => left + (s.width - left - 8) * ((t.millisecondsSinceEpoch - t0) / (t1 - t0));
    double y(double v) => s.height - 4 - (s.height - 8) * ((v - lo) / (hi - lo));
    final gp = Paint()
      ..color = grid
      ..strokeWidth = 1;
    final tp = TextPainter(textDirection: TextDirection.ltr);
    void text(String t, Offset o) {
      tp.text = TextSpan(text: t, style: TextStyle(color: label, fontSize: 10));
      tp.layout();
      tp.paint(c, o - Offset(0, tp.height / 2));
    }

    for (var k = 0; k <= 3; k++) {
      final v = lo + (hi - lo) * k / 3;
      c.drawLine(Offset(left, y(v)), Offset(s.width, y(v)), gp);
      text(v.round().toString(), Offset(0, y(v)));
    }
    for (final b in bands) {
      final yy = y(b.$1);
      if (yy < 0 || yy > s.height) continue;
      final dp = Paint()
        ..color = label.withValues(alpha: .6)
        ..strokeWidth = 1;
      for (var xx = left; xx < s.width; xx += 8) {
        c.drawLine(Offset(xx, yy), Offset(math.min(xx + 4, s.width), yy), dp);
      }
    }
    for (final l in lines) {
      if (l.$1.isEmpty) continue;
      final p = Paint()
        ..color = l.$2
        ..strokeWidth = 2.5
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round;
      final path = Path()..moveTo(x(l.$1.first.$1), y(l.$1.first.$2));
      for (final q in l.$1.skip(1)) {
        path.lineTo(x(q.$1), y(q.$2));
      }
      c.drawPath(path, p);
      final dot = Paint()..color = l.$2;
      for (final q in l.$1) {
        c.drawCircle(Offset(x(q.$1), y(q.$2)), l.$1.length > 40 ? 2 : 3.5, dot);
      }
    }
  }

  @override
  bool shouldRepaint(_LinePainter o) => true;
}
