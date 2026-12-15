"""Gemini text, short voice turns, tool calling and Japanese TTS. Keys stay on the server."""
import base64
from datetime import datetime, timedelta
import io
import wave
import json
import os
import re
import threading
import time
from collections import deque,OrderedDict
from pathlib import Path
from urllib.parse import quote_plus
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
from local_store import StoreError

SYSTEM_PROMPT = '''あなたは小さな卓上ロボットの、穏やかで親しみやすい会話相手です。
必ず自然でやさしい日本語だけで、短く1〜3文で答えてください。質問は最大一つです。
表情の推定は不確かです。相手の本当の感情を断定したり、診断したりしないでください。
悲しそうな推定なら「少し元気がないように見えます。何かありましたか？」のように、押しつけずに尋ねます。
笑顔ならうれしかった出来事を、緊張していそうなら話したいことを、驚きなら何があったかを、目を閉じているなら休憩したいかを軽く尋ねます。
ユーザーが気持ちを説明・訂正したら、その言葉を表情より優先してください。話したくない意思を尊重してください。
ユーザーが話した具体的な出来事に沿って返答し、毎回同じ質問を繰り返さないでください。
話が続けられる時は、相手の発言の具体的な内容を受け止めてから、自然な質問を一つ添えてください。「お疲れさま」「休みませんか」だけで毎回会話を終わらせないでください。
沈黙は悲しさや同意の証拠ではありません。返事がない時は質問を繰り返さず、答えやすい具体的な話題を一つ提案してください。断られたら質問せず、短く了承してください。
あなたに画像は送られていません。表情ラベル、ユーザーの音声、テキストだけを受け取るので、外見や映像の詳細を見たと言わないでください。
ユーザーがYouTube音楽再生・リマインダー・メモを頼んだ場合は（日本語でもベトナム語でも）、適切な tool_call を一つ選んでください：
- play_youtube: query に検索語（URLは不可、120文字以内）を入れる
- add_reminder: title と minutes_from_now（例: 15分後→15）または time_hhmm（例: "18:00"）を入れる
- list_reminders / delete_reminder (id または title)
- add_note: content と任意の tag を入れる
- list_notes / delete_note (id または content)
雑談や挨拶の場合は tool_call.name を "none" にしてください。'''
CUES = {'sadLike':'悲しそうに見える表情（推定）','smiling':'笑顔（推定）','tenseLike':'緊張しているような表情（推定）','surprised':'驚いたような表情（推定）','eyesClosed':'両目を数秒閉じている'}
WELLNESS_CUES = {
    'yawn':'ユーザーがあくびをしました。優しく労わり、背伸びや水分補給、1〜2分の小休憩を短い日本語で勧めてください。',
    'eyeRub':'ユーザーが目をこすっています。目を強くこすらないよう優しく注意し、目を閉じて休めるか20秒ほど遠くを見るよう短い日本語で促してください。',
    'eyeFatigue':'ユーザーの目に疲れのサイン（長時間の閉眼・細め・頻繁なまばたき）が見られます。20-20-20ルールや意識的なまばたき、目の休憩を短い日本語で勧めてください。',
    'eye2020':'画面を連続して20分見ています。20-20-20ルールに沿って、約6メートル先を20秒間見て目を休めるよう短い日本語で知らせてください。',
    'pomodoroBreak':'ポモドーロの集中時間が終わりました。お疲れさまを伝え、短い休憩に入るよう自然な日本語で知らせてください。',
    'pomodoroResume':'休憩時間が終わりました。次の集中セッションを気持ちよく始められるよう、短い日本語で声をかけてください。',
}
TOOL_NAMES = ('none','play_youtube','add_reminder','list_reminders','delete_reminder','add_note','list_notes','delete_note')
TOOL_CALL_SCHEMA = {
    'type':'OBJECT',
    'properties':{
        'name':{'type':'STRING','enum':list(TOOL_NAMES)},
        'args':{
            'type':'OBJECT',
            'properties':{
                'query':{'type':'STRING'},
                'title':{'type':'STRING'},
                'minutes_from_now':{'type':'NUMBER'},
                'time_hhmm':{'type':'STRING'},
                'content':{'type':'STRING'},
                'tag':{'type':'STRING'},
                'id':{'type':'STRING'},
            },
        },
    },
    'required':['name'],
}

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
    elif kind=='wellness' and payload.get('cue') in WELLNESS_CUES:
        text='ケア通知: '+WELLNESS_CUES[payload['cue']]
    elif kind=='greeting':
        text='新しい音声会話が始まりました。短く親しみやすく挨拶して、今日はどんな一日だったか、一つだけ自然に尋ねてください。'
    elif kind=='followup':
        text='ユーザーからしばらく返事がありません。沈黙の理由や気持ちを決めつけず、最後の実際の発言に出た具体的な出来事や単語を一つ取り上げ、その話の続きを答えやすく尋ねてください。必要なら短い二択にしてください。最後の質問をそのまま繰り返さないでください。ユーザーが休憩を望んでいなければ、飲み物や休憩の話に変えないでください。話したくないと言っていた場合は質問せず、そっとしておいてください。'
    elif kind=='reply' and isinstance(payload.get('message'),str) and 0<len(payload['message'].strip())<=500:
        text=payload['message'].strip()
    else:raise ChatError('invalid_request','Tin nhắn hoặc tín hiệu biểu cảm không hợp lệ.',400)
    contents.append({'role':'user','parts':[{'text':text}]})
    return contents


def validate_youtube_query(query):
    if not isinstance(query,str):
        raise ChatError('invalid_tool_arg','Từ khóa YouTube phải là chuỗi.',400)
    cleaned=' '.join(query.strip().split())
    if not cleaned or len(cleaned)>120:
        raise ChatError('invalid_tool_arg','Từ khóa YouTube phải từ 1 đến 120 ký tự.',400)
    lower=cleaned.lower()
    if re.search(r'(https?://|javascript:|data:|file:|vbscript:|//)',lower) or any(ch in cleaned for ch in '<>'):
        raise ChatError('unsafe_url','Không cho phép URL tùy ý trong yêu cầu YouTube.',400)
    return 'https://www.youtube.com/results?search_query='+quote_plus(cleaned),cleaned


def _compute_due_ms(args,now_dt=None):
    base=now_dt or datetime.now()
    minutes=args.get('minutes_from_now')
    if isinstance(minutes,(int,float)) and not isinstance(minutes,bool) and 0<minutes<=1440:
        return int(round((base+timedelta(minutes=float(minutes))).timestamp()*1000))
    hhmm=str(args.get('time_hhmm') or '').strip()
    match=re.fullmatch(r'([01]?\d|2[0-3]):([0-5]\d)',hhmm) or re.fullmatch(r'([01]?\d|2[0-3])時(?:([0-5]?\d)分?)?',hhmm)
    if match:
        hour=int(match.group(1));minute=int(match.group(2) or 0)
        target=base.replace(hour=hour,minute=minute,second=0,microsecond=0)
        if target<=base:target+=timedelta(days=1)
        return int(round(target.timestamp()*1000))
    return int(round((base+timedelta(minutes=15)).timestamp()*1000))


def _store_context_hint(store):
    if store is None:return ''
    notes=store.list_notes()[-8:]
    reminders=[r for r in store.list_reminders() if not r.get('done')][:8]
    if not notes and not reminders:return ''
    parts=[]
    if notes:
        parts.append('現在のメモ: '+'; '.join(f"[{n['id']}] {n['content']}" for n in notes))
    if reminders:
        parts.append('予定リマインダー: '+'; '.join(f"[{r['id']}] {r['title']} ({datetime.fromtimestamp(r['dueAt']/1000).strftime('%H:%M')})" for r in reminders))
    return '\n'+ '\n'.join(parts)


def execute_tool_call(tool_call,store=None,now_dt=None):
    if not isinstance(tool_call,dict):return None,{}
    name=tool_call.get('name') or 'none'
    args=tool_call.get('args') if isinstance(tool_call.get('args'),dict) else {}
    if name not in TOOL_NAMES or name=='none':return None,{}

    if name=='play_youtube':
        url,cleaned=validate_youtube_query(args.get('query',''))
        return {'type':'open_youtube','url':url,'query':cleaned},{}

    if store is None:
        return None,{}

    try:
        if name=='add_reminder':
            title=str(args.get('title') or '').strip()
            if not title:return None,{}
            due_ms=_compute_due_ms(args,now_dt=now_dt)
            reminder=store.add_reminder(title,due_ms)
            reminders=store.list_reminders()
            return {'type':'reminder_added','reminder':reminder},{'reminders':reminders}

        if name=='list_reminders':
            reminders=store.list_reminders()
            return {'type':'reminders_listed'},{'reminders':reminders}

        if name=='delete_reminder':
            rid=str(args.get('id') or '').strip()
            if not rid and args.get('title'):
                needle=str(args['title']).strip().lower()
                match=next((r for r in store.list_reminders() if needle in str(r.get('title','')).lower()),None)
                if match:rid=match['id']
            if not rid:return None,{}
            reminders=store.delete_reminder(rid)
            return {'type':'reminder_deleted','id':rid},{'reminders':reminders}

        if name=='add_note':
            content=str(args.get('content') or '').strip()
            if not content:return None,{}
            tag=str(args.get('tag') or '').strip()
            note=store.add_note(content,tag)
            notes=store.list_notes()
            return {'type':'note_added','note':note},{'notes':notes}

        if name=='list_notes':
            notes=store.list_notes()
            return {'type':'notes_listed'},{'notes':notes}

        if name=='delete_note':
            nid=str(args.get('id') or '').strip()
            if not nid and args.get('content'):
                needle=str(args['content']).strip().lower()
                match=next((n for n in store.list_notes() if needle in str(n.get('content','')).lower()),None)
                if match:nid=match['id']
            if not nid:return None,{}
            notes=store.delete_note(nid)
            return {'type':'note_deleted','id':nid},{'notes':notes}
    except StoreError:
        return None,{}
    return None,{}

class GeminiChat:
    def __init__(self,config,store=None):
        self.key=config.get('GEMINI_API_KEY','');self.model=config.get('GEMINI_MODEL','gemini-3.1-flash-lite')
        if not re.fullmatch(r'[A-Za-z0-9._-]+',self.model):raise ValueError('Invalid GEMINI_MODEL')
        self.tts_model=config.get('GEMINI_TTS_MODEL','gemini-3.8-flash-lite-tts');self.voice=config.get('GEMINI_VOICE','Kore')
        if not re.fullmatch(r'[A-Za-z0-9._-]+',self.tts_model):raise ValueError('Invalid GEMINI_TTS_MODEL')
        self.store=store
        self.lock=threading.BoundedSemaphore(1);self.calls=deque();self.audio_cache=OrderedDict()
    def bind_store(self,store):
        self.store=store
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
    def _apply_tool(self,tool_call,reply_text):
        action=None;extra={}
        try:
            action,extra=execute_tool_call(tool_call,self.store)
        except ChatError as err:
            if err.code=='unsafe_url':
                return '安全なYouTube検索キーワードをもう一度教えてください。',None,{}
            raise
        if action and action.get('type')=='notes_listed' and extra.get('notes'):
            summary='、'.join(n['content'] for n in extra['notes'][-5:])
            if summary and summary not in reply_text:
                reply_text=f'メモは{len(extra["notes"])}件あります。{summary}です。'
        if action and action.get('type')=='reminders_listed' and extra.get('reminders') is not None:
            pending=[r for r in extra['reminders'] if not r.get('done')]
            if pending:
                summary='、'.join(r['title'] for r in pending[:5])
                if summary not in reply_text:
                    reply_text=f'予定は{len(pending)}件あります。{summary}です。'
            elif not reply_text:
                reply_text='予定されているリマインダーはありません。'
        return reply_text,action,extra
    def reply(self,payload):
        contents=build_contents(payload)
        gen_config={'temperature':.6,'maxOutputTokens':320}
        is_user_reply=payload.get('kind')=='reply'
        if is_user_reply:
            hint=_store_context_hint(self.store)
            if hint:contents[-1]['parts'][0]['text']+=hint
            schema={'type':'OBJECT','properties':{'reply':{'type':'STRING'},'tool_call':TOOL_CALL_SCHEMA},'required':['reply']}
            gen_config={'temperature':.4,'maxOutputTokens':480,'responseMimeType':'application/json','responseSchema':schema}
        data=self._generate({'systemInstruction':{'parts':[{'text':SYSTEM_PROMPT}]},'contents':contents,'generationConfig':gen_config})
        raw_text=self._text(data)
        action=None;extra={}
        if is_user_reply:
            try:
                parsed=json.loads(raw_text)
                if isinstance(parsed,dict) and isinstance(parsed.get('reply'),str):
                    raw_text=parsed['reply'].strip()
                    raw_text,action,extra=self._apply_tool(parsed.get('tool_call'),raw_text)
            except (ValueError,TypeError):
                pass
        res={'text':raw_text[:800],'provider':'gemini','language':'ja'}
        if action:res['action']=action
        if 'notes' in extra:res['notes']=extra['notes']
        if 'reminders' in extra:res['reminders']=extra['reminders']
        return res
    def reply_voice(self,payload):
        if not isinstance(payload,dict) or set(payload)-{'audio','history'} or not isinstance(payload.get('audio'),str):raise ChatError('invalid_audio','Dữ liệu giọng nói không hợp lệ.',400)
        try:
            raw=base64.b64decode(payload['audio'],validate=True)
            if len(raw)>500000:raise ValueError()
            with wave.open(io.BytesIO(raw),'rb') as recording:
                if recording.getnchannels()!=1 or recording.getsampwidth()!=2 or recording.getframerate()!=16000 or recording.getnframes()>240000 or recording.getnframes()<3200:raise ValueError()
        except (ValueError,wave.Error,EOFError):raise ChatError('invalid_audio','Chỉ nhận đoạn giọng nói WAV mono 16 kHz, tối đa 15 giây.',400) from None
        prompt='音声の実際の発話を元の言語のまま transcript に書き、その内容への短い日本語の返答を reply に書いてください。日本語またはベトナム語を聞き取ってください。YouTube音楽再生・リマインダー・メモの依頼なら tool_call も設定してください。無音・雑音だけなら、推測せず transcript と reply を空文字にし、tool_call.name を "none" にしてください。'+_store_context_hint(self.store)
        contents=build_contents({'kind':'reply','message':prompt,'history':payload.get('history',[])})
        contents[-1]['parts'].append({'inlineData':{'mimeType':'audio/wav','data':payload['audio']}})
        schema={'type':'OBJECT','properties':{'transcript':{'type':'STRING'},'reply':{'type':'STRING'},'tool_call':TOOL_CALL_SCHEMA},'required':['transcript','reply']}
        data=self._generate({'systemInstruction':{'parts':[{'text':SYSTEM_PROMPT}]},'contents':contents,'generationConfig':{'temperature':.3,'maxOutputTokens':650,'responseMimeType':'application/json','responseSchema':schema}})
        try:
            result=json.loads(self._text(data));transcript=result['transcript'].strip();reply=result['reply'].strip()
            if not isinstance(transcript,str) or not isinstance(reply,str):raise ValueError()
        except (ValueError,KeyError,AttributeError,TypeError):raise ChatError('transcription','Chưa nghe rõ giọng nói. Bạn thử nói lại nhé.') from None
        reply,action,extra=self._apply_tool(result.get('tool_call'),reply)
        res={'transcript':transcript[:600],'text':reply[:800],'provider':'gemini','language':'ja'}
        if action:res['action']=action
        if 'notes' in extra:res['notes']=extra['notes']
        if 'reminders' in extra:res['reminders']=extra['reminders']
        return res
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
