"""Loopback app with a stable browser origin for locally learned expressions."""
import argparse
import functools
import http.server
from pathlib import Path
import threading
import webbrowser
from urllib.request import urlopen

from gemini_backend import GeminiChat,load_config
from local_store import LocalStore
from server_http import Handler


def running_here(port):
    # Reopen an existing Mimo instance, never an unrelated loopback service.
    try:
        with urlopen(f'http://127.0.0.1:{port}/lesson.mjs',timeout=1) as response:
            return response.read(100000)==Path(__file__).with_name('lesson.mjs').read_bytes()
    except OSError:
        return False


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--no-browser',action='store_true')
    parser.add_argument('--port',type=int,default=8765)
    args=parser.parse_args()
    if not args.no_browser and args.port and running_here(args.port):
        webbrowser.open(f'http://127.0.0.1:{args.port}/robot-camera.html')
        raise SystemExit(0)
    handler=functools.partial(Handler,directory=str(Path(__file__).resolve().parent))
    try:
        httpd=http.server.ThreadingHTTPServer(('127.0.0.1',args.port),handler)
    except OSError:
        parser.error(f'Cổng {args.port} đang bận. Đóng máy chủ cũ hoặc chọn --port khác.')
    with httpd as server:
        root=Path(__file__).resolve().parent
        server.store=LocalStore(root/'data')
        server.chat=GeminiChat(load_config(root),store=server.store)
        url=f'http://127.0.0.1:{server.server_port}/robot-camera.html'
        print('Robot camera: '+url,flush=True)
        print('Nhan Ctrl+C hoac dong cua so nay de dung.',flush=True)
        if not args.no_browser:
            threading.Timer(.4,lambda:webbrowser.open(url)).start()
        try: server.serve_forever()
        except KeyboardInterrupt: pass
