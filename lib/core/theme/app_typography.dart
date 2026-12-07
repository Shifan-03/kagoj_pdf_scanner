import 'package:flutter/material.dart';

/// Typography tuned for bilingual English (SpaceGrotesk) and Bangla (HindSiliguri).
/// Generous line heights keep Bangla vowel signs (matra/kar) crisp even at 1.3x scale.
abstract final class AppTypography {
  static const String latinFamily = 'SpaceGrotesk';
  static const String banglaFamily = 'HindSiliguri';
  static const List<String> fallback = [banglaFamily];

  static TextTheme buildTextTheme(ColorScheme scheme, {bool isBangla = false}) {
    final primaryFamily = isBangla ? banglaFamily : latinFamily;
    final bodyHeight = isBangla ? 1.55 : 1.42;
    final headingHeight = isBangla ? 1.35 : 1.15;

    return TextTheme(
      displaySmall: TextStyle(
        fontFamily: primaryFamily,
        fontFamilyFallback: fallback,
        fontSize: 32,
        fontWeight: FontWeight.w700,
        height: headingHeight,
        letterSpacing: isBangla ? 0 : -0.8,
        color: scheme.onSurface,
      ),
      headlineMedium: TextStyle(
        fontFamily: primaryFamily,
        fontFamilyFallback: fallback,
        fontSize: 24,
        fontWeight: FontWeight.w700,
        height: headingHeight,
        letterSpacing: isBangla ? 0 : -0.5,
        color: scheme.onSurface,
      ),
      titleLarge: TextStyle(
        fontFamily: primaryFamily,
        fontFamilyFallback: fallback,
        fontSize: 20,
        fontWeight: FontWeight.w700,
        height: isBangla ? 1.4 : 1.25,
        letterSpacing: isBangla ? 0 : -0.2,
        color: scheme.onSurface,
      ),
      titleMedium: TextStyle(
        fontFamily: primaryFamily,
        fontFamilyFallback: fallback,
        fontSize: 16,
        fontWeight: FontWeight.w600,
        height: isBangla ? 1.45 : 1.3,
        color: scheme.onSurface,
      ),
      bodyLarge: TextStyle(
        fontFamily: primaryFamily,
        fontFamilyFallback: fallback,
        fontSize: 15,
        fontWeight: FontWeight.w400,
        height: bodyHeight,
        color: scheme.onSurface,
      ),
      bodyMedium: TextStyle(
        fontFamily: primaryFamily,
        fontFamilyFallback: fallback,
        fontSize: 14,
        fontWeight: FontWeight.w400,
        height: bodyHeight,
        color: scheme.onSurfaceVariant,
      ),
      labelLarge: TextStyle(
        fontFamily: primaryFamily,
        fontFamilyFallback: fallback,
        fontSize: 14,
        fontWeight: FontWeight.w600,
        height: 1.3,
        letterSpacing: isBangla ? 0 : 0.1,
        color: scheme.onSurface,
      ),
      labelSmall: TextStyle(
        fontFamily: primaryFamily,
        fontFamilyFallback: fallback,
        fontSize: 12,
        fontWeight: FontWeight.w600,
        height: 1.35,
        color: scheme.onSurfaceVariant,
      ),
    );
  }
}
