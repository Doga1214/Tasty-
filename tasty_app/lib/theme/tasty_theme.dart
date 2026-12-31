import 'package:material_ui/material_ui.dart';

/// TASTY 3.0 – LUXURY EDITION permanent brand palette.
/// Zero green branding: Burgundy, Champagne Gold, Warm Ivory & Coral Orange.
class TastyColors {
  TastyColors._();

  static const Color burgundy = Color(0xFF4A0712);
  static const Color deepWine = Color(0xFF30040B);
  static const Color richBurgundy = Color(0xFF650D1C);
  static const Color champagneGold = Color(0xFFD8B66B);
  static const Color softGold = Color(0xFFF0D9A0);
  static const Color warmIvory = Color(0xFFF7F3EA);
  static const Color white = Color(0xFFFFFFFF);
  static const Color coralOrange = Color(0xFFF36B21);
  static const Color charcoal = Color(0xFF292525);
  static const Color mutedGrey = Color(0xFF89817E);
  static const Color lightBorder = Color(0xFFE9E1D8);
  static const Color crimson = Color(0xFFB91C1C);
}

ThemeData buildTastyLuxuryTheme() {
  const colorScheme = ColorScheme.light(
    primary: TastyColors.burgundy,
    onPrimary: TastyColors.softGold,
    secondary: TastyColors.champagneGold,
    onSecondary: TastyColors.deepWine,
    tertiary: TastyColors.coralOrange,
    onTertiary: TastyColors.white,
    surface: TastyColors.white,
    onSurface: TastyColors.charcoal,
    error: TastyColors.crimson,
    onError: TastyColors.white,
  );

  return ThemeData(
    useMaterial3: true,
    colorScheme: colorScheme,
    scaffoldBackgroundColor: TastyColors.warmIvory,
    appBarTheme: const AppBarTheme(
      backgroundColor: TastyColors.burgundy,
      foregroundColor: TastyColors.softGold,
      elevation: 0,
      centerTitle: false,
    ),
    cardTheme: CardThemeData(
      color: TastyColors.white,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: const BorderSide(color: TastyColors.lightBorder),
      ),
    ),
    dividerTheme: const DividerThemeData(
      color: TastyColors.lightBorder,
      thickness: 1,
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: TastyColors.white,
      indicatorColor: TastyColors.burgundy,
      surfaceTintColor: Colors.transparent,
      iconTheme: WidgetStateProperty.resolveWith((states) {
        if (states.contains(WidgetState.selected)) {
          return const IconThemeData(color: TastyColors.softGold);
        }
        return const IconThemeData(color: TastyColors.mutedGrey);
      }),
      labelTextStyle: WidgetStateProperty.resolveWith((states) {
        if (states.contains(WidgetState.selected)) {
          return const TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w800,
            color: TastyColors.burgundy,
          );
        }
        return const TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w600,
          color: TastyColors.mutedGrey,
        );
      }),
    ),
    elevatedButtonTheme: ElevatedButtonThemeData(
      style: ElevatedButton.styleFrom(
        backgroundColor: TastyColors.coralOrange,
        foregroundColor: TastyColors.white,
        elevation: 0,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        textStyle: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: TastyColors.white,
      hintStyle: const TextStyle(color: TastyColors.mutedGrey),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: TastyColors.lightBorder),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: TastyColors.lightBorder),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: TastyColors.champagneGold, width: 1.5),
      ),
    ),
  );
}
