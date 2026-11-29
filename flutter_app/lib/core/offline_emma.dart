// Emma without the internet: answers everyday questions from the person's own saved data (no AI needed):
// what to take now, what was taken, missed doses, medicines, check-ups, readings, refills, warning signs,
// food tips and the report summary. Anything else needs the internet.
import 'care.dart';
import 'data.dart';

class OfflineEmma {
  static String _l(String en, String ml) => Data.L(en, ml);

  static bool _has(String t, String re) => RegExp(re, caseSensitive: false).hasMatch(t);

  static String answer(String q) {
    final t = q.toLowerCase();
    if (_has(t, r'chest pain|can.?t breathe|breathless|faint|unconscious|stroke|bleeding|emergency|108|നെഞ്ചുവേദന|ശ്വാസം|ബോധം|അടിയന്തര')) return _warning();
    if (_has(t, r'check.?up|appointment|review|visit|follow.?up|opd|ചെക്കപ്പ്|ഡോക്ടറെ കാണ')) return _checkups();
    if (_has(t, r'\bbp\b|blood pressure|sugar|reading|weight|temperature|fever|ഷുഗർ|ബിപി|രക്തസമ്മർദ്ദ|ഭാരം|പനി')) return _readings();
    if (_has(t, r'refill|run(ning)? out|left|stock|buy more|തീര|വാങ്ങ')) return _refills();
    if (_has(t, r'eat|food|diet|salt|drink|ഭക്ഷണ|കഴിക്കാമോ|ഉപ്പ്')) return _diet();
    if (_has(t, r'miss|forgot|മറന്ന|വിട്ടുപോയ')) return _missed();
    if (_has(t, r'did i take|taken|have i|already|കഴിച്ചോ|കഴിച്ചു')) return _taken();
    if (_has(t, r'warning|danger|when.*(hospital|help)|signs|അപകട')) return _warning();
    if (_has(t, r'report|summary|what happened|diagnos|റിപ്പോർട്ട്|എന്താണ് പറ്റിയത്')) return _summary();
    if (_has(t, r'(all|list|my) (of )?(my )?medicines|what medicines|which medicines|medicine list|മരുന്നുകൾ ഏതൊക്കെ')) return _medicines();
    if (_has(t, r'now|next|take|when|tablet|medicine|dose|pill|ഇപ്പോൾ|അടുത്ത|മരുന്ന്|ഗുളിക')) return _next();
    return _l(
      "I'm offline right now, so I can only answer from your saved details. Ask me about: what to take now, doses taken or missed, your medicines, check-ups, readings, refills, warning signs, food tips or your report summary.",
      'ഇപ്പോൾ ഇന്റർനെറ്റ് ഇല്ല, അതിനാൽ സേവ് ചെയ്ത വിവരങ്ങളിൽ നിന്ന് മാത്രം പറയാം. ചോദിക്കാവുന്നത്: ഇപ്പോൾ എന്ത് കഴിക്കണം, കഴിച്ചതും വിട്ടുപോയതും, മരുന്നുകൾ, ചെക്കപ്പുകൾ, റീഡിംഗുകൾ, മരുന്ന് തീരുന്നത്, അപകട ലക്ഷണങ്ങൾ, ഭക്ഷണം, റിപ്പോർട്ട് സംഗ്രഹം.');
  }

  static List<Map<String, dynamic>> _today() {
    final s = Data.schedule();
    return s == null ? [] : Data.dosesForDay(s, Data.dayKey(DateTime.now()));
  }

  static Map<String, dynamic> _ticks() {
    final s = Data.schedule();
    return s == null ? {} : Data.ticks(s, Data.dayKey(DateTime.now()));
  }

  static String _slot(String s) => kSlots[s] == null ? _l('when needed', 'ആവശ്യമുള്ളപ്പോൾ') : '${kSlots[s]![Data.malayalam ? 2 : 1]} (${kSlots[s]![3]})';

  static String _next() {
    final doses = _today().where((d) => kSlots.containsKey(d['slot'])).toList();
    if (doses.isEmpty) return _l('You have no medicines on your schedule for today.', 'ഇന്ന് ഷെഡ്യൂളിൽ മരുന്നുകളില്ല.');
    final ticks = _ticks();
    final left = doses.where((d) => !ticks.containsKey('${d['id']}')).toList()
      ..sort((a, b) => (kSlots[a['slot']]![0] as int).compareTo(kSlots[b['slot']]![0] as int));
    if (left.isEmpty) return _l('You have taken all ${doses.length} doses for today. Well done! 🎉', 'ഇന്നത്തെ എല്ലാ ${doses.length} ഡോസുകളും കഴിച്ചു. നന്നായി! 🎉');
    final h = DateTime.now().hour;
    final late = left.where((d) => h >= (kSlots[d['slot']]![0] as int) + 3).toList();
    final slot = (left.firstWhere((d) => h < (kSlots[d['slot']]![0] as int) + 3, orElse: () => left.first))['slot'];
    final now = left.where((d) => d['slot'] == slot).toList();
    final lines = now.map((d) => '- **${Data.doseName(d)}**${d['dose'] != null ? ' · ${d['dose']}' : ''}${'${d['instruction'] ?? ''}'.isNotEmpty ? ' · ${d['instruction']}' : ''}').join('\n');
    var out = _l('Next: **${_slot('$slot')}**\n$lines', 'അടുത്തത്: **${_slot('$slot')}**\n$lines');
    if (late.isNotEmpty && late.first['slot'] != slot) {
      out += _l('\n\nYou also missed ${late.length} earlier dose${late.length > 1 ? 's' : ''}. Do not take two doses together; ask your pharmacist if unsure.',
          '\n\nനേരത്തെ ${late.length} ഡോസ് വിട്ടുപോയി. രണ്ട് ഡോസ് ഒരുമിച്ച് കഴിക്കരുത്; സംശയമുണ്ടെങ്കിൽ ഫാർമസിസ്റ്റിനോട് ചോദിക്കുക.');
    }
    return out;
  }

  static String _taken() {
    final doses = _today();
    if (doses.isEmpty) return _l('You have no medicines on your schedule for today.', 'ഇന്ന് ഷെഡ്യൂളിൽ മരുന്നുകളില്ല.');
    final ticks = _ticks();
    final done = doses.where((d) => ticks.containsKey('${d['id']}')).toList(), left = doses.where((d) => !ticks.containsKey('${d['id']}')).toList();
    String list(List<Map<String, dynamic>> l) => l.map((d) => '- ${Data.doseName(d)} (${_slot('${d['slot']}')})').join('\n');
    return [
      _l('Today you have taken **${done.length} of ${doses.length}** doses.', 'ഇന്ന് **${doses.length}-ൽ ${done.length}** ഡോസുകൾ കഴിച്ചു.'),
      if (done.isNotEmpty) '${_l('Taken', 'കഴിച്ചത്')}:\n${list(done)}',
      if (left.isNotEmpty) '${_l('Still to take', 'ഇനി കഴിക്കാനുള്ളത്')}:\n${list(left)}',
    ].join('\n\n');
  }

  static String _missed() {
    final ticks = _ticks(), h = DateTime.now().hour;
    final missed = _today().where((d) => kSlots.containsKey(d['slot']) && !ticks.containsKey('${d['id']}') && h >= (kSlots[d['slot']]![0] as int) + 3).toList();
    if (missed.isEmpty) return _l('You have not missed any doses today. ✓', 'ഇന്ന് ഒരു ഡോസും വിട്ടുപോയിട്ടില്ല. ✓');
    final help = Care.missedHelp(missed.first);
    return [
      _l('Missed today:', 'ഇന്ന് വിട്ടുപോയത്:'),
      missed.map((d) => '- ${Data.doseName(d)} (${_slot('${d['slot']}')})').join('\n'),
      if (help.said.isNotEmpty) '${_l('Your report says', 'റിപ്പോർട്ടിൽ പറയുന്നത്')}: "${help.said.first}"',
      help.tips.map((x) => '- $x').join('\n'),
    ].join('\n\n');
  }

  static String _medicines() {
    final g = Data.medGroups(_today());
    if (g.isEmpty) return _l('No medicines are saved yet. Make your schedule in Medicines.', 'മരുന്നുകൾ ഇതുവരെ സേവ് ചെയ്തിട്ടില്ല.');
    return '${_l('Your medicines', 'നിങ്ങളുടെ മരുന്നുകൾ')}:\n${g.map((x) => '- **${x.name} ${x.strength}**${x.dose.isNotEmpty ? ' · ${x.dose}' : ''} · ${x.slots.map(_slot).join(', ')}').join('\n')}';
  }

  static String _checkups() {
    final c = Data.get('neutrixCheckups');
    final text = c is Map ? Data.localized(c['content']) : '';
    final lines = text.split('\n').where((l) => RegExp(r'\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{4}-\d{2}-\d{2}|###').hasMatch(l)).map((l) => l.replaceAll(RegExp(r'^#+\s*'), '- ')).take(6).toList();
    if (lines.isEmpty) return _l('I could not find check-up dates in your saved data. Open Check-ups when you are online.', 'സേവ് ചെയ്ത വിവരങ്ങളിൽ ചെക്കപ്പ് തീയതികൾ കണ്ടില്ല.');
    return '${_l('Your check-ups', 'നിങ്ങളുടെ ചെക്കപ്പുകൾ')}:\n${lines.join('\n')}';
  }

  static String _readings() {
    final l = Data.tracker();
    if (l.isEmpty) return _l('No readings saved yet. Add them in the Tracker tab.', 'റീഡിംഗുകൾ ഇതുവരെ ഇല്ല. ട്രാക്കറിൽ ചേർക്കുക.');
    final r = l.last;
    final at = DateTime.tryParse('${r['at']}')?.toLocal();
    final bits = [
      if ('${r['bp'] ?? ''}'.isNotEmpty) 'BP **${r['bp']}**',
      if ('${r['sugar'] ?? ''}'.isNotEmpty) '${_l('Sugar', 'ഷുഗർ')} **${r['sugar']}** mg/dL',
      if ('${r['weight'] ?? ''}'.isNotEmpty) '${_l('Weight', 'ഭാരം')} **${r['weight']}** kg',
      if ('${r['temp'] ?? ''}'.isNotEmpty) '${_l('Temperature', 'താപനില')} **${r['temp']}**',
    ];
    final urgent = Care.urgentReadings();
    return [
      '${_l('Your last reading', 'അവസാന റീഡിംഗ്')}${at == null ? '' : ' (${at.day}/${at.month} ${at.hour}:${at.minute.toString().padLeft(2, '0')})'}: ${bits.join(', ')}',
      ...urgent.map((u) => '⚠️ $u'),
    ].join('\n\n');
  }

  static String _refills() {
    final r = Care.refills();
    if (r.isEmpty) return _l('No medicines saved yet.', 'മരുന്നുകൾ സേവ് ചെയ്തിട്ടില്ല.');
    final counted = r.where((x) => x.count != null).toList();
    if (counted.isEmpty) return _l('You have not counted your tablets yet. Type how many you have in My Care → Refills, and I will tell you when they run out.', 'ഗുളികകൾ ഇതുവരെ എണ്ണിയിട്ടില്ല. എന്റെ പരിചരണം → മരുന്ന് തീരുന്നത് എന്നതിൽ എണ്ണം എഴുതുക.');
    return counted.map((x) => '- **${x.name}**: ${_l('about ${x.left?.round()} left, lasts ${x.daysLeft} days', 'ഏകദേശം ${x.left?.round()} ബാക്കി, ${x.daysLeft} ദിവസം')}${x.low ? ' ⚠️' : ''}').join('\n');
  }

  static String _diet() {
    final d = Care.diet();
    if (d.tips.isEmpty && d.said.isEmpty) return _l('I have no food advice saved for your conditions. Follow what your doctor told you.', 'നിങ്ങൾക്കുള്ള ഭക്ഷണ നിർദ്ദേശങ്ങൾ സേവ് ചെയ്തിട്ടില്ല.');
    return [
      if (d.said.isNotEmpty) '${_l('Your report says', 'റിപ്പോർട്ടിൽ പറയുന്നത്')}:\n${d.said.map((x) => '- "$x"').join('\n')}',
      if (d.tips.isNotEmpty) d.tips.map((x) => '- $x').join('\n'),
    ].join('\n\n');
  }

  static String _warning() {
    final w = Care.warnings();
    final signs = w.isEmpty ? Care.generalSigns() : w.expand((c) => c.signs).take(8).toList();
    return [
      _l('**If you feel very unwell, call 108 (ambulance) or 112 now. Do not wait.**', '**വളരെ മോശമായി തോന്നുന്നുവെങ്കിൽ ഉടൻ 108 (ആംബുലൻസ്) അല്ലെങ്കിൽ 112 വിളിക്കുക.**'),
      '${_l('Get help at once if you have', 'ഇവ ഉണ്ടെങ്കിൽ ഉടൻ സഹായം തേടുക')}:\n${signs.map((x) => '- $x').join('\n')}',
    ].join('\n\n');
  }

  static String _summary() {
    final r = Data.report();
    if (r == null) return _l('No report is saved yet.', 'റിപ്പോർട്ട് ഇതുവരെ സേവ് ചെയ്തിട്ടില്ല.');
    final s = Data.localized(r['summaries']);
    return s.length > 1500 ? '${s.substring(0, 1500)}…' : s;
  }
}
