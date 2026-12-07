import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_symbols_icons/symbols.dart';

import '../../core/constants/app_constants.dart';
import '../../core/l10n/gen/app_localizations.dart';
import '../../core/theme/theme_provider.dart';
import '../ui_kit/ui_kit_preview_screen.dart';

class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final settings = ref.watch(themeSettingsProvider);
    final notifier = ref.read(themeSettingsProvider.notifier);

    return Scaffold(
      appBar: AppBar(title: const Text('Settings')),
      body: ListView(
        padding: const EdgeInsets.all(AppSpacing.lg),
        children: [
          SwitchListTile(
            title: Text(settings.themeMode == ThemeMode.dark ? l10n.darkMode : l10n.lightMode),
            subtitle: const Text('Switch between Paper Light & Ink Dark'),
            value: settings.themeMode == ThemeMode.dark,
            onChanged: (_) => notifier.toggleThemeMode(),
          ),
          ListTile(
            title: Text(l10n.languageLabel),
            subtitle: Text(settings.isBangla ? 'বাংলা (তুমি)' : 'English'),
            trailing: OutlinedButton(
              onPressed: notifier.toggleLanguage,
              child: Text(settings.isBangla ? 'EN' : 'বাংলা'),
            ),
          ),
          ListTile(
            title: const Text('Accent Palette'),
            subtitle: Text(
              settings.palette == AppPaletteId.electricLime
                  ? l10n.paletteElectricLime
                  : l10n.paletteCyberMint,
            ),
            trailing: SegmentedButton<AppPaletteId>(
              segments: const [
                ButtonSegment(value: AppPaletteId.electricLime, label: Text('Lime')),
                ButtonSegment(value: AppPaletteId.cyberMint, label: Text('Mint')),
              ],
              selected: {settings.palette},
              onSelectionChanged: (s) => notifier.setPalette(s.first),
            ),
          ),
          SwitchListTile(
            title: Text(l10n.liteMode),
            subtitle: const Text('Reduces shadows & animations for 2-4 GB RAM devices'),
            value: settings.liteMode,
            onChanged: (_) => notifier.toggleLiteMode(),
          ),
          SwitchListTile(
            title: const Text('Material You Dynamic Color (Android 12+)'),
            value: settings.useDynamicColor,
            onChanged: (_) => notifier.toggleDynamicColor(),
          ),
          const Divider(),
          ListTile(
            leading: const Icon(Symbols.palette_rounded),
            title: Text(l10n.uiKitTitle),
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute(builder: (_) => const UiKitPreviewScreen()),
            ),
          ),
          ListTile(
            leading: const Icon(Symbols.shield_lock_rounded),
            title: const Text('Privacy Policy'),
            subtitle: const Text('100% offline. No ads, no tracking, no login.'),
            onTap: () => showDialog<void>(
              context: context,
              builder: (ctx) => AlertDialog(
                title: const Text('Privacy Policy'),
                content: const Text(
                  'Kagoj processes every image and PDF locally on your device. No data leaves your phone.',
                ),
                actions: [
                  FilledButton(onPressed: () => Navigator.pop(ctx), child: const Text('OK')),
                ],
              ),
            ),
          ),
          ListTile(
            leading: const Icon(Symbols.gavel_rounded),
            title: const Text('Open Source & Syncfusion Licenses'),
            subtitle: const Text('MIT + Syncfusion Community License disclosures'),
            onTap: () => showLicensePage(
              context: context,
              applicationName: 'Kagoj',
              applicationVersion: '1.0.0',
            ),
          ),
        ],
      ),
    );
  }
}
