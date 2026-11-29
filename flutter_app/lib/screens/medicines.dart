// Today's medicines as a timeline: done / missed / next, tick each dose or a whole time of day.
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'care.dart';
import '../core/data.dart';
import '../core/kv.dart';
import '../core/reports.dart';
import '../ui/ml.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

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
              Text(T('Medicines'), style: display(32, m.text)),
              const SizedBox(height: 16),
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
            Text('${isToday ? T('Today') : _label(day)} · $done of $total taken', style: TextStyle(color: m.muted, fontSize: 13)),
            const SizedBox(height: 4),
            Row(children: [
              Expanded(child: Text(T('Medicines'), style: display(32, m.text))),
              IconButton.outlined(onPressed: () => setState(() => day = Data.dayKeyShift(day, -1)), icon: Icon(Icons.chevron_left), tooltip: T('Previous day')),
              const SizedBox(width: 6),
              IconButton.outlined(onPressed: () => setState(() => day = Data.dayKeyShift(day, 1)), icon: Icon(Icons.chevron_right), tooltip: T('Next day')),
            ]),
            if (!isToday) TextButton(onPressed: () => setState(() => day = today), child: Text(T('Back to today'), style: TextStyle(color: m.mint))),
            const SizedBox(height: 10),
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
            const SizedBox(height: 22),
            for (var n = 0; n < blocks.length; n++) Rise(index: n, child: blocks[n]),
          ]),
        );
      },
    );
  }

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
    final label = slot == 'unclear' ? T('When needed') : '${kSlots[slot]![1]} · ${kSlots[slot]![3]}';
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
                  Expanded(child: Text(label + (state == 'next' ? '  · NEXT' : ''), style: display(17, m.text, weight: FontWeight.w700))),
                  Text('$dn / ${doses.length}', style: TextStyle(color: state == 'done' ? m.mint : state == 'missed' ? m.saffronInk : m.muted, fontWeight: FontWeight.w700)),
                ]),
              ),
              if (state != 'done' && !locked && slot != 'unclear')
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: state == 'next'
                      ? FilledButton(onPressed: onAll, child: Text(doses.length - dn > 1 ? 'Mark all ${doses.length - dn} as taken' : T('Mark as taken')))
                      : OutlinedButton(onPressed: onAll, child: Text(doses.length - dn > 1 ? 'Mark all ${doses.length - dn} as taken' : T('Mark as taken'))),
                ),
              if (state == 'missed' && !locked)
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton.icon(
                    onPressed: () => showMissedHelp(context, doses.firstWhere((d) => !ticks.containsKey('${d['id']}'), orElse: () => doses.first)),
                    icon: const Icon(Icons.help_outline, size: 18),
                    label: Text(T('Missed a dose? What to do')),
                  ),
                ),
              for (final d in doses) _DoseTile(d: d, taken: ticks['${d['id']}'], locked: locked, next: state == 'next', onTick: onTick),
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
  final bool locked, next;
  final void Function(Map d, bool on) onTick;
  const _DoseTile({required this.d, required this.taken, required this.locked, required this.next, required this.onTick});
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
                GestureDetector(
                  onTap: () => _whereItSays(context, Data.doseName(d)),
                  child: Padding(padding: const EdgeInsets.only(top: 6), child: Text('🔎 Where it says this', style: TextStyle(color: m.mint, fontSize: 13, fontWeight: FontWeight.w600))),
                ),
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
