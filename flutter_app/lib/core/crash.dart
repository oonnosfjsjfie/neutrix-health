// If the app closed by itself last time, Android's error (saved by MainActivity into nx_crash.txt) is shown
// once on the next start, with a Share button, so the real cause can be found and fixed.
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

class CrashReport {
  static final nav = GlobalKey<NavigatorState>();

  static Future<void> check() async {
    try {
      final dir = await getApplicationSupportDirectory();
      final f = File('${dir.path}/nx_crash.txt');
      if (!await f.exists()) return;
      final text = await f.readAsString();
      await f.delete();
      if (text.trim().isEmpty) return;
      // wait for the first screen
      await Future.delayed(const Duration(seconds: 2));
      final c = nav.currentContext;
      if (c == null || !c.mounted) return;
      await showDialog<void>(
        context: c,
        builder: (ctx) => AlertDialog(
          title: const Text('Neutrix closed last time'),
          content: const Text('Sorry about that. Please share this report so it can be fixed. It has no health data, only the app error.'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Not now')),
            FilledButton(
              onPressed: () {
                Navigator.pop(ctx);
                Share.share('Neutrix Flutter crash report\n\n$text', subject: 'Neutrix crash report');
              },
              child: const Text('Share report'),
            ),
          ],
        ),
      );
    } catch (_) {}
  }
}
