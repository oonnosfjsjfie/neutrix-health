// More: tools, settings (theme, language), account.
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/cloud.dart';
import '../core/data.dart';
import '../core/kv.dart';
import '../core/lock.dart';
import '../core/native.dart';
import '../core/remind.dart';
import '../core/tr.dart';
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
import 'perms.dart';
import 'home.dart' show Unlock;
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
                leading: Text(icon, style: const TextStyle(fontSize: 18)),
                title: Text(label, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15.5)),
                trailing: trailing == null || trailing.isEmpty ? Icon(Icons.chevron_right, color: m.muted) : Text(trailing, style: TextStyle(color: m.muted)),
                onTap: onTap,
                minTileHeight: 52,
              ),
              Divider(height: 1, color: m.line.withValues(alpha: .6)),
            ]);
        Widget eyebrow(String t) => Padding(
              padding: const EdgeInsets.fromLTRB(4, 14, 4, 10),
              child: Text(t.toUpperCase(), style: TextStyle(color: m.muted, fontWeight: FontWeight.w800, fontSize: 11.5, letterSpacing: 1.2)),
            );
        // The same tools, in the same order and with the same rules, as the main app's More sheet:
        // tools that need a report, report comparisons or exercises only appear once they can be used
        final groups = <(String, List<(String, String, void Function(BuildContext))>)>[
          (Data.L('Recovery tools', 'റിക്കവറി ടൂളുകൾ'), [
            ('📄', Data.L('AI Summary', 'AI സംഗ്രഹം'), (c) => openDoc(c, DocKind.summary)),
            if (Unlock.report) ('📋', T('Reports'), (c) => openReports(c)),
            if (Unlock.report) ('🫀', T('3D View'), (c) => openBody3d(c)),
            if (Unlock.report) ('💊', T('Medicine plan'), (c) => openDoc(c, DocKind.plan)),
            ('✅', Data.L('Daily medicines', 'ദിവസ മരുന്നുകൾ'), (c) => Shell.goTab(c, 1)),
            if (Unlock.report) ('📅', T('Check-ups'), (c) => openDoc(c, DocKind.checkups)),
            if (Unlock.report) ('📈', Data.L('Improvements', 'മെച്ചപ്പെടലുകൾ'), (c) => openImprovements(c)),
            if (Unlock.exercise) ('🏃', Data.L('Exercise', 'വ്യായാമം'), (c) => openCoach(c)),
            ('🩺', Data.L('Recovery tracker', 'റിക്കവറി ട്രാക്കർ'), (c) => Shell.goTab(c, 2)),
            ('✉️', T('Ask Doctor'), (c) => openAskDoctor(c)),
            ('📊', Data.L('Progress report', 'പുരോഗതി റിപ്പോർട്ട്'), (c) => openCharts(c)),
            if (Unlock.report) ('🛡️', Data.L('My Care', 'എന്റെ പരിചരണം'), (c) => openCare(c)),
            if (Unlock.report) ('🧭', Data.L('My Recovery Path', 'രോഗമുക്തി വഴി'), (c) => openCareFlow(c)),
            ('🍽️', Data.L('Food Checker', 'ഭക്ഷണ പരിശോധന'), (c) => openFoodCheck(c)),
            ('🆘', Data.L('Emergency card', 'എമർജൻസി കാർഡ്'), (c) => openEmergencyCard(c)),
            if (Unlock.report) ('🪪', Data.L('Doctor card', 'ഡോക്ടർ കാർഡ്'), (c) => shareDoctorCard(c)),
            ('👨‍👩‍👧', Data.L('Family sharing', 'കുടുംബ പങ്കിടൽ'), (c) => openFamily(c)),
            if (Unlock.report) ('🛒', Data.L('Refills', 'റീഫിൽ'), (c) => openPage(c, 'refills.html', Data.L('Refills', 'റീഫിൽ'))),
            ('🩹', Data.L('Injury check', 'പരിക്ക് പരിശോധന'), (c) => openPage(c, 'injury.html', Data.L('Injury check', 'പരിക്ക് പരിശോധന'))),
            ('🏥', Data.L('Hospitals near me', 'അടുത്തുള്ള ആശുപത്രി'), (c) => launchUrl(Uri.parse('https://www.google.com/maps/search/hospitals+near+me'), mode: LaunchMode.externalApplication)),
            ('🤝', Data.L('Trusted people', 'വിശ്വസ്തർ'), (c) => openPage(c, 'trusted.html', Data.L('Trusted people', 'വിശ്വസ്തർ'))),
            ('👨‍👩‍👧', Data.L('Parental controls', 'രക്ഷാകർതൃ നിയന്ത്രണം'), (c) => openPage(c, 'parent.html', Data.L('Parental controls', 'രക്ഷാകർതൃ നിയന്ത്രണം'))),
            ('⚙️', Data.L('Settings', 'ക്രമീകരണങ്ങൾ'), (c) => openPage(c, 'settings.html', Data.L('Settings', 'ക്രമീകരണങ്ങൾ'))),
            ('💬', Data.L('AI chat', 'AI ചാറ്റ്'), (c) => Shell.emma(c)),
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
                crossAxisCount: 3, mainAxisSpacing: 10, crossAxisSpacing: 10, mainAxisExtent: 52 + 34 * scale.clamp(1.0, 1.8).toDouble()),
              itemBuilder: (_, i) => SheetTile(items[i].$1, items[i].$2, () => go(items[i].$3)),
            );
        final dark = theme == 'dark' || (theme == 'system' && MediaQuery.of(context).platformBrightness == Brightness.dark);
        return Container(
          decoration: BoxDecoration(color: m.surface, borderRadius: const BorderRadius.vertical(top: Radius.circular(28)), border: Border(top: BorderSide(color: m.line))),
          child: ListView(controller: widget.scroll, padding: const EdgeInsets.fromLTRB(16, 10, 16, 40), children: [
            Center(child: Container(width: 44, height: 5, decoration: BoxDecoration(color: m.line, borderRadius: BorderRadius.circular(3)))),
            for (final g in groups) ...[eyebrow(g.$1), grid(g.$2)],
            eyebrow(Data.L('Account & settings', 'അക്കൗണ്ടും ക്രമീകരണങ്ങളും')),
            Material(
              color: m.surface2,
              borderRadius: BorderRadius.circular(20),
              clipBehavior: Clip.antiAlias,
              child: Column(children: [
                row('👨‍👩‍👧‍👦', Data.L('Family hub: whose health', 'കുടുംബം: ആരുടെ ആരോഗ്യം'), () => go((c) => Navigator.push(c, MaterialPageRoute(builder: (_) => const IssuesScreen()))), trailing: '${Data.currentPerson()['name']}'),
                row('🗂', T('My issues'), () => go((c) => Navigator.push(c, MaterialPageRoute(builder: (_) => const IssuesScreen())))),
                row('👤', Data.L('My profile', 'എന്റെ പ്രൊഫൈൽ'), () => go(openProfile)),
                row('🔒', Data.L('Privacy & data', 'സ്വകാര്യതയും ഡാറ്റയും'), () => go(openPrivacy)),
                row('🌐', '${Data.L('Language', 'ഭാഷ')} · ${Tr.names[Tr.current]}', () => go(openLanguage)),
                row(dark ? '☀️' : '🌙', dark ? Data.L('Light mode', 'ലൈറ്റ് മോഡ്') : Data.L('Dark mode', 'ഡാർക്ക് മോഡ്'), () => KV.i.set('neutrixTheme', dark ? 'light' : 'dark')),
                row('🔤', Data.L('Easy reading', 'എളുപ്പത്തിൽ വായിക്കാൻ'), () => KV.i.set('nxReadable', readableMode ? '0' : '1'), trailing: readableMode ? T('On') : T('Off')),
                row('⏰', T('Medicine reminders'), () => Remind.setOn(!Remind.on), trailing: Remind.on ? T('On') : T('Off')),
                row('🔊', Data.L('Speak reminders aloud', 'ഓർമ്മപ്പെടുത്തൽ ഉറക്കെ പറയുക'), () {
                  Native.setSpeak(!Native.speakOn);
                  Remind.sync();
                  if (Native.speakOn) Native.test();
                }, trailing: Native.speakOn ? T('On') : T('Off')),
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
                row('🛂', Data.L('App permissions', 'ആപ്പ് അനുമതികൾ'), () => go((c) => openPermissions(c))),
                row('📜', T('Privacy policy'), () => launchUrl(Uri.parse('$kServer/privacy-policy.html'), mode: LaunchMode.externalApplication)),
                row('🌍', T('Open the website'), () => launchUrl(Uri.parse(kServer), mode: LaunchMode.externalApplication)),
                row('🔄', Data.L('Switch account', 'അക്കൗണ്ട് മാറുക'), () => go((c) => openSwitchAccount(c))),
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


/// English, Malayalam, Hindi or Tamil (Hindi and Tamil are translated; Emma speaks the same one)
Future<void> openLanguage(BuildContext context) => showModalBottomSheet(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (c) {
        final mx = MX.of(c);
        return Container(
          decoration: BoxDecoration(color: mx.surface, borderRadius: const BorderRadius.vertical(top: Radius.circular(28))),
          padding: EdgeInsets.fromLTRB(14, 12, 14, 14 + MediaQuery.of(c).padding.bottom),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Center(child: Container(width: 44, height: 5, decoration: BoxDecoration(color: mx.line, borderRadius: BorderRadius.circular(3)))),
            const SizedBox(height: 12),
            Padding(padding: const EdgeInsets.only(left: 6, bottom: 8), child: Text(Data.L('Language', 'ഭാഷ'), style: display(22, mx.text))),
            for (final l in Tr.langs)
              ListTile(
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                title: Text(Tr.names[l]!, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
                subtitle: l == 'English' ? null : Text(l),
                trailing: Tr.current == l ? Icon(Icons.check_circle, color: mx.mint) : null,
                onTap: () {
                  Navigator.pop(c);
                  Tr.set(l);
                },
              ),
          ]),
        );
      },
    );


/// Switch account: the accounts used on this phone; tap one to sign out of this one and sign in to it.
Future<void> openSwitchAccount(BuildContext context) => showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) {
        final m = MX.of(ctx);
        return StatefulBuilder(builder: (ctx, setS) {
          final me = Cloud.i.user;
          final list = Cloud.i.accounts;
          if (me != null && !list.any((a) => a['uid'] == me.uid)) list.insert(0, {'uid': me.uid, 'email': me.email ?? '', 'name': me.displayName ?? '', 'via': ''});
          list.sort((a, b) => (b['uid'] == me?.uid ? 1 : 0) - (a['uid'] == me?.uid ? 1 : 0));
          Future<void> go(Map<String, dynamic>? a) async {
            Navigator.pop(ctx);
            await Cloud.i.switchTo(a);
          }
          Widget avatar(Map<String, dynamic> a) {
            final label = ('${a['name'] ?? ''}'.trim().isNotEmpty ? '${a['name']}' : '${a['email'] ?? '?'}').trim();
            return CircleAvatar(radius: 21, backgroundColor: const Color(0xFF14B8A6), child: Text(label.isEmpty ? '?' : label[0].toUpperCase(), style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800)));
          }
          return SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(18, 0, 18, 18),
              child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text(Data.L('Switch account', 'അക്കൗണ്ട് മാറുക'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 19)),
                const SizedBox(height: 4),
                Text(Data.L('Your data is saved to your account first. You may need to sign in to the other account again.', 'നിങ്ങളുടെ ഡാറ്റ ആദ്യം അക്കൗണ്ടിൽ സേവ് ചെയ്യും. മറ്റേ അക്കൗണ്ടിൽ വീണ്ടും സൈൻ ഇൻ ചെയ്യേണ്ടി വരാം.'), style: TextStyle(color: m.muted, fontSize: 13)),
                const SizedBox(height: 12),
                for (final a in list)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Material(
                      color: a['uid'] == me?.uid ? const Color(0xFF14B8A6).withValues(alpha: .08) : Colors.transparent,
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: a['uid'] == me?.uid ? const Color(0xFF14B8A6) : m.line, width: 1.5)),
                      child: ListTile(
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                        leading: avatar(a),
                        title: Text('${(a['name'] ?? '').toString().isNotEmpty ? a['name'] : a['email']}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700)),
                        subtitle: Text('${a['email'] ?? ''}${a['via'] == 'google' ? ' · Google' : ''}', maxLines: 1, overflow: TextOverflow.ellipsis),
                        trailing: a['uid'] == me?.uid
                            ? Text('✓ ${Data.L('Signed in', 'സൈൻ ഇൻ')}', style: const TextStyle(color: Color(0xFF0F766E), fontWeight: FontWeight.w800, fontSize: 12.5))
                            : IconButton(
                                tooltip: Data.L('Remove from this phone', 'ഈ ഫോണിൽ നിന്ന് മാറ്റുക'),
                                icon: const Icon(Icons.close, size: 18),
                                onPressed: () { Cloud.i.forgetAccount('${a['uid']}'); setS(() {}); },
                              ),
                        onTap: a['uid'] == me?.uid ? null : () => go(a),
                      ),
                    ),
                  ),
                const SizedBox(height: 4),
                OutlinedButton(
                  style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(50), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14))),
                  onPressed: () => go(null),
                  child: Text('➕ ${Data.L('Add another account', 'മറ്റൊരു അക്കൗണ്ട് ചേർക്കുക')}', style: const TextStyle(fontWeight: FontWeight.w800)),
                ),
              ]),
            ),
          );
        });
      },
    );
