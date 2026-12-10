// Hindi and Tamil (same as the website's nx-i18n.js): the app is written in English and Malayalam; when someone picks
// हिन्दी or தமிழ், every Data.L() / T() text is shown translated. Translations come from the server (/api/i18n) and
// are kept on the phone (nxTr_<language>); until one arrives the English shows, then the screen updates by itself.
import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

import 'cloud.dart' show kServer;
import 'kv.dart';

class Tr {
  static const langs = ['English', 'Malayalam', 'Hindi', 'Tamil'];
  static const names = {'English': 'English', 'Malayalam': 'മലയാളം', 'Hindi': 'हिन्दी', 'Tamil': 'தமிழ்'};
  static const speech = {'English': 'en-IN', 'Malayalam': 'ml-IN', 'Hindi': 'hi-IN', 'Tamil': 'ta-IN'};

  /// Hindi or Tamil when chosen, else null (English / Malayalam are built in)
  static String? get ui {
    final u = KV.i.get('neutrixUiLang');
    return u == 'Hindi' || u == 'Tamil' ? u : null;
  }

  static String get current => ui ?? (KV.i.get('neutrixLang') == 'Malayalam' ? 'Malayalam' : 'English');

  static void set(String lang) {
    if (lang == 'Hindi' || lang == 'Tamil') {
      KV.i.set('neutrixUiLang', lang);
      KV.i.set('neutrixLang', 'English');
    } else {
      KV.i.remove('neutrixUiLang');
      KV.i.set('neutrixLang', lang);
    }
  }

  static String? _loadedFor;
  static Map<String, String> _dict = {};
  static final Set<String> _queue = {}, _sent = {};
  static Timer? _timer;

  static Map<String, String> _d(String lang) {
    if (_loadedFor != lang) {
      _loadedFor = lang;
      final raw = KV.i.json('nxTr3_$lang');
      _dict = raw is Map ? raw.map((k, v) => MapEntry('$k', '$v')) : {};
      _queue.clear();
      _sent.clear();
    }
    return _dict;
  }

  static bool _wants(String s) {
    final t = s.trim();
    if (t.length < 2 || !RegExp(r'[A-Za-z]{2}').hasMatch(t)) return false;
    final latin = RegExp(r'[A-Za-z]').allMatches(t).length;
    final other = RegExp(r'[ऀ-ॿ஀-௿ഀ-ൿ]').allMatches(t).length;
    return other < latin;
  }

  /// The text in the chosen language (English until its translation has arrived).
  static String t(String en) {
    final lang = ui;
    if (lang == null || !_wants(en)) return en;
    final key = en.trim();
    final hit = _d(lang)[key];
    if (hit != null) return en.replaceFirst(key, hit);
    if (!_sent.contains(key) && _queue.add(key)) _timer ??= Timer(const Duration(milliseconds: 250), _flush);
    return en;
  }

  static Future<void> _flush() async {
    _timer = null;
    final lang = ui;
    if (lang == null || _queue.isEmpty) return;
    final batch = _queue.take(120).toList();
    _queue.removeAll(batch);
    _sent.addAll(batch);
    try {
      final r = await http
          .post(Uri.parse('$kServer/api/i18n'), headers: {'Content-Type': 'application/json'}, body: jsonEncode({'lang': lang, 'texts': batch}))
          .timeout(const Duration(seconds: 60));
      final j = jsonDecode(utf8.decode(r.bodyBytes));
      final got = j is Map && j['t'] is Map ? (j['t'] as Map) : const {};
      if (got.isNotEmpty && ui == lang) {
        final d = _d(lang);
        got.forEach((k, v) {
          if (v is String && v.trim().isNotEmpty) d['$k'] = v;
        });
        // not saved online (device-only); the screen rebuilds when this changes
        if (d.length > 6000) d.clear();
        KV.i.setJson('nxTr3_$lang', d);
      }
      // not translated this time: try again a little later
      for (final k in batch) {
        if (!got.containsKey(k)) Timer(const Duration(minutes: 2), () => _sent.remove(k));
      }
    } catch (_) {
      Timer(const Duration(seconds: 30), () => _sent.removeAll(batch));
    }
    if (_queue.isNotEmpty) _timer ??= Timer(const Duration(milliseconds: 250), _flush);
  }
}
