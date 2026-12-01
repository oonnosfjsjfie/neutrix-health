// Emma = the main app's own Emma (the website's assistant.js), in a see-through window over the native screens.
// Same look and behaviour: the small bar above the tabs with the always-on mic, the ^ handle that opens the
// full-screen conversation, live voice, Voice / Detailed / A+. Her steps (open a screen, tick a dose, fill and
// save the tracker, settings) are done here natively through EmmaApp.
import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

import '../core/cloud.dart';
import '../core/emma_actions.dart';
import '../core/kv.dart';
import '../core/local_web.dart';
import '../core/voice.dart';
import 'shell.dart';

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
        final bottom = exp ? kb : (kb > 0 ? kb : (tabs ? 96 + 12 : 8) + mq.padding.bottom);
        return Positioned(
          left: 0,
          right: 0,
          top: exp ? mq.padding.top : null,
          bottom: open ? bottom : 0,
          height: exp ? null : (open ? EmmaWeb.height.value.clamp(60.0, mq.size.height * .6) : 1),
          child: IgnorePointer(ignoring: !open, child: Opacity(opacity: open ? 1 : 0.01, child: const EmmaWeb())),
        );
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
  Timer? _pageTimer;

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
      _pageSoon();
    });
    _begin();
  }

  @override
  void dispose() {
    if (EmmaWeb._s == this) EmmaWeb._s = null;
    _sub?.cancel();
    _pageTimer?.cancel();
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
      data['neutrix_authenticated'] = 'true';
      if (Cloud.i.user?.email != null) data['neutrix_user_email'] = Cloud.i.user!.email!;
      await _js('try{const d=${jsonEncode(data)};for(const k in d)localStorage.setItem(k,d[k]);'
          'localStorage.setItem("nxAssistantPrefs",JSON.stringify(Object.assign(JSON.parse(localStorage.getItem("nxAssistantPrefs")||"{}"),{voice:${Voice.emmaVoiceOn}})));'
          'sessionStorage.setItem("nxEmbed","1");sessionStorage.setItem("nxShell","1");sessionStorage.setItem("nxIntro","1");}catch(e){}');
      await c.loadRequest(Uri.parse('$origin/emma-app.html?embed=flutter&shell=1&theme=${_dark ? 'dark' : 'light'}'));
      return;
    }
    ready = true;
    await _pushPage();
  }

  Future<NavigationDecision> _navigate(NavigationRequest r) async {
    if (r.url.startsWith(origin) || r.url.startsWith('about:') || r.url.startsWith('data:') || r.url.startsWith('blob:') || !r.isMainFrame) return NavigationDecision.navigate;
    try {
      await launchUrl(Uri.parse(r.url), mode: LaunchMode.externalApplication);
    } catch (_) {}
    return NavigationDecision.prevent;
  }

  void _pageSoon() {
    _pageTimer?.cancel();
    _pageTimer = Timer(const Duration(milliseconds: 300), _pushPage);
  }

  /// What Emma sees: the app's screens, today's doses, the tracker form and settings.
  Future<void> _pushPage() async {
    if (!ready) return;
    final p = EmmaApp.page(EmmaApp.contextText());
    p['url'] = Shell.screenName();
    await _js('window.NxEmmaSetPage&&NxEmmaSetPage(${jsonEncode(p)})');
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
      EmmaWeb.expanded.value = m['expanded'] == true;
      EmmaWeb.height.value = ((m['h'] as num?) ?? 0).toDouble();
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

  void _openPending() {
    final open = EmmaApp.pendingOpen;
    EmmaApp.pendingOpen = null;
    final host = Shell.host;
    if (open == null || host == null) return;
    Navigator.of(host).popUntil((r) => r.isFirst);
    open(host);
  }

  Future<void> _call(String call, dynamic id, Map<String, dynamic> a) async {
    try {
      Object? out;
      switch (call) {
        case 'emmaRun':
          EmmaApp.page(EmmaApp.contextText()); // the numbers she used
          out = EmmaApp.run((a['actions'] as List?) ?? const []);
          _openPending();
          await Future.delayed(const Duration(milliseconds: 350));
          await _pushPage();
        case 'emmaGo':
          {
            final page = '${a['page'] ?? ''}'.split('/').last.split('?').first.split('#').first;
            final host = Shell.host;
            if (page == '__back') {
              if (host != null) Navigator.of(host).maybePop();
            } else {
              final s = EmmaApp.screens[page];
              if (s != null && host != null) {
                Navigator.of(host).popUntil((r) => r.isFirst);
                s.$2(host);
              }
            }
            out = true;
            Future.delayed(const Duration(milliseconds: 400), _pushPage);
          }
        case 'emmaSetting':
          if (a['theme'] != null) KV.i.set('neutrixTheme', a['theme'] == 'light' ? 'light' : 'dark');
          if (a['language'] != null) KV.i.set('neutrixLang', a['language'] == 'Malayalam' ? 'Malayalam' : 'English');
          if (a['readable'] != null) KV.i.set('nxReadable', a['readable'] == true ? '1' : '0');
          out = true;
        case 'open':
          await launchUrl(Uri.parse('${a['url']}'), mode: LaunchMode.externalApplication);
          out = true;
        case 'micPermission':
          out = (await Permission.microphone.request()).isGranted;
        case 'listen':
          {
            final done = Completer<String>();
            var last = '';
            final ok = await Voice.listen(
              locale: '${a['language'] ?? 'en-IN'}'.replaceAll('-', '_'),
              onText: (w, fin) {
                last = w;
                if (fin && !done.isCompleted) done.complete(w);
              },
            );
            if (!ok) throw Exception('no speech recognition');
            out = await done.future.timeout(const Duration(seconds: 35), onTimeout: () => last);
          }
        case 'stopListen':
          await Voice.stopListening();
          out = true;
        case 'speak':
          await Voice.sayAndWait('${a['text'] ?? ''}', lang: '${a['lang'] ?? 'en-IN'}');
          out = true;
        case 'stopSpeak':
          await Voice.stop();
          out = true;
        case 'version':
          out = 'Flutter';
        default:
          throw Exception('not in this app: $call');
      }
      await _reply(id, true, out);
    } catch (e) {
      await _reply(id, false, '$e');
    }
  }

  @override
  Widget build(BuildContext context) => on ? WebViewWidget(controller: c) : const SizedBox.shrink();
}
