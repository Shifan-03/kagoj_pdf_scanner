import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import 'app_localizations_bn.dart';
import 'app_localizations_en.dart';

/// Generated-compatible AppLocalizations delegate.
/// Running `flutter gen-l10n` regenerates this directory directly from app_en.arb / app_bn.arb.
abstract class AppLocalizations {
  AppLocalizations(String locale) : localeName = locale;

  final String localeName;

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations)!;
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
    delegate,
    GlobalMaterialLocalizations.delegate,
    GlobalCupertinoLocalizations.delegate,
    GlobalWidgetsLocalizations.delegate,
  ];

  static const List<Locale> supportedLocales = <Locale>[
    Locale('en'),
    Locale('bn'),
  ];

  String get appName;
  String get appTagline;
  String get greetingMorning;
  String get greetingAfternoon;
  String get greetingNight;
  String get scanNow;
  String get scanSubtitle;
  String get importImages;
  String get toolMerge;
  String get toolSplit;
  String get toolCompress;
  String get toolReorder;
  String get toolLock;
  String get recentDocs;
  String get emptyLibrary;
  String get pdfReady;
  String get cameraPermissionTitle;
  String get cameraPermissionBody;
  String get openSettings;
  String get filterOriginal;
  String get filterColor;
  String get filterGrayscale;
  String get filterNotes;
  String get uiKitTitle;
  String get uiKitSubtitle;
  String get paletteElectricLime;
  String get paletteCyberMint;
  String get darkMode;
  String get lightMode;
  String get liteMode;
  String get languageLabel;
  String get sampleDocTitle;
  String get sampleDocMeta;
  String get compressSavedSample;
  String get primaryActionSample;
  String get secondaryActionSample;
  String get tertiaryActionSample;
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['bn', 'en'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  switch (locale.languageCode) {
    case 'bn':
      return AppLocalizationsBn();
    case 'en':
      return AppLocalizationsEn();
  }
  return AppLocalizationsEn();
}
