// Screenshots of the app's screens with demo data, to compare them with the main app (run in CI only).
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/services.dart';

import 'package:neutrix_flutter/core/care.dart';
import 'package:neutrix_flutter/core/kv.dart';
import 'package:neutrix_flutter/screens/more.dart';
import 'package:neutrix_flutter/screens/issues.dart';
import 'package:neutrix_flutter/screens/shell.dart';
import 'package:neutrix_flutter/ui/theme.dart';

final _key = GlobalKey();

Future<void> _shot(WidgetTester t, String name) async {
  for (var i = 0; i < 8; i++) {
    await t.pump(const Duration(milliseconds: 150));
  }
  await t.pump(const Duration(milliseconds: 600));
  await t.runAsync(() async {
    final b = _key.currentContext!.findRenderObject() as RenderRepaintBoundary;
    final img = await b.toImage(pixelRatio: 1);
    final png = await img.toByteData(format: ui.ImageByteFormat.png);
    Directory('shots/out').createSync(recursive: true);
    File('shots/out/$name.png').writeAsBytesSync(png!.buffer.asUint8List());
  });
  debugPrint('shot $name');
  // let timers finish (update check, saving)
  await t.pumpWidget(const SizedBox());
  await t.pump(const Duration(seconds: 5));
}

Future<void> _app(WidgetTester t, Widget home, {double h = 915}) async {
  t.view.physicalSize = Size(412, h);
  t.view.devicePixelRatio = 1;
  await t.pumpWidget(RepaintBoundary(
    key: _key,
    child: MaterialApp(debugShowCheckedModeBanner: false, theme: buildTheme(false), darkTheme: buildTheme(true), themeMode: ThemeMode.dark, home: home),
  ));
}

void main() {
  setUpAll(() async {
    // the fonts (downloaded by the workflow): Google Fonts styles fall back to the plain family name
    Future<void> fam(String name, String prefix) async {
      final l = FontLoader(name);
      for (final f in Directory('shots/fonts').listSync().whereType<File>().where((f) => f.path.contains('/$prefix'))) {
        l.addFont(Future.value(ByteData.sublistView(f.readAsBytesSync())));
      }
      await l.load();
    }
    await fam('Inter', 'inter_');
    await fam('Bricolage Grotesque', 'brico_');
    await fam('Roboto', 'inter_');
    // Material icons, and colour emoji from the system
    final root = Platform.environment['FLUTTER_ROOT'] ?? '';
    final icons = File('$root/bin/cache/artifacts/material_fonts/MaterialIcons-Regular.otf');
    if (icons.existsSync()) {
      await (FontLoader('MaterialIcons')..addFont(Future.value(ByteData.sublistView(icons.readAsBytesSync())))).load();
    }
    final emoji = File('/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf');
    if (emoji.existsSync()) {
      for (final n in ['Noto Color Emoji', 'NotoColorEmoji']) {
        await (FontLoader(n)..addFont(Future.value(ByteData.sublistView(emoji.readAsBytesSync())))).load();
      }
    }
    final seed = jsonDecode(File('shots/kv_seed.json').readAsStringSync()) as Map<String, dynamic>;
    seed.forEach((k, v) => KV.i.set(k, '$v', fromSync: true));
    await Care.load();
  });

  dynamic shell(WidgetTester t) => t.state(find.byType(Shell));

  for (final h in [915.0, 2900.0]) {
    final tag = h > 1000 ? '_full' : '';
    testWidgets('home$tag', (t) async {
      await _app(t, const Shell(), h: h);
      shell(t).go(0);
      await _shot(t, 'home$tag');
    });
    testWidgets('medicines$tag', (t) async {
      await _app(t, const Shell(), h: h);
      shell(t).go(1);
      await _shot(t, 'medicines$tag');
    });
    testWidgets('tracker$tag', (t) async {
      await _app(t, const Shell(), h: h);
      shell(t).go(2);
      await _shot(t, 'tracker$tag');
    });
  }
  testWidgets('more', (t) async {
    await _app(t, const Shell());
    shell(t).go(0);
    await t.pump();
    showMore(t.element(find.byType(Shell)));
    await _shot(t, 'more');
  });
  testWidgets('issues', (t) async {
    await _app(t, const IssuesScreen(), h: 1500);
    await _shot(t, 'issues');
  });
}
