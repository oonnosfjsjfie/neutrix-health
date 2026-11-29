// More: tools, settings (theme, language), account.
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/cloud.dart';
import '../core/data.dart';
import '../core/kv.dart';
import '../core/lock.dart';
import '../core/remind.dart';
import '../core/voice.dart';
import '../core/updater.dart';
import '../ui/ml.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'ask_doctor.dart';
import 'care.dart';
import 'charts.dart';
import 'emergency_card.dart';
import 'family.dart';
import 'profile.dart';
import 'web_feature.dart';
import 'doc_view.dart';
import 'issues.dart';
import 'sos.dart';

class MoreScreen extends StatefulWidget {
  const MoreScreen({super.key});
  @override
  State<MoreScreen> createState() => _MoreScreenState();
}

class _MoreScreenState extends State<MoreScreen> {
  String? updateMsg;

  Future<void> _checkUpdate() async {
    setState(() => updateMsg = T('Checking…'));
    final r = await Updater.check(context, force: true);
    if (!mounted) return;
    setState(() => updateMsg = r == 'none' ? T('You have the latest version ✓') : r == 'new' ? T('New version found') : T('Could not check. Try again'));
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return ListenableBuilder(
      listenable: Listenable.merge([KV.i, Cloud.i]),
      builder: (context, _) {
        final theme = KV.i.get('neutrixTheme') ?? 'system';
        final c = Cloud.i;
        Widget row(String icon, String label, VoidCallback onTap, {String? trailing}) => ListTile(
              leading: Text(icon, style: const TextStyle(fontSize: 20)),
              title: Text(label, style: const TextStyle(fontWeight: FontWeight.w600)),
              trailing: trailing == null ? Icon(Icons.chevron_right, color: m.muted) : Text(trailing, style: TextStyle(color: m.muted)),
              onTap: onTap,
              minTileHeight: 54,
            );
        return SafeArea(
          bottom: false,
          child: ListView(padding: const EdgeInsets.fromLTRB(20, 16, 20, 150), children: [
            Text(T('More'), style: display(32, m.text)),
            const SizedBox(height: 14),
            MCard(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Column(children: [
                row('🩺', Data.L('My Care', 'എന്റെ പരിചരണം'), () => openCare(context)),
                row('📄', T('Reports & summary'), () => openDoc(context, DocKind.summary)),
                row('💊', T('Medicine plan'), () => openDoc(context, DocKind.plan)),
                row('📅', T('Check-ups'), () => openDoc(context, DocKind.checkups)),
                row('📈', T('Progress & charts'), () => openCharts(context)),
                row('🧍', T('3D View'), () => openBody3d(context)),
                row('🏃', T('Exercise coach'), () => openCoach(context)),
                row('🧑‍⚕️', T('Ask Doctor'), () => openAskDoctor(context)),
                row('📋', T('Doctor Card (PDF)'), () => shareDoctorCard(context)),
                row('👨‍👩‍👧', T('Family sharing'), () => openFamily(context)),
                row('🔳', T('Emergency QR card'), () => openEmergencyCard(context)),
                row('🆘', T('Emergency'), () => openSOS(context)),
                row('🗂', T('My issues'), () => Navigator.push(context, MaterialPageRoute(builder: (_) => IssuesScreen()))),
              ]),
            ),
            const SizedBox(height: 18),
            MCard(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Column(children: [
                row(theme == 'dark' ? '🌙' : theme == 'light' ? '☀️' : '🌗', T('Theme'), () {
                  final nextTheme = theme == 'system' ? 'dark' : theme == 'dark' ? 'light' : 'system';
                  if (nextTheme == 'system') {
                    KV.i.remove('neutrixTheme');
                  } else {
                    KV.i.set('neutrixTheme', nextTheme);
                  }
                }, trailing: theme == 'system' ? T('Phone setting') : theme == 'dark' ? T('Dark') : T('Light')),
                row('🌐', T('Language'), () => KV.i.set('neutrixLang', Data.malayalam ? 'English' : 'Malayalam'), trailing: Data.malayalam ? 'മലയാളം' : 'English'),
                row('⏰', T('Medicine reminders'), () => Remind.setOn(!Remind.on), trailing: Remind.on ? T('On') : T('Off')),
                row('🔊', T('Emma’s voice'), () => setState(() => Voice.setEmmaVoice(!Voice.emmaVoiceOn)), trailing: Voice.emmaVoiceOn ? T('On') : T('Off')),
                FutureBuilder<bool>(
                  future: Lock.available(),
                  builder: (context, s) => s.data != true
                      ? const SizedBox.shrink()
                      : row('🔐', T('Fingerprint lock'), () async {
                          final ok = await Lock.set(!Lock.on);
                          if (mounted) setState(() {});
                          if (!ok && context.mounted) toast(context, 'Not changed: the fingerprint check did not pass.');
                        }, trailing: Lock.on ? T('On') : T('Off')),
                ),
                row('🔄', T('Sync now'), () async {
                  final n = await Cloud.i.pull();
                  if (context.mounted) toast(context, n == 0 ? T('Up to date') : '$n updates downloaded');
                }, trailing: c.syncing ? T('Syncing…') : c.lastSync == null ? '' : T('Synced')),
                row('📜', T('Privacy policy'), () => launchUrl(Uri.parse('$kServer/privacy-policy.html'), mode: LaunchMode.externalApplication)),
                row('🌍', T('Open the website'), () => launchUrl(Uri.parse(kServer), mode: LaunchMode.externalApplication)),
                ListTile(
                  leading: const Text('⬆️', style: TextStyle(fontSize: 20)),
                  title: Text(T('Check for updates'), style: TextStyle(fontWeight: FontWeight.w600)),
                  subtitle: Text(updateMsg ?? 'Version ${Updater.name}${Updater.build > 0 ? ' (${Updater.build})' : ''}', style: TextStyle(color: m.muted)),
                  trailing: Icon(Icons.chevron_right, color: m.muted),
                  minTileHeight: 54,
                  onTap: _checkUpdate,
                ),
              ]),
            ),
            const SizedBox(height: 18),
            MCard(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Column(children: [
                ListTile(
                  leading: const Text('👤', style: TextStyle(fontSize: 20)),
                  title: Text(c.user?.email ?? '', style: const TextStyle(fontWeight: FontWeight.w600)),
                  subtitle: Text(T('Same account as the website'), style: TextStyle(color: m.muted)),
                ),
                row('🪪', T('Profile'), () => openProfile(context)),
                row('🚪', T('Sign out'), () => Cloud.i.signOut()),
              ]),
            ),
            const SizedBox(height: 16),
            Center(child: Text('Neutrix Flutter · v${Updater.name}', style: TextStyle(color: m.muted, fontSize: 12))),
          ]),
        );
      },
    );
  }
}
