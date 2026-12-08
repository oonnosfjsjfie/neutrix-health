// The notification history (the bell's list), shared with the main app: the same 'neutrixNotifications'
// list (newest first, at most 150), synced through the account, so past notifications from the website
// and the phone show here too.
import 'data.dart';
import 'kv.dart';

class Notes {
  static const key = 'neutrixNotifications', max = 150;

  static List<Map<String, dynamic>> all() {
    final v = KV.i.json(key);
    if (v is! List) return [];
    return v.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).where((e) => '${e['title'] ?? ''}'.isNotEmpty).toList();
  }

  static int unread() => all().where((x) => x['read'] != true).length;

  /// The same id is only added once.
  static void add({required String id, required String title, String text = '', String level = 'info', String icon = '', String href = '', String? issue}) {
    if (title.trim().isEmpty) return;
    final list = all();
    if (list.any((x) => x['id'] == id)) return;
    list.insert(0, {
      'id': id,
      'icon': icon,
      'level': level,
      'title': title.length > 140 ? title.substring(0, 140) : title,
      'text': text.length > 400 ? text.substring(0, 400) : text,
      'href': href,
      'issue': issue ?? (Data.active()?.title ?? ''),
      'at': DateTime.now().toUtc().toIso8601String(),
      'read': false,
    });
    KV.i.setJson(key, list.take(max).toList());
  }

  static void markAllRead() {
    final list = all();
    if (list.every((x) => x['read'] == true)) return;
    KV.i.setJson(key, [for (final x in list) {...x, 'read': true}]);
  }

  static void remove(String id) => KV.i.setJson(key, all().where((x) => x['id'] != id).toList());
  static void clear() => KV.i.setJson(key, <Object>[]);
}
