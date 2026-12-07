import 'dart:io';

import 'package:path_provider/path_provider.dart';

/// Manages private app-scoped document, thumbnail, and temporary scan cache files.
/// Never requests broad external storage access.
class FileService {
  Future<Directory> getDocumentsRoot() async {
    final base = await getApplicationDocumentsDirectory();
    final dir = Directory('${base.path}/kagoj_pdfs');
    if (!await dir.exists()) {
      await dir.create(recursive: true);
    }
    return dir;
  }

  Future<Directory> getThumbsRoot() async {
    final base = await getApplicationDocumentsDirectory();
    final dir = Directory('${base.path}/kagoj_thumbs');
    if (!await dir.exists()) {
      await dir.create(recursive: true);
    }
    return dir;
  }

  String sanitizeFileName(String raw) {
    final cleaned = raw
        .trim()
        .replaceAll(RegExp(r'[\\/:*?"<>|]+'), '_')
        .replaceAll(RegExp(r'\s+'), '_');
    if (cleaned.isEmpty) return 'Kagoj_Scan';
    return cleaned.toLowerCase().endsWith('.pdf')
        ? cleaned.substring(0, cleaned.length - 4)
        : cleaned;
  }

  Future<String> uniquePdfPath(String baseName) async {
    final dir = await getDocumentsRoot();
    final clean = sanitizeFileName(baseName);
    var candidate = '${dir.path}/$clean.pdf';
    var counter = 1;
    while (await File(candidate).exists()) {
      candidate = '${dir.path}/${clean}_$counter.pdf';
      counter++;
    }
    return candidate;
  }

  Future<void> safeDelete(String? path) async {
    if (path == null || path.isEmpty) return;
    final f = File(path);
    if (await f.exists()) {
      await f.delete();
    }
  }

  static String formatSize(int bytes) {
    if (bytes <= 0) return '0 KB';
    final kb = bytes / 1024;
    if (kb < 1024) return '${kb.round()} KB';
    return '${(kb / 1024).toStringAsFixed(1)} MB';
  }
}
