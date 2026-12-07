import 'dart:io';
import 'dart:isolate';
import 'dart:typed_data';
import 'dart:ui' show Offset, Size;

import 'package:image/image.dart' as img;
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:syncfusion_flutter_pdf/pdf.dart' as sf;

import '../core/constants/app_constants.dart';
import '../core/models/pdf_document_record.dart';

class PageFilterSpec {
  const PageFilterSpec({
    required this.imagePath,
    this.filter = ScanFilterMode.notesMode,
    this.brightness = 0,
    this.contrast = 0,
    this.rotationDegrees = 0,
  });

  final String imagePath;
  final ScanFilterMode filter;
  final int brightness; // -40..40
  final int contrast; // -40..40
  final int rotationDegrees;
}

class CompressResult {
  const CompressResult({
    required this.outputPath,
    required this.beforeBytes,
    required this.afterBytes,
    required this.pageCount,
  });

  final String outputPath;
  final int beforeBytes;
  final int afterBytes;
  final int pageCount;

  int get savedPercent => beforeBytes > afterBytes
      ? (((beforeBytes - afterBytes) / beforeBytes) * 100).round()
      : 0;
}

/// Memory-safe on-device PDF & image processor.
/// Processes one page at a time inside [Isolate.run] to stay within low-RAM (2-4 GB) budgets.
class PdfService {
  static List<int> parsePageRanges(String input, int totalPages) {
    final trimmed = input.trim();
    if (trimmed.isEmpty) {
      throw const FormatException('Enter at least one page or range (e.g. 1-3, 5).');
    }
    if (totalPages < 1) {
      throw const FormatException('PDF contains no pages.');
    }

    final result = <int>[];
    final seen = <int>{};
    for (final rawToken in trimmed.split(',')) {
      final token = rawToken.trim();
      if (token.isEmpty) continue;

      if (RegExp(r'^\d+$').hasMatch(token)) {
        final page = int.parse(token);
        if (page < 1 || page > totalPages) {
          throw FormatException('Page $page is out of range (1-$totalPages).');
        }
        if (seen.add(page - 1)) result.add(page - 1);
      } else if (RegExp(r'^\d+\s*-\s*\d+$').hasMatch(token)) {
        final parts = token.split('-').map((e) => int.parse(e.trim())).toList();
        final start = parts[0];
        final end = parts[1];
        if (start < 1 || end > totalPages || start > end) {
          throw FormatException('Invalid range "$token" for $totalPages pages.');
        }
        for (var p = start; p <= end; p++) {
          if (seen.add(p - 1)) result.add(p - 1);
        }
      } else {
        throw FormatException('Invalid syntax "$token". Use format like 1-3, 5.');
      }
    }
    if (result.isEmpty) {
      throw const FormatException('No pages selected.');
    }
    return result;
  }

  static int _jpegQualityFor(PdfQualityPreset preset) => switch (preset) {
        PdfQualityPreset.low => 48,
        PdfQualityPreset.medium => 74,
        PdfQualityPreset.high => 90,
      };

  static int _maxWidthFor(PdfQualityPreset preset) => switch (preset) {
        PdfQualityPreset.low => 1024,
        PdfQualityPreset.medium => 1560,
        PdfQualityPreset.high => AppLimits.maxScanWidthPx,
      };

  /// Applies filter, brightness/contrast, rotation, and max-width cap in a background isolate.
  static Future<Uint8List> processImageBytesIsolate({
    required Uint8List sourceBytes,
    required ScanFilterMode filter,
    required int brightness,
    required int contrast,
    required int rotationDegrees,
    int maxWidth = AppLimits.maxScanWidthPx,
    int jpegQuality = 82,
  }) {
    return Isolate.run(() {
      var decoded = img.decodeImage(sourceBytes);
      if (decoded == null) {
        throw StateError('Unsupported or corrupt image file.');
      }

      if (rotationDegrees % 360 != 0) {
        decoded = img.copyRotate(decoded, angle: rotationDegrees % 360);
      }

      if (decoded.width > maxWidth) {
        decoded = img.copyResize(decoded, width: maxWidth);
      }

      switch (filter) {
        case ScanFilterMode.original:
          break;
        case ScanFilterMode.colorEnhance:
          decoded = img.adjustColor(
            decoded,
            contrast: 1.18,
            saturation: 1.25,
            brightness: 1.04,
          );
          break;
        case ScanFilterMode.grayscale:
          decoded = img.grayscale(decoded);
          break;
        case ScanFilterMode.notesMode:
          decoded = img.grayscale(decoded);
          decoded = img.adjustColor(
            decoded,
            contrast: 1.55,
            brightness: 1.1,
          );
          break;
      }

      if (brightness != 0 || contrast != 0) {
        decoded = img.adjustColor(
          decoded,
          brightness: 1.0 + (brightness / 100.0),
          contrast: 1.0 + (contrast / 80.0),
        );
      }

      return Uint8List.fromList(img.encodeJpg(decoded, quality: jpegQuality));
    });
  }

  /// Creates an A4 PDF from scanned page specs, processing one page at a time to keep RAM low.
  Future<int> buildA4PdfFromPages({
    required List<PageFilterSpec> pages,
    required String outputPath,
    required PdfQualityPreset quality,
    void Function(int completed, int total)? onProgress,
  }) async {
    final doc = pw.Document(title: 'Kagoj Scan', creator: 'Kagoj');
    final maxW = _maxWidthFor(quality);
    final jpgQ = _jpegQualityFor(quality);

    for (var i = 0; i < pages.length; i++) {
      final spec = pages[i];
      final raw = await File(spec.imagePath).readAsBytes();
      final processed = await processImageBytesIsolate(
        sourceBytes: raw,
        filter: spec.filter,
        brightness: spec.brightness,
        contrast: spec.contrast,
        rotationDegrees: spec.rotationDegrees,
        maxWidth: maxW,
        jpegQuality: jpgQ,
      );

      final memImage = pw.MemoryImage(processed);
      doc.addPage(
        pw.Page(
          pageFormat: PdfPageFormat.a4,
          margin: const pw.EdgeInsets.all(14),
          build: (_) => pw.Center(
            child: pw.Image(memImage, fit: pw.BoxFit.contain),
          ),
        ),
      );
      onProgress?.(i + 1, pages.length);
    }

    final pdfBytes = await doc.save();
    await File(outputPath).writeAsBytes(pdfBytes, flush: true);
    return pages.length;
  }

  /// Merges multiple existing PDFs preserving vector fidelity via Syncfusion PDF in an isolate.
  Future<int> mergePdfs({
    required List<String> inputPaths,
    required String outputPath,
  }) {
    return Isolate.run(() {
      if (inputPaths.length < 2) {
        throw ArgumentError('Select at least 2 PDF files to merge.');
      }
      final outDoc = sf.PdfDocument();
      outDoc.pageSettings.margins.all = 0;
      var totalPages = 0;

      for (final path in inputPaths) {
        final bytes = File(path).readAsBytesSync();
        final src = sf.PdfDocument(inputBytes: bytes);
        for (var i = 0; i < src.pages.count; i++) {
          final template = src.pages[i].createTemplate();
          outDoc.pageSettings.size = Size(template.size.width, template.size.height);
          final outPage = outDoc.pages.add();
          outPage.graphics.drawPdfTemplate(template, Offset.zero);
          totalPages++;
        }
        src.dispose();
      }

      final saved = outDoc.saveSync();
      outDoc.dispose();
      File(outputPath).writeAsBytesSync(saved, flush: true);
      return totalPages;
    });
  }

  /// Splits a PDF by explicit page range OR into single-page PDFs.
  Future<List<String>> splitPdf({
    required String inputPath,
    required List<String> outputPaths,
    required bool singlePages,
    String? pageRange,
  }) {
    return Isolate.run(() {
      final bytes = File(inputPath).readAsBytesSync();
      final src = sf.PdfDocument(inputBytes: bytes);
      final total = src.pages.count;
      final created = <String>[];

      if (singlePages) {
        for (var i = 0; i < total; i++) {
          final out = sf.PdfDocument();
          out.pageSettings.margins.all = 0;
          final tpl = src.pages[i].createTemplate();
          out.pageSettings.size = Size(tpl.size.width, tpl.size.height);
          out.pages.add().graphics.drawPdfTemplate(tpl, Offset.zero);
          final target = outputPaths[i];
          File(target).writeAsBytesSync(out.saveSync(), flush: true);
          out.dispose();
          created.add(target);
        }
      } else {
        final indices = parsePageRanges(pageRange ?? '', total);
        final out = sf.PdfDocument();
        out.pageSettings.margins.all = 0;
        for (final idx in indices) {
          final tpl = src.pages[idx].createTemplate();
          out.pageSettings.size = Size(tpl.size.width, tpl.size.height);
          out.pages.add().graphics.drawPdfTemplate(tpl, Offset.zero);
        }
        final target = outputPaths.first;
        File(target).writeAsBytesSync(out.saveSync(), flush: true);
        out.dispose();
        created.add(target);
      }

      src.dispose();
      return created;
    });
  }

  /// Compresses an existing PDF using Syncfusion compression levels inside an isolate.
  Future<CompressResult> compressPdf({
    required String inputPath,
    required String outputPath,
    required PdfQualityPreset preset,
  }) {
    return Isolate.run(() {
      final raw = File(inputPath).readAsBytesSync();
      final doc = sf.PdfDocument(inputBytes: raw);
      doc.compressionLevel = switch (preset) {
        PdfQualityPreset.low => sf.PdfCompressionLevel.best,
        PdfQualityPreset.medium => sf.PdfCompressionLevel.normal,
        PdfQualityPreset.high => sf.PdfCompressionLevel.belowNormal,
      };
      final pageCount = doc.pages.count;
      final compressed = doc.saveSync();
      doc.dispose();
      File(outputPath).writeAsBytesSync(compressed, flush: true);
      return CompressResult(
        outputPath: outputPath,
        beforeBytes: raw.length,
        afterBytes: compressed.length,
        pageCount: pageCount,
      );
    });
  }

  /// Reorders and/or removes pages from an existing PDF.
  Future<int> reorderAndDeletePages({
    required String inputPath,
    required String outputPath,
    required List<int> keepIndices,
  }) {
    return Isolate.run(() {
      if (keepIndices.isEmpty) {
        throw ArgumentError('Keep at least one page.');
      }
      final raw = File(inputPath).readAsBytesSync();
      final src = sf.PdfDocument(inputBytes: raw);
      final out = sf.PdfDocument();
      out.pageSettings.margins.all = 0;

      for (final idx in keepIndices) {
        final tpl = src.pages[idx].createTemplate();
        out.pageSettings.size = Size(tpl.size.width, tpl.size.height);
        out.pages.add().graphics.drawPdfTemplate(tpl, Offset.zero);
      }

      final saved = out.saveSync();
      out.dispose();
      src.dispose();
      File(outputPath).writeAsBytesSync(saved, flush: true);
      return keepIndices.length;
    });
  }

  /// Locks a PDF with AES-128 password protection.
  Future<void> lockPdf({
    required String inputPath,
    required String outputPath,
    required String password,
  }) {
    return Isolate.run(() {
      if (password.length < 4) {
        throw ArgumentError('Password must be at least 4 characters.');
      }
      final raw = File(inputPath).readAsBytesSync();
      final doc = sf.PdfDocument(inputBytes: raw);
      doc.security.userPassword = password;
      doc.security.ownerPassword = password;
      doc.security.algorithm = sf.PdfEncryptionAlgorithm.aesx128Bit;
      File(outputPath).writeAsBytesSync(doc.saveSync(), flush: true);
      doc.dispose();
    });
  }

  /// Unlocks a password-protected PDF cleanly.
  Future<void> unlockPdf({
    required String inputPath,
    required String outputPath,
    required String password,
  }) {
    return Isolate.run(() {
      final raw = File(inputPath).readAsBytesSync();
      final doc = sf.PdfDocument(inputBytes: raw, password: password);
      doc.security.userPassword = '';
      doc.security.ownerPassword = '';
      File(outputPath).writeAsBytesSync(doc.saveSync(), flush: true);
      doc.dispose();
    });
  }
}
