// First time the app opens (signed in): one screen that asks for everything the app uses, with the reason for each
// (same as the website's nx-perms.js). "Allow all" asks Android for each in turn. Shown once; open again from More.
import 'package:flutter/material.dart';
import 'package:permission_handler/permission_handler.dart';

import '../core/data.dart';
import '../core/env.dart';
import '../core/kv.dart';
import '../ui/theme.dart';

class _P {
  final String icon, en, ml, whyEn, whyMl;
  final Permission p;
  const _P(this.icon, this.p, this.en, this.ml, this.whyEn, this.whyMl);
}

final _list = [
  _P('🔔', Permission.notification, 'Notifications', 'അറിയിപ്പുകൾ', 'Medicine reminders, and a loud alert if someone in your family presses Distress',
      'മരുന്ന് ഓർമ്മപ്പെടുത്തൽ, കുടുംബത്തിൽ ആരെങ്കിലും ഡിസ്ട്രസ് അമർത്തിയാൽ ഉച്ചത്തിലുള്ള അലേർട്ട്'),
  _P('📍', Permission.locationWhenInUse, 'Location', 'ലൊക്കേഷൻ', 'Weather and air alerts for your town, and your live map if you press Distress',
      'നിങ്ങളുടെ പട്ടണത്തിലെ കാലാവസ്ഥ, വായു മുന്നറിയിപ്പുകൾ, ഡിസ്ട്രസ് അമർത്തിയാൽ ലൈവ് മാപ്പ്'),
  _P('📷', Permission.camera, 'Camera', 'ക്യാമറ', 'Photograph reports and medicine strips', 'റിപ്പോർട്ടുകളുടെയും മരുന്നുകളുടെയും ഫോട്ടോ'),
  _P('🎙️', Permission.microphone, 'Microphone', 'മൈക്രോഫോൺ', 'Talk to Emma with your voice', 'എമ്മയോട് ശബ്ദത്തിൽ സംസാരിക്കാൻ'),
  _P('✉️', Permission.sms, 'SMS', 'SMS', 'No internet when you press Distress? Your location goes to your trusted person by SMS',
      'ഡിസ്ട്രസ് അമർത്തുമ്പോൾ ഇന്റർനെറ്റ് ഇല്ലെങ്കിൽ ലൊക്കേഷൻ SMS ആയി വിശ്വസ്ത വ്യക്തിക്ക് പോകും'),
];

/// Shows the screen the first time only.
Future<void> maybeAskPermissions(BuildContext context) async {
  if (KV.i.get('nxPermsShown') != null) return;
  // already allowed everything (for example an earlier install): nothing to ask
  final all = await Future.wait(_list.map((x) => x.p.status));
  if (all.every((s) => s.isGranted)) {
    KV.i.set('nxPermsShown', '1');
    return;
  }
  if (context.mounted) await openPermissions(context);
}

Future<void> openPermissions(BuildContext context) => showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.transparent,
      builder: (_) => const _Sheet(),
    ).whenComplete(() => KV.i.set('nxPermsShown', '1'));

class _Sheet extends StatefulWidget {
  const _Sheet();
  @override
  State<_Sheet> createState() => _SheetState();
}

class _SheetState extends State<_Sheet> {
  final Map<Permission, PermissionStatus> st = {};
  bool busy = false, blocked = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    for (final x in _list) {
      st[x.p] = await x.p.status;
    }
    if (mounted) setState(() {});
  }

  bool get _all => _list.every((x) => st[x.p]?.isGranted == true);

  Future<void> _ask(_P x) async {
    final s = await x.p.request();
    st[x.p] = s;
    if (!s.isGranted) blocked = true;
    // location allowed and no town yet: use it for the weather and air alerts
    if (s.isGranted && x.p == Permission.locationWhenInUse && Env.place() == null) Env.useLocation();
    if (mounted) setState(() {});
  }

  Future<void> _askAll() async {
    if (_all) {
      Navigator.pop(context);
      return;
    }
    setState(() => busy = true);
    for (final x in _list) {
      if (st[x.p]?.isGranted != true) await _ask(x);
    }
    if (!mounted) return;
    setState(() => busy = false);
    if (_all) Future.delayed(const Duration(milliseconds: 700), () { if (mounted) Navigator.pop(context); });
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return Container(
      decoration: BoxDecoration(color: m.surface, borderRadius: const BorderRadius.vertical(top: Radius.circular(28)), border: Border(top: BorderSide(color: m.line))),
      padding: EdgeInsets.fromLTRB(16, 10, 16, 18 + MediaQuery.of(context).padding.bottom),
      child: SingleChildScrollView(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
          Center(child: Container(width: 44, height: 5, decoration: BoxDecoration(color: m.line, borderRadius: BorderRadius.circular(3)))),
          const SizedBox(height: 14),
          Text(Data.L('Set up your phone', 'ഫോൺ സജ്ജമാക്കുക'), style: display(24, m.text)),
          const SizedBox(height: 6),
          Text(Data.L('Neutrix works best with these. Android will ask you for each one. You can change them later in phone Settings.',
                  'ഇവ ഉണ്ടെങ്കിൽ Neutrix നന്നായി പ്രവർത്തിക്കും. ഓരോന്നിനും Android ചോദിക്കും. പിന്നീട് ഫോൺ Settings-ൽ മാറ്റാം.'),
              style: TextStyle(color: m.muted, fontSize: 14.5, height: 1.45)),
          const SizedBox(height: 14),
          for (final x in _list) _row(m, x),
          if (blocked)
            Padding(
              padding: const EdgeInsets.fromLTRB(4, 2, 4, 10),
              child: Text(Data.L('Blocked? Open phone Settings → Apps → Neutrix Health → Permissions and turn it on.',
                      'തടഞ്ഞോ? ഫോൺ Settings → Apps → Neutrix Health → Permissions-ൽ ഓൺ ചെയ്യുക.'),
                  style: TextStyle(color: m.muted, fontSize: 12.5)),
            ),
          const SizedBox(height: 6),
          SizedBox(
            width: double.infinity,
            child: FilledButton(onPressed: busy ? null : _askAll, child: Text(_all ? Data.L('Done', 'കഴിഞ്ഞു') : Data.L('Allow all', 'എല്ലാം അനുവദിക്കുക'))),
          ),
          if (!_all)
            SizedBox(
              width: double.infinity,
              child: TextButton(onPressed: () => Navigator.pop(context), child: Text(Data.L('Not now', 'പിന്നീട്'), style: TextStyle(color: m.muted))),
            ),
        ]),
      ),
    );
  }

  Widget _row(MX m, _P x) {
    final s = st[x.p];
    final ok = s?.isGranted == true, no = s != null && (s.isPermanentlyDenied || (s.isDenied && blocked));
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: m.surface2, borderRadius: BorderRadius.circular(20)),
      child: Row(children: [
        Container(width: 44, height: 44, alignment: Alignment.center, decoration: BoxDecoration(color: m.surface, borderRadius: BorderRadius.circular(14)),
            child: Text(x.icon, style: const TextStyle(fontSize: 22))),
        const SizedBox(width: 12),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(Data.L(x.en, x.ml), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
            const SizedBox(height: 2),
            Text(Data.L(x.whyEn, x.whyMl), style: TextStyle(color: m.muted, fontSize: 12.5, height: 1.35)),
          ]),
        ),
        const SizedBox(width: 8),
        ok
            ? FilledButton(onPressed: null, style: FilledButton.styleFrom(disabledBackgroundColor: m.mint, disabledForegroundColor: m.onSaffron, minimumSize: const Size(0, 40)),
                child: Text('✓ ${Data.L('Allowed', 'അനുവദിച്ചു')}'))
            : OutlinedButton(
                onPressed: busy ? null : () async {
                  if (s?.isPermanentlyDenied == true) {
                    await openAppSettings();
                    await Future.delayed(const Duration(seconds: 1));
                    return _load();
                  }
                  await _ask(x);
                },
                style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40), foregroundColor: no ? m.coral : m.mint, side: BorderSide(color: no ? m.coral : m.mint, width: 1.5)),
                child: Text(no ? Data.L('Open settings', 'സെറ്റിങ്സ്') : Data.L('Allow', 'അനുവദിക്കുക'))),
      ]),
    );
  }
}
