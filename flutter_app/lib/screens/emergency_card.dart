// Emergency QR card: what a stranger sees when they scan it, what is missing, a lock-screen picture and a link.
// The details are inside the QR itself (not stored online); scanning opens the website's emergency page.
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;
import 'web_feature.dart';
import '../core/data.dart';

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:path_provider/path_provider.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/emergency.dart';
import '../core/kv.dart';
import '../ui/chrome.dart';
import '../ui/ml.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'profile.dart';

void openEmergencyCard(BuildContext context) => openPage(context, 'emergency-card.html', Data.L('Emergency card', 'എമർജൻസി കാർഡ്'));

class EmergencyCardScreen extends StatefulWidget {
  const EmergencyCardScreen({super.key});
  @override
  State<EmergencyCardScreen> createState() => _EmergencyCardScreenState();
}

class _EmergencyCardScreenState extends State<EmergencyCardScreen> {
  final _card = GlobalKey();

  Future<void> _sharePicture(String name) async {
    try {
      final b = _card.currentContext!.findRenderObject() as RenderRepaintBoundary;
      final img = await b.toImage(pixelRatio: 3);
      final png = await img.toByteData(format: ui.ImageByteFormat.png);
      final dir = await getTemporaryDirectory();
      final f = File('${dir.path}/Neutrix-Emergency-QR.png');
      await f.writeAsBytes(png!.buffer.asUint8List());
      KV.i.set('neutrixEmergencySaved', _key(Emergency.data()));
      await Share.shareXFiles([XFile(f.path, mimeType: 'image/png')], text: 'Emergency medical info for $name. Scan the QR code.');
    } catch (_) {
      if (mounted) toast(context, T('Could not make the picture.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return Scaffold(
      appBar: NxAppBar(title: T('Emergency card')),
      body: ListenableBuilder(
        listenable: KV.i,
        builder: (context, _) {
          final d = Emergency.data();
          final link = Emergency.link(d);
          final missing = Emergency.missing(d);
          final saved = KV.i.get('neutrixEmergencySaved');
          final stale = saved != null && saved.startsWith('{') && saved != _key(d);
          final name = '${d['n'] ?? 'the patient'}';
          final meds = (d['m'] as List? ?? []);
          final w = (d['w'] as List? ?? []);
          return ListView(padding: const EdgeInsets.fromLTRB(20, 4, 20, 48), children: [
            Text('Lock-screen picture: anyone who scans it sees your conditions, all your medicines, allergies and who to call.',
                style: TextStyle(color: m.muted, height: 1.4)),
            const SizedBox(height: 16),
            if (stale)
              Container(
                margin: const EdgeInsets.only(bottom: 14),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: m.saffron.withValues(alpha: .1), borderRadius: BorderRadius.circular(14), border: Border.all(color: m.saffron)),
                child: Text('⚠️ Your details or medicines changed since you last saved the picture. Save it again so it matches.', style: TextStyle(color: m.saffronInk, fontWeight: FontWeight.w600)),
              ),
            Center(
              child: RepaintBoundary(
                key: _card,
                child: Container(
                  width: 300,
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(24), border: Border.all(color: const Color(0xFFE5484D), width: 3)),
                  child: Column(mainAxisSize: MainAxisSize.min, children: [
                    const Text('🆘 MEDICAL EMERGENCY', style: TextStyle(color: Color(0xFFE5484D), fontWeight: FontWeight.w900, fontSize: 16, letterSpacing: 1)),
                    const SizedBox(height: 4),
                    Text(name, style: const TextStyle(color: Colors.black, fontWeight: FontWeight.w800, fontSize: 18), textAlign: TextAlign.center),
                    if (d['bg'] != null) Text('Blood group ${d['bg']}', style: const TextStyle(color: Colors.black87, fontSize: 13)),
                    const SizedBox(height: 10),
                    QrImageView(data: link, size: 240, backgroundColor: Colors.white, errorCorrectionLevel: QrErrorCorrectLevel.M),
                    const SizedBox(height: 6),
                    const Text('Scan for conditions, all medicines and contacts', style: TextStyle(color: Colors.black54, fontSize: 12), textAlign: TextAlign.center),
                  ]),
                ),
              ),
            ),
            const SizedBox(height: 18),
            FilledButton.icon(onPressed: () => _sharePicture(name), icon: const Icon(Icons.image_outlined), label: const Text('Save or share the picture')),
            const SizedBox(height: 10),
            Row(children: [
              Expanded(child: OutlinedButton(onPressed: () => launchUrl(Uri.parse(link), mode: LaunchMode.externalApplication), child: const Text('What they see'))),
              const SizedBox(width: 10),
              Expanded(
                child: OutlinedButton(
                  onPressed: () {
                    Clipboard.setData(ClipboardData(text: link));
                    toast(context, T('Link copied.'));
                  },
                  child: const Text('Copy link'),
                ),
              ),
            ]),
            const SizedBox(height: 10),
            Text('Tip: set the picture as your lock-screen wallpaper (Gallery → Set as wallpaper → Lock screen).', style: TextStyle(color: m.muted, fontSize: 13, height: 1.4)),
            if (missing.isNotEmpty) ...[
              SectionTitle('Add these to make it complete'),
              MCard(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Column(children: [
                  for (final x in missing)
                    ListTile(
                      leading: Icon(Icons.radio_button_unchecked, color: m.saffronInk),
                      title: Text(x),
                      trailing: Icon(Icons.chevron_right, color: m.muted),
                      onTap: () => openProfile(context),
                    ),
                ]),
              ),
            ],
            SectionTitle('On the card'),
            MCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                _row(m, T('Conditions'), '${d['c'] ?? 'Not recorded'}'),
                _row(m, T('Allergies'), '${d['al'] ?? 'Not recorded'}'),
                for (final x in w) _row(m, x[0] == 'bleed' ? T('Blood thinners') : x[0] == 'sugar' ? T('Sugar-lowering medicine') : T('Implants'), '${x[1]}', alert: true),
                _row(m, T('Medicines'), meds.isEmpty ? T('None saved') : meds.map((x) => '${x[0]}${'${x[1]}'.isEmpty ? '' : ' (${x[1]})'}').join('\n')),
                if (d['tc'] is Map) _row(m, T('Trusted person'), [d['tc']['n'], d['tc']['p']].where((x) => '${x ?? ''}'.isNotEmpty).join(' · ')),
                if (d['cg'] is Map) _row(m, T('Contact'), [d['cg']['n'], d['cg']['p'], d['cg']['e']].where((x) => '${x ?? ''}'.isNotEmpty).join(' · ')),
              ]),
            ),
            const SizedBox(height: 12),
            Text('Everything is inside the QR code itself, not stored online. Anyone who scans it can read it, so it only has what helps in an emergency, not your reports.',
                style: TextStyle(color: m.muted, fontSize: 12.5, height: 1.4)),
          ]);
        },
      ),
    );
  }

  // the details apart from the date, to spot changes since the picture was saved
  static String _key(Map<String, dynamic> d) => jsonEncode(Map.of(d)..remove('u'));

  Widget _row(MX m, String k, String v, {bool alert = false}) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(k, style: TextStyle(color: alert ? m.coral : m.muted, fontSize: 12.5, fontWeight: FontWeight.w700)),
          const SizedBox(height: 2),
          Text(v, style: const TextStyle(height: 1.4)),
        ]),
      );
}

