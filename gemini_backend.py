"""Text-only Gemini adapter. API secrets never enter browser responses."""
import json
import os
import re
import threading
import time
from collections import deque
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
あなたに画像は送られていません。表情ラベルとテキストしか受け取っていないので、外見や映像の詳細を見たと言わないでください。'''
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
    return {name:os.environ.get(name,values.get(name,default)) for name,default in [('GEMINI_API_KEY',''),('GEMINI_MODEL','gemini-3.1-flash-lite')]}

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
    elif kind=='reply' and isinstance(payload.get('message'),str) and 0<len(payload['message'].strip())<=500:
        text=payload['message'].strip()
    else:raise ChatError('invalid_request','Tin nhắn hoặc tín hiệu biểu cảm không hợp lệ.',400)
    contents.append({'role':'user','parts':[{'text':text}]})
    return contents

class GeminiChat:
    def __init__(self,config):
        self.key=config.get('GEMINI_API_KEY','');self.model=config.get('GEMINI_MODEL','gemini-3.1-flash-lite')
        if not re.fullmatch(r'[A-Za-z0-9._-]+',self.model):raise ValueError('Invalid GEMINI_MODEL')
        self.lock=threading.BoundedSemaphore(1);self.calls=deque()
    def reply(self,payload):
        contents=build_contents(payload)
        if not self.key:raise ChatError('missing_key','Chưa cấu hình GEMINI_API_KEY trên máy chủ.',503)
        if not self.lock.acquire(blocking=False):raise ChatError('busy','Robot đang trả lời. Hãy chờ một chút.',429)
        try:
            now=time.monotonic()
            while self.calls and now-self.calls[0]>60:self.calls.popleft()
            if len(self.calls)>=20:raise ChatError('rate_limit','Bạn đang gửi quá nhanh. Hãy chờ một phút.',429)
            self.calls.append(now)
            body={'systemInstruction':{'parts':[{'text':SYSTEM_PROMPT}]},'contents':contents,'generationConfig':{'temperature':.6,'maxOutputTokens':320}}
            request=Request('https://generativelanguage.googleapis.com/v1beta/models/'+self.model+':generateContent',data=json.dumps(body).encode(),headers={'Content-Type':'application/json','x-goog-api-key':self.key},method='POST')
            try:
                with urlopen(request,timeout=30) as response:data=json.load(response)
            except HTTPError as error:
                if error.code in (401,403):raise ChatError('authentication','Gemini từ chối khóa API hoặc quyền truy cập.') from None
                if error.code==429:raise ChatError('quota','Gemini đã chạm giới hạn lượt dùng. Hãy thử lại sau.',429) from None
                if error.code==404:raise ChatError('model_unavailable','Mô hình Gemini này không khả dụng. Kiểm tra GEMINI_MODEL.') from None
                raise ChatError('upstream','Gemini chưa xử lý được yêu cầu. Hãy thử lại sau.') from None
            except (URLError,TimeoutError,OSError):raise ChatError('network','Không kết nối được Gemini. Kiểm tra Internet.') from None
            candidates=data.get('candidates',[])
            text=''.join(part.get('text','') for part in (candidates[0].get('content',{}).get('parts',[]) if candidates else []) if not part.get('thought')).strip()
            if not text:raise ChatError('empty_response','Gemini chưa trả về nội dung. Hãy thử lại.')
            return {'text':text[:1000],'provider':'gemini','language':'ja'}
        finally:self.lock.release()
