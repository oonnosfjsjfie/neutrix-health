// Phone features written in Kotlin (tool/patch_android.py → MainActivity "nx/native"; same as the Android app's NxKit):
//  - spoken medicine reminders, said by the phone's own voice at the reminder time, even with the app closed
//  - Distress without internet: an SMS with the location, sent straight from the phone
import 'package:flutter/services.dart';
import 'package:permission_handler/permission_handler.dart';

import 'data.dart';
import 'kv.dart';
import 'tr.dart';

class Native {
  static const _ch = MethodChannel('nx/native');

  // ---------- spoken reminders ----------
  static bool get speakOn => KV.i.get('nxSpeakReminders') != '0';
  static void setSpeak(bool on) => KV.i.set('nxSpeakReminders', on ? '1' : '0');

  static const _slotWord = {
    'English': {'morning': 'morning', 'afternoon': 'afternoon', 'evening': 'evening', 'night': 'night'},
    'Malayalam': {'morning': 'രാവിലത്തെ', 'afternoon': 'ഉച്ചയ്ക്കത്തെ', 'evening': 'വൈകുന്നേരത്തെ', 'night': 'രാത്രിയിലെ'},
    'Hindi': {'morning': 'सुबह', 'afternoon': 'दोपहर', 'evening': 'शाम', 'night': 'रात'},
    'Tamil': {'morning': 'காலை', 'afternoon': 'மதிய', 'evening': 'மாலை', 'night': 'இரவு'},
  };

  /// "Ravi, it's time for your morning medicines. Metformin 500, Amlodipine 5." in the app's language
  static String spoken(String lang, String slot, List<String> names) {
    final first = '${Data.profile()['patientName'] ?? ''}'.trim().split(RegExp(r'\s+')).first;
    final hi = first.isEmpty ? '' : '$first, ';
    final list = names.take(4).join(', ') + (names.length > 4 ? (lang == 'English' ? ' and more' : ' …') : '');
    final w = (_slotWord[lang] ?? _slotWord['English']!)[slot] ?? slot;
    switch (lang) {
      case 'Malayalam':
        return '$hi$w മരുന്നുകൾ കഴിക്കാൻ സമയമായി. $list.';
      case 'Hindi':
        return '$hi$w की दवाइयाँ लेने का समय हो गया है। $list।';
      case 'Tamil':
        return '$hi$w மருந்துகளை எடுத்துக்கொள்ளும் நேரம் இது. $list.';
    }
    return "${hi}it's time for your $w medicines. $list.";
  }

  /// items: (time, slot, medicine names). Replaces the earlier list; an empty list turns them all off.
  static Future<void> speakAt(List<(DateTime, String, List<String>)> items) async {
    final lang = Tr.current;
    try {
      await _ch.invokeMethod('speakAt', {
        'items': speakOn
            ? [
                for (final x in items.take(60))
                  {
                    'at': x.$1.add(const Duration(seconds: 4)).millisecondsSinceEpoch,
                    'lang': Tr.speech[lang],
                    'text': spoken(lang, x.$2, x.$3),
                    'fallback': spoken('English', x.$2, x.$3),
                  }
              ]
            : [],
      });
    } catch (_) {}
  }

  /// Says a sample now (when it is switched on)
  static Future<void> test() async {
    final lang = Tr.current;
    try {
      await _ch.invokeMethod('speakAt', {
        'keep': true,
        'items': [
          {'at': DateTime.now().add(const Duration(milliseconds: 1500)).millisecondsSinceEpoch, 'lang': Tr.speech[lang],
            'text': spoken(lang, 'morning', ['Paracetamol 500']), 'fallback': spoken('English', 'morning', ['Paracetamol 500'])}
        ],
      });
    } catch (_) {}
  }

  // ---------- Distress SMS ----------
  static Future<bool> smsAllowed() async => (await Permission.sms.status).isGranted;
  static Future<bool> askSms() async => (await Permission.sms.request()).isGranted;

  /// 'sent', 'noperm', 'nonumber' or 'error'
  static Future<String> sendSms(List<String> numbers, String text) async {
    try {
      return '${await _ch.invokeMethod('sendSms', {'numbers': numbers, 'text': text})}';
    } catch (_) {
      return 'error';
    }
  }
}
