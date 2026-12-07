import 'package:flutter/material.dart';

/// Custom Material 3 ThemeExtension for gradients, tool accents, and surface tokens.
@immutable
class AppTokens extends ThemeExtension<AppTokens> {
  const AppTokens({
    required this.heroGradient,
    required this.scanAccent,
    required this.onScanAccent,
    required this.cardSurface,
    required this.glassSurface,
    required this.glassBorder,
    required this.success,
    required this.warning,
    required this.danger,
    required this.accentMerge,
    required this.accentSplit,
    required this.accentCompress,
    required this.accentReorder,
    required this.accentLock,
    required this.accentImport,
    required this.shimmerBase,
    required this.shimmerHighlight,
  });

  final Gradient heroGradient;
  final Color scanAccent;
  final Color onScanAccent;
  final Color cardSurface;
  final Color glassSurface;
  final Color glassBorder;
  final Color success;
  final Color warning;
  final Color danger;
  final Color accentMerge;
  final Color accentSplit;
  final Color accentCompress;
  final Color accentReorder;
  final Color accentLock;
  final Color accentImport;
  final Color shimmerBase;
  final Color shimmerHighlight;

  static AppTokens of(BuildContext context) {
    return Theme.of(context).extension<AppTokens>()!;
  }

  @override
  AppTokens copyWith({
    Gradient? heroGradient,
    Color? scanAccent,
    Color? onScanAccent,
    Color? cardSurface,
    Color? glassSurface,
    Color? glassBorder,
    Color? success,
    Color? warning,
    Color? danger,
    Color? accentMerge,
    Color? accentSplit,
    Color? accentCompress,
    Color? accentReorder,
    Color? accentLock,
    Color? accentImport,
    Color? shimmerBase,
    Color? shimmerHighlight,
  }) {
    return AppTokens(
      heroGradient: heroGradient ?? this.heroGradient,
      scanAccent: scanAccent ?? this.scanAccent,
      onScanAccent: onScanAccent ?? this.onScanAccent,
      cardSurface: cardSurface ?? this.cardSurface,
      glassSurface: glassSurface ?? this.glassSurface,
      glassBorder: glassBorder ?? this.glassBorder,
      success: success ?? this.success,
      warning: warning ?? this.warning,
      danger: danger ?? this.danger,
      accentMerge: accentMerge ?? this.accentMerge,
      accentSplit: accentSplit ?? this.accentSplit,
      accentCompress: accentCompress ?? this.accentCompress,
      accentReorder: accentReorder ?? this.accentReorder,
      accentLock: accentLock ?? this.accentLock,
      accentImport: accentImport ?? this.accentImport,
      shimmerBase: shimmerBase ?? this.shimmerBase,
      shimmerHighlight: shimmerHighlight ?? this.shimmerHighlight,
    );
  }

  @override
  AppTokens lerp(ThemeExtension<AppTokens>? other, double t) {
    if (other is! AppTokens) return this;
    return AppTokens(
      heroGradient: Gradient.lerp(heroGradient, other.heroGradient, t) ??
          other.heroGradient,
      scanAccent: Color.lerp(scanAccent, other.scanAccent, t)!,
      onScanAccent: Color.lerp(onScanAccent, other.onScanAccent, t)!,
      cardSurface: Color.lerp(cardSurface, other.cardSurface, t)!,
      glassSurface: Color.lerp(glassSurface, other.glassSurface, t)!,
      glassBorder: Color.lerp(glassBorder, other.glassBorder, t)!,
      success: Color.lerp(success, other.success, t)!,
      warning: Color.lerp(warning, other.warning, t)!,
      danger: Color.lerp(danger, other.danger, t)!,
      accentMerge: Color.lerp(accentMerge, other.accentMerge, t)!,
      accentSplit: Color.lerp(accentSplit, other.accentSplit, t)!,
      accentCompress: Color.lerp(accentCompress, other.accentCompress, t)!,
      accentReorder: Color.lerp(accentReorder, other.accentReorder, t)!,
      accentLock: Color.lerp(accentLock, other.accentLock, t)!,
      accentImport: Color.lerp(accentImport, other.accentImport, t)!,
      shimmerBase: Color.lerp(shimmerBase, other.shimmerBase, t)!,
      shimmerHighlight:
          Color.lerp(shimmerHighlight, other.shimmerHighlight, t)!,
    );
  }
}
