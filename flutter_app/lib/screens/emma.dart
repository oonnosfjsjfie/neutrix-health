// Emma, full screen, like the main app: the big orb, chat bubbles, suggestion chips, Voice / Detailed / A+,
// and a big mic. She can also use the app for you (open screens, tick doses, fill and save the tracker, settings).
import 'package:flutter/material.dart';
import 'package:flutter_markdown/flutter_markdown.dart';

import '../core/api.dart';
import '../core/data.dart';
import '../core/emma_actions.dart';
import '../core/kv.dart';
import '../core/offline_emma.dart';
import '../core/voice.dart';
import '../ui/ml.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'shell.dart';

class EmmaScreen extends StatefulWidget {
  const EmmaScreen({super.key});
  @override
  State<EmmaScreen> createState() => _EmmaScreenState();
}

class _Msg {
  final String role, text;
  final List? confirm; // steps waiting for "yes"
  _Msg(this.role, this.text, {this.confirm});
}

class _EmmaScreenState extends State<EmmaScreen> {
  static final List<_Msg> _history = [];
  static bool detail = false;
  final input = TextEditingController();
  final scroll = ScrollController();
  bool thinking = false, listening = false;
  bool voice = Voice.emmaVoiceOn;

  @override
  void initState() {
    super.initState();
    input.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    Voice.stopListening();
    super.dispose();
  }

  Future<void> _mic() async {
    if (listening) {
      await Voice.stopListening();
      setState(() => listening = false);
      return;
    }
    Voice.stop();
    final ok = await Voice.listen(
      locale: Data.malayalam ? 'ml_IN' : 'en_IN',
      onText: (words, done) {
        if (!mounted) return;
        setState(() {
          input.text = words;
          if (done) listening = false;
        });
        if (done && words.trim().isNotEmpty) send();
      },
    );
    if (!mounted) return;
    setState(() => listening = ok);
    if (!ok) toast(context, 'The microphone is not available. Allow it in the phone settings.');
  }

  static List<String> get chips => [
        Data.L('What can you do?', 'നിനക്ക് എന്തൊക്കെ ചെയ്യാം?'),
        Data.L('Open my medicine schedule', 'എന്റെ മരുന്ന് ഷെഡ്യൂൾ തുറക്കൂ'),
        Data.L('Read this page to me', 'ഈ പേജ് വായിച്ചു തരൂ'),
        Data.L('Make the text bigger', 'അക്ഷരം വലുതാക്കൂ'),
      ];

  String _context() {
    final issue = Data.active();
    final s = Data.schedule();
    final today = Data.dayKey(DateTime.now());
    final doses = s == null ? [] : Data.dosesForDay(s, today);
    final ticks = s == null ? {} : Data.ticks(s, today);
    final meds = doses.map((d) => '${Data.doseName(d)} (${d['slot']}${ticks.containsKey('${d['id']}') ? ', taken today' : ''})').join('; ');
    final r = Data.report();
    final summary = r == null ? '' : Data.localized(r['summaries']);
    final last = Data.tracker().isEmpty ? null : Data.tracker().last;
    return [
      'Medical issue: ${issue?.title ?? ''}',
      if (meds.isNotEmpty) 'Today\'s medicines: $meds',
      if (last != null) 'Last readings: BP ${last['bp'] ?? '-'}, sugar ${last['sugar'] ?? '-'}, weight ${last['weight'] ?? '-'}, temp ${last['temp'] ?? '-'}',
      if (summary.isNotEmpty) 'Report summary: ${summary.length > 2400 ? summary.substring(0, 2400) : summary}',
    ].join('\n');
  }

  List<Map<String, String>> _hist() {
    final h = _history.where((m) => m.role == 'user' || m.role == 'ai').toList();
    final from = h.length > 12 ? h.length - 12 : 0;
    return [for (final m in h.sublist(from)) {'role': m.role == 'user' ? 'user' : 'assistant', 'text': m.text}];
  }

  Future<void> send([String? text]) async {
    final t = (text ?? input.text).trim();
    if (t.isEmpty || thinking) return;
    input.clear();
    Voice.stop();
    setState(() {
      _history.add(_Msg('user', t));
      thinking = true;
    });
    _down();
    EmmaApp.pendingOpen = null;
    try {
      String message = t, results = '';
      // Emma may need a few turns to finish a task (do something, look again, do more)
      for (var turn = 0; turn < 4; turn++) {
        final r = await Api.post('/api/assistant', {
          'message': message,
          'history': _hist().sublist(0, _hist().length - (turn == 0 ? 1 : 0)),
          'page': EmmaApp.page(_context()),
          'results': results,
          'detail': detail,
          'language': Data.malayalam ? 'Malayalam' : 'English',
          'signed_in': true,
          'device': 'Neutrix Flutter phone app',
          'name': Data.firstName(),
        });
        final say = '${r['say'] ?? ''}'.trim(), show = '${r['show'] ?? ''}'.trim();
        final steps = (r['actions'] as List?) ?? const [];
        final reply = [say, show].where((x) => x.isNotEmpty).join('\n\n');
        if (r['confirm'] == true && steps.isNotEmpty) {
          _add(_Msg('ai', reply.isEmpty ? 'Should I do that?' : reply, confirm: steps), say);
          break;
        }
        if (reply.isNotEmpty) _add(_Msg('ai', reply), say.isNotEmpty ? say : show);
        if (steps.isEmpty) break;
        results = EmmaApp.run(steps);
        if (r['continue'] != true) break;
        message = '';
      }
    } catch (e) {
      // no internet: answer from the saved details
      final reply = OfflineEmma.answer(t);
      _add(_Msg('note', Data.L('Offline: answering from your saved details', 'ഓഫ്‌ലൈൻ: സേവ് ചെയ്ത വിവരങ്ങളിൽ നിന്ന്')), '');
      _add(_Msg('ai', reply), reply.replaceAll(RegExp(r'[*_#>`-]'), ' '));
    }
    if (!mounted) return;
    setState(() => thinking = false);
    _down();
    _openPending();
  }

  void _add(_Msg m, String speak) {
    if (!mounted) return;
    setState(() => _history.add(m));
    _down();
    if (voice && speak.isNotEmpty) Voice.emma(speak, malayalam: Data.malayalam);
  }

  /// Emma opened a screen: close her and show it (her voice keeps talking).
  void _openPending() {
    final open = EmmaApp.pendingOpen;
    EmmaApp.pendingOpen = null;
    if (open == null) return;
    Navigator.of(context).pop();
    final host = Shell.host;
    if (host != null) {
      Navigator.of(host).popUntil((r) => r.isFirst);
      open(host);
    }
  }

  Future<void> _confirm(_Msg m, bool yes) async {
    setState(() => _history[_history.indexOf(m)] = _Msg('ai', m.text));
    if (!yes) {
      _add(_Msg('ai', Data.L('Okay, I won’t.', 'ശരി, ചെയ്യുന്നില്ല.')), Data.L('Okay, I won’t.', 'ശരി, ചെയ്യുന്നില്ല.'));
      return;
    }
    final res = EmmaApp.run(m.confirm!);
    _add(_Msg('note', res), '');
    _openPending();
  }

  void _close() {
    Voice.stop();
    Navigator.pop(context);
  }

  void _down() => WidgetsBinding.instance.addPostFrameCallback((_) {
        if (scroll.hasClients) scroll.animateTo(scroll.position.maxScrollExtent, duration: const Duration(milliseconds: 300), curve: Curves.easeOut);
      });

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final typed = input.text.trim().isNotEmpty;
    Widget roundBtn(IconData icon, String tip, VoidCallback onTap) => SizedBox(
          width: 44,
          height: 44,
          child: IconButton(
            onPressed: onTap,
            tooltip: tip,
            style: IconButton.styleFrom(side: BorderSide(color: m.line), backgroundColor: m.bg.withValues(alpha: .4)),
            icon: Icon(icon, size: 20, color: m.text),
          ),
        );
    Widget toggle(String label, bool on, VoidCallback onTap) => Padding(
          padding: const EdgeInsets.only(right: 8),
          child: Material(
            color: on ? m.mint.withValues(alpha: .14) : Colors.transparent,
            shape: StadiumBorder(side: BorderSide(color: on ? m.mint : m.line)),
            child: InkWell(
              customBorder: const StadiumBorder(),
              onTap: onTap,
              child: Padding(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5), child: Text(label, style: TextStyle(fontSize: 13, color: on ? m.text : m.muted))),
            ),
          ),
        );
    final empty = _history.isEmpty;
    return Scaffold(
      body: Container(
        decoration: BoxDecoration(gradient: RadialGradient(center: const Alignment(0, -.62), radius: 1.1, colors: [Color.alphaBlend(m.mint.withValues(alpha: .16), m.bg), m.bg])),
        child: SafeArea(
          child: Column(children: [
            Expanded(
              child: Stack(children: [
                // faint ring around the orb, like the main app
                Positioned(
                  top: -60,
                  left: 0,
                  right: 0,
                  child: IgnorePointer(
                    child: Center(
                      child: Container(width: 390, height: 390, decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: m.mint.withValues(alpha: .12), width: 2))),
                    ),
                  ),
                ),
                ListView(controller: scroll, padding: const EdgeInsets.fromLTRB(16, 56, 16, 8), children: [
                  Center(child: Orb(size: empty ? 150 : 96, fast: thinking || listening)),
                  const SizedBox(height: 14),
                  Center(child: Text('Emma · ${Data.L('Neutrix Assistant', 'Neutrix സഹായി')}', style: display(20, m.text))),
                  const SizedBox(height: 4),
                  Center(
                    child: Text(listening ? 'LISTENING…' : thinking ? 'THINKING…' : 'READY', style: TextStyle(color: m.mint, fontWeight: FontWeight.w800, letterSpacing: 1.6, fontSize: 11.5)),
                  ),
                  const SizedBox(height: 16),
                  _bubble(
                      _Msg('ai',
                          Data.L('Hi${Data.firstName().isEmpty ? '' : ' ${Data.firstName()}'}, I’m Emma. Talk or type. I can open any screen, tick your doses, fill in your readings, change settings, or just chat.',
                              'ഹായ്, ഞാൻ എമ്മ. സംസാരിക്കൂ അല്ലെങ്കിൽ ടൈപ്പ് ചെയ്യൂ. ഏത് സ്ക്രീനും തുറക്കാം, ഡോസുകൾ ടിക്ക് ചെയ്യാം, റീഡിംഗുകൾ നൽകാം, ക്രമീകരണങ്ങൾ മാറ്റാം.')),
                      m),
                  for (final msg in _history) _bubble(msg, m),
                  if (thinking) Align(alignment: Alignment.centerLeft, child: Padding(padding: const EdgeInsets.all(10), child: SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: m.mint)))),
                ]),
                Positioned(
                  top: 6,
                  left: 12,
                  right: 12,
                  child: Row(children: [
                    roundBtn(Icons.keyboard_arrow_down_rounded, 'Close', _close),
                    const Spacer(),
                    if (!empty) ...[roundBtn(Icons.refresh_rounded, 'New chat', () => setState(_history.clear)), const SizedBox(width: 8)],
                    roundBtn(Icons.close_rounded, 'Close', _close),
                  ]),
                ),
              ]),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 6, 16, 0),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                if (empty)
                  Wrap(spacing: 8, runSpacing: 8, children: [
                    for (final c in chips)
                      Material(
                        color: m.surface,
                        shape: StadiumBorder(side: BorderSide(color: m.line)),
                        child: InkWell(
                          customBorder: const StadiumBorder(),
                          onTap: () => send(c),
                          child: Padding(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9), child: Text(c, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w500))),
                        ),
                      ),
                  ]),
                const SizedBox(height: 8),
                Row(children: [
                  toggle('🔊 ${Data.L('Voice', 'ശബ്ദം')}', voice, () {
                    setState(() => voice = !voice);
                    Voice.setEmmaVoice(voice);
                    if (!voice) Voice.stop();
                  }),
                  toggle('📖 ${Data.L('Detailed', 'വിശദമായി')}', detail, () => setState(() => detail = !detail)),
                  toggle('A+', readableMode, () => KV.i.set('nxReadable', readableMode ? '0' : '1')),
                ]),
              ]),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 14),
              child: Row(children: [
                Expanded(
                  child: TextField(
                    controller: input,
                    onSubmitted: (_) => send(),
                    textInputAction: TextInputAction.send,
                    decoration: InputDecoration(
                      hintText: T('Type or tap the mic…'),
                      contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 15),
                      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(22), borderSide: BorderSide(color: m.mint.withValues(alpha: .7), width: 1.5)),
                      focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(22), borderSide: BorderSide(color: m.mint, width: 2)),
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                // one big button: the mic, or send once something is typed
                GestureDetector(
                  onTap: thinking ? null : (typed ? () => send() : _mic),
                  child: Container(
                    width: 62,
                    height: 62,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      gradient: RadialGradient(center: const Alignment(-.3, -.4), colors: listening ? [const Color(0xFFFFB3B3), m.coral] : [const Color(0xFFFFE2B3), m.saffron, const Color(0xFFC77700)], stops: listening ? null : const [0, .5, 1]),
                      boxShadow: [BoxShadow(color: (listening ? m.coral : m.saffron).withValues(alpha: .45), blurRadius: 22)],
                    ),
                    child: Icon(listening ? Icons.stop_rounded : typed ? Icons.arrow_upward_rounded : Icons.mic_rounded, color: m.onSaffron, size: 28),
                  ),
                ),
              ]),
            ),
          ]),
        ),
      ),
    );
  }

  Widget _bubble(_Msg msg, MX m) {
    if (msg.role == 'note') return Padding(padding: const EdgeInsets.all(8), child: Text(msg.text, textAlign: TextAlign.center, style: TextStyle(color: m.muted, fontSize: 12.5)));
    final me = msg.role == 'user';
    return Rise(
      index: 0,
      child: Align(
        alignment: me ? Alignment.centerRight : Alignment.centerLeft,
        child: Container(
          margin: const EdgeInsets.symmetric(vertical: 5),
          padding: const EdgeInsets.symmetric(horizontal: 15, vertical: 12),
          constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * .82),
          decoration: BoxDecoration(
            color: me ? m.surface2 : Color.alphaBlend(m.mint.withValues(alpha: .12), m.surface),
            border: Border.all(color: me ? m.line : m.mint.withValues(alpha: .45)),
            borderRadius: BorderRadius.circular(18),
          ),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
            me ? Text(msg.text, style: const TextStyle(fontSize: 15.5, height: 1.4)) : MarkdownBody(data: msg.text, styleSheet: MarkdownStyleSheet(p: const TextStyle(fontSize: 15.5, height: 1.45))),
            if (msg.confirm != null) ...[
              const SizedBox(height: 10),
              Row(children: [
                FilledButton(onPressed: () => _confirm(msg, true), child: Text(Data.L('Yes, do it', 'അതെ, ചെയ്യൂ'))),
                const SizedBox(width: 8),
                OutlinedButton(onPressed: () => _confirm(msg, false), child: Text(Data.L('No', 'വേണ്ട'))),
              ]),
            ],
          ]),
        ),
      ),
    );
  }
}
