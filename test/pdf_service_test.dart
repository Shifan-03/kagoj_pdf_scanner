import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:kagoj/core/models/pdf_document_record.dart';
import 'package:kagoj/services/file_service.dart';
import 'package:kagoj/services/pdf_service.dart';
import 'package:syncfusion_flutter_pdf/pdf.dart' as sf;

void main() {
  group('PdfService.parsePageRanges', () {
    test('parses valid ranges and deduplicates pages cleanly', () {
      expect(PdfService.parsePageRanges('1-3, 5, 2', 6), [0, 1, 2, 4]);
    });

    test('throws FormatException for invalid syntax or out-of-range', () {
      expect(() => PdfService.parsePageRanges('4-2', 5), throwsFormatException);
      expect(() => PdfService.parsePageRanges('0', 5), throwsFormatException);
      expect(() => PdfService.parsePageRanges('abc', 5), throwsFormatException);
    });
  });

  group('FileService helpers', () {
    test('sanitizeFileName strips unsafe path characters', () {
      final files = FileService();
      expect(files.sanitizeFileName('CSE 220/Notes?.pdf'), 'CSE_220_Notes_');
      expect(files.sanitizeFileName('   '), 'Kagoj_Scan');
    });

    test('formatSize formats KB and MB cleanly', () {
      expect(FileService.formatSize(512 * 1024), '512 KB');
      expect(FileService.formatSize(2 * 1024 * 1024), '2.0 MB');
    });
  });

  group('PdfService merge, split, compress', () {
    late Directory tempDir;

    setUp(() async {
      tempDir = await Directory.systemTemp.createTemp('kagoj_pdf_test_');
    });

    tearDown(() async {
      if (await tempDir.exists()) {
        await tempDir.delete(recursive: true);
      }
    });

    Future<String> createSamplePdf(String name, int pages) async {
      final doc = sf.PdfDocument();
      for (var i = 0; i < pages; i++) {
        doc.pages.add().graphics.drawString(
              'Sample page ${i + 1}',
              sf.PdfStandardFont(sf.PdfFontFamily.helvetica, 14),
            );
      }
      final file = File('${tempDir.path}/$name');
      await file.writeAsBytes(doc.saveSync(), flush: true);
      doc.dispose();
      return file.path;
    }

    test('merges, splits, and compresses sample PDFs accurately', () async {
      final service = PdfService();
      final a = await createSamplePdf('a.pdf', 2);
      final b = await createSamplePdf('b.pdf', 1);
      final mergedPath = '${tempDir.path}/merged.pdf';

      final mergedCount = await service.mergePdfs(
        inputPaths: [a, b],
        outputPath: mergedPath,
      );
      expect(mergedCount, 3);

      final splitOut = '${tempDir.path}/split_range.pdf';
      final splitFiles = await service.splitPdf(
        inputPath: mergedPath,
        outputPaths: [splitOut],
        singlePages: false,
        pageRange: '1-2',
      );
      expect(splitFiles.length, 1);

      final splitDoc = sf.PdfDocument(
        inputBytes: await File(splitOut).readAsBytes(),
      );
      expect(splitDoc.pages.count, 2);
      splitDoc.dispose();

      final compOut = '${tempDir.path}/compressed.pdf';
      final comp = await service.compressPdf(
        inputPath: mergedPath,
        outputPath: compOut,
        preset: PdfQualityPreset.low,
      );
      expect(comp.pageCount, 3);
      expect(await File(compOut).exists(), isTrue);
    });
  });
}
