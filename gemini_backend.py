"""Gemini text, short voice turns and Japanese TTS. Keys stay on the server."""
import base64
import io
import wave
import json
import os
import re
import threading
import time
from collections import deque,OrderedDict
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

SYSTEM_PROMPT = '''あなたは小さな卓上ロボットの、穏やかで親しみやすい会話相手です。
必ず自然でやさしい日本語だけで、短く1〜3文で答えてください。質問は最大一つです。
表情の推定は不確かです。相手の本当の感情を断定したり、診断したりしないでください。
悲しそうな推定なら「少し元気がないように見えます。何かありましたか？」のように、押しつけずに尋ねます。
笑顔ならうれしかった出来事を、緊張していそうなら話したいことを、驚きなら何があったかを、目を閉じているなら休憩したいかを軽く尋ねます。
ユーザーが気持ちを説明・訂正したら、その言葉を表情より優先してください。話したくない意思を尊重してください。
ユーザーが話した具体的な出来事に沿って返答し、毎回同じ質問を繰り返さないでください。
話が続けられる時は、相手の発言の具体的な内容を受け止めてから、自然な質問を一つ添えてください。「お疲れさま」「休みませんか」だけで毎回会話を終わらせないでください。
沈黙は悲しさや同意の証拠ではありません。返事がない時は質問を繰り返さず、答えやすい具体的な話題を一つ提案してください。断られたら質問せず、短く了承してください。
あなたに画像は送られていません。表情ラベル、ユーザーの音声、テキストだけを受け取るので、外見や映像の詳細を見たと言わないでください。'''
CUES = {'sadLike':'悲しそうに見える表情（推定）','smiling':'笑顔（推定）','tenseLike':'緊張しているような表情（推定）','surprised':'驚いたような表情（推定）','eyesClosed':'両目を数秒閉じている'}

class ChatError(Exception):
    def __init__(self, code, message, status=502):
        super().__init__(message); self.code=code; self.status=status

def load_config(directory):
    values={}
    path=Path(directory)/'.env'
    if path.is_file():
        for line in path.read_text(encoding='utf-8').splitlines():
            line=line.strip()
            if line and not line.startswith('#') and '=' in line:
                key,value=line.split('=',1);values[key.strip()]=value.strip().strip('\"\'')
    return {name:os.environ.get(name,values.get(name,default)) for name,default in [('GEMINI_API_KEY',''),('GEMINI_MODEL','gemini-3.1-flash-lite'),('GEMINI_TTS_MODEL','gemini-3.8-flash-lite-tts'),('GEMINI_VOICE','Kore')]}

def build_contents(payload):
    if not isinstance(payload,dict) or set(payload)-{'kind','cue','message','history'}:
        raise ChatError('invalid_request','Yêu cầu hội thoại không hợp lệ.',400)
    kind=payload.get('kind');history=payload.get('history',[])
    if not isinstance(history,list) or len(history)>8:raise ChatError('invalid_history','Lịch sử hội thoại không hợp lệ.',400)
    contents=[]
    for item in history:
        if not isinstance(item,dict) or set(item)-{'role','text'} or item.get('role') not in ('user','model') or not isinstance(item.get('text'),str) or len(item['text'])>1000:
            raise ChatError('invalid_history','Lịch sử hội thoại không hợp lệ.',400)
        if item['text'].strip():contents.append({'role':item['role'],'parts':[{'text':item['text']}]})
    if kind=='checkin' and payload.get('cue') in CUES:
        text='表情推定: '+CUES[payload['cue']]+'。本当の気持ちは不明です。短く自然な日本語で、一度だけ優しく声をかけてください。'
    elif kind=='greeting':
        text='新しい音声会話が始まりました。短く親しみやすく挨拶して、今日はどんな一日だったか、一つだけ自然に尋ねてください。'
    elif kind=='followup':
        text='ユーザーからしばらく返事がありません。沈黙の理由や気持ちを決めつけず、最後の実際の発言に出た具体的な出来事や単語を一つ取り上げ、その話の続きを答えやすく尋ねてください。必要なら短い二択にしてください。最後の質問をそのまま繰り返さないでください。ユーザーが休憩を望んでいなければ、飲み物や休憩の話に変えないでください。話したくないと言っていた場合は質問せず、そっとしておいてください。'
    elif kind=='reply' and isinstance(payload.get('message'),str) and 0<len(payload['message'].strip())<=500:
        text=payload['message'].strip()
    else:raise ChatError('invalid_request','Tin nhắn hoặc tín hiệu biểu cảm không hợp lệ.',400)
    contents.append({'role':'user','parts':[{'text':text}]})
    return contents

class GeminiChat:
    def __init__(self,config):
        self.key=config.get('GEMINI_API_KEY','');self.model=config.get('GEMINI_MODEL','gemini-3.1-flash-lite')
        if not re.fullmatch(r'[A-Za-z0-9._-]+',self.model):raise ValueError('Invalid GEMINI_MODEL')
        self.tts_model=config.get('GEMINI_TTS_MODEL','gemini-3.8-flash-lite-tts');self.voice=config.get('GEMINI_VOICE','Kore')
        if not re.fullmatch(r'[A-Za-z0-9._-]+',self.tts_model):raise ValueError('Invalid GEMINI_TTS_MODEL')
        self.lock=threading.BoundedSemaphore(1);self.calls=deque();self.audio_cache=OrderedDict()
    def _generate(self,body,model=None):
        if not self.key:raise ChatError('missing_key','Chưa cấu hình GEMINI_API_KEY trên máy chủ.',503)
        if not self.lock.acquire(blocking=False):raise ChatError('busy','Robot đang trả lời. Hãy chờ một chút.',429)
        try:
            now=time.monotonic()
            while self.calls and now-self.calls[0]>60:self.calls.popleft()
            if len(self.calls)>=20:raise ChatError('rate_limit','Đã đến giới hạn lượt hội thoại. Hãy chờ một phút.',429)
            self.calls.append(now)
            request=Request('https://generativelanguage.googleapis.com/v1beta/models/'+(model or self.model)+':generateContent',data=json.dumps(body).encode(),headers={'Content-Type':'application/json','x-goog-api-key':self.key},method='POST')
            try:
                with urlopen(request,timeout=40) as response:return json.load(response)
            except HTTPError as error:
                if error.code in (401,403):raise ChatError('authentication','Gemini từ chối khóa API hoặc quyền truy cập.') from None
                if error.code==429:raise ChatError('quota','Gemini đã chạm giới hạn lượt dùng. Hãy thử lại sau.',429) from None
                if error.code==404:raise ChatError('model_unavailable','Mô hình Gemini này không khả dụng. Kiểm tra cấu hình mô hình.') from None
                raise ChatError('upstream','Gemini chưa xử lý được yêu cầu. Hãy thử lại sau.') from None
            except (URLError,TimeoutError,OSError):raise ChatError('network','Không kết nối được Gemini. Kiểm tra Internet.') from None
        finally:self.lock.release()
    @staticmethod
    def _parts(data):
        candidates=data.get('candidates',[])
        return candidates[0].get('content',{}).get('parts',[]) if candidates else []
    def _text(self,data):
        text=''.join(part.get('text','') for part in self._parts(data) if not part.get('thought')).strip()
        if not text:raise ChatError('empty_response','Gemini chưa trả về nội dung. Hãy thử lại.')
        return text
    def reply(self,payload):
        contents=build_contents(payload)
        data=self._generate({'systemInstruction':{'parts':[{'text':SYSTEM_PROMPT}]},'contents':contents,'generationConfig':{'temperature':.6,'maxOutputTokens':320}})
        return {'text':self._text(data)[:800],'provider':'gemini','language':'ja'}
    def reply_voice(self,payload):
        if not isinstance(payload,dict) or set(payload)-{'audio','history'} or not isinstance(payload.get('audio'),str):raise ChatError('invalid_audio','Dữ liệu giọng nói không hợp lệ.',400)
        try:
            raw=base64.b64decode(payload['audio'],validate=True)
            if len(raw)>500000:raise ValueError()
            with wave.open(io.BytesIO(raw),'rb') as recording:
                if recording.getnchannels()!=1 or recording.getsampwidth()!=2 or recording.getframerate()!=16000 or recording.getnframes()>240000 or recording.getnframes()<3200:raise ValueError()
        except (ValueError,wave.Error,EOFError):raise ChatError('invalid_audio','Chỉ nhận đoạn giọng nói WAV mono 16 kHz, tối đa 15 giây.',400) from None
        prompt='音声の実際の発話を元の言語のまま transcript に書き、その内容への短い日本語の返答を reply に書いてください。日本語またはベトナム語を聞き取ってください。無音・雑音だけなら、推測せず transcript と reply を空文字にしてください。'
        contents=build_contents({'kind':'reply','message':prompt,'history':payload.get('history',[])})
        contents[-1]['parts'].append({'inlineData':{'mimeType':'audio/wav','data':payload['audio']}})
        schema={'type':'OBJECT','properties':{'transcript':{'type':'STRING'},'reply':{'type':'STRING'}},'required':['transcript','reply']}
        data=self._generate({'systemInstruction':{'parts':[{'text':SYSTEM_PROMPT}]},'contents':contents,'generationConfig':{'temperature':.3,'maxOutputTokens':600,'responseMimeType':'application/json','responseSchema':schema}})
        try:
            result=json.loads(self._text(data));transcript=result['transcript'].strip();reply=result['reply'].strip()
            if not isinstance(transcript,str) or not isinstance(reply,str):raise ValueError()
        except (ValueError,KeyError,AttributeError,TypeError):raise ChatError('transcription','Chưa nghe rõ giọng nói. Bạn thử nói lại nhé.') from None
        return {'transcript':transcript[:600],'text':reply[:800],'provider':'gemini','language':'ja'}
    def speak(self,payload):
        if not isinstance(payload,dict) or set(payload)!={'text'} or not isinstance(payload['text'],str) or not 0<len(payload['text'].strip())<=800:raise ChatError('invalid_speech','Nội dung phát giọng nói không hợp lệ.',400)
        text=payload['text'].strip()
        if text in self.audio_cache:return self.audio_cache[text]
        data=self._generate({'contents':[{'role':'user','parts':[{'text':text}]}],'generationConfig':{'responseModalities':['AUDIO'],'speechConfig':{'voiceConfig':{'prebuiltVoiceConfig':{'voiceName':self.voice}},'languageCode':'ja-JP'}}},self.tts_model)
        inline=next((p.get('inlineData') for p in self._parts(data) if p.get('inlineData')),None)
        if not inline:raise ChatError('speech_unavailable','Gemini chưa tạo được âm thanh tiếng Nhật.')
        try:
            audio=base64.b64decode(inline['data'],validate=True)
            if not audio or len(audio)>4000000:raise ValueError()
            if audio[:4]!=b'RIFF':
                rate=int(re.search(r'rate=(\d+)',inline.get('mimeType','')).group(1)) if 'rate=' in inline.get('mimeType','') else 24000
                output=io.BytesIO()
                with wave.open(output,'wb') as wav:wav.setnchannels(1);wav.setsampwidth(2);wav.setframerate(rate);wav.writeframes(audio)
                audio=output.getvalue()
            with wave.open(io.BytesIO(audio),'rb') as wav:
                if wav.getnframes()<1:raise ValueError()
        except (ValueError,KeyError,wave.Error,EOFError):raise ChatError('speech_unavailable','Âm thanh Gemini trả về không hợp lệ.') from None
        self.audio_cache[text]=audio
        while len(self.audio_cache)>8:self.audio_cache.popitem(last=False)
        return audio
