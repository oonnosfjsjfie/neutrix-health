// A website feature shown inside the app: the 3D body view and the camera exercise coach are the website's own
// pages (the same as the first version), opened in a WebView with this person's data put in first.
// Everything the page saves comes back into the app (and syncs as usual); the coach's voice is the phone's.
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

import '../core/cloud.dart';
import '../core/kv.dart';
import '../core/local_web.dart';
import '../core/voice.dart';
import '../ui/ml.dart';
import '../ui/theme.dart';

// Food Checker: the website's page (works offline from the bundled copy), checked against this person's reports.
void openFoodCheck(BuildContext context) => Navigator.push(context, MaterialPageRoute(builder: (_) => WebFeature(title: T('Food Checker'), page: 'foodcheck.html')));

void openBody3d(BuildContext context) => Navigator.push(context, MaterialPageRoute(builder: (_) => const WebFeature(title: '3D View', page: 'body3d.html')));

Future<void> openCoach(BuildContext context) async {
  await [Permission.camera].request();
  if (context.mounted) await Navigator.push(context, MaterialPageRoute(builder: (_) => WebFeature(title: T('Exercise coach'), page: 'exercise.html', camera: true)));
  await Voice.stop();
}

class WebFeature extends StatefulWidget {
  final String title, page;
  final bool camera;
  const WebFeature({super.key, required this.title, required this.page, this.camera = false});
  @override
  State<WebFeature> createState() => _WebFeatureState();
}

class _WebFeatureState extends State<WebFeature> {
  late final WebViewController c;
  int progress = 0;
  bool seeded = false, failed = false;
  String origin = kServer; // the bundled pages (offline) when inside the APK, else the live website

  static bool _keep(String k) =>
      k.toLowerCase().startsWith('neutrix') && !k.startsWith('neutrixCloud') && !kDeviceOnly.contains(k);

  @override
  void initState() {
    super.initState();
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
        onPageFinished: (_) => _seeded(),
        onWebResourceError: (e) {
          if (e.isForMainFrame == true && mounted) setState(() => failed = true);
        },
      ));
    if (c.platform is AndroidWebViewController) {
      (c.platform as AndroidWebViewController).setMediaPlaybackRequiresUserGesture(false);
    }
    _begin();
  }

  // 1. open a blank page on the same address, 2. put this person's data in, 3. open the feature
  Future<void> _begin() async {
    origin = await LocalWeb.start() ? LocalWeb.base : kServer;
    seeded = false;
    await c.loadRequest(Uri.parse(origin == kServer ? '$kServer/firebase-config.js' : '$origin/_nx_blank'));
  }

  Future<void> _seeded() async {
    if (seeded) return;
    seeded = true;
    final data = <String, String>{};
    for (final k in KV.i.keys) {
      if (k.toLowerCase().startsWith('neutrix')) data[k] = KV.i.get(k)!;
    }
    data['neutrix_authenticated'] = 'true';
    if (Cloud.i.user?.email != null) data['neutrix_user_email'] = Cloud.i.user!.email!;
    final js = 'try{localStorage.clear();sessionStorage.setItem("nxEmbed","1");sessionStorage.setItem("nxIntro","1");'
        'const d=${jsonEncode(data)};for(const k in d)localStorage.setItem(k,d[k]);}catch(e){}';
    try {
      await c.runJavaScript(js);
    } catch (_) {}
    await c.loadRequest(Uri.parse('$origin/${widget.page}?embed=flutter'));
  }

  void _message(String raw) {
    try {
      final m = jsonDecode(raw) as Map<String, dynamic>;
      if (m['say'] != null) {
        Voice.say('${m['say']}', lang: '${m['lang'] ?? 'en-IN'}');
      } else if (m['set'] is String && _keep(m['set'])) {
        KV.i.set(m['set'], '${m['v']}');
      } else if (m['remove'] is String && _keep(m['remove'])) {
        KV.i.remove(m['remove']);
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
        if (await c.canGoBack() && seeded) {
          await c.goBack();
        } else {
          await Voice.stop();
          if (context.mounted) Navigator.of(context).pop();
        }
      },
      child: Scaffold(
        appBar: AppBar(
          title: Text(widget.title),
          actions: [IconButton(onPressed: () => c.reload(), icon: Icon(Icons.refresh), tooltip: T('Reload'))],
          bottom: progress < 100 ? PreferredSize(preferredSize: const Size.fromHeight(3), child: LinearProgressIndicator(value: progress / 100, minHeight: 3, color: m.mint)) : null,
        ),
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
                if (!seeded || progress < 30) Container(color: m.bg, child: Center(child: CircularProgressIndicator(color: m.mint))),
              ]),
      ),
    );
  }
}
