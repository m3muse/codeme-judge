from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import webbrowser

handler = partial(SimpleHTTPRequestHandler, directory=Path(__file__).resolve().parent)
try:
    server = ThreadingHTTPServer(("127.0.0.1", 8080), handler)
except OSError:
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)

with server:
    address = f"http://127.0.0.1:{server.server_port}/"
    print(f"CODE ME Online Judge: {address}", flush=True)
    webbrowser.open(address, new=2)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
