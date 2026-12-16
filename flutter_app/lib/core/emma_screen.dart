// Emma sees and uses the app's own native screens the way she uses the main app's pages: the screen's
// accessibility tree (the same thing a screen reader uses) gives every button, box, tick box and text on screen
// with where it is. She presses them (with a pointer moving there, like in the main app), types, ticks and scrolls.
import 'dart:async';
import 'dart:math' as math;
import 'dart:ui' show SemanticsAction, SemanticsFlag;

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/scheduler.dart';

class _Item {
  final int node;
  final String kind, label;
  final Rect rect;
  final bool checked;
  _Item(this.node, this.kind, this.label, this.rect, {this.checked = false});
}

class EmmaScreen {
  EmmaScreen._();
  static SemanticsHandle? _handle;
  static final Map<int, _Item> _items = {};
  static final List<(int node, Rect rect)> _scrollers = [];

  /// Emma's pointer: where it is (null = hidden).
  static final pointer = ValueNotifier<Offset?>(null);
  static Timer? _hide;

  static void on(bool yes) {
    if (yes) {
      _handle ??= SemanticsBinding.instance.ensureSemantics();
    } else {
      _handle?.dispose();
      _handle = null;
    }
  }

  static SemanticsOwner? get _owner {
    for (final v in RendererBinding.instance.renderViews) {
      final o = v.owner?.semanticsOwner;
      if (o != null) return o;
    }
    return null;
  }

  static double get _dpr => WidgetsBinding.instance.platformDispatcher.views.first.devicePixelRatio;
  static Size get _screen => WidgetsBinding.instance.platformDispatcher.views.first.physicalSize / _dpr;

  /// The screen now: title, visible text and the numbered list of things to use.
  static Future<Map<String, dynamic>> snapshot(String url) async {
    on(true);
    await SchedulerBinding.instance.endOfFrame;
    _items.clear();
    _scrollers.clear();
    final owner = _owner;
    final lines = <String>[], text = <String>[];
    String title = '';
    var id = 0;
    final screen = Offset.zero & _screen;
    void walk(SemanticsNode n, Matrix4 parent) {
      final m = n.transform == null ? parent : (parent.clone()..multiply(n.transform!));
      if (n.isInvisible) return;
      final d = n.getSemanticsData();
      if (d.hasFlag(SemanticsFlag.isHidden)) return;
      final r = MatrixUtils.transformRect(m, n.rect);
      final rect = Rect.fromLTRB(r.left / _dpr, r.top / _dpr, r.right / _dpr, r.bottom / _dpr);
      final label = [d.label, d.tooltip].where((x) => x.trim().isNotEmpty).join(' ').replaceAll(RegExp(r'\s+'), ' ').trim();
      final hint = d.hint.trim();
      final tap = d.hasAction(SemanticsAction.tap);
      String? kind;
      if (d.hasFlag(SemanticsFlag.isTextField)) {
        kind = 'input(text)';
      } else if (d.hasFlag(SemanticsFlag.hasCheckedState)) {
        kind = d.hasFlag(SemanticsFlag.isInMutuallyExclusiveGroup) ? 'radio' : 'checkbox';
      } else if (d.hasFlag(SemanticsFlag.hasToggledState)) {
        kind = 'switch';
      } else if (d.hasFlag(SemanticsFlag.isLink)) {
        kind = 'link';
      } else if (d.hasFlag(SemanticsFlag.isButton) || tap) {
        kind = 'button';
      }
      if (d.hasAction(SemanticsAction.scrollUp) || d.hasAction(SemanticsAction.scrollDown)) _scrollers.add((n.id, rect));
      if (d.hasFlag(SemanticsFlag.isHeader) && title.isEmpty && label.isNotEmpty && rect.top < 140) title = label;
      final onScreen = rect.overlaps(screen) && rect.width > 1 && rect.height > 1;
      if (kind != null && (label.isNotEmpty || hint.isNotEmpty || kind == 'input(text)') && id < 140) {
        id++;
        final name = (label.isNotEmpty ? label : hint).replaceAll('"', "'");
        final checked = d.hasFlag(SemanticsFlag.isChecked) || d.hasFlag(SemanticsFlag.isToggled);
        _items[id] = _Item(n.id, kind, name, rect, checked: checked);
        var line = '[$id] $kind "${name.length > 90 ? name.substring(0, 90) : name}"';
        if (kind == 'input(text)') line += ' value="${d.value.length > 60 ? d.value.substring(0, 60) : d.value}"';
        if (kind == 'checkbox' || kind == 'radio' || kind == 'switch') line += checked ? ' [checked]' : ' [not checked]';
        if (d.hasFlag(SemanticsFlag.hasEnabledState) && !d.hasFlag(SemanticsFlag.isEnabled)) line += ' (disabled)';
        if (d.hasFlag(SemanticsFlag.isSelected)) line += ' (current)';
        if (!onScreen) line += ' (off screen)';
        lines.add(line);
      } else if (label.isNotEmpty && onScreen) {
        text.add(label);
      }
      n.visitChildren((c) {
        if (!c.isMergedIntoParent) walk(c, m);
        return true;
      });
    }

    final root = owner?.rootSemanticsNode;
    if (root != null) walk(root, Matrix4.identity());
    final seen = <String>{};
    final body = text.where(seen.add).join('\n');
    return {
      'url': url,
      'title': title.isEmpty ? 'Neutrix app' : title,
      'text': body.length > 3000 ? body.substring(0, 3000) : body,
      'elements': lines,
      'scroll': '',
    };
  }

  static Future<void> _point(Rect r) async {
    _hide?.cancel();
    pointer.value = r.center;
    await Future.delayed(const Duration(milliseconds: 480));
    _hide = Timer(const Duration(milliseconds: 2500), () => pointer.value = null);
  }

  static Future<void> _settle() async {
    await Future.delayed(const Duration(milliseconds: 350));
    await SchedulerBinding.instance.endOfFrame;
  }

  static bool _act(int node, SemanticsAction a, [Object? args]) {
    final o = _owner;
    if (o == null) return false;
    o.performAction(node, a, args);
    return true;
  }

  /// Drag a finger across [area] (above Emma's bar at the bottom): up the screen shows what is further down.
  static int _dragId = 900;
  static Future<void> _drag(Rect area, bool towardsTop) async {
    final top = math.max(area.top + 40, _screen.height * .22), bottom = math.min(area.bottom - 40, _screen.height * .66);
    if (bottom - top < 80) return;
    final x = area.center.dx;
    final from = Offset(x, towardsTop ? top : bottom), to = Offset(x, towardsTop ? bottom : top);
    final id = ++_dragId;
    final g = GestureBinding.instance;
    var t = Duration(milliseconds: DateTime.now().millisecondsSinceEpoch % 100000000);
    g.handlePointerEvent(PointerAddedEvent(pointer: id, position: from, kind: PointerDeviceKind.touch, timeStamp: t));
    g.handlePointerEvent(PointerDownEvent(pointer: id, position: from, kind: PointerDeviceKind.touch, timeStamp: t));
    const steps = 14;
    var last = from;
    for (var i = 1; i <= steps; i++) {
      await Future.delayed(const Duration(milliseconds: 16));
      t += const Duration(milliseconds: 16);
      final p = Offset.lerp(from, to, i / steps)!;
      g.handlePointerEvent(PointerMoveEvent(pointer: id, position: p, delta: p - last, kind: PointerDeviceKind.touch, timeStamp: t));
      last = p;
    }
    // hold still a moment before lifting, so it moves by the drag only (no long fling)
    await Future.delayed(const Duration(milliseconds: 60));
    t += const Duration(milliseconds: 60);
    g.handlePointerEvent(PointerMoveEvent(pointer: id, position: to, kind: PointerDeviceKind.touch, timeStamp: t));
    g.handlePointerEvent(PointerUpEvent(pointer: id, position: to, kind: PointerDeviceKind.touch, timeStamp: t));
    g.handlePointerEvent(PointerRemovedEvent(pointer: id, position: to, kind: PointerDeviceKind.touch, timeStamp: t));
    await Future.delayed(const Duration(milliseconds: 220));
  }

  /// The main scrolling area on screen (the biggest one that scrolls up and down).
  static int? _mainScroller() {
    (int, Rect)? best;
    for (final s in _scrollers) {
      if (s.$2.height < 120) continue;
      if (best == null || s.$2.height * s.$2.width > best.$2.height * best.$2.width) best = s;
    }
    return best?.$1;
  }

  /// Emma's steps on this screen; returns what happened.
  static Future<String> run(List actions) async {
    final out = <String>[];
    for (final a in actions) {
      if (a is! Map) continue;
      final doo = '${a['do']}';
      final it = _items[int.tryParse('${a['id']}') ?? -1];
      final name = it == null ? '' : '[${a['id']}] "${it.label}"';
      if (['click', 'type', 'select', 'check', 'point'].contains(doo) && it == null) {
        out.add('$doo ${a['id']}: element not found');
        continue;
      }
      switch (doo) {
        case 'point':
          await _point(it!.rect);
          out.add('pointed at $name');
        case 'click':
        case 'select':
          await _point(it!.rect);
          _act(it.node, SemanticsAction.tap);
          await _settle();
          out.add(doo == 'select' ? 'opened $name (choose the option next)' : 'clicked $name');
        case 'check':
          {
            await _point(it!.rect);
            final want = a['on'] != false;
            if (want != it.checked) _act(it.node, SemanticsAction.tap);
            await _settle();
            out.add('${want ? 'ticked' : 'unticked'} $name');
          }
        case 'type':
          {
            await _point(it!.rect);
            final t = '${a['text'] ?? ''}';
            _act(it.node, SemanticsAction.tap);
            await Future.delayed(const Duration(milliseconds: 150));
            _act(it.node, SemanticsAction.setText, t);
            await _settle();
            out.add('typed "${t.length > 60 ? t.substring(0, 60) : t}" into $name');
          }
        case 'scroll':
          if (it != null) {
            _act(it.node, SemanticsAction.showOnScreen);
            await _settle();
            await _point(it.rect);
            out.add('scrolled to $name');
          } else {
            // A finger drag on the screen, like a person: works on every screen (lists, pages, web pages inside the app)
            final dir = '${a['dir'] ?? 'down'}';
            await snapshot('scroll');                           // the screen as it is now (it may have changed)
            final s = _mainScroller();
            Rect area = Offset.zero & _screen;
            if (s != null) for (final x in _scrollers) { if (x.$1 == s) area = x.$2.intersect(Offset.zero & _screen); }
            final times = dir == 'top' || dir == 'bottom' ? 8 : math.max(1, ((a['screens'] as num?) ?? 1).round());
            for (var i = 0; i < times; i++) {
              await _drag(area, dir == 'up' || dir == 'top');
            }
            await _settle();
            out.add('scrolled $dir');
          }
        default:
          out.add('$doo: done');
      }
    }
    return out.join('; ');
  }
}

/// Emma's pointer over the app (an arrow with her name), like the main app's.
class EmmaPointer extends StatelessWidget {
  const EmmaPointer({super.key});
  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<Offset?>(
      valueListenable: EmmaScreen.pointer,
      builder: (_, p, __) => AnimatedPositioned(
        duration: const Duration(milliseconds: 420),
        curve: const Cubic(.4, .1, .2, 1),
        left: (p?.dx ?? MediaQuery.of(context).size.width / 2) - 4,
        top: (p?.dy ?? MediaQuery.of(context).size.height / 2) - 2,
        child: IgnorePointer(
          child: AnimatedOpacity(
            opacity: p == null ? 0 : 1,
            duration: const Duration(milliseconds: 200),
            child: Stack(clipBehavior: Clip.none, children: [
              Transform.rotate(angle: -.55, child: const Icon(Icons.navigation_rounded, size: 30, color: Colors.white, shadows: [Shadow(color: Colors.black54, blurRadius: 6, offset: Offset(0, 2))])),
              Positioned(
                left: 24,
                top: 24,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 4),
                  decoration: BoxDecoration(color: const Color(0xFF4F46E5), borderRadius: BorderRadius.circular(9)),
                  child: const Text('Emma', style: TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w700, decoration: TextDecoration.none)),
                ),
              ),
            ]),
          ),
        ),
      ),
    );
  }
}
