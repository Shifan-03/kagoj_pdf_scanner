import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_symbols_icons/symbols.dart';

import '../../core/constants/app_constants.dart';
import '../../core/l10n/gen/app_localizations.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/theme_provider.dart';
import '../../core/widgets/bento_tool_card.dart';
import '../../core/widgets/glow_scan_button.dart';
import '../../core/widgets/shimmer_box.dart';

/// Interactive Design System & UI Kit screen for visual sign-off before building feature flows.
class UiKitPreviewScreen extends ConsumerStatefulWidget {
  const UiKitPreviewScreen({super.key});

  @override
  ConsumerState<UiKitPreviewScreen> createState() =>
      _UiKitPreviewScreenState();
}

class _UiKitPreviewScreenState extends ConsumerState<UiKitPreviewScreen> {
  int _selectedFilterIndex = 3; // Default preview: "Notes mode"

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final settings = ref.watch(themeSettingsProvider);
    final notifier = ref.read(themeSettingsProvider.notifier);
    final scheme = Theme.of(context).colorScheme;
    final tokens = AppTokens.of(context);
    final textTheme = Theme.of(context).textTheme;
    final isDark = Theme.of(context).brightness == Brightness.dark;

    final filters = [
      l10n.filterOriginal,
      l10n.filterColor,
      l10n.filterGrayscale,
      l10n.filterNotes,
    ];

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(l10n.appName, style: textTheme.titleLarge),
            Text(l10n.uiKitTitle, style: textTheme.labelSmall),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () {
              HapticFeedback.selectionClick();
              notifier.toggleLanguage();
            },
            style: TextButton.styleFrom(
              minimumSize: const Size(48, 48),
            ),
            child: Text(l10n.languageLabel),
          ),
          IconButton(
            tooltip: isDark ? l10n.lightMode : l10n.darkMode,
            iconSize: 22,
            onPressed: () {
              HapticFeedback.selectionClick();
              notifier.toggleThemeMode();
            },
            icon: Icon(
              isDark ? Symbols.light_mode_rounded : Symbols.dark_mode_rounded,
            ),
          ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.lg,
            AppSpacing.md,
            AppSpacing.lg,
            AppSpacing.xxl,
          ),
          children: [
            // Controls bar: Palette switcher & Lite mode
            Container(
              padding: const EdgeInsets.all(AppSpacing.md),
              decoration: BoxDecoration(
                color: tokens.cardSurface,
                borderRadius: BorderRadius.circular(AppRadius.xl),
                border: Border.all(color: scheme.outlineVariant),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(l10n.uiKitSubtitle, style: textTheme.bodyMedium),
                  const SizedBox(height: AppSpacing.md),
                  Wrap(
                    spacing: AppSpacing.sm,
                    runSpacing: AppSpacing.sm,
                    children: [
                      ChoiceChip(
                        label: Text(l10n.paletteElectricLime),
                        selected:
                            settings.palette == AppPaletteId.electricLime,
                        onSelected: (_) =>
                            notifier.setPalette(AppPaletteId.electricLime),
                      ),
                      ChoiceChip(
                        label: Text(l10n.paletteCyberMint),
                        selected: settings.palette == AppPaletteId.cyberMint,
                        onSelected: (_) =>
                            notifier.setPalette(AppPaletteId.cyberMint),
                      ),
                      FilterChip(
                        label: Text(l10n.liteMode),
                        selected: settings.liteMode,
                        onSelected: (_) => notifier.toggleLiteMode(),
                      ),
                    ],
                  ),
                ],
              ),
            ),

            const SizedBox(height: AppSpacing.xl),

            // Hero Scan CTA
            _SectionLabel(title: 'Hero CTA', textTheme: textTheme),
            const SizedBox(height: AppSpacing.sm),
            GlowScanButton(
              label: l10n.scanNow,
              subtitle: l10n.scanSubtitle,
              icon: Symbols.document_scanner_rounded,
              liteMode: settings.liteMode,
              onPressed: () {
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(content: Text(l10n.pdfReady)),
                );
              },
            ),

            const SizedBox(height: AppSpacing.xl),

            // Color Palette & Tool Accents
            _SectionLabel(title: 'Color Tokens', textTheme: textTheme),
            const SizedBox(height: AppSpacing.sm),
            Wrap(
              spacing: AppSpacing.sm,
              runSpacing: AppSpacing.sm,
              children: [
                _SwatchChip('Primary', scheme.primary),
                _SwatchChip('Scan', tokens.scanAccent),
                _SwatchChip('Success', tokens.success),
                _SwatchChip('Warning', tokens.warning),
                _SwatchChip('Danger', tokens.danger),
                _SwatchChip('Merge', tokens.accentMerge),
                _SwatchChip('Split', tokens.accentSplit),
                _SwatchChip('Compress', tokens.accentCompress),
                _SwatchChip('Reorder', tokens.accentReorder),
                _SwatchChip('Lock', tokens.accentLock),
              ],
            ),

            const SizedBox(height: AppSpacing.xl),

            // Typography Specimen
            _SectionLabel(
              title: 'Typography (Plus Jakarta Sans + Hind Siliguri)',
              textTheme: textTheme,
            ),
            const SizedBox(height: AppSpacing.sm),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.lg),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(l10n.appTagline, style: textTheme.displaySmall),
                    const SizedBox(height: AppSpacing.sm),
                    Text(l10n.greetingAfternoon, style: textTheme.headlineMedium),
                    const SizedBox(height: AppSpacing.sm),
                    Text(
                      l10n.cameraPermissionBody,
                      style: textTheme.bodyLarge,
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    Text(
                      l10n.compressSavedSample,
                      style: textTheme.labelLarge?.copyWith(
                        color: tokens.success,
                      ),
                    ),
                  ],
                ),
              ),
            ),

            const SizedBox(height: AppSpacing.xl),

            // Buttons Hierarchy
            _SectionLabel(title: 'Buttons (48dp+ touch targets)', textTheme: textTheme),
            const SizedBox(height: AppSpacing.sm),
            Wrap(
              spacing: AppSpacing.md,
              runSpacing: AppSpacing.md,
              children: [
                FilledButton.icon(
                  onPressed: () {},
                  icon: const Icon(Symbols.picture_as_pdf_rounded, size: 20),
                  label: Text(l10n.primaryActionSample),
                ),
                FilledButton.tonalIcon(
                  onPressed: () {},
                  icon: const Icon(Symbols.add_a_photo_rounded, size: 20),
                  label: Text(l10n.secondaryActionSample),
                ),
                OutlinedButton.icon(
                  onPressed: () {},
                  icon: const Icon(Symbols.share_rounded, size: 20),
                  label: Text(l10n.tertiaryActionSample),
                ),
              ],
            ),

            const SizedBox(height: AppSpacing.xl),

            // Bento Grid Preview
            _SectionLabel(title: 'Bento Tool Grid', textTheme: textTheme),
            const SizedBox(height: AppSpacing.sm),
            GridView.count(
              crossAxisCount: 2,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              mainAxisSpacing: AppSpacing.md,
              crossAxisSpacing: AppSpacing.md,
              childAspectRatio: 1.35,
              children: [
                BentoToolCard(
                  title: l10n.toolMerge,
                  icon: Symbols.call_merge_rounded,
                  accentColor: tokens.accentMerge,
                  badge: 'PDF',
                  onTap: () {},
                ),
                BentoToolCard(
                  title: l10n.toolSplit,
                  icon: Symbols.call_split_rounded,
                  accentColor: tokens.accentSplit,
                  onTap: () {},
                ),
                BentoToolCard(
                  title: l10n.toolCompress,
                  icon: Symbols.compress_rounded,
                  accentColor: tokens.accentCompress,
                  badge: '-85%',
                  onTap: () {},
                ),
                BentoToolCard(
                  title: l10n.toolLock,
                  icon: Symbols.lock_rounded,
                  accentColor: tokens.accentLock,
                  onTap: () {},
                ),
              ],
            ),

            const SizedBox(height: AppSpacing.xl),

            // Filter Chips
            _SectionLabel(title: 'Scan Filter Chips', textTheme: textTheme),
            const SizedBox(height: AppSpacing.sm),
            Wrap(
              spacing: AppSpacing.sm,
              runSpacing: AppSpacing.sm,
              children: List.generate(filters.length, (i) {
                return ChoiceChip(
                  label: Text(filters[i]),
                  selected: _selectedFilterIndex == i,
                  onSelected: (_) {
                    HapticFeedback.selectionClick();
                    setState(() => _selectedFilterIndex = i);
                  },
                );
              }),
            ),

            const SizedBox(height: AppSpacing.xl),

            // Document Card + Shimmer Skeleton
            _SectionLabel(title: 'Document Card & Shimmer Loader', textTheme: textTheme),
            const SizedBox(height: AppSpacing.sm),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: Row(
                  children: [
                    Container(
                      width: 52,
                      height: 68,
                      decoration: BoxDecoration(
                        gradient: tokens.heroGradient,
                        borderRadius: BorderRadius.circular(AppRadius.md),
                      ),
                      child: const Icon(
                        Symbols.description_rounded,
                        color: Colors.white,
                      ),
                    ),
                    const SizedBox(width: AppSpacing.md),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            l10n.sampleDocTitle,
                            style: textTheme.titleMedium,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                          const SizedBox(height: AppSpacing.xs),
                          Text(l10n.sampleDocMeta, style: textTheme.bodyMedium),
                        ],
                      ),
                    ),
                    IconButton(
                      onPressed: () {},
                      icon: const Icon(Symbols.more_vert_rounded),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: Row(
                  children: [
                    ShimmerBox(
                      width: 52,
                      height: 68,
                      borderRadius: AppRadius.md,
                      liteMode: settings.liteMode,
                    ),
                    const SizedBox(width: AppSpacing.md),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          ShimmerBox(
                            width: 180,
                            height: 16,
                            liteMode: settings.liteMode,
                          ),
                          const SizedBox(height: AppSpacing.sm),
                          ShimmerBox(
                            width: 120,
                            height: 12,
                            liteMode: settings.liteMode,
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SectionLabel extends StatelessWidget {
  const _SectionLabel({required this.title, required this.textTheme});
  final String title;
  final TextTheme textTheme;

  @override
  Widget build(BuildContext context) {
    return Text(
      title.toUpperCase(),
      style: textTheme.labelSmall?.copyWith(letterSpacing: 0.9),
    );
  }
}

class _SwatchChip extends StatelessWidget {
  const _SwatchChip(this.label, this.color);
  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.md,
        vertical: AppSpacing.sm,
      ),
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surfaceContainer,
        borderRadius: BorderRadius.circular(AppRadius.md),
        border: Border.all(
          color: Theme.of(context).colorScheme.outlineVariant,
        ),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 16,
            height: 16,
            decoration: BoxDecoration(
              color: color,
              borderRadius: BorderRadius.circular(6),
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Text(label, style: Theme.of(context).textTheme.labelLarge),
        ],
      ),
    );
  }
}
