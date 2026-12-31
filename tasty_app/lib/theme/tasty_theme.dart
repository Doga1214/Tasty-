import 'package:material_ui/material_ui.dart';

/// TASTY Crisp White + Coral Orange brand palette.
class TastyColors {
  TastyColors._();

  static const Color primaryOrange = Color(0xFFFC8019);
  static const Color orangeDark = Color(0xFFE06B0D);
  static const Color orangeDeep = Color(0xFFF26B1D);
  static const Color orangeSoft = Color(0xFFFFF3E8);
  static const Color orangeBorder = Color(0xFFFFD6B5);
  static const Color canvas = Color(0xFFF8F9FB);
  static const Color white = Color(0xFFFFFFFF);
  static const Color ink = Color(0xFF1C1C1C);
  static const Color slate = Color(0xFF282C3F);
  static const Color mutedGrey = Color(0xFF686B78);
  static const Color lightBorder = Color(0xFFEAECEF);
  static const Color vegGreen = Color(0xFF1BA672);
  static const Color vegSoft = Color(0xFFE8F7F1);
  static const Color vegBorder = Color(0xFFB7E4D0);
  static const Color nonVegRed = Color(0xFFE23744);
  static const Color dealYellow = Color(0xFFFFE066);

  // Backwards-compatible aliases mapped to the new Crisp White + Coral Orange theme.
  static const Color burgundy = primaryOrange;
  static const Color deepWine = orangeDark;
  static const Color richBurgundy = orangeDark;
  static const Color champagneGold = orangeBorder;
  static const Color softGold = dealYellow;
  static const Color warmIvory = canvas;
  static const Color coralOrange = primaryOrange;
  static const Color charcoal = ink;
  static const Color crimson = nonVegRed;
}

ThemeData buildTastyTheme() {
  const colorScheme = ColorScheme.light(
    primary: TastyColors.primaryOrange,
    onPrimary: TastyColors.white,
    secondary: TastyColors.vegGreen,
    onSecondary: TastyColors.white,
    tertiary: TastyColors.slate,
    onTertiary: TastyColors.white,
    surface: TastyColors.white,
    onSurface: TastyColors.ink,
    error: TastyColors.nonVegRed,
    onError: TastyColors.white,
  );

  return ThemeData(
    useMaterial3: true,
    colorScheme: colorScheme,
    scaffoldBackgroundColor: TastyColors.canvas,
    appBarTheme: const AppBarTheme(
      backgroundColor: TastyColors.white,
      foregroundColor: TastyColors.ink,
      surfaceTintColor: Colors.transparent,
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
      indicatorColor: TastyColors.orangeSoft,
      surfaceTintColor: Colors.transparent,
      height: 66,
      iconTheme: WidgetStateProperty.resolveWith((states) {
        if (states.contains(WidgetState.selected)) {
          return const IconThemeData(color: TastyColors.primaryOrange);
        }
        return const IconThemeData(color: TastyColors.mutedGrey);
      }),
      labelTextStyle: WidgetStateProperty.resolveWith((states) {
        if (states.contains(WidgetState.selected)) {
          return const TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w800,
            color: TastyColors.primaryOrange,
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
        backgroundColor: TastyColors.primaryOrange,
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
        borderSide: const BorderSide(color: TastyColors.primaryOrange, width: 1.5),
      ),
    ),
  );
}

/// Alias kept for any existing callers/tests.
ThemeData buildTastyLuxuryTheme() => buildTastyTheme();
