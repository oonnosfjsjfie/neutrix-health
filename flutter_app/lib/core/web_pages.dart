// Live updates for the pages, like the main app: when the website changes, GitHub publishes "web-latest" (web.zip).
// The app downloads it quietly, then shows "Update ready · Update now". The new pages are served by LocalWeb from the
// phone's storage; anything not in the zip (3D library, body-tracking model) still comes from the APK.
import 'dart:convert';
import 'dart:io';

import 'package:archive/archive.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'package:path_provider/path_provider.dart';

import 'local_web.dart';

class WebPages {
  static const _api = 'https://api.github.com/repos/oonnosfjsjfie/neutrix-health/releases/tags/web-latest';
  static String bundledSha = '';
  static String activeSha = '';
  /// A downloaded update waiting for "Update now" (or the next start).
  static final ready = ValueNotifier<String?>(null);
  static bool _busy = false;
  static DateTime? _last;

  static Future<Directory> _base() async => Directory('${(await getApplicationSupportDirectory()).path}/web_live');

  /// At start: use the newest pages on the phone (a waiting update is switched on now).
  static Future<void> init() async {
    try {
      final b = jsonDecode(await rootBundle.loadString('assets/web/nx-build.json')) as Map<String, dynamic>;
      bundledSha = '${b['sha'] ?? ''}';
    } catch (_) {}
    activeSha = bundledSha;
    try {
      final base = await _base();
      final pending = File('${base.path}/pending');
      final active = File('${base.path}/active');
      if (await pending.exists()) {
        final sha = (await pending.readAsString()).trim();
        if (await Directory('${base.path}/$sha').exists()) await active.writeAsString(sha);
        await pending.delete();
      }
      if (await active.exists()) {
        final sha = (await active.readAsString()).trim();
        final dir = Directory('${base.path}/$sha');
        if (sha.isNotEmpty && sha != bundledSha && await File('${dir.path}/index.html').exists()) {
          LocalWeb.diskRoot = dir.path;
          activeSha = sha;
        }
      }
      // Remove older downloads
      if (await base.exists()) {
        await for (final e in base.list()) {
          if (e is Directory && !e.path.endsWith('/$activeSha')) {
            try {
              await e.delete(recursive: true);
            } catch (_) {}
          }
        }
      }
    } catch (e) {
      debugPrint('[web pages] init: $e');
    }
  }

  /// 'ready' | 'none' | 'error' | 'skip'
  static Future<String> check({bool force = false}) async {
    if (_busy) return 'skip';
    if (ready.value != null) { await apply(); return 'ready'; }
    if (!force && _last != null && DateTime.now().difference(_last!).inMinutes < 2) return 'skip';
    _last = DateTime.now();
    _busy = true;
    try {
      final r = await http.get(Uri.parse(_api), headers: {'Accept': 'application/vnd.github+json'}).timeout(const Duration(seconds: 20));
      if (r.statusCode != 200) throw Exception('GitHub check failed (${r.statusCode})');
      final j = jsonDecode(r.body) as Map<String, dynamic>;
      final m = RegExp(r'webBuild:\s*(\w+)').firstMatch('${j['body'] ?? ''}');
      final zip = (j['assets'] as List? ?? []).whereType<Map>().firstWhere((a) => a['name'] == 'web.zip', orElse: () => {});
      if (m == null || zip.isEmpty) throw Exception('no web.zip');
      final sha = m[1]!;
      if (sha == activeSha) return 'none';
      final z = await http.get(Uri.parse('${zip['browser_download_url']}')).timeout(const Duration(minutes: 3));
      if (z.statusCode != 200 || z.bodyBytes.length < 10000) throw Exception('download failed (${z.statusCode})');
      final base = await _base();
      final dir = Directory('${base.path}/$sha');
      if (await dir.exists()) await dir.delete(recursive: true);
      await dir.create(recursive: true);
      final arch = ZipDecoder().decodeBytes(z.bodyBytes);
      for (final f in arch.files) {
        final name = f.name.replaceAll('\\', '/');
        if (name.contains('..') || name.startsWith('/')) continue;
        if (f.isFile) {
          final out = File('${dir.path}/$name');
          await out.parent.create(recursive: true);
          await out.writeAsBytes(f.content as List<int>);
        }
      }
      if (!await File('${dir.path}/index.html').exists()) throw Exception('bad web.zip');
      await File('${base.path}/pending').writeAsString(sha);
      ready.value = sha;
      await apply();                    // use them now: the next page opened is the new version
      return 'ready';
    } catch (e) {
      debugPrint('[web pages] $e');
      return 'error';
    } finally {
      _busy = false;
    }
  }

  /// "Update now": switch to the downloaded pages straight away.
  static Future<bool> apply() async {
    final sha = ready.value;
    if (sha == null) return false;
    final base = await _base();
    final dir = '${base.path}/$sha';
    await File('${base.path}/active').writeAsString(sha);
    try {
      await File('${base.path}/pending').delete();
    } catch (_) {}
    LocalWeb.diskRoot = dir;
    activeSha = sha;
    ready.value = null;
    return true;
  }
}
