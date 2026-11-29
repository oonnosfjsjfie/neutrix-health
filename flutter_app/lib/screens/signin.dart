import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';

import '../core/cloud.dart';
import '../ui/ml.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

class SignInScreen extends StatefulWidget {
  const SignInScreen({super.key});
  @override
  State<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends State<SignInScreen> {
  bool signUp = false, busy = false;
  final name = TextEditingController(), email = TextEditingController(), pass = TextEditingController();
  String msg = '';

  String _err(Object e) {
    if (e is FirebaseAuthException) {
      switch (e.code) {
        case 'invalid-credential':
        case 'wrong-password':
        case 'user-not-found':
          return T('Email or password is not right.');
        case 'email-already-in-use':
          return T('This email already has an account. Sign in instead.');
        case 'weak-password':
          return T('Use a password with at least 6 characters.');
        case 'invalid-email':
          return T('That email does not look right.');
        case 'network-request-failed':
          return T('No internet. Connect and try again.');
      }
      return e.message ?? e.code;
    }
    return '$e';
  }

  Future<void> go() async {
    if (!Cloud.i.ready) {
      setState(() => msg = Cloud.i.error ?? T('Still connecting…'));
      return;
    }
    setState(() { busy = true; msg = ''; });
    try {
      if (signUp) {
        await Cloud.i.signUp(name.text, email.text, pass.text);
      } else {
        await Cloud.i.signIn(email.text, pass.text);
      }
    } catch (e) {
      setState(() => msg = _err(e));
    }
    if (mounted) setState(() => busy = false);
  }

  Future<void> google() async {
    if (!Cloud.i.ready) {
      setState(() => msg = Cloud.i.error ?? T('Still connecting…'));
      return;
    }
    setState(() { busy = true; msg = ''; });
    try {
      await Cloud.i.signInGoogle();
    } catch (e) {
      final t = '$e';
      setState(() => msg = t.contains('ApiException: 10') || t.contains('sign_in_failed') || t.contains('not set up')
          ? T('Google sign-in is not switched on for this app yet. Use email and password for now.')
          : _err(e));
    }
    if (mounted) setState(() => busy = false);
  }

  Future<void> forgot() async {
    if (email.text.trim().isEmpty) {
      setState(() => msg = T('Type your email first, then tap “Forgot password”.'));
      return;
    }
    try {
      await Cloud.i.resetPassword(email.text);
      setState(() => msg = 'We sent a reset link to ${email.text.trim()}.');
    } catch (e) {
      setState(() => msg = _err(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return Scaffold(
      body: SafeArea(
        child: ListView(padding: const EdgeInsets.fromLTRB(20, 40, 20, 24), children: [
          const Center(child: Orb(size: 84, child: Icon(Icons.auto_awesome, color: Color(0xFF052A23), size: 34))),
          const SizedBox(height: 24),
          Text(signUp ? T('Create your\naccount.') : T('Welcome\nback.'), style: display(36, m.text)),
          const SizedBox(height: 8),
          Text('The same account as the Neutrix website and app. Your data comes with you.', style: TextStyle(color: m.muted, fontSize: 14.5, height: 1.4)),
          const SizedBox(height: 24),
          if (signUp) ...[
            TextField(controller: name, decoration: InputDecoration(labelText: T('Your name')), textCapitalization: TextCapitalization.words),
            const SizedBox(height: 12),
          ],
          TextField(controller: email, decoration: InputDecoration(labelText: T('Email')), keyboardType: TextInputType.emailAddress, autofillHints: const [AutofillHints.email]),
          const SizedBox(height: 12),
          TextField(controller: pass, decoration: InputDecoration(labelText: T('Password')), obscureText: true, onSubmitted: (_) => go()),
          const SizedBox(height: 18),
          FilledButton(onPressed: busy ? null : go, child: busy ? SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5)) : Text(signUp ? T('Create account') : T('Sign in'))),
          const SizedBox(height: 10),
          Row(children: [Expanded(child: Divider(color: m.line)), Padding(padding: const EdgeInsets.symmetric(horizontal: 10), child: Text('or', style: TextStyle(color: m.muted))), Expanded(child: Divider(color: m.line))]),
          const SizedBox(height: 10),
          OutlinedButton.icon(
            onPressed: busy ? null : google,
            style: OutlinedButton.styleFrom(foregroundColor: m.text, side: BorderSide(color: m.line, width: 1.5)),
            icon: Text('G', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 18, color: m.sky)),
            label: const Text('Continue with Google'),
          ),
          if (msg.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 12), child: Text(msg, style: TextStyle(color: m.coral))),
          if (Cloud.i.error != null && msg.isEmpty) Padding(padding: const EdgeInsets.only(top: 12), child: Text(Cloud.i.error!, style: TextStyle(color: m.coral))),
          const SizedBox(height: 8),
          if (!signUp) TextButton(onPressed: forgot, child: Text('Forgot password', style: TextStyle(color: m.mint))),
          TextButton(
            onPressed: () => setState(() { signUp = !signUp; msg = ''; }),
            child: Text(signUp ? T('I already have an account') : T('New here? Create an account'), style: TextStyle(color: m.mint, fontWeight: FontWeight.w700)),
          ),
        ]),
      ),
    );
  }
}
