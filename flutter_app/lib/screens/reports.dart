// Reports: upload (camera / photos / PDF), the AI summary, add more files, add a later report and compare,
// and the pictures found inside the reports.
import 'dart:convert';
import 'web_feature.dart';

import 'package:file_selector/file_selector.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_markdown/flutter_markdown.dart';
import 'package:image_picker/image_picker.dart';

import '../core/data.dart';
import '../core/kv.dart';
import '../core/reports.dart';
import '../ui/chrome.dart';
import '../ui/ml.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

void openReports(BuildContext context) => openPage(context, 'report.html', Data.L('Reports', 'റിപ്പോർട്ടുകൾ'));

class ReportsScreen extends StatefulWidget {
  const ReportsScreen({super.key});
  @override
  State<ReportsScreen> createState() => _ReportsScreenState();
}

class _ReportsScreenState extends State<ReportsScreen> {
  Future<String>? summary;
  String? lastLang;

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return ListenableBuilder(
      listenable: KV.i,
      builder: (context, _) {
        final r = Data.report();
        if (r != null && (summary == null || lastLang != Reports.lang)) {
          lastLang = Reports.lang;
          summary = Reports.summaryText();
        }
        final follow = Reports.followups();
        final pics = Reports.visuals();
        return Scaffold(
          appBar: NxAppBar(title: T('AI Patient Reports Portal')),
          body: r == null
              ? ListView(padding: const EdgeInsets.all(20), children: [
                  Text('Upload your report', style: display(28, m.text)),
                  const SizedBox(height: 6),
                  Text('Discharge summary, prescriptions or lab reports. Photos or PDFs. The AI explains them in simple words and makes your medicine schedule.',
                      style: TextStyle(color: m.muted, height: 1.4)),
                  const SizedBox(height: 18),
                  FilledButton.icon(onPressed: () => _upload(context, UploadKind.first), icon: const Icon(Icons.upload_file), label: const Text('Add report files')),
                ])
              : ListView(padding: const EdgeInsets.fromLTRB(20, 8, 20, 48), children: [
                  Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    OutlinedButton.icon(onPressed: () => _upload(context, UploadKind.more), icon: const Icon(Icons.add), label: const Text('Add more to this summary')),
                    const SizedBox(height: 10),
                    OutlinedButton.icon(onPressed: () => _upload(context, UploadKind.compare), icon: const Icon(Icons.compare_arrows), label: const Text('New, later report: compare')),
                    if (pics.isNotEmpty) ...[
                      const SizedBox(height: 10),
                      OutlinedButton.icon(onPressed: () => openVisuals(context, pics, 0), icon: const Icon(Icons.image_outlined), label: Text('Pictures from your report (${pics.length})')),
                    ],
                  ]),
                  const SizedBox(height: 18),
                  Text('Files: ${r['dischargeName'] ?? ''}', style: TextStyle(color: m.muted, fontSize: 12.5)),
                  const SizedBox(height: 10),
                  MCard(
                    child: FutureBuilder<String>(
                      future: summary,
                      builder: (_, s) => s.connectionState != ConnectionState.done
                          ? Row(children: [const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5)), const SizedBox(width: 12), Text('Getting your summary…', style: TextStyle(color: m.muted))])
                          : MarkdownBody(data: s.data ?? '', styleSheet: _md(context)),
                    ),
                  ),
                  for (final f in follow.reversed) ...[
                    SectionTitle('Later report · ${'${f['createdAt'] ?? ''}'.length >= 10 ? '${f['createdAt']}'.substring(0, 10) : ''}'),
                    MCard(child: MarkdownBody(data: Data.localized(f['comparison']), styleSheet: _md(context))),
                  ],
                ]),
        );
      },
    );
  }

  MarkdownStyleSheet _md(BuildContext c) {
    final m = MX.of(c);
    return MarkdownStyleSheet.fromTheme(Theme.of(c)).copyWith(
      p: TextStyle(fontSize: 15.5, height: 1.55, color: m.text),
      h2: display(20, m.text, weight: FontWeight.w700),
      h3: display(17.5, m.text, weight: FontWeight.w700),
    );
  }

  Future<void> _upload(BuildContext context, UploadKind kind) async {
    final ok = await showModalBottomSheet<bool>(context: context, isScrollControlled: true, showDragHandle: true, builder: (_) => UploadSheet(kind: kind));
    if (ok == true) {
      setState(() => summary = Reports.summaryText());
      if (context.mounted) toast(context, T('Saved ✓ Your schedule and plan update next.'));
      Reports.syncSchedule().catchError((_) {});
    }
  }
}

enum UploadKind { first, more, compare }

class UploadSheet extends StatefulWidget {
  final UploadKind kind;
  const UploadSheet({super.key, required this.kind});
  @override
  State<UploadSheet> createState() => _UploadSheetState();
}

class _UploadSheetState extends State<UploadSheet> {
  final reports = <ReportFile>[], bills = <ReportFile>[];
  final notes = <String, String>{};
  bool busy = false;
  String msg = '';
  final picker = ImagePicker();

  Future<void> _addPhoto(List<ReportFile> to, ImageSource src) async {
    final List<XFile> list;
    if (src == ImageSource.camera) {
      final x = await picker.pickImage(source: src, imageQuality: 85, maxWidth: 2400);
      list = x == null ? <XFile>[] : [x];
    } else {
      list = await picker.pickMultiImage(imageQuality: 85, maxWidth: 2400);
    }
    for (final x in list) {
      final f = ReportFile(x.name, await x.readAsBytes());
      setState(() => to.add(f));
      _check(f);
    }
  }

  Future<void> _addPdf(List<ReportFile> to) async {
    final files = await openFiles(acceptedTypeGroups: [const XTypeGroup(label: 'PDF', extensions: ['pdf'], mimeTypes: ['application/pdf'])]);
    for (final x in files) {
      final f = ReportFile(x.name, await x.readAsBytes());
      setState(() => to.add(f));
    }
  }

  // Photos are checked first: blurry, cut-off or dark photos give wrong summaries
  Future<void> _check(ReportFile f) async {
    setState(() => notes[f.name] = T('Checking photo…'));
    final c = await Reports.checkPhoto(f);
    final st = '${c['status'] ?? ''}';
    setState(() => notes[f.name] = st == 'ok' || st == 'good'
        ? '✓ Clear'
        : st == 'unreadable'
            ? '⚠️ Hard to read. Retake it in good light, flat and straight.'
            : st == 'error' || st.isEmpty
                ? ''
                : '⚠️ ${(c['problems'] as List? ?? []).join(', ').replaceAll('_', ' ')}');
  }

  Future<void> _go() async {
    if (reports.isEmpty && bills.isEmpty) {
      setState(() => msg = T('Add at least one file.'));
      return;
    }
    setState(() { busy = true; msg = ''; });
    try {
      final err = switch (widget.kind) {
        UploadKind.first => await Reports.summarizeFirst(reports, bills),
        UploadKind.more => await Reports.addMore(reports, bills),
        UploadKind.compare => await Reports.compareNew(reports),
      };
      if (err != null) {
        setState(() { busy = false; msg = err; });
        return;
      }
      HapticFeedback.mediumImpact();
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      setState(() { busy = false; msg = 'Could not reach the AI. Check your internet and try again. ($e)'; });
    }
  }

  Widget _picker(String title, List<ReportFile> list, {bool pdf = true}) {
    final m = MX.of(context);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
      const SizedBox(height: 8),
      Wrap(spacing: 8, runSpacing: 8, children: [
        OutlinedButton.icon(onPressed: busy ? null : () => _addPhoto(list, ImageSource.camera), icon: const Icon(Icons.photo_camera_outlined), label: const Text('Camera')),
        OutlinedButton.icon(onPressed: busy ? null : () => _addPhoto(list, ImageSource.gallery), icon: const Icon(Icons.photo_library_outlined), label: const Text('Photos')),
        if (pdf) OutlinedButton.icon(onPressed: busy ? null : () => _addPdf(list), icon: const Icon(Icons.picture_as_pdf_outlined), label: const Text('PDF')),
      ]),
      for (final f in list)
        ListTile(
          contentPadding: EdgeInsets.zero,
          leading: Icon(f.isImage ? Icons.image_outlined : Icons.picture_as_pdf_outlined, color: m.mint),
          title: Text(f.name, maxLines: 1, overflow: TextOverflow.ellipsis),
          subtitle: (notes[f.name] ?? '').isEmpty ? null : Text(notes[f.name]!, style: TextStyle(color: (notes[f.name] ?? '').startsWith('⚠️') ? m.saffronInk : m.mint)),
          trailing: IconButton(icon: const Icon(Icons.close), onPressed: busy ? null : () => setState(() => list.remove(f))),
        ),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final title = switch (widget.kind) { UploadKind.first => T('Your reports'), UploadKind.more => T('Add more to this summary'), UploadKind.compare => T('A new, later report') };
    final sub = switch (widget.kind) {
      UploadKind.first => T('Add every page. Clear, flat photos work best.'),
      UploadKind.more => T('Pages you forgot. The summary is remade with everything.'),
      UploadKind.compare => T('A newer report. The AI tells you what changed.'),
    };
    return Padding(
      padding: EdgeInsets.fromLTRB(16, 0, 16, MediaQuery.of(context).viewInsets.bottom + 20),
      child: SingleChildScrollView(
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(title, style: display(22, m.text)),
          const SizedBox(height: 4),
          Text(sub, style: TextStyle(color: m.muted)),
          const SizedBox(height: 16),
          _picker('Reports', reports),
          if (widget.kind != UploadKind.compare) ...[const SizedBox(height: 14), _picker('Pharmacy bills (optional)', bills)],
          const SizedBox(height: 18),
          FilledButton(
            onPressed: busy ? null : _go,
            child: busy
                ? const Row(mainAxisSize: MainAxisSize.min, children: [SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5)), SizedBox(width: 12), Text('Reading your reports… (up to 2 min)')])
                : Text(widget.kind == UploadKind.compare ? T('Compare') : T('Make my summary')),
          ),
          if (msg.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Text(msg, style: TextStyle(color: m.coral))),
        ]),
      ),
    );
  }
}

// ---------- pictures from the reports ----------
void openVisuals(BuildContext context, List<Map<String, dynamic>> items, int start) =>
    Navigator.push(context, MaterialPageRoute(builder: (_) => _Visuals(items: items, start: start)));

class _Visuals extends StatelessWidget {
  final List<Map<String, dynamic>> items;
  final int start;
  const _Visuals({required this.items, required this.start});

  String pick(Map v, String f) => '${(Data.malayalam ? (v['${f}_ml'] ?? v['${f}_en']) : (v['${f}_en'] ?? v['${f}_ml'])) ?? ''}';

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Pictures from your report')),
      body: PageView.builder(
        controller: PageController(initialPage: start),
        itemCount: items.length,
        itemBuilder: (_, i) {
          final v = items[i];
          final img = '${v['image'] ?? ''}';
          final bytes = img.contains(',') ? base64Decode(img.split(',').last) : null;
          final doubt = v['concern'] != null && '${v['concern']}'.isNotEmpty || v['image_type'] == 'diagram';
          final labels = (v['labels'] as List? ?? []).whereType<Map>().map((l) => pick(l, 'text')).where((t) => t.isNotEmpty).toList();
          return ListView(padding: const EdgeInsets.all(16), children: [
            Text('${i + 1} of ${items.length} · ${v['file'] ?? ''}${v['page'] != null && v['page'] != 0 ? ', page ${v['page']}' : ''}', style: TextStyle(color: m.muted, fontSize: 12.5)),
            const SizedBox(height: 4),
            Text(pick(v, 'title').isEmpty ? '${v['kind'] ?? T('Picture')}' : pick(v, 'title'), style: display(22, m.text)),
            if (doubt) ...[
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: m.saffron.withValues(alpha: .12), borderRadius: BorderRadius.circular(16), border: Border.all(color: m.saffron)),
                child: Text('⚠️ Check this picture. ${pick(v, 'concern').isEmpty ? T('This looks like a drawing or diagram, not a real scan.') : pick(v, 'concern')}',
                    style: TextStyle(color: m.saffronInk, fontWeight: FontWeight.w600)),
              ),
            ],
            const SizedBox(height: 12),
            if (bytes != null)
              ClipRRect(
                borderRadius: BorderRadius.circular(18),
                child: Container(
                  decoration: BoxDecoration(border: doubt ? Border.all(color: m.saffron, width: 2) : null, borderRadius: BorderRadius.circular(18)),
                  child: InteractiveViewer(child: Image.memory(bytes, fit: BoxFit.contain)),
                ),
              ),
            const SizedBox(height: 12),
            Text(pick(v, 'explanation'), style: const TextStyle(fontSize: 15.5, height: 1.5)),
            if (labels.isNotEmpty) ...[
              const SizedBox(height: 10),
              Wrap(spacing: 6, runSpacing: 6, children: [for (final l in labels) Chip(label: Text(l))]),
            ],
            const SizedBox(height: 12),
            Text('Explained by AI from your report. Ask your doctor what these pictures mean for you.', style: TextStyle(color: m.muted, fontSize: 12.5)),
          ]);
        },
      ),
    );
  }
}
