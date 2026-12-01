// Family: share how your medicines are going (a code), and look after someone who shared a code with you.
// Same data as the website's Family Sharing and "Looking after" pages, so codes work across both.
import 'package:cloud_firestore/cloud_firestore.dart' show Timestamp;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';
import 'web_feature.dart';

import '../core/cloud.dart';
import '../core/data.dart';
import '../core/family.dart';
import '../core/kv.dart';
import '../ui/chrome.dart';
import '../ui/ml.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

void openFamily(BuildContext context) => openPage(context, 'family.html', Data.L('Family sharing', 'കുടുംബ പങ്കിടൽ'));

class FamilyScreen extends StatefulWidget {
  const FamilyScreen({super.key});
  @override
  State<FamilyScreen> createState() => _FamilyScreenState();
}

class _FamilyScreenState extends State<FamilyScreen> {
  bool busy = false;
  String error = '', status = '';
  final code = TextEditingController();

  @override
  void initState() {
    super.initState();
    if (Family.share() != null) {
      Family.update().then((ok) {
        if (mounted) setState(() => status = ok ? Data.L('Up to date.', 'പുതുക്കി.') : Data.L('Could not update right now; it will try again when you tick a dose.', 'ഇപ്പോൾ പുതുക്കാനായില്ല; ഡോസ് ടിക്ക് ചെയ്യുമ്പോൾ വീണ്ടും ശ്രമിക്കും.'));
      });
    }
  }

  Future<void> _on() async {
    setState(() {
      busy = true;
      error = '';
    });
    try {
      await Family.start();
    } catch (e) {
      final s = '$e';
      error = RegExp('permission|insufficient', caseSensitive: false).hasMatch(s)
          ? T('Sharing is not switched on for this app yet (the database rules need updating). Please ask the Neutrix team.')
          : s.contains('not-signed-in')
              ? T('Please sign in again first.')
              : T('Could not turn on sharing. Check the internet and try again.');
    }
    if (mounted) setState(() => busy = false);
  }

  String _message(String c) =>
      "I'm sharing how my medicines are going on Neutrix Health. Open $kServer/caregiver.html?code=$c (sign in) and use code ${Family.fmt(c)}.";

  void _addWatch() {
    final c = Family.clean(code.text);
    if (c.length != 10) {
      toast(context, T('The code has 10 letters and numbers, like ABCDE-23456.'));
      return;
    }
    Family.setWatching([c, ...Family.watching().where((x) => x != c)]);
    code.clear();
    FocusScope.of(context).unfocus();
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return Scaffold(
      appBar: NxAppBar(title: Data.L('Family sharing', 'കുടുംബവുമായി പങ്കിടൽ')),
      body: ListenableBuilder(
        listenable: KV.i,
        builder: (context, _) {
          final share = Family.share();
          final s = Family.summary();
          final issue = Data.active()?.title ?? '';
          final watching = Family.watching();
          return ListView(padding: const EdgeInsets.fromLTRB(20, 4, 20, 48), children: [
            MCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text(share == null ? '👨‍👩‍👧 Share with family' : '👨‍👩‍👧 Sharing is on', style: display(20, m.text, weight: FontWeight.w700)),
                const SizedBox(height: 6),
                if (share == null) ...[
                  Text('Let a son, daughter or carer see whether the medicines for “$issue” are being taken.', style: TextStyle(color: m.muted, height: 1.4)),
                  const SizedBox(height: 14),
                  Text('They will see:', style: const TextStyle(fontWeight: FontWeight.w700)),
                  const SizedBox(height: 6),
                  for (final x in [
                    'Today: ${s['taken']} of ${s['due']} doses taken, and which are still to take',
                    T('The last 7 days'),
                    T('Medicines running low'),
                    T('Serious symptoms or readings from the last 3 days'),
                  ])
                    Padding(padding: const EdgeInsets.only(bottom: 4), child: Text('•  $x', style: const TextStyle(height: 1.4))),
                  const SizedBox(height: 6),
                  Text('Your first name and the issue name are shown too. Your reports and documents are never shared.', style: TextStyle(color: m.muted, fontSize: 13, height: 1.4)),
                  if (error.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 12), child: Text(error, style: TextStyle(color: m.coral, fontWeight: FontWeight.w600))),
                  const SizedBox(height: 16),
                  FilledButton(onPressed: busy ? null : _on, child: Text(busy ? T('Turning on…') : T('Turn on sharing'))),
                ] else ...[
                  Text('For “$issue”. Give this code to your family member.', style: TextStyle(color: m.muted, height: 1.4)),
                  const SizedBox(height: 16),
                  Container(
                    padding: const EdgeInsets.symmetric(vertical: 18),
                    alignment: Alignment.center,
                    decoration: BoxDecoration(color: m.surface2, borderRadius: BorderRadius.circular(18), border: Border.all(color: m.mint.withValues(alpha: .5))),
                    child: SelectableText(Family.fmt(share['code']), style: display(32, m.mint).copyWith(letterSpacing: 3)),
                  ),
                  const SizedBox(height: 14),
                  FilledButton.icon(onPressed: () => Share.share(_message(share['code'])), icon: const Icon(Icons.share), label: const Text('Send the code')),
                  const SizedBox(height: 10),
                  Row(children: [
                    Expanded(
                      child: OutlinedButton(
                        onPressed: () {
                          Clipboard.setData(ClipboardData(text: _message(share['code'])));
                          toast(context, T('Copied.'));
                        },
                        child: const Text('Copy'),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: OutlinedButton(
                        style: OutlinedButton.styleFrom(foregroundColor: m.coral, side: BorderSide(color: m.coral, width: 1.5)),
                        onPressed: () async {
                          await Family.stop();
                          if (mounted) setState(() => status = '');
                        },
                        child: const Text('Stop sharing'),
                      ),
                    ),
                  ]),
                  if (status.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Text(status, style: TextStyle(color: m.muted, fontSize: 13))),
                ],
              ]),
            ),
            SectionTitle('🤝 Look after someone'),
            Text('If a family member shared a code with you, add it to see how their medicines are going. It updates live.', style: TextStyle(color: m.muted, height: 1.4)),
            const SizedBox(height: 12),
            Row(children: [
              Expanded(
                child: TextField(
                  controller: code,
                  textCapitalization: TextCapitalization.characters,
                  decoration: InputDecoration(labelText: T('Code, e.g. ABCDE-23456')),
                  onSubmitted: (_) => _addWatch(),
                ),
              ),
              const SizedBox(width: 10),
              IconButton.filled(onPressed: _addWatch, icon: const Icon(Icons.add), tooltip: 'Add'),
            ]),
            const SizedBox(height: 14),
            for (final c in watching) Padding(padding: const EdgeInsets.only(bottom: 14), child: _Watched(code: c)),
          ]);
        },
      ),
    );
  }
}

class _Watched extends StatelessWidget {
  final String code;
  const _Watched({required this.code});
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return StreamBuilder<Map<String, dynamic>?>(
      stream: Family.watch(code),
      builder: (context, snap) {
        final d = snap.data;
        Widget remove() => TextButton(
              onPressed: () => Family.setWatching(Family.watching().where((x) => x != code).toList()),
              child: Text('Remove', style: TextStyle(color: m.muted)),
            );
        if (snap.hasError) {
          return MCard(child: Row(children: [Expanded(child: Text('${Family.fmt(code)}: could not open. Check the code and the internet.', style: TextStyle(color: m.muted))), remove()]));
        }
        if (!snap.hasData && snap.connectionState == ConnectionState.waiting) {
          return const MCard(child: Center(child: Padding(padding: EdgeInsets.all(8), child: CircularProgressIndicator())));
        }
        if (d == null) {
          return MCard(child: Row(children: [Expanded(child: Text('${Family.fmt(code)}: this code is not shared any more.', style: TextStyle(color: m.muted))), remove()]));
        }
        final due = (d['due'] as num?)?.toInt() ?? 0, taken = (d['taken'] as num?)?.toInt() ?? 0;
        final pending = (d['pending'] as List? ?? []).whereType<Map>().toList();
        final alerts = (d['alerts'] as List? ?? []).map((e) => '$e').toList();
        final low = (d['low'] as List? ?? []).map((e) => '$e').toList();
        final week = (d['week'] as List? ?? []).whereType<Map>().toList();
        final pct = (d['pct'] as num?)?.toInt() ?? -1;
        final upd = d['updatedAt'] is Timestamp ? (d['updatedAt'] as Timestamp).toDate() : null;
        final today = Data.dayKey(DateTime.now());
        final old = d['day'] != today;
        return MCard(
          border: alerts.isNotEmpty ? m.coral : null,
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${d['name'] ?? ''}'.isEmpty ? Family.fmt(code) : '${d['name']}', style: display(20, m.text, weight: FontWeight.w700)),
                  Text([d['issue'], if (upd != null) 'updated ${upd.day}/${upd.month} ${upd.hour}:${upd.minute.toString().padLeft(2, '0')}'].where((x) => '${x ?? ''}'.isNotEmpty).join(' · '),
                      style: TextStyle(color: m.muted, fontSize: 12.5)),
                ]),
              ),
              remove(),
            ]),
            const SizedBox(height: 12),
            for (final a in alerts)
              Container(
                margin: const EdgeInsets.only(bottom: 8),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: m.coral.withValues(alpha: .1), borderRadius: BorderRadius.circular(14), border: Border.all(color: m.coral.withValues(alpha: .5))),
                child: Text('⚠️ $a', style: TextStyle(color: m.coral, fontWeight: FontWeight.w600, height: 1.35)),
              ),
            if (old)
              Text('Not opened the app today yet.', style: TextStyle(color: m.saffronInk, fontWeight: FontWeight.w600))
            else ...[
              Row(children: [
                DoseRing(done: taken, total: due, size: 92),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(due == 0 ? T('No doses today') : taken == due ? T('All doses taken today ✓') : '${due - taken} still to take', style: TextStyle(fontWeight: FontWeight.w800)),
                    for (final p in pending.take(4)) Text('• ${p['m']} (${kSlots[p['s']]?[1] ?? 'when needed'})', style: TextStyle(color: m.muted, fontSize: 13, height: 1.4)),
                    if (pending.length > 4) Text('+${pending.length - 4} more', style: TextStyle(color: m.muted, fontSize: 13)),
                  ]),
                ),
              ]),
            ],
            if (week.isNotEmpty) ...[
              const SizedBox(height: 14),
              Text(pct >= 0 ? 'Last days: $pct% of doses taken' : T('Last days'), style: TextStyle(fontWeight: FontWeight.w700)),
              const SizedBox(height: 8),
              Row(children: [
                for (final w in week)
                  Expanded(
                    child: Column(children: [
                      Container(
                        height: 26,
                        margin: const EdgeInsets.symmetric(horizontal: 3),
                        decoration: BoxDecoration(
                          color: (w['due'] ?? 0) == 0 ? m.surface2 : (w['taken'] ?? 0) >= (w['due'] ?? 0) ? m.mint : (w['taken'] ?? 0) > 0 ? m.saffron : m.coral.withValues(alpha: .7),
                          borderRadius: BorderRadius.circular(8),
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text('${w['taken']}/${w['due']}', style: TextStyle(fontSize: 10.5, color: m.muted)),
                    ]),
                  ),
              ]),
            ],
            if (low.isNotEmpty) ...[
              const SizedBox(height: 12),
              Text('🔁 Running low: ${low.join(', ')}', style: TextStyle(color: m.saffronInk, fontWeight: FontWeight.w600)),
            ],
            if (alerts.isNotEmpty) ...[
              const SizedBox(height: 10),
              OutlinedButton.icon(onPressed: () => launchUrl(Uri.parse('tel:108')), icon: const Icon(Icons.call), label: const Text('Call 108 (ambulance)')),
            ],
          ]),
        );
      },
    );
  }
}

