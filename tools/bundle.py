#!/usr/bin/env python3
"""Pack the web app into one HTML file (dist/ignis-x-preview.html).
A preview only: sandboxed preview pages block GPS, network requests and Bluetooth."""
import base64, pathlib, re

root = pathlib.Path(__file__).resolve().parent.parent
web, dist = root / "web", root / "dist"
dist.mkdir(exist_ok=True)
html = (web / "index.html").read_text()

def font(match):
    data = base64.b64encode((web / "fonts" / match.group(1)).read_bytes()).decode()
    return f"url(data:font/woff;base64,{data})"

css = "\n".join((web / p).read_text() for p in re.findall(r'<link rel="stylesheet" href="([^"]+)">', html))
css = re.sub(r"url\(\.\./fonts/([^)]+)\)", font, css)
js = "\n".join((web / p).read_text() for p in re.findall(r'<script src="([^"]+)"></script>', html))
body = re.search(r"<body[^>]*>(.*?)<script", html, re.S).group(1)

(dist / "ignis-x-preview.html").write_text(f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>IGNIS X — Toyota Belta Ultimate</title>
<meta name="claude:search" content="IGNIS X is a car dashboard interface inspired by a Toyota Belta sedan, with a digital speedometer, music player, navigation, vehicle and personalisation screens. This preview shows the design; GPS, network and Bluetooth are blocked in it.">
<style>
{css}
</style></head>
<body data-mode="unknown">{body}<script>window.IX_PREVIEW = true;</script>
<script>
{js}
</script></body></html>""")
print(dist / "ignis-x-preview.html")
