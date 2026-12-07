# Third-Party Licenses & Notices

Kagoj is open-source under the MIT License (`LICENSE`). Below are the licenses for bundled packages used in the Flutter mobile build and web preview.

## Permissive Open-Source Packages (MIT / BSD / Apache-2.0 / ISC)
- `flutter_riverpod` (MIT)
- `sqflite` (MIT)
- `shared_preferences` (BSD-3-Clause)
- `path_provider` (BSD-3-Clause)
- `intl` (BSD-3-Clause)
- `uuid` (MIT)
- `cunning_document_scanner` (MIT)
- `image_picker` (Apache-2.0)
- `crop_your_image` (MIT)
- `image` (MIT)
- `flutter_image_compress` (MIT)
- `pdf` / `printing` (Apache-2.0)
- `pdfx` (MIT)
- `file_picker` (MIT)
- `share_plus` (BSD-3-Clause)
- `permission_handler` (MIT)
- `flutter_animate` (MIT)
- `lottie` (MIT)
- `dynamic_color` (Apache-2.0)
- `material_symbols_icons` (MIT)
- `device_info_plus` (BSD-3-Clause)
- Web preview: `pdf-lib` (MIT), `lucide-react` (ISC), `react` (MIT)

## Syncfusion Community License (`syncfusion_flutter_pdf`)
- Used strictly on-device for **vector-preserving Merge, Split, Compress, Reorder/Delete Pages, and AES-128 Password Protect/Unlock**.
- Under the **Syncfusion Community License**, it is free for individual developers and small organizations with **under $1M USD in annual gross revenue** and **5 or fewer developers**.
- No runtime network license check or telemetry is performed. Commercial organizations exceeding those thresholds must obtain a Syncfusion commercial license or replace `PdfService` merge/split calls with `pdfx` rasterization + `pdf` rebuild.
