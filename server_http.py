"""Loopback HTTP boundary: serve app assets, keep .env and Git metadata private."""
import http.server
import json
from pathlib import Path
from urllib.parse import unquote,urlsplit
from gemini_backend import ChatError
from local_store import LocalStore,StoreError

STATIC_FILES={'robot-camera.html','robot-face.mjs','camera.mjs','expression.mjs','conversation.mjs','companion.mjs','audio-utils.mjs','vendor/vision_bundle.mjs','vendor/face_landmarker.task','vendor/wasm/vision_wasm_internal.js','vendor/wasm/vision_wasm_internal.wasm','vendor/wasm/vision_wasm_nosimd_internal.js','vendor/wasm/vision_wasm_nosimd_internal.wasm'}
STATIC_FILES.update({'emotion.mjs','vendor/emotion/ort.wasm.min.mjs','vendor/emotion/ort-wasm-simd-threaded.mjs','vendor/emotion/ort-wasm-simd-threaded.wasm','vendor/emotion/emotion-ferplus-8.onnx'})

STATIC_FILES.update({'behavior.mjs','display.mjs','personal.mjs','lesson.mjs','model.mjs','studio.mjs','studio.css','pip.mjs','focus.mjs','actions.mjs','vendor/three/three.mjs','vendor/three/rounded.mjs'})
STATIC_FILES.update('vendor/manrope/manrope-'+subset+'-wght-normal.woff2' for subset in ('latin','latin-ext','vietnamese'))

class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map={**http.server.SimpleHTTPRequestHandler.extensions_map,'.mjs':'text/javascript','.css':'text/css','.woff2':'font/woff2','.wasm':'application/wasm'}
    def log_message(self,*_args):pass
    def end_headers(self):
        self.send_header('Permissions-Policy','camera=(self), microphone=(self)')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Cache-Control','no-store' if self.path.startswith('/api/') else 'no-cache')
        super().end_headers()
    def valid_host(self):
        port=self.server.server_port
        return self.headers.get('Host') in (f'127.0.0.1:{port}',f'localhost:{port}')
    def send_json(self,status,data):
        body=json.dumps(data,ensure_ascii=False).encode();self.send_response(status);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
    def static_allowed(self):
        path=unquote(urlsplit(self.path).path)
        if path=='/':self.path='/robot-camera.html';return True
        return path.lstrip('/') in STATIC_FILES and path.startswith('/') and '\\' not in path
    def get_store(self):
        store=getattr(self.server,'store',None)
        if store is None:
            store=LocalStore(Path(self.directory)/'data')
            self.server.store=store
        return store
    def do_GET(self):
        if not self.valid_host():self.send_error(403);return
        path=urlsplit(self.path).path
        if path=='/api/status':self.send_json(200,{'provider':'gemini','configured':bool(self.server.chat.key),'model':self.server.chat.model,'language':'ja','voice':True});return
        if path=='/api/profiles':self.send_json(200,self.get_store().get_profiles());return
        if path=='/api/notes':self.send_json(200,{'notes':self.get_store().list_notes()});return
        if path=='/api/reminders':self.send_json(200,{'reminders':self.get_store().list_reminders()});return
        if not self.static_allowed():self.send_error(404);return
        super().do_GET()
    def do_HEAD(self):
        if not self.valid_host() or not self.static_allowed():self.send_error(404);return
        super().do_HEAD()
    def do_OPTIONS(self):self.send_error(403)
    def do_POST(self):
        if not self.valid_host():self.send_error(403);return
        origin=self.headers.get('Origin');expected='http://'+self.headers.get('Host','')
        if (origin and origin!=expected) or self.headers.get('X-Robot-Client')!='1' or self.headers.get('Sec-Fetch-Site')=='cross-site':self.send_error(403);return
        path=urlsplit(self.path).path
        if path not in ('/api/chat','/api/voice','/api/speech','/api/profiles','/api/notes','/api/reminders'):self.send_error(404);return
        if self.headers.get('Content-Type','').split(';')[0]!='application/json':self.send_error(415);return
        try:
            length=int(self.headers.get('Content-Length','0'))
            limit=700000 if path=='/api/voice' else (131072 if path=='/api/profiles' else 16384)
            if length<1 or length>limit:self.send_error(413);return
            payload=json.loads(self.rfile.read(length))
            if path=='/api/profiles':
                self.send_json(200,self.get_store().handle_profiles_action(payload));return
            if path=='/api/notes':
                self.send_json(200,self.get_store().handle_notes_action(payload));return
            if path=='/api/reminders':
                self.send_json(200,self.get_store().handle_reminders_action(payload));return
            if hasattr(self.server.chat,'bind_store'):
                self.server.chat.bind_store(self.get_store())
            if path=='/api/speech':
                audio=self.server.chat.speak(payload);self.send_response(200);self.send_header('Content-Type','audio/wav');self.send_header('Content-Length',str(len(audio)));self.end_headers();self.wfile.write(audio)
            else:self.send_json(200,self.server.chat.reply_voice(payload) if path=='/api/voice' else self.server.chat.reply(payload))
        except (ValueError,UnicodeDecodeError):self.send_json(400,{'error':'invalid_json','message':'Dữ liệu JSON không hợp lệ.'})
        except (ChatError,StoreError) as error:self.send_json(error.status,{'error':error.code,'message':str(error)})
        except (BrokenPipeError,ConnectionAbortedError,ConnectionResetError):pass
        except Exception:self.send_json(500,{'error':'server_error','message':'Robot gặp lỗi khi xử lý yêu cầu.'})
