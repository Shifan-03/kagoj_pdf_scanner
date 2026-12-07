import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_symbols_icons/symbols.dart';

import '../../core/constants/app_constants.dart';
import '../../core/models/pdf_document_record.dart';
import '../../core/theme/app_tokens.dart';
import '../../services/file_service.dart';
import '../../services/pdf_service.dart';
import '../../services/providers.dart';

enum PdfToolTab { merge, split, compress, reorder, lock }

class PdfToolsScreen extends ConsumerStatefulWidget {
  const PdfToolsScreen({super.key, this.initialTab = PdfToolTab.merge});

  final PdfToolTab initialTab;

  @override
  ConsumerState<PdfToolsScreen> createState() => _PdfToolsScreenState();
}

class _PdfToolsScreenState extends ConsumerState<PdfToolsScreen> {
  late PdfToolTab _tab = widget.initialTab;
  final Set<String> _mergeIds = {};
  String? _selectedDocId;
  bool _splitSingle = false;
  final TextEditingController _rangeController = TextEditingController(text: '1-2');
  PdfQualityPreset _compressPreset = PdfQualityPreset.low;
  CompressResult? _compressResult;
  final TextEditingController _pwController = TextEditingController();
  bool _busy = false;
  String? _statusMessage;

  @override
  void dispose() {
    _rangeController.dispose();
    _pwController.dispose();
    super.dispose();
  }

  Future<void> _pickExternalPdf() async {
    final res = await FilePicker.platform.pickFiles(
      type: FileType.custom,
      allowedExtensions: const ['pdf'],
    );
    final path = res?.files.single.path;
    if (path == null) return;
    final name = res!.files.single.name;
    final doc = await ref.read(libraryProvider.notifier).registerPdf(
          title: name,
          filePath: path,
          pageCount: 1,
        );
    setState(() => _selectedDocId = doc.id);
  }

  Future<void> _runMerge(List<PdfDocumentRecord> docs) async {
    final chosen = docs.where((d) => _mergeIds.contains(d.id)).toList();
    if (chosen.length < 2) {
      setState(() => _statusMessage = 'Select at least 2 PDFs to merge.');
      return;
    }
    setState(() {
      _busy = true;
      _statusMessage = null;
    });
    try {
      final outPath = await ref.read(fileServiceProvider).uniquePdfPath('Kagoj_Merged');
      final totalPages = await ref.read(pdfServiceProvider).mergePdfs(
            inputPaths: chosen.map((d) => d.filePath).toList(),
            outputPath: outPath,
          );
      await ref.read(libraryProvider.notifier).registerPdf(
            title: 'Kagoj_Merged.pdf',
            filePath: outPath,
            pageCount: totalPages,
          );
      setState(() => _statusMessage = 'Merged $totalPages pages cleanly!');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _runSplit(PdfDocumentRecord doc) async {
    setState(() {
      _busy = true;
      _statusMessage = null;
    });
    try {
      final files = ref.read(fileServiceProvider);
      final outputs = <String>[];
      if (_splitSingle) {
        for (var i = 0; i < doc.pageCount; i++) {
          outputs.add(await files.uniquePdfPath('${doc.title}_p${i + 1}'));
        }
      } else {
        outputs.add(await files.uniquePdfPath('${doc.title}_split'));
      }
      final created = await ref.read(pdfServiceProvider).splitPdf(
            inputPath: doc.filePath,
            outputPaths: outputs,
            singlePages: _splitSingle,
            pageRange: _rangeController.text,
          );
      for (final p in created) {
        await ref.read(libraryProvider.notifier).registerPdf(
              title: p.split('/').last,
              filePath: p,
              pageCount: _splitSingle ? 1 : 1,
            );
      }
      setState(() => _statusMessage = 'Created ${created.length} split PDF(s).');
    } catch (e) {
      setState(() => _statusMessage = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _runCompress(PdfDocumentRecord doc) async {
    setState(() {
      _busy = true;
      _statusMessage = null;
    });
    try {
      final outPath =
          await ref.read(fileServiceProvider).uniquePdfPath('${doc.title}_compressed');
      final res = await ref.read(pdfServiceProvider).compressPdf(
            inputPath: doc.filePath,
            outputPath: outPath,
            preset: _compressPreset,
          );
      await ref.read(libraryProvider.notifier).registerPdf(
            title: '${doc.title}_compressed.pdf',
            filePath: res.outputPath,
            pageCount: res.pageCount,
          );
      setState(() => _compressResult = res);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _runLockToggle(PdfDocumentRecord doc) async {
    setState(() {
      _busy = true;
      _statusMessage = null;
    });
    try {
      final files = ref.read(fileServiceProvider);
      final pdf = ref.read(pdfServiceProvider);
      final outPath = await files.uniquePdfPath(
        doc.isLocked ? '${doc.title}_unlocked' : '${doc.title}_locked',
      );
      if (doc.isLocked) {
        await pdf.unlockPdf(
          inputPath: doc.filePath,
          outputPath: outPath,
          password: _pwController.text,
        );
      } else {
        await pdf.lockPdf(
          inputPath: doc.filePath,
          outputPath: outPath,
          password: _pwController.text,
        );
      }
      await ref.read(libraryProvider.notifier).registerPdf(
            title: outPath.split('/').last,
            filePath: outPath,
            pageCount: doc.pageCount,
            isLocked: !doc.isLocked,
          );
      setState(
        () => _statusMessage = doc.isLocked ? 'Unlocked PDF saved!' : 'Locked PDF saved!',
      );
    } catch (e) {
      setState(() => _statusMessage = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tokens = AppTokens.of(context);
    final docs = ref.watch(libraryProvider).docs;
    final selectedDoc = docs.where((d) => d.id == _selectedDocId).firstOrNull ??
        (docs.isNotEmpty ? docs.first : null);

    return Scaffold(
      appBar: AppBar(
        title: const Text('PDF Tools'),
        actions: [
          IconButton(
            tooltip: 'Import external PDF',
            onPressed: _pickExternalPdf,
            icon: const Icon(Symbols.upload_file_rounded),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(AppSpacing.lg),
        children: [
          if (_busy) const LinearProgressIndicator(),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final tab in PdfToolTab.values)
                ChoiceChip(
                  label: Text(tab.name.toUpperCase()),
                  selected: _tab == tab,
                  onSelected: (_) => setState(() => _tab = tab),
                ),
            ],
          ),
          const SizedBox(height: AppSpacing.lg),
          if (docs.isEmpty)
            const Text('No PDFs in library yet. Scan or upload a PDF first.')
          else ...[
            if (_tab == PdfToolTab.merge) ...[
              for (final d in docs)
                CheckboxListTile(
                  value: _mergeIds.contains(d.id),
                  title: Text(d.title),
                  subtitle: Text('${d.pageCount} pages · ${FileService.formatSize(d.sizeBytes)}'),
                  onChanged: (v) {
                    setState(() {
                      if (v == true) {
                        _mergeIds.add(d.id);
                      } else {
                        _mergeIds.remove(d.id);
                      }
                    });
                  },
                ),
              const SizedBox(height: AppSpacing.md),
              FilledButton(
                onPressed: _busy ? null : () => _runMerge(docs),
                child: Text('Merge ${_mergeIds.length} PDFs'),
              ),
            ] else if (selectedDoc != null) ...[
              DropdownButtonFormField<String>(
                initialValue: selectedDoc.id,
                items: [
                  for (final d in docs)
                    DropdownMenuItem(value: d.id, child: Text(d.title)),
                ],
                onChanged: (v) => setState(() => _selectedDocId = v),
                decoration: const InputDecoration(labelText: 'Select PDF'),
              ),
              const SizedBox(height: AppSpacing.md),
              if (_tab == PdfToolTab.split) ...[
                SwitchListTile(
                  title: const Text('Split every page into single PDFs'),
                  value: _splitSingle,
                  onChanged: (v) => setState(() => _splitSingle = v),
                ),
                if (!_splitSingle)
                  TextField(
                    controller: _rangeController,
                    decoration: const InputDecoration(labelText: 'Page range (e.g. 1-3, 5)'),
                  ),
                const SizedBox(height: AppSpacing.md),
                FilledButton(
                  onPressed: _busy ? null : () => _runSplit(selectedDoc),
                  child: const Text('Split PDF'),
                ),
              ],
              if (_tab == PdfToolTab.compress) ...[
                SegmentedButton<PdfQualityPreset>(
                  segments: const [
                    ButtonSegment(value: PdfQualityPreset.low, label: Text('High')),
                    ButtonSegment(value: PdfQualityPreset.medium, label: Text('Medium')),
                    ButtonSegment(value: PdfQualityPreset.high, label: Text('Light')),
                  ],
                  selected: {_compressPreset},
                  onSelectionChanged: (s) => setState(() => _compressPreset = s.first),
                ),
                const SizedBox(height: AppSpacing.md),
                FilledButton(
                  onPressed: _busy ? null : () => _runCompress(selectedDoc),
                  child: const Text('Compress PDF'),
                ),
                if (_compressResult != null) ...[
                  const SizedBox(height: AppSpacing.md),
                  Card(
                    color: tokens.accentCompress,
                    child: Padding(
                      padding: const EdgeInsets.all(AppSpacing.lg),
                      child: Text(
                        '${FileService.formatSize(_compressResult!.beforeBytes)} -> '
                        '${FileService.formatSize(_compressResult!.afterBytes)} '
                        '(Saved ${_compressResult!.savedPercent}%)',
                        style: const TextStyle(
                          color: Color(0xFF111111),
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                ],
              ],
              if (_tab == PdfToolTab.reorder)
                ElevatedButton(
                  onPressed: _busy
                      ? null
                      : () async {
                          final outPath = await ref
                              .read(fileServiceProvider)
                              .uniquePdfPath('${selectedDoc.title}_reordered');
                          final reversed = List<int>.generate(
                            selectedDoc.pageCount,
                            (i) => selectedDoc.pageCount - 1 - i,
                          );
                          await ref.read(pdfServiceProvider).reorderAndDeletePages(
                                inputPath: selectedDoc.filePath,
                                outputPath: outPath,
                                keepIndices: reversed,
                              );
                          await ref.read(libraryProvider.notifier).registerPdf(
                                title: outPath.split('/').last,
                                filePath: outPath,
                                pageCount: reversed.length,
                              );
                          setState(() => _statusMessage = 'Saved reordered PDF.');
                        },
                  child: const Text('Reverse & Save Page Order'),
                ),
              if (_tab == PdfToolTab.lock) ...[
                TextField(
                  controller: _pwController,
                  obscureText: true,
                  decoration: InputDecoration(
                    labelText: selectedDoc.isLocked
                        ? 'Current password to unlock'
                        : 'New password (min 4 chars)',
                  ),
                ),
                const SizedBox(height: AppSpacing.md),
                FilledButton(
                  onPressed: _busy ? null : () => _runLockToggle(selectedDoc),
                  child: Text(selectedDoc.isLocked ? 'Unlock PDF' : 'Lock PDF'),
                ),
              ],
            ],
            if (_statusMessage != null) ...[
              const SizedBox(height: AppSpacing.md),
              Text(_statusMessage!, style: TextStyle(color: tokens.success)),
            ],
          ],
        ],
      ),
    );
  }
}
