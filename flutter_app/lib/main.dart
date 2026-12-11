import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'core/tr.dart';
import 'core/safety.dart';
import 'core/kids.dart';
import 'core/alerts.dart';
import 'core/care.dart';
import 'core/cloud.dart';
import 'core/crash.dart';
import 'core/web_pages.dart';
import 'core/data.dart';
import 'core/family.dart';
import 'core/home_widget.dart';
import 'core/kv.dart';
import 'core/lock.dart';
import 'core/push.dart';
import 'core/remind.dart';
import 'core/distress.dart';
import 'screens/distress.dart';
import 'screens/intro.dart';
import 'screens/emma_web.dart';
import 'screens/issues.dart';
import 'screens/shell.dart';
import 'screens/signin.dart';
import 'ui/theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(statusBarColor: Colors.transparent));
  // Nothing at start-up may stop the app from opening: each part is tried on its own.
  Future<void> safe(String what, FutureOr<void> Function() f) async {
    try {
      await f();
    } catch (e) {
      debugPrint('[start] $what: $e');
    }
  }

  await safe('store', KV.i.load);
  await safe('care', Care.load);
  await safe('pages', WebPages.init);
  runApp(const NeutrixApp());
  safe('cloud', () => Cloud.i.start());
  Remind.onOpen = (where) {
    IssuesScreen.picked.value = true; // a reminder opens its screen straight away
    Shell.open.value = where;
  };
  // "Taken" on a medicine notification: ticked, and said so
  Remind.onTaken = (ok) {
    if (!ok) return;
    HapticFeedback.lightImpact();
    Timer(const Duration(milliseconds: 600), () {
      final c = CrashReport.nav.currentContext;
      if (c != null) ScaffoldMessenger.maybeOf(c)?.showSnackBar(SnackBar(content: Text('✓ ${Data.L('Marked as taken', 'കഴിച്ചതായി ടിക്ക് ചെയ്തു')}')));
    });
    IssuesScreen.picked.value = true;
    Shell.open.value = 'medicines';
  };
  safe('reminders', Remind.init);
  // family notices: from phone push when it is on (works when the app is closed), else from the app itself
  Family.onNotice = (id, title, text) {
    if (!Push.on) Remind.now(id, title, text, where: 'family');
  };
  Push.onOpen = (where) {
    IssuesScreen.picked.value = true;
    Shell.open.value = where;
  };
  Cloud.i.addListener(() {
    if (Cloud.i.user != null) Push.start();
    if (Cloud.i.user != null) Distress.listen();
  });
  safe('family', () => Family.watchChanges());
  safe('widget', () => DoseWidget.start());
  safe('alerts', () => Alerts.start());
  safe('safety', () => Safety.start());
  safe('kids', () => Kids.refresh(force: true));   // parental controls for under-18 accounts       // fall detection (when switched on in Profile)
  safe('distress', () {
    Distress.resume();
    Distress.onIncoming = showIncomingDistress;
    Distress.onHelperJoined = (names) {
      HapticFeedback.mediumImpact();
      final c = CrashReport.nav.currentContext;
      if (c != null) ScaffoldMessenger.maybeOf(c)?.showSnackBar(SnackBar(content: Text('👋 ${Data.L('$names is coming to you', '$names നിങ്ങളുടെ അടുത്തേക്ക് വരുന്നു')}')));
    };
    Distress.listen();
  });
  CrashReport.check();
}

class NeutrixApp extends StatelessWidget {
  const NeutrixApp({super.key});
  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: KV.i,
      builder: (context, _) {
        final t = KV.i.get('neutrixTheme');
        final mode = t == 'light' ? ThemeMode.light : t == 'dark' ? ThemeMode.dark : ThemeMode.system;
        return MaterialApp(
          title: 'Neutrix Flutter',
          navigatorKey: CrashReport.nav,
          navigatorObservers: [NavDepth.i],
          debugShowCheckedModeBanner: false,
          theme: buildTheme(false),
          darkTheme: buildTheme(true),
          themeMode: mode,
          // Follow the phone's text size, but at most 15% bigger, so screens don't get cramped
          builder: (context, child) {
            final mq = MediaQuery.of(context);
            final big = readableMode || Safety.elder;          // easy reading and elder mode: bigger text
            final base = big ? mq.textScaler.clamp(minScaleFactor: 1.15, maxScaleFactor: 1.3) : mq.textScaler.clamp(minScaleFactor: .85, maxScaleFactor: 1.15);
            // Tamil and Malayalam words are long and their letters tall: a touch smaller so buttons and tiles keep their shape
            final indic = !big && (Tr.current == 'Tamil' || Tr.current == 'Malayalam');
            final scale = indic ? TextScaler.linear(base.scale(100) / 100 * .92) : base;
            Widget app = MediaQuery(data: mq.copyWith(textScaler: scale), child: Stack(fit: StackFit.expand, children: [child!, const DistressBar(), const EmmaLayer()]));
            // Elder mode: every button big, round and easy to hit; switches and checkboxes bigger too
            if (Safety.elder) {
              final t = Theme.of(context);
              const big = Size(64, 56);
              final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(18));
              app = Theme(
                data: t.copyWith(
                  visualDensity: VisualDensity.comfortable,
                  materialTapTargetSize: MaterialTapTargetSize.padded,
                  filledButtonTheme: FilledButtonThemeData(style: (t.filledButtonTheme.style ?? const ButtonStyle()).merge(FilledButton.styleFrom(minimumSize: big, shape: shape, textStyle: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)))),
                  elevatedButtonTheme: ElevatedButtonThemeData(style: (t.elevatedButtonTheme.style ?? const ButtonStyle()).merge(ElevatedButton.styleFrom(minimumSize: big, shape: shape))),
                  outlinedButtonTheme: OutlinedButtonThemeData(style: (t.outlinedButtonTheme.style ?? const ButtonStyle()).merge(OutlinedButton.styleFrom(minimumSize: big, shape: shape, side: const BorderSide(width: 2)))),
                  textButtonTheme: TextButtonThemeData(style: (t.textButtonTheme.style ?? const ButtonStyle()).merge(TextButton.styleFrom(minimumSize: const Size(48, 52)))),
                  checkboxTheme: t.checkboxTheme.copyWith(visualDensity: const VisualDensity(horizontal: 2, vertical: 2)),
                  listTileTheme: t.listTileTheme.copyWith(minVerticalPadding: 14),
                ),
                child: app,
              );
            }
            // easy reading: wider letter and word spacing everywhere
            // (never for Hindi, Tamil or Malayalam: extra letter spacing pulls their letters apart)
            return readableMode && Tr.current == 'English' && !Data.malayalam
                ? DefaultTextStyle.merge(style: const TextStyle(letterSpacing: .5, wordSpacing: 2, height: 1.5), child: app)
                : readableMode ? DefaultTextStyle.merge(style: const TextStyle(height: 1.5), child: app) : app;
          },
          home: const LockGate(child: IntroGate(child: Root())),
        );
      },
    );
  }
}

/// Decides the first screen: sign in -> pick a medical issue -> the app.
class Root extends StatelessWidget {
  const Root({super.key});
  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: Listenable.merge([Cloud.i, KV.i, IssuesScreen.picked]),
      builder: (context, _) {
        final c = Cloud.i;
        if (!c.ready && c.error == null) return const Scaffold(body: Center(child: CircularProgressIndicator()));
        if (c.user == null) return const SignInScreen();
        // Like the main app: every time the app is opened, My issues comes first, with the dock
        // (the Shell shows My issues as its first page until an issue is picked)
        return Shell(key: ValueKey(Data.malayalam));
      },
    );
  }
}
