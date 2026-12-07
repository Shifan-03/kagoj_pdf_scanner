import 'package:flutter/foundation.dart';

enum ScanFilterMode { original, colorEnhance, grayscale, notesMode }

enum PdfQualityPreset { low, medium, high }

enum LibrarySortOrder { newest, largest, nameAz }

@immutable
class PdfDocumentRecord {
  const PdfDocumentRecord({
    required this.id,
    required this.title,
    required this.filePath,
    required this.thumbnailPath,
    required this.pageCount,
    required this.sizeBytes,
    required this.createdAtMs,
    required this.updatedAtMs,
    this.isLocked = false,
  });

  final String id;
  final String title;
  final String filePath;
  final String? thumbnailPath;
  final int pageCount;
  final int sizeBytes;
  final int createdAtMs;
  final int updatedAtMs;
  final bool isLocked;

  PdfDocumentRecord copyWith({
    String? title,
    String? filePath,
    String? thumbnailPath,
    int? pageCount,
    int? sizeBytes,
    int? updatedAtMs,
    bool? isLocked,
  }) {
    return PdfDocumentRecord(
      id: id,
      title: title ?? this.title,
      filePath: filePath ?? this.filePath,
      thumbnailPath: thumbnailPath ?? this.thumbnailPath,
      pageCount: pageCount ?? this.pageCount,
      sizeBytes: sizeBytes ?? this.sizeBytes,
      createdAtMs: createdAtMs,
      updatedAtMs: updatedAtMs ?? this.updatedAtMs,
      isLocked: isLocked ?? this.isLocked,
    );
  }

  Map<String, Object?> toMap() => {
        'id': id,
        'title': title,
        'file_path': filePath,
        'thumbnail_path': thumbnailPath,
        'page_count': pageCount,
        'size_bytes': sizeBytes,
        'created_at_ms': createdAtMs,
        'updated_at_ms': updatedAtMs,
        'is_locked': isLocked ? 1 : 0,
      };

  factory PdfDocumentRecord.fromMap(Map<String, Object?> map) {
    return PdfDocumentRecord(
      id: map['id']! as String,
      title: map['title']! as String,
      filePath: map['file_path']! as String,
      thumbnailPath: map['thumbnail_path'] as String?,
      pageCount: map['page_count']! as int,
      sizeBytes: map['size_bytes']! as int,
      createdAtMs: map['created_at_ms']! as int,
      updatedAtMs: map['updated_at_ms']! as int,
      isLocked: (map['is_locked'] as int? ?? 0) == 1,
    );
  }
}
