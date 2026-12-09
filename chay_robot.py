"""Local-only static server. No uploads, recordings or external dependencies."""
import argparse
import functools
import http.server
from pathlib import Path
import threading
import webbrowser

class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.mjs':'text/javascript', '.wasm':'application/wasm'}
    def log_message(self, *_args): pass
    def end_headers(self):
        self.send_header('Permissions-Policy','camera=(self), microphone=()')
        self.send_header('X-Content-Type-Options','nosniff')
        super().end_headers()

if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--no-browser',action='store_true')
    parser.add_argument('--port',type=int,default=0)
    args=parser.parse_args()
    handler=functools.partial(Handler,directory=str(Path(__file__).resolve().parent))
    with http.server.ThreadingHTTPServer(('127.0.0.1',args.port),handler) as server:
        url=f'http://127.0.0.1:{server.server_port}/robot-camera.html'
        print('Robot camera: '+url,flush=True)
        print('Nhan Ctrl+C hoac dong cua so nay de dung.',flush=True)
        if not args.no_browser:
            threading.Timer(.4,lambda:webbrowser.open(url)).start()
        try: server.serve_forever()
        except KeyboardInterrupt: pass
