# Kagoj (কাগজ) — Free Student PDF Scanner & Toolkit

A free, ad-free, no-login, **100% offline/on-device** Gen Z PDF scanner built for students in Bangladesh (`minSdk 24`, optimized for 2–4 GB RAM Android phones, iOS-ready).

## Features
1. **Camera Scan + Auto Edge Crop** (`cunning_document_scanner` using Android ML Kit / iOS VisionKit)
2. **Gallery Image Import** (`image_picker`)
3. **Filters & Adjustments**: Original, Color Enhance, Grayscale, High-Contrast **Notes Mode**, Brightness & Contrast sliders, 90° Rotate, Manual Re-crop (`crop_your_image`), Long-Press Before/After Compare
4. **Multi-Page Strip**: Add, delete, and drag-to-reorder pages before export
5. **Memory-Safe A4 PDF Export**: Resizes images (`<= 1800 px`) one page at a time inside `Isolate.run()` with progress indicator
6. **Library (`sqflite`)**: Thumbnail, name, date, size, search, sort (`Newest`, `Largest`, `A-Z`), list/grid toggle, rename, delete with **Undo**, native `share_plus`, and pinch-zoom `pdfx` viewer
7. **5 PDF Tools (`syncfusion_flutter_pdf` in isolates)**: Merge, Split (range or single pages), Compress (Low/Medium/High with before/after size readout), Reorder & Delete Pages, and AES-128 Password Lock/Unlock
8. **Bilingual EN / বাংলা (`tumi` tone)** with **Space Grotesk** + **Hind Siliguri** bundled offline + **Paper Light / Ink Dark**, 2 switchable accent palettes, **Lite Mode**, and **Material You** toggle

## PDF Engine & License Choice
- **A4 Scan-to-PDF & Rendering:** `pdf` + `printing` (Apache-2.0) and `pdfx` (MIT) keep native footprints small and avoid AGPL dependencies (iText/MuPDF).
- **Merge, Split, Compress, Reorder, AES Lock/Unlock:** Uses `syncfusion_flutter_pdf` so vector text and original layouts are preserved instead of rasterizing PDF pages to heavy bitmaps. See `THIRD_PARTY_LICENSES.md` for **Syncfusion Community License** terms (free for individual devs & orgs < $1M revenue / <= 5 developers).
- **Local Storage:** Uses `sqflite` instead of `isar` to avoid bundling ~4–6 MB of native Isar C++ `.so` binaries.

## Local Setup (Flutter)
1. Bundle offline fonts inside `assets/fonts/` per `assets/fonts/README.md` (`SpaceGrotesk` + `HindSiliguri`).
2. Run:
   ```bash
   flutter pub get
   flutter gen-l10n
   flutter analyze
   flutter test
   ```
3. Run debug build:
   ```bash
   flutter run
   ```
4. Build small split-ABI release APKs:
   ```bash
   flutter build apk --release --split-per-abi
   # App Bundle for Google Play:
   flutter build appbundle --release
   ```

## Low-RAM (2–4 GB) QA Checklist
- [ ] Test 100-page scan/merge on a 2–3 GB RAM Android device (`arm64-v8a` / `armeabi-v7a`) without OOM crash.
- [ ] Verify Lite Mode disables blur/offset shadows cleanly.
- [ ] Confirm camera permission denial + permanently-denied Settings fallback works.
- [ ] Verify APK size per ABI (`app-armeabi-v7a-release.apk` / `app-arm64-v8a-release.apk`).
- [ ] Confirm zero internet permissions are requested in `AndroidManifest.xml` for core features.

## Distribution (Google Play & GitHub Releases)
- **GitHub Releases:** Upload `build/app/outputs/flutter-apk/app-arm64-v8a-release.apk` and `app-armeabi-v7a-release.apk` alongside SHA-256 checksums.
- **Google Play Console:** Upload `build/app/outputs/bundle/release/app-release.aab`, declare Privacy Policy ("100% offline, zero data collected"), and target Android 14+ (API 34+) with `minSdk 24`.

## Interactive Web Preview (AI Studio)
```bash
npm install
npm run lint
npm run build
npx tsx --test src/utils/imageFilters.test.ts src/utils/pdfEngine.test.ts
```
