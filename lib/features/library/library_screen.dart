import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_symbols_icons/symbols.dart';

import '../../core/constants/app_constants.dart';
import '../../core/l10n/gen/app_localizations.dart';
import '../../core/models/pdf_document_record.dart';
import '../../core/theme/app_tokens.dart';
import '../../services/file_service.dart';
import '../../services/providers.dart';
import 'pdf_viewer_screen.dart';

class LibraryScreen extends ConsumerWidget {
  const LibraryScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final tokens = AppTokens.of(context);
    final state = ref.watch(libraryProvider);
    final notifier = ref.read(libraryProvider.notifier);

    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.recentDocs),
        actions: [
          IconButton(
            tooltip: state.isGridView ? 'List view' : 'Grid view',
            onPressed: notifier.toggleViewMode,
            icon: Icon(
              state.isGridView ? Symbols.view_list_rounded : Symbols.grid_view_rounded,
            ),
          ),
          PopupMenuButton<LibrarySortOrder>(
            icon: const Icon(Symbols.sort_rounded),
            onSelected: notifier.setSortOrder,
            itemBuilder: (_) => const [
              PopupMenuItem(value: LibrarySortOrder.newest, child: Text('Newest')),
              PopupMenuItem(value: LibrarySortOrder.largest, child: Text('Largest')),
              PopupMenuItem(value: LibrarySortOrder.nameAz, child: Text('Name A-Z')),
            ],
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(
              horizontal: AppSpacing.lg,
              vertical: AppSpacing.sm,
            ),
            child: TextField(
              onChanged: notifier.setQuery,
              decoration: InputDecoration(
                prefixIcon: const Icon(Symbols.search_rounded),
                hintText: 'Search PDFs...',
                filled: true,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(AppRadius.pill),
                ),
              ),
            ),
          ),
          Expanded(
            child: state.docs.isEmpty
                ? Center(
                    child: Padding(
                      padding: const EdgeInsets.all(AppSpacing.xl),
                      child: Text(
                        l10n.emptyLibrary,
                        textAlign: TextAlign.center,
                      ),
                    ),
                  )
                : state.isGridView
                    ? GridView.builder(
                        padding: const EdgeInsets.all(AppSpacing.lg),
                        gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                          crossAxisCount: 2,
                          mainAxisSpacing: AppSpacing.md,
                          crossAxisSpacing: AppSpacing.md,
                          childAspectRatio: 0.78,
                        ),
                        itemCount: state.docs.length,
                        itemBuilder: (context, index) => _DocTile(
                          doc: state.docs[index],
                          tokens: tokens,
                          isGrid: true,
                        ),
                      )
                    : ListView.separated(
                        padding: const EdgeInsets.all(AppSpacing.lg),
                        itemCount: state.docs.length,
                        separatorBuilder: (_, __) => const SizedBox(height: AppSpacing.sm),
                        itemBuilder: (context, index) => _DocTile(
                          doc: state.docs[index],
                          tokens: tokens,
                          isGrid: false,
                        ),
                      ),
          ),
        ],
      ),
    );
  }
}

class _DocTile extends ConsumerWidget {
  const _DocTile({
    required this.doc,
    required this.tokens,
    required this.isGrid,
  });

  final PdfDocumentRecord doc;
  final AppTokens tokens;
  final bool isGrid;

  void _openViewer(BuildContext context) {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => PdfViewerScreen(document: doc)),
    );
  }

  Future<void> _rename(BuildContext context, WidgetRef ref) async {
    final controller = TextEditingController(text: doc.title.replaceAll('.pdf', ''));
    final result = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Rename PDF'),
        content: TextField(controller: controller, autofocus: true),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, controller.text),
            child: const Text('Save'),
          ),
        ],
      ),
    );
    if (result != null) {
      await ref.read(libraryProvider.notifier).rename(doc, result);
    }
  }

  Future<void> _deleteWithUndo(BuildContext context, WidgetRef ref) async {
    final notifier = ref.read(libraryProvider.notifier);
    await notifier.softRemove(doc);
    if (!context.mounted) return;
    final messenger = ScaffoldMessenger.of(context);
    messenger.hideCurrentSnackBar();
    final ctrl = messenger.showSnackBar(
      SnackBar(
        content: Text('Deleted ${doc.title}'),
        action: SnackBarAction(
          label: 'Undo',
          onPressed: () => notifier.restore(doc),
        ),
      ),
    );
    final reason = await ctrl.closed;
    if (reason != SnackBarClosedReason.action) {
      await notifier.finalizeDelete(doc);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final thumb = doc.thumbnailPath != null && File(doc.thumbnailPath!).existsSync()
        ? Image.file(File(doc.thumbnailPath!), fit: BoxFit.cover)
        : Icon(Symbols.description_rounded, color: tokens.accentMerge, size: 28);

    if (isGrid) {
      return Card(
        child: InkWell(
          borderRadius: BorderRadius.circular(AppRadius.xl),
          onTap: () => _openViewer(context),
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(AppRadius.md),
                    child: Container(
                      width: double.infinity,
                      color: tokens.cardSurface,
                      child: thumb,
                    ),
                  ),
                ),
                const SizedBox(height: AppSpacing.sm),
                Text(doc.title, maxLines: 1, overflow: TextOverflow.ellipsis),
                Text(
                  '${doc.pageCount} pages · ${FileService.formatSize(doc.sizeBytes)}',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ],
            ),
          ),
        ),
      );
    }

    return Card(
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.md,
          vertical: AppSpacing.xs,
        ),
        leading: SizedBox(
          width: 48,
          height: 60,
          child: ClipRRect(
            borderRadius: BorderRadius.circular(AppRadius.sm),
            child: thumb,
          ),
        ),
        title: Text(doc.title, maxLines: 1, overflow: TextOverflow.ellipsis),
        subtitle: Text('${doc.pageCount} pages · ${FileService.formatSize(doc.sizeBytes)}'),
        onTap: () => _openViewer(context),
        trailing: PopupMenuButton<String>(
          onSelected: (action) {
            if (action == 'rename') _rename(context, ref);
            if (action == 'share') {
              ref.read(shareServiceProvider).sharePdf(
                    filePath: doc.filePath,
                    title: doc.title,
                  );
            }
            if (action == 'delete') _deleteWithUndo(context, ref);
          },
          itemBuilder: (_) => const [
            PopupMenuItem(value: 'rename', child: Text('Rename')),
            PopupMenuItem(value: 'share', child: Text('Share')),
            PopupMenuItem(value: 'delete', child: Text('Delete')),
          ],
        ),
      ),
    );
  }
}
