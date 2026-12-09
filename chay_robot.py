"""Local webcam processing and a server-side, text-only Gemini proxy."""
import argparse
import functools
import http.server
from pathlib import Path
import threading
import webbrowser
from gemini_backend import GeminiChat,load_config
from server_http import Handler

if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--no-browser',action='store_true')
    parser.add_argument('--port',type=int,default=0)
    args=parser.parse_args()
    handler=functools.partial(Handler,directory=str(Path(__file__).resolve().parent))
    with http.server.ThreadingHTTPServer(('127.0.0.1',args.port),handler) as server:
        server.chat=GeminiChat(load_config(Path(__file__).resolve().parent))
        url=f'http://127.0.0.1:{server.server_port}/robot-camera.html'
        print('Robot camera: '+url,flush=True)
        print('Nhan Ctrl+C hoac dong cua so nay de dung.',flush=True)
        if not args.no_browser:
            threading.Timer(.4,lambda:webbrowser.open(url)).start()
        try: server.serve_forever()
        except KeyboardInterrupt: pass
