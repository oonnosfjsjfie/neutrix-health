// My medical issues: pick one, or add a new one (same list as the website).
import 'package:flutter/material.dart';

import '../core/cloud.dart';
import '../core/data.dart';
import '../core/kv.dart';
import '../ui/ml.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

const _cats = [
  ['surgery', '🏥', 'Surgery / Operation'], ['heart', '❤️', 'Heart'], ['diabetes', '🩸', 'Diabetes / Sugar'],
  ['infection', '🦠', 'Infection / Fever'], ['injury', '🦴', 'Injury / Fracture'], ['respiratory', '🫁', 'Breathing / Lungs'],
  ['pregnancy', '🤰', 'Pregnancy'], ['other', '🩺', 'Other'],
];

class IssuesScreen extends StatelessWidget {
  final bool root;
  const IssuesScreen({super.key, this.root = false});

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return ListenableBuilder(
      listenable: Listenable.merge([KV.i, Cloud.i]),
      builder: (context, _) {
        final list = Data.issues();
        final activeId = KV.i.get('neutrixActiveIssue');
        return Scaffold(
          appBar: root ? null : AppBar(title: const Text('My issues')),
          body: SafeArea(
            child: RefreshIndicator(
              onRefresh: () => Cloud.i.pull(),
              child: ListView(padding: const EdgeInsets.fromLTRB(20, 24, 20, 40), children: [
                if (root) ...[
                  Text('Your medical\nissues.', style: display(34, m.text)),
                  const SizedBox(height: 6),
                  Text('Each one keeps its own reports, medicines and check-ups.', style: TextStyle(color: m.muted)),
                  const SizedBox(height: 18),
                ],
                if (Cloud.i.syncing && list.isEmpty)
                  Padding(padding: const EdgeInsets.all(24), child: Center(child: Text('Getting your data…', style: TextStyle(color: m.muted)))),
                for (var n = 0; n < list.length; n++)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: Rise(
                      index: n,
                      child: MCard(
                        border: list[n].id == activeId ? m.mint : null,
                        onTap: () {
                          Data.setActive(list[n].id);
                          if (!root) Navigator.of(context).popUntil((r) => r.isFirst);
                        },
                        child: Row(children: [
                          Container(width: 48, height: 48, alignment: Alignment.center, decoration: BoxDecoration(color: m.surface2, borderRadius: BorderRadius.circular(16)),
                              child: Text(list[n].icon, style: const TextStyle(fontSize: 24))),
                          const SizedBox(width: 14),
                          Expanded(
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Text(list[n].title, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                              if (list[n].hospital.isNotEmpty || list[n].startDate.isNotEmpty)
                                Text([list[n].hospital, list[n].startDate].where((x) => x.isNotEmpty).join(' · '), style: TextStyle(color: m.muted, fontSize: 13)),
                            ]),
                          ),
                          Icon(Icons.chevron_right, color: m.muted),
                        ]),
                      ),
                    ),
                  ),
                const SizedBox(height: 6),
                OutlinedButton.icon(onPressed: () => _add(context), icon: const Icon(Icons.add), label: const Text('Add a medical issue')),
              ]),
            ),
          ),
        );
      },
    );
  }

  void _add(BuildContext context) {
    final title = TextEditingController(), hospital = TextEditingController();
    var cat = 'other';
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, set) => Padding(
          padding: EdgeInsets.fromLTRB(16, 0, 16, MediaQuery.of(ctx).viewInsets.bottom + 20),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text('New medical issue', style: display(22, MX.of(ctx).text)),
            const SizedBox(height: 14),
            TextField(controller: title, decoration: InputDecoration(labelText: T('Name, e.g. Heart attack')), textCapitalization: TextCapitalization.sentences),
            const SizedBox(height: 12),
            Wrap(spacing: 8, runSpacing: 8, children: [
              for (final c in _cats)
                ChoiceChip(label: Text('${c[1]} ${c[2]}'), selected: cat == c[0], onSelected: (_) => set(() => cat = c[0])),
            ]),
            const SizedBox(height: 12),
            TextField(controller: hospital, decoration: InputDecoration(labelText: T('Hospital (optional)'))),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: () {
                if (title.text.trim().isEmpty) return;
                final c = _cats.firstWhere((x) => x[0] == cat);
                final i = Data.addIssue(title: title.text.trim(), category: cat, icon: c[1], hospital: hospital.text.trim(),
                    startDate: Data.dayKey(DateTime.now()));
                Data.setActive(i.id);
                Navigator.pop(ctx);
                if (!root) Navigator.of(context).popUntil((r) => r.isFirst);
              },
              child: const Text('Add'),
            ),
          ]),
        ),
      ),
    );
  }
}
