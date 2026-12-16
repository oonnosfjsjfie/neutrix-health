// Voices and listening.
// - Emma speaks with the same natural voice as the website (the Neutrix server's /api/assistant/voice),
//   and falls back to the phone's British English voice when offline.
// - The exercise coach keeps its own voice: the phone's built-in voice (like the first version).
// - Listening (speech to text) uses the phone's own recogniser.
import 'dart:convert';
import 'dart:io';

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:http/http.dart' as http;
import 'package:path_provider/path_provider.dart';
import 'package:speech_to_text/speech_to_text.dart';

import 'cloud.dart';
import 'kv.dart';
import 'tr.dart';

class Voice {
  static final _tts = FlutterTts();
  static final _player = AudioPlayer();
  static final _stt = SpeechToText();
  static bool _sttReady = false;
  static void Function()? _onEnd;   // the current listen ended (silence, nothing heard, an error, or stopped)
  static int _n = 0;

  static bool get emmaVoiceOn => KV.i.get('nxEmmaVoice') != '0';
  static void setEmmaVoice(bool on) => KV.i.set('nxEmmaVoice', on ? '1' : '0');

  /// The coach / phone voice.
  static Future<void> say(String text, {String lang = 'en-IN'}) async {
    if (text.trim().isEmpty) return;
    try {
      await _tts.stop();
      await _tts.setLanguage(lang);
      await _tts.setSpeechRate(.5);
      await _tts.speak(text);
    } catch (_) {}
  }

  /// The phone's voice, waiting until it has finished (Emma in the page shell).
  static Future<void> sayAndWait(String text, {String lang = 'en-IN'}) async {
    if (text.trim().isEmpty) return;
    try {
      await _tts.stop();
      await _tts.awaitSpeakCompletion(true);
      await _tts.setLanguage(lang);
      await _tts.setSpeechRate(.5);
      await _tts.speak(text);
    } catch (_) {}
  }

  static Future<void> stop() async {
    try {
      await _tts.stop();
      await _player.stop();
    } catch (_) {}
  }

  /// Emma's natural voice from the server (falls back to the phone's en-GB voice).
  static Future<void> emma(String text, {bool malayalam = false}) async {
    final t = text.replaceAll(RegExp(r'[*_#>`|]'), '').replaceAll(RegExp(r'\s+'), ' ').trim();
    if (t.isEmpty) return;
    final my = ++_n;
    await stop();
    if (!malayalam) {
      try {
        final r = await http
            .post(Uri.parse('$kServer/api/assistant/voice'), headers: {'Content-Type': 'application/json'}, body: jsonEncode({'text': t.length > 600 ? t.substring(0, 600) : t}))
            .timeout(const Duration(seconds: 15));
        if (my != _n) return;
        if (r.statusCode == 200 && r.bodyBytes.length > 2000) {
          final dir = await getTemporaryDirectory();
          final f = File('${dir.path}/emma-$my.wav');
          await f.writeAsBytes(r.bodyBytes);
          await _player.play(DeviceFileSource(f.path));
          return;
        }
      } catch (_) {}
    }
    if (my != _n) return;
    await say(t, lang: Tr.ui != null ? Tr.speech[Tr.ui]! : malayalam ? 'ml-IN' : 'en-GB');
  }

  /// Listens once; calls [onText] with the words as they come, and [onEnd] when listening stops for any reason
  /// (Android ends a listen without a final result when it hears nothing it can recognise).
  static Future<bool> listen({required void Function(String words, bool done) onText, void Function()? onEnd, String locale = 'en_IN'}) async {
    try {
      if (!_sttReady) {
        _sttReady = await _stt.initialize(
          onStatus: (st) { if (st == 'done') { final f = _onEnd; _onEnd = null; f?.call(); } },
          onError: (_) { final f = _onEnd; _onEnd = null; f?.call(); },
        );
      }
      if (!_sttReady) return false;
      await stop();
      final old = _onEnd; _onEnd = null; old?.call();
      _onEnd = onEnd;
      await _stt.listen(
        onResult: (r) => onText(r.recognizedWords, r.finalResult),
        localeId: locale,
        listenFor: const Duration(seconds: 30),
        pauseFor: const Duration(seconds: 3),
      );
      return true;
    } catch (_) {
      return false;
    }
  }

  static Future<void> stopListening() async {
    try {
      await _stt.stop();
    } catch (_) {}
  }

  static bool get listening => _stt.isListening;
}
