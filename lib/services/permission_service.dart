import 'package:permission_handler/permission_handler.dart';

enum PermissionOutcome { granted, denied, permanentlyDenied }

class PermissionService {
  Future<PermissionOutcome> requestCamera() async {
    final status = await Permission.camera.request();
    if (status.isGranted) return PermissionOutcome.granted;
    if (status.isPermanentlyDenied || status.isRestricted) {
      return PermissionOutcome.permanentlyDenied;
    }
    return PermissionOutcome.denied;
  }

  Future<bool> openDeviceSettings() => openAppSettings();
}
