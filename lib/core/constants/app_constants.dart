import 'package:flutter/material.dart';

/// Switch the entire app's default color palette in one line:
/// Options: [AppPaletteId.electricLime] or [AppPaletteId.cyberMint]
enum AppPaletteId { electricLime, cyberMint }

const AppPaletteId kDefaultPalette = AppPaletteId.electricLime;

/// 4-pt spacing scale used across all screens.
abstract final class AppSpacing {
  static const double xs = 4;
  static const double sm = 8;
  static const double md = 12;
  static const double lg = 16;
  static const double xl = 24;
  static const double xxl = 32;
}

/// Generous Gen-Z corner radius scale (20-28 px for primary cards).
abstract final class AppRadius {
  static const double sm = 12;
  static const double md = 16;
  static const double lg = 20;
  static const double xl = 24;
  static const double xxl = 28;
  static const double pill = 999;
}

/// Subtle elevation levels (prefer surface contrast & soft shadow over heavy elevation).
abstract final class AppElevation {
  static const double flat = 0;
  static const double card = 2;
  static const double floating = 6;
}

/// Motion timing constants (200-350 ms ease-out).
abstract final class AppDurations {
  static const Duration fast = Duration(milliseconds: 200);
  static const Duration normal = Duration(milliseconds: 280);
  static const Duration slow = Duration(milliseconds: 350);
  static const Curve easeOut = Curves.easeOutCubic;
}

/// Image & PDF processing safety limits for 2-4 GB RAM devices.
abstract final class AppLimits {
  static const int maxScanWidthPx = 1800;
  static const int minTouchTargetDp = 48;
  static const double maxSafeTextScale = 1.35;
}
