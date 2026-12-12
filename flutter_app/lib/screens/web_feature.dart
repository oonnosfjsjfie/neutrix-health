// A website feature shown inside the app: the 3D body view and the camera exercise coach are the website's own
// pages (the same as the first version), opened in a WebView with this person's data put in first.
// Everything the page saves comes back into the app (and syncs as usual); the coach's voice is the phone's.
import 'dart:async';
import 'dart:convert';

import 'package:file_selector/file_selector.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

import '../core/cloud.dart';
import '../core/kids.dart';
import '../core/kv.dart';
import '../core/local_web.dart';
import '../core/voice.dart';
import '../core/web_bridge.dart';
import '../ui/chrome.dart';
import '../ui/ml.dart';
import '../ui/theme.dart';
import 'issues.dart';
import 'shell.dart';

// Food Checker: the website's page (works offline from the bundled copy), checked against this person's reports.
void openFoodCheck(BuildContext context) {
  if (!Kids.guard(context, page: 'foodcheck.html')) return;
  Navigator.push(context, MaterialPageRoute(builder: (_) => WebFeature(title: T('Food Checker'), page: 'foodcheck.html')));
}

/// One of the main app's pages, inside the app (same design and functions as the main app).
void openPage(BuildContext context, String page, String title) {
  if (!Kids.guard(context, page: page)) return;
  Navigator.push(context, MaterialPageRoute(builder: (_) => WebFeature(title: title, page: page)));
}

void openBody3d(BuildContext context) {
  if (!Kids.guard(context, page: 'body3d.html')) return;
  Navigator.push(context, MaterialPageRoute(builder: (_) => const WebFeature(title: '3D View', page: 'body3d.html')));
}

Future<void> openCoach(BuildContext context) async {
  await [Permission.camera].request();
  if (context.mounted) await Navigator.push(context, MaterialPageRoute(builder: (_) => WebFeature(title: T('Exercise coach'), page: 'exercise.html', camera: true)));
  await Voice.stop();
}

class WebFeature extends StatefulWidget {
  /// The main-app page on screen now, for Emma.
  static ({Future<Map<String, dynamic>?> Function() snapshot, Future<String> Function(List) run})? get current {
    final t = _WebFeatureState.top;
    return t == null ? null : (snapshot: t.emmaSnapshot, run: t.emmaRun);
  }

  final String title, page;
  final bool camera;
  const WebFeature({super.key, required this.title, required this.page, this.camera = false});
  @override
  State<WebFeature> createState() => _WebFeatureState();
}

class _WebFeatureState extends State<WebFeature> {
  /// The main-app pages open now (the last is on top): Emma reads and uses the one on screen.
  static final List<_WebFeatureState> open = [];
  static _WebFeatureState? get top {
    for (final s in open.reversed) {
      final r = ModalRoute.of(s.context);
      if (s.mounted && (r?.isCurrent ?? false)) return s;
    }
    return null;
  }

  late final WebViewController c;
  StreamSubscription<(String, bool)>? _sub;
  final Map<int, Completer<String>> _runs = {};
  int _runSeq = 0;
  int progress = 0;
  bool seeded = false, failed = false;
  String origin = kServer; // the bundled pages (offline) when inside the APK, else the live website

  static bool _keep(String k) => k == 'neutrixDeviceKid' || (k.toLowerCase().startsWith('neutrix') && !k.startsWith('neutrixCloud') && !kDeviceOnly.contains(k));

  @override
  void initState() {
    super.initState();
    open.add(this);
    final params = WebViewPlatform.instance is AndroidWebViewPlatform
        ? AndroidWebViewControllerCreationParams()
        : const PlatformWebViewControllerCreationParams();
    c = WebViewController.fromPlatformCreationParams(params, onPermissionRequest: (req) => req.grant())
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(KV.i.get('neutrixTheme') == 'light' ? const Color(0xFFF2F7F5) : const Color(0xFF071417))
      ..addJavaScriptChannel('NxFlutter', onMessageReceived: (m) => _message(m.message))
      ..setNavigationDelegate(NavigationDelegate(
        onProgress: (p) {
          if (mounted) setState(() => progress = p);
        },
        onPageFinished: (url) {
          _track(url);
          _seeded();
        },
        onNavigationRequest: _navigate,
        onWebResourceError: (e) {
          if (e.isForMainFrame == true && mounted) setState(() => failed = true);
        },
      ));
    if (c.platform is AndroidWebViewController) {
      final a = c.platform as AndroidWebViewController;
      a.setMediaPlaybackRequiresUserGesture(false);
      // "Upload report" / "Take a photo" buttons on the pages
      a.setOnShowFileSelector((p) async {
        try {
          if (p.isCaptureEnabled) {
            final x = await ImagePicker().pickImage(source: ImageSource.camera, imageQuality: 85);
            return x == null ? [] : [Uri.file(x.path).toString()];
          }
          final List<XFile> files;
          if (p.mode == FileSelectorMode.openMultiple) {
            files = await openFiles();
          } else {
            final one = await openFile();
            files = one == null ? [] : [one];
          }
          return [for (final f in files) Uri.file(f.path).toString()];
        } catch (_) {
          return [];
        }
      });
    }
    // changes made elsewhere (Emma, another device) go into the page
    _sub = KV.i.changes.stream.listen((e) {
      final (k, _) = e;
      if (!seeded || !_keep(k) || _lastFromPage == k) return;
      c.runJavaScript('window.NxFlutterSet&&NxFlutterSet(${jsonEncode(k)},${jsonEncode(KV.i.get(k))})').catchError((_) {});
    });
    _begin();
  }

  String? _lastFromPage;

  @override
  void dispose() {
    open.remove(this);
    _sub?.cancel();
    Voice.stopListening();   // leaving the page turns the mic off
    for (final r in _runs.values) {
      if (!r.isCompleted) r.complete('the page was closed');
    }
    super.dispose();
  }

  /// What Emma sees on this page (the page's own Emma makes the list, like in the main app).
  Future<Map<String, dynamic>?> emmaSnapshot() async {
    try {
      dynamic r = await c.runJavaScriptReturningResult('JSON.stringify(window.NxAssistant?NxAssistant.snapshot():null)');
      for (var i = 0; i < 2 && r is String; i++) {
        r = jsonDecode(r);
      }
      if (r is Map) return Map<String, dynamic>.from(r);
    } catch (_) {}
    return null;
  }

  /// Emma's steps on this page (with the page's own moving pointer).
  Future<String> emmaRun(List actions) async {
    final id = ++_runSeq;
    final done = Completer<String>();
    _runs[id] = done;
    await c.runJavaScript('(window.NxAssistant?NxAssistant.run(${jsonEncode(actions)}):Promise.resolve("not ready"))'
        '.then(function(r){NxFlutter.postMessage(JSON.stringify({emmaDone:$id,r:String(r||"done")}))})'
        '.catch(function(e){NxFlutter.postMessage(JSON.stringify({emmaDone:$id,r:"failed: "+e}))})');
    return done.future.timeout(const Duration(seconds: 40), onTimeout: () => 'still working');
  }

  // Links to the app's main screens go back to them (the tabs, My issues); everything else stays in this page
  Future<NavigationDecision> _navigate(NavigationRequest r) async {
    final u = Uri.tryParse(r.url);
    if (u == null || !seeded || !r.isMainFrame) return NavigationDecision.navigate;
    if (!r.url.startsWith(origin)) {
      if (r.url.startsWith('about:') || r.url.startsWith('data:') || r.url.startsWith('blob:')) return NavigationDecision.navigate;
      try {
        await WebBridge.call('open', {'url': r.url});
      } catch (_) {}
      return NavigationDecision.prevent;
    }
    final page = u.pathSegments.isEmpty ? '' : u.pathSegments.last;
    const tabs = {'index.html': 0, 'schedule.html': 1, 'tracking.html': 2};
    if (tabs.containsKey(page) || page == 'issues.html' || page == 'home.html' || page == 'signin.html' || page == '') {
      if (!mounted) return NavigationDecision.prevent;
      final nav = Navigator.of(context);
      nav.popUntil((r) => r.isFirst);
      final host = Shell.host;
      if (tabs.containsKey(page) && host != null) {
        Shell.goTab(host, tabs[page]!);
      } else if (page == 'issues.html') {
        nav.push(MaterialPageRoute(builder: (_) => const IssuesScreen()));
      }
      return NavigationDecision.prevent;
    }
    return NavigationDecision.navigate;
  }

  // 1. open a blank page on the same address, 2. put this person's data in, 3. open the feature
  Future<void> _begin() async {
    origin = await LocalWeb.start() ? LocalWeb.base : kServer;
    seeded = false;
    await c.loadRequest(Uri.parse(origin == kServer ? '$kServer/firebase-config.js' : '$origin/_nx_blank'));
  }

  // The pages opened inside this screen (not the blank start page), so Back never lands on the blank page
  final List<String> _pages = [];
  bool _goingBack = false;
  void _track(String url) {
    if (url.endsWith('/_nx_blank') || url.contains('/firebase-config.js')) return;
    if (_goingBack) {
      _goingBack = false;
      if (_pages.isNotEmpty) _pages.removeLast();
      return;
    }
    if (_pages.isEmpty || _pages.last != url) _pages.add(url);
  }

  Future<void> _seeded() async {
    if (seeded) return;
    seeded = true;
    final data = <String, String>{};
    for (final k in KV.i.keys) {
      if (k.toLowerCase().startsWith('neutrix')) data[k] = KV.i.get(k)!;
    }
    // Firebase web settings for pages that read the database themselves (the Distress live map)
    final fb = KV.i.get('nxFbConfig');
    if (fb != null && !fb.contains('PASTE')) data['nxFbConfig'] = fb;
    // the parent's choices for an under-18 account (the page shows the same locks)
    for (final k in ['neutrixKidStatus', 'neutrixKidStatusAt', 'neutrixDeviceKid']) {
      final v = KV.i.get(k);
      if (v != null) data[k] = v;
    }
    data['neutrix_authenticated'] = 'true';
    if (Cloud.i.user?.email != null) data['neutrix_user_email'] = Cloud.i.user!.email!;
    // the person's data (the app's copy); the pages' own device settings stay
    final js = 'try{const d=${jsonEncode(data)};'
        'for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(/^neutrix/i.test(k)&&!(k in d))localStorage.removeItem(k);}'
        'for(const k in d)localStorage.setItem(k,d[k]);sessionStorage.setItem("nxEmbed","1");sessionStorage.setItem("nxIntro","1");}catch(e){}';
    try {
      await c.runJavaScript(js);
    } catch (_) {}
    // page?its=params&embed=flutter#part
    final hash = widget.page.contains('#') ? widget.page.substring(widget.page.indexOf('#')) : '';
    final path = widget.page.replaceFirst(hash, '');
    await c.loadRequest(Uri.parse('$origin/$path${path.contains('?') ? '&' : '?'}embed=flutter$hash'));
  }

  void _message(String raw) {
    try {
      final m = jsonDecode(raw) as Map<String, dynamic>;
      if (m['emmaDone'] != null) {
        final r = _runs.remove((m['emmaDone'] as num).toInt());
        if (r != null && !r.isCompleted) r.complete('${m['r'] ?? 'done'}');
      } else if (m['say'] != null) {
        Voice.say('${m['say']}', lang: '${m['lang'] ?? 'en-IN'}');
      } else if (m['set'] is String && _keep(m['set'])) {
        _lastFromPage = m['set'];
        KV.i.set(m['set'], '${m['v']}');
        _lastFromPage = null;
      } else if (m['remove'] is String && _keep(m['remove'])) {
        _lastFromPage = m['remove'];
        KV.i.remove(m['remove']);
        _lastFromPage = null;
      } else if (m['call'] is String) {
        final id = m['id'];
        WebBridge.call('${m['call']}', (m['args'] as Map?)?.cast<String, dynamic>() ?? {}).then(
          (v) => c.runJavaScript('window.NxFlutterReply&&NxFlutterReply(${jsonEncode(id)},true,${jsonEncode(v)})'),
          onError: (e) => c.runJavaScript('window.NxFlutterReply&&NxFlutterReply(${jsonEncode(id)},false,${jsonEncode('$e')})'),
        );
      }
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (did, _) async {
        if (did) return;
        // back inside the page only if there is a real page before this one; otherwise close the screen
        if (seeded && _pages.length >= 2 && await c.canGoBack()) {
          _goingBack = true;
          await c.goBack();
        } else {
          await Voice.stop();
          if (context.mounted) Navigator.of(context).pop();
        }
      },
      child: Scaffold(
        // the main app's top bar (page name, the issue, bell, your picture)
        appBar: NxAppBar(title: widget.title),
        body: failed
            ? Center(
                child: Padding(
                  padding: const EdgeInsets.all(32),
                  child: Column(mainAxisSize: MainAxisSize.min, children: [
                    const Text('📶', style: TextStyle(fontSize: 40)),
                    const SizedBox(height: 10),
                    Text('${widget.title} could not open. Check the internet and try again.', style: display(20, m.text, weight: FontWeight.w700), textAlign: TextAlign.center),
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
                if (progress < 100) Positioned(top: 0, left: 0, right: 0, child: LinearProgressIndicator(value: progress / 100, minHeight: 3, color: m.mint)),
                if (!seeded || progress < 30) Container(color: m.bg, child: Center(child: CircularProgressIndicator(color: m.mint))),
              ]),
      ),
    );
  }
}
