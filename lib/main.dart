import 'package:dynamic_color/dynamic_color.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/l10n/gen/app_localizations.dart';
import 'core/theme/app_theme.dart';
import 'core/theme/theme_provider.dart';
import 'features/home/home_shell.dart';
import 'features/onboarding/onboarding_screen.dart';
import 'services/providers.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const ProviderScope(child: KagojApp()));
}

class KagojApp extends ConsumerWidget {
  const KagojApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final settings = ref.watch(themeSettingsProvider);
    final onboardingAsync = ref.watch(onboardingCompletedProvider);

    return DynamicColorBuilder(
      builder: (ColorScheme? lightDynamic, ColorScheme? darkDynamic) {
        final useDynamic = settings.useDynamicColor;
        return MaterialApp(
          debugShowCheckedModeBanner: false,
          onGenerateTitle: (ctx) => AppLocalizations.of(ctx).appName,
          locale: settings.locale,
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          themeMode: settings.themeMode,
          theme: AppTheme.build(
            palette: settings.palette,
            brightness: Brightness.light,
            isBangla: settings.isBangla,
            dynamicScheme: useDynamic ? lightDynamic : null,
          ),
          darkTheme: AppTheme.build(
            palette: settings.palette,
            brightness: Brightness.dark,
            isBangla: settings.isBangla,
            dynamicScheme: useDynamic ? darkDynamic : null,
          ),
          home: onboardingAsync.when(
            data: (done) => done ? const HomeShell() : const _OnboardingGate(),
            loading: () => const HomeShell(),
            error: (_, __) => const HomeShell(),
          ),
        );
      },
    );
  }
}

class _OnboardingGate extends ConsumerWidget {
  const _OnboardingGate();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return OnboardingScreen(
      onFinished: () => ref.invalidate(onboardingCompletedProvider),
    );
  }
}
