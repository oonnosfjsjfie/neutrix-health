// The main app's look, shared by every screen: the top bar (issue / page name, SOS, bell with alerts, your
// picture), the recovery-tool tiles with their colourful icon frames, alert cards and the heartbeat line.
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/care.dart';
import '../core/cloud.dart';
import '../core/notes.dart';
import '../core/data.dart';
import '../core/kv.dart';
import '../screens/care.dart';
import '../screens/profile.dart';
import '../screens/distress.dart';
import '../screens/sos.dart';
import '../screens/web_feature.dart';
import 'theme.dart';

/// Things that need attention (the bell).
List<({String icon, String title, String text, String level, VoidCallback? Function(BuildContext) open})> appAlerts() {
  final out = <({String icon, String title, String text, String level, VoidCallback? Function(BuildContext) open})>[];
  VoidCallback? care(BuildContext c) => () => openCare(c);
  for (final u in Care.urgentReadings()) {
    out.add((icon: '⚠️', title: Data.L('Check this now', 'ഇപ്പോൾ ശ്രദ്ധിക്കുക'), text: u, level: 'red', open: care));
  }
  final safety = Care.safety(Care.medsNow());
  if (safety.isNotEmpty) {
    out.add((icon: '💊', title: Data.L('Medicine safety check', 'മരുന്ന് സുരക്ഷാ പരിശോധന'), text: safety.map((s) => s.title).join('\n'), level: safety.any((s) => s.level == 'high') ? 'red' : 'amber', open: care));
  }
  final s = Data.schedule();
  if (s != null) {
    final now = DateTime.now(), key = Data.dayKey(now), ticks = Data.ticks(s, key);
    final missed = Data.dosesForDay(s, key).where((d) => kSlots.containsKey(d['slot']) && !ticks.containsKey('${d['id']}') && now.hour >= (kSlots[d['slot']]![0] as int) + 3).toList();
    if (missed.isNotEmpty) {
      out.add((icon: '⏰', title: Data.L('${missed.length} missed dose${missed.length > 1 ? 's' : ''}', '${missed.length} ഡോസ് വിട്ടുപോയി'), text: missed.map(Data.doseName).join(', '), level: 'amber', open: (_) => null));
    }
  }
  for (final r in Care.refills().where((r) => r.low)) {
    out.add((icon: '🔁', title: Data.L('Refill soon: ${r.name}', 'ഉടൻ വാങ്ങുക: ${r.name}'), text: Data.L('About ${r.daysLeft} days left', 'ഏകദേശം ${r.daysLeft} ദിവസം ബാക്കി'), level: 'amber', open: care));
  }
  return out;
}

class NxAppBar extends StatelessWidget implements PreferredSizeWidget {
  final String? title, subtitle;
  final bool home, back, sos;
  final List<Widget> actions;
  const NxAppBar({super.key, this.title, this.subtitle, this.home = false, this.back = true, this.sos = false, this.actions = const []});
  @override
  Size get preferredSize => const Size.fromHeight(64);

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final canPop = back && Navigator.of(context).canPop();
    final issue = Data.active();
    return ListenableBuilder(
      listenable: KV.i,
      builder: (context, _) {
        final alerts = appAlerts();
        final name = '${Data.profile()['patientName'] ?? ''}'.trim();
        return Container(
          decoration: BoxDecoration(color: m.bg, border: Border(bottom: BorderSide(color: m.line.withValues(alpha: .6)))),
          child: SafeArea(
            bottom: false,
            child: SizedBox(
              height: 64,
              child: Row(children: [
                const SizedBox(width: 4),
                if (canPop)
                  IconButton(onPressed: () => Navigator.maybePop(context), icon: const Icon(Icons.arrow_back_ios_new_rounded, size: 20), tooltip: 'Back')
                else
                  const SizedBox(width: 10),
                if (home && issue != null) ...[Text(issue.icon, style: const TextStyle(fontSize: 24)), const SizedBox(width: 10)],
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.center, children: [
                    Text(home ? (issue?.title ?? 'Neutrix') : (title ?? ''), maxLines: 1, overflow: TextOverflow.ellipsis, style: display(home ? 22 : 20, m.text)),
                    if (home && Data.activePerson() != 'me')
                      Text(Data.L('For ${Data.currentPerson()['name']}', '${Data.currentPerson()['name']}-ന്'), maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: m.mint, fontSize: 12.5, fontWeight: FontWeight.w700)),
                    if (!home && (subtitle ?? issue?.title ?? '').isNotEmpty)
                      Text(subtitle ?? issue!.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: m.muted, fontSize: 12.5)),
                  ]),
                ),
                ...actions,
                const Padding(padding: EdgeInsets.only(right: 6), child: DistressPill()),
                if (home || sos) Padding(padding: const EdgeInsets.only(right: 8), child: SosPill(onTap: () => openSOS(context))),
                _Bell(count: alerts.length + Notes.unread()),
                const SizedBox(width: 8),
                Semantics(
                  button: true,
                  label: 'Profile',
                  child: GestureDetector(
                    onTap: () => openProfile(context),
                    child: _Avatar(name: name),
                  ),
                ),
                const SizedBox(width: 12),
              ]),
            ),
          ),
        );
      },
    );
  }
}

class _Avatar extends StatelessWidget {
  final String name;
  const _Avatar({required this.name});
  @override
  Widget build(BuildContext context) {
    // Like the main app: always the account owner (not the family member being looked after):
    // their own profile picture, else their Google picture, else the first letter of their name
    final mine = KV.i.json('neutrix_hospital_profile');
    final u = Cloud.i.user;
    var img = mine is Map ? '${mine['profileImage'] ?? ''}' : '';
    if (img.isEmpty) img = u?.photoURL ?? '';
    ImageProvider? photo;
    if (img.startsWith('data:image')) {
      try {
        photo = MemoryImage(base64Decode(img.substring(img.indexOf(',') + 1)));
      } catch (_) {}
    } else if (img.startsWith('http')) {
      photo = NetworkImage(img);
    }
    final ownName = (u?.displayName ?? '').trim().isNotEmpty ? u!.displayName!.trim() : (mine is Map ? '${mine['patientName'] ?? ''}'.trim() : '');
    final name = ownName.isNotEmpty ? ownName : (u?.email ?? this.name);
    return Container(
      width: 42,
      height: 42,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        gradient: const RadialGradient(center: Alignment(-.4, -.5), radius: .9, colors: [Color(0xFFA6FBE9), Color(0xFF2BB89C), Color(0xFF1D6FB0)], stops: [0, .55, 1]),
        image: photo == null ? null : DecorationImage(image: photo, fit: BoxFit.cover, onError: (_, __) {}),
      ),
      child: photo != null ? null : Text(name.isEmpty ? '?' : name[0].toUpperCase(), style: const TextStyle(color: Color(0xFF052A23), fontWeight: FontWeight.w800, fontSize: 18)),
    );
  }
}

class _Bell extends StatelessWidget {
  final int count;
  const _Bell({required this.count});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return SizedBox(
      width: 46,
      height: 46,
      child: Stack(clipBehavior: Clip.none, children: [
        Positioned.fill(
          child: Material(
            color: m.surface,
            shape: CircleBorder(side: BorderSide(color: m.line)),
            child: InkWell(
              customBorder: const CircleBorder(),
              onTap: () => showAlerts(context),
              child: Icon(Icons.notifications_none_rounded, color: m.text, size: 22),
            ),
          ),
        ),
        if (count > 0)
          Positioned(
            right: -3,
            top: -3,
            child: Container(
              constraints: const BoxConstraints(minWidth: 20),
              height: 20,
              padding: const EdgeInsets.symmetric(horizontal: 5),
              alignment: Alignment.center,
              decoration: BoxDecoration(color: m.saffron, borderRadius: BorderRadius.circular(10), border: Border.all(color: m.bg, width: 2)),
              child: Text('$count', style: TextStyle(color: m.onSaffron, fontSize: 11, fontWeight: FontWeight.w800)),
            ),
          ),
      ]),
    );
  }
}

void showAlerts(BuildContext context) {
  showModalBottomSheet(
    context: context,
    showDragHandle: true,
    isScrollControlled: true,
    builder: (ctx) => const _BellSheet(),
  ).whenComplete(() {});
  // seen once the list has been open a moment (like the main app)
  Future.delayed(const Duration(milliseconds: 1500), Notes.markAllRead);
}

/// The bell: what needs attention now, then every notification so far (Today / Earlier), like the main app.
class _BellSheet extends StatelessWidget {
  const _BellSheet();

  static String _when(String iso) {
    final d = DateTime.tryParse(iso)?.toLocal();
    if (d == null) return '';
    final now = DateTime.now(), mins = now.difference(d).inMinutes;
    if (mins < 1) return Data.L('just now', 'ഇപ്പോൾ');
    if (mins < 60) return Data.L('$mins min ago', '$mins മിനിറ്റ് മുമ്പ്');
    final h = d.hour % 12 == 0 ? 12 : d.hour % 12, mm = d.minute.toString().padLeft(2, '0'), ap = d.hour < 12 ? 'am' : 'pm';
    const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    final same = d.year == now.year && d.month == now.month && d.day == now.day;
    return same ? '$h:$mm $ap' : '${d.day} ${mon[d.month - 1]}, $h:$mm $ap';
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return ListenableBuilder(
      listenable: KV.i,
      builder: (ctx, _) {
        final list = appAlerts();
        final notes = Notes.all();
        final today = DateTime.now();
        bool isToday(Map n) {
          final d = DateTime.tryParse('${n['at']}')?.toLocal();
          return d != null && d.year == today.year && d.month == today.month && d.day == today.day;
        }
        String? last;
        final rows = <Widget>[];
        for (final n in notes) {
          final g = isToday(n) ? Data.L('TODAY', 'ഇന്ന്') : Data.L('EARLIER', 'മുമ്പ്');
          if (g != last) {
            last = g;
            rows.add(Padding(
              padding: const EdgeInsets.fromLTRB(2, 14, 0, 8),
              child: Text(g, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, letterSpacing: 1.6, color: m.muted)),
            ));
          }
          final lvl = '${n['level'] ?? 'info'}';
          final icon = '${n['icon'] ?? ''}'.isNotEmpty ? '${n['icon']}' : (lvl == 'red' ? '⚠️' : lvl == 'amber' ? '⏰' : lvl == 'good' ? '✅' : 'ℹ️');
          final href = '${n['href'] ?? ''}';
          final issue = '${n['issue'] ?? ''}';
          rows.add(Container(
            margin: const EdgeInsets.only(bottom: 8),
            decoration: BoxDecoration(
              color: n['read'] == true ? Colors.transparent : m.surface,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: lvl == 'red' ? m.coral : m.line.withValues(alpha: .7)),
            ),
            padding: const EdgeInsets.fromLTRB(14, 12, 6, 12),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(icon, style: const TextStyle(fontSize: 20)),
              const SizedBox(width: 10),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${n['title']}', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15, height: 1.35, color: m.text)),
                  if ('${n['text'] ?? ''}'.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text('${n['text']}', style: TextStyle(color: m.muted, fontSize: 14, height: 1.45)),
                  ],
                  const SizedBox(height: 6),
                  Wrap(crossAxisAlignment: WrapCrossAlignment.center, children: [
                    Text(_when('${n['at']}') + (issue.isNotEmpty ? ' · $issue' : ''), style: TextStyle(color: m.muted, fontSize: 12.5)),
                    if (href.isNotEmpty)
                      GestureDetector(
                        onTap: () {
                          Navigator.pop(ctx);
                          openPage(context, href, '${n['title']}');
                        },
                        child: Text('  ·  ${Data.L('Open', 'തുറക്കുക')}',
                            style: TextStyle(color: m.text, fontSize: 12.5, fontWeight: FontWeight.w700, decoration: TextDecoration.underline)),
                      ),
                  ]),
                ]),
              ),
              IconButton(
                visualDensity: VisualDensity.compact,
                tooltip: Data.L('Delete', 'ഇല്ലാതാക്കുക'),
                onPressed: () => Notes.remove('${n['id']}'),
                icon: Icon(Icons.close_rounded, size: 18, color: m.muted),
              ),
            ]),
          ));
        }
        return SafeArea(
          child: ConstrainedBox(
            constraints: BoxConstraints(maxHeight: MediaQuery.of(ctx).size.height * .85),
            child: ListView(shrinkWrap: true, padding: const EdgeInsets.fromLTRB(20, 0, 20, 24), children: [
              Row(children: [
                Expanded(child: Text(Data.L('Notifications', 'അറിയിപ്പുകൾ'), style: display(22, m.text))),
                if (notes.isNotEmpty) ...[
                  TextButton(onPressed: Notes.markAllRead, child: Text(Data.L('Mark all read', 'എല്ലാം വായിച്ചു'), style: TextStyle(color: m.muted, decoration: TextDecoration.underline))),
                  TextButton(onPressed: Notes.clear, child: Text(Data.L('Clear all', 'എല്ലാം മായ്ക്കുക'), style: TextStyle(color: m.muted, decoration: TextDecoration.underline))),
                ],
              ]),
              if (list.isNotEmpty) ...[
                const SizedBox(height: 8),
                Text(Data.L('NEEDS ATTENTION NOW', 'ഇപ്പോൾ ശ്രദ്ധിക്കേണ്ടവ'), style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, letterSpacing: 1.6, color: m.muted)),
                const SizedBox(height: 8),
                for (final a in list)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: AlertCard(
                      level: a.level,
                      title: '${a.icon} ${a.title}',
                      text: a.text,
                      onTap: a.open(ctx) == null
                          ? null
                          : () {
                              Navigator.pop(ctx);
                              a.open(context)!();
                            },
                    ),
                  ),
              ],
              ...rows,
              if (list.isEmpty && notes.isEmpty)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 28),
                  child: Column(children: [
                    const Text('🔔', style: TextStyle(fontSize: 34)),
                    const SizedBox(height: 10),
                    Text(
                        Data.L('No notifications yet. Missed doses, warnings, family alerts and weather alerts will show here.',
                            'ഇതുവരെ അറിയിപ്പുകളില്ല. വിട്ടുപോയ ഡോസുകൾ, മുന്നറിയിപ്പുകൾ, കുടുംബ അലേർട്ടുകൾ, കാലാവസ്ഥ അലേർട്ടുകൾ ഇവിടെ കാണാം.'),
                        textAlign: TextAlign.center,
                        style: TextStyle(color: m.muted, height: 1.5)),
                  ]),
                ),
            ]),
          ),
        );
      },
    );
  }
}

/// Red / amber bordered card, like the main app's warnings.
class AlertCard extends StatelessWidget {
  final String level, title;
  final String? text, action;
  final VoidCallback? onTap;
  final List<Widget> children;
  const AlertCard({super.key, required this.level, required this.title, this.text, this.action, this.onTap, this.children = const []});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final c = level == 'red' ? m.coral : level == 'amber' ? m.saffron : m.line;
    return Material(
      color: level == 'red' ? Color.alphaBlend(m.coral.withValues(alpha: .06), m.surface) : m.surface,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(22), side: BorderSide(color: c, width: level == 'red' ? 2 : 1)),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(18, 16, 18, 16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, style: const TextStyle(fontSize: 16, height: 1.45, fontWeight: FontWeight.w500)),
            if (text != null && text!.isNotEmpty) ...[const SizedBox(height: 6), Text(text!, style: TextStyle(color: m.muted, height: 1.45))],
            ...children,
            if (action != null) ...[
              const SizedBox(height: 14),
              OutlinedButton(
                onPressed: onTap,
                style: OutlinedButton.styleFrom(foregroundColor: m.text, side: BorderSide(color: m.line, width: 1.5)),
                child: Text(action!, style: const TextStyle(decoration: TextDecoration.underline)),
              ),
            ],
          ]),
        ),
      ),
    );
  }
}

/// Recovery tool tile: emoji in a colourful frame, name under it.
class ToolTile extends StatelessWidget {
  final String icon, label;
  final VoidCallback onTap;
  const ToolTile(this.icon, this.label, this.onTap, {super.key});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return Material(
      color: m.surface,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20), side: BorderSide(color: m.line)),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () {
          HapticFeedback.selectionClick();
          onTap();
        },
        child: Padding(
          padding: const EdgeInsets.fromLTRB(6, 14, 6, 12),
          child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
            // the main app's icon frame: a 2px pink-purple-blue-cyan border
            Container(
              width: 56,
              height: 56,
              padding: const EdgeInsets.all(2),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(16),
                gradient: const LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFFFF007A), Color(0xFFA855F7), Color(0xFF3B82F6), Color(0xFF00F2FE)]),
              ),
              child: Container(
                alignment: Alignment.center,
                decoration: BoxDecoration(color: m.surface, borderRadius: BorderRadius.circular(14)),
                child: Text(icon, style: const TextStyle(fontSize: 28)),
              ),
            ),
            const SizedBox(height: 8),
            Text(label, textAlign: TextAlign.center, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5, height: 1.25)),
          ]),
        ),
      ),
    );
  }
}

/// Plain tile used in the More sheet (emoji above the name).
class SheetTile extends StatelessWidget {
  final String icon, label;
  final VoidCallback onTap;
  const SheetTile(this.icon, this.label, this.onTap, {super.key});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return Material(
      color: m.surface2,
      borderRadius: BorderRadius.circular(20),
      child: InkWell(
        borderRadius: BorderRadius.circular(20),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(6, 12, 6, 8),
          child: Column(children: [
            Text(icon, style: const TextStyle(fontSize: 24, height: 1.1)),
            const SizedBox(height: 6),
            Expanded(
              child: Center(
                child: Text(label,
                    textAlign: TextAlign.center,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 12.5, height: 1.18)),
              ),
            ),
          ]),
        ),
      ),
    );
  }
}

/// The heartbeat line along the bottom of the dose card.
class EcgLine extends StatefulWidget {
  const EcgLine({super.key});
  @override
  State<EcgLine> createState() => _EcgLineState();
}

class _EcgLineState extends State<EcgLine> with SingleTickerProviderStateMixin {
  late final AnimationController c = AnimationController(vsync: this, duration: const Duration(milliseconds: 2800))..repeat();
  @override
  void dispose() {
    c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final still = MediaQuery.of(context).disableAnimations;
    return SizedBox(
      height: 34,
      child: AnimatedBuilder(animation: c, builder: (_, __) => CustomPaint(painter: _Ecg(still ? 1 : c.value, m.mint))),
    );
  }
}

class _Ecg extends CustomPainter {
  final double t;
  final Color color;
  _Ecg(this.t, this.color);
  @override
  void paint(Canvas canvas, Size s) {
    final sx = s.width / 356, sy = s.height / 34;
    final path = Path()
      ..moveTo(0, 22 * sy)
      ..lineTo(132 * sx, 22 * sy)
      ..lineTo(140 * sx, 6 * sy)
      ..lineTo(150 * sx, 32 * sy)
      ..lineTo(158 * sx, 14 * sy)
      ..lineTo(166 * sx, 22 * sy)
      ..lineTo(s.width, 22 * sy);
    final p = Paint()
      ..color = color.withValues(alpha: .5)
      ..strokeWidth = 2
      ..style = PaintingStyle.stroke;
    final metric = path.computeMetrics().first;
    final len = metric.length;
    final end = (Curves.easeInOut.transform(t) * len * 1.3).clamp(0, len).toDouble();
    canvas.drawPath(metric.extractPath(0, end), p);
  }

  @override
  bool shouldRepaint(_Ecg o) => o.t != t;
}

/// "Check your labels" note at the end of pages.
class LabelsNotice extends StatelessWidget {
  const LabelsNotice({super.key});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Container(
        padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
        decoration: BoxDecoration(
          color: m.saffron.withValues(alpha: .08),
          borderRadius: BorderRadius.circular(14),
          border: Border(left: BorderSide(color: m.saffron, width: 4)),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('⚠️ ${Data.L('Check your labels', 'ലേബലുകൾ പരിശോധിക്കുക')}', style: const TextStyle(fontWeight: FontWeight.w800)),
          const SizedBox(height: 4),
          Text(Data.L('Always confirm medicine names and doses against the printed pharmacy label.', 'മരുന്നിന്റെ പേരും ഡോസും എപ്പോഴും ഫാർമസി ലേബലുമായി ഒത്തുനോക്കുക.'),
              style: TextStyle(color: m.muted, height: 1.4)),
        ]),
      ),
      const SizedBox(height: 14),
      Text.rich(
        TextSpan(children: [
          TextSpan(text: '${Data.L('Notice', 'അറിയിപ്പ്')}: ', style: const TextStyle(fontWeight: FontWeight.w800)),
          TextSpan(text: Data.L('Neutrix organizes and explains medical records. It does not diagnose, prescribe, or replace advice from a qualified doctor. Double-check your physical prescription labels.',
              'Neutrix മെഡിക്കൽ രേഖകൾ ക്രമീകരിച്ച് വിശദീകരിക്കുന്നു. ഇത് രോഗനിർണയം നടത്തുകയോ മരുന്ന് കുറിക്കുകയോ ഡോക്ടറുടെ ഉപദേശത്തിന് പകരമാവുകയോ ചെയ്യുന്നില്ല.')),
        ]),
        style: TextStyle(color: m.muted, fontSize: 12.5, height: 1.45),
      ),
    ]);
  }
}

class SosPill extends StatefulWidget {
  final VoidCallback onTap;
  const SosPill({super.key, required this.onTap});
  @override
  State<SosPill> createState() => _SosPillState();
}

class _SosPillState extends State<SosPill> with SingleTickerProviderStateMixin {
  late final AnimationController c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1600))..repeat(reverse: true);
  @override
  void dispose() {
    c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return Semantics(
      button: true,
      label: 'Emergency',
      child: Material(
        color: m.coral,
        shape: const StadiumBorder(),
        child: InkWell(
          customBorder: const StadiumBorder(),
          onTap: widget.onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              FadeTransition(opacity: Tween(begin: .3, end: 1.0).animate(c), child: Container(width: 8, height: 8, decoration: const BoxDecoration(color: Color(0xFF1A0606), shape: BoxShape.circle))),
              const SizedBox(width: 6),
              const Text('SOS', style: TextStyle(color: Color(0xFF1A0606), fontWeight: FontWeight.w800, letterSpacing: .5)),
            ]),
          ),
        ),
      ),
    );
  }
}

/// Emergency call buttons (red filled + red outline).
class CallRow extends StatelessWidget {
  const CallRow({super.key});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return Padding(
      padding: const EdgeInsets.only(top: 14),
      child: Wrap(spacing: 10, runSpacing: 10, children: [
        FilledButton.icon(
          style: FilledButton.styleFrom(backgroundColor: const Color(0xFFDC2626), foregroundColor: Colors.white),
          onPressed: () => launchUrl(Uri.parse('tel:108')),
          icon: const Icon(Icons.call, size: 18),
          label: Text(Care.tr('Call 108 (ambulance)')),
        ),
        OutlinedButton.icon(
          style: OutlinedButton.styleFrom(foregroundColor: m.coral, side: BorderSide(color: m.coral, width: 1.5)),
          onPressed: () => launchUrl(Uri.parse('tel:112')),
          icon: const Icon(Icons.sos, size: 18),
          label: Text(Care.tr('Call 112 (emergency)')),
        ),
      ]),
    );
  }
}

