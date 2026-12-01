// A tiny web server inside the app (only reachable from this phone: 127.0.0.1) that serves the website's pages
// bundled in the APK (assets/web, copied from frontend/ when the app is built). The 3D View and the exercise coach
// run from it, so they work offline, with the 3D library and the body-tracking model bundled too.
import 'dart:io';

import 'package:flutter/services.dart';

class LocalWeb {
  static HttpServer? _server;

  /// A newer copy of the pages downloaded by the app (WebPages). Files missing there come from the APK.
  static String? diskRoot;
  static const port = 47621;
  static String get base => 'http://127.0.0.1:$port';

  static const _types = {
    'html': 'text/html; charset=utf-8', 'js': 'text/javascript; charset=utf-8', 'mjs': 'text/javascript; charset=utf-8',
    'css': 'text/css; charset=utf-8', 'json': 'application/json', 'wasm': 'application/wasm', 'png': 'image/png',
    'jpg': 'image/jpeg', 'jpeg': 'image/jpeg', 'svg': 'image/svg+xml', 'webp': 'image/webp', 'ico': 'image/x-icon',
    'woff2': 'font/woff2', 'bin': 'application/octet-stream', 'task': 'application/octet-stream', 'glb': 'model/gltf-binary',
    'webmanifest': 'application/manifest+json', 'txt': 'text/plain; charset=utf-8',
  };

  /// True when the pages are inside this APK.
  static Future<bool> available() async {
    try {
      await rootBundle.load('assets/web/body3d.html');
      return true;
    } catch (_) {
      return false;
    }
  }

  static Future<bool> start() async {
    if (_server != null) return true;
    if (!await available()) return false;
    try {
      _server = await HttpServer.bind(InternetAddress.loopbackIPv4, port, shared: true);
    } catch (_) {
      return false;
    }
    _server!.listen((req) async {
      final res = req.response;
      try {
        var path = Uri.decodeComponent(req.uri.path);
        if (path == '/_nx_blank') {
          res.headers.contentType = ContentType.html;
          res.write('<!doctype html><title>Neutrix</title>');
        } else {
          if (path.endsWith('/')) path += 'index.html';
          if (path.contains('..')) throw Exception('bad path');
          final ext = path.split('.').last.toLowerCase();
          res.headers.set('Content-Type', _types[ext] ?? 'application/octet-stream');
          res.headers.set('Cache-Control', 'no-cache');
          final disk = diskRoot == null ? null : File('$diskRoot$path');
          if (disk != null && await disk.exists()) {
            res.add(await disk.readAsBytes());
          } else {
            final data = await rootBundle.load('assets/web$path');
            res.add(data.buffer.asUint8List(data.offsetInBytes, data.lengthInBytes));
          }
        }
      } catch (_) {
        res.statusCode = 404;
      }
      await res.close();
    });
    return true;
  }
}
