import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_symbols_icons/symbols.dart';

import '../../core/constants/app_constants.dart';
import '../../core/l10n/gen/app_localizations.dart';
import '../../core/theme/app_tokens.dart';
import '../../core/theme/theme_provider.dart';
import '../../core/widgets/bento_tool_card.dart';
import '../../core/widgets/glow_scan_button.dart';
import '../../services/file_service.dart';
import '../../services/providers.dart';
import '../library/library_screen.dart';
import '../library/pdf_viewer_screen.dart';
import '../pdf_tools/pdf_tools_screen.dart';
import '../scan/scan_editor_screen.dart';
import '../settings/settings_screen.dart';

class HomeShell extends ConsumerStatefulWidget {
  const HomeShell({super.key});

  @override
  ConsumerState<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends ConsumerState<HomeShell> {
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    final tokens = AppTokens.of(context);
    final l10n = AppLocalizations.of(context);

    final screens = [
      _HomeDashboard(
        onOpenScan: _openScan,
        onOpenTools: (tool) => setState(() => _tab = 2),
        onOpenFiles: () => setState(() => _tab = 1),
      ),
      const LibraryScreen(),
      const PdfToolsScreen(),
      const SettingsScreen(),
    ];

    return Scaffold(
      body: screens[_tab],
      floatingActionButton: FloatingActionButton(
        backgroundColor: tokens.accentLock,
        foregroundColor: const Color(0xFF111111),
        onPressed: _openScan,
        tooltip: l10n.scanNow,
        child: const Icon(Symbols.document_scanner_rounded),
      ),
      floatingActionButtonLocation: FloatingActionButtonLocation.centerDocked,
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: const [
          NavigationDestination(icon: Icon(Symbols.home_rounded), label: 'Home'),
          NavigationDestination(icon: Icon(Symbols.folder_rounded), label: 'Files'),
          NavigationDestination(icon: Icon(Symbols.grid_view_rounded), label: 'Tools'),
          NavigationDestination(icon: Icon(Symbols.person_rounded), label: 'Settings'),
        ],
      ),
    );
  }

  Future<void> _openScan() async {
    await Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => const ScanEditorScreen()),
    );
  }
}

class _HomeDashboard extends ConsumerWidget {
  const _HomeDashboard({
    required this.onOpenScan,
    required this.onOpenTools,
    required this.onOpenFiles,
  });

  final VoidCallback onOpenScan;
  final void Function(PdfToolTab tab) onOpenTools;
  final VoidCallback onOpenFiles;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final tokens = AppTokens.of(context);
    final settings = ref.watch(themeSettingsProvider);
    final docs = ref.watch(libraryProvider).docs;

    return SafeArea(
      child: ListView(
        padding: const EdgeInsets.all(AppSpacing.lg),
        children: [
          Row(
            children: [
              Text(l10n.appName, style: Theme.of(context).textTheme.headlineMedium),
              const Spacer(),
              OutlinedButton(
                onPressed: ref.read(themeSettingsProvider.notifier).toggleLanguage,
                child: Text(settings.isBangla ? 'EN' : 'বাংলা'),
              ),
              const SizedBox(width: 8),
              IconButton(
                onPressed: ref.read(themeSettingsProvider.notifier).toggleThemeMode,
                icon: Icon(
                  settings.themeMode == ThemeMode.dark
                      ? Symbols.light_mode_rounded
                      : Symbols.dark_mode_rounded,
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.lg),
          Text(l10n.greetingAfternoon, style: Theme.of(context).textTheme.displaySmall),
          const SizedBox(height: AppSpacing.lg),
          GlowScanButton(
            label: l10n.scanNow,
            subtitle: l10n.scanSubtitle,
            icon: Symbols.document_scanner_rounded,
            liteMode: settings.liteMode,
            onPressed: onOpenScan,
          ),
          const SizedBox(height: AppSpacing.xl),
          GridView.count(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            crossAxisCount: 2,
            crossAxisSpacing: AppSpacing.md,
            mainAxisSpacing: AppSpacing.md,
            childAspectRatio: 1.45,
            children: [
              BentoToolCard(
                title: l10n.toolMerge,
                icon: Symbols.layers_rounded,
                accentColor: tokens.accentMerge,
                onTap: () => onOpenTools(PdfToolTab.merge),
              ),
              BentoToolCard(
                title: l10n.toolSplit,
                icon: Symbols.call_split_rounded,
                accentColor: tokens.accentSplit,
                onTap: () => onOpenTools(PdfToolTab.split),
              ),
              BentoToolCard(
                title: l10n.toolCompress,
                icon: Symbols.compress_rounded,
                accentColor: tokens.accentCompress,
                badge: '-85%',
                onTap: () => onOpenTools(PdfToolTab.compress),
              ),
              BentoToolCard(
                title: l10n.toolLock,
                icon: Symbols.lock_rounded,
                accentColor: tokens.accentLock,
                onTap: () => onOpenTools(PdfToolTab.lock),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.xl),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(l10n.recentDocs, style: Theme.of(context).textTheme.titleLarge),
              TextButton(onPressed: onOpenFiles, child: const Text('See all')),
            ],
          ),
          if (docs.isEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: AppSpacing.lg),
              child: Text(l10n.emptyLibrary),
            )
          else
            for (final doc in docs.take(3))
              Card(
                margin: const EdgeInsets.only(bottom: AppSpacing.sm),
                child: ListTile(
                  leading: const Icon(Symbols.description_rounded),
                  title: Text(doc.title),
                  subtitle: Text(
                    '${doc.pageCount} pages · ${FileService.formatSize(doc.sizeBytes)}',
                  ),
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => PdfViewerScreen(document: doc)),
                  ),
                ),
              ),
        ],
      ),
    );
  }
}
