// Elder mode's home: "My day". Big and calm: a greeting with today's progress, one big "I need help", call family,
// talk to Emma, read it to me (in the language picked; never changes it), then today's medicines by time of day with
// one big "I took it" button each. "Show the full home" goes to the normal home for this visit.
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/data.dart';
import '../core/kv.dart';
import '../core/safety.dart';
import '../core/tr.dart';
import '../core/voice.dart';
import '../ui/theme.dart';
import 'distress.dart';
import 'shell.dart';

class ElderHome extends StatefulWidget {
  const ElderHome({super.key});
  static final showFull = ValueNotifier<bool>(false);          // "Show the full home" (until the app restarts)
  @override
  State<ElderHome> createState() => _ElderHomeState();
}

class _ElderHomeState extends State<ElderHome> {
  bool _reading = false;

  static const _slots = [
    ('morning', '🌅', 'Morning', 'രാവിലെ', 8),
    ('afternoon', '☀️', 'Afternoon', 'ഉച്ചയ്ക്ക്', 13),
    ('evening', '🌇', 'Evening', 'വൈകുന്നേരം', 18),
    ('night', '🌙', 'Night', 'രാത്രി', 21),
  ];

  String _phone() {
    final p = Data.profile();
    for (final k in ['caregiverPhone', 'trustedPhone']) {
      final v = '${p[k] ?? ''}';
      if (v != 'Not provided' && v.replaceAll(RegExp(r'\D'), '').length >= 6) return v.replaceAll(RegExp(r'[^\d+]'), '');
    }
    return '';
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return ListenableBuilder(
      listenable: KV.i,
      builder: (context, _) {
        final now = DateTime.now(), h = now.hour, today = Data.dayKey(now);
        final s = Data.schedule();
        final doses = s == null ? <Map<String, dynamic>>[] : Data.dosesForDay(s, today);
        final ticks = s == null ? <String, dynamic>{} : Data.ticks(s, today);
        final done = doses.where((d) => ticks.containsKey('${d['id']}')).length;
        final name = Data.firstName();
        final part = h < 5 ? tl('Good night', 'ശുഭരാത്രി') : h < 12 ? tl('Good morning', 'സുപ്രഭാതം') : h < 17 ? tl('Good afternoon', 'ശുഭ ഉച്ച') : tl('Good evening', 'ശുഭ സന്ധ്യ');
        final status = doses.isEmpty
            ? tl('No medicines planned for today', 'ഇന്ന് മരുന്നുകളില്ല')
            : done == doses.length
                ? tl('All medicines taken today. Well done!', 'ഇന്നത്തെ മരുന്നുകളെല്ലാം കഴിച്ചു. നന്നായി!')
                : '${tl('Medicines taken', 'കഴിച്ച മരുന്നുകൾ')}: $done / ${doses.length}';
        final groups = [
          for (final sl in _slots)
            (sl, doses.where((d) => (d['slot'] ?? 'morning') == sl.$1 || (sl.$1 == 'morning' && !['morning', 'afternoon', 'evening', 'night'].contains(d['slot']))).toList())
        ].where((g) => g.$2.isNotEmpty).toList();
        final phone = _phone();

        String spoken() {
          final b = StringBuffer('$part${name.isEmpty ? '' : ', $name'}. $status. ');
          for (final g in groups) {
            final left = g.$2.where((d) => !ticks.containsKey('${d['id']}')).map((d) => Data.shortName(d)).toList();
            b.write('${Data.malayalam ? g.$1.$4 : tl(g.$1.$3, g.$1.$4)}: ${left.isEmpty ? tl('done', 'കഴിച്ചു') : left.join(', ')}. ');
          }
          return b.toString();
        }

        Widget big(String emoji, String label, List<Color> colors, VoidCallback onTap, {bool wide = false}) => Material(
              color: Colors.transparent,
              child: InkWell(
                borderRadius: BorderRadius.circular(26),
                onTap: () { HapticFeedback.mediumImpact(); onTap(); },
                child: Ink(
                  height: wide ? 96 : null,
                  decoration: BoxDecoration(gradient: LinearGradient(colors: colors), borderRadius: BorderRadius.circular(26),
                      boxShadow: [BoxShadow(color: colors.last.withValues(alpha: .35), blurRadius: 18, offset: const Offset(0, 8))]),
                  child: Center(
                    child: wide
                        ? Row(mainAxisSize: MainAxisSize.min, children: [Text(emoji, style: const TextStyle(fontSize: 38)), const SizedBox(width: 14),
                            Flexible(child: Text(label, style: const TextStyle(color: Colors.white, fontSize: 24, fontWeight: FontWeight.w900)))])
                        : Padding(
                            padding: const EdgeInsets.all(10),
                            child: Column(mainAxisSize: MainAxisSize.min, children: [
                              Text(emoji, style: const TextStyle(fontSize: 36)),
                              const SizedBox(height: 6),
                              Text(label, textAlign: TextAlign.center, maxLines: 2, style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800, height: 1.15)),
                            ]),
                          ),
                  ),
                ),
              ),
            );

        return ListView(padding: const EdgeInsets.fromLTRB(16, 22, 16, 150), children: [
          // hello
          Container(
            padding: const EdgeInsets.all(24),
            decoration: BoxDecoration(
              gradient: const LinearGradient(colors: [Color(0xFF0F766E), Color(0xFF4338CA)], begin: Alignment.topLeft, end: Alignment.bottomRight),
              borderRadius: BorderRadius.circular(30),
              boxShadow: [BoxShadow(color: const Color(0xFF4338CA).withValues(alpha: .3), blurRadius: 24, offset: const Offset(0, 10))],
            ),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('$part${name.isEmpty ? '' : ', $name'} 👋', style: const TextStyle(color: Colors.white, fontSize: 32, fontWeight: FontWeight.w900, height: 1.1)),
              const SizedBox(height: 8),
              Text(status, style: const TextStyle(color: Colors.white, fontSize: 18)),
              if (doses.isNotEmpty) ...[
                const SizedBox(height: 14),
                ClipRRect(
                  borderRadius: BorderRadius.circular(99),
                  child: LinearProgressIndicator(value: done / max(1, doses.length), minHeight: 12, color: const Color(0xFFFDE68A), backgroundColor: Colors.white24),
                ),
              ],
            ]),
          ),
          const SizedBox(height: 16),
          big('🆘', tl('I need help', 'എനിക്ക് സഹായം വേണം'), const [Color(0xFFEF4444), Color(0xFFB91C1C)], () => openDistress(context), wide: true),
          const SizedBox(height: 14),
          GridView.count(
            crossAxisCount: 3, shrinkWrap: true, physics: const NeverScrollableScrollPhysics(), crossAxisSpacing: 12, mainAxisSpacing: 12, childAspectRatio: .95,
            children: [
              big('📞', phone.isEmpty ? tl('Add family phone', 'കുടുംബ ഫോൺ ചേർക്കുക') : tl('Call my family', 'കുടുംബത്തെ വിളിക്കുക'), const [Color(0xFF16A34A), Color(0xFF15803D)],
                  () => phone.isEmpty ? null : launchUrl(Uri.parse('tel:$phone'))),
              big('🎙️', tl('Talk to Emma', 'എമ്മയോട് സംസാരിക്കുക'), const [Color(0xFF6366F1), Color(0xFF7C3AED)], () => Shell.emma(context)),
              big(_reading ? '⏹️' : '🔊', _reading ? tl('Stop', 'നിർത്തുക') : tl('Read it to me', 'വായിച്ചു കേൾപ്പിക്കുക'), const [Color(0xFF0EA5E9), Color(0xFF0369A1)], () async {
                if (_reading) { await Voice.stop(); setState(() => _reading = false); return; }
                setState(() => _reading = true);
                await Voice.sayAndWait(spoken(), lang: Tr.speech[Tr.current] ?? 'en-IN');
                if (mounted) setState(() => _reading = false);
              }),
            ],
          ),
          const SizedBox(height: 18),
          if (groups.isEmpty)
            Container(
              padding: const EdgeInsets.all(24),
              decoration: BoxDecoration(borderRadius: BorderRadius.circular(26), border: Border.all(color: m.line, width: 2)),
              child: Text('💊 ${tl('No medicines for today. Add your discharge papers in Reports to get your plan.', 'ഇന്ന് മരുന്നുകളില്ല.')}', textAlign: TextAlign.center, style: const TextStyle(fontSize: 18)),
            ),
          for (final g in groups) ...[
            Builder(builder: (_) {
              final left = g.$2.where((d) => !ticks.containsKey('${d['id']}')).toList();
              final late = left.isNotEmpty && h >= g.$1.$5 + 3;
              final isDone = left.isEmpty;
              return Container(
                margin: const EdgeInsets.only(bottom: 14),
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(
                  color: isDone ? const Color(0xFF22C55E).withValues(alpha: .1) : m.surface,
                  borderRadius: BorderRadius.circular(26),
                  border: Border.all(color: isDone ? const Color(0xFF22C55E) : late ? m.saffron : m.line, width: 2),
                ),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  Row(children: [
                    Text(g.$1.$2, style: const TextStyle(fontSize: 26)),
                    const SizedBox(width: 10),
                    Expanded(child: Text(Data.malayalam ? g.$1.$4 : tl(g.$1.$3, g.$1.$4), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900))),
                    if (isDone) const Text('✅', style: TextStyle(fontSize: 24)),
                  ]),
                  const SizedBox(height: 6),
                  for (final d in g.$2)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 6),
                      child: Text(Data.shortName(d),
                          style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, decoration: ticks.containsKey('${d['id']}') ? TextDecoration.lineThrough : null,
                              color: ticks.containsKey('${d['id']}') ? m.muted : m.text)),
                    ),
                  if (!isDone) ...[
                    const SizedBox(height: 10),
                    SizedBox(
                      height: 64,
                      child: FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: const Color(0xFF0F766E), foregroundColor: Colors.white, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20))),
                        onPressed: () {
                          HapticFeedback.heavyImpact();
                          final t = Map<String, dynamic>.from(ticks);
                          final at = DateTime.now().toUtc().toIso8601String();
                          for (final d in left) { t['${d['id']}'] = at; }
                          Data.setTicks(today, t);
                        },
                        child: Text('✓ ${left.length > 1 ? '${tl('I took all', 'എല്ലാം കഴിച്ചു')} ${left.length}' : tl('I took it', 'ഞാൻ കഴിച്ചു')}',
                            style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900)),
                      ),
                    ),
                  ],
                ]),
              );
            }),
          ],
          const SizedBox(height: 8),
          Center(
            child: TextButton(
              onPressed: () => ElderHome.showFull.value = true,
              child: Text(tl('Show the full home', 'മുഴുവൻ ഹോം കാണുക'), style: TextStyle(fontSize: 16, color: m.muted, decoration: TextDecoration.underline)),
            ),
          ),
        ]);
      },
    );
  }
}
