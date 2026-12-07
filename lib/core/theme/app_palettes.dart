import 'package:flutter/material.dart';

import '../constants/app_constants.dart';
import 'app_tokens.dart';

/// Two curated Gen-Z palettes, switchable in one line via [kDefaultPalette]
/// or toggled at runtime in Settings / UI Kit.
abstract final class AppPalettes {
  static ColorScheme colorScheme(
    AppPaletteId id,
    Brightness brightness, {
    ColorScheme? dynamicScheme,
  }) {
    final base = switch ((id, brightness)) {
      (AppPaletteId.electricLime, Brightness.dark) => _kagojInkDarkScheme,
      (AppPaletteId.electricLime, Brightness.light) => _kagojPaperLightScheme,
      (AppPaletteId.cyberMint, Brightness.dark) => _dhakaMintDarkScheme,
      (AppPaletteId.cyberMint, Brightness.light) => _dhakaMintLightScheme,
    };

    if (dynamicScheme == null) return base;

    return dynamicScheme.copyWith(
      brightness: brightness,
      surface: base.surface,
      surfaceContainerLow: base.surfaceContainerLow,
      surfaceContainer: base.surfaceContainer,
      surfaceContainerHigh: base.surfaceContainerHigh,
    );
  }

  static AppTokens tokens(AppPaletteId id, Brightness brightness) {
    return switch ((id, brightness)) {
      (AppPaletteId.electricLime, Brightness.dark) => _kagojInkDarkTokens,
      (AppPaletteId.electricLime, Brightness.light) => _kagojPaperLightTokens,
      (AppPaletteId.cyberMint, Brightness.dark) => _dhakaMintDarkTokens,
      (AppPaletteId.cyberMint, Brightness.light) => _dhakaMintLightTokens,
    };
  }

  // ---------------------------------------------------------------------------
  // PALETTE 1: Kagoj Neo-Brutal (Lime #C6FF3D + Pink #FF5FA2 + Violet #B8A4FF)
  // ---------------------------------------------------------------------------
  static const _kagojInkDarkScheme = ColorScheme(
    brightness: Brightness.dark,
    primary: Color(0xFFC6FF3D),
    onPrimary: Color(0xFF111111),
    primaryContainer: Color(0xFF28330D),
    onPrimaryContainer: Color(0xFFE7FFA8),
    secondary: Color(0xFFB8A4FF),
    onSecondary: Color(0xFF111111),
    secondaryContainer: Color(0xFF2B2347),
    onSecondaryContainer: Color(0xFFEDE7FF),
    tertiary: Color(0xFFFF5FA2),
    onTertiary: Color(0xFF111111),
    error: Color(0xFFFF5C6C),
    onError: Color(0xFF111111),
    surface: Color(0xFF0E0E13),
    onSurface: Color(0xFFF5F2EA),
    onSurfaceVariant: Color(0xFFA6A4B4),
    surfaceContainerLowest: Color(0xFF08080C),
    surfaceContainerLow: Color(0xFF15151E),
    surfaceContainer: Color(0xFF191923),
    surfaceContainerHigh: Color(0xFF222230),
    outline: Color(0xFF35354A),
    outlineVariant: Color(0xFF2B2B3C),
  );

  static const _kagojPaperLightScheme = ColorScheme(
    brightness: Brightness.light,
    primary: Color(0xFF111111),
    onPrimary: Color(0xFFC6FF3D),
    primaryContainer: Color(0xFFC6FF3D),
    onPrimaryContainer: Color(0xFF111111),
    secondary: Color(0xFFB8A4FF),
    onSecondary: Color(0xFF111111),
    secondaryContainer: Color(0xFFEAE3FF),
    onSecondaryContainer: Color(0xFF111111),
    tertiary: Color(0xFFFF5FA2),
    onTertiary: Color(0xFF111111),
    error: Color(0xFFDC2626),
    onError: Color(0xFFFFFFFF),
    surface: Color(0xFFF3EFE4),
    onSurface: Color(0xFF111111),
    onSurfaceVariant: Color(0xFF4A4945),
    surfaceContainerLowest: Color(0xFFFFFFFF),
    surfaceContainerLow: Color(0xFFFAF7EE),
    surfaceContainer: Color(0xFFFFFFFF),
    surfaceContainerHigh: Color(0xFFECE6D8),
    outline: Color(0xFF111111),
    outlineVariant: Color(0xFF111111),
  );

  static const _kagojInkDarkTokens = AppTokens(
    heroGradient: LinearGradient(
      colors: [Color(0xFFC6FF3D), Color(0xFFA3F71F)],
      begin: Alignment.topLeft,
      end: Alignment.bottomRight,
    ),
    scanAccent: Color(0xFFC6FF3D),
    onScanAccent: Color(0xFF111111),
    cardSurface: Color(0xFF191923),
    glassSurface: Color(0xE6191923),
    glassBorder: Color(0xFF35354A),
    success: Color(0xFF34D399),
    warning: Color(0xFFFFD23F),
    danger: Color(0xFFFF5FA2),
    accentMerge: Color(0xFF5CC8FF),
    accentSplit: Color(0xFFFF9A4D),
    accentCompress: Color(0xFFB8A4FF),
    accentReorder: Color(0xFFC6FF3D),
    accentLock: Color(0xFFFF5FA2),
    accentImport: Color(0xFFFFD23F),
    shimmerBase: Color(0xFF1F1F2C),
    shimmerHighlight: Color(0xFF2E2E40),
  );

  static const _kagojPaperLightTokens = AppTokens(
    heroGradient: LinearGradient(
      colors: [Color(0xFFC6FF3D), Color(0xFFC6FF3D)],
      begin: Alignment.topLeft,
      end: Alignment.bottomRight,
    ),
    scanAccent: Color(0xFFC6FF3D),
    onScanAccent: Color(0xFF111111),
    cardSurface: Color(0xFFFFFFFF),
    glassSurface: Color(0xF0FAF7EE),
    glassBorder: Color(0xFF111111),
    success: Color(0xFF059669),
    warning: Color(0xFFFFD23F),
    danger: Color(0xFFFF5FA2),
    accentMerge: Color(0xFF5CC8FF),
    accentSplit: Color(0xFFFF9A4D),
    accentCompress: Color(0xFFB8A4FF),
    accentReorder: Color(0xFFC6FF3D),
    accentLock: Color(0xFFFF5FA2),
    accentImport: Color(0xFFFFD23F),
    shimmerBase: Color(0xFFE7E2D4),
    shimmerHighlight: Color(0xFFF7F4EA),
  );

  // ---------------------------------------------------------------------------
  // PALETTE 2: Dhaka Neon Mint (Mint #3BF5B0 + Cobalt #7D96FF + Coral #FF6B8B)
  // ---------------------------------------------------------------------------
  static const _dhakaMintDarkScheme = ColorScheme(
    brightness: Brightness.dark,
    primary: Color(0xFF3BF5B0),
    onPrimary: Color(0xFF0F1A17),
    primaryContainer: Color(0xFF103A2B),
    onPrimaryContainer: Color(0xFFCFFCEB),
    secondary: Color(0xFF7D96FF),
    onSecondary: Color(0xFF0F1A17),
    secondaryContainer: Color(0xFF1E2952),
    onSecondaryContainer: Color(0xFFE3E9FF),
    tertiary: Color(0xFFFF6B8B),
    onTertiary: Color(0xFF0F1A17),
    error: Color(0xFFFF5C6C),
    onError: Color(0xFF111111),
    surface: Color(0xFF091210),
    onSurface: Color(0xFFEDF7F4),
    onSurfaceVariant: Color(0xFF94B0A8),
    surfaceContainerLowest: Color(0xFF050B09),
    surfaceContainerLow: Color(0xFF0E1B18),
    surfaceContainer: Color(0xFF12211D),
    surfaceContainerHigh: Color(0xFF192C27),
    outline: Color(0xFF29453E),
    outlineVariant: Color(0xFF1E342F),
  );

  static const _dhakaMintLightScheme = ColorScheme(
    brightness: Brightness.light,
    primary: Color(0xFF0F1A17),
    onPrimary: Color(0xFF3BF5B0),
    primaryContainer: Color(0xFF3BF5B0),
    onPrimaryContainer: Color(0xFF0F1A17),
    secondary: Color(0xFF7D96FF),
    onSecondary: Color(0xFF0F1A17),
    secondaryContainer: Color(0xFFE2E7FF),
    onSecondaryContainer: Color(0xFF0F1A17),
    tertiary: Color(0xFFFF6B8B),
    onTertiary: Color(0xFF0F1A17),
    error: Color(0xFFDC2626),
    onError: Color(0xFFFFFFFF),
    surface: Color(0xFFEEF5F2),
    onSurface: Color(0xFF0F1A17),
    onSurfaceVariant: Color(0xFF41554F),
    surfaceContainerLowest: Color(0xFFFFFFFF),
    surfaceContainerLow: Color(0xFFF7FBF9),
    surfaceContainer: Color(0xFFFFFFFF),
    surfaceContainerHigh: Color(0xFFE1ECE7),
    outline: Color(0xFF0F1A17),
    outlineVariant: Color(0xFF0F1A17),
  );

  static const _dhakaMintDarkTokens = AppTokens(
    heroGradient: LinearGradient(
      colors: [Color(0xFF3BF5B0), Color(0xFF4AD4FF)],
      begin: Alignment.topLeft,
      end: Alignment.bottomRight,
    ),
    scanAccent: Color(0xFF3BF5B0),
    onScanAccent: Color(0xFF0F1A17),
    cardSurface: Color(0xFF12211D),
    glassSurface: Color(0xE612211D),
    glassBorder: Color(0xFF29453E),
    success: Color(0xFF3BF5B0),
    warning: Color(0xFFFFE055),
    danger: Color(0xFFFF6B8B),
    accentMerge: Color(0xFF4AD4FF),
    accentSplit: Color(0xFFFFA352),
    accentCompress: Color(0xFF7D96FF),
    accentReorder: Color(0xFF3BF5B0),
    accentLock: Color(0xFFFF6B8B),
    accentImport: Color(0xFFFFE055),
    shimmerBase: Color(0xFF162924),
    shimmerHighlight: Color(0xFF223D36),
  );

  static const _dhakaMintLightTokens = AppTokens(
    heroGradient: LinearGradient(
      colors: [Color(0xFF3BF5B0), Color(0xFF3BF5B0)],
      begin: Alignment.topLeft,
      end: Alignment.bottomRight,
    ),
    scanAccent: Color(0xFF3BF5B0),
    onScanAccent: Color(0xFF0F1A17),
    cardSurface: Color(0xFFFFFFFF),
    glassSurface: Color(0xF0F7FBF9),
    glassBorder: Color(0xFF0F1A17),
    success: Color(0xFF059669),
    warning: Color(0xFFFFE055),
    danger: Color(0xFFFF6B8B),
    accentMerge: Color(0xFF4AD4FF),
    accentSplit: Color(0xFFFFA352),
    accentCompress: Color(0xFF7D96FF),
    accentReorder: Color(0xFF3BF5B0),
    accentLock: Color(0xFFFF6B8B),
    accentImport: Color(0xFFFFE055),
    shimmerBase: Color(0xFFDFECE6),
    shimmerHighlight: Color(0xFFF3FAF7),
  );
}
