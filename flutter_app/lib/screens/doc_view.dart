// Report summary, medicine plan and check-ups: the same saved AI pages as the website, shown natively.
import 'package:flutter/material.dart';
import 'package:flutter_markdown/flutter_markdown.dart';

import '../core/data.dart';
import '../core/kv.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

enum DocKind { summary, plan, checkups }

void openDoc(BuildContext context, DocKind k) => Navigator.push(context, MaterialPageRoute(builder: (_) => DocView(kind: k)));

class DocView extends StatelessWidget {
  final DocKind kind;
  const DocView({super.key, required this.kind});

  String get title => switch (kind) { DocKind.summary => 'Report summary', DocKind.plan => 'Medicine plan', DocKind.checkups => 'Check-ups' };

  String text() {
    switch (kind) {
      case DocKind.summary:
        final r = Data.report();
        return r == null ? '' : Data.localized(r['summaries']);
      case DocKind.plan:
        final p = Data.get('neutrixPlan');
        return p is Map ? Data.localized(p['content']) : '';
      case DocKind.checkups:
        final c = Data.get('neutrixCheckups');
        return c is Map ? Data.localized(c['content']) : '';
    }
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return ListenableBuilder(
      listenable: KV.i,
      builder: (context, _) {
        final t = text();
        return Scaffold(
          appBar: AppBar(title: Text(title)),
          body: t.isEmpty
              ? Padding(
                  padding: const EdgeInsets.all(20),
                  child: MCard(child: Text('Not made yet. Open this page once on the Neutrix website or app and it appears here too.', style: TextStyle(color: m.muted, height: 1.4))),
                )
              : Markdown(
                  data: t,
                  padding: const EdgeInsets.fromLTRB(18, 8, 18, 40),
                  styleSheet: MarkdownStyleSheet.fromTheme(Theme.of(context)).copyWith(
                    p: TextStyle(fontSize: 15.5, height: 1.55, color: m.text),
                    h2: display(21, m.text, weight: FontWeight.w700),
                    h3: display(18, m.text, weight: FontWeight.w700),
                    listBullet: TextStyle(color: m.mint),
                    blockquoteDecoration: BoxDecoration(color: m.surface2, borderRadius: BorderRadius.circular(12)),
                  ),
                ),
        );
      },
    );
  }
}
