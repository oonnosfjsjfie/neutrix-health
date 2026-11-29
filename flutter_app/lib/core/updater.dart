// "Update available": each build publishes "versionCode: N" in the flutter-latest release notes. When N is
// higher than this app's build number, the app offers the update, downloads the APK itself and opens
// Android's Install screen (same signing key, so it installs over the old app and the data stays).
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../ui/theme.dart';

class Updater {
  static const build = int.fromEnvironment('BUILD_NUMBER');
  static const name = String.fromEnvironment('BUILD_NAME', defaultValue: 'dev');
  static const _api = 'https://api.github.com/repos/oonnosfjsjfie/neutrix-health/releases/tags/flutter-latest';
  static const _page = 'https://github.com/oonnosfjsjfie/neutrix-health/releases/tag/flutter-latest';
  static DateTime? _last;
  static int _snoozed = 0;

  /// The newer build number when there is one (no screens; used for the update notification).
  static Future<int?> latest() async {
    if (build == 0) return null;
    try {
      final r = await http.get(Uri.parse(_api), headers: {'Accept': 'application/vnd.github+json'}).timeout(const Duration(seconds: 20));
      if (r.statusCode != 200) return null;
      final m = RegExp(r'versionCode:\s*(\d+)').firstMatch('${(jsonDecode(r.body) as Map)['body'] ?? ''}');
      final v = m == null ? 0 : int.parse(m[1]!);
      return v > build ? v : null;
    } catch (_) {
      return null;
    }
  }

  /// 'new' | 'none' | 'error'. Shows the update sheet when there is a newer build.
  static Future<String> check(BuildContext context, {bool force = false}) async {
    if (!force && _last != null && DateTime.now().difference(_last!).inMinutes < 30) return 'skip';
    _last = DateTime.now();
    try {
      final r = await http.get(Uri.parse(_api), headers: {'Accept': 'application/vnd.github+json'}).timeout(const Duration(seconds: 20));
      if (r.statusCode != 200) return 'error';
      final j = jsonDecode(r.body) as Map<String, dynamic>;
      final m = RegExp(r'versionCode:\s*(\d+)').firstMatch('${j['body'] ?? ''}');
      final latest = m == null ? 0 : int.parse(m[1]!);
      if (latest == 0) return 'error';
      if (build == 0 || latest <= build) return 'none';
      if (!force && _snoozed == latest) return 'new';
      final apk = (j['assets'] as List? ?? []).whereType<Map>().firstWhere((a) => '${a['name']}'.endsWith('.apk'), orElse: () => {});
      if (context.mounted) _sheet(context, latest, '${apk['browser_download_url'] ?? ''}');
      return 'new';
    } catch (_) {
      return 'error';
    }
  }

  static void _sheet(BuildContext context, int latest, String url) {
    showModalBottomSheet(
      context: context,
      isDismissible: true,
      showDragHandle: true,
      builder: (_) => _UpdateSheet(latest: latest, url: url),
    ).then((_) => _snoozed = latest);
  }

  static Future<void> openPage() => launchUrl(Uri.parse(_page), mode: LaunchMode.externalApplication);
}

class _UpdateSheet extends StatefulWidget {
  final int latest;
  final String url;
  const _UpdateSheet({required this.latest, required this.url});
  @override
  State<_UpdateSheet> createState() => _UpdateSheetState();
}

class _UpdateSheetState extends State<_UpdateSheet> {
  double? progress;
  String msg = 'A new version of Neutrix Flutter is ready. Tap Update, then Install. Your data stays.';
  bool busy = false, done = false;
  String? file;

  Future<void> go() async {
    if (file != null) {
      await OpenFilex.open(file!, type: 'application/vnd.android.package-archive');
      return;
    }
    if (widget.url.isEmpty) {
      await Updater.openPage();
      return;
    }
    setState(() {
      busy = true;
      progress = 0;
      msg = 'Downloading the update…';
    });
    try {
      final req = await http.Client().send(http.Request('GET', Uri.parse(widget.url)));
      final total = req.contentLength ?? 0;
      final dir = await getTemporaryDirectory();
      final f = File('${dir.path}/NeutrixFlutter-update.apk');
      final sink = f.openWrite();
      var got = 0;
      await for (final chunk in req.stream) {
        sink.add(chunk);
        got += chunk.length;
        if (total > 0 && mounted) setState(() => progress = got / total);
      }
      await sink.close();
      file = f.path;
      if (!mounted) return;
      setState(() {
        busy = false;
        done = true;
        msg = 'Tap Install on the next screen. If Android asks, allow Neutrix Flutter to install apps.';
      });
      final r = await OpenFilex.open(f.path, type: 'application/vnd.android.package-archive');
      if (r.type != ResultType.done && mounted) setState(() => msg = 'Could not open the installer. Opening the download page instead…');
      if (r.type != ResultType.done) await Updater.openPage();
    } catch (_) {
      if (!mounted) return;
      setState(() {
        busy = false;
        msg = 'Could not download here. Opening the download page instead…';
      });
      await Updater.openPage();
    }
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('Update available', style: display(22, m.text)),
          const SizedBox(height: 8),
          Text(msg, style: TextStyle(color: m.muted, height: 1.45)),
          if (progress != null && !done) ...[
            const SizedBox(height: 16),
            ClipRRect(borderRadius: BorderRadius.circular(4), child: LinearProgressIndicator(value: progress == 0 ? null : progress, minHeight: 8, color: m.mint, backgroundColor: m.surface2)),
          ],
          const SizedBox(height: 18),
          Row(children: [
            Expanded(child: OutlinedButton(onPressed: busy ? null : () => Navigator.pop(context), child: const Text('Later'))),
            const SizedBox(width: 12),
            Expanded(child: FilledButton(onPressed: busy ? null : go, child: Text(done ? 'Install' : 'Update'))),
          ]),
        ]),
      ),
    );
  }
}
