import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../constants/app_constants.dart';

@immutable
class ThemeSettingsState {
  const ThemeSettingsState({
    this.themeMode = ThemeMode.dark,
    this.palette = kDefaultPalette,
    this.useDynamicColor = false,
    this.liteMode = false,
    this.locale = const Locale('en'),
  });

  final ThemeMode themeMode;
  final AppPaletteId palette;
  final bool useDynamicColor;
  final bool liteMode;
  final Locale locale;

  bool get isBangla => locale.languageCode == 'bn';

  ThemeSettingsState copyWith({
    ThemeMode? themeMode,
    AppPaletteId? palette,
    bool? useDynamicColor,
    bool? liteMode,
    Locale? locale,
  }) {
    return ThemeSettingsState(
      themeMode: themeMode ?? this.themeMode,
      palette: palette ?? this.palette,
      useDynamicColor: useDynamicColor ?? this.useDynamicColor,
      liteMode: liteMode ?? this.liteMode,
      locale: locale ?? this.locale,
    );
  }
}

class ThemeSettingsNotifier extends Notifier<ThemeSettingsState> {
  @override
  ThemeSettingsState build() => const ThemeSettingsState();

  void toggleThemeMode() {
    state = state.copyWith(
      themeMode: state.themeMode == ThemeMode.dark
          ? ThemeMode.light
          : ThemeMode.dark,
    );
  }

  void setPalette(AppPaletteId palette) {
    state = state.copyWith(palette: palette);
  }

  void toggleLanguage() {
    state = state.copyWith(
      locale: state.isBangla ? const Locale('en') : const Locale('bn'),
    );
  }

  void toggleLiteMode() {
    state = state.copyWith(liteMode: !state.liteMode);
  }

  void toggleDynamicColor() {
    state = state.copyWith(useDynamicColor: !state.useDynamicColor);
  }
}

final themeSettingsProvider =
    NotifierProvider<ThemeSettingsNotifier, ThemeSettingsState>(
  ThemeSettingsNotifier.new,
);
