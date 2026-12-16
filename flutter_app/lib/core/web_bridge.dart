// What the main app's pages ask the phone for (inside the Flutter app): open links in other apps, open / share the
// PDFs they make, the microphone, speech recognition and the voice. Used by every WebView in the app.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import 'cloud.dart';
import 'distress.dart';
import 'notes.dart';
import 'voice.dart';

class WebBridge {
  WebBridge._();

  static Future<File> _temp(String name, String b64) async {
    final dir = await getTemporaryDirectory();
    final safe = name.replaceAll(RegExp(r'[^\w.\- ]'), '_');
    final f = File('${dir.path}/${safe.isEmpty ? 'neutrix-file' : safe}');
    await f.writeAsBytes(base64Decode(b64));
    return f;
  }

  /// Returns the answer, or throws (the page gets an error).
  static Future<Object?> call(String call, Map<String, dynamic> a) async {
    switch (call) {
      case 'open':
        await launchUrl(Uri.parse('${a['url']}'), mode: LaunchMode.externalApplication);
        return true;
      case 'openFile':
        {
          final f = await _temp('${a['name'] ?? 'neutrix-file'}', '${a['b64'] ?? ''}');
          final r = await OpenFilex.open(f.path);
          if (r.type != ResultType.done) await Share.shareXFiles([XFile(f.path)]);
          return true;
        }
      case 'shareFile':
        {
          final f = await _temp('${a['name'] ?? 'neutrix-file'}', '${a['b64'] ?? ''}');
          await Share.shareXFiles([XFile(f.path)], text: '${a['text'] ?? ''}');
          return true;
        }
      case 'micPermission':
        return (await Permission.microphone.request()).isGranted;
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
          return await done.future.timeout(const Duration(seconds: 35), onTimeout: () => last);
        }
      case 'stopListen':
        await Voice.stopListening();
        return true;
      case 'speak':
        await Voice.sayAndWait('${a['text'] ?? ''}', lang: '${a['lang'] ?? 'en-IN'}');
        return true;
      case 'stopSpeak':
        await Voice.stop();
        return true;
      case 'notify':
        // a page's notification goes into the bell's history (like the main app)
        Notes.add(id: '${a['id'] ?? a['title']}', title: '${a['title'] ?? ''}', text: '${a['text'] ?? ''}', level: '${a['level'] ?? 'info'}',
            icon: '${a['icon'] ?? ''}', href: '${a['url'] ?? ''}', issue: '${a['issue'] ?? ''}'.isEmpty ? null : '${a['issue']}');
        return true;
      case 'reminders':
        return true; // the app makes its own reminders and alerts
      case 'getLocation':
        {
          if (!await Geolocator.isLocationServiceEnabled()) throw Exception('location off');
          var perm = await Geolocator.checkPermission();
          if (perm == LocationPermission.denied) perm = await Geolocator.requestPermission();
          if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) throw Exception('denied');
          final p = await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 20)));
          return {'lat': p.latitude, 'lng': p.longitude, 'acc': p.accuracy};
        }
      case 'shareText':
        await Share.share('${a['text'] ?? ''}');
        return true;
      case 'distressStop':
        await Distress.stop();
        return true;
      case 'webToken':
        {
          // The page signs in to Firebase as the same person (family sharing, the live map)
          final u = Cloud.i.user;
          if (u == null) throw Exception('not-signed-in');
          final id = await u.getIdToken();
          final r = await http
              .post(Uri.parse('$kServer/api/auth/web-token'), headers: {'Authorization': 'Bearer $id'})
              .timeout(const Duration(seconds: 75));
          final j = jsonDecode(r.body) as Map;
          if (j['ok'] != true) throw Exception('${j['message'] ?? 'no token'}');
          return {'token': j['token'], 'uid': u.uid};
        }
      case 'version':
        return 'Flutter';
    }
    throw Exception('not in this app: $call');
  }
}
