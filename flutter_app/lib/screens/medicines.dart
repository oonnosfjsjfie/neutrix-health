// Today's medicines as a timeline: done / missed / next, tick each dose or a whole time of day.
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'care.dart';
import '../core/care.dart';
import '../core/data.dart';
import '../core/kv.dart';
import '../core/reports.dart';
import '../ui/chrome.dart';
import '../ui/ml.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import '../core/pdfs.dart';
import 'extras.dart';

class MedicinesScreen extends StatefulWidget {
  const MedicinesScreen({super.key});
  @override
  State<MedicinesScreen> createState() => _MedicinesScreenState();
}

class _MedicinesScreenState extends State<MedicinesScreen> {
  String day = Data.dayKey(DateTime.now());
  Future<void>? making;
  String makeError = '';

  @override
  void initState() {
    super.initState();
    // keep the schedule up to date with the reports (new report -> new medicines from today)
    if (Data.report() != null) _make();
  }

  void _make() {
    makeError = '';
    making = Reports.syncSchedule().catchError((e) {
      if (mounted) setState(() => makeError = '$e'.replaceFirst('Exception: ', ''));
    }).whenComplete(() {
      if (mounted) setState(() => making = null);
    });
  }

  void tick(Map d, bool on) {
    final today = Data.dayKey(DateTime.now());
    if (day.compareTo(today) > 0) return;
    final s = Data.schedule();
    if (s == null) return;
    final t = Data.ticks(s, day);
    if (on) {
      t['${d['id']}'] = DateTime.now().toUtc().toIso8601String();
      HapticFeedback.mediumImpact();
    } else {
      t.remove('${d['id']}');
    }
    Data.setTicks(day, t);
  }

  void tickAll(List<Map<String, dynamic>> ds) {
    final s = Data.schedule();
    if (s == null) return;
    final t = Data.ticks(s, day);
    final now = DateTime.now().toUtc().toIso8601String();
    for (final d in ds) {
      t.putIfAbsent('${d['id']}', () => now);
    }
    HapticFeedback.mediumImpact();
    Data.setTicks(day, t);
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return ListenableBuilder(
      listenable: KV.i,
      builder: (context, _) {
        final s = Data.schedule();
        final today = Data.dayKey(DateTime.now());
        if (s == null) {
          final hasReport = Data.report() != null;
          return SafeArea(
            child: ListView(padding: const EdgeInsets.all(20), children: [
              MCard(
                child: making != null
                    ? Row(children: [const Orb(size: 44, fast: true), const SizedBox(width: 14), Expanded(child: Text('Making your medicine schedule from your report… (up to 1 min)', style: TextStyle(color: m.muted)))])
                    : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                        Text(makeError.isNotEmpty ? makeError : hasReport ? T('Your schedule is not made yet.') : 'No schedule yet. Upload your report in Reports and your schedule is made from it.',
                            style: TextStyle(color: makeError.isNotEmpty ? m.coral : m.muted, height: 1.4)),
                        if (hasReport) ...[SizedBox(height: 12), FilledButton(onPressed: () => setState(_make), child: Text(T('Make my schedule')))],
                      ]),
              ),
            ]),
          );
        }
        final doses = Data.dosesForDay(s, day);
        final ticks = Data.ticks(s, day);
        final total = doses.length, done = doses.where((d) => ticks.containsKey('${d['id']}')).length;
        final isToday = day == today, future = day.compareTo(today) > 0, past = day.compareTo(today) < 0;
        final h = DateTime.now().hour;
        var nextSeen = false;
        final slots = [...kSlots.keys, 'unclear'];
        final blocks = <Widget>[];
        for (final slot in slots) {
          final ds = doses.where((d) => d['slot'] == slot).toList();
          if (ds.isEmpty) continue;
          final dn = ds.where((d) => ticks.containsKey('${d['id']}')).length;
          final all = dn == ds.length;
          final hour = slot == 'unclear' ? 99 : kSlots[slot]![0] as int;
          final missed = !all && slot != 'unclear' && (past || (isToday && h >= hour + 3));
          final next = !all && !missed && !future && !nextSeen && slot != 'unclear';
          if (next) nextSeen = true;
          blocks.add(_SlotBlock(
            slot: slot, doses: ds, ticks: ticks, state: all ? 'done' : missed ? 'missed' : next ? 'next' : 'later',
            locked: future, last: false, onTick: tick, onAll: () => tickAll(ds),
          ));
        }

        return SafeArea(
          bottom: false,
          child: ListView(padding: const EdgeInsets.fromLTRB(20, 16, 20, 150), children: [
            Align(
              alignment: Alignment.centerLeft,
              child: OutlinedButton.icon(
                onPressed: () => openPillCheck(context),
                style: OutlinedButton.styleFrom(foregroundColor: m.text, side: BorderSide(color: m.line, width: 1.5)),
                icon: const Text('📷'),
                label: Text(Data.L('Check a medicine with a photo', 'ഫോട്ടോ എടുത്ത് മരുന്ന് പരിശോധിക്കുക')),
              ),
            ),
            const SizedBox(height: 14),
            Row(children: [
              IconButton.filledTonal(onPressed: () => setState(() => day = Data.dayKeyShift(day, -1)), icon: const Icon(Icons.arrow_left_rounded, size: 30), tooltip: T('Previous day')),
              Expanded(
                child: Column(children: [
                  Text(_long(day), textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16.5)),
                  const SizedBox(height: 6),
                  GestureDetector(
                    onTap: () => setState(() => day = today),
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                      decoration: BoxDecoration(color: isToday ? m.surface2 : m.mint.withValues(alpha: .15), borderRadius: BorderRadius.circular(10)),
                      child: Text(isToday ? T('Today') : T('Back to today'), style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: isToday ? m.text : m.mint)),
                    ),
                  ),
                ]),
              ),
              IconButton.filledTonal(onPressed: () => setState(() => day = Data.dayKeyShift(day, 1)), icon: const Icon(Icons.arrow_right_rounded, size: 30), tooltip: T('Next day')),
            ]),
            const SizedBox(height: 16),
            Row(children: [
              Expanded(child: Text(Data.L('Doses taken', 'കഴിച്ച ഡോസുകൾ'), style: const TextStyle(fontWeight: FontWeight.w700))),
              Text('$done / $total', style: const TextStyle(fontWeight: FontWeight.w800)),
            ]),
            const SizedBox(height: 8),
            ClipRRect(
              borderRadius: BorderRadius.circular(6),
              child: TweenAnimationBuilder<double>(
                tween: Tween(begin: 0, end: total == 0 ? 0 : done / total),
                duration: const Duration(milliseconds: 700),
                curve: Curves.easeOutCubic,
                builder: (_, v, __) => Stack(children: [
                  Container(height: 8, color: m.surface2),
                  FractionallySizedBox(widthFactor: v, child: Container(height: 8, decoration: BoxDecoration(gradient: LinearGradient(colors: [m.mint, m.saffron])))),
                ]),
              ),
            ),
            if (future) Padding(padding: EdgeInsets.only(top: 12), child: Text(T('This day is in the future. You can tick doses on the day.'), style: TextStyle(color: m.saffronInk))),
            const SizedBox(height: 16),
            MCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text(Data.L('The app reminds you at each medicine time. You can also add them to Google Calendar or your iPhone calendar.', 'ഓരോ മരുന്ന് സമയത്തും ആപ്പ് ഓർമ്മിപ്പിക്കും. Google Calendar-ലോ iPhone കലണ്ടറിലോ ചേർക്കാനും കഴിയും.'), style: TextStyle(color: m.muted, height: 1.4)),
                const SizedBox(height: 12),
                FilledButton(onPressed: () => openCalendar(context), child: Text('📅 ${Data.L('Add to my calendar', 'എന്റെ കലണ്ടറിൽ ചേർക്കുക')}')),
              ]),
            ),
            if (Care.safety(Care.medsNow()).isNotEmpty) ...[
              const SizedBox(height: 14),
              Builder(builder: (_) {
                final safety = Care.safety(Care.medsNow());
                return AlertCard(
                  level: safety.any((x) => x.level == 'high') ? 'red' : 'amber',
                  title: '⚠️ ${Data.L('Medicine safety check: ${safety.length} thing${safety.length > 1 ? 's' : ''} to confirm with your doctor or pharmacist', 'മരുന്ന് സുരക്ഷാ പരിശോധന: ഡോക്ടറോടോ ഫാർമസിസ്റ്റിനോടോ ഉറപ്പാക്കേണ്ട ${safety.length} കാര്യങ്ങൾ')}',
                  action: Data.L('See details', 'വിശദാംശങ്ങൾ കാണുക'),
                  onTap: () => openCare(context),
                );
              }),
            ],
            const SizedBox(height: 22),
            for (var n = 0; n < blocks.length; n++) Rise(index: n, child: blocks[n]),
            const SizedBox(height: 8),
            Text(Data.L('Get a PDF of every dose you ticked, with dates and times, to show your doctor.', 'ടിക്ക് ചെയ്ത ഓരോ ഡോസും തീയതിയും സമയവും സഹിതം PDF ആയി ഡോക്ടറെ കാണിക്കാൻ.'), style: TextStyle(color: m.muted, height: 1.4)),
            const SizedBox(height: 10),
            FilledButton(onPressed: () async => Pdfs.share(await Pdfs.intakeReport()), child: Text('📄 ${Data.L('Download My Medicine Intake Report', 'മരുന്ന് കഴിച്ചതിന്റെ റിപ്പോർട്ട്')}')),
            _Week(day: day, onDay: (k) => setState(() => day = k)),
            SectionTitle(Data.L('My medicines', 'എന്റെ മരുന്നുകൾ')),
            for (final name in {for (final d in Data.dosesForDay(s, today)) Data.doseName(d)})
              Container(
                margin: const EdgeInsets.only(bottom: 8),
                padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
                decoration: BoxDecoration(color: m.surface, borderRadius: BorderRadius.circular(10), border: Border(left: BorderSide(color: m.text, width: 3))),
                child: Text(name, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
              ),
            if (s['startDate'] != null) ...[
              const SizedBox(height: 10),
              Text(Data.L('Schedule started', 'ഷെഡ്യൂൾ തുടങ്ങിയത്'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
              const SizedBox(height: 4),
              Text(_long('${s['startDate']}').split(', ').last, style: TextStyle(color: m.muted)),
            ],
            const SizedBox(height: 24),
            const LabelsNotice(),
          ]),
        );
      },
    );
  }

  static String _long(String k) {
    final d = Data.keyToDate(k);
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return '${days[d.weekday - 1]}, ${d.day} ${months[d.month - 1]} ${d.year}';
  }

  // ignore: unused_element
  static String _label(String k) {
    final d = Data.keyToDate(k);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return '${d.day} ${months[d.month - 1]}';
  }
}

class _SlotBlock extends StatelessWidget {
  final String slot, state;
  final List<Map<String, dynamic>> doses;
  final Map<String, dynamic> ticks;
  final bool locked, last;
  final void Function(Map d, bool on) onTick;
  final VoidCallback onAll;
  const _SlotBlock({required this.slot, required this.doses, required this.ticks, required this.state, required this.locked, required this.last, required this.onTick, required this.onAll});

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    const icons = {'morning': '🌅', 'afternoon': '☀️', 'evening': '🌇', 'night': '🌙'};
    final label = slot == 'unclear' ? '❔ ${Data.L('Timing not clear', 'സമയം വ്യക്തമല്ല')}' : '${icons[slot] ?? ''} ${Data.malayalam ? kSlots[slot]![2] : kSlots[slot]![1]}';
    final time = slot == 'unclear' ? '?' : (kSlots[slot]![3] as String).replaceAll(' ', '');
    final dn = doses.where((d) => ticks.containsKey('${d['id']}')).length;
    final nodeColor = state == 'done' ? m.mint : state == 'missed' || state == 'next' ? m.saffron : m.line;
    return IntrinsicHeight(
      child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        SizedBox(
          width: 52,
          child: Column(children: [
            _Node(state: state, color: nodeColor, text: time),
            Expanded(child: Container(width: 2, color: state == 'done' ? m.mint : m.line)),
          ]),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Padding(
            padding: const EdgeInsets.only(bottom: 24),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              SizedBox(
                height: 48,
                child: Row(children: [
                  Expanded(
                    child: Text.rich(TextSpan(children: [
                      TextSpan(text: label),
                      if (state == 'next') TextSpan(text: ' · NEXT', style: TextStyle(color: m.saffronInk, fontSize: 11, fontWeight: FontWeight.w800, letterSpacing: 1.1)),
                    ]), style: display(18, m.text, weight: FontWeight.w800)),
                  ),
                  Text('$dn / ${doses.length}', style: display(18, state == 'done' ? m.mint : state == 'missed' ? m.saffronInk : m.muted, weight: FontWeight.w800)),
                ]),
              ),
              if (state != 'done' && !locked && slot != 'unclear')
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: state == 'next'
                      ? FilledButton(onPressed: onAll, child: Text(doses.length - dn > 1 ? 'Mark all ${doses.length - dn} as taken' : T('Mark as taken')))
                      : OutlinedButton(
                          onPressed: onAll,
                          style: state == 'missed' ? OutlinedButton.styleFrom(foregroundColor: m.saffronInk, side: BorderSide(color: m.saffron, width: 1.5)) : null,
                          child: Text(doses.length - dn > 1 ? 'Mark all ${doses.length - dn} as taken' : T('Mark as taken')),
                        ),
                ),
              for (final d in doses) _DoseTile(d: d, taken: ticks['${d['id']}'], locked: locked, next: state == 'next', missed: state == 'missed', onTick: onTick),
            ]),
          ),
        ),
      ]),
    );
  }
}

class _Node extends StatelessWidget {
  final String state, text;
  final Color color;
  const _Node({required this.state, required this.color, required this.text});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final filled = state == 'done';
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: .6, end: 1),
      duration: const Duration(milliseconds: 450),
      curve: Curves.elasticOut,
      builder: (_, v, c) => Transform.scale(scale: v, child: c),
      child: Container(
        width: 48,
        height: 48,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: filled ? m.mint : state == 'missed' ? m.saffron.withValues(alpha: .14) : m.surface,
          border: Border.all(color: color, width: 2),
          boxShadow: state == 'next' ? [BoxShadow(color: m.saffron.withValues(alpha: .35), blurRadius: 14)] : null,
        ),
        child: filled
            ? const Icon(Icons.check_rounded, color: Color(0xFF052A23))
            : state == 'missed'
                ? Text('!', style: TextStyle(color: m.saffronInk, fontWeight: FontWeight.w900, fontSize: 20))
                : Text(text, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: state == 'next' ? m.saffronInk : m.muted)),
      ),
    );
  }
}

class _DoseTile extends StatelessWidget {
  final Map d;
  final dynamic taken;
  final bool locked, next, missed;
  final void Function(Map d, bool on) onTick;
  const _DoseTile({required this.d, required this.taken, required this.locked, required this.next, this.missed = false, required this.onTick});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final on = taken != null;
    final at = on ? DateTime.tryParse('$taken')?.toLocal() : null;
    final info = [d['dose'], d['instruction'], d['purpose']].where((x) => x != null && '$x'.isNotEmpty).join(' · ');
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: MCard(
        padding: const EdgeInsets.fromLTRB(8, 10, 16, 10),
        color: on ? Color.alphaBlend(m.mint.withValues(alpha: .08), m.surface) : null,
        border: next && !on ? m.saffron.withValues(alpha: .6) : null,
        onTap: locked ? null : () => onTick(d, !on),
        child: Row(children: [
          Checkbox(value: on, onChanged: locked ? null : (v) => onTick(d, v ?? false)),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(Data.doseName(d), style: TextStyle(fontWeight: FontWeight.w700, fontSize: 15, decoration: on ? TextDecoration.lineThrough : null, color: on ? m.muted : m.text)),
                if (info.isNotEmpty) Text(info, style: TextStyle(color: m.muted, fontSize: 13)),
                const SizedBox(height: 8),
                Wrap(spacing: 8, runSpacing: 8, children: [
                  _Pill(text: '🔎 ${Data.L('Where it says this', 'ഇത് എവിടെ പറയുന്നു')}', onTap: () => _whereItSays(context, Data.doseName(d))),
                  if (missed && !on) _Pill(text: Data.L('Missed it? What to do', 'വിട്ടുപോയോ? എന്ത് ചെയ്യണം'), dashed: true, onTap: () => showMissedHelp(context, d)),
                ]),
              ]),
            ),
          ),
          if (at != null) Text('✓ ${at.hour % 12 == 0 ? 12 : at.hour % 12}:${at.minute.toString().padLeft(2, '0')} ${at.hour < 12 ? 'am' : 'pm'}', style: TextStyle(color: m.mint, fontSize: 12, fontWeight: FontWeight.w700)),
        ]),
      ),
    );
  }
}


void _whereItSays(BuildContext context, String name) {
  final lines = Reports.whereItSays(name);
  final m = MX.of(context);
  showModalBottomSheet(
    context: context,
    showDragHandle: true,
    builder: (_) => Padding(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text('Where it says “$name”', style: display(19, m.text, weight: FontWeight.w700)),
        const SizedBox(height: 10),
        if (lines.isEmpty) Text('Not found word for word in your report. Check your paper report or ask your doctor.', style: TextStyle(color: m.muted)),
        for (final l in lines)
          Container(
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: m.surface2, borderRadius: BorderRadius.circular(14), border: Border(left: BorderSide(color: m.mint, width: 3))),
            child: Text(l, style: const TextStyle(height: 1.4)),
          ),
        const SizedBox(height: 4),
        Text('From your report, read by AI. Trust your paper report and your doctor first.', style: TextStyle(color: m.muted, fontSize: 12)),
      ]),
    ),
  );
}


/// "Last 7 days": a circle per day with the doses taken; tap to open that day (like the main app).
class _Week extends StatelessWidget {
  final String day;
  final void Function(String) onDay;
  const _Week({required this.day, required this.onDay});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final s = Data.schedule();
    if (s == null) return const SizedBox.shrink();
    final today = Data.dayKey(DateTime.now());
    final start = '${s['startDate'] ?? today}';
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      SectionTitle(Data.L('Last 7 days', 'കഴിഞ്ഞ 7 ദിവസം')),
      Row(children: [
        for (var i = 6; i >= 0; i--)
          Builder(builder: (_) {
            final k = Data.dayKeyShift(today, -i);
            final ds = Data.dosesForDay(s, k), t = Data.ticks(s, k);
            final due = ds.length, taken = ds.where((d) => t.containsKey('${d['id']}')).length;
            final before = k.compareTo(start) < 0;
            final full = due > 0 && taken >= due;
            final c = before || due == 0 ? m.muted : full ? m.mint : taken > 0 ? m.mint : m.line;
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
                      width: 38,
                      height: 38,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(shape: BoxShape.circle, color: full ? m.mint : null, border: Border.all(color: c, width: 2)),
                      child: Text(before ? '–' : '$taken/$due', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: full ? const Color(0xFF052A23) : m.text)),
                    ),
                  ]),
                ),
              ),
            );
          }),
      ]),
    ]);
  }
}


/// Small round button under a dose (main app: "Where it says this", dashed "Missed it? What to do").
class _Pill extends StatelessWidget {
  final String text;
  final bool dashed;
  final VoidCallback onTap;
  const _Pill({required this.text, required this.onTap, this.dashed = false});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final c = dashed ? m.saffronInk : m.text;
    final body = Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
      child: Text(text, style: TextStyle(color: c, fontSize: 12.5, fontWeight: dashed ? FontWeight.w700 : FontWeight.w600)),
    );
    return GestureDetector(
      onTap: onTap,
      behavior: HitTestBehavior.opaque,
      child: dashed
          ? CustomPaint(painter: _Dash(m.saffron), child: body)
          : DecoratedBox(decoration: BoxDecoration(color: m.surface2, borderRadius: BorderRadius.circular(99), border: Border.all(color: m.line)), child: body),
    );
  }
}

class _Dash extends CustomPainter {
  final Color color;
  _Dash(this.color);
  @override
  void paint(Canvas canvas, Size s) {
    final r = RRect.fromRectAndRadius(Offset.zero & s, Radius.circular(s.height / 2)).deflate(.5);
    final p = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1;
    for (final mt in (Path()..addRRect(r)).computeMetrics()) {
      for (double d = 0; d < mt.length; d += 7) {
        canvas.drawPath(mt.extractPath(d, d + 4), p);
      }
    }
  }

  @override
  bool shouldRepaint(_Dash o) => o.color != color;
}
