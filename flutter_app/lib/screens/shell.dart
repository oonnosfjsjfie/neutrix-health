// The app frame: pages + a floating dock with Emma's orb in the middle.
import 'dart:ui';

import 'package:flutter/material.dart';

import '../core/kids.dart';
import 'package:flutter/services.dart';

import '../core/api.dart';
import '../core/cloud.dart';
import '../core/data.dart';
import '../core/remind.dart';
import '../core/updater.dart';
import '../core/web_pages.dart';
import '../core/alerts.dart';
import '../core/voice.dart';
import '../ui/ml.dart';
import '../ui/chrome.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'care.dart';
import 'emma_web.dart';
import 'family.dart';
import 'home.dart';
import 'issues.dart';
import 'medicines.dart';
import 'more.dart';
import 'perms.dart';
import 'tracker.dart';
import 'web_feature.dart';

class Shell extends StatefulWidget {
  const Shell({super.key});
  static void goTab(BuildContext context, int i) => (context.findAncestorStateOfType<_ShellState>() ?? _ShellState.current)?.go(i);
  /// The app frame's context (to open screens from Emma).
  static BuildContext? get host => _ShellState.current?.mounted == true ? _ShellState.current!.context : null;
  /// Opens Emma (full screen), from anywhere.
  static void emma(BuildContext context) {
    if (!Kids.guard(context, feature: 'emma')) return;
    EmmaWeb.openFull();
  }
  /// The screen on show, as the main app's page name (for Emma).
  static String screenName() {
    final t = _ShellState.current?.tab ?? 0;
    return t == 1 ? 'schedule.html' : t == 2 ? 'tracking.html' : 'index.html';
  }
  /// Set by a tapped notification: 'medicines' or 'care'.
  static final open = ValueNotifier<String?>(null);
  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> with WidgetsBindingObserver {
  static int _lastTab = 0; // kept when the language changes (the screens are redrawn)
  static _ShellState? current; // the app frame on screen (Emma and the More sheet use it)
  int tab = _lastTab;

  @override
  void initState() {
    super.initState();
    current = this;
    WidgetsBinding.instance.addObserver(this);
    Api.ping();
    Shell.open.addListener(_opened);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _opened();
      // first time: ask for notifications, location, camera and microphone (once), then look for updates
      Future.delayed(const Duration(milliseconds: 1200), () async {
        if (mounted) await maybeAskPermissions(context);
        if (mounted) Updater.check(context);
        WebPages.check();                                       // the newest website pages (fixes arrive without an app update)
      });
    });
  }

  void _opened() {
    final w = Shell.open.value;
    if (w == null || !mounted) return;
    Shell.open.value = null;
    Navigator.of(context).popUntil((r) => r.isFirst);
    if (w == 'care') {
      openCare(context);
    } else if (w == 'update') {
      Updater.check(context, force: true);
    } else if (w == 'family') {
      openFamily(context);
    } else if (w.startsWith('page:')) {
      openPage(context, w.substring(5), Data.L('Live location', 'ലൈവ് ലൊക്കേഷൻ'));
    } else {
      go(1);
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    Shell.open.removeListener(_opened);
    if (current == this) current = null;
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState s) {
    if (s == AppLifecycleState.resumed) {
      WebPages.check();
      Cloud.i.pull();
      Updater.check(context);
      Alerts.check(fresh: true);   // back in the app: fresh weather and air
    }
    if (s == AppLifecycleState.paused) {
      Voice.stopListening();   // never listen in the background
      Cloud.i.flush();
      Remind.sync();
    }
  }

  /// My issues is on show (no issue picked since the app opened), like the main app's issues page with the dock.
  static bool get _receive => '${Data.currentPerson()['link']}' == 'receive';   // looking after someone's own account
  static bool get onIssues => _receive || Data.active() == null || !IssuesScreen.picked.value;

  void go(int i) {
    HapticFeedback.selectionClick();
    if (i == 3) {
      showMore(context);
      return;
    }
    if (onIssues) {
      // Like the main app: Home / Medicines / Tracker need a medical issue
      if (Data.active() == null || _receive) {
        if (i != 0) {
          ScaffoldMessenger.of(context)
            ..hideCurrentSnackBar()
            ..showSnackBar(SnackBar(content: Text(Data.L('Add or pick a medical issue first', 'ആദ്യം ഒരു മെഡിക്കൽ പ്രശ്നം ചേർക്കുക അല്ലെങ്കിൽ തിരഞ്ഞെടുക്കുക')), duration: const Duration(milliseconds: 2500)));
        }
        return;
      }
      IssuesScreen.picked.value = true;   // the last opened issue
    }
    setState(() => tab = _lastTab = i);
  }

  void openEmma() {
    HapticFeedback.lightImpact();
    EmmaWeb.toggle();
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    const pages = [HomeScreen(), MedicinesScreen(), TrackerScreen()];
    if (tab > 2) tab = 0;
    return ListenableBuilder(
      listenable: Listenable.merge([EmmaWeb.open, EmmaWeb.expanded, EmmaWeb.height, IssuesScreen.picked]),
      builder: (context, _) => PopScope(
      canPop: tab == 0 && !EmmaWeb.open.value,
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) return;
        // back: Emma's big view -> her bar -> closed -> Home
        if (EmmaWeb.expanded.value) {
          EmmaWeb.collapse();
        } else if (EmmaWeb.open.value) {
          EmmaWeb.close();
        } else {
          go(0);
        }
      },
      child: Builder(builder: (context) {
        final issues = onIssues;
        if (issues) tab = _lastTab = 0;
        return Stack(children: [
      Scaffold(
        extendBody: true,
        // My issues brings its own bar (no Shell bar), like the main app
        appBar: issues
            ? null
            : tab == 0
            ? const NxAppBar(home: true, back: false)
            : NxAppBar(title: tab == 1 ? Data.L('Daily medicines', 'ദൈനംദിന മരുന്നുകൾ') : Data.L('Recovery tracker', 'റിക്കവറി ട്രാക്കർ'), back: false),
        body: AnimatedSwitcher(
          duration: const Duration(milliseconds: 260),
          switchInCurve: Curves.easeOutCubic,
          transitionBuilder: (c, a) => FadeTransition(opacity: a, child: SlideTransition(position: Tween(begin: const Offset(0, .02), end: Offset.zero).animate(a), child: c)),
          child: KeyedSubtree(key: ValueKey(issues ? -1 : tab), child: issues ? const IssuesScreen(root: true) : pages[tab]),
        ),
        bottomNavigationBar: SafeArea(
          minimum: const EdgeInsets.fromLTRB(12, 0, 12, 12),
          child: SizedBox(
            height: 96,
            child: Stack(clipBehavior: Clip.none, alignment: Alignment.bottomCenter, children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(26),
                child: BackdropFilter(
                  filter: ImageFilter.blur(sigmaX: 16, sigmaY: 16),
                  child: Container(
                    height: 68,
                    decoration: BoxDecoration(color: m.surface.withValues(alpha: .9), borderRadius: BorderRadius.circular(26), border: Border.all(color: m.line)),
                    child: Row(children: [
                      _tab(0, Icons.home_rounded, T('Home')),
                      _tab(1, Icons.medication_rounded, T('Medicines')),
                      const Expanded(child: SizedBox()),
                      _tab(2, Icons.monitor_heart_outlined, T('Tracker')),
                      _tab(3, Icons.more_horiz_rounded, T('More')),
                    ]),
                  ),
                ),
              ),
              Positioned(
                bottom: 22,
                child: Semantics(
                  button: true,
                  label: T('Emma'),
                  child: GestureDetector(
                    onTap: openEmma,
                    child: Container(
                      padding: const EdgeInsets.all(4),
                      decoration: BoxDecoration(color: m.bg, shape: BoxShape.circle),
                      // open: an orange ✕, like the main app
                      child: EmmaWeb.open.value
                          ? Container(
                              width: 58,
                              height: 58,
                              alignment: Alignment.center,
                              decoration: const BoxDecoration(shape: BoxShape.circle, gradient: RadialGradient(center: Alignment(-.3, -.4), colors: [Color(0xFFFFE2B3), Color(0xFFFFB547), Color(0xFFC77700)], stops: [0, .45, 1])),
                              child: const Icon(Icons.close_rounded, color: Color(0xFF2A1800), size: 26),
                            )
                          : const Orb(size: 58, child: Icon(Icons.auto_awesome, color: Color(0xFF052A23), size: 24)),
                    ),
                  ),
                ),
              ),
              Positioned(bottom: 6, child: IgnorePointer(child: Text(T('Emma'), style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: m.text)))),
            ]),
          ),
        ),
      ),
      ]);
      }),
      ),
    );
  }

  Widget _tab(int i, IconData icon, String label) {
    final m = MX.of(context);
    final on = tab == i;
    return Expanded(
      child: InkWell(
        borderRadius: BorderRadius.circular(20),
        onTap: () => go(i),
        child: SizedBox(
          height: 68,
          child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
            AnimatedScale(scale: on ? 1.1 : 1, duration: const Duration(milliseconds: 220), curve: Curves.easeOutBack, child: Icon(icon, size: 23, color: on ? m.text : m.muted)),
            const SizedBox(height: 3),
            Text(label, style: TextStyle(fontSize: 11, fontWeight: on ? FontWeight.w800 : FontWeight.w500, color: on ? m.text : m.muted)),
            const SizedBox(height: 3),
            AnimatedContainer(duration: const Duration(milliseconds: 220), width: on ? 5 : 0, height: 5, decoration: BoxDecoration(color: m.mint, shape: BoxShape.circle)),
          ]),
        ),
      ),
    );
  }
}
