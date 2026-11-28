// Opening animation: orb grows with rings, the name rises, then it fades into the app.
import 'package:flutter/material.dart';

import '../ui/theme.dart';
import '../ui/widgets.dart';

class IntroGate extends StatefulWidget {
  final Widget child;
  const IntroGate({super.key, required this.child});
  @override
  State<IntroGate> createState() => _IntroGateState();
}

class _IntroGateState extends State<IntroGate> with SingleTickerProviderStateMixin {
  late final AnimationController c = AnimationController(vsync: this, duration: const Duration(milliseconds: 2000))..forward();
  bool done = false;

  @override
  void initState() {
    super.initState();
    c.addStatusListener((s) {
      if (s == AnimationStatus.completed) setState(() => done = true);
    });
  }

  @override
  void dispose() {
    c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (done || MediaQuery.of(context).disableAnimations) return widget.child;
    return Stack(children: [
      widget.child,
      AnimatedBuilder(
        animation: c,
        builder: (_, __) {
          final v = c.value;
          final out = v < .75 ? 0.0 : (v - .75) / .25;
          final orb = Curves.elasticOut.transform((v / .4).clamp(0.0, 1.0).toDouble());
          final ring = (v / .7).clamp(0.0, 1.0).toDouble();
          final name = Curves.easeOut.transform(((v - .2) / .3).clamp(0.0, 1.0).toDouble());
          return IgnorePointer(
            ignoring: out > 0,
            child: Opacity(
              opacity: 1 - out,
              child: Transform.scale(
                scale: 1 + .08 * out,
                child: Material(type: MaterialType.transparency, child: Container(
                  decoration: const BoxDecoration(gradient: RadialGradient(center: Alignment(0, -.15), radius: 1.1, colors: [Color(0xFF0F3A3A), Color(0xFF071417)])),
                  child: Center(
                    child: Column(mainAxisSize: MainAxisSize.min, children: [
                      SizedBox(
                        width: 220, height: 220,
                        child: Stack(alignment: Alignment.center, children: [
                          for (final d in [0.0, .3])
                            Opacity(
                              opacity: (1 - (ring - d).clamp(0.0, 1.0).toDouble()) * .8,
                              child: Container(
                                width: 96 + 120 * (ring - d).clamp(0.0, 1.0).toDouble(),
                                height: 96 + 120 * (ring - d).clamp(0.0, 1.0).toDouble(),
                                decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: d == 0 ? const Color(0xFF4FE0C1) : const Color(0xFFFFB547), width: 2)),
                              ),
                            ),
                          Transform.scale(scale: orb, child: const Orb(size: 96, child: Icon(Icons.auto_awesome, color: Color(0xFF052A23), size: 38))),
                        ]),
                      ),
                      Opacity(
                        opacity: name,
                        child: Transform.translate(
                          offset: Offset(0, 14 * (1 - name)),
                          child: Column(children: [
                            Text('Neutrix', style: display(36, const Color(0xFFEAF6F4))),
                            const SizedBox(height: 8),
                            const Text.rich(TextSpan(children: [
                              TextSpan(text: 'Your recovery, '),
                              TextSpan(text: 'every day', style: TextStyle(color: Color(0xFFFFB547), fontWeight: FontWeight.w700)),
                            ]), style: TextStyle(color: Color(0xFF8FB3B0), fontSize: 14)),
                          ]),
                        ),
                      ),
                    ]),
                  ),
                )),
              ),
            ),
          );
        },
      ),
    ]);
  }
}
