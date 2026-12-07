import 'package:sqflite/sqflite.dart';

import '../core/models/pdf_document_record.dart';

class DatabaseService {
  Database? _db;

  Future<Database> _database() async {
    if (_db != null) return _db!;
    final dbPath = await getDatabasesPath();
    _db = await openDatabase(
      '$dbPath/kagoj_library.db',
      version: 1,
      onCreate: (db, version) async {
        await db.execute('''
          CREATE TABLE documents (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            file_path TEXT NOT NULL,
            thumbnail_path TEXT,
            page_count INTEGER NOT NULL,
            size_bytes INTEGER NOT NULL,
            created_at_ms INTEGER NOT NULL,
            updated_at_ms INTEGER NOT NULL,
            is_locked INTEGER NOT NULL DEFAULT 0
          )
        ''');
        await db.execute(
          'CREATE INDEX idx_documents_updated ON documents (updated_at_ms DESC)',
        );
      },
    );
    return _db!;
  }

  Future<List<PdfDocumentRecord>> listDocuments({
    String query = '',
    LibrarySortOrder sort = LibrarySortOrder.newest,
  }) async {
    final db = await _database();
    final orderBy = switch (sort) {
      LibrarySortOrder.newest => 'updated_at_ms DESC',
      LibrarySortOrder.largest => 'size_bytes DESC',
      LibrarySortOrder.nameAz => 'LOWER(title) ASC',
    };

    final trimmed = query.trim();
    final rows = trimmed.isEmpty
        ? await db.query('documents', orderBy: orderBy)
        : await db.query(
            'documents',
            where: 'LOWER(title) LIKE ?',
            whereArgs: ['%${trimmed.toLowerCase()}%'],
            orderBy: orderBy,
          );

    return rows.map(PdfDocumentRecord.fromMap).toList(growable: false);
  }

  Future<void> upsert(PdfDocumentRecord record) async {
    final db = await _database();
    await db.insert(
      'documents',
      record.toMap(),
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  Future<void> deleteById(String id) async {
    final db = await _database();
    await db.delete('documents', where: 'id = ?', whereArgs: [id]);
  }
}
