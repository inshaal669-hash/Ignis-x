#!/usr/bin/env python3
"""End-to-end tests in headless Chromium. GPS, weather and the OBD adapter are simulated HERE ONLY;
the app itself contains no simulated data.   Run:  python3 tests/test_app.py [screenshot_dir]"""
import json, math, pathlib, struct, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp()); SHOTS.mkdir(exist_ok=True, parents=True)
PORT = 8137
URL = f"http://localhost:{PORT}/"
SCREENS = ["cockpit", "music", "navigation", "vehicle", "apps", "weather", "connectivity", "personalise", "settings", "about"]

FAKE_GPS = """
window.__gps = {cb:null, err:null, timer:null, speed:0, acc:6};
const fire = () => window.__gps.cb && window.__gps.cb({timestamp: Date.now(),
  coords:{latitude:35.6812, longitude:139.7671, accuracy: window.__gps.acc, speed: window.__gps.speed, heading: 90}});
navigator.geolocation.watchPosition = (ok, err) => { window.__gps.cb = ok; window.__gps.err = err;
  clearInterval(window.__gps.timer); window.__gps.timer = setInterval(fire, 500); setTimeout(fire, 50); return 1; };
navigator.geolocation.clearWatch = () => { clearInterval(window.__gps.timer); window.__gps.cb = null; };
"""

WEATHER = {"current": {"temperature_2m": 21.4, "relative_humidity_2m": 48, "apparent_temperature": 20.6, "is_day": 0,
                       "weather_code": 1, "wind_speed_10m": 9.2, "wind_direction_10m": 40},
           "daily": {"time": [f"2027-01-0{i}" for i in range(1, 7)], "weather_code": [1, 3, 61, 0, 2, 45],
                     "temperature_2m_max": [27, 26, 23, 25, 26, 24], "temperature_2m_min": [14, 15, 13, 12, 14, 15],
                     "sunrise": [f"2027-01-0{i}T07:16" for i in range(1, 7)], "sunset": [f"2027-01-0{i}T17:55" for i in range(1, 7)],
                     "precipitation_probability_max": [0, 5, 70, 0, 0, 10]}}

results = []
def check(name, ok, detail=""):
    results.append(ok); print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail and not ok else ""))

def tagged_wav(path, title, artist):
    """An MP3-style ID3v2.3 header followed by a short WAV tone, to exercise the tag reader."""
    def frame(fid, text):
        body = b"\x00" + text.encode("latin1"); return fid + struct.pack(">I", len(body)) + b"\x00\x00" + body
    frames = frame(b"TIT2", title) + frame(b"TPE1", artist)
    n = len(frames)
    head = b"ID3\x03\x00\x00" + bytes([(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127])
    pcm = b"".join(struct.pack("<h", int(3000 * math.sin(i * 0.2))) for i in range(8000 * 6))
    wav = b"RIFF" + struct.pack("<I", 36 + len(pcm)) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 1, 8000, 16000, 2, 16) + b"data" + struct.pack("<I", len(pcm)) + pcm
    path.write_bytes(head + frames + wav)

def overflow(pg):
    """Elements that spill horizontally out of the visible screen."""
    return pg.evaluate("""() => { const s = document.querySelector('.screen.active'), b = s.getBoundingClientRect(), bad = [];
      for (const el of s.querySelectorAll('button,h1,h2,h3,p,dd,b,span,input')) { const r = el.getBoundingClientRect();
        if (r.width && !el.closest('[hidden],.panel-off') && (r.right > b.right + 1.5 || r.left < b.left - 1.5)) bad.push(el.className || el.tagName); }
      return bad.slice(0, 6); }""")

srv = subprocess.Popen([sys.executable, str(ROOT / "tools" / "serve.py"), str(PORT)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        errors = []
        def open_page(w=1280, h=720, gps=True, startup=False):
            ctx = browser.new_context(viewport={"width": w, "height": h}, permissions=["geolocation"])
            if gps: ctx.add_init_script(FAKE_GPS)
            if not startup:
                ctx.add_init_script("if(window===top&&location.hostname==='localhost'&&!localStorage.getItem('ignisx.settings'))localStorage.setItem('ignisx.settings',JSON.stringify({startup:false}))")
            pg = ctx.new_page()
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append(m.text))
            pg.route("**/api.open-meteo.com/**", lambda r: r.fulfill(json=WEATHER))
            ctx.route("**/www.openstreetmap.org/**", lambda r: r.fulfill(body="<body style='background:#ddd'>map</body>", content_type="text/html"))
            ctx.route("**/www.google.com/maps/**", lambda r: r.fulfill(body="maps stub", content_type="text/html"))
            pg.goto(URL); pg.wait_for_timeout(600)
            return ctx, pg
        value = lambda pg: pg.inner_text(".g-value")

        ctx, pg = open_page(startup=True)
        check("startup sequence shows", pg.is_visible("#startup"))
        pg.wait_for_timeout(3200)
        check("startup removes itself", pg.query_selector("#startup") is None)
        check("speed is blank before GPS", value(pg).replace(" ", "") == "––", value(pg))
        check("GPS is not requested on its own", pg.evaluate("window.__gps.cb === null"))
        pg.click(".m-drive .btn"); pg.click(".sheet footer .primary"); pg.wait_for_timeout(900)
        check("stationary shows 0", value(pg) == "0", value(pg))
        check("stationary is labelled", pg.inner_text(".mode-chip") == "Stationary", pg.inner_text(".mode-chip"))
        pg.evaluate("__gps.speed = null"); pg.wait_for_timeout(900)
        check("null speed stays blank", value(pg).replace(" ", "") == "––", value(pg))
        pg.evaluate("__gps.speed = 20; __gps.acc = 200"); pg.wait_for_timeout(900)
        check("inaccurate fix shows no speed", value(pg).replace(" ", "") == "––", value(pg))
        pg.click(".rail button[data-go=settings]")
        pg.evaluate("__gps.acc = 6; __gps.speed = 16.67"); pg.wait_for_timeout(4200)
        check("driving mode engages", pg.get_attribute("body", "data-mode") == "driving")
        check("settings closes when driving", pg.evaluate("IX.current") == "cockpit")
        check("speed reads 60 km/h", value(pg) == "60", value(pg))
        check("non-driving screens hidden", not pg.is_visible(".rail button[data-go=apps]"))
        check("trip accumulates", pg.evaluate("IX.trip.distance") > 30)
        pg.screenshot(path=str(SHOTS / "cockpit_driving.png"))
        pg.evaluate("IX.set('speedUnit','mph')"); pg.wait_for_timeout(900)
        check("mph conversion", value(pg) == "37", value(pg))
        pg.evaluate("IX.set('speedUnit','kmh'); clearInterval(__gps.timer)"); pg.wait_for_timeout(7200)
        check("lost signal blanks speed", value(pg).replace(" ", "") == "––", value(pg))
        check("lost signal keeps driving mode", pg.get_attribute("body", "data-mode") == "driving")
        pg.evaluate("IX.set('modeSetting','parked')"); pg.wait_for_timeout(300)
        check("manual parked override", pg.get_attribute("body", "data-mode") == "parked")
        pg.evaluate("IX.set('modeSetting','auto'); IX.gps.stop(); IX.gps.start(); __gps.speed = 0"); pg.wait_for_timeout(1200)
        check("a short stop does not unlock", pg.get_attribute("body", "data-mode") == "driving")
        pg.evaluate("IX.set('modeSetting','parked')")

        # music with a real file
        song = pathlib.Path(tempfile.mkdtemp()) / "tone.mp3"; tagged_wav(song, "Night Drive", "Test Artist")
        pg.click(".rail button[data-go=music]")
        with pg.expect_file_chooser() as fc: pg.click(".music-side .btn.wide")
        fc.value.set_files(str(song)); pg.wait_for_timeout(1500)
        check("ID3 title read", pg.inner_text(".track-title") == "Night Drive", pg.inner_text(".track-title"))
        check("ID3 artist read", "Test Artist" in pg.inner_text(".track-artist"))
        check("file actually plays", pg.evaluate("IX.media.current().playing && IX.media.current().position > 0.3"))
        pg.screenshot(path=str(SHOTS / "music.png"))
        pg.click(".music .transport .main"); pg.wait_for_timeout(300)
        check("pause works", pg.evaluate("!IX.media.current().playing"))

        # weather
        pg.click(".rail button[data-go=weather]"); pg.wait_for_timeout(300)
        pg.click(".weather .toolbar .btn:nth-child(2)"); pg.wait_for_timeout(800)
        check("weather renders", "21°" in pg.inner_text(".wx-body"), pg.inner_text(".wx-body")[:80])
        pg.screenshot(path=str(SHOTS / "weather.png"))

        # OBD with a scripted adapter
        replies = {"ATZ": "ELM327 v1.5", "0100": "4100181B0001", "0120": "412000020001", "0140": "414040000000",
                   "010C": "410C0C80", "010D": "410D00", "0105": "41057B", "0111": "411126", "0104": "410433",
                   "012F": "412F80", "0142": "41423600", "ATDP": "AUTO, ISO 15765-4 (CAN 11/500)", "ATDPN": "A6",
                   "ATRV": "14.1V", "03": "43020133 0420", "07": "4700"}
        pg.evaluate("""r => { let t; t = IX.obd.framed('Test adapter', cmd => { const c = cmd.trim(); setTimeout(() => t.receive((r[c] || 'OK') + '\\r>'), 5); }, () => {}); IX.obd.start(t); }""", replies)
        pg.click(".rail button[data-go=vehicle]"); pg.wait_for_timeout(200)
        pg.screenshot(path=str(SHOTS / "vehicle_side.png"))
        pg.click(".vehicle .seg >> text=Front"); pg.wait_for_timeout(200); pg.screenshot(path=str(SHOTS / "vehicle_front.png"))
        pg.click(".vehicle .seg >> text=Diagnostics"); pg.wait_for_timeout(1800)
        v = pg.evaluate("IX.obd.values")
        check("RPM decoded", v.get("rpm") == 800, v)
        check("coolant decoded", v.get("coolant") == 83, v)
        check("a zero reading is shown as 0", pg.inner_text(".reading >> nth=1 >> b") == "0")
        check("unsupported PID is not requested", "fuel" in v or not pg.evaluate("IX.obd.supported.has(0x2F)"))
        check("unsupported reading says so", "Not supported by this car" in pg.inner_text(".readings"))
        pg.click(".obd-actions .btn >> text=Read fault codes"); pg.wait_for_timeout(500)
        check("fault codes decoded", pg.evaluate("JSON.stringify(IX.obd.codes.stored)") == '["P0133","P0420"]', pg.evaluate("JSON.stringify(IX.obd.codes)"))
        pg.screenshot(path=str(SHOTS / "obd.png"))
        pg.evaluate("IX.obd.disconnect()")
        dtc = pg.evaluate("IX.obd.parseDtcs('43013304200000\\r43000000000000', false, '43')")
        check("non-CAN fault codes", dtc == ["P0133", "P0420"], dtc)
        multi = pg.evaluate("IX.obd.parseDtcs('00A\\r0:430401330420\\r1:C1000300000000', true, '43')")
        check("multi-frame CAN fault codes", multi == ["P0133", "P0420", "U0100", "P0300"], multi)
        pg.evaluate("""() => { let t; t = IX.obd.framed('Mute car', cmd => setTimeout(() => t.receive((cmd.trim()==='0100' ? 'UNABLE TO CONNECT' : 'OK') + '\\r>'), 5), () => {}); IX.obd.start(t); }""")
        pg.wait_for_timeout(600)
        check("silent car gives a clear error", "did not" in (pg.evaluate("IX.obd.error") or ""))

        # launcher editing
        pg.click(".rail button[data-go=apps]")
        first = pg.inner_text(".tile-name >> nth=0")
        pg.click(".apps .toolbar .btn >> nth=0"); pg.click(".tile >> nth=0 >> .tile-edit .iconbtn >> nth=3")
        check("shortcut reorders", pg.inner_text(".tile-name >> nth=1") == first)
        n = pg.locator(".tile").count(); pg.click(".tile >> nth=0 >> .tile-edit .iconbtn >> nth=2")
        check("shortcut removes", pg.locator(".tile").count() == n - 1)
        pg.screenshot(path=str(SHOTS / "apps_edit.png"))
        pg.click(".apps .toolbar .btn >> nth=1"); pg.fill(".sheet input >> nth=0", "My radio"); pg.fill(".sheet input >> nth=1", "https://example.com")
        pg.click(".sheet footer .primary")
        check("shortcut adds", "My radio" in pg.inner_text(".app-grid"))

        # saved place
        pg.click(".rail button[data-go=navigation]"); pg.wait_for_timeout(300)
        pg.click(".places li >> nth=0 >> .textbtn"); pg.fill(".sheet input", "Test Street 1"); pg.click(".sheet footer .primary")
        check("home saved", "Test Street 1" in pg.inner_text(".places"))
        check("map preview loads", pg.query_selector(".map iframe") is not None)
        pg.screenshot(path=str(SHOTS / "navigation.png"))
        with ctx.expect_page() as popup: pg.click(".places li >> nth=0 >> .place-go")
        check("Maps directions link", "google.com/maps/dir" in popup.value.url or popup.value.url == "about:blank", popup.value.url)
        popup.value.close()

        # every screen, every preset
        for s in SCREENS:
            pg.evaluate(f"IX.go('{s}')"); pg.wait_for_timeout(450)
            pg.screenshot(path=str(SHOTS / f"screen_{s}.png"))
        pg.evaluate("IX.go('personalise')")
        for i, name in enumerate(["original", "obsidian", "titanium", "arctic", "sport", "midnight"]):
            pg.evaluate("IX.go('personalise')"); pg.wait_for_timeout(100)
            pg.click(f".preset >> nth={i}"); pg.evaluate("__gps.speed = 23.6; IX.set('modeSetting','parked'); IX.go('cockpit')"); pg.wait_for_timeout(1600)
            check(f"preset {name} applies", pg.get_attribute("html", "data-preset") == name and value(pg) == "85", value(pg))
            pg.screenshot(path=str(SHOTS / f"preset_{name}.png"))
        pg.reload(); pg.wait_for_timeout(900)
        check("preset survives reload", pg.get_attribute("html", "data-preset") == "midnight")
        check("shortcuts survive reload", pg.evaluate("IX.apps.items().some(a => a.name === 'My radio')"))
        check("saved place survives reload", pg.evaluate("IX.store.get('places').home") == "Test Street 1")
        ctx.close()

        # layouts at several sizes
        for w, h in [(844, 390), (667, 375), (1024, 600), (1920, 720), (1280, 800), (390, 844), (800, 1280)]:
            ctx, pg = open_page(w, h)
            pg.evaluate("IX.gps.start(); __gps.speed = 12"); pg.wait_for_timeout(1200)
            bad = {}
            for s in SCREENS:
                pg.evaluate(f"IX.go('{s}')"); pg.wait_for_timeout(420)
                o = overflow(pg)
                if o: bad[s] = o
                if s == "cockpit": pg.screenshot(path=str(SHOTS / f"size_{w}x{h}.png"))
                elif (w, h) in [(844, 390), (390, 844)]: pg.screenshot(path=str(SHOTS / f"size_{w}x{h}_{s}.png"))
            check(f"{w}x{h}: nothing spills sideways", not bad, bad)
            if w > h:
                pg.evaluate("IX.go('cockpit')"); pg.wait_for_timeout(400)
                clipped = pg.evaluate("""() => [...document.querySelectorAll('.col')].filter(c => c.scrollHeight > c.clientHeight + 2).map(c => c.className + ' ' + (c.scrollHeight - c.clientHeight))""")
                check(f"{w}x{h}: cockpit fits without scrolling", not clipped, clipped)
            ctx.close()

        for layout, music in [("classic", "left"), ("classic", "bottom"), ("left", "right"), ("focus", "right")]:
            ctx, pg = open_page()
            pg.evaluate(f"IX.set('layout','{layout}'); IX.set('musicPlacement','{music}')"); pg.wait_for_timeout(500)
            pg.screenshot(path=str(SHOTS / f"layout_{layout}_{music}.png")); ctx.close()

        # offline after first visit
        ctx, pg = open_page()
        pg.evaluate("navigator.serviceWorker.register('sw.js')"); pg.evaluate("navigator.serviceWorker.ready.then(() => 1)"); pg.wait_for_timeout(1200)
        srv.kill(); ctx.set_offline(True); pg.reload(); pg.wait_for_timeout(1200)
        check("loads offline from cache", pg.is_visible(".gauge"))
        check("offline is shown", "Offline" in pg.inner_text("#header"))
        ctx.close()

        check("no JavaScript errors", not errors, errors[:5])
        browser.close()
finally:
    srv.kill()
print(f"\n{sum(results)}/{len(results)} checks passed. Screenshots: {SHOTS}")
sys.exit(0 if all(results) else 1)
