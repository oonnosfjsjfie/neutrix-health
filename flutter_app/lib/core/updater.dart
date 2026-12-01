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

/// Downloads the update APK. It keeps the part already downloaded, so closing the app (or the sheet) and
/// opening it again carries on from where it stopped instead of starting again.
class ApkDownload {
  ApkDownload._();
  static final progress = ValueNotifier<double?>(null); // 0..1 while downloading
  static Future<String?>? _job;
  static int _jobFor = 0;

  static Future<Directory> _dir() async {
    final d = Directory('${(await getTemporaryDirectory()).path}/update');
    await d.create(recursive: true);
    return d;
  }

  /// The finished APK for this build, if it was already downloaded.
  static Future<String?> ready(int latest) async {
    final f = File('${(await _dir()).path}/NeutrixFlutter-$latest.apk');
    return await f.exists() ? f.path : null;
  }

  /// How much of this build is already downloaded (0..1), or null.
  static Future<double?> partial(int latest) async {
    final d = await _dir();
    final part = File('${d.path}/NeutrixFlutter-$latest.part'), size = File('${d.path}/NeutrixFlutter-$latest.size');
    if (!await part.exists() || !await size.exists()) return null;
    final total = int.tryParse(await size.readAsString()) ?? 0;
    return total > 0 ? (await part.length()) / total : null;
  }

  /// Starts (or joins) the download; returns the APK's path.
  static Future<String?> get(int latest, String url) {
    if (_job != null && _jobFor == latest) return _job!;
    _jobFor = latest;
    _job = _run(latest, url).whenComplete(() => _job = null);
    return _job!;
  }

  static Future<String?> _run(int latest, String url) async {
    final d = await _dir();
    // old builds' files go
    await for (final e in d.list()) {
      if (e is File && !e.path.contains('NeutrixFlutter-$latest.')) await e.delete();
    }
    final done = await ready(latest);
    if (done != null) return done;
    final part = File('${d.path}/NeutrixFlutter-$latest.part'), size = File('${d.path}/NeutrixFlutter-$latest.size');
    var have = await part.exists() ? await part.length() : 0;
    final client = http.Client();
    try {
      // GitHub sends the file from another address: follow that by hand so the "start from here" header goes too
      var uri = Uri.parse(url);
      http.StreamedResponse res;
      for (var hop = 0;; hop++) {
        final req = http.Request('GET', uri)..followRedirects = false;
        if (have > 0) req.headers['Range'] = 'bytes=$have-';
        res = await client.send(req).timeout(const Duration(seconds: 30));
        final loc = res.headers['location'];
        if (res.statusCode >= 300 && res.statusCode < 400 && loc != null && hop < 6) {
          await res.stream.drain<void>();
          uri = uri.resolve(loc);
          continue;
        }
        break;
      }
      if (res.statusCode == 416) {
        await res.stream.drain<void>(); // already have everything
      } else if (res.statusCode == 206) {
        final total = have + (res.contentLength ?? 0);
        await size.writeAsString('$total');
        await _save(res, part, have, total, append: true);
      } else if (res.statusCode == 200) {
        final total = res.contentLength ?? 0; // the server sent the whole file: start the part again
        await size.writeAsString('$total');
        await _save(res, part, 0, total, append: false);
      } else {
        await res.stream.drain<void>();
        throw Exception('HTTP ${res.statusCode}');
      }
      final total = int.tryParse(await size.readAsString()) ?? 0;
      if (total > 0 && await part.length() != total) throw Exception('incomplete');
      final apk = await part.rename('${d.path}/NeutrixFlutter-$latest.apk');
      progress.value = 1;
      return apk.path;
    } finally {
      client.close();
    }
  }

  static Future<void> _save(http.StreamedResponse res, File part, int have, int total, {required bool append}) async {
    final raf = await part.open(mode: append ? FileMode.append : FileMode.write);
    var got = have;
    try {
      await for (final chunk in res.stream.timeout(const Duration(seconds: 45))) {
        await raf.writeFrom(chunk); // on disk straight away, so nothing is lost if the app is closed
        got += chunk.length;
        if (total > 0) progress.value = got / total;
      }
    } finally {
      await raf.close();
    }
  }
}

class _UpdateSheetState extends State<_UpdateSheet> {
  double? progress;
  String msg = 'A new version of Neutrix Flutter is ready. Tap Update, then Install. Your data stays.';
  bool busy = false, done = false;
  String? file;

  @override
  void initState() {
    super.initState();
    ApkDownload.progress.addListener(_tick);
    () async {
      final ready = await ApkDownload.ready(widget.latest);
      final part = await ApkDownload.partial(widget.latest);
      if (!mounted) return;
      if (ready != null) {
        setState(() {
          file = ready;
          done = true;
          msg = 'The update is downloaded. Tap Install. Your data stays.';
        });
      } else if (part != null && part > 0) {
        setState(() {
          progress = part;
          msg = 'Part of the update is already downloaded (${(part * 100).round()}%). Tap Carry on.';
        });
      }
    }();
  }

  void _tick() {
    if (mounted && busy) setState(() => progress = ApkDownload.progress.value);
  }

  @override
  void dispose() {
    ApkDownload.progress.removeListener(_tick);
    super.dispose();
  }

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
      msg = (progress ?? 0) > 0 ? 'Carrying on with the download…' : 'Downloading the update…';
      progress ??= 0;
    });
    try {
      final path = await ApkDownload.get(widget.latest, widget.url);
      if (path == null) throw Exception('no file');
      file = path;
      if (!mounted) return;
      setState(() {
        busy = false;
        done = true;
        msg = 'Tap Install on the next screen. If Android asks, allow Neutrix Flutter to install apps.';
      });
      final r = await OpenFilex.open(path, type: 'application/vnd.android.package-archive');
      if (r.type != ResultType.done && mounted) setState(() => msg = 'Could not open the installer. Opening the download page instead…');
      if (r.type != ResultType.done) await Updater.openPage();
    } catch (_) {
      final part = await ApkDownload.partial(widget.latest);
      if (!mounted) return;
      setState(() {
        busy = false;
        progress = part;
        msg = part != null && part > 0
            ? 'The download stopped at ${(part * 100).round()}%. Check the internet and tap Carry on.'
            : 'Could not download. Check the internet and tap Update to try again.';
      });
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
            ClipRRect(borderRadius: BorderRadius.circular(4), child: LinearProgressIndicator(value: progress == 0 && busy ? null : progress, minHeight: 8, color: m.mint, backgroundColor: m.surface2)),
            const SizedBox(height: 6),
            Text('${((progress ?? 0) * 100).round()}%', textAlign: TextAlign.right, style: TextStyle(color: m.muted, fontSize: 12.5, fontWeight: FontWeight.w700)),
          ],
          const SizedBox(height: 18),
          Row(children: [
            Expanded(child: OutlinedButton(onPressed: busy ? null : () => Navigator.pop(context), child: const Text('Later'))),
            const SizedBox(width: 12),
            Expanded(child: FilledButton(onPressed: busy ? null : go, child: Text(done ? 'Install' : (progress ?? 0) > 0 && !busy ? 'Carry on' : 'Update'))),
          ]),
        ]),
      ),
    );
  }
}
