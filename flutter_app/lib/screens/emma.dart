// Emma, full screen: a big breathing orb and a chat (same AI as the website's Emma).
import 'package:flutter/material.dart';
import 'package:flutter_markdown/flutter_markdown.dart';

import '../core/api.dart';
import '../core/data.dart';
import '../core/offline_emma.dart';
import '../core/voice.dart';
import '../ui/ml.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

class EmmaScreen extends StatefulWidget {
  const EmmaScreen({super.key});
  @override
  State<EmmaScreen> createState() => _EmmaScreenState();
}

class _Msg {
  final String role, text;
  _Msg(this.role, this.text);
}

class _EmmaScreenState extends State<EmmaScreen> {
  static final List<_Msg> _history = [];
  final input = TextEditingController();
  final scroll = ScrollController();
  bool thinking = false, listening = false;
  bool voice = Voice.emmaVoiceOn;

  @override
  void dispose() {
    Voice.stop();
    Voice.stopListening();
    super.dispose();
  }

  Future<void> _mic() async {
    if (listening) {
      await Voice.stopListening();
      setState(() => listening = false);
      return;
    }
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

  static List<String> get chips => [T('What should I take now?'), T('Explain my report simply'), T('What can I eat?'), T('When is my next check-up?')];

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
      if (summary.isNotEmpty) 'Report summary: ${summary.length > 3000 ? summary.substring(0, 3000) : summary}',
    ].join('\n');
  }

  Future<void> send([String? text]) async {
    final t = (text ?? input.text).trim();
    if (t.isEmpty || thinking) return;
    input.clear();
    setState(() {
      _history.add(_Msg('user', t));
      thinking = true;
    });
    _down();
    try {
      final hist = _history.length > 11 ? _history.sublist(_history.length - 11, _history.length - 1) : _history.sublist(0, _history.length - 1);
      final r = await Api.post('/api/assistant', {
        'message': t,
        'history': hist.map((m) => {'role': m.role == 'user' ? 'user' : 'assistant', 'text': m.text}).toList(),
        'page': {'title': 'Neutrix Flutter app', 'url': 'app://emma', 'text': _context()},
        'language': Data.malayalam ? 'Malayalam' : 'English',
        'signed_in': true,
        'device': 'Flutter Android app',
        'name': Data.firstName(),
      });
      final say = '${r['say'] ?? ''}'.trim();
      final show = '${r['show'] ?? ''}'.trim();
      if (voice && mounted) Voice.emma(say.isNotEmpty ? say : show, malayalam: Data.malayalam);
      setState(() => _history.add(_Msg('ai', [say, show].where((x) => x.isNotEmpty).join('\n\n').isEmpty ? 'Sorry, I could not answer that. Try again.' : [say, show].where((x) => x.isNotEmpty).join('\n\n'))));
    } catch (e) {
      // no internet: answer from the saved details
      final reply = OfflineEmma.answer(t);
      setState(() {
        _history.add(_Msg('note', Data.L('Offline: answering from your saved details', 'ഓഫ്‌ലൈൻ: സേവ് ചെയ്ത വിവരങ്ങളിൽ നിന്ന്')));
        _history.add(_Msg('ai', reply));
      });
      if (voice && mounted) Voice.say(reply.replaceAll(RegExp(r'[*_#>`-]'), ' '), lang: Data.malayalam ? 'ml-IN' : 'en-GB');
    }
    setState(() => thinking = false);
    _down();
  }

  void _down() => WidgetsBinding.instance.addPostFrameCallback((_) {
        if (scroll.hasClients) scroll.animateTo(scroll.position.maxScrollExtent, duration: const Duration(milliseconds: 300), curve: Curves.easeOut);
      });

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    return Scaffold(
      body: Container(
        decoration: BoxDecoration(gradient: RadialGradient(center: const Alignment(0, -.7), radius: 1.2, colors: [Color.alphaBlend(m.mint.withValues(alpha: .18), m.bg), m.bg])),
        child: SafeArea(
          child: Column(children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
              child: Row(children: [
                IconButton.outlined(onPressed: () => Navigator.pop(context), icon: const Icon(Icons.close), tooltip: 'Close'),
                Expanded(child: Center(child: Text(T('Emma'), style: display(20, m.text)))),
                IconButton.outlined(
                  onPressed: () {
                    setState(() => voice = !voice);
                    Voice.setEmmaVoice(voice);
                    if (!voice) Voice.stop();
                  },
                  icon: Icon(voice ? Icons.volume_up_rounded : Icons.volume_off_rounded),
                  tooltip: voice ? 'Voice on' : 'Voice off',
                ),
                const SizedBox(width: 8),
                IconButton.outlined(onPressed: () => setState(() => _history.clear()), icon: const Icon(Icons.refresh), tooltip: 'New chat'),
              ]),
            ),
            Expanded(
              child: ListView(controller: scroll, padding: const EdgeInsets.fromLTRB(16, 8, 16, 8), children: [
                const SizedBox(height: 10),
                Center(child: Orb(size: _history.isEmpty ? 150 : 90, fast: thinking || listening)),
                const SizedBox(height: 14),
                Center(
                  child: Text(listening ? 'LISTENING…' : thinking ? 'THINKING…' : 'READY', style: TextStyle(color: m.mint, fontWeight: FontWeight.w800, letterSpacing: 2, fontSize: 11.5)),
                ),
                const SizedBox(height: 16),
                if (_history.isEmpty)
                  Center(child: Text('Hi${Data.firstName().isEmpty ? '' : ' ${Data.firstName()}'}, I’m Emma. Ask me anything about\nyour medicines, reports or recovery.', textAlign: TextAlign.center, style: TextStyle(color: m.muted, height: 1.4))),
                for (final msg in _history) _bubble(msg, m),
                if (thinking) Align(alignment: Alignment.centerLeft, child: Padding(padding: const EdgeInsets.all(8), child: SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: m.mint)))),
              ]),
            ),
            if (_history.isEmpty)
              SizedBox(
                height: 44,
                child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 16), children: [
                  for (final c in chips) Padding(padding: const EdgeInsets.only(right: 8), child: ActionChip(label: Text(c), onPressed: () => send(c))),
                ]),
              ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
              child: Row(children: [
                Expanded(child: TextField(controller: input, decoration: InputDecoration(hintText: T('Type or tap the mic…')), onSubmitted: (_) => send(), textInputAction: TextInputAction.send)),
                const SizedBox(width: 8),
                SizedBox(
                  width: 52, height: 52,
                  child: IconButton.outlined(
                    onPressed: thinking ? null : _mic,
                    style: IconButton.styleFrom(backgroundColor: listening ? m.coral.withValues(alpha: .2) : null, side: BorderSide(color: listening ? m.coral : m.line)),
                    icon: Icon(listening ? Icons.stop_rounded : Icons.mic_rounded, color: listening ? m.coral : m.mint),
                    tooltip: listening ? 'Stop' : 'Speak',
                  ),
                ),
                const SizedBox(width: 8),
                SizedBox(
                  width: 58, height: 58,
                  child: FilledButton(onPressed: thinking ? null : () => send(), style: FilledButton.styleFrom(padding: EdgeInsets.zero, shape: const CircleBorder()), child: const Icon(Icons.arrow_upward_rounded)),
                ),
              ]),
            ),
          ]),
        ),
      ),
    );
  }

  Widget _bubble(_Msg msg, MX m) {
    if (msg.role == 'note') return Padding(padding: const EdgeInsets.all(8), child: Text(msg.text, textAlign: TextAlign.center, style: TextStyle(color: m.muted, fontSize: 13)));
    final me = msg.role == 'user';
    return Rise(
      index: 0,
      child: Align(
        alignment: me ? Alignment.centerRight : Alignment.centerLeft,
        child: Container(
          margin: const EdgeInsets.symmetric(vertical: 5),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
          constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * .82),
          decoration: BoxDecoration(
            color: me ? m.surface2 : m.mint.withValues(alpha: .12),
            border: me ? null : Border.all(color: m.mint.withValues(alpha: .35)),
            borderRadius: BorderRadius.only(
              topLeft: const Radius.circular(20), topRight: const Radius.circular(20),
              bottomLeft: Radius.circular(me ? 20 : 6), bottomRight: Radius.circular(me ? 6 : 20),
            ),
          ),
          child: me ? Text(msg.text, style: const TextStyle(fontSize: 15.5)) : MarkdownBody(data: msg.text, styleSheet: MarkdownStyleSheet(p: const TextStyle(fontSize: 15.5, height: 1.4))),
        ),
      ),
    );
  }
}
