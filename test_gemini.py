import functools
import base64
import http.server
import io
import json
import tempfile
import threading
import unittest
import wave
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import Request,urlopen
from gemini_backend import GeminiChat,ChatError,build_contents,SYSTEM_PROMPT
from server_http import Handler

def sample_wav(rate=16000,frames=4800):
    output=io.BytesIO()
    with wave.open(output,'wb') as wav:wav.setnchannels(1);wav.setsampwidth(2);wav.setframerate(rate);wav.writeframes(b'\0\0'*frames)
    return output.getvalue()

class ProviderTests(unittest.TestCase):
    def test_text_only_and_japanese_instructions(self):
        response={'candidates':[{'content':{'parts':[{'text':'何かありましたか？'}]}}]}
        with patch('gemini_backend.urlopen',return_value=io.BytesIO(json.dumps(response).encode())) as request:
            answer=GeminiChat({'GEMINI_API_KEY':'test-secret'}).reply({'kind':'checkin','cue':'sadLike'})
            outgoing=request.call_args.args[0];body=json.loads(outgoing.data)
            self.assertEqual(answer['text'],'何かありましたか？')
            self.assertIn('日本語',body['systemInstruction']['parts'][0]['text'])
            self.assertIn('推定',body['contents'][-1]['parts'][0]['text'])
            self.assertNotIn('test-secret',json.dumps(body));self.assertNotIn('inlineData',json.dumps(body))
            self.assertEqual(outgoing.get_header('X-goog-api-key'),'test-secret')
    def test_validation_and_history(self):
        with self.assertRaises(ChatError):build_contents({'kind':'reply','message':'hello','image':'forbidden'})
        with self.assertRaises(ChatError):build_contents({'kind':'checkin','cue':'diagnosis'})
        with self.assertRaises(ChatError):build_contents({'kind':'reply','message':'x'*501})
        result=build_contents({'kind':'reply','message':'今日は疲れました','history':[{'role':'model','text':'何かありましたか？'}]})
        self.assertEqual(result[-1]['parts'][0]['text'],'今日は疲れました')
    def test_contextual_greeting_and_silence_followup(self):
        self.assertIn('一日',build_contents({'kind':'greeting'})[-1]['parts'][0]['text'])
        history=[{'role':'user','text':'明日は試験です'},{'role':'model','text':'何の試験ですか？'}]
        contents=build_contents({'kind':'followup','history':history})
        self.assertEqual(contents[0]['parts'][0]['text'],'明日は試験です')
        self.assertIn('繰り返さない',contents[-1]['parts'][0]['text'])
        self.assertIn('断られたら質問せず',SYSTEM_PROMPT)

    def test_errors_never_return_upstream_secret(self):
        with patch('gemini_backend.urlopen',side_effect=HTTPError('url',403,'test-secret',{},None)):
            with self.assertRaises(ChatError) as result:GeminiChat({'GEMINI_API_KEY':'test-secret'}).reply({'kind':'reply','message':'こんにちは'})
            self.assertNotIn('test-secret',str(result.exception));self.assertEqual(result.exception.code,'authentication')
        with self.assertRaises(ChatError):GeminiChat({}).reply({'kind':'reply','message':'こんにちは'})
    def test_voice_input_validation_and_japanese_reply(self):
        chat=GeminiChat({'GEMINI_API_KEY':'test-secret'})
        result={'candidates':[{'content':{'parts':[{'text':json.dumps({'transcript':'Hôm nay tôi hơi mệt','reply':'少し休みませんか？'})}]}}]}
        with patch.object(chat,'_generate',return_value=result) as request:
            answer=chat.reply_voice({'audio':base64.b64encode(sample_wav()).decode(),'history':[]})
            self.assertEqual(answer['transcript'],'Hôm nay tôi hơi mệt');self.assertEqual(answer['language'],'ja')
            self.assertEqual(request.call_args.args[0]['contents'][-1]['parts'][-1]['inlineData']['mimeType'],'audio/wav')
        for data in [b'invalid',sample_wav(rate=24000),sample_wav(frames=240001)]:
            with self.assertRaises(ChatError):chat.reply_voice({'audio':base64.b64encode(data).decode()})
        with self.assertRaises(ChatError):chat.reply_voice({'audio':'','image':'not allowed'})
    def test_japanese_audio_and_memory_cache(self):
        chat=GeminiChat({'GEMINI_API_KEY':'test-secret'})
        result={'candidates':[{'content':{'parts':[{'inlineData':{'data':base64.b64encode(b'\0\0'*2400).decode(),'mimeType':'audio/L16;rate=24000'}}]}}]}
        with patch.object(chat,'_generate',return_value=result) as request:
            audio=chat.speak({'text':'何かありましたか？'});self.assertTrue(audio.startswith(b'RIFF'));self.assertEqual(chat.speak({'text':'何かありましたか？'}),audio);self.assertEqual(request.call_count,1)
            self.assertEqual(request.call_args.args[0]['generationConfig']['responseModalities'],['AUDIO'])

class FakeChat:
    key='local-secret';model='test-model'
    def reply(self,payload):return {'text':'こんにちは。何かありましたか？','provider':'gemini','language':'ja'}
    def reply_voice(self,payload):return {'transcript':'こんにちは','text':'こんにちは。','provider':'gemini','language':'ja'}
    def speak(self,payload):return sample_wav(rate=24000)

class HTTPTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.directory=tempfile.TemporaryDirectory()
        Path(cls.directory.name,'.env').write_text('GEMINI_API_KEY=local-secret')
        Path(cls.directory.name,'robot-camera.html').write_text('robot')
        cls.server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=cls.directory.name));cls.server.chat=FakeChat()
        cls.thread=threading.Thread(target=cls.server.serve_forever,daemon=True);cls.thread.start();cls.base='http://127.0.0.1:'+str(cls.server.server_port)
    @classmethod
    def tearDownClass(cls):cls.server.shutdown();cls.server.server_close();cls.thread.join();cls.directory.cleanup()
    def test_secret_and_metadata_not_served(self):
        for path in ['/.env','/.env.example','/.git/config','/%2eenv','/chay_robot.py','/vendor/../.env']:
            with self.subTest(path=path):
                with self.assertRaises(HTTPError) as result:urlopen(self.base+path)
                self.assertEqual(result.exception.code,404)
        with urlopen(self.base+'/api/status') as response:self.assertNotIn('local-secret',response.read().decode())
    def test_local_json_chat(self):
        request=Request(self.base+'/api/chat',data=b'{"kind":"reply","message":"hello"}',headers={'Content-Type':'application/json','X-Robot-Client':'1'},method='POST')
        with urlopen(request) as response:self.assertEqual(json.load(response)['language'],'ja')
    def test_voice_and_audio_routes(self):
        request=Request(self.base+'/api/voice',data=b'{"audio":"sample"}',headers={'Content-Type':'application/json','X-Robot-Client':'1'},method='POST')
        with urlopen(request) as response:self.assertEqual(json.load(response)['transcript'],'こんにちは')
        request=Request(self.base+'/api/speech',data=b'{"text":"sample"}',headers={'Content-Type':'application/json','X-Robot-Client':'1'},method='POST')
        with urlopen(request) as response:self.assertEqual(response.headers['Content-Type'],'audio/wav');self.assertTrue(response.read().startswith(b'RIFF'))
    def test_cross_origin_and_rebinding_rejected(self):
        for extra in [{'Origin':'https://example.org'},{'Host':'evil.example'},{'Sec-Fetch-Site':'cross-site'}]:
            with self.subTest(extra=extra):
                request=Request(self.base+'/api/chat',data=b'{}',headers={'Content-Type':'application/json','X-Robot-Client':'1',**extra},method='POST')
                with self.assertRaises(HTTPError) as result:urlopen(request)
                self.assertEqual(result.exception.code,403)

if __name__=='__main__':unittest.main()
