// Distress button screens: the start sheet (who gets it), the "Distress is on" sheet (send the link, view the map,
// stop), the pill next to SOS in the top bar and the red bar shown over every screen while it is on.
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/crash.dart';
import '../core/data.dart';
import '../core/distress.dart';
import '../core/family.dart';
import '../ui/theme.dart';
import 'profile.dart';
import 'web_feature.dart';

const _red = Color(0xFFDC2626), _dark = Color(0xFF7F1D1D);

void openDistress(BuildContext context) {
  HapticFeedback.mediumImpact();
  showModalBottomSheet(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    useSafeArea: true,
    builder: (_) => Distress.on ? const _LiveSheet() : const _StartSheet(),
  );
}

void openDistressMap(BuildContext context) {
  final s = Distress.state.value;
  if (s == null) return;
  openPage(context, 'distress.html?id=${s['id']}&me=1', Data.L('Live location', 'ലൈവ് ലൊക്കേഷൻ'));
}

Future<void> confirmDistressStop(BuildContext context) async {
  final yes = await showDialog<bool>(
    context: context,
    builder: (c) => AlertDialog(
      title: Text(Data.L('Stop sharing?', 'പങ്കിടൽ നിർത്തണോ?')),
      content: Text(Data.L('Your trusted person and family will stop seeing where you are. The map will show your last place as "stopped".',
          'നിങ്ങൾ എവിടെയാണെന്ന് ഇനി അവർക്ക് കാണാനാവില്ല. മാപ്പിൽ അവസാന സ്ഥലം "നിർത്തി" എന്ന് കാണിക്കും.')),
      actions: [
        TextButton(onPressed: () => Navigator.pop(c, false), child: Text(Data.L('Keep sharing', 'തുടരുക'))),
        FilledButton(style: FilledButton.styleFrom(backgroundColor: _dark), onPressed: () => Navigator.pop(c, true), child: Text(Data.L('Yes, stop', 'അതെ, നിർത്തുക'))),
      ],
    ),
  );
  if (yes != true) return;
  await Distress.stop();
  if (context.mounted) {
    ScaffoldMessenger.maybeOf(context)?.showSnackBar(SnackBar(content: Text(Data.L('Stopped. Nobody can see your location now.', 'നിർത്തി. ഇനി ആർക്കും നിങ്ങളുടെ ലൊക്കേഷൻ കാണാനാവില്ല.'))));
  }
}

String _ago(int ms) {
  final s = ((DateTime.now().millisecondsSinceEpoch - ms) / 1000).round().clamp(0, 1 << 30);
  return s < 60 ? Data.L('${s}s ago', '$s സെ. മുമ്പ്') : Data.L('${(s / 60).round()} min ago', '${(s / 60).round()} മിനിറ്റ് മുമ്പ്');
}

Widget _btn(String label, VoidCallback onTap, {Color? bg, Color? fg, bool outline = false}) => SizedBox(
      height: 52,
      child: outline
          ? OutlinedButton(onPressed: onTap, style: OutlinedButton.styleFrom(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14))), child: Text(label, textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w700)))
          : FilledButton(onPressed: onTap, style: FilledButton.styleFrom(backgroundColor: bg ?? _red, foregroundColor: fg ?? Colors.white, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14))), child: Text(label, textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w700))),
    );

class _StartSheet extends StatefulWidget {
  const _StartSheet();
  @override
  State<_StartSheet> createState() => _StartSheetState();
}

class _StartSheetState extends State<_StartSheet> {
  late final c = Distress.contact();
  late final hasFamily = Family.share() != null;
  late bool toContact = c.phone.isNotEmpty, toFamily = hasFamily;
  bool busy = false;
  String msg = '';

  Future<void> go() async {
    if (!toContact && !toFamily) {
      setState(() => msg = Data.L('Choose at least one.', 'ഒന്നെങ്കിലും തിരഞ്ഞെടുക്കുക.'));
      return;
    }
    setState(() {
      busy = true;
      msg = Data.L('Finding where you are…', 'നിങ്ങൾ എവിടെയാണെന്ന് കണ്ടെത്തുന്നു…');
    });
    try {
      await Distress.start(toContact: toContact, toFamily: toFamily);
      HapticFeedback.heavyImpact();
      if (!mounted) return;
      final nav = Navigator.of(context);
      nav.pop();
      showModalBottomSheet(context: nav.context, isScrollControlled: true, showDragHandle: true, useSafeArea: true, builder: (_) => const _LiveSheet(justStarted: true));
    } catch (e) {
      setState(() {
        busy = false;
        msg = switch ('$e') {
          'signin' => Data.L('Please sign in first.', 'ആദ്യം സൈൻ ഇൻ ചെയ്യുക.'),
          'denied' => Data.L('Location is blocked. Allow location for Neutrix in phone Settings.', 'ലൊക്കേഷൻ തടഞ്ഞിരിക്കുന്നു. ഫോൺ സെറ്റിങ്സിൽ അനുവദിക്കുക.'),
          'off' => Data.L('Location (GPS) is off. Turn it on and try again.', 'ലൊക്കേഷൻ (GPS) ഓഫാണ്. ഓണാക്കി വീണ്ടും ശ്രമിക്കുക.'),
          'nofix' => Data.L('Could not find your location. Go near a window or outside and try again.', 'ലൊക്കേഷൻ കിട്ടിയില്ല. വീണ്ടും ശ്രമിക്കുക.'),
          _ => Data.L('Could not start. Check the internet and try again.', 'തുടങ്ങാനായില്ല. ഇന്റർനെറ്റ് നോക്കി വീണ്ടും ശ്രമിക്കുക.'),
        };
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    Widget opt(bool enabled, bool value, ValueChanged<bool> on, String title, String sub, {String? fix, VoidCallback? onFix}) => Container(
          margin: const EdgeInsets.only(bottom: 10),
          decoration: BoxDecoration(border: Border.all(color: m.line, width: 1.5), borderRadius: BorderRadius.circular(16)),
          child: CheckboxListTile(
            value: value,
            onChanged: enabled ? (v) => on(v ?? false) : null,
            activeColor: _red,
            controlAffinity: ListTileControlAffinity.leading,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            title: Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
            subtitle: Wrap(crossAxisAlignment: WrapCrossAlignment.center, children: [
              Text(sub),
              if (fix != null) TextButton(onPressed: onFix, style: TextButton.styleFrom(foregroundColor: _red, padding: const EdgeInsets.symmetric(horizontal: 6), minimumSize: const Size(0, 32)), child: Text(fix)),
            ]),
          ),
        );
    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(20, 0, 20, 20 + MediaQuery.of(context).viewInsets.bottom),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text('📍 ${Data.L('Distress button', 'ഡിസ്ട്രസ് ബട്ടൺ')}', style: display(22, m.text)),
        const SizedBox(height: 6),
        Text(Data.L('Sends your live location to the people you choose. They see you on a map that moves with you, until you stop it (or after 4 hours).',
            'നിങ്ങൾ തിരഞ്ഞെടുക്കുന്നവർക്ക് നിങ്ങളുടെ ലൈവ് ലൊക്കേഷൻ അയയ്ക്കുന്നു. നിങ്ങൾ നിർത്തുന്നത് വരെ (അല്ലെങ്കിൽ 4 മണിക്കൂർ) അവർ മാപ്പിൽ കാണും.'), style: TextStyle(color: m.muted, height: 1.4)),
        const SizedBox(height: 14),
        opt(c.phone.isNotEmpty, toContact, (v) => setState(() => toContact = v), Data.L('Trusted person (emergency contact)', 'വിശ്വസ്ത വ്യക്തി (എമർജൻസി കോൺടാക്റ്റ്)'),
            c.phone.isNotEmpty ? '${c.name.isEmpty ? Data.L('Your contact', 'നിങ്ങളുടെ കോൺടാക്റ്റ്') : c.name} · ${c.phone}' : Data.L('None added yet.', 'ഇതുവരെ ചേർത്തിട്ടില്ല.'),
            fix: c.phone.isEmpty ? Data.L('Add in Profile', 'പ്രൊഫൈലിൽ ചേർക്കുക') : null,
            onFix: () {
              Navigator.pop(context);
              openProfile(context);
            }),
        opt(hasFamily, toFamily, (v) => setState(() => toFamily = v), Data.L('People you share your info with', 'നിങ്ങളുടെ വിവരങ്ങൾ പങ്കിടുന്നവർ'),
            hasFamily ? Data.L('Everyone in Family Sharing sees it at once, with a phone alert.', 'ഫാമിലി ഷെയറിങ്ങിലെ എല്ലാവർക്കും ഉടനെ കാണാം, ഫോൺ അലേർട്ടോടെ.') : Data.L('You are not sharing with anyone yet.', 'ആരുമായും പങ്കിടുന്നില്ല.')),
        const SizedBox(height: 4),
        SizedBox(
          height: 58,
          child: FilledButton.icon(
            onPressed: busy ? null : go,
            style: FilledButton.styleFrom(backgroundColor: _red, foregroundColor: Colors.white, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),
            icon: busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.4, color: Colors.white)) : const Icon(Icons.my_location),
            label: Text(Data.L('Start sharing live location', 'ലൈവ് ലൊക്കേഷൻ പങ്കിടാൻ തുടങ്ങുക'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
          ),
        ),
        if (msg.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Text(msg, textAlign: TextAlign.center, style: const TextStyle(color: _red, fontWeight: FontWeight.w600))),
        const SizedBox(height: 10),
        Row(children: [
          Expanded(child: _btn('🆘 ${Data.L('Call 112', '112 വിളിക്കുക')}', () => launchUrl(Uri.parse('tel:112')), bg: _dark)),
          const SizedBox(width: 8),
          Expanded(child: _btn('🚑 ${Data.L('Call 108', '108 വിളിക്കുക')}', () => launchUrl(Uri.parse('tel:108')), outline: true)),
        ]),
      ]),
    );
  }
}

class _LiveSheet extends StatelessWidget {
  final bool justStarted;
  const _LiveSheet({this.justStarted = false});

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final c = Distress.contact();
    final who = c.name.isEmpty ? Data.L('trusted person', 'വിശ്വസ്ത വ്യക്തി') : c.name.split(RegExp(r'\s+')).first;
    final wa = c.phone.replaceFirst(RegExp(r'^\+'), '').replaceFirstMapped(RegExp(r'^(\d{10})$'), (x) => '91${x[1]}');
    return ValueListenableBuilder(
      valueListenable: Distress.state,
      builder: (context, s, _) {
        if (s == null) return Padding(padding: const EdgeInsets.all(24), child: Text(Data.L('Stopped.', 'നിർത്തി.'), textAlign: TextAlign.center));
        final id = '${s['id']}';
        final text = Distress.message(id);
        final to = [if (s['contact'] == true) Data.L('trusted person', 'വിശ്വസ്ത വ്യക്തി'), if (s['family'] == true) Data.L('family', 'കുടുംബം')].join(' + ');
        return SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text('📍 ${Data.L('Distress is on', 'ഡിസ്ട്രസ് ഓണാണ്')}', style: display(22, m.text)),
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              decoration: BoxDecoration(color: _red.withValues(alpha: .1), borderRadius: BorderRadius.circular(12)),
              child: Row(children: [
                const _Blink(color: _red),
                const SizedBox(width: 8),
                Expanded(child: Text('${Data.L('Live to', 'ലൈവ്:')} $to · ${Data.L('updated', 'പുതുക്കിയത്')} ${_ago(((s['sentAt'] as num?) ?? 0).toInt())}', style: const TextStyle(color: _red, fontWeight: FontWeight.w700))),
              ]),
            ),
            const SizedBox(height: 10),
            Text(
                justStarted
                    ? (s['contact'] == true && c.phone.isNotEmpty ? Data.L('Now send the map link to your trusted person:', 'ഇനി മാപ്പ് ലിങ്ക് വിശ്വസ്ത വ്യക്തിക്ക് അയയ്ക്കുക:') : Data.L('Your family can see you on the map now.', 'നിങ്ങളുടെ കുടുംബത്തിന് ഇപ്പോൾ മാപ്പിൽ കാണാം.'))
                    : Data.L('Keep the app open or in the background so your place keeps updating.', 'സ്ഥലം പുതുക്കിക്കൊണ്ടിരിക്കാൻ ആപ്പ് അടയ്ക്കരുത്.'),
                style: TextStyle(color: m.muted)),
            const SizedBox(height: 10),
            if (c.phone.isNotEmpty) ...[
              Row(children: [
                Expanded(child: _btn('💬 ${Data.L('SMS $who', '$who-ന് SMS')}', () => launchUrl(Uri.parse('sms:${c.phone}?body=${Uri.encodeComponent(text)}')))),
                const SizedBox(width: 8),
                Expanded(child: _btn('🟢 WhatsApp', () => launchUrl(Uri.parse('https://wa.me/$wa?text=${Uri.encodeComponent(text)}'), mode: LaunchMode.externalApplication), outline: true)),
              ]),
              const SizedBox(height: 8),
            ],
            Row(children: [
              if (c.phone.isNotEmpty) ...[
                Expanded(child: _btn('📞 ${Data.L('Call $who', '$who-നെ വിളിക്കുക')}', () => launchUrl(Uri.parse('tel:${c.phone}')), outline: true)),
                const SizedBox(width: 8),
              ],
              Expanded(child: _btn('🔗 ${Data.L('Send link', 'ലിങ്ക് അയയ്ക്കുക')}', () => Share.share(text), outline: true)),
            ]),
            const SizedBox(height: 8),
            Row(children: [
              Expanded(child: _btn('🗺️ ${Data.L('View map', 'മാപ്പ് കാണുക')}', () {
                Navigator.pop(context);
                openDistressMap(context);
              }, outline: true)),
              const SizedBox(width: 8),
              Expanded(child: _btn('🆘 ${Data.L('Call 112', '112 വിളിക്കുക')}', () => launchUrl(Uri.parse('tel:112')), outline: true)),
            ]),
            const SizedBox(height: 8),
            _btn('■ ${Data.L('Stop sharing', 'പങ്കിടൽ നിർത്തുക')}', () async {
              final nav = Navigator.of(context);
              await confirmDistressStop(context);
              if (!Distress.on && nav.canPop()) nav.pop();
            }, bg: _dark),
          ]),
        );
      },
    );
  }
}

class _Blink extends StatefulWidget {
  final Color color;
  final double size;
  const _Blink({required this.color, this.size = 10});
  @override
  State<_Blink> createState() => _BlinkState();
}

class _BlinkState extends State<_Blink> with SingleTickerProviderStateMixin {
  late final a = AnimationController(vsync: this, duration: const Duration(milliseconds: 1200))..repeat(reverse: true);
  @override
  void dispose() {
    a.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => FadeTransition(
        opacity: Tween(begin: .25, end: 1.0).animate(a),
        child: Container(width: widget.size, height: widget.size, decoration: BoxDecoration(color: widget.color, shape: BoxShape.circle)),
      );
}

/// Next to SOS in the top bar: an outlined red button; filled and blinking while it is on.
class DistressPill extends StatelessWidget {
  const DistressPill({super.key});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return ValueListenableBuilder(
      valueListenable: Distress.state,
      builder: (context, _, __) {
        final on = Distress.on;
        return Semantics(
          button: true,
          label: on ? Data.L('Distress: live', 'ഡിസ്ട്രസ്: ലൈവ്') : Data.L('Distress button', 'ഡിസ്ട്രസ് ബട്ടൺ'),
          child: Tooltip(
            message: Data.L('Distress button', 'ഡിസ്ട്രസ് ബട്ടൺ'),
            child: Material(
              color: on ? _red : Colors.transparent,
              shape: StadiumBorder(side: BorderSide(color: on ? _red : m.coral, width: 2)),
              child: InkWell(
                customBorder: const StadiumBorder(),
                onTap: () => openDistress(context),
                child: SizedBox(
                  height: 40,
                  width: 44,
                  child: Center(child: on ? const _Blink(color: Colors.white, size: 11) : Icon(Icons.my_location, size: 18, color: m.coral)),
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}

/// The red bar over every screen while it is on (like the website).
class DistressBar extends StatelessWidget {
  const DistressBar({super.key});
  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder(
      valueListenable: Distress.state,
      builder: (context, s, _) {
        if (s == null || !Distress.on) return const SizedBox.shrink();
        final ctx = () => CrashReport.nav.currentContext;
        final pad = MediaQuery.of(context).padding.bottom;
        return Positioned(
          left: 12,
          right: 12,
          bottom: pad + 96 + 14,
          child: Center(
            child: Material(
              color: const Color(0xFFB91C1C),
              elevation: 8,
              shadowColor: const Color(0x597F1D1D),
              borderRadius: BorderRadius.circular(18),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(14, 6, 6, 6),
                child: Row(mainAxisSize: MainAxisSize.min, children: [
                  const _Blink(color: Colors.white),
                  const SizedBox(width: 8),
                  Flexible(
                    child: GestureDetector(
                      onTap: () { final c = ctx(); if (c != null) openDistress(c); },
                      child: Text('${Data.L('Live location', 'ലൈവ് ലൊക്കേഷൻ')} · ${_ago(((s['sentAt'] as num?) ?? 0).toInt())}',
                          maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13.5, decoration: TextDecoration.none)),
                    ),
                  ),
                  const SizedBox(width: 8),
                  TextButton(
                    onPressed: () { final c = ctx(); if (c != null) openDistressMap(c); },
                    style: TextButton.styleFrom(backgroundColor: Colors.white, foregroundColor: const Color(0xFF991B1B), minimumSize: const Size(0, 38), padding: const EdgeInsets.symmetric(horizontal: 12), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12))),
                    child: Text('🗺️ ${Data.L('Map', 'മാപ്പ്')}', style: const TextStyle(fontWeight: FontWeight.w800)),
                  ),
                  const SizedBox(width: 6),
                  TextButton(
                    onPressed: () { final c = ctx(); if (c != null) confirmDistressStop(c); },
                    style: TextButton.styleFrom(backgroundColor: _dark, foregroundColor: Colors.white, minimumSize: const Size(0, 38), padding: const EdgeInsets.symmetric(horizontal: 12), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12))),
                    child: Text('■ ${Data.L('Stop', 'നിർത്തുക')}', style: const TextStyle(fontWeight: FontWeight.w800)),
                  ),
                ]),
              ),
            ),
          ),
        );
      },
    );
  }
}
