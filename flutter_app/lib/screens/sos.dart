// Emergency: hold the button 2 seconds to call 108, call family, share location, show the card.
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:geolocator/geolocator.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/data.dart';
import '../core/distress.dart';
import '../ui/ml.dart';
import '../ui/theme.dart';
import 'distress.dart';

void openSOS(BuildContext context) {
  HapticFeedback.heavyImpact();
  Navigator.of(context).push(PageRouteBuilder(
    pageBuilder: (_, __, ___) => const SosScreen(),
    transitionsBuilder: (_, a, __, c) => FadeTransition(opacity: a, child: SlideTransition(position: Tween(begin: const Offset(0, .04), end: Offset.zero).animate(a), child: c)),
  ));
}

class SosScreen extends StatefulWidget {
  const SosScreen({super.key});
  @override
  State<SosScreen> createState() => _SosScreenState();
}

class _SosScreenState extends State<SosScreen> with TickerProviderStateMixin {
  late final AnimationController hold = AnimationController(vsync: this, duration: const Duration(seconds: 2));
  late final AnimationController pulse = AnimationController(vsync: this, duration: const Duration(seconds: 2))..repeat();
  String msg = '';

  @override
  void initState() {
    super.initState();
    hold.addStatusListener((s) async {
      if (s == AnimationStatus.completed) {
        HapticFeedback.heavyImpact();
        setState(() => msg = T('Calling 108…'));
        await launchUrl(Uri.parse('tel:108'));
        hold.reset();
      }
    });
  }

  @override
  void dispose() {
    hold.dispose();
    pulse.dispose();
    super.dispose();
  }

  Future<void> shareLocation() async {
    setState(() => msg = T('Finding your location…'));
    try {
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) perm = await Geolocator.requestPermission();
      if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) {
        setState(() => msg = T('Location is off. Turn it on in phone Settings.'));
        return;
      }
      final p = await Geolocator.getCurrentPosition();
      final url = 'https://maps.google.com/?q=${p.latitude.toStringAsFixed(5)},${p.longitude.toStringAsFixed(5)}';
      setState(() => msg = '');
      await Share.share('I need help. My location: $url', subject: 'SOS');
    } catch (e) {
      setState(() => msg = T('Could not get your location.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final prof = Data.profile();
    // The trusted person typed in the profile comes first, then the caregiver. Nothing typed = no button.
    final trusted = '${prof['trustedPhone'] ?? ''}'.trim();
    final carer = trusted.isNotEmpty ? trusted : '${prof['caregiverPhone'] ?? ''}';
    final hasCarer = carer.isNotEmpty && carer != 'Not provided';
    final carerName = '${(trusted.isNotEmpty ? prof['trustedName'] : prof['caregiverName']) ?? ''}'.trim().split(RegExp(r'\s+')).first;
    final card = [prof['patientName'] ?? Data.firstName(), prof['age'], prof['bloodGroup']].where((x) => x != null && '$x'.isNotEmpty).join(' · ');
    final allergy = '${prof['allergies'] ?? ''}';
    const text = Color(0xFFFFF2F0), dim = Color(0xFFFFB3AC), tile = Color(0xFF1E0D10), edge = Color(0xFF4A1F24);

    Widget action(IconData i, String label, VoidCallback onTap) => Expanded(
          child: Material(
            color: tile,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20), side: const BorderSide(color: edge)),
            child: InkWell(
              borderRadius: BorderRadius.circular(20),
              onTap: onTap,
              child: SizedBox(height: 58, child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                Icon(i, color: const Color(0xFFFFB547), size: 20),
                const SizedBox(width: 8),
                Flexible(child: Text(label, style: const TextStyle(color: text, fontWeight: FontWeight.w700), overflow: TextOverflow.ellipsis)),
              ])),
            ),
          ),
        );

    return Scaffold(
      backgroundColor: const Color(0xFF12080A),
      body: Container(
        decoration: const BoxDecoration(gradient: RadialGradient(center: Alignment(0, -.3), radius: 1.1, colors: [Color(0xFF3A0F12), Color(0xFF12080A), Color(0xFF071417)], stops: [0, .55, 1])),
        child: SafeArea(
          child: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 24), children: [
            Row(children: [
              IconButton.outlined(onPressed: () => Navigator.pop(context), icon: const Icon(Icons.arrow_back, color: text), style: IconButton.styleFrom(side: const BorderSide(color: edge))),
              const SizedBox(width: 10),
              Text('Emergency', style: display(24, text)),
            ]),
            const SizedBox(height: 14),
            const Text('Hold the button for 2 seconds to call 108 (free ambulance).', textAlign: TextAlign.center, style: TextStyle(color: dim, fontSize: 14.5)),
            SizedBox(
              height: 300,
              child: Stack(alignment: Alignment.center, children: [
                for (final d in [0.0, .5])
                  AnimatedBuilder(
                    animation: pulse,
                    builder: (_, __) {
                      final v = (pulse.value + d) % 1;
                      return Opacity(opacity: (1 - v) * .6, child: Container(width: 196 * (1 + .5 * v), height: 196 * (1 + .5 * v), decoration: const BoxDecoration(shape: BoxShape.circle, color: Color(0x66FF5D5D))));
                    },
                  ),
                Semantics(
                  button: true,
                  label: T('Hold to call 108'),
                  child: GestureDetector(
                    onTapDown: (_) {
                      HapticFeedback.lightImpact();
                      setState(() => msg = T('Keep holding…'));
                      hold.forward(from: 0);
                    },
                    onTapUp: (_) {
                      if (hold.isAnimating) {
                        hold.reset();
                        setState(() => msg = T('Hold for the full 2 seconds.'));
                      }
                    },
                    onTapCancel: () {
                      if (hold.isAnimating) {
                        hold.reset();
                        setState(() => msg = T('Hold for the full 2 seconds.'));
                      }
                    },
                    child: AnimatedBuilder(
                      animation: hold,
                      builder: (_, __) => Transform.scale(
                        scale: hold.isAnimating ? .95 : 1,
                        child: Container(
                          width: 196, height: 196,
                          decoration: const BoxDecoration(
                            shape: BoxShape.circle,
                            gradient: RadialGradient(center: Alignment(-.3, -.4), colors: [Color(0xFFFF9A8F), Color(0xFFFF5D5D), Color(0xFFC1272D)], stops: [0, .45, 1]),
                            boxShadow: [BoxShadow(color: Color(0x8CFF5D5D), blurRadius: 60, offset: Offset(0, 20))],
                          ),
                          child: Stack(alignment: Alignment.center, children: [
                            if (hold.value > 0) SizedBox(width: 184, height: 184, child: CircularProgressIndicator(value: hold.value, strokeWidth: 6, color: Colors.white, strokeCap: StrokeCap.round)),
                            Column(mainAxisSize: MainAxisSize.min, children: [
                              Text('108', style: display(46, Colors.white)),
                              const SizedBox(height: 6),
                              const Text('HOLD TO CALL', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800, letterSpacing: 1.5, fontSize: 12.5)),
                            ]),
                          ]),
                        ),
                      ),
                    ),
                  ),
                ),
              ]),
            ),
            ValueListenableBuilder(
              valueListenable: Distress.state,
              builder: (context, _, __) => Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: SizedBox(
                  height: 60,
                  child: FilledButton.icon(
                    onPressed: () => openDistress(context),
                    style: FilledButton.styleFrom(backgroundColor: const Color(0xFFDC2626), foregroundColor: Colors.white, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20))),
                    icon: const Icon(Icons.my_location),
                    label: Text(Distress.on ? Data.L('Distress is on: view or stop', 'ഡിസ്ട്രസ് ഓണാണ്: കാണുക / നിർത്തുക') : Data.L('Distress: send my live location', 'ഡിസ്ട്രസ്: ലൈവ് ലൊക്കേഷൻ അയയ്ക്കുക'),
                        style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15.5)),
                  ),
                ),
              ),
            ),
            Row(children: [
              if (hasCarer) ...[
                action(Icons.call, 'Call ${carerName.isEmpty ? 'family' : carerName}', () => launchUrl(Uri.parse('tel:${carer.replaceAll(RegExp(r'[^+\d]'), '')}'))),
                const SizedBox(width: 10),
              ],
              action(Icons.place_outlined, T('Share location'), shareLocation),
            ]),
            const SizedBox(height: 10),
            Row(children: [action(Icons.sos, 'Call 112 (all emergencies)', () => launchUrl(Uri.parse('tel:112')))]),
            if (msg.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Text(msg, textAlign: TextAlign.center, style: const TextStyle(color: dim))),
            const SizedBox(height: 14),
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(color: const Color(0xFFFFF2F0), borderRadius: BorderRadius.circular(24)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Text('EMERGENCY CARD · SHOW DOCTOR', style: TextStyle(color: Color(0xFFC1272D), fontWeight: FontWeight.w800, fontSize: 11, letterSpacing: 1.3)),
                const SizedBox(height: 4),
                Text(card.isEmpty ? T('Add your details in your profile') : card, style: display(20, Color(0xFF2A0B0D))),
                const SizedBox(height: 10),
                Wrap(spacing: 6, runSpacing: 6, children: [
                  if (allergy.isNotEmpty && allergy != 'Not recorded') _tag('Allergy: $allergy', const Color(0xFFFFE7C2)),
                  for (final c in Data.issues()) _tag(c.title, const Color(0xFFFFD9D4)),
                ]),
              ]),
            ),
          ]),
        ),
      ),
    );
  }

  Widget _tag(String t, Color c) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(color: c, borderRadius: BorderRadius.circular(12)),
        child: Text(t, style: const TextStyle(color: Color(0xFF2A0B0D), fontWeight: FontWeight.w700, fontSize: 12.5)),
      );
}
