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
        final who = Data.activePerson();
        final list = Data.issuesOf(who);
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
                const _PeopleBar(),
                const SizedBox(height: 14),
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


// ---------- Family Hub: whose health (one login for Mom, Dad, Grandpa…) ----------
const _rel = [
  ['Mother', 'അമ്മ', '👩'], ['Father', 'അച്ഛൻ', '👨'], ['Grandmother', 'മുത്തശ്ശി', '👵'], ['Grandfather', 'മുത്തച്ഛൻ', '👴'],
  ['Wife', 'ഭാര്യ', '👩'], ['Husband', 'ഭർത്താവ്', '👨'], ['Daughter', 'മകൾ', '👧'], ['Son', 'മകൻ', '👦'], ['Other', 'മറ്റൊരാൾ', '🧑'],
];
String _relName(String r) {
  for (final x in _rel) {
    if (x[0] == r) return Data.L(x[0], x[1]);
  }
  return r;
}

class _PeopleBar extends StatelessWidget {
  const _PeopleBar();
  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final active = Data.activePerson();
    final all = Data.allPeople();
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(Data.L('WHOSE HEALTH', 'ആരുടെ ആരോഗ്യം'), style: TextStyle(color: m.muted, fontWeight: FontWeight.w800, fontSize: 12, letterSpacing: 1.6)),
      const SizedBox(height: 8),
      SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(children: [
          for (final p in all)
            Padding(
              padding: const EdgeInsets.only(right: 10),
              child: Material(
                color: m.surface,
                shape: StadiumBorder(side: BorderSide(color: p['id'] == active ? m.mint : m.line, width: p['id'] == active ? 2 : 1)),
                child: InkWell(
                  customBorder: const StadiumBorder(),
                  onTap: () => Data.setActivePerson('${p['id']}'),
                  onLongPress: p['me'] == true ? null : () => _personSheet(context, p),
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(8, 8, 16, 8),
                    child: Row(children: [
                      CircleAvatar(radius: 18, backgroundColor: m.mint.withValues(alpha: .15), child: Text('${p['icon'] ?? '🧑'}', style: const TextStyle(fontSize: 18))),
                      const SizedBox(width: 10),
                      Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text('${p['name']}', style: const TextStyle(fontWeight: FontWeight.w800)),
                        Text('${p['me'] == true ? Data.L('You', 'നിങ്ങൾ') : _relName('${p['relation']}')} · ${Data.issuesOf('${p['id']}').length}', style: TextStyle(color: m.muted, fontSize: 12)),
                      ]),
                    ]),
                  ),
                ),
              ),
            ),
          OutlinedButton.icon(onPressed: () => _personSheet(context, null), icon: const Icon(Icons.person_add_alt_1), label: Text(Data.L('Add family member', 'കുടുംബാംഗം'))),
        ]),
      ),
      if (active != 'me')
        Padding(
          padding: const EdgeInsets.only(top: 6),
          child: TextButton(onPressed: () => _personSheet(context, Data.currentPerson()), child: Text(Data.L('Rename or remove', 'പേര് മാറ്റുക / നീക്കം ചെയ്യുക'), style: TextStyle(color: m.mint))),
        ),
    ]);
  }
}

void _personSheet(BuildContext context, Map<String, dynamic>? p) {
  final name = TextEditingController(text: p == null ? '' : '${p['name']}');
  var rel = p == null ? 'Mother' : '${p['relation']}';
  String err = '';
  showModalBottomSheet(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, set) => Padding(
        padding: EdgeInsets.fromLTRB(20, 0, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(p == null ? Data.L('Add a family member', 'കുടുംബാംഗത്തെ ചേർക്കുക') : Data.L('Family member', 'കുടുംബാംഗം'), style: display(22, MX.of(ctx).text)),
          const SizedBox(height: 6),
          Text(Data.L('Each person gets their own profile, medical issues, reports and medicines. You manage them all from this one login.', 'ഓരോരുത്തർക്കും സ്വന്തം പ്രൊഫൈലും പ്രശ്നങ്ങളും റിപ്പോർട്ടുകളും മരുന്നുകളും.'),
              style: TextStyle(color: MX.of(ctx).muted, height: 1.4)),
          const SizedBox(height: 14),
          TextField(controller: name, decoration: InputDecoration(labelText: Data.L('Name', 'പേര്')), textCapitalization: TextCapitalization.words),
          const SizedBox(height: 12),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final r in _rel) ChoiceChip(label: Text('${r[2]} ${Data.L(r[0], r[1])}'), selected: rel == r[0], onSelected: (_) => set(() => rel = r[0])),
          ]),
          if (err.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Text(err, style: TextStyle(color: MX.of(ctx).coral))),
          const SizedBox(height: 16),
          Row(children: [
            if (p != null)
              Expanded(
                child: OutlinedButton(
                  onPressed: () {
                    if (!Data.removePerson('${p['id']}')) {
                      set(() => err = Data.L('Delete their medical issues first.', 'ആദ്യം ഇവരുടെ മെഡിക്കൽ പ്രശ്നങ്ങൾ ഇല്ലാതാക്കുക.'));
                      return;
                    }
                    Navigator.pop(ctx);
                  },
                  child: Text(Data.L('Remove', 'നീക്കം ചെയ്യുക')),
                ),
              ),
            if (p != null) const SizedBox(width: 10),
            Expanded(
              child: FilledButton(
                onPressed: () {
                  if (name.text.trim().isEmpty) return;
                  final icon = _rel.firstWhere((r) => r[0] == rel, orElse: () => _rel.last)[2];
                  if (p == null) {
                    Data.setActivePerson(Data.addPerson(name.text, rel, icon));
                  } else {
                    Data.updatePerson('${p['id']}', {'name': name.text.trim(), 'relation': rel, 'icon': icon});
                  }
                  Navigator.pop(ctx);
                },
                child: Text(p == null ? Data.L('Add', 'ചേർക്കുക') : Data.L('Save', 'സേവ്')),
              ),
            ),
          ]),
        ]),
      ),
    ),
  );
}
