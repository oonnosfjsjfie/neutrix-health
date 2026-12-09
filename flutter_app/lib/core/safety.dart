// Safety & easy mode (the switches are in Profile, the same as the website, synced through the account):
//  - Elder mode ('neutrixElder' = '1'): a big, simple "My day" home (see screens/elder.dart).
//  - Fall detection ('neutrixFall' = '1'): a drop, a hard hit, then stillness → "Did you fall?" with a 30-second
//    countdown; no answer = Distress starts by itself and alerts family + trusted people. Works while the app is open.
//  - One-tap refills ('neutrixRefill' = '1mg' | 'pharmeasy' | 'netmeds' | 'apollo' | 'local'): an Order button on
//    medicines that are running low.
import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:sensors_plus/sensors_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import 'crash.dart';
import 'data.dart';
import 'distress.dart';
import 'kv.dart';
import 'trusted.dart';
import 'voice.dart';
import 'tr.dart';

/// English, translated for Hindi / Tamil (same as T), with our own Malayalam
String tl(String en, String ml) => Data.malayalam ? ml : Tr.t(en);

class Safety {
  static bool get elder => KV.i.get('neutrixElder') == '1';
  static bool get fall => KV.i.get('neutrixFall') == '1';
  static String get store => KV.i.get('neutrixRefill') ?? '';

  // ---------- one-tap refills ----------
  static const _stores = {'1mg': 'Tata 1mg', 'pharmeasy': 'PharmEasy', 'netmeds': 'Netmeds', 'apollo': 'Apollo 24|7', 'local': ''};
  static bool get refillOn => _stores.containsKey(store);
  static String refillLabel() => store == 'local' ? tl('Ask my pharmacy', 'എന്റെ ഫാർമസിയോട് ചോദിക്കുക') : '${tl('Order on', 'ഓർഡർ:')} ${_stores[store] ?? ''}';
  static Future<void> order(String name, [String extra = '']) async {
    final base = name.replaceFirst(RegExp(r'^\s*(tablets?|tab|capsules?|cap|syrup|syp|syr|inj)\b\.?\s*', caseSensitive: false), '').trim();
    final num = RegExp(r'\d+(\.\d+)?').firstMatch(extra)?.group(0);
    final q = (extra.isNotEmpty && !(num != null && base.contains(num)) ? '$base $extra' : base).trim();
    final e = Uri.encodeComponent(q);
    String url;
    switch (store) {
      case '1mg': url = 'https://www.1mg.com/search/all?name=$e'; break;
      case 'pharmeasy': url = 'https://pharmeasy.in/search/all?name=$e'; break;
      case 'netmeds': url = 'https://www.netmeds.com/catalogsearch/result/$e/all'; break;
      case 'apollo': url = 'https://www.apollo247.com/search-medicines/$e'; break;
      case 'local':
        var ph = (KV.i.get('neutrixRefillPhone') ?? '').replaceAll(RegExp(r'[^\d+]'), '').replaceFirst('+', '');
        if (ph.isEmpty) return;
        if (ph.length == 10) ph = '91$ph';
        final who = Data.firstName();
        url = 'https://wa.me/$ph?text=${Uri.encodeComponent('Hello, I need a refill of $q${who.isEmpty ? '' : ' for $who'}. Please keep it ready. Thank you.')}';
        break;
      default: return;
    }
    await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  }

  // ---------- fall detection ----------
  static StreamSubscription<AccelerometerEvent>? _sub;
  static int _ff = 0, _impact = 0, _calm = 0, _last = 0;
  static bool _open = false;

  static void start() {
    KV.i.addListener(_apply);
    _apply();
  }

  static void _apply() {
    if (fall && _sub == null) {
      try {
        _sub = accelerometerEventStream(samplingPeriod: SensorInterval.gameInterval).listen(_onMotion, onError: (_) {});
      } catch (_) {}
    } else if (!fall && _sub != null) {
      _sub!.cancel();
      _sub = null;
    }
  }

  static void _onMotion(AccelerometerEvent e) {
    final g = sqrt(e.x * e.x + e.y * e.y + e.z * e.z), t = DateTime.now().millisecondsSinceEpoch;
    if (g < 3.2) {
      if (_ff == 0) _ff = t;                                   // falling: almost weightless
    } else {
      if (_ff != 0 && t - _ff > 70 && g > 20 && _impact == 0) { _impact = t; _calm = 0; }   // then a hard hit
      if (g <= 20) _ff = 0;
    }
    if (_impact != 0) {
      if (t - _impact > 300) {
        if ((g - 9.8).abs() < 2.6) {
          if (_calm == 0) _calm = t;
        } else {
          _calm = 0;
        }
        if (_calm != 0 && t - _calm > 1200) { _impact = 0; _ff = 0; _calm = 0; fallen(); }   // then lying still
      }
      if (_impact != 0 && t - _impact > 4000) { _impact = 0; _ff = 0; _calm = 0; }          // got up / just dropped the phone
    }
  }

  /// The "Did you fall?" screen. test: a 10-second try that sends nothing.
  static Future<void> fallen({bool test = false}) async {
    final now = DateTime.now().millisecondsSinceEpoch;
    if (_open || (!test && now - _last < 60000)) return;
    if (!test) _last = now;
    final ctx = CrashReport.nav.currentContext;
    if (ctx == null) return;
    _open = true;
    HapticFeedback.heavyImpact();
    final help = await Navigator.of(ctx).push<bool>(PageRouteBuilder(
      opaque: true,
      pageBuilder: (_, __, ___) => _FallScreen(test: test),
      transitionsBuilder: (_, a, __, child) => FadeTransition(opacity: a, child: child),
    ));
    _open = false;
    if (help == true && !test) await autoDistress();
  }

  /// Distress without a tap: family + emergency contact + medical details, then an alarm to every trusted person.
  static Future<void> autoDistress() async {
    try {
      if (!Distress.on) await Distress.start(toContact: true, toFamily: true, med: true);
      final people = (await Trusted.list()).map((p) => '${p['email'] ?? ''}').where((e) => e.isNotEmpty).toList();
      if (people.isNotEmpty) await Distress.sendTo(people.join(', '));
    } catch (_) {
      try { await Distress.smsFallback(); } catch (_) {}
    }
  }
}

class _FallScreen extends StatefulWidget {
  const _FallScreen({required this.test});
  final bool test;
  @override
  State<_FallScreen> createState() => _FallScreenState();
}

class _FallScreenState extends State<_FallScreen> with SingleTickerProviderStateMixin {
  late final int total = widget.test ? 10 : 30;
  late int left = total;
  Timer? _t;
  late final AnimationController _pulse = AnimationController(vsync: this, duration: const Duration(milliseconds: 900))..repeat(reverse: true);

  @override
  void initState() {
    super.initState();
    Voice.say(tl('Did you fall? Tap I am OK if you are fine.', 'നിങ്ങൾ വീണോ? കുഴപ്പമില്ലെങ്കിൽ തൊടുക.'), lang: Tr.speech[Tr.current] ?? 'en-IN');
    _t = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      setState(() => left--);
      HapticFeedback.vibrate();
      SystemSound.play(SystemSoundType.alert);
      if (left <= 0) _done(true);
    });
  }

  void _done(bool help) {
    _t?.cancel();
    Voice.stop();
    if (mounted) Navigator.of(context).pop(help);
    if (widget.test && help) {
      final c = CrashReport.nav.currentContext;
      if (c != null) ScaffoldMessenger.of(c).showSnackBar(SnackBar(content: Text(tl('Test finished. In a real fall, Distress would start now and alert your people.', 'പരിശോധന കഴിഞ്ഞു. ശരിക്കുള്ള വീഴ്ചയിൽ ഡിസ്ട്രസ് തുടങ്ങുമായിരുന്നു.'))));
    }
  }

  @override
  void dispose() {
    _t?.cancel();
    _pulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      child: AnimatedBuilder(
        animation: _pulse,
        builder: (_, __) => Scaffold(
          backgroundColor: Color.lerp(const Color(0xFF991B1B), const Color(0xFFDC2626), _pulse.value),
          body: SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text(widget.test ? tl('Test: did you fall?', 'പരിശോധന: വീണോ?') : tl('Did you fall?', 'നിങ്ങൾ വീണോ?'), textAlign: TextAlign.center,
                    style: const TextStyle(color: Colors.white, fontSize: 38, fontWeight: FontWeight.w900, height: 1.1)),
                const SizedBox(height: 10),
                Text(widget.test ? tl('This is only a test. When it reaches 0, nothing is sent.', 'ഇതൊരു പരിശോധന മാത്രം. ഒന്നും അയയ്ക്കില്ല.') : tl('If you don\'t answer, we will alert your trusted people and family with your live location.', 'മറുപടി ഇല്ലെങ്കിൽ വിശ്വസ്തരെയും കുടുംബത്തെയും ലൈവ് ലൊക്കേഷനോടെ അറിയിക്കും.'),
                    textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 18, height: 1.4)),
                const SizedBox(height: 28),
                Center(
                  child: SizedBox(
                    width: 190, height: 190,
                    child: Stack(alignment: Alignment.center, children: [
                      SizedBox.expand(child: CircularProgressIndicator(value: left / total, strokeWidth: 12, color: Colors.white, backgroundColor: Colors.white24)),
                      Text('${max(0, left)}', style: const TextStyle(color: Colors.white, fontSize: 64, fontWeight: FontWeight.w900)),
                    ]),
                  ),
                ),
                const SizedBox(height: 30),
                SizedBox(
                  height: 76,
                  child: FilledButton(
                    style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: const Color(0xFF14532D), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24))),
                    onPressed: () => _done(false),
                    child: Text('👍 ${tl('I\'m OK', 'എനിക്ക് കുഴപ്പമില്ല')}', style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w900)),
                  ),
                ),
                const SizedBox(height: 12),
                SizedBox(
                  height: 60,
                  child: OutlinedButton(
                    style: OutlinedButton.styleFrom(foregroundColor: Colors.white, side: const BorderSide(color: Colors.white, width: 3), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20))),
                    onPressed: () => _done(true),
                    child: Text('🆘 ${tl('Get help now', 'ഇപ്പോൾ സഹായം വേണം')}', style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800)),
                  ),
                ),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}
