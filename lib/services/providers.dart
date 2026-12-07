import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';

import '../core/models/pdf_document_record.dart';
import 'database_service.dart';
import 'file_service.dart';
import 'ocr_service.dart';
import 'pdf_service.dart';
import 'permission_service.dart';
import 'share_service.dart';

final fileServiceProvider = Provider<FileService>((ref) => FileService());
final databaseServiceProvider = Provider<DatabaseService>((ref) => DatabaseService());
final pdfServiceProvider = Provider<PdfService>((ref) => PdfService());
final permissionServiceProvider = Provider<PermissionService>((ref) => PermissionService());
final shareServiceProvider = Provider<ShareService>((ref) => ShareService());
final ocrServiceProvider = Provider<OcrService>((ref) => StubOcrService());

final onboardingCompletedProvider = FutureProvider<bool>((ref) async {
  final prefs = await SharedPreferences.getInstance();
  return prefs.getBool('kagoj_onboarding_done') ?? false;
});

class LibraryState {
  const LibraryState({
    this.docs = const [],
    this.query = '',
    this.sortOrder = LibrarySortOrder.newest,
    this.isGridView = false,
    this.isLoading = true,
  });

  final List<PdfDocumentRecord> docs;
  final String query;
  final LibrarySortOrder sortOrder;
  final bool isGridView;
  final bool isLoading;

  LibraryState copyWith({
    List<PdfDocumentRecord>? docs,
    String? query,
    LibrarySortOrder? sortOrder,
    bool? isGridView,
    bool? isLoading,
  }) {
    return LibraryState(
      docs: docs ?? this.docs,
      query: query ?? this.query,
      sortOrder: sortOrder ?? this.sortOrder,
      isGridView: isGridView ?? this.isGridView,
      isLoading: isLoading ?? this.isLoading,
    );
  }
}

class LibraryNotifier extends Notifier<LibraryState> {
  static const _uuid = Uuid();

  @override
  LibraryState build() {
    Future.microtask(refresh);
    return const LibraryState();
  }

  Future<void> refresh() async {
    final db = ref.read(databaseServiceProvider);
    final items = await db.listDocuments(
      query: state.query,
      sort: state.sortOrder,
    );
    state = state.copyWith(docs: items, isLoading: false);
  }

  Future<void> setQuery(String query) async {
    state = state.copyWith(query: query);
    await refresh();
  }

  Future<void> setSortOrder(LibrarySortOrder order) async {
    state = state.copyWith(sortOrder: order);
    await refresh();
  }

  void toggleViewMode() {
    state = state.copyWith(isGridView: !state.isGridView);
  }

  Future<PdfDocumentRecord> registerPdf({
    required String title,
    required String filePath,
    required int pageCount,
    String? thumbnailPath,
    bool isLocked = false,
  }) async {
    final now = DateTime.now().millisecondsSinceEpoch;
    final size = await File(filePath).length();
    final record = PdfDocumentRecord(
      id: _uuid.v4(),
      title: title.toLowerCase().endsWith('.pdf') ? title : '$title.pdf',
      filePath: filePath,
      thumbnailPath: thumbnailPath,
      pageCount: pageCount,
      sizeBytes: size,
      createdAtMs: now,
      updatedAtMs: now,
      isLocked: isLocked,
    );
    await ref.read(databaseServiceProvider).upsert(record);
    await refresh();
    return record;
  }

  Future<void> rename(PdfDocumentRecord doc, String newTitle) async {
    final clean = newTitle.trim();
    if (clean.isEmpty) return;
    final formatted = clean.toLowerCase().endsWith('.pdf') ? clean : '$clean.pdf';
    final updated = doc.copyWith(
      title: formatted,
      updatedAtMs: DateTime.now().millisecondsSinceEpoch,
    );
    await ref.read(databaseServiceProvider).upsert(updated);
    await refresh();
  }

  Future<void> updateRecord(PdfDocumentRecord updated) async {
    await ref.read(databaseServiceProvider).upsert(updated);
    await refresh();
  }

  Future<void> softRemove(PdfDocumentRecord doc) async {
    await ref.read(databaseServiceProvider).deleteById(doc.id);
    await refresh();
  }

  Future<void> restore(PdfDocumentRecord doc) async {
    await ref.read(databaseServiceProvider).upsert(doc);
    await refresh();
  }

  Future<void> finalizeDelete(PdfDocumentRecord doc) async {
    final files = ref.read(fileServiceProvider);
    await files.safeDelete(doc.filePath);
    await files.safeDelete(doc.thumbnailPath);
  }
}

final libraryProvider = NotifierProvider<LibraryNotifier, LibraryState>(
  LibraryNotifier.new,
);
