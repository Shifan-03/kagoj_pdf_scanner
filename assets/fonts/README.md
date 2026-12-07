# Bundled Fonts (Offline, Zero Network Fetch)

Download only the exact 3 weights needed per family to keep APK size minimal:

1. **Space Grotesk** (Google Fonts / Fontsource)
   - `SpaceGrotesk-Regular.ttf` (400)
   - `SpaceGrotesk-Medium.ttf` (500)
   - `SpaceGrotesk-Bold.ttf` (700)

2. **Hind Siliguri** (Google Fonts)
   - `HindSiliguri-Regular.ttf` (400)
   - `HindSiliguri-SemiBold.ttf` (600)
   - `HindSiliguri-Bold.ttf` (700)

Place all `.ttf` files directly inside `assets/fonts/` before running `flutter build apk --split-per-abi`.
