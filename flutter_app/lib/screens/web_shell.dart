// The whole app as the main app's own pages (bundled in the APK, served on this phone by LocalWeb), so the design,
// Emma and every feature are exactly the same as the main app. Flutter adds what a page can't do by itself:
// sign-in and cloud sync, medicine reminders and notifications, the fingerprint lock, files, app and page updates,
// and the phone's mic and voice for Emma. Data goes both ways: the page's saves come into the app (and sync), and
// changes synced from other devices go into the page.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

import '../core/kids.dart';
import '../core/cloud.dart';
import '../core/kv.dart';
import '../core/local_web.dart';
import '../core/lock.dart';
import '../core/remind.dart';
import '../core/updater.dart';
import '../core/voice.dart';
import '../core/web_pages.dart';

class WebShell extends StatefulWidget {
  const WebShell({super.key});
  @override
  State<WebShell> createState() => _WebShellState();
}

class _WebShellState extends State<WebShell> with WidgetsBindingObserver {
  late final WebViewController c;
  String origin = kServer;
  bool seeded = false, loaded = false, failed = false;
  String start = 'index.html';
  final Map<String, String?> _fromPage = {};
  StreamSubscription<(String, bool)>? _sub;
  Timer? _updTimer;

  bool get _dark {
    final t = KV.i.get('neutrixTheme') ?? 'system';
    return t == 'dark' || (t == 'system' && WidgetsBinding.instance.platformDispatcher.platformBrightness == Brightness.dark);
  }

  static bool _keep(String k) => k == 'neutrixDeviceKid' || (k.toLowerCase().startsWith('neutrix') && !k.startsWith('neutrixCloud') && !kDeviceOnly.contains(k));

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    final params = WebViewPlatform.instance is AndroidWebViewPlatform ? AndroidWebViewControllerCreationParams() : const PlatformWebViewControllerCreationParams();
    c = WebViewController.fromPlatformCreationParams(params, onPermissionRequest: (req) => req.grant())
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(_dark ? const Color(0xFF071417) : const Color(0xFFF2F7F5))
      ..addJavaScriptChannel('NxFlutter', onMessageReceived: (m) => _message(m.message))
      ..setNavigationDelegate(NavigationDelegate(
        onNavigationRequest: _navigate,
        onPageFinished: (_) => _finished(),
        onWebResourceError: (e) {
          if (e.isForMainFrame == true && !seeded && mounted) setState(() => failed = true);
        },
      ));
    if (c.platform is AndroidWebViewController) {
      final a = c.platform as AndroidWebViewController;
      a.setMediaPlaybackRequiresUserGesture(false);
    }
    // Notification tapped: open that page
    Remind.onOpen = (where) => _open(where);
    // Changes synced from other devices go into the page
    _sub = KV.i.changes.stream.listen((e) {
      final (k, _) = e;
      if (!seeded || !_keep(k)) return;
      final v = KV.i.get(k);
      if (_fromPage.containsKey(k) && _fromPage[k] == v) {
        _fromPage.remove(k);
        return;
      }
      c.runJavaScript('window.NxFlutterSet&&NxFlutterSet(${jsonEncode(k)},${jsonEncode(v)})').catchError((_) {});
    });
    WebPages.ready.addListener(_readyBar);
    _begin();
    // Updates: the app (APK) and the pages, like the main app
    Future.delayed(const Duration(seconds: 6), () {
      if (mounted) Updater.check(context);
      WebPages.check();
    });
    _updTimer = Timer.periodic(const Duration(minutes: 30), (_) => WebPages.check());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _sub?.cancel();
    _updTimer?.cancel();
    WebPages.ready.removeListener(_readyBar);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState s) {
    if (s == AppLifecycleState.resumed) {
      WebPages.check();
      Kids.refresh();
      c.runJavaScript("dispatchEvent(new Event('focus'))").catchError((_) {});
    }
  }

  void _open(String where) {
    final page = where.contains('.html') ? where.replaceFirst(RegExp(r'^/+'), '') : 'index.html';
    if (seeded) {
      c.loadRequest(Uri.parse('$origin/$page'));
    } else {
      start = page;
    }
  }

  // 1. open a blank page on the same address, 2. put this person's data in, 3. open the app's pages
  Future<void> _begin() async {
    origin = await LocalWeb.start() ? LocalWeb.base : kServer;
    seeded = false;
    loaded = false;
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
      final state = {'reminders': Remind.on, 'lock': Lock.on, 'lockAvailable': await Lock.available()};
      // Keep the page's own device settings (Emma, text size…); replace the person's data with the app's copy
      final js = 'try{const d=${jsonEncode(data)};'
          'for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(/^neutrix/i.test(k)&&!(k in d))localStorage.removeItem(k);}'
          'for(const k in d)localStorage.setItem(k,d[k]);'
          'sessionStorage.setItem("nxEmbed","1");sessionStorage.setItem("nxShell","1");sessionStorage.setItem("nxIntro","1");'
          'sessionStorage.setItem("nxShellState",${jsonEncode(jsonEncode(state))});}catch(e){}';
      try {
        await c.runJavaScript(js);
      } catch (_) {}
      await c.loadRequest(Uri.parse('$origin/$start?embed=flutter&shell=1'));
      return;
    }
    if (!loaded && mounted) setState(() => loaded = true);
  }

  // Pages of the app stay inside; other sites, WhatsApp, phone calls and maps open outside; "sign out" signs out here
  Future<NavigationDecision> _navigate(NavigationRequest r) async {
    final u = Uri.tryParse(r.url);
    if (u == null) return NavigationDecision.prevent;
    final inside = r.url.startsWith(origin) || r.url.startsWith('about:') || r.url.startsWith('data:') || r.url.startsWith('blob:');
    if (inside) {
      final path = u.path.toLowerCase();
      if (seeded && (path.endsWith('/signin.html') || path.endsWith('/login.html') || path.endsWith('/home.html') && KV.i.get('neutrix_authenticated') == 'false')) {
        await Cloud.i.signOut();
        return NavigationDecision.prevent;
      }
      return NavigationDecision.navigate;
    }
    if (!r.isMainFrame) return NavigationDecision.navigate;
    try {
      await launchUrl(u, mode: LaunchMode.externalApplication);
    } catch (_) {}
    return NavigationDecision.prevent;
  }

  void _message(String raw) {
    Map<String, dynamic> m;
    try {
      m = jsonDecode(raw) as Map<String, dynamic>;
    } catch (_) {
      return;
    }
    if (m['say'] != null) {
      Voice.say('${m['say']}', lang: '${m['lang'] ?? 'en-IN'}');
    } else if (m['set'] is String && _keep(m['set'])) {
      _fromPage[m['set']] = '${m['v']}';
      KV.i.set(m['set'], '${m['v']}');
    } else if (m['remove'] is String && _keep(m['remove'])) {
      _fromPage[m['remove']] = null;
      KV.i.remove(m['remove']);
    } else if (m['call'] is String) {
      _call('${m['call']}', m['id'], (m['args'] as Map?)?.cast<String, dynamic>() ?? {});
    }
  }

  Future<void> _reply(dynamic id, bool ok, Object? value) async {
    try {
      await c.runJavaScript('window.NxFlutterReply&&NxFlutterReply(${jsonEncode(id)},$ok,${jsonEncode(value)})');
    } catch (_) {}
  }

  Future<File> _temp(String name, String b64) async {
    final dir = await getTemporaryDirectory();
    final safe = name.replaceAll(RegExp(r'[^\w.\- ]'), '_');
    final f = File('${dir.path}/${safe.isEmpty ? 'neutrix-file' : safe}');
    await f.writeAsBytes(base64Decode(b64));
    return f;
  }

  Future<void> _call(String call, dynamic id, Map<String, dynamic> a) async {
    try {
      Object? out;
      switch (call) {
        case 'notify':
          await Remind.now('web|${a['id']}', '${a['title'] ?? ''}', '${a['text'] ?? ''}', where: '${a['url'] ?? 'index.html'}');
          out = true;
        case 'reminders':
          await Remind.setOn(a['on'] == true);
          out = true;
        case 'lock':
          out = await Lock.set(a['on'] == true);
        case 'checkUpdates':
          {
            final apk = mounted ? await Updater.check(context, force: true) : 'error';
            if (apk == 'new') {
              out = 'apk';
            } else {
              final web = await WebPages.check(force: true);
              out = web == 'ready' ? 'ready' : (web == 'error' || apk == 'error') ? 'error' : 'none';
            }
          }
        case 'version':
          out = 'Flutter v${Updater.name} (${Updater.build}) · ${WebPages.activeSha.isEmpty ? '?' : WebPages.activeSha}';
        case 'shareFile':
          {
            final f = await _temp('${a['name'] ?? 'neutrix-file'}', '${a['b64'] ?? ''}');
            await Share.shareXFiles([XFile(f.path)], text: '${a['text'] ?? ''}');
            out = true;
          }
        case 'openFile':
          {
            final f = await _temp('${a['name'] ?? 'neutrix-file'}', '${a['b64'] ?? ''}');
            final r = await OpenFilex.open(f.path);
            if (r.type != ResultType.done) await Share.shareXFiles([XFile(f.path)]);
            out = true;
          }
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
              onEnd: () { if (!done.isCompleted) done.complete(last); },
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
        default:
          throw Exception('unknown call $call');
      }
      await _reply(id, true, out);
    } catch (e) {
      await _reply(id, false, '$e');
    }
  }

  // "Update ready · Update now", like the main app
  void _readyBar() {
    if (WebPages.ready.value == null || !mounted) return;
    final m = ScaffoldMessenger.of(context);
    m.hideCurrentSnackBar();
    m.showSnackBar(SnackBar(
      content: const Text('✨ Update ready'),
      duration: const Duration(days: 1),
      behavior: SnackBarBehavior.floating,
      action: SnackBarAction(
        label: 'Update now',
        onPressed: () async {
          if (await WebPages.apply()) {
            _fromPage.clear();
            await _begin();
          }
        },
      ),
    ));
  }

  Future<void> _back() async {
    // Close an open sheet first, then go back a page, then leave the app
    try {
      final r = await c.runJavaScriptReturningResult('(window.NxAppUI&&NxAppUI.closeSheet&&NxAppUI.closeSheet())?1:0');
      if ('$r' == '1') return;
    } catch (_) {}
    if (await c.canGoBack()) {
      await c.goBack();
    } else {
      await SystemNavigator.pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    final bg = _dark ? const Color(0xFF071417) : const Color(0xFFF2F7F5);
    SystemChrome.setSystemUIOverlayStyle(_dark ? SystemUiOverlayStyle.light.copyWith(statusBarColor: bg, systemNavigationBarColor: bg) : SystemUiOverlayStyle.dark.copyWith(statusBarColor: bg, systemNavigationBarColor: bg));
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (did, _) {
        if (!did) _back();
      },
      child: Scaffold(
        backgroundColor: bg,
        body: SafeArea(
          child: failed
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(32),
                    child: Column(mainAxisSize: MainAxisSize.min, children: [
                      const Text('📶', style: TextStyle(fontSize: 40)),
                      const SizedBox(height: 10),
                      Text('Neutrix could not open. Check the internet and try again.', style: TextStyle(fontSize: 18, color: _dark ? Colors.white : Colors.black), textAlign: TextAlign.center),
                      const SizedBox(height: 14),
                      FilledButton(
                        onPressed: () {
                          setState(() => failed = false);
                          _begin();
                        },
                        child: const Text('Try again'),
                      ),
                    ]),
                  ),
                )
              : Stack(children: [
                  WebViewWidget(controller: c),
                  if (!loaded) Container(color: bg, child: const Center(child: CircularProgressIndicator(color: Color(0xFF4FE0C1)))),
                ]),
        ),
      ),
    );
  }
}
