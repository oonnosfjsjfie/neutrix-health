// Home-screen widget "Next dose": shows the next medicine and how many doses are left today.
// The Android side (NextDoseWidget) is added to the project by tool/patch_android.py.
import 'dart:async';

import 'package:home_widget/home_widget.dart';

import 'data.dart';
import 'kv.dart';

class DoseWidget {
  static Timer? _t;
  static String _last = '';

  static void start() {
    KV.i.addListener(() {
      _t?.cancel();
      _t = Timer(const Duration(seconds: 2), update);
    });
    Timer.periodic(const Duration(minutes: 15), (_) => update());
    update();
  }

  static Future<void> update() async {
    try {
      final now = DateTime.now();
      final s = Data.schedule();
      var title = 'Neutrix', body = 'Open the app to see your medicines';
      if (s != null) {
        final key = Data.dayKey(now);
        final ticks = Data.ticks(s, key);
        final doses = Data.dosesForDay(s, key).where((d) => kSlots.containsKey(d['slot'])).toList();
        final left = doses.where((d) => !ticks.containsKey('${d['id']}')).toList()
          ..sort((a, b) => (kSlots[a['slot']]![0] as int).compareTo(kSlots[b['slot']]![0] as int));
        if (doses.isEmpty) {
          body = 'No medicines today';
        } else if (left.isEmpty) {
          title = 'All done today ✓';
          body = '${doses.length} of ${doses.length} doses taken';
        } else {
          final slot = left.first['slot'];
          final same = left.where((d) => d['slot'] == slot).map(Data.shortName).toList();
          final late = now.hour >= (kSlots[slot]![0] as int) + 3;
          title = '${late ? 'Missed' : 'Next'} · ${kSlots[slot]![3]}';
          body = '${same.take(2).join(', ')}${same.length > 2 ? ' +${same.length - 2}' : ''} · ${left.length} left today';
        }
      }
      final key = '$title|$body';
      if (key == _last) return;
      _last = key;
      await HomeWidget.saveWidgetData<String>('title', title);
      await HomeWidget.saveWidgetData<String>('body', body);
      await HomeWidget.updateWidget(qualifiedAndroidName: 'com.neutrinos.neutrix_flutter.NextDoseWidget');
    } catch (_) {}
  }
}
