import 'package:flutter/material.dart';

class AppTheme {
  // Tết Đinh Mùi 2027 Cinema Edition Palette
  static const Color background = Color(0xFF160407); // Deep Crimson-Black Canvas
  static const Color surface = Color(0xFF1E070C); // Crimson Rail
  static const Color card = Color(0xFF270A10); // Lacquer Surface Low
  static const Color cardElevated = Color(0xFF310D14); // Lacquer Surface Elevated
  static const Color cardModal = Color(0xFF3D111A); // Lacquer Modal
  static const Color border = Color(0x38F5C542); // Subtle Gold Hairline

  // Festive Accents
  static const Color primary = Color(0xFFD91E2A); // Tết Crimson
  static const Color primaryLight = Color(0xFFB91C1C); // Deep Crimson
  static const Color gold = Color(0xFFF5C542); // Tết Gold
  static const Color amberGlow = Color(0xFFF59E0B); // Amber Glow
  static const Color pine = Color(0xFF10B981); // Emerald Accent
  static const Color deepPine = Color(0xFF065F46); // Deep Emerald
  static const Color cyan = Color(0xFFF5C542); // Gold Highlight (legacy alias)
  static const Color frostIce = Color(0xFFFFF0B3); // Warm Gold Cream

  // Typography Colors
  static const Color textPrimary = Color(0xFFFFF6E0);
  static const Color textSecondary = Color(0xFFF5DFB0);
  static const Color textMuted = Color(0xFFC9A97E);

  // Gradients
  static const LinearGradient primaryGradient = LinearGradient(
    colors: [primary, primaryLight],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const LinearGradient festiveGradient = LinearGradient(
    colors: [primary, amberGlow, gold],
    begin: Alignment.centerLeft,
    end: Alignment.centerRight,
  );

  static const LinearGradient goldGradient = LinearGradient(
    colors: [gold, amberGlow],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const LinearGradient cardGradient = LinearGradient(
    colors: [cardElevated, card],
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
  );

  static const LinearGradient heroFadeGradient = LinearGradient(
    colors: [
      Colors.transparent,
      Color(0x80160407),
      Color(0xFF160407),
    ],
    stops: [0.0, 0.6, 1.0],
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
  );

  // ThemeData
  static ThemeData darkTheme = ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    scaffoldBackgroundColor: background,
    colorScheme: const ColorScheme.dark(
      primary: primary,
      secondary: gold,
      tertiary: pine,
      surface: card,
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: Colors.transparent,
      elevation: 0,
      centerTitle: false,
      iconTheme: IconThemeData(color: textPrimary),
      titleTextStyle: TextStyle(
        color: textPrimary,
        fontSize: 20,
        fontWeight: FontWeight.bold,
        letterSpacing: 0.5,
      ),
    ),
    bottomNavigationBarTheme: const BottomNavigationBarThemeData(
      backgroundColor: surface,
      selectedItemColor: gold,
      unselectedItemColor: textMuted,
      type: BottomNavigationBarType.fixed,
      elevation: 12,
      selectedLabelStyle: TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
      unselectedLabelStyle: TextStyle(fontSize: 11, fontWeight: FontWeight.normal),
    ),
  );
}
