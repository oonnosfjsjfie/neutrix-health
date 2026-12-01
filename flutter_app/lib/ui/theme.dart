// "Monsoon" look: teal-black (dark) / mint-white (light), mint = good, saffron = do this now, coral = danger.
import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../core/kv.dart';

/// Easy reading mode (#15): dyslexia-friendly font, wider spacing, bigger text (set in More).
bool get readableMode => KV.i.get('nxReadable') == '1';

class MX extends ThemeExtension<MX> {
  final Color bg, surface, surface2, line, text, muted, mint, saffron, saffronInk, onSaffron, coral, sky;
  const MX({
    required this.bg, required this.surface, required this.surface2, required this.line, required this.text, required this.muted,
    required this.mint, required this.saffron, required this.saffronInk, required this.onSaffron, required this.coral, required this.sky,
  });

  static const dark = MX(
    bg: Color(0xFF071417), surface: Color(0xFF0D2026), surface2: Color(0xFF12303A), line: Color(0xFF1D3D47),
    text: Color(0xFFEAF6F4), muted: Color(0xFF8FB3B0), mint: Color(0xFF4FE0C1), saffron: Color(0xFFFFB547),
    saffronInk: Color(0xFFFFB547), onSaffron: Color(0xFF2A1800), coral: Color(0xFFFF5D5D), sky: Color(0xFF7CC4FF),
  );
  static const light = MX(
    bg: Color(0xFFF2F7F5), surface: Color(0xFFFFFFFF), surface2: Color(0xFFE7F2EF), line: Color(0xFFD3E4E0),
    text: Color(0xFF0B2A2C), muted: Color(0xFF5F7F7E), mint: Color(0xFF0C9B80), saffron: Color(0xFFFFB547),
    saffronInk: Color(0xFFA35F00), onSaffron: Color(0xFF2A1800), coral: Color(0xFFE5484D), sky: Color(0xFF2B7FD4),
  );

  static MX of(BuildContext c) => Theme.of(c).extension<MX>()!;

  @override
  MX copyWith() => this;
  @override
  MX lerp(ThemeExtension<MX>? other, double t) => t < .5 ? this : (other as MX? ?? this);
}

ThemeData buildTheme(bool dark) {
  final m = dark ? MX.dark : MX.light;
  final base = ThemeData(
    useMaterial3: true,
    brightness: dark ? Brightness.dark : Brightness.light,
    scaffoldBackgroundColor: m.bg,
    colorScheme: ColorScheme.fromSeed(
      seedColor: m.mint, brightness: dark ? Brightness.dark : Brightness.light,
      surface: m.surface, primary: m.mint, secondary: m.saffron, error: m.coral,
    ),
    extensions: [m],
  );
  final inter = readableMode
      ? base.textTheme.apply(fontFamily: 'OpenDyslexic', bodyColor: m.text, displayColor: m.text, fontSizeFactor: 1.0)
      : GoogleFonts.interTextTheme(base.textTheme).apply(bodyColor: m.text, displayColor: m.text, fontSizeFactor: 1.04);
  return base.copyWith(
    textTheme: inter,
    appBarTheme: AppBarTheme(backgroundColor: m.bg, foregroundColor: m.text, elevation: 0, scrolledUnderElevation: 0,
        titleTextStyle: display(22, m.text)),
    inputDecorationTheme: InputDecorationTheme(
      filled: true, fillColor: m.surface,
      contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 16),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide(color: m.line)),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide(color: m.line)),
      focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide(color: m.mint, width: 2)),
      labelStyle: TextStyle(color: m.muted),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: m.saffron, foregroundColor: m.onSaffron, minimumSize: const Size(64, 52),
        shape: const StadiumBorder(), textStyle: GoogleFonts.inter(fontWeight: FontWeight.w800, fontSize: 15.5),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: m.mint, side: BorderSide(color: m.mint, width: 1.5), minimumSize: const Size(64, 48),
        shape: const StadiumBorder(), textStyle: GoogleFonts.inter(fontWeight: FontWeight.w800, fontSize: 14.5),
      ),
    ),
    checkboxTheme: CheckboxThemeData(
      fillColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? m.mint : Colors.transparent),
      checkColor: WidgetStatePropertyAll(dark ? const Color(0xFF052A23) : Colors.white),
      side: BorderSide(color: m.muted, width: 2),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(6)),
    ),
    dividerColor: m.line,
    pageTransitionsTheme: const PageTransitionsTheme(builders: {
      TargetPlatform.android: ZoomPageTransitionsBuilder(),
    }),
  );
}

TextStyle display(double size, Color color, {FontWeight weight = FontWeight.w800}) {
  if (readableMode) return TextStyle(fontFamily: 'OpenDyslexic', fontSize: size * .92, fontWeight: weight == FontWeight.w800 ? FontWeight.w700 : weight, color: color, height: 1.2, letterSpacing: .4);
  try {
    return GoogleFonts.getFont('Bricolage Grotesque', fontSize: size, fontWeight: weight, color: color, height: 1.08, letterSpacing: -0.3);
  } catch (_) {
    return GoogleFonts.inter(fontSize: size, fontWeight: weight, color: color, height: 1.1);
  }
}
