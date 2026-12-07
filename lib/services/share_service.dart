import 'package:share_plus/share_plus.dart';

class ShareService {
  Future<void> sharePdf({
    required String filePath,
    required String title,
  }) async {
    await SharePlus.instance.share(
      ShareParams(
        files: [XFile(filePath, mimeType: 'application/pdf')],
        text: title,
      ),
    );
  }
}
