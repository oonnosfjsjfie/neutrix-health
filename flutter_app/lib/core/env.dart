// Weather and air-quality alerts for the conditions in the report (same rules as the website's nx-env.js).
// Data: Open-Meteo (free, no key). Only the town is used (2 decimal places), never the exact address.
import 'dart:convert';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;

import 'care.dart';
import 'cloud.dart';
import 'data.dart';
import 'kv.dart';

class EnvAlert {
  final String level, icon, title, text; // level: red | amber
  EnvAlert(this.level, this.icon, this.title, this.text);
}

class EnvData {
  final double lat, lon;
  final int at;
  final double? temp, feels, hum, max, feelsMax, min, aqi;
  final bool stale;
  EnvData(this.lat, this.lon, this.at, this.temp, this.feels, this.hum, this.max, this.feelsMax, this.min, this.aqi, {this.stale = false});
  Map<String, dynamic> toJson() => {'lat': lat, 'lon': lon, 'at': at, 'temp': temp, 'feels': feels, 'hum': hum, 'max': max, 'feelsMax': feelsMax, 'min': min, 'aqi': aqi};
  static double? _d(dynamic v) => v is num ? v.toDouble() : null;
  static EnvData? from(dynamic j, {bool stale = false}) => j is Map && j['lat'] is num
      ? EnvData(_d(j['lat'])!, _d(j['lon']) ?? 0, (j['at'] as num?)?.toInt() ?? 0, _d(j['temp']), _d(j['feels']), _d(j['hum']), _d(j['max']), _d(j['feelsMax']), _d(j['min']), _d(j['aqi']), stale: stale)
      : null;
}

class Env {
  static const _place = 'neutrixEnvPlace', _cache = 'nxEnvCache';

  static Map<String, dynamic>? place() {
    final p = KV.i.json(_place);
    return p is Map && p['lat'] is num ? Map<String, dynamic>.from(p) : null;
  }

  static void clearPlace() {
    KV.i.remove(_place);
    syncWatch();
  }

  // ---------- alerts with the app closed ----------
  // The server checks the town every 30 minutes and sends these as phone push (same as the website's nx-env.js).
  // It gets only the town (2 decimals), the condition kinds and the language; sent again on any change, or once a day.
  static const _watch = 'nxEnvWatch';
  static bool serverSends() {
    final w = KV.i.json(_watch);
    return KV.i.get('nxPushOn') == '1' && w is Map && w['ok'] == true && w['on'] == true &&
        DateTime.now().millisecondsSinceEpoch - ((w['at'] as num?) ?? 0) < 3 * 86400000;
  }

  static bool _syncing = false;
  static Future<void> syncWatch() async {
    if (_syncing) return;
    _syncing = true;
    try {
      final u = FirebaseAuth.instance.currentUser;
      if (u == null) return;
      final p = place();
      final keys = Care.conditionKeys().toList()..sort();
      final body = p != null
          ? {'lat': (p['lat'] as num).toDouble(), 'lon': (p['lon'] as num).toDouble(), 'keys': keys, 'ml': Data.malayalam}
          : {'lat': null, 'lon': null, 'keys': <String>[], 'ml': false};
      final sig = '${u.uid}|${jsonEncode(body)}';
      final w = KV.i.json(_watch);
      if (w is Map && w['sig'] == sig && w['ok'] == true && DateTime.now().millisecondsSinceEpoch - ((w['at'] as num?) ?? 0) < 86400000) return;
      if (p == null && w == null) return;
      final r = await http.post(Uri.parse('$kServer/api/env/watch'),
          headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer ${await u.getIdToken()}'}, body: jsonEncode(body)).timeout(const Duration(seconds: 60));
      final j = jsonDecode(utf8.decode(r.bodyBytes));
      KV.i.setJson(_watch, {'sig': sig, 'ok': j is Map && j['ok'] == true, 'on': j is Map && j['watching'] == true, 'at': DateTime.now().millisecondsSinceEpoch});
    } catch (_) {
    } finally {
      _syncing = false;
    }
  }

  static Future<dynamic> _get(String url) async {
    final r = await http.get(Uri.parse(url)).timeout(const Duration(seconds: 12));
    if (r.statusCode != 200) throw Exception('${r.statusCode}');
    return jsonDecode(utf8.decode(r.bodyBytes));
  }

  static Future<EnvData?> load({bool force = false}) async {
    final p = place();
    if (p == null) return null;
    final c = EnvData.from(KV.i.json(_cache));
    final same = c != null && c.lat == (p['lat'] as num).toDouble() && c.lon == (p['lon'] as num).toDouble();
    // fresh enough: 30 minutes normally; when asked to refresh (app opened), anything older than 2 minutes is fetched again
    if (c != null && same && DateTime.now().millisecondsSinceEpoch - c.at < (force ? 120000 : 1800000)) return c;
    try {
      final lat = p['lat'], lon = p['lon'];
      final results = await Future.wait([
        _get('https://api.open-meteo.com/v1/forecast?latitude=$lat&longitude=$lon&current=temperature_2m,relative_humidity_2m,apparent_temperature&daily=temperature_2m_max,apparent_temperature_max,temperature_2m_min&timezone=auto&forecast_days=1'),
        _get('https://air-quality-api.open-meteo.com/v1/air-quality?latitude=$lat&longitude=$lon&current=us_aqi,pm2_5&timezone=auto').catchError((_) => null),
      ]);
      final w = results[0] as Map, a = results[1];
      final cur = (w['current'] as Map?) ?? {}, daily = (w['daily'] as Map?) ?? {};
      first(String k) => daily[k] is List && (daily[k] as List).isNotEmpty ? daily[k][0] : null;
      final d = EnvData((lat as num).toDouble(), (lon as num).toDouble(), DateTime.now().millisecondsSinceEpoch,
          EnvData._d(cur['temperature_2m']), EnvData._d(cur['apparent_temperature']), EnvData._d(cur['relative_humidity_2m']),
          EnvData._d(first('temperature_2m_max')), EnvData._d(first('apparent_temperature_max')), EnvData._d(first('temperature_2m_min')),
          a is Map && a['current'] is Map ? EnvData._d(a['current']['us_aqi']) : null);
      KV.i.setJson(_cache, d.toJson());
      return d;
    } catch (_) {
      return same ? EnvData.from(KV.i.json(_cache), stale: true) : null;
    }
  }

  static String aqiWord(double v) => v <= 50
      ? Care.tr('Good')
      : v <= 100
          ? Care.tr('Moderate')
          : v <= 150
              ? Care.tr('Unhealthy for sensitive people')
              : v <= 200
                  ? Care.tr('Unhealthy')
                  : Care.tr('Very unhealthy');

  static List<EnvAlert> alerts(EnvData? d) {
    final out = <EnvAlert>[];
    if (d == null) return out;
    final k = Care.conditionKeys();
    final lungHeart = k.contains('lungs') || k.contains('heart') || k.contains('hf') || k.contains('stroke');
    final heatRisk = ['heart', 'hf', 'kidney', 'diabetes', 'stroke', 'bp'].any(k.contains);
    final why = <String>[
      if (k.contains('lungs')) Care.tr('your lungs'),
      if (k.contains('heart') || k.contains('hf')) Care.tr('your heart'),
      if (k.contains('stroke')) Care.tr('your stroke recovery'),
      if (k.contains('kidney')) Care.tr('your kidneys'),
      if (k.contains('diabetes')) Care.tr('your diabetes'),
    ];
    final forYou = why.isEmpty ? '' : Care.tr(' (because of {0})', [why.join(', ')]);

    final aqi = d.aqi;
    if (aqi != null && (aqi > 150 || (aqi > 100 && lungHeart))) {
      final word = aqiWord(aqi);
      out.add(EnvAlert(aqi > 150 ? 'red' : 'amber', '😷', Care.tr('Air quality is {0} today (AQI {1})', [word, aqi.round()]),
          Care.tr('Consider skipping the outdoor walk today and walking indoors instead{0}. Keep windows closed when the air is smoky.{1}',
              [forYou, k.contains('lungs') ? Care.tr(' Keep your inhaler with you.') : ''])));
    }
    final feels = [d.feels ?? -99, d.feelsMax ?? -99].reduce((a, b) => a > b ? a : b);
    if (feels >= 41 || (feels >= 38 && heatRisk)) {
      final fluids = k.contains('hf')
          ? Care.tr(' Drink water, but keep to the daily fluid limit your doctor gave you for heart failure.')
          : k.contains('kidney')
              ? Care.tr(' Drink water as your doctor advised for your kidneys.')
              : Care.tr(' Drink water through the day.');
      out.add(EnvAlert(feels >= 41 ? 'red' : 'amber', '🥵', Care.tr('Very hot today: feels like {0}°C', [feels.round()]),
          Care.tr('Walk early in the morning or after sunset, and rest in the shade{0}.', [forYou]) + fluids +
              Care.tr(' Dizziness, confusion or chest pain in the heat needs help at once.')));
    } else if ((d.hum ?? 0) >= 80 && (d.temp ?? 0) >= 31 && heatRisk) {
      out.add(EnvAlert('amber', '💧', Care.tr('Hot and humid today ({0}°C, {1}% humidity)', [d.temp!.round(), d.hum!.round()]),
          Care.tr('Sweat cools you less in humid air. Keep walks short and slow, and rest if you feel tired or dizzy{0}.', [forYou])));
    }
    if ((d.min ?? 99) <= 10 && ['heart', 'hf', 'bp', 'stroke'].any(k.contains)) {
      out.add(EnvAlert('amber', '🧣', Care.tr('Cold morning ({0}°C)', [d.min!.round()]),
          Care.tr('Cold can raise blood pressure and strain the heart. Dress warmly and walk later in the day{0}.', [forYou])));
    }
    return out;
  }

  /// Uses the phone's location (town level). Returns an error message, or null when it worked.
  static Future<String?> useLocation() async {
    try {
      if (!await Geolocator.isLocationServiceEnabled()) return Care.tr('Location is off or blocked. Type your town instead.');
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) perm = await Geolocator.requestPermission();
      if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) return Care.tr('Location is off or blocked. Type your town instead.');
      final pos = await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.low, timeLimit: Duration(seconds: 20)));
      final lat = double.parse(pos.latitude.toStringAsFixed(2)), lon = double.parse(pos.longitude.toStringAsFixed(2));
      var name = '';
      try {
        final r = await _get('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=$lat&longitude=$lon&localityLanguage=en');
        name = [r['city'] ?? r['locality'], r['principalSubdivision']].where((x) => x != null && '$x'.isNotEmpty).join(', ');
      } catch (_) {}
      KV.i.setJson(_place, {'name': name.isEmpty ? Care.tr('Your location') : name, 'lat': lat, 'lon': lon, 'auto': true, 'at': DateTime.now().millisecondsSinceEpoch});
      syncWatch();
      return null;
    } catch (_) {
      return Care.tr('Location is off or blocked. Type your town instead.');
    }
  }

  /// Follows the phone to a new town (only when the place came from the location, and location is already allowed).
  static Future<bool> refreshLocation() async {
    final p = place();
    if (p == null || p['auto'] != true) return false;
    if (DateTime.now().millisecondsSinceEpoch - ((p['at'] as num?)?.toInt() ?? 0) < 3 * 3600 * 1000) return false;
    final perm = await Geolocator.checkPermission();
    if (perm != LocationPermission.always && perm != LocationPermission.whileInUse) return false;
    return await useLocation() == null;
  }

  /// Looks up a typed town. Returns an error message, or null when it worked.
  static Future<String?> findTown(String q) async {
    try {
      final d = await _get('https://geocoding-api.open-meteo.com/v1/search?name=${Uri.encodeQueryComponent(q)}&count=1&language=en&format=json');
      final r = d is Map && d['results'] is List && (d['results'] as List).isNotEmpty ? d['results'][0] : null;
      if (r == null) return Care.tr('Town not found. Try a nearby bigger town.');
      KV.i.setJson(_place, {
        'name': [r['name'], r['admin1']].where((x) => x != null).join(', '),
        'lat': double.parse((r['latitude'] as num).toStringAsFixed(2)),
        'lon': double.parse((r['longitude'] as num).toStringAsFixed(2)),
      });
      syncWatch();
      return null;
    } catch (_) {
      return Care.tr('Could not look it up. Check the internet and try again.');
    }
  }
}
