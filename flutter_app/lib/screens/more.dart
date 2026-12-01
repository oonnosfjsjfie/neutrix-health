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
import '../ui/chrome.dart';
import '../ui/ml.dart';
import 'more_features.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'extras.dart';
import 'ask_doctor.dart';
import 'care.dart';
import 'charts.dart';
import 'emergency_card.dart';
import 'family.dart';
import 'profile.dart';
import 'shell.dart';
import 'web_feature.dart';
import 'doc_view.dart';
import 'issues.dart';
import 'reports.dart';

/// More: a bottom sheet over the current tab, like the main app (recovery tools grid + account & settings).
void showMore(BuildContext host) {
  showModalBottomSheet(
    context: host,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: Colors.transparent,
    builder: (_) => DraggableScrollableSheet(
      initialChildSize: .86,
      minChildSize: .5,
      maxChildSize: .96,
      expand: false,
      builder: (ctx, scroll) => MoreScreen(scroll: scroll, host: host),
    ),
  );
}

class MoreScreen extends StatefulWidget {
  final ScrollController? scroll;
  final BuildContext? host;
  const MoreScreen({super.key, this.scroll, this.host});
  @override
  State<MoreScreen> createState() => _MoreScreenState();
}

class _MoreScreenState extends State<MoreScreen> {
  String? updateMsg;

  Future<void> _checkUpdate() async {
    setState(() => updateMsg = T('Checking…'));
    final r = await Updater.check(widget.host ?? context, force: true);
    if (!mounted) return;
    setState(() => updateMsg = r == 'none' ? T('You have the latest version ✓') : r == 'new' ? T('New version found') : T('Could not check. Try again'));
  }

  /// Closes the sheet, then opens the tool from the screen underneath.
  void go(void Function(BuildContext c) open) {
    final host = widget.host;
    if (host == null) {
      open(context);
      return;
    }
    Navigator.pop(context);
    open(host);
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return ListenableBuilder(
      listenable: Listenable.merge([KV.i, Cloud.i]),
      builder: (context, _) {
        final theme = KV.i.get('neutrixTheme') ?? 'system';
        final c = Cloud.i;
        Widget row(String icon, String label, VoidCallback onTap, {String? trailing}) => Column(mainAxisSize: MainAxisSize.min, children: [
              ListTile(
                leading: Text(icon, style: const TextStyle(fontSize: 22)),
                title: Text(label, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 17)),
                trailing: trailing == null || trailing.isEmpty ? Icon(Icons.chevron_right, color: m.muted) : Text(trailing, style: TextStyle(color: m.muted)),
                onTap: onTap,
                minTileHeight: 60,
              ),
              Divider(height: 1, color: m.line.withValues(alpha: .6)),
            ]);
        Widget eyebrow(String t) => Padding(
              padding: const EdgeInsets.fromLTRB(4, 18, 4, 12),
              child: Text(t.toUpperCase(), style: TextStyle(color: m.muted, fontWeight: FontWeight.w800, fontSize: 12.5, letterSpacing: 1.6)),
            );
        // Tools in groups (same groups as the website's side menu), so the sheet reads in order instead of one long grid
        final groups = <(String, List<(String, String, void Function(BuildContext))>)>[
          (Data.L('My health', 'എന്റെ ആരോഗ്യം'), [
            ('📄', Data.L('AI Summary', 'AI സംഗ്രഹം'), (c) => openDoc(c, DocKind.summary)),
            ('📋', T('Reports'), (c) => openReports(c)),
            ('🫀', T('3D View'), (c) => openBody3d(c)),
            ('📈', Data.L('Improvements', 'മെച്ചപ്പെടലുകൾ'), (c) => openImprovements(c)),
            ('📉', Data.L('Charts', 'ചാർട്ടുകൾ'), (c) => openCharts(c)),
            ('📊', Data.L('Progress report', 'പുരോഗതി റിപ്പോർട്ട്'), (c) => shareDoctorCard(c)),
          ]),
          (Data.L('Medicines & care', 'മരുന്നും പരിചരണവും'), [
            ('💊', T('Medicine plan'), (c) => openDoc(c, DocKind.plan)),
            ('✅', Data.L('Daily medicines', 'ദിവസ മരുന്നുകൾ'), (c) => Shell.goTab(c, 1)),
            ('📷', Data.L('Pill check', 'ഗുളിക പരിശോധന'), (c) => openPillCheck(c)),
            ('🛡️', Data.L('My Care', 'എന്റെ പരിചരണം'), (c) => openCare(c)),
            ('🧭', Data.L('Recovery path', 'രോഗമുക്തി വഴി'), (c) => openCareFlow(c)),
            ('📅', T('Check-ups'), (c) => openDoc(c, DocKind.checkups)),
          ]),
          (Data.L('Daily', 'ദിവസവും'), [
            ('🩺', Data.L('Tracker', 'ട്രാക്കർ'), (c) => Shell.goTab(c, 2)),
            ('🍽️', Data.L('Food checker', 'ഭക്ഷണ പരിശോധന'), (c) => openFoodCheck(c)),
            ('🏃', Data.L('Exercise', 'വ്യായാമം'), (c) => openCoach(c)),
            ('🗓️', Data.L('Calendar', 'കലണ്ടർ'), (c) => openCalendar(c)),
            ('🎓', Data.L('Quick quiz', 'ചെറിയ ക്വിസ്'), (c) => openTeachBack(c)),
          ]),
          (Data.L('Doctor & family', 'ഡോക്ടറും കുടുംബവും'), [
            ('✉️', T('Ask Doctor'), (c) => openAskDoctor(c)),
            ('🪪', Data.L('Doctor card', 'ഡോക്ടർ കാർഡ്'), (c) => shareDoctorCard(c)),
            ('🆘', Data.L('Emergency card', 'എമർജൻസി കാർഡ്'), (c) => openEmergencyCard(c)),
            ('👨‍👩‍👧', Data.L('Family sharing', 'കുടുംബ പങ്കിടൽ'), (c) => openFamily(c)),
            ('🟢', Data.L('WhatsApp card', 'WhatsApp കാർഡ്'), (c) => openSummaryCard(c)),
          ]),
        ];
        // Tile height grows with the phone's text size, so two-line names never spill into the next row
        final scale = MediaQuery.textScalerOf(context).scale(13) / 13;
        Widget grid(List<(String, String, void Function(BuildContext))> items) => GridView.builder(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              padding: EdgeInsets.zero,
              itemCount: items.length,
              gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 3, mainAxisSpacing: 10, crossAxisSpacing: 10, mainAxisExtent: 58 + 36 * scale.clamp(1.0, 1.8).toDouble()),
              itemBuilder: (_, i) => SheetTile(items[i].$1, items[i].$2, () => go(items[i].$3)),
            );
        final dark = theme == 'dark' || (theme == 'system' && MediaQuery.of(context).platformBrightness == Brightness.dark);
        return Container(
          decoration: BoxDecoration(color: m.surface, borderRadius: const BorderRadius.vertical(top: Radius.circular(30)), border: Border(top: BorderSide(color: m.line))),
          child: ListView(controller: widget.scroll, padding: const EdgeInsets.fromLTRB(16, 10, 16, 40), children: [
            Center(child: Container(width: 44, height: 5, decoration: BoxDecoration(color: m.line, borderRadius: BorderRadius.circular(3)))),
            for (final g in groups) ...[eyebrow(g.$1), grid(g.$2)],
            eyebrow(Data.L('Account & settings', 'അക്കൗണ്ടും ക്രമീകരണങ്ങളും')),
            Container(
              decoration: BoxDecoration(color: m.surface2, borderRadius: BorderRadius.circular(24)),
              clipBehavior: Clip.antiAlias,
              child: Column(children: [
                row('👨‍👩‍👧‍👦', Data.L('Family hub: whose health', 'കുടുംബം: ആരുടെ ആരോഗ്യം'), () => go((c) => Navigator.push(c, MaterialPageRoute(builder: (_) => const IssuesScreen()))), trailing: '${Data.currentPerson()['name']}'),
                row('🗂', T('My issues'), () => go((c) => Navigator.push(c, MaterialPageRoute(builder: (_) => const IssuesScreen())))),
                row('👤', Data.L('My profile', 'എന്റെ പ്രൊഫൈൽ'), () => go(openProfile)),
                row('🔒', Data.L('Privacy & data', 'സ്വകാര്യതയും ഡാറ്റയും'), () => go(openPrivacy)),
                row('🌐', Data.malayalam ? 'English' : 'മലയാളം', () => KV.i.set('neutrixLang', Data.malayalam ? 'English' : 'Malayalam')),
                row(dark ? '☀️' : '🌙', dark ? Data.L('Light mode', 'ലൈറ്റ് മോഡ്') : Data.L('Dark mode', 'ഡാർക്ക് മോഡ്'), () => KV.i.set('neutrixTheme', dark ? 'light' : 'dark')),
                row('🔤', Data.L('Easy reading', 'എളുപ്പത്തിൽ വായിക്കാൻ'), () => KV.i.set('nxReadable', readableMode ? '0' : '1'), trailing: readableMode ? T('On') : T('Off')),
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
                ListTile(
                  leading: const Text('⬆️', style: TextStyle(fontSize: 22)),
                  title: Text(T('Check for updates'), style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 17)),
                  subtitle: Text(updateMsg ?? 'Version ${Updater.name}${Updater.build > 0 ? ' (${Updater.build})' : ''}', style: TextStyle(color: m.muted)),
                  trailing: Icon(Icons.chevron_right, color: m.muted),
                  minTileHeight: 60,
                  onTap: _checkUpdate,
                ),
                row('📜', T('Privacy policy'), () => launchUrl(Uri.parse('$kServer/privacy-policy.html'), mode: LaunchMode.externalApplication)),
                row('🌍', T('Open the website'), () => launchUrl(Uri.parse(kServer), mode: LaunchMode.externalApplication)),
                row('🚪', T('Sign out'), () {
                  Navigator.pop(context);
                  Cloud.i.signOut();
                }),
              ]),
            ),
            const SizedBox(height: 14),
            Center(child: Text('${c.user?.email ?? ''}  ·  ${T('Same account as the website')}', textAlign: TextAlign.center, style: TextStyle(color: m.muted, fontSize: 12))),
            const SizedBox(height: 4),
            Center(child: Text('Neutrix Flutter · v${Updater.name}', style: TextStyle(color: m.muted, fontSize: 12))),
          ]),
        );
      },
    );
  }
}
