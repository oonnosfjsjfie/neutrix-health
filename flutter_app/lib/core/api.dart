// Calls to the Neutrix server (the same AI endpoints the website uses).
import 'dart:convert';

import 'package:http/http.dart' as http;

import 'cloud.dart';
import 'kids.dart';

class Api {
  static Future<Map<String, dynamic>> post(String path, Map<String, dynamic> body, {Duration timeout = const Duration(seconds: 90)}) async {
    final r = await http
        .post(Uri.parse('$kServer$path'), headers: {'Content-Type': 'application/json', ...await Kids.authHeader()}, body: jsonEncode(body))
        .timeout(timeout);
    if (r.statusCode >= 400) throw Exception('Server error ${r.statusCode}');
    final j = jsonDecode(utf8.decode(r.bodyBytes));
    return j is Map<String, dynamic> ? j : {'data': j};
  }

  /// Wake the free server early, so the first answer is quick.
  static void ping() {
    http.get(Uri.parse('$kServer/api/assistant/ping')).catchError((_) => http.Response('', 0));
  }
}
