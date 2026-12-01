// The same as the website's nx-recovery.js:
// 1. Daily healing check-in: pain 0-10, energy 1-5, appetite 1-5 -> Healing Score out of 100, last 7 days as bars.
//    Saved per issue in "neutrixHealing" { days: { 'YYYY-MM-DD': { p, e, a, s, at } } } (same data as the website).
// 2. Focus mode: blurs Home and shows ONE thing to do now (the next dose -> today's check-in -> rest).
import 'dart:ui' show ImageFilter;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/data.dart';
import '../core/family.dart';
import '../core/kv.dart';
import '../ui/theme.dart';
import 'shell.dart';

class Heal {
  Heal._();
  static int score(int p, int e, int a) => ((10 - p) / 10 * 40 + (e - 1) / 4 * 30 + (a - 1) / 4 * 30).round();
  static Map<String, dynamic> _all() {
    final v = Data.get('neutrixHealing');
    return v is Map && v['days'] is Map ? Map<String, dynamic>.from(v['days'] as Map) : <String, dynamic>{};
  }

  static Map? today() {
    final t = _all()[Data.dayKey(DateTime.now())];
    return t is Map ? t : null;
  }

  static List<int> week() {
    final d = _all(), now = DateTime.now();
    return [for (var i = 6; i >= 0; i--) (d[Data.dayKey(now.subtract(Duration(days: i)))] is Map ? ((d[Data.dayKey(now.subtract(Duration(days: i)))] as Map)['s'] as num).toInt() : -1)];
  }

  static void save(int p, int e, int a) {
    final d = _all();
    d[Data.dayKey(DateTime.now())] = {'p': p, 'e': e, 'a': a, 's': score(p, e, a), 'at': DateTime.now().toIso8601String()};
    final keys = d.keys.toList()..sort();
    for (final k in keys.take((keys.length - 60).clamp(0, keys.length))) {
      d.remove(k);
    }
    Data.put('neutrixHealing', {'days': d});
    Family.update();
  }

  static (Color, String) band(int s) {
    if (s >= 75) return (const Color(0xFF10B981), Data.L('Healing well', 'നന്നായി ഭേദമാകുന്നു'));
    if (s >= 50) return (const Color(0xFF3B82F6), Data.L('Getting there', 'മെച്ചപ്പെടുന്നു'));
    if (s >= 30) return (const Color(0xFFF59E0B), Data.L('A hard day', 'ബുദ്ധിമുട്ടുള്ള ദിവസം'));
    return (const Color(0xFFEF4444), Data.L('Not a good day', 'നല്ല ദിവസമല്ല'));
  }

  static int? trend() {
    final w = week().where((x) => x >= 0).toList();
    if (w.length < 4) return null;
    double avg(List<int> a) => a.reduce((x, y) => x + y) / a.length;
    final h = w.length ~/ 2;
    return (avg(w.sublist(h)) - avg(w.sublist(0, h))).round();
  }
}

String _face(int n, int max, {bool inv = false}) {
  final r = inv ? 1 - n / max : (n - 1) / (max - 1);
  return r >= .75 ? '😀' : r >= .5 ? '🙂' : r >= .25 ? '😐' : '😣';
}

/// Three sliders (used on Home and in Focus mode).
class HealSliders extends StatefulWidget {
  final void Function(int p, int e, int a) onSave;
  final String saveLabel;
  const HealSliders({super.key, required this.onSave, required this.saveLabel});
  @override
  State<HealSliders> createState() => _HealSlidersState();
}

class _HealSlidersState extends State<HealSliders> {
  late int p = (Heal.today()?['p'] as num?)?.toInt() ?? 3, e = (Heal.today()?['e'] as num?)?.toInt() ?? 3, a = (Heal.today()?['a'] as num?)?.toInt() ?? 3;

  Widget row(String label, int v, int min, int max, String face, String lo, String hi, ValueChanged<int> on) {
    final m = MX.of(context);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(children: [
        Text(label, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
        const Spacer(),
        Text('$v/$max $face', style: TextStyle(color: m.muted, fontWeight: FontWeight.w600)),
      ]),
      Semantics(
        label: label,
        child: Slider(value: v.toDouble(), min: min.toDouble(), max: max.toDouble(), divisions: max - min, activeColor: const Color(0xFF10B981), label: '$v', onChanged: (x) => setState(() => on(x.round()))),
      ),
      Row(children: [Text(lo, style: TextStyle(color: m.muted, fontSize: 11.5)), const Spacer(), Text(hi, style: TextStyle(color: m.muted, fontSize: 11.5))]),
      const SizedBox(height: 6),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      row(Data.L('Pain', 'വേദന'), p, 0, 10, _face(p, 10, inv: true), Data.L('None', 'ഇല്ല'), Data.L('Worst', 'ഏറ്റവും കൂടുതൽ'), (x) => p = x),
      row(Data.L('Energy', 'ഊർജം'), e, 1, 5, _face(e, 5), Data.L('Very tired', 'വളരെ ക്ഷീണം'), Data.L('Full', 'നിറയെ'), (x) => e = x),
      row(Data.L('Appetite', 'വിശപ്പ്'), a, 1, 5, _face(a, 5), Data.L('Not eating', 'കഴിക്കുന്നില്ല'), Data.L('Normal', 'സാധാരണ'), (x) => a = x),
      const SizedBox(height: 4),
      Row(children: [
        Container(
          width: 52, height: 52, alignment: Alignment.center,
          decoration: BoxDecoration(shape: BoxShape.circle, color: Heal.band(Heal.score(p, e, a)).$1.withValues(alpha: .15)),
          child: Text('${Heal.score(p, e, a)}', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 18, color: Heal.band(Heal.score(p, e, a)).$1)),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: SizedBox(
            height: 50,
            child: FilledButton(
              style: FilledButton.styleFrom(backgroundColor: const Color(0xFF10B981)),
              onPressed: () {
                HapticFeedback.lightImpact();
                widget.onSave(p, e, a);
              },
              child: Text(widget.saveLabel, style: const TextStyle(fontWeight: FontWeight.w800)),
            ),
          ),
        ),
      ]),
    ]);
  }
}

/// The Home card: check in, or today's score with the last 7 days.
class HealCard extends StatefulWidget {
  const HealCard({super.key});
  @override
  State<HealCard> createState() => _HealCardState();
}

class _HealCardState extends State<HealCard> {
  bool editing = false;
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final t = Heal.today();
    Widget box(Widget child) => Container(
          padding: const EdgeInsets.fromLTRB(18, 16, 18, 14),
          decoration: BoxDecoration(color: m.surface, borderRadius: BorderRadius.circular(24), border: Border.all(color: m.line)),
          child: child,
        );
    if (t == null || editing) {
      return box(Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(Data.L('How are you today?', 'ഇന്ന് എങ്ങനെയുണ്ട്?'), style: display(19, m.text)),
        Text(Data.L('1-minute check-in · your Healing Score', '1 മിനിറ്റ് · നിങ്ങളുടെ ഹീലിങ് സ്കോർ'), style: TextStyle(color: m.muted, fontSize: 13)),
        const SizedBox(height: 10),
        HealSliders(saveLabel: Data.L('Save today', 'സേവ് ചെയ്യുക'), onSave: (p, e, a) {
          Heal.save(p, e, a);
          setState(() => editing = false);
        }),
        if (t != null) TextButton(onPressed: () => setState(() => editing = false), child: Text(Data.L('Cancel', 'റദ്ദാക്കുക'))),
      ]));
    }
    final s = (t['s'] as num).toInt(), pain = (t['p'] as num).toInt();
    final (c, label) = Heal.band(s);
    final w = Heal.week(), tr = Heal.trend();
    const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    final now = DateTime.now();
    return box(Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(children: [
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(Data.L('Healing Score', 'ഹീലിങ് സ്കോർ'), style: display(19, m.text)),
            Text(Data.L('Pain ${t['p']}/10 · Energy ${t['e']}/5 · Appetite ${t['a']}/5', 'വേദന ${t['p']}/10 · ഊർജം ${t['e']}/5 · വിശപ്പ് ${t['a']}/5'), style: TextStyle(color: m.muted, fontSize: 13)),
          ]),
        ),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          decoration: BoxDecoration(color: c.withValues(alpha: .14), borderRadius: BorderRadius.circular(16)),
          child: Column(children: [
            Text('$s', style: TextStyle(fontSize: 28, fontWeight: FontWeight.w800, color: c, height: 1)),
            Text(label, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: c)),
          ]),
        ),
      ]),
      if (pain >= 8) ...[
        const SizedBox(height: 10),
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(borderRadius: BorderRadius.circular(14), border: Border.all(color: const Color(0xFFDC2626), width: 2), color: const Color(0x12DC2626)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('⚠️ ${Data.L('Very strong pain', 'വളരെ കഠിനമായ വേദന')}', style: const TextStyle(fontWeight: FontWeight.w800)),
            const SizedBox(height: 4),
            Text(Data.L('Pain this bad after surgery is not normal. Call your doctor now. If you also have fever, bleeding, chest pain or trouble breathing, call 108.',
                'ശസ്ത്രക്രിയയ്ക്ക് ശേഷം ഇത്ര വേദന സാധാരണമല്ല. ഇപ്പോൾ ഡോക്ടറെ വിളിക്കുക. പനി, രക്തസ്രാവം, നെഞ്ചുവേദന, ശ്വാസതടസ്സം ഉണ്ടെങ്കിൽ 108 വിളിക്കുക.'), style: const TextStyle(fontSize: 13.5)),
            const SizedBox(height: 8),
            FilledButton.icon(style: FilledButton.styleFrom(backgroundColor: const Color(0xFFDC2626)), onPressed: () => launchUrl(Uri.parse('tel:108')), icon: const Icon(Icons.call), label: const Text('108')),
          ]),
        ),
      ],
      const SizedBox(height: 12),
      SizedBox(
        height: 110,
        child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
          for (var i = 0; i < 7; i++)
            Expanded(
              child: Column(mainAxisAlignment: MainAxisAlignment.end, children: [
                Text(w[i] < 0 ? '·' : '${w[i]}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                const SizedBox(height: 3),
                Container(
                  width: 24,
                  height: w[i] < 0 ? 4 : (w[i].clamp(8, 100) * .62).toDouble(),
                  decoration: BoxDecoration(color: w[i] < 0 ? m.line : Heal.band(w[i]).$1, borderRadius: const BorderRadius.vertical(top: Radius.circular(7), bottom: Radius.circular(3))),
                ),
                const SizedBox(height: 3),
                Text(days[now.subtract(Duration(days: 6 - i)).weekday - 1], style: TextStyle(fontSize: 11, color: m.muted)),
              ]),
            ),
        ]),
      ),
      const SizedBox(height: 8),
      Row(children: [
        Expanded(
          child: Text(
            tr == null
                ? Data.L('Check in every day to see your trend.', 'ട്രെൻഡ് കാണാൻ ദിവസവും ചെക്ക്-ഇൻ ചെയ്യുക.')
                : tr >= 5
                    ? Data.L('Up $tr points this week. Keep going!', 'ഈ ആഴ്ച $tr പോയിന്റ് കൂടി. തുടരൂ!')
                    : tr <= -5
                        ? Data.L('Down ${-tr} points. Tell your doctor if it keeps falling.', '${-tr} പോയിന്റ് കുറഞ്ഞു. തുടർന്നാൽ ഡോക്ടറോട് പറയുക.')
                        : Data.L('Steady this week.', 'ഈ ആഴ്ച സ്ഥിരം.'),
            style: TextStyle(color: m.muted, fontSize: 13.5),
          ),
        ),
        OutlinedButton(onPressed: () => setState(() => editing = true), child: Text(Data.L('Change today', 'മാറ്റുക'))),
      ]),
    ]));
  }
}

// ---------- Focus mode ----------
class NxFocus {
  NxFocus._();
  static bool get on => KV.i.get('nxFocus') == '1';
  static void set(bool v) {
    HapticFeedback.selectionClick();
    KV.i.set('nxFocus', v ? '1' : '0');
  }
}

/// The 🎯 Focus button on Home.
class FocusButton extends StatelessWidget {
  const FocusButton({super.key});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return Semantics(
      button: true,
      label: Data.L('Focus mode', 'ഫോക്കസ് മോഡ്'),
      child: Material(
        color: NxFocus.on ? const Color(0xFF10B981) : m.surface,
        shape: StadiumBorder(side: BorderSide(color: NxFocus.on ? const Color(0xFF10B981) : m.line)),
        child: InkWell(
          customBorder: const StadiumBorder(),
          onTap: () => NxFocus.set(!NxFocus.on),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
            child: Text('🎯 ${Data.L('Focus', 'ഫോക്കസ്')}', style: TextStyle(fontWeight: FontWeight.w700, color: NxFocus.on ? Colors.white : m.text)),
          ),
        ),
      ),
    );
  }
}

/// Blurs Home and shows the one thing to do now.
class FocusLayer extends StatelessWidget {
  final Widget child;
  const FocusLayer({super.key, required this.child});

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: KV.i,
      builder: (context, _) {
        if (!NxFocus.on) return child;
        return Stack(fit: StackFit.expand, children: [
          IgnorePointer(child: ImageFiltered(imageFilter: ImageFilter.blur(sigmaX: 7, sigmaY: 7), child: Opacity(opacity: .5, child: child))),
          Center(child: SingleChildScrollView(padding: const EdgeInsets.fromLTRB(16, 16, 16, 120), child: _FocusCard())),
        ]);
      },
    );
  }
}

class _FocusCard extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final now = DateTime.now(), h = now.hour, today = Data.dayKey(now);
    final s = Data.schedule();
    final doses = s == null ? <Map<String, dynamic>>[] : Data.dosesForDay(s, today).where((d) => kSlots.containsKey(d['slot'])).toList();
    final ticks = s == null ? <String, dynamic>{} : Data.ticks(s, today);
    final left = doses.where((d) => !ticks.containsKey('${d['id']}')).toList()..sort((a, b) => (kSlots[a['slot']]![0] as int).compareTo(kSlots[b['slot']]![0] as int));
    final due = left.where((d) => h >= (kSlots[d['slot']]![0] as int) - 1).toList();
    Widget tag(String t, Color c) => Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
          decoration: BoxDecoration(color: c.withValues(alpha: .15), borderRadius: BorderRadius.circular(99)),
          child: Text(t.toUpperCase(), style: TextStyle(color: c, fontWeight: FontWeight.w800, fontSize: 12, letterSpacing: .5)),
        );
    final List<Widget> body;
    if (due.isNotEmpty) {
      final slot = due.first['slot'];
      final now2 = due.where((d) => d['slot'] == slot).toList();
      final late = h >= (kSlots[slot]![0] as int) + 3;
      body = [
        tag('${late ? Data.L('Missed', 'വിട്ടുപോയി') : Data.L('Now', 'ഇപ്പോൾ')} · ${kSlots[slot]![3]}', late ? const Color(0xFFB45309) : const Color(0xFF047857)),
        const SizedBox(height: 10),
        const Text('💊', style: TextStyle(fontSize: 54)),
        Text(Data.L('Take your medicine', 'മരുന്ന് കഴിക്കുക'), textAlign: TextAlign.center, style: display(26, m.text)),
        const SizedBox(height: 8),
        for (final d in now2)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 5),
            child: Column(children: [
              Text(Data.doseName(d), textAlign: TextAlign.center, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
              if (d['dose'] != null) Text('${d['dose']}', style: TextStyle(color: m.muted)),
            ]),
          ),
        if (late) Padding(padding: const EdgeInsets.only(top: 6), child: Text(Data.L('It is late. If you are not sure whether to take it now, open the schedule: it says what to do.', 'സമയം കഴിഞ്ഞു. ഉറപ്പില്ലെങ്കിൽ ഷെഡ്യൂൾ തുറക്കുക.'), textAlign: TextAlign.center, style: TextStyle(color: m.muted))),
        const SizedBox(height: 14),
        SizedBox(
          width: double.infinity,
          height: 60,
          child: FilledButton(
            style: FilledButton.styleFrom(backgroundColor: const Color(0xFF10B981), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18))),
            onPressed: () {
              HapticFeedback.mediumImpact();
              final t = Map<String, dynamic>.from(ticks);
              for (final d in now2) {
                t['${d['id']}'] = DateTime.now().toIso8601String();
              }
              Data.setTicks(today, t);
              Family.update();
            },
            child: Text('✓ ${Data.L('I took it', 'കഴിച്ചു')}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
          ),
        ),
        TextButton(onPressed: () => Shell.goTab(context, 1), child: Text(Data.L('Open schedule', 'ഷെഡ്യൂൾ തുറക്കുക'))),
      ];
    } else if (Heal.today() == null) {
      body = [
        tag(Data.L('Today', 'ഇന്ന്'), const Color(0xFF047857)),
        const SizedBox(height: 10),
        const Text('💗', style: TextStyle(fontSize: 54)),
        Text(Data.L('How are you today?', 'ഇന്ന് എങ്ങനെയുണ്ട്?'), textAlign: TextAlign.center, style: display(26, m.text)),
        const SizedBox(height: 10),
        HealSliders(saveLabel: Data.L('Save', 'സേവ് ചെയ്യുക'), onSave: (p, e, a) => Heal.save(p, e, a)),
      ];
    } else {
      final n = left.firstOrNull;
      body = [
        tag(Data.L('Rest period', 'വിശ്രമ സമയം'), const Color(0xFF047857)),
        const SizedBox(height: 10),
        const Text('🌙', style: TextStyle(fontSize: 54)),
        Text(Data.L('Nothing to do right now', 'ഇപ്പോൾ ഒന്നും ചെയ്യാനില്ല'), textAlign: TextAlign.center, style: display(26, m.text)),
        const SizedBox(height: 8),
        Text(
            n != null
                ? Data.L('Rest and drink some water. Next: ${Data.doseName(n)} at ${kSlots[n['slot']]![3]}.', 'വിശ്രമിക്കുക, കുറച്ച് വെള്ളം കുടിക്കുക. അടുത്തത്: ${Data.doseName(n)}, ${kSlots[n['slot']]![2]}.')
                : Data.L('Rest and drink some water. You are done for today.', 'വിശ്രമിക്കുക, കുറച്ച് വെള്ളം കുടിക്കുക. ഇന്നത്തേത് കഴിഞ്ഞു.'),
            textAlign: TextAlign.center,
            style: TextStyle(color: m.muted, fontSize: 15)),
      ];
    }
    return Container(
      constraints: const BoxConstraints(maxWidth: 440),
      padding: const EdgeInsets.fromLTRB(22, 24, 22, 10),
      decoration: BoxDecoration(color: m.surface, borderRadius: BorderRadius.circular(28), boxShadow: const [BoxShadow(color: Color(0x40000000), blurRadius: 60, offset: Offset(0, 24))]),
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        ...body,
        TextButton(onPressed: () => NxFocus.set(false), child: Text(Data.L('Show everything', 'എല്ലാം കാണിക്കുക'), style: TextStyle(color: m.muted, decoration: TextDecoration.underline))),
      ]),
    );
  }
}
