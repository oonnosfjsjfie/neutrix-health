// Phone push (Firebase Cloud Messaging): family alerts and reminders arrive even when the app is closed.
// This phone's token is saved at pushTokens/{uid}; the server sends to it. When the app is open, Android doesn't
// show a push by itself, so it is shown here like the app's other alerts.
import 'dart:convert';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:http/http.dart' as http;

import 'cloud.dart';
import 'kv.dart';
import 'remind.dart';

class Push {
  Push._();
  static bool _started = false;
  static void Function(String page)? onOpen;

  static bool get on => KV.i.get('nxPushOn') == '1';

  static Future<void> start() async {
    final u = Cloud.i.user;
    if (_started || u == null) return;
    _started = true;
    try {
      final m = FirebaseMessaging.instance;
      final perm = await m.requestPermission();
      if (perm.authorizationStatus == AuthorizationStatus.denied) return;
      Future<void> save(String? t) async {
        if (t == null || t.isEmpty || Cloud.i.user == null) return;
        await FirebaseFirestore.instance.collection('pushTokens').doc(Cloud.i.user!.uid).set(
            {'tokens': FieldValue.arrayUnion([t]), 'updatedAt': FieldValue.serverTimestamp()}, SetOptions(merge: true));
        KV.i.set('nxPushOn', '1');
      }

      await save(await m.getToken());
      m.onTokenRefresh.listen(save);
      FirebaseMessaging.onMessage.listen((r) {
        final d = r.data;
        Remind.now('${d['key'] ?? 'push|${DateTime.now().millisecondsSinceEpoch}'}', r.notification?.title ?? '${d['title'] ?? 'Neutrix'}',
            r.notification?.body ?? '${d['body'] ?? ''}', where: where(d), distress: '${d['kind'] ?? ''}' == 'distress');
      });
      FirebaseMessaging.onMessageOpenedApp.listen((r) => onOpen?.call(where(r.data)));
      final first = await m.getInitialMessage();
      if (first != null) onOpen?.call(where(first.data));
    } catch (_) {
      _started = false;
    }
  }

  /// Where a tapped push opens: a Distress live map, or Family.
  static String where(Map<String, dynamic> d) {
    final p = '${d['page'] ?? ''}';
    return p.startsWith('distress.html') ? 'page:$p' : 'family';
  }

  /// Ask the server to send a family push: nudge | joined | alerts.
  static Future<void> ask(String kind, String share) async {
    try {
      final t = await FirebaseAuth.instance.currentUser?.getIdToken();
      if (t == null) return;
      await http.post(Uri.parse('$kServer/api/push/family'),
          headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer $t'}, body: jsonEncode({'share': share, 'kind': kind}));
    } catch (_) {}
  }
}
