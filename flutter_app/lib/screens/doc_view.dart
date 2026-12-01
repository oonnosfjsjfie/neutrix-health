// Medicine plan and check-ups: made by the AI from the reports (same saved pages as the website),
// remade when new reports come in, and translated when you switch language.
import 'package:flutter/material.dart';
import 'package:flutter_markdown/flutter_markdown.dart';
import 'web_feature.dart';

import '../core/data.dart';
import '../core/reports.dart';
import '../ui/chrome.dart';
import '../ui/ml.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'reports.dart';

enum DocKind { summary, plan, checkups }

void openDoc(BuildContext context, DocKind k) {
  // the main app's own pages
  if (k == DocKind.summary) {
    openPage(context, 'summary.html', Data.L('AI Summary', 'AI സംഗ്രഹം'));
  } else if (k == DocKind.plan) {
    openPage(context, 'medplan.html', Data.L('Medicine plan', 'മരുന്ന് പ്ലാൻ'));
  } else {
    openPage(context, 'checkups.html', Data.L('Check-ups', 'ചെക്കപ്പുകൾ'));
  }
}

class DocView extends StatefulWidget {
  final DocKind kind;
  const DocView({super.key, required this.kind});
  @override
  State<DocView> createState() => _DocViewState();
}

class _DocViewState extends State<DocView> {
  late Future<String> job = _load();

  String get title => widget.kind == DocKind.plan ? T('Medicine plan') : T('Check-ups');

  Future<String> _load({bool remake = false}) => widget.kind == DocKind.plan
      ? Reports.aiPage('neutrixPlan', '/api/medicine-plan', 'plan', remake: remake)
      : Reports.aiPage('neutrixCheckups', '/api/checkups', 'checkups', remake: remake);

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final hasReport = Data.report() != null;
    return Scaffold(
      appBar: NxAppBar(title: title, actions: [
        if (hasReport) IconButton(tooltip: T('Make it again'), icon: Icon(Icons.refresh), onPressed: () => setState(() => job = _load(remake: true))),
      ]),
      body: !hasReport
          ? Padding(
              padding: const EdgeInsets.all(20),
              child: MCard(
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  Text('Upload your report first. This page is made from it.', style: TextStyle(color: m.muted, height: 1.4)),
                  const SizedBox(height: 12),
                  FilledButton(onPressed: () => openReports(context), child: const Text('Go to Reports')),
                ]),
              ),
            )
          : FutureBuilder<String>(
              future: job,
              builder: (context, s) {
                if (s.connectionState != ConnectionState.done) {
                  return Center(
                    child: Column(mainAxisSize: MainAxisSize.min, children: [
                      const Orb(size: 80, fast: true),
                      const SizedBox(height: 18),
                      Text('Making your ${title.toLowerCase()}… (up to 1 min)', style: TextStyle(color: m.muted)),
                    ]),
                  );
                }
                if (s.hasError) {
                  return Padding(
                    padding: const EdgeInsets.all(20),
                    child: MCard(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                        Text('${s.error}'.replaceFirst('Exception: ', ''), style: TextStyle(color: m.coral)),
                        const SizedBox(height: 12),
                        FilledButton(onPressed: () => setState(() => job = _load()), child: const Text('Try again')),
                      ]),
                    ),
                  );
                }
                return Markdown(
                  data: s.data ?? '',
                  padding: const EdgeInsets.fromLTRB(18, 8, 18, 40),
                  styleSheet: MarkdownStyleSheet.fromTheme(Theme.of(context)).copyWith(
                    p: TextStyle(fontSize: 15.5, height: 1.55, color: m.text),
                    h2: display(21, m.text, weight: FontWeight.w700),
                    h3: display(18, m.text, weight: FontWeight.w700),
                    listBullet: TextStyle(color: m.mint),
                  ),
                );
              },
            ),
    );
  }
}
