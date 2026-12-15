// Neutrix account + online saving, using exactly the same Firestore layout as the website
// (neutrix-cloud.js): users/{uid}/store/{encodeURIComponent(key)} = { k, v, n, t } and big values split
// into users/{uid}/chunks/{id}~{i}. So data added here shows on the website and the web app, and back.
import 'dart:async';
import 'dart:convert';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:http/http.dart' as http;

import 'kv.dart';
import 'push.dart';

const String kServer = 'https://neutrix-health.onrender.com';
const int kChunk = 250000; // characters per Firestore document, same as the website

const Set<String> kDeviceOnly = {
  'neutrix_authenticated', 'neutrixTheme', 'neutrixLang', 'neutrixUiLang', 'neutrixChatOpen', 'neutrixActiveIssue', 'neutrixActivePerson',
  'neutrixCloudDirty', 'neutrixCloudPull', 'neutrixCloudUid', 'neutrixCloudProfile', 'neutrixCloudContact',
  'neutrixDeviceKid',   // this phone was used by a child's account (never synced: it belongs to the phone)
};

bool isSynced(String key) => key.toLowerCase().startsWith('neutrix') && !kDeviceOnly.contains(key);

/// The same id the website makes: encodeURIComponent(key) with dots as %2E.
String docId(String key) {
  const keep = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_!~*'()";
  final out = StringBuffer();
  for (final rune in key.runes) {
    final ch = String.fromCharCode(rune);
    if (keep.contains(ch)) {
      out.write(ch);
    } else {
      for (final b in utf8.encode(ch)) {
        out.write('%${b.toRadixString(16).toUpperCase().padLeft(2, '0')}');
      }
    }
  }
  return out.toString();
}

class Cloud extends ChangeNotifier {
  Cloud._();
  static final Cloud i = Cloud._();

  bool ready = false;
  String? error;
  User? user;

  /// Signed in with email + password but the email is not confirmed yet (new accounts only).
  User? pending;

  // Email + password accounts made from 2 Dec 2026 must confirm their email first. Google accounts are verified by Google.
  static final _verifyFrom = DateTime.utc(2026, 12, 2, 7);
  static bool needsVerify(User? u) {
    if (u == null || u.emailVerified) return false;
    final passwordOnly = u.providerData.every((p) => p.providerId == 'password');
    if (!passwordOnly) return false;
    final made = u.metadata.creationTime ?? DateTime.now();
    return !made.toUtc().isBefore(_verifyFrom);
  }
  void _take(User? u) {
    if (needsVerify(u)) { pending = u; user = null; } else { pending = null; user = u; }
  }
  bool syncing = false;
  DateTime? lastSync;
  Timer? _flushTimer;
  Timer? _pullTimer;

  FirebaseFirestore get _db => FirebaseFirestore.instance;
  CollectionReference<Map<String, dynamic>> _store(String uid) => _db.collection('users').doc(uid).collection('store');
  CollectionReference<Map<String, dynamic>> _chunks(String uid) => _db.collection('users').doc(uid).collection('chunks');

  // ---------- start ----------
  Future<void> start() async {
    KV.i.onLocalChange = (key) {
      if (!isSynced(key)) return;
      final d = _dirty();
      d[key] = DateTime.now().millisecondsSinceEpoch;
      KV.i.setJson('neutrixCloudDirty', d);
      _flushTimer?.cancel();
      _flushTimer = Timer(const Duration(milliseconds: 1500), () => flush());
    };
    try {
      final cfg = await _config();
      if (cfg == null) throw Exception('Could not reach the Neutrix server for the sign-in settings.');
      await Firebase.initializeApp(
        options: FirebaseOptions(
          apiKey: cfg['apiKey'] ?? '',
          // This app's own Firebase Android app id (public; registered with its signing fingerprint for Google sign-in)
          appId: (cfg['projectId'] ?? '') == 'neutrix-health' ? '1:164234679645:android:cc0d4e66066632c6ca04b4' : (cfg['appId'] ?? ''),
          messagingSenderId: cfg['messagingSenderId'] ?? '',
          projectId: cfg['projectId'] ?? '',
          storageBucket: cfg['storageBucket'],
          authDomain: cfg['authDomain'],
        ),
      );
      ready = true;
      _take(FirebaseAuth.instance.currentUser);
      FirebaseAuth.instance.authStateChanges().listen((u) {
        _take(u);
        notifyListeners();
      });
      if (user != null) {
        unawaited(pull());
        _startTimers();
      }
    } catch (e) {
      error = '$e';
    }
    notifyListeners();
  }

  /// Firebase web settings: from the live server (same as the website), with a copy kept for offline starts.
  Future<Map<String, String>?> _config() async {
    Map<String, String>? saved;
    final raw = KV.i.json('nxFbConfig');
    if (raw is Map && raw['apiKey'] is String && !(raw['apiKey'] as String).contains('PASTE')) {
      saved = raw.map((k, v) => MapEntry('$k', '$v'));
    }
    Future<Map<String, String>?> fetch() async {
      try {
        final r = await http.get(Uri.parse('$kServer/firebase-config.js')).timeout(const Duration(seconds: 60));
        final m = RegExp(r'NEUTRIX_FIREBASE_CONFIG\s*=\s*(\{[\s\S]*\})').firstMatch(r.body);
        if (m == null) return null;
        final j = (jsonDecode(m.group(1)!) as Map).map((k, v) => MapEntry('$k', '$v'));
        if ((j['apiKey'] ?? '').isEmpty || j['apiKey']!.contains('PASTE')) return null;
        KV.i.setJson('nxFbConfig', j);
        return j;
      } catch (_) {
        return null;
      }
    }

    if (saved != null) {
      unawaited(fetch());
      return saved;
    }
    return fetch();
  }

  void _startTimers() {
    _pullTimer?.cancel();
    _pullTimer = Timer.periodic(const Duration(seconds: 60), (_) => pull());
  }

  // ---------- accounts used on this phone (Switch account) ----------
  // Only who they are (never passwords or tokens). 'nxAccounts' is not synced and survives sign-out.
  List<Map<String, dynamic>> get accounts {
    final a = KV.i.json('nxAccounts');
    return a is List ? a.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList() : <Map<String, dynamic>>[];
  }
  void _remember(User u, String? name) {
    final via = u.providerData.any((p) => p.providerId == 'google.com') ? 'google' : 'password';
    final list = accounts.where((a) => a['uid'] != u.uid).toList();
    list.insert(0, {'uid': u.uid, 'email': u.email ?? '', 'name': name ?? u.displayName ?? '', 'photo': u.photoURL ?? '', 'via': via, 'at': DateTime.now().millisecondsSinceEpoch});
    KV.i.set('nxAccounts', jsonEncode(list.take(8).toList()));
  }
  void forgetAccount(String uid) => KV.i.set('nxAccounts', jsonEncode(accounts.where((a) => a['uid'] != uid).toList()));
  /// The account the sign-in screen should offer first after "Switch account" (null = add a new one).
  Map<String, dynamic>? switchHint;
  Future<void> switchTo(Map<String, dynamic>? acc) async {
    switchHint = acc ?? {'add': true};
    await signOut();
  }

  // ---------- sign in / out ----------
  Future<void> signIn(String email, String password) async {
    final cred = await FirebaseAuth.instance.signInWithEmailAndPassword(email: email.trim(), password: password);
    if (needsVerify(cred.user)) { _take(cred.user); notifyListeners(); return; }
    await _afterSignIn(cred.user!, null);
  }

  // ---------- confirm your email ----------
  DateTime _lastSent = DateTime.fromMillisecondsSinceEpoch(0);
  /// Seconds to wait before another email can be sent (0 = sent now).
  Future<int> resendVerify() async {
    final u = pending;
    if (u == null) return 0;
    final wait = 30 - DateTime.now().difference(_lastSent).inSeconds;
    if (wait > 0) return wait;
    await u.sendEmailVerification();
    _lastSent = DateTime.now();
    return 0;
  }
  /// True once the email is confirmed (and the person is signed in).
  Future<bool> checkVerified() async {
    final u = pending;
    if (u == null) return user != null;
    await u.reload();
    final fresh = FirebaseAuth.instance.currentUser;
    if (fresh == null || !fresh.emailVerified) return false;
    await fresh.getIdToken(true);
    pending = null;
    await _afterSignIn(fresh, _pendingName);
    return true;
  }
  String? _pendingName;
  Future<void> cancelVerify() async {
    pending = null;
    await FirebaseAuth.instance.signOut();
    notifyListeners();
  }

  Future<void> signUp(String name, String email, String password) async {
    final cred = await FirebaseAuth.instance.createUserWithEmailAndPassword(email: email.trim(), password: password);
    if (name.trim().isNotEmpty) await cred.user!.updateDisplayName(name.trim());
    if (needsVerify(cred.user)) {
      _pendingName = name.trim();
      try { await cred.user!.sendEmailVerification(); _lastSent = DateTime.now(); } catch (_) {}
      _take(cred.user);
      notifyListeners();
      return;
    }
    await _afterSignIn(cred.user!, name.trim());
  }

  // Google: the phone's own account picker, then the same Firebase account as on the website
  static const _webClientId = String.fromEnvironment('GOOGLE_WEB_CLIENT_ID');
  GoogleSignIn get _google => GoogleSignIn(scopes: const ['email'], serverClientId: _webClientId.isEmpty ? null : _webClientId);

  /// Returns false when the person closed the account picker.
  Future<bool> signInGoogle() async {
    // forget the last Google account first, so the phone always asks which account to use
    try {
      await _google.signOut();
    } catch (_) {}
    final acc = await _google.signIn();
    if (acc == null) return false;
    final a = await acc.authentication;
    if (a.idToken == null) throw Exception('Google sign-in is not set up for this app yet.');
    final cred = await FirebaseAuth.instance.signInWithCredential(GoogleAuthProvider.credential(idToken: a.idToken, accessToken: a.accessToken));
    await _afterSignIn(cred.user!, cred.user!.displayName);
    return true;
  }

  Future<void> resetPassword(String email) => FirebaseAuth.instance.sendPasswordResetEmail(email: email.trim());

  Future<void> _afterSignIn(User u, String? name) async {
    final prev = KV.i.get('neutrixCloudUid');
    if (prev != null && prev != u.uid) _clearLocal();
    await _db.collection('users').doc(u.uid).set({
      'name': name ?? u.displayName ?? '',
      'email': u.email ?? '',
      'lastLogin': FieldValue.serverTimestamp(),
    }, SetOptions(merge: true));
    KV.i.set('neutrixCloudUid', u.uid);
    KV.i.set('neutrix_authenticated', 'true');
    _remember(u, name);
    switchHint = null;
    user = u;
    await pull(full: true);
    _startTimers();
    notifyListeners();
  }

  Future<void> signOut() async {
    try {
      await flush();
    } catch (_) {}
    // this phone stops getting this account's notifications
    try {
      await Push.stop();
    } catch (_) {}
    await FirebaseAuth.instance.signOut();
    try {
      await _google.signOut();
    } catch (_) {}
    _clearLocal();
    _pullTimer?.cancel();
    user = null;
    pending = null;
    notifyListeners();
  }

  void _clearLocal() {
    for (final k in KV.i.keys.toList()) {
      if (isSynced(k)) KV.i.remove(k, fromSync: true);
    }
    for (final k in ['neutrixCloudDirty', 'neutrixCloudPull', 'neutrixCloudUid', 'neutrix_authenticated', 'neutrixActiveIssue', 'neutrixActivePerson']) {
      KV.i.remove(k, fromSync: true);
    }
  }

  // ---------- upload ----------
  Map<String, dynamic> _dirty() {
    final d = KV.i.json('neutrixCloudDirty');
    return d is Map<String, dynamic> ? Map<String, dynamic>.from(d) : <String, dynamic>{};
  }

  Future<void>? _flushing;
  Future<void> flush() {
    final f = _flushing;
    if (f != null) return f;
    final run = _doFlush().whenComplete(() => _flushing = null);
    _flushing = run;
    return run;
  }

  Future<void> _doFlush() async {
    final u = user;
    if (u == null || !ready) return;
    final dirty = _dirty();
    for (final key in dirty.keys.toList()) {
      final marked = dirty[key];
      final value = KV.i.get(key);
      final id = docId(key);
      final ts = FieldValue.serverTimestamp();
      if (value == null) {
        await _store(u.uid).doc(id).set({'k': key, 'v': null, 'n': 0, 't': ts});
      } else if (value.length <= kChunk) {
        await _store(u.uid).doc(id).set({'k': key, 'v': value, 'n': 0, 't': ts});
      } else {
        final parts = (value.length / kChunk).ceil();
        for (var p = 0; p < parts; p++) {
          final end = (p + 1) * kChunk > value.length ? value.length : (p + 1) * kChunk;
          await _chunks(u.uid).doc('$id~$p').set({'v': value.substring(p * kChunk, end)});
        }
        await _store(u.uid).doc(id).set({'k': key, 'v': null, 'n': parts, 't': ts});
      }
      final now = _dirty();
      if (now[key] == marked) {
        now.remove(key);
        KV.i.set('neutrixCloudDirty', jsonEncode(now), fromSync: true);
      }
    }
  }

  // ---------- download ----------
  Future<int> pull({bool full = false}) async {
    final u = user;
    if (u == null || !ready || syncing) return 0;
    syncing = true;
    notifyListeners();
    var changed = 0;
    try {
      await flush();
      final since = full ? 0 : int.tryParse(KV.i.get('neutrixCloudPull') ?? '') ?? 0;
      Query<Map<String, dynamic>> q = _store(u.uid);
      if (since > 0) q = q.where('t', isGreaterThan: Timestamp.fromMillisecondsSinceEpoch(since));
      final snap = await q.get();
      final dirty = _dirty();
      var latest = since;
      for (final doc in snap.docs) {
        final d = doc.data();
        final key = d['k'];
        final t = d['t'];
        if (t is Timestamp) latest = latest > t.millisecondsSinceEpoch ? latest : t.millisecondsSinceEpoch;
        if (key is! String || !isSynced(key) || dirty.containsKey(key)) continue;
        String? value;
        final n = (d['n'] ?? 0) as num;
        if (n == 0) {
          value = d['v'] as String?;
        } else {
          final sb = StringBuffer();
          for (var p = 0; p < n; p++) {
            final part = await _chunks(u.uid).doc('${doc.id}~$p').get();
            sb.write(part.data()?['v'] ?? '');
          }
          value = sb.toString();
        }
        if (value == KV.i.get(key)) continue;
        KV.i.set(key, value, fromSync: true);
        changed++;
      }
      if (latest > 0) KV.i.set('neutrixCloudPull', '$latest', fromSync: true);
      lastSync = DateTime.now();
    } catch (e) {
      debugPrint('[cloud] pull $e');
    } finally {
      syncing = false;
      notifyListeners();
    }
    return changed;
  }
}
