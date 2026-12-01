// Key/value store on the phone: the same keys and JSON values the website keeps in localStorage,
// so the cloud sync can mirror them 1:1 with the website and the web-based app.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:path_provider/path_provider.dart';

class KV extends ChangeNotifier {
  KV._();
  static final KV i = KV._();

  final Map<String, String> _data = {};
  File? _file;
  Timer? _saveTimer;

  /// Called for every change made by the app (not by the sync), so it can be uploaded.
  void Function(String key)? onLocalChange;

  /// Every change, with where it came from (fromSync = another device). The page shell listens to this.
  final changes = StreamController<(String, bool)>.broadcast();

  Future<void> load() async {
    final dir = await getApplicationSupportDirectory();
    _file = File('${dir.path}/neutrix_store.json');
    if (await _file!.exists()) {
      try {
        final m = jsonDecode(await _file!.readAsString()) as Map<String, dynamic>;
        m.forEach((k, v) {
          if (v is String) _data[k] = v;
        });
      } catch (_) {}
    }
  }

  Iterable<String> get keys => _data.keys;
  String? get(String key) => _data[key];

  void set(String key, String? value, {bool fromSync = false}) {
    if (value == null) {
      if (!_data.containsKey(key)) return;
      _data.remove(key);
    } else {
      if (_data[key] == value) return;
      _data[key] = value;
    }
    if (!fromSync) onLocalChange?.call(key);
    changes.add((key, fromSync));
    _scheduleSave();
    notifyListeners();
  }

  void remove(String key, {bool fromSync = false}) => set(key, null, fromSync: fromSync);

  dynamic json(String key) {
    final v = _data[key];
    if (v == null) return null;
    try {
      return jsonDecode(v);
    } catch (_) {
      return null;
    }
  }

  void setJson(String key, Object? value) => set(key, value == null ? null : jsonEncode(value));

  void _scheduleSave() {
    _saveTimer?.cancel();
    _saveTimer = Timer(const Duration(milliseconds: 400), save);
  }

  Future<void> save() async {
    final f = _file;
    if (f == null) return;
    try {
      final tmp = File('${f.path}.tmp');
      await tmp.writeAsString(jsonEncode(_data));
      await tmp.rename(f.path);
    } catch (_) {}
  }
}
