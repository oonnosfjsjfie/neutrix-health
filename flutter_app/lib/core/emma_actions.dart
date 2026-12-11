// Emma can use the app for you, like on the website: the server's assistant gets a "page" listing everything in the
// app it can press, tick or fill (screens, today's doses, the tracker form, settings), and answers with steps
// ({"do": "click", "id": 3}, {"do": "check", ...}, {"do": "type", ...}, {"do": "go", "page": "tracking.html"}).
// The steps run here, natively. Screens it opens are opened when Emma's turn is over.
import 'package:flutter/material.dart';

import '../screens/distress.dart';
import '../screens/ask_doctor.dart';
import '../screens/care.dart';
import '../screens/charts.dart';
import '../screens/doc_view.dart';
import '../screens/emergency_card.dart';
import '../screens/extras.dart';
import '../screens/family.dart';
import '../screens/issues.dart';
import '../screens/more_features.dart';
import '../screens/profile.dart';
import '../screens/reports.dart';
import '../screens/shell.dart';
import '../screens/sos.dart';
import '../screens/web_feature.dart';
import '../ui/theme.dart';
import 'data.dart';
import 'tr.dart';
import 'kv.dart';
import 'remind.dart';
import 'voice.dart';

class _El {
  final String kind, label;
  final String Function()? value;
  final void Function()? click;
  final void Function(bool on)? check;
  final void Function(String text)? type;
  final List<String> options;
  _El(this.kind, this.label, {this.value, this.click, this.check, this.type, this.options = const []});
}

class EmmaApp {
  EmmaApp._();

  /// What Emma typed into the tracker form (saved when she presses Save).
  static final Map<String, String> form = {'meds': 'Yes'};

  /// A screen to open after Emma's reply (only the last one counts).
  static void Function(BuildContext c)? pendingOpen;
  static String pendingName = '';

  static final Map<int, _El> _els = {};

  /// About the person, for Emma (the issue, today's medicines, last readings, the report summary).
  static String contextText() {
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
      if (summary.isNotEmpty) 'Report summary: ${summary.length > 2400 ? summary.substring(0, 2400) : summary}',
    ].join('\n');
  }

  static void _open(String name, void Function(BuildContext c) f) {
    pendingOpen = f;
    pendingName = name;
  }

  /// Screen name -> how to open it (also used for {"do":"go","page":...}).
  static Map<String, (String, void Function(BuildContext c))> get screens => {
        'index.html': ('Home', (c) => Shell.goTab(c, 0)),
        'home.html': ('Home', (c) => Shell.goTab(c, 0)),
        'schedule.html': ('Daily medicines', (c) => Shell.goTab(c, 1)),
        'tracking.html': ('Recovery tracker', (c) => Shell.goTab(c, 2)),
        'summary.html': ('AI Discharge Summary', (c) => openDoc(c, DocKind.summary)),
        'report.html': ('AI Patient Reports Portal', (c) => openReports(c)),
        'medplan.html': ('Medicine Plan', (c) => openDoc(c, DocKind.plan)),
        'checkups.html': ('Upcoming Check-ups', (c) => openDoc(c, DocKind.checkups)),
        'improvements.html': ('My Improvements', (c) => openImprovements(c)),
        'progress.html': ('Progress report and charts', (c) => openCharts(c)),
        'exercise.html': ('Exercise coach', (c) => openCoach(c)),
        'body3d.html': ('3D View', (c) => openBody3d(c)),
        'care.html': ('My Care (safety checks, warning signs, refills)', (c) => openCare(c)),
        'briefing.html': ('My Care', (c) => openCare(c)),
        'careflow.html': ('My Recovery Path', (c) => openCareFlow(c)),
        'foodcheck.html': ('Food Checker', (c) => openFoodCheck(c)),
        'doctor-card.html': ('Doctor Card', (c) => shareDoctorCard(c)),
        'emergency-card.html': ('Emergency card', (c) => openEmergencyCard(c)),
        'emergency.html': ('Emergency card', (c) => openEmergencyCard(c)),
        'family.html': ('Family Sharing', (c) => openFamily(c)),
        'caregiver.html': ('Family Sharing', (c) => openFamily(c)),
        'trusted.html': ('Trusted people', (c) => openPage(c, 'trusted.html', 'Trusted people')),
        'settings.html': ('Settings', (c) => openPage(c, 'settings.html', 'Settings')),
        'refills.html': ('Refills', (c) => openPage(c, 'refills.html', 'Refills')),
        'quest.html': ('Medicine Quest', (c) => openPage(c, 'quest.html', 'Medicine Quest')),
        'injury.html': ('Injury check', (c) => openPage(c, 'injury.html', 'Injury check')),
        'parent.html': ('Parental controls', (c) => openPage(c, 'parent.html', 'Parental controls')),
        'ask-doctor.html': ('Ask Doctor', (c) => openAskDoctor(c)),
        'privacy.html': ('Privacy & data', (c) => openPrivacy(c)),
        'profile.html': ('My profile', (c) => openProfile(c)),
        'issues.html': ('My medical issues', (c) => Navigator.push(c, MaterialPageRoute(builder: (_) => const IssuesScreen()))),
        'pillcheck': ('Pill photo check', (c) => openPillCheck(c)),
        'calendar': ('Add medicines to my calendar', (c) => openCalendar(c)),
        'quiz': ('Quick quiz (3 questions)', (c) => openTeachBack(c)),
        'whatsapp': ('WhatsApp summary card', (c) => openSummaryCard(c)),
        'sos': ('SOS emergency screen', (c) => openSOS(c)),
        'distress': ('Distress button: send my live location (the person presses Start)', (c) => openDistress(c)),
      };

  /// The "page" Emma sees: text about the person and the list of things she can use.
  static Map<String, dynamic> page(String context) {
    _els.clear();
    var id = 1;
    void add(_El e) => _els[id++] = e;

    for (final e in screens.entries) {
      if (e.key == 'home.html' || e.key == 'briefing.html' || e.key == 'caregiver.html' || e.key == 'emergency.html') continue;
      final (name, f) = e.value;
      add(_El('link', 'Open screen: $name', click: () => _open(name, f)));
    }
    // today's doses
    final s = Data.schedule();
    if (s != null) {
      final today = Data.dayKey(DateTime.now());
      final ticks = Data.ticks(s, today);
      for (final d in Data.dosesForDay(s, today)) {
        final slot = kSlots[d['slot']];
        add(_El('checkbox', 'Today ${slot == null ? 'timing not clear' : '${slot[1]} ${slot[3]}'}: ${Data.doseName(d)} ${d['dose'] ?? ''}'.trim(),
            value: () => ticks.containsKey('${d['id']}') ? 'checked' : 'not checked',
            check: (on) {
              final t = Data.ticks(Data.schedule()!, today);
              if (on) {
                t.putIfAbsent('${d['id']}', () => DateTime.now().toUtc().toIso8601String());
              } else {
                t.remove('${d['id']}');
              }
              Data.setTicks(today, t);
            }));
      }
    }
    // the tracker form
    for (final f in [
      ('temp', 'Recovery tracker: Temperature (°F)'),
      ('bp', 'Recovery tracker: Blood Pressure (e.g., 120/80)'),
      ('sugar', 'Recovery tracker: Blood Sugar (mg/dL)'),
      ('weight', 'Recovery tracker: Weight (kg)'),
      ('symptoms', 'Recovery tracker: New or noticeable symptoms'),
    ]) {
      add(_El('input(text)', f.$2, value: () => form[f.$1] ?? '', type: (t) => form[f.$1] = t.trim()));
    }
    add(_El('select', "Recovery tracker: Did the patient take today's prescribed medicines?",
        value: () => form['meds'] ?? 'Yes', options: const ['Yes', 'No', 'Partially'], type: (t) => form['meds'] = t));
    add(_El('button', 'Recovery tracker: Save Recovery Details', click: _saveReading));
    // settings
    final dark = KV.i.get('neutrixTheme') == 'dark';
    add(_El('button', dark ? 'Switch to light mode' : 'Switch to dark mode', click: () => KV.i.set('neutrixTheme', dark ? 'light' : 'dark')));
    for (final l in Tr.langs.where((l) => l != Tr.current)) {
      add(_El('button', 'Switch language to $l (${Tr.names[l]})', click: () => Tr.set(l)));
    }
    add(_El('button', 'Easy reading: bigger text, dyslexia-friendly font (now ${readableMode ? 'on' : 'off'})', click: () => KV.i.set('nxReadable', readableMode ? '0' : '1')));
    add(_El('button', 'Medicine reminders (now ${Remind.on ? 'on' : 'off'})', click: () => Remind.setOn(!Remind.on)));
    add(_El('button', "Emma's voice (now ${Voice.emmaVoiceOn ? 'on' : 'off'})", click: () => Voice.setEmmaVoice(!Voice.emmaVoiceOn)));

    final els = <String>[];
    _els.forEach((k, e) {
      final v = e.value == null ? '' : e.kind == 'checkbox' ? ' ${e.value!()}' : ' value="${e.value!()}"';
      final o = e.options.isEmpty ? '' : ' options=${e.options.join('|')}';
      els.add('[$k] ${e.kind} "${e.label}"$v$o');
    });
    return {
      'title': 'Neutrix phone app (Flutter)',
      'url': 'app://neutrix',
      'text': 'This is the Neutrix phone app. Every screen and control of the app is in the element list: click "Open screen: ..." to show a screen, '
          'tick a dose checkbox to mark it taken, type into the Recovery tracker boxes then press its Save button, or press a settings button. '
          'You do not need to open a screen before ticking doses or filling the tracker.\n\n$context',
      'elements': els,
    };
  }

  static String? _saveReading() {
    final bp = form['bp'] ?? '';
    if (bp.isNotEmpty && !RegExp(r'^\d{2,3}\s*/\s*\d{2,3}$').hasMatch(bp)) return 'Blood pressure must look like 130/85';
    final keys = ['bp', 'sugar', 'weight', 'temp', 'symptoms'];
    if (!keys.any((k) => (form[k] ?? '').isNotEmpty)) return 'Nothing typed in the tracker boxes yet';
    Data.addReading({
      'at': DateTime.now().toUtc().toIso8601String(),
      'bp': bp, 'sugar': form['sugar'] ?? '', 'weight': form['weight'] ?? '', 'temp': form['temp'] ?? '',
      'symptoms': (form['symptoms'] ?? '').isEmpty ? 'None' : form['symptoms'],
      'meds': form['meds'] ?? 'Yes',
    });
    form
      ..clear()
      ..['meds'] = 'Yes';
    return null;
  }

  /// Runs the steps; returns what happened (sent back to Emma when she continues).
  static String run(List actions) {
    final out = <String>[];
    for (final a in actions) {
      if (a is! Map) continue;
      final doo = '${a['do']}';
      final e = _els[int.tryParse('${a['id']}') ?? -1];
      switch (doo) {
        case 'go':
          {
          final p = '${a['page'] ?? ''}'.split('/').last.split('?').first;
          final scr = screens[p];
          if (scr == null) {
            out.add('go $p: that screen is not in this app');
          } else {
            _open(scr.$1, scr.$2);
            out.add('opened ${scr.$1}');
          }
          }
        case 'click':
          if (e == null) {
            out.add('click ${a['id']}: no such element');
          } else if (e.label == 'Recovery tracker: Save Recovery Details') {
            final err = _saveReading();
            out.add(err == null ? 'saved the reading' : 'not saved: $err');
          } else if (e.click != null) {
            e.click!();
            out.add('clicked "${e.label}"');
          } else if (e.check != null) {
            e.check!(e.value!() != 'checked');
            out.add('toggled "${e.label}"');
          }
        case 'check':
          if (e?.check == null) {
            out.add('check ${a['id']}: not a checkbox');
          } else {
            e!.check!(a['on'] != false);
            out.add('${a['on'] != false ? 'ticked' : 'unticked'} "${e.label}"');
          }
        case 'type':
        case 'select':
          if (e?.type == null) {
            out.add('$doo ${a['id']}: not a text box');
          } else {
            {
            var t = '${a['text'] ?? ''}';
            if (e!.options.isNotEmpty) t = e.options.firstWhere((o) => o.toLowerCase() == t.toLowerCase(), orElse: () => e.options.first);
            e.type!(t);
            out.add('typed "$t" into "${e.label}"');
            }
          }
        case 'back':
          _open('the previous screen', (c) => Navigator.maybePop(c));
          out.add('went back');
        default:
          out.add('$doo: done');
      }
    }
    return out.join('; ');
  }
}
