import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:kagoj/core/constants/app_constants.dart';
import 'package:kagoj/core/l10n/gen/app_localizations.dart';
import 'package:kagoj/core/theme/app_theme.dart';
import 'package:kagoj/core/theme/theme_provider.dart';
import 'package:kagoj/features/ui_kit/ui_kit_preview_screen.dart';

void main() {
  testWidgets('UI Kit Preview renders EN and switches to Bangla & Palette 2',
      (WidgetTester tester) async {
    await tester.pumpWidget(
      ProviderScope(
        child: Consumer(
          builder: (context, ref, _) {
            final settings = ref.watch(themeSettingsProvider);
            return MaterialApp(
              locale: settings.locale,
              localizationsDelegates: AppLocalizations.localizationsDelegates,
              supportedLocales: AppLocalizations.supportedLocales,
              themeMode: settings.themeMode,
              theme: AppTheme.build(
                palette: settings.palette,
                brightness: Brightness.light,
                isBangla: settings.isBangla,
              ),
              darkTheme: AppTheme.build(
                palette: settings.palette,
                brightness: Brightness.dark,
                isBangla: settings.isBangla,
              ),
              home: const UiKitPreviewScreen(),
            );
          },
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Kagoj'), findsOneWidget);
    expect(find.text('Scan Now'), findsOneWidget);
    expect(find.text('No ads. No login. No cap.'), findsOneWidget);

    await tester.tap(find.text('বাংলা / EN'));
    await tester.pumpAndSettle();

    expect(find.text('কাগজ'), findsOneWidget);
    expect(find.text('এখনই স্ক্যান করো'), findsOneWidget);

    await tester.tap(find.text('সাইবার মিন্ট + কোরাল'));
    await tester.pumpAndSettle();
  });
}
