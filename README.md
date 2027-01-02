# IGNIS X — Toyota Belta Ultimate

Intelligence in Motion. A native Android dashboard for a car screen. No WebView, no paid services, no libraries.

**[Download IGNIS-X.apk](https://github.com/inshaal669-hash/Ignis-x/releases/latest/download/IGNIS-X.apk)** (Android 5.0 or newer)

**[Download IGNIS-X-lite.apk](https://github.com/inshaal669-hash/Ignis-x/releases/latest/download/IGNIS-X-lite.apk)** if Play Protect
blocks the full version. Lite has no notification access, so it cannot control other music apps or show Maps directions.

## Install on the car screen
1. Uninstall any older IGNIS X.
2. Open the download link in the screen's browser, or copy the APK over on a USB drive.
3. Open the file and allow installs from that app when Android asks.
4. In IGNIS X, press **Turn on GPS**. For music app controls, allow notification access on the Music screen.
Set things up while parked.

## What it does
Cockpit with GPS speed and trip, music controls, navigation shortcuts to your maps app, OBD-II readings
(needs an ELM327 Bluetooth adapter), installed apps, weather, connectivity, six colour presets and five speedometers.

## Limits
- Launcher: Settings → **Use as home screen**. Some car screens do not allow another home app. To undo it, turn the switch off.
- Every build has a new signing key, so uninstall the old version before updating.
- Tested on virtual Android 5.1 and 11 screens, not on a real car screen, GPS receiver or OBD adapter.

## Build
GitHub Actions → **Build APK** builds, runs every screen on emulators, then publishes the release.
The `web/` folder holds the earlier browser version (`python3 tools/serve.py`).
