/// Future-ready offline OCR abstraction.
/// MVP intentionally omits OCR binaries to keep APK lightweight on 2-4 GB RAM devices.
/// Plug in `google_mlkit_text_recognition` (Latin) or `flutter_tesseract_ocr` (Bangla)
/// by implementing this interface.
abstract interface class OcrService {
  Future<String> extractTextFromImage(
    String imagePath, {
    String languageCode = 'en',
  });
}

class StubOcrService implements OcrService {
  @override
  Future<String> extractTextFromImage(
    String imagePath, {
    String languageCode = 'en',
  }) async {
    throw UnimplementedError(
      'Offline OCR plugin is not bundled in the lightweight MVP build.',
    );
  }
}
