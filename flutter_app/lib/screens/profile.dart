// Profile: the same details as the website's profile page (neutrix_hospital_profile), used by the emergency card,
// the doctor card and family sharing. Fields the app doesn't edit (photo, medicines list) are kept as they are.
import 'dart:convert';
import 'web_feature.dart';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/cloud.dart';
import '../core/data.dart';
import '../core/kv.dart';
import '../ui/chrome.dart';
import '../ui/ml.dart';
import 'more_features.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

void openProfile(BuildContext context) => openPage(context, 'profile.html', Data.L('My profile', 'എന്റെ പ്രൊഫൈൽ'));

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});
  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  late final Map<String, dynamic> p = Data.profile();
  late final Map<String, TextEditingController> c = {
    for (final k in ['patientName', 'patientPhone', 'patientEmail', 'trustedName', 'trustedPhone', 'condition', 'allergies', 'caregiverName', 'caregiverPhone', 'caregiverEmail', 'abha'])
      k: TextEditingController(text: _clean('${p[k] ?? ''}')),
  };
  late String dob = '${p['dob'] ?? ''}', gender = '${p['gender'] ?? ''}', blood = '${p['bloodGroup'] ?? ''}', language = '${p['language'] ?? ''}';
  bool dirty = false;

  static String _clean(String v) => v == 'Not provided' || v == 'None reported' ? '' : v;

  int? get age {
    final d = DateTime.tryParse(dob);
    if (d == null) return null;
    final n = DateTime.now();
    var a = n.year - d.year;
    if (n.month < d.month || (n.month == d.month && n.day < d.day)) a--;
    return a >= 0 && a < 130 ? a : null;
  }

  String? _check() {
    if (c['patientName']!.text.trim().isEmpty) return T('Please type your name.');
    final phone = RegExp(r'^[+0-9 ()-]{7,20}$');
    for (final k in ['patientPhone', 'trustedPhone', 'caregiverPhone']) {
      final v = c[k]!.text.trim();
      if (v.isNotEmpty && !phone.hasMatch(v)) return T('The phone number doesn’t look right.');
    }
    final mail = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');
    for (final k in ['patientEmail', 'caregiverEmail']) {
      final v = c[k]!.text.trim();
      if (v.isNotEmpty && !mail.hasMatch(v)) return T('The email doesn’t look right.');
    }
    return null;
  }

  void _save() {
    final err = _check();
    if (err != null) {
      toast(context, err);
      return;
    }
    final out = Map<String, dynamic>.from(p);
    c.forEach((k, v) => out[k] = v.text.trim());
    out['dob'] = dob;
    out['age'] = age ?? '';
    out['gender'] = gender;
    out['bloodGroup'] = blood;
    out['abha'] = abhaClean('${out['abha'] ?? ''}');
    out['language'] = language;
    if ('${out['allergies']}'.isEmpty) out['allergies'] = 'None reported';
    if ('${out['caregiverPhone']}'.isEmpty) out['caregiverPhone'] = 'Not provided';
    out['medications'] ??= [];
    KV.i.setJson(Data.personKey('neutrix_hospital_profile'), out);
    KV.i.set(Data.personKey('neutrix_patient_name'), out['patientName']);
    if (Data.activePerson() != 'me') Data.updatePerson(Data.activePerson(), {'name': out['patientName']});
    HapticFeedback.mediumImpact();
    setState(() => dirty = false);
    toast(context, T('Saved ✓'));
  }

  Widget _field(String k, String label, {TextInputType? type, int lines = 1, String? hint}) => Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: TextField(
          controller: c[k],
          keyboardType: type,
          maxLines: lines,
          textCapitalization: type == null ? TextCapitalization.sentences : TextCapitalization.none,
          decoration: InputDecoration(labelText: label, hintText: hint),
          onChanged: (_) => dirty = true,
        ),
      );

  Widget _choice(String label, String value, List<String> options, void Function(String) set) => Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: DropdownButtonFormField<String>(
          initialValue: options.contains(value) ? value : null,
          decoration: InputDecoration(labelText: label),
          items: [for (final o in options) DropdownMenuItem(value: o, child: Text(o))],
          onChanged: (v) => setState(() {
            set(v ?? '');
            dirty = true;
          }),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final m = MX.of(context);
    final img = '${p['profileImage'] ?? ''}';
    ImageProvider? photo;
    if (img.startsWith('data:image')) {
      try {
        photo = MemoryImage(base64Decode(img.substring(img.indexOf(',') + 1)));
      } catch (_) {}
    } else if (img.startsWith('http')) {
      photo = NetworkImage(img);
    } else if (Data.activePerson() == 'me' && (Cloud.i.user?.photoURL ?? '').startsWith('http')) {
      photo = NetworkImage(Cloud.i.user!.photoURL!);   // your Google picture until you add your own
    }
    final name = c['patientName']!.text.trim();
    return PopScope(
      canPop: !dirty,
      onPopInvokedWithResult: (did, _) async {
        if (did) return;
        final leave = await showDialog<bool>(
          context: context,
          builder: (ctx) => AlertDialog(
            title: const Text('Save your changes?'),
            actions: [
              TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Discard')),
              FilledButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Keep editing')),
            ],
          ),
        );
        if (leave == true && context.mounted) {
          dirty = false;
          Navigator.pop(context);
        }
      },
      child: Scaffold(
        appBar: NxAppBar(title: T('My profile'), actions: [TextButton(onPressed: _save, child: Text('Save', style: TextStyle(color: m.mint, fontWeight: FontWeight.w800)))]),
        body: ListView(padding: const EdgeInsets.fromLTRB(20, 8, 20, 48), children: [
          const ProfileRing(),
          Center(
            child: CircleAvatar(
              radius: 44,
              backgroundColor: m.surface2,
              backgroundImage: photo,
              onBackgroundImageError: photo == null ? null : (_, __) {},
              child: photo == null ? Text(name.isEmpty ? '?' : name[0].toUpperCase(), style: display(34, m.mint)) : null,
            ),
          ),
          const SizedBox(height: 8),
          Center(child: Text('Used on your emergency card, doctor card and family sharing.', style: TextStyle(color: m.muted, fontSize: 13), textAlign: TextAlign.center)),
          SectionTitle('About you'),
          _field('patientName', T('Full name')),
          Padding(
            padding: const EdgeInsets.only(bottom: 14),
            child: InkWell(
              borderRadius: BorderRadius.circular(16),
              onTap: () async {
                final init = DateTime.tryParse(dob) ?? DateTime(1965);
                final d = await showDatePicker(context: context, initialDate: init, firstDate: DateTime(1900), lastDate: DateTime.now(), initialEntryMode: DatePickerEntryMode.input);
                if (d != null) setState(() {
                  dob = Data.dayKey(d);
                  dirty = true;
                });
              },
              child: InputDecorator(
                decoration: InputDecoration(labelText: T('Date of birth'), suffixIcon: Icon(Icons.calendar_today_outlined)),
                child: Text(dob.isEmpty ? T('Choose') : '$dob${age != null ? '  ·  $age years' : ''}'),
              ),
            ),
          ),
          _choice('Gender', gender, const ['Male', 'Female', 'Other'], (v) => gender = v),
          _choice('Blood group', blood, const ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'], (v) => blood = v),
          _field('abha', Data.L('ABHA number or address (optional)', 'ABHA നമ്പർ അല്ലെങ്കിൽ വിലാസം (ഐച്ഛികം)'), hint: '12-3456-7890-1234 / name@abdm'),
          _field('patientPhone', T('Phone'), type: TextInputType.phone),
          _field('patientEmail', T('Email'), type: TextInputType.emailAddress),
          _field('trustedName', T('Trusted person’s name (optional)'), hint: 'e.g. Anu (sister)'),
          _field('trustedPhone', T('Trusted person’s phone (optional)'), type: TextInputType.phone),
          Padding(
            padding: const EdgeInsets.only(bottom: 14),
            child: Text(T('Someone you trust to be called in an emergency. Only shown on your emergency card and QR code if you type a number.'), style: TextStyle(color: m.muted, fontSize: 12.5)),
          ),
          _choice('Language', language, const ['English', 'Malayalam'], (v) => language = v),
          SectionTitle('Health'),
          _field('condition', T('Main conditions'), lines: 2, hint: 'e.g. Diabetes, high BP'),
          _field('allergies', T('Allergies'), lines: 2, hint: T('Medicines or foods. Write "None" if none')),
          SectionTitle('Emergency contact'),
          _field('caregiverName', T('Name')),
          _field('caregiverPhone', T('Phone'), type: TextInputType.phone),
          _field('caregiverEmail', T('Email (optional)'), type: TextInputType.emailAddress),
          const SizedBox(height: 6),
          FilledButton(onPressed: _save, child: const Text('Save profile')),
        ]),
      ),
    );
  }
}


/// ABHA: a 14-digit number (shown as 12-3456-7890-1234) or an address like name@abdm (same as the website)
String abhaClean(String v) {
  final s = v.trim();
  final d = s.replaceAll(RegExp(r'[\s-]'), '');
  if (RegExp(r'^\d{14}$').hasMatch(d)) return '${d.substring(0, 2)}-${d.substring(2, 6)}-${d.substring(6, 10)}-${d.substring(10)}';
  if (RegExp(r'^[a-z0-9._]{3,40}@(abdm|sbx)$', caseSensitive: false).hasMatch(s)) return s.toLowerCase();
  return '';
}
