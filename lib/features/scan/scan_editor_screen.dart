import 'dart:io';
import 'dart:typed_data';

import 'package:cunning_document_scanner/cunning_document_scanner.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_symbols_icons/symbols.dart';

import '../../core/constants/app_constants.dart';
import '../../core/models/pdf_document_record.dart';
import '../../core/theme/app_tokens.dart';
import '../../services/pdf_service.dart';
import '../../services/permission_service.dart';
import '../../services/providers.dart';
import 'crop_screen.dart';

class ScanEditorScreen extends ConsumerStatefulWidget {
  const ScanEditorScreen({super.key, this.initialImagePaths = const []});

  final List<String> initialImagePaths;

  @override
  ConsumerState<ScanEditorScreen> createState() => _ScanEditorScreenState();
}

class _ScanEditorScreenState extends ConsumerState<ScanEditorScreen> {
  final List<_EditablePage> _pages = [];
  int _activeIndex = 0;
  PdfQualityPreset _quality = PdfQualityPreset.medium;
  bool _compareOriginal = false;
  bool _isSaving = false;
  int _progressDone = 0;
  int _progressTotal = 0;
  final TextEditingController _nameController = TextEditingController(
    text: 'Kagoj_Scan_${DateTime.now().toIso8601String().substring(0, 10)}',
  );

  @override
  void initState() {
    super.initState();
    for (final path in widget.initialImagePaths) {
      _pages.add(_EditablePage(sourcePath: path));
    }
    if (_pages.isNotEmpty) {
      _renderPreview(0);
    }
  }

  @override
  void dispose() {
    _nameController.dispose();
    super.dispose();
  }

  Future<void> _scanWithCamera() async {
    final perms = ref.read(permissionServiceProvider);
    final outcome = await perms.requestCamera();
    if (outcome != PermissionOutcome.granted && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: const Text('Camera access is needed to scan documents.'),
          action: outcome == PermissionOutcome.permanentlyDenied
              ? SnackBarAction(
                  label: 'Settings',
                  onPressed: perms.openDeviceSettings,
                )
              : null,
        ),
      );
      return;
    }

    final scanned = await CunningDocumentScanner.getPictures();
    if (scanned == null || scanned.isEmpty) return;
    setState(() {
      for (final p in scanned) {
        _pages.add(_EditablePage(sourcePath: p));
      }
      _activeIndex = _pages.length - 1;
    });
    await _renderPreview(_activeIndex);
  }

  Future<void> _importFromGallery() async {
    final picked = await ImagePicker().pickMultiImage(imageQuality: 92);
    if (picked.isEmpty) return;
    setState(() {
      for (final x in picked) {
        _pages.add(_EditablePage(sourcePath: x.path));
      }
      _activeIndex = _pages.length - 1;
    });
    await _renderPreview(_activeIndex);
  }

  Future<void> _renderPreview(int index) async {
    if (index < 0 || index >= _pages.length) return;
    final page = _pages[index];
    final raw = await File(page.sourcePath).readAsBytes();
    final filtered = await PdfService.processImageBytesIsolate(
      sourceBytes: raw,
      filter: page.filter,
      brightness: page.brightness,
      contrast: page.contrast,
      rotationDegrees: page.rotation,
      maxWidth: 1100,
      jpegQuality: 80,
    );
    if (!mounted) return;
    setState(() {
      _pages[index] = page.copyWith(previewBytes: filtered);
    });
  }

  Future<void> _savePdf() async {
    if (_pages.isEmpty || _isSaving) return;
    setState(() {
      _isSaving = true;
      _progressDone = 0;
      _progressTotal = _pages.length;
    });

    try {
      final files = ref.read(fileServiceProvider);
      final pdfService = ref.read(pdfServiceProvider);
      final outputPath = await files.uniquePdfPath(_nameController.text);

      final specs = _pages
          .map(
            (p) => PageFilterSpec(
              imagePath: p.sourcePath,
              filter: p.filter,
              brightness: p.brightness,
              contrast: p.contrast,
              rotationDegrees: p.rotation,
            ),
          )
          .toList();

      final count = await pdfService.buildA4PdfFromPages(
        pages: specs,
        outputPath: outputPath,
        quality: _quality,
        onProgress: (done, total) {
          if (mounted) {
            setState(() {
              _progressDone = done;
              _progressTotal = total;
            });
          }
        },
      );

      String? thumbPath;
      if (_pages.first.previewBytes != null) {
        final thumbDir = await files.getThumbsRoot();
        thumbPath = '${thumbDir.path}/${DateTime.now().millisecondsSinceEpoch}.jpg';
        await File(thumbPath).writeAsBytes(_pages.first.previewBytes!, flush: true);
      }

      final record = await ref.read(libraryProvider.notifier).registerPdf(
            title: _nameController.text,
            filePath: outputPath,
            pageCount: count,
            thumbnailPath: thumbPath,
          );

      if (mounted) {
        Navigator.of(context).pop(record);
      }
    } finally {
      if (mounted) setState(() => _isSaving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tokens = AppTokens.of(context);
    final active = _pages.isNotEmpty ? _pages[_activeIndex] : null;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Scan & Edit'),
        actions: [
          IconButton(
            tooltip: 'Scan with camera',
            onPressed: _scanWithCamera,
            icon: const Icon(Symbols.photo_camera_rounded),
          ),
          IconButton(
            tooltip: 'Import gallery images',
            onPressed: _importFromGallery,
            icon: const Icon(Symbols.add_photo_alternate_rounded),
          ),
        ],
      ),
      body: Column(
        children: [
          if (_isSaving)
            LinearProgressIndicator(
              value: _progressTotal == 0 ? null : _progressDone / _progressTotal,
              color: tokens.scanAccent,
            ),
          Expanded(
            child: active == null
                ? Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        FilledButton.icon(
                          onPressed: _scanWithCamera,
                          icon: const Icon(Symbols.document_scanner_rounded),
                          label: const Text('Scan with Camera'),
                        ),
                        const SizedBox(height: AppSpacing.md),
                        OutlinedButton.icon(
                          onPressed: _importFromGallery,
                          icon: const Icon(Symbols.photo_library_rounded),
                          label: const Text('Import from Gallery'),
                        ),
                      ],
                    ),
                  )
                : GestureDetector(
                    onLongPressStart: (_) => setState(() => _compareOriginal = true),
                    onLongPressEnd: (_) => setState(() => _compareOriginal = false),
                    child: Center(
                      child: Padding(
                        padding: const EdgeInsets.all(AppSpacing.lg),
                        child: _compareOriginal || active.previewBytes == null
                            ? Image.file(File(active.sourcePath), fit: BoxFit.contain)
                            : Image.memory(active.previewBytes!, fit: BoxFit.contain),
                      ),
                    ),
                  ),
          ),
          if (active != null) ...[
            SizedBox(
              height: 74,
              child: ReorderableListView.builder(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg),
                itemCount: _pages.length,
                onReorder: (oldIdx, newIdx) {
                  setState(() {
                    if (newIdx > oldIdx) newIdx--;
                    final item = _pages.removeAt(oldIdx);
                    _pages.insert(newIdx, item);
                    _activeIndex = newIdx;
                  });
                },
                itemBuilder: (context, idx) {
                  final p = _pages[idx];
                  final selected = idx == _activeIndex;
                  return Container(
                    key: ValueKey('${p.sourcePath}_$idx'),
                    margin: const EdgeInsets.only(right: 8),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(AppRadius.sm),
                      border: Border.all(
                        color: selected ? tokens.scanAccent : Colors.transparent,
                        width: 2.5,
                      ),
                    ),
                    child: GestureDetector(
                      onTap: () {
                        setState(() => _activeIndex = idx);
                        _renderPreview(idx);
                      },
                      child: Stack(
                        children: [
                          ClipRRect(
                            borderRadius: BorderRadius.circular(10),
                            child: Image.file(
                              File(p.sourcePath),
                              width: 54,
                              height: 70,
                              fit: BoxFit.cover,
                            ),
                          ),
                          if (_pages.length > 1)
                            Positioned(
                              right: 0,
                              top: 0,
                              child: GestureDetector(
                                onTap: () {
                                  setState(() {
                                    _pages.removeAt(idx);
                                    _activeIndex = (_activeIndex).clamp(0, _pages.length - 1);
                                  });
                                },
                                child: const CircleAvatar(
                                  radius: 10,
                                  backgroundColor: Colors.black87,
                                  child: Icon(Icons.close, size: 12, color: Colors.white),
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                  );
                },
              ),
            ),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.lg,
                vertical: AppSpacing.sm,
              ),
              child: Row(
                children: [
                  for (final mode in ScanFilterMode.values)
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(
                        label: Text(switch (mode) {
                          ScanFilterMode.original => 'Original',
                          ScanFilterMode.colorEnhance => 'Color',
                          ScanFilterMode.grayscale => 'Grayscale',
                          ScanFilterMode.notesMode => 'Notes mode',
                        }),
                        selected: active.filter == mode,
                        onSelected: (_) {
                          setState(() => _pages[_activeIndex] = active.copyWith(filter: mode));
                          _renderPreview(_activeIndex);
                        },
                      ),
                    ),
                  IconButton(
                    tooltip: 'Rotate 90 degrees',
                    onPressed: () {
                      setState(
                        () => _pages[_activeIndex] =
                            active.copyWith(rotation: (active.rotation + 90) % 360),
                      );
                      _renderPreview(_activeIndex);
                    },
                    icon: const Icon(Symbols.rotate_right_rounded),
                  ),
                  IconButton(
                    tooltip: 'Manual re-crop',
                    onPressed: () async {
                      final croppedPath = await Navigator.of(context).push<String>(
                        MaterialPageRoute(
                          builder: (_) => CropScreen(imagePath: active.sourcePath),
                        ),
                      );
                      if (croppedPath != null) {
                        setState(
                          () => _pages[_activeIndex] = active.copyWith(sourcePath: croppedPath),
                        );
                        _renderPreview(_activeIndex);
                      }
                    },
                    icon: const Icon(Symbols.crop_rounded),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.lg,
                0,
                AppSpacing.lg,
                AppSpacing.lg,
              ),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _nameController,
                      decoration: const InputDecoration(
                        labelText: 'PDF name',
                        isDense: true,
                      ),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  DropdownButton<PdfQualityPreset>(
                    value: _quality,
                    onChanged: (q) {
                      if (q != null) setState(() => _quality = q);
                    },
                    items: const [
                      DropdownMenuItem(value: PdfQualityPreset.low, child: Text('Low')),
                      DropdownMenuItem(value: PdfQualityPreset.medium, child: Text('Med')),
                      DropdownMenuItem(value: PdfQualityPreset.high, child: Text('High')),
                    ],
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  FilledButton(
                    onPressed: _isSaving ? null : _savePdf,
                    child: const Text('Save PDF'),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _EditablePage {
  const _EditablePage({
    required this.sourcePath,
    this.filter = ScanFilterMode.notesMode,
    this.brightness = 0,
    this.contrast = 0,
    this.rotation = 0,
    this.previewBytes,
  });

  final String sourcePath;
  final ScanFilterMode filter;
  final int brightness;
  final int contrast;
  final int rotation;
  final Uint8List? previewBytes;

  _EditablePage copyWith({
    String? sourcePath,
    ScanFilterMode? filter,
    int? brightness,
    int? contrast,
    int? rotation,
    Uint8List? previewBytes,
  }) {
    return _EditablePage(
      sourcePath: sourcePath ?? this.sourcePath,
      filter: filter ?? this.filter,
      brightness: brightness ?? this.brightness,
      contrast: contrast ?? this.contrast,
      rotation: rotation ?? this.rotation,
      previewBytes: previewBytes ?? this.previewBytes,
    );
  }
}
