// Emma = the main app's own Emma (the website's assistant.js), in a see-through window over the native screens.
// Same look and behaviour: the small bar above the tabs with the always-on mic, the ^ handle that opens the
// full-screen conversation, live voice, Voice / Detailed / A+. Her steps (open a screen, tick a dose, fill and
// save the tracker, settings) are done here natively through EmmaApp.
import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

import '../core/cloud.dart';
import '../core/tr.dart';
import '../core/emma_actions.dart';
import '../core/emma_screen.dart';
import '../core/web_bridge.dart';
import '../core/kv.dart';
import '../core/local_web.dart';
import '../core/voice.dart';
import 'shell.dart';
import 'web_feature.dart';

/// How many screens are open on top of each other (1 = the app frame with its tabs).
class NavDepth extends NavigatorObserver {
  static final i = NavDepth();
  final depth = ValueNotifier<int>(0);
  @override
  void didPush(Route route, Route? previousRoute) => depth.value++;
  @override
  void didPop(Route route, Route? previousRoute) => depth.value--;
  @override
  void didRemove(Route route, Route? previousRoute) => depth.value--;
}

/// Emma's window, over every screen (like the main app, she stays when screens change).
class EmmaLayer extends StatelessWidget {
  const EmmaLayer({super.key});
  @override
  Widget build(BuildContext context) {
    final mq = MediaQuery.of(context);
    return ListenableBuilder(
      listenable: Listenable.merge([EmmaWeb.open, EmmaWeb.expanded, EmmaWeb.height, NavDepth.i.depth]),
      builder: (context, _) {
        final open = EmmaWeb.open.value, exp = EmmaWeb.expanded.value;
        final kb = mq.viewInsets.bottom;
        // just above the tabs on the main screens; at the bottom on other screens
        final tabs = NavDepth.i.depth.value <= 1 && Shell.host != null;
        // full screen: stop above the phone's own navigation bar (or the keyboard), so the type box and mic stay visible
        final bottom = exp ? (kb > 0 ? kb : mq.padding.bottom) : (kb > 0 ? kb : (tabs ? 96 + 12 : 8) + mq.padding.bottom);
        return Stack(children: [
          const EmmaPointer(),
          Positioned(
          left: 0,
          right: 0,
          top: exp ? mq.padding.top : null,
          bottom: open ? bottom : 0,
          height: exp ? null : (open ? EmmaWeb.height.value.clamp(60.0, mq.size.height * .6) : 1),
          child: IgnorePointer(ignoring: !open, child: Opacity(opacity: open ? 1 : 0.01, child: const EmmaWeb())),
        ),
        ]);
      },
    );
  }
}

class EmmaWeb extends StatefulWidget {
  const EmmaWeb({super.key});

  /// Emma's window: open (bar shown), expanded (full screen), and the bar's height.
  static final open = ValueNotifier<bool>(false);
  static final expanded = ValueNotifier<bool>(false);
  static final height = ValueNotifier<double>(0);
  static _EmmaWebState? _s;

  static void toggle() => _s?._js('window.NxAssistant&&NxAssistant.toggle()');
  static void openFull() => _s?._js('window.NxAssistant&&NxAssistant.openFull()');
  static void close() => _s?._js('window.NxAssistant&&NxAssistant.close()');
  static void collapse() => _s?._js("document.querySelector('.nxa-handle')&&document.querySelector('#nxa-dock:not(.collapsed) .nxa-handle')&&document.querySelector('.nxa-handle').click()");

  @override
  State<EmmaWeb> createState() => _EmmaWebState();
}

class _EmmaWebState extends State<EmmaWeb> {
  late final WebViewController c;
  final bool on = WebViewPlatform.instance != null; // (not in the screenshot test)
  bool seeded = false, ready = false;
  String origin = kServer;
  StreamSubscription<(String, bool)>? _sub;

  bool get _dark {
    final t = KV.i.get('neutrixTheme') ?? 'system';
    return t == 'dark' || (t == 'system' && WidgetsBinding.instance.platformDispatcher.platformBrightness == Brightness.dark);
  }

  @override
  void initState() {
    super.initState();
    if (!on) return;
    EmmaWeb._s = this;
    final params = WebViewPlatform.instance is AndroidWebViewPlatform ? AndroidWebViewControllerCreationParams() : const PlatformWebViewControllerCreationParams();
    c = WebViewController.fromPlatformCreationParams(params, onPermissionRequest: (req) => req.grant())
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(Colors.transparent)
      ..addJavaScriptChannel('NxFlutter', onMessageReceived: (m) => _message(m.message))
      ..setNavigationDelegate(NavigationDelegate(onPageFinished: (_) => _finished(), onNavigationRequest: _navigate));
    if (c.platform is AndroidWebViewController) {
      (c.platform as AndroidWebViewController).setMediaPlaybackRequiresUserGesture(false);
    }
    // the person's data and settings changes go into Emma's page; she sees the app as it is now
    _sub = KV.i.changes.stream.listen((e) {
      final (k, _) = e;
      if (!ready) return;
      if (k.toLowerCase().startsWith('neutrix')) {
        _js('window.NxFlutterSet&&NxFlutterSet(${jsonEncode(k)},${jsonEncode(KV.i.get(k))})');
      }
      if (k == 'neutrixTheme') _js('window.NxEmmaTheme&&NxEmmaTheme(${jsonEncode(_dark ? 'dark' : 'light')})');
    });
    _begin();
  }

  @override
  void dispose() {
    if (EmmaWeb._s == this) EmmaWeb._s = null;
    _sub?.cancel();
    super.dispose();
  }

  Future<void> _js(String js) async {
    try {
      await c.runJavaScript(js);
    } catch (_) {}
  }

  Future<void> _begin() async {
    origin = await LocalWeb.start() ? LocalWeb.base : kServer;
    await c.loadRequest(Uri.parse(origin == kServer ? '$kServer/firebase-config.js' : '$origin/_nx_blank'));
  }

  Future<void> _finished() async {
    if (!seeded) {
      seeded = true;
      final data = <String, String>{};
      for (final k in KV.i.keys) {
        if (k.toLowerCase().startsWith('neutrix')) data[k] = KV.i.get(k)!;
      }
      for (final k in ['neutrixKidStatus', 'neutrixKidStatusAt', 'neutrixDeviceKid']) {
        final v = KV.i.get(k);
        if (v != null) data[k] = v;
      }
      data['neutrix_authenticated'] = 'true';
      if (Cloud.i.user?.email != null) data['neutrix_user_email'] = Cloud.i.user!.email!;
      await _js('try{const d=${jsonEncode(data)};for(const k in d)localStorage.setItem(k,d[k]);'
          'localStorage.setItem("nxAssistantPrefs",JSON.stringify(Object.assign(JSON.parse(localStorage.getItem("nxAssistantPrefs")||"{}"),{voice:${Voice.emmaVoiceOn}})));'
          'sessionStorage.setItem("nxEmbed","1");sessionStorage.setItem("nxShell","1");sessionStorage.setItem("nxIntro","1");}catch(e){}');
      await c.loadRequest(Uri.parse('$origin/emma-app.html?embed=flutter&shell=1&theme=${_dark ? 'dark' : 'light'}'));
      return;
    }
    ready = true;
  }

  Future<NavigationDecision> _navigate(NavigationRequest r) async {
    if (r.url.startsWith(origin) || r.url.startsWith('about:') || r.url.startsWith('data:') || r.url.startsWith('blob:') || !r.isMainFrame) return NavigationDecision.navigate;
    try {
      await launchUrl(Uri.parse(r.url), mode: LaunchMode.externalApplication);
    } catch (_) {}
    return NavigationDecision.prevent;
  }

  /// What Emma sees now: the main-app page on screen (its own list, like the main app), or this native screen.
  Future<Map<String, dynamic>> _page() async {
    final web = WebFeature.current;
    Map<String, dynamic>? p;
    if (web != null) p = await web.snapshot();
    p ??= await EmmaScreen.snapshot(NavDepth.i.depth.value <= 1 ? Shell.screenName() : 'app-screen');
    p['text'] = '${p['text'] ?? ''}\n\n[About the person, from the app]\n${EmmaApp.contextText()}';
    return p;
  }

  void _go(String page) {
    page = page.split('/').last.split('?').first;
    final host = Shell.host;
    if (host == null) return;
    if (page == '__back') {
      Navigator.of(host).maybePop();
      return;
    }
    final s = EmmaApp.screens[page] ?? EmmaApp.screens[page.split('#').first];
    if (s == null) return;
    Navigator.of(host).popUntil((r) => r.isFirst);
    s.$2(host);
  }

  /// Her steps: on the page or screen on show; "go" / "back" open screens here.
  Future<String> _run(List actions) async {
    final out = <String>[];
    var batch = [];
    Future<void> flush() async {
      if (batch.isEmpty) return;
      final web = WebFeature.current;
      out.add(web != null ? await web.run(batch) : await EmmaScreen.run(batch));
      batch = [];
    }

    for (final a in actions) {
      if (a is Map && (a['do'] == 'go' || a['do'] == 'back')) {
        await flush();
        final page = a['do'] == 'back' ? '__back' : '${a['page'] ?? ''}';
        _go(page);
        out.add(a['do'] == 'back' ? 'went back' : 'opened ${EmmaApp.screens[page.split('/').last.split('?').first]?.$1 ?? page}');
        await Future.delayed(const Duration(milliseconds: 1400)); // the screen opens
      } else {
        batch.add(a);
      }
    }
    await flush();
    return out.where((x) => x.isNotEmpty).join('; ');
  }

  void _message(String raw) {
    Map<String, dynamic> m;
    try {
      m = jsonDecode(raw) as Map<String, dynamic>;
    } catch (_) {
      return;
    }
    if (m['emma'] == 'layout') {
      EmmaWeb.open.value = m['open'] == true;
      if (m['open'] != true) Voice.stopListening();   // Emma closed: the mic goes off
      EmmaWeb.expanded.value = m['expanded'] == true;
      EmmaWeb.height.value = ((m['h'] as num?) ?? 0).toDouble();
      EmmaScreen.on(EmmaWeb.open.value);
      if (EmmaWeb.open.value) Permission.microphone.request();
    } else if (m['say'] != null) {
      Voice.say('${m['say']}', lang: '${m['lang'] ?? 'en-IN'}');
    } else if (m['set'] is String && '${m['set']}'.toLowerCase().startsWith('neutrix') && !'${m['set']}'.startsWith('neutrixCloud')) {
      KV.i.set(m['set'], '${m['v']}');
    } else if (m['call'] is String) {
      _call('${m['call']}', m['id'], (m['args'] as Map?)?.cast<String, dynamic>() ?? {});
    }
  }

  Future<void> _reply(dynamic id, bool ok, Object? value) => _js('window.NxFlutterReply&&NxFlutterReply(${jsonEncode(id)},$ok,${jsonEncode(value)})');

  Future<void> _call(String call, dynamic id, Map<String, dynamic> a) async {
    try {
      Object? out;
      switch (call) {
        case 'emmaPage':
          out = await _page();
        case 'emmaRun':
          out = await _run((a['actions'] as List?) ?? const []);
        case 'emmaGo':
          _go('${a['page'] ?? ''}');
          out = true;
        case 'emmaSetting':
          if (a['theme'] != null) KV.i.set('neutrixTheme', a['theme'] == 'light' ? 'light' : 'dark');
          if (a['language'] != null && Tr.langs.contains('${a['language']}')) Tr.set('${a['language']}');
          if (a['readable'] != null) KV.i.set('nxReadable', a['readable'] == true ? '1' : '0');
          out = true;
        default:
          out = await WebBridge.call(call, a);
      }
      await _reply(id, true, out);
    } catch (e) {
      await _reply(id, false, '$e');
    }
  }

  @override
  // Emma's window takes every touch inside it (so her conversation scrolls with a finger, instead of the app underneath catching the drag)
  Widget build(BuildContext context) => on
      ? WebViewWidget(controller: c, gestureRecognizers: {Factory<OneSequenceGestureRecognizer>(() => EagerGestureRecognizer())})
      : const SizedBox.shrink();
}
