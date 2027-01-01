#!/usr/bin/env python3
"""Serve the web folder on http://localhost:8080 (browsers allow GPS on localhost)."""
import functools, http.server, pathlib, socketserver, sys

root = pathlib.Path(__file__).resolve().parent.parent / "web"
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(root))
socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(("127.0.0.1", port), handler) as httpd:
    print(f"IGNIS X at http://localhost:{port}")
    httpd.serve_forever()
