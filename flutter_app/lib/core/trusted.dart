// Trusted people (same as the website's nx-trusted.js): family or friends added by email who accepted. The Distress
// "Send to trusted people" button picks one, some or all of them and sends the same alarm as typing their email.
// Managing the list (add, accept, remove) is the website page trusted.html, opened inside the app.
import 'dart:convert';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;

import 'cloud.dart' show kServer;
import 'data.dart';
import 'kv.dart';

class Trusted {
  static List<Map<String, dynamic>> cached() {
    final l = KV.i.json('nxTrustedCache');
    return l is List ? l.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).where((p) => p['status'] == 'accepted' && '${p['email'] ?? ''}'.isNotEmpty).toList() : [];
  }

  /// Fresh list from the server (kept on the phone for when there is no internet)
  static Future<List<Map<String, dynamic>>> list() async {
    final u = FirebaseAuth.instance.currentUser;
    if (u == null) return cached();
    try {
      final r = await http.post(Uri.parse('$kServer/api/trusted'),
          headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer ${await u.getIdToken()}'},
          body: jsonEncode({'action': 'list', 'name': '${Data.profile()['patientName'] ?? ''}'.trim()})).timeout(const Duration(seconds: 40));
      final j = jsonDecode(utf8.decode(r.bodyBytes));
      if (j is Map && j['ok'] == true && j['people'] is List) KV.i.setJson('nxTrustedCache', j['people']);
    } catch (_) {}
    return cached();
  }

  /// The picker; returns the chosen emails (empty when closed)
  static Future<List<String>> pick(BuildContext context, String sendLabel) async {
    final out = await showModalBottomSheet<List<String>>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      useSafeArea: true,
      builder: (_) => _Picker(sendLabel: sendLabel),
    );
    return out ?? [];
  }
}

class _Picker extends StatefulWidget {
  final String sendLabel;
  const _Picker({required this.sendLabel});
  @override
  State<_Picker> createState() => _PickerState();
}

class _PickerState extends State<_Picker> {
  List<Map<String, dynamic>> people = Trusted.cached();
  final Set<String> chosen = {};
  bool loading = true;

  @override
  void initState() {
    super.initState();
    if (people.length == 1) chosen.add('${people.first['email']}');
    Trusted.list().then((l) {
      if (!mounted) return;
      setState(() {
        people = l;
        loading = false;
        if (people.length == 1) chosen.add('${people.first['email']}');
      });
    });
  }

  @override
  Widget build(BuildContext context) {
    const red = Color(0xFFDC2626);
    return Padding(
      padding: EdgeInsets.fromLTRB(18, 0, 18, 18 + MediaQuery.of(context).padding.bottom),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text('🤝 ${Data.L('Send to trusted people', 'വിശ്വസ്തർക്ക് അയയ്ക്കുക')}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
        const SizedBox(height: 4),
        Text(Data.L('Family or friends you added in Profile. They get a loud alarm in Neutrix with your live map.', 'പ്രൊഫൈലിൽ ചേർത്ത കുടുംബം / സുഹൃത്തുക്കൾ. അവർക്ക് ഉച്ചത്തിലുള്ള അലാറവും ലൈവ് മാപ്പും ലഭിക്കും.'),
            style: const TextStyle(fontSize: 13.5, height: 1.4)),
        const SizedBox(height: 12),
        if (people.isEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: Text(loading ? Data.L('Loading…', 'ലോഡ് ചെയ്യുന്നു…') : Data.L('No trusted people yet. Add them in Profile → Trusted people.', 'ഇതുവരെ ഇല്ല. പ്രൊഫൈൽ → വിശ്വസ്തർ എന്നതിൽ ചേർക്കുക.'),
                style: const TextStyle(fontWeight: FontWeight.w700)),
          )
        else ...[
          if (people.length > 1)
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton(onPressed: () => setState(() => chosen.addAll(people.map((p) => '${p['email']}'))), child: Text(Data.L('Select everyone', 'എല്ലാവരെയും തിരഞ്ഞെടുക്കുക'))),
            ),
          Flexible(
            child: ListView(shrinkWrap: true, children: [
              for (final p in people)
                CheckboxListTile(
                  value: chosen.contains('${p['email']}'),
                  activeColor: red,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  title: Text('${p['name'] ?? p['email']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                  subtitle: Text('${p['email']}'),
                  onChanged: (v) => setState(() => v == true ? chosen.add('${p['email']}') : chosen.remove('${p['email']}')),
                ),
            ]),
          ),
          const SizedBox(height: 8),
          SizedBox(
            height: 54,
            child: FilledButton(
              onPressed: chosen.isEmpty ? null : () => Navigator.pop(context, chosen.toList()),
              style: FilledButton.styleFrom(backgroundColor: red, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),
              child: Text(widget.sendLabel, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
            ),
          ),
        ],
      ]),
    );
  }

  /// The bell: everything the server sent this person (trusted requests, health shared with them, reminders,
  /// family alerts, weekly summaries), so it shows here even with phone notifications off. Same list as the website.
  static Future<List<Map<String, dynamic>>> inbox(int since) async {
    final u = FirebaseAuth.instance.currentUser;
    if (u == null) return [];
    try {
      final r = await http.get(Uri.parse('$kServer/api/inbox?since=$since'), headers: {'Authorization': 'Bearer ${await u.getIdToken()}'})
          .timeout(const Duration(seconds: 30));
      final j = jsonDecode(utf8.decode(r.bodyBytes));
      if (j is Map && j['ok'] == true && j['items'] is List) return (j['items'] as List).whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
    } catch (_) {}
    return [];
  }
}
