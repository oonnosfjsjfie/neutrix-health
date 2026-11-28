import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'theme.dart';

/// Emma's glowing, breathing orb.
class Orb extends StatefulWidget {
  final double size;
  final bool fast;
  final Widget? child;
  const Orb({super.key, this.size = 58, this.fast = false, this.child});
  @override
  State<Orb> createState() => _OrbState();
}

class _OrbState extends State<Orb> with SingleTickerProviderStateMixin {
  late final AnimationController c = AnimationController(vsync: this, duration: Duration(milliseconds: widget.fast ? 1000 : 3000))..repeat(reverse: true);
  @override
  void dispose() {
    c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduce = MediaQuery.of(context).disableAnimations;
    return AnimatedBuilder(
      animation: c,
      builder: (_, child) {
        final t = reduce ? 0.0 : Curves.easeInOut.transform(c.value);
        return Transform.scale(
          scale: 1 + .05 * t,
          child: Container(
            width: widget.size,
            height: widget.size,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: const RadialGradient(center: Alignment(-.3, -.4), colors: [Color(0xFFD4FFF5), Color(0xFF4FE0C1), Color(0xFF138A76), Color(0xFF0A4B44)], stops: [0, .4, .72, 1]),
              boxShadow: [BoxShadow(color: const Color(0xFF4FE0C1).withValues(alpha: .35 + .25 * t), blurRadius: widget.size * (.4 + .2 * t), spreadRadius: 2 * t)],
            ),
            child: child,
          ),
        );
      },
      child: widget.child,
    );
  }
}

/// Card used across the app.
class MCard extends StatelessWidget {
  final Widget child;
  final EdgeInsets padding;
  final Color? border, color;
  final VoidCallback? onTap;
  const MCard({super.key, required this.child, this.padding = const EdgeInsets.all(18), this.border, this.color, this.onTap});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return Material(
      color: color ?? m.surface,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24), side: BorderSide(color: border ?? m.line)),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap == null ? null : () { HapticFeedback.selectionClick(); onTap!(); },
        child: Padding(padding: padding, child: child),
      ),
    );
  }
}

/// Small coloured alert chip (red / amber / ok).
class AlertChip extends StatelessWidget {
  final String level, title, sub;
  final VoidCallback? onTap;
  const AlertChip({super.key, required this.level, required this.title, required this.sub, this.onTap});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final c = level == 'red' ? m.coral : level == 'amber' ? m.saffronInk : m.mint;
    final border = level == 'amber' ? m.saffron : c;
    return Material(
      color: border.withValues(alpha: .12),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: border.withValues(alpha: .55))),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, style: TextStyle(color: c, fontWeight: FontWeight.w700, fontSize: 13.5), maxLines: 1, overflow: TextOverflow.ellipsis),
            Text(sub, style: TextStyle(color: c.withValues(alpha: .9), fontSize: 12.5), maxLines: 1, overflow: TextOverflow.ellipsis),
          ]),
        ),
      ),
    );
  }
}

/// Doses ring with a count-up number.
class DoseRing extends StatelessWidget {
  final int done, total;
  final double size;
  const DoseRing({super.key, required this.done, required this.total, this.size = 108});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final frac = total == 0 ? 0.0 : done / total;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: frac),
      duration: const Duration(milliseconds: 1200),
      curve: Curves.easeOutCubic,
      builder: (_, v, __) => SizedBox(
        width: size,
        height: size,
        child: CustomPaint(
          painter: _RingPainter(v, m.surface2, m.mint),
          child: Center(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              Text('${(v * total).round()}/$total', style: display(28, m.text)),
              const SizedBox(height: 2),
              Text('doses today', style: TextStyle(fontSize: 11, color: m.muted)),
            ]),
          ),
        ),
      ),
    );
  }
}

class _RingPainter extends CustomPainter {
  final double v;
  final Color bg, fg;
  _RingPainter(this.v, this.bg, this.fg);
  @override
  void paint(Canvas canvas, Size s) {
    final r = s.width / 2 - 6;
    final c = Offset(s.width / 2, s.height / 2);
    final p = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 10
      ..strokeCap = StrokeCap.round;
    canvas.drawCircle(c, r, p..color = bg);
    if (v > 0) canvas.drawArc(Rect.fromCircle(center: c, radius: r), -math.pi / 2, 2 * math.pi * v, false, p..color = fg);
  }

  @override
  bool shouldRepaint(_RingPainter o) => o.v != v || o.fg != fg;
}

/// Section heading.
class SectionTitle extends StatelessWidget {
  final String text;
  final String? action;
  final VoidCallback? onAction;
  const SectionTitle(this.text, {super.key, this.action, this.onAction});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return Padding(
      padding: const EdgeInsets.fromLTRB(2, 28, 2, 12),
      child: Row(children: [
        Expanded(child: Text(text, style: display(19, m.text, weight: FontWeight.w700))),
        if (action != null) TextButton(onPressed: onAction, child: Text(action!, style: TextStyle(color: m.mint))),
      ]),
    );
  }
}

/// Fade + rise when a screen opens (staggered by index).
class Rise extends StatelessWidget {
  final int index;
  final Widget child;
  const Rise({super.key, required this.index, required this.child});
  @override
  Widget build(BuildContext context) {
    if (MediaQuery.of(context).disableAnimations) return child;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: Duration(milliseconds: 450 + 60 * index),
      curve: Curves.easeOutCubic,
      builder: (_, v, c) => Opacity(opacity: v, child: Transform.translate(offset: Offset(0, 14 * (1 - v)), child: c)),
      child: child,
    );
  }
}

void toast(BuildContext context, String text) {
  ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text), behavior: SnackBarBehavior.floating));
}
