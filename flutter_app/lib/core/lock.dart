// Fingerprint / face / PIN lock (like the main app): asks when the app opens and when you come back after a minute.
// The fingerprint is checked by Android; it never reaches Neutrix.
import 'package:flutter/material.dart';
import 'package:local_auth/local_auth.dart';

import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'kv.dart';

class Lock {
  static final _auth = LocalAuthentication();
  static bool get on => KV.i.get('nxLock') == '1';
  static Future<bool> available() async {
    try {
      return await _auth.isDeviceSupported();
    } catch (_) {
      return false;
    }
  }

  static Future<bool> ask() async {
    try {
      return await _auth.authenticate(localizedReason: 'Unlock Neutrix', options: const AuthenticationOptions(stickyAuth: true));
    } catch (_) {
      return false;
    }
  }

  /// Turning it on or off needs the fingerprint once, so nobody else can switch it off.
  static Future<bool> set(bool v) async {
    if (!await ask()) return false;
    KV.i.set('nxLock', v ? '1' : '0');
    return true;
  }
}

/// Covers the app while it is locked.
class LockGate extends StatefulWidget {
  final Widget child;
  const LockGate({super.key, required this.child});
  @override
  State<LockGate> createState() => _LockGateState();
}

class _LockGateState extends State<LockGate> with WidgetsBindingObserver {
  bool locked = Lock.on, asking = false;
  DateTime? hiddenAt;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    if (locked) WidgetsBinding.instance.addPostFrameCallback((_) => _unlock());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState s) {
    if (s == AppLifecycleState.paused) hiddenAt = DateTime.now();
    if (s == AppLifecycleState.resumed && Lock.on && !asking && hiddenAt != null && DateTime.now().difference(hiddenAt!).inSeconds > 60) {
      setState(() => locked = true);
      _unlock();
    }
  }

  Future<void> _unlock() async {
    if (asking) return;
    asking = true;
    final ok = await Lock.ask();
    asking = false;
    hiddenAt = null;
    if (ok && mounted) setState(() => locked = false);
  }

  @override
  Widget build(BuildContext context) {
    if (!locked) return widget.child;
    final m = MX.of(context);
    return Scaffold(
      body: Center(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          const Orb(size: 110, child: Icon(Icons.fingerprint, size: 48, color: Color(0xFF052A23))),
          const SizedBox(height: 24),
          Text('Neutrix is locked', style: display(26, m.text)),
          const SizedBox(height: 8),
          Text('Use your fingerprint, face or PIN.', style: TextStyle(color: m.muted)),
          const SizedBox(height: 24),
          FilledButton.icon(onPressed: _unlock, icon: const Icon(Icons.lock_open), label: const Text('Unlock')),
        ]),
      ),
    );
  }
}
