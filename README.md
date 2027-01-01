# IGNIS X — Toyota Belta Ultimate

Intelligence in Motion. A car cockpit interface in plain HTML, CSS and JavaScript, with an Android wrapper.
No paid services, no frameworks, no runtime dependencies on the web side.

## Run it

**On a computer:** `python3 tools/serve.py`, then open http://localhost:8080.
You can also open `web/index.html` directly, but offline caching needs a server and some browsers block GPS for local files.

**On your phone, free (GitHub Pages):**
1. Create a GitHub repository and put this whole project in it (from a computer, or with a git app).
2. In the repository: Settings → Pages → Source: **GitHub Actions**.
3. Open the Actions tab, run **Publish web app**, and open the address it shows.
4. In Chrome: menu → **Add to Home screen**. Open it from the icon and turn the phone sideways.

GPS only works over HTTPS (or localhost). A plain `http://192.168…` address will show "No GPS".

## Build the Android app

**Without a computer:** in the same repository, open Actions → **Build APK** → Run workflow.
When it finishes, download `ignis-x-apk`, unzip it and install `app-debug.apk`
(Android will ask you to allow installs from your browser or file manager).

**With Android Studio (free):** Open → choose the `android` folder → wait for sync → press Run with your phone connected.

Each GitHub build is signed with a new debug key, so uninstall the old version before installing a new one.
For updates that keep your settings, create your own signing key in Android Studio (Build → Generate Signed APK) and keep it safe.

## First run in the car
1. Turn on GPS from the cockpit and allow location.
2. Settings → Keep screen on.
3. Android app: Connectivity → Open notification access (for Spotify/YouTube Music control and Maps guidance).
4. Mount the phone securely where it does not block the road view or an airbag. Set things up while parked.

## Test
`python3 tests/test_app.py screenshots` (needs Python Playwright with Chromium).

## Layout
    web/            the app: index.html, css/, js/ (one file per subsystem, js/screens/ one per screen)
    android/        Java wrapper; packages web/ directly
    tests/          browser tests (simulated GPS, weather and adapter live only here)
    tools/          local server, single-file preview builder
    docs/           features, limits, Android and OBD-II notes

After adding or renaming a file in `web/`, add it to the list in `web/sw.js`.
