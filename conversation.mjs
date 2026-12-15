import {Companion,ConversationPacer} from './companion.mjs';
import {VoiceSegmenter,asBase64,rms} from './audio-utils.mjs';
const $=selector=>document.querySelector(selector);
let companion=new Companion();
let pacer=new ConversationPacer(),silenceTimer=null,lastFaceAt=-Infinity;
const history=[];
const cueText={sadLike:'悲しそうに見える表情（推定）',smiling:'笑顔（推定）',tenseLike:'緊張していそうな表情（推定）',surprised:'驚いたような表情（推定）',eyesClosed:'両目を数秒閉じている'};
const WELLNESS_COOLDOWNS={yawn:90000,eyeRub:90000,eyeFatigue:180000,eye2020:180000,pomodoroBreak:5000,pomodoroResume:5000};
let context=null,mic=null,processor=null,muter=null,segmenter=null,playback=null,playbackDone=null,animation=0,request=null;
let active=false,busy=false,paused=false,generation=0,lastCue=null,lastText='',retryMode='listen',emptyTurns=0,ignoreUntil=0,voiceConfigured=false,queuedWellness=null;
const wellnessCooldowns=new Map();
function state(mode,text){
 $('#voice-status').textContent=text;
 $('#companion-state').textContent={idle:'Sẵn sàng hỏi thăm',listening:'Đang lắng nghe',thinking:'Đang suy nghĩ',speaking:'Đang nói tiếng Nhật',error:'Chờ thử lại'}[mode]||'Đang ở bên bạn';
 document.documentElement.dataset.voiceState=mode;
 window.dispatchEvent(new CustomEvent('robot:companion',{detail:{state:mode,level:0,cue:lastCue}}));
}
function remember(user,answer){history.push({role:'user',text:user.slice(0,600)},{role:'model',text:answer.slice(0,600)});if(history.length>6)history.splice(0,history.length-6);}
function unlock(){
 const AudioContext=window.AudioContext||window.webkitAudioContext;
 if(!AudioContext)throw new Error('Trình duyệt chưa hỗ trợ âm thanh. Hãy dùng Chrome hoặc Edge.');
 if(!context||context.state==='closed')context=new AudioContext();
 return context.resume();
}
$('#camera-start').addEventListener('click',async()=>{if(document.documentElement.classList?.contains('teaching'))return;try{await unlock();}catch(error){state('error',error.message);}});
async function post(path,payload,audio=false){
 request=new AbortController();
 const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-Robot-Client':'1'},body:JSON.stringify(payload),signal:AbortSignal.any([request.signal,AbortSignal.timeout(50000)])});
 if(!response.ok){let message='Không kết nối được Gemini.';try{message=(await response.json()).message||message;}catch{}throw new Error(message);}
 return audio?response.arrayBuffer():response.json();
}
function talking(active){window.dispatchEvent(new CustomEvent('robot:talking',{detail:active}));}
function ready(){
 if(!active)return;busy=false;paused=false;
 if(queuedWellness){const next=queuedWellness;queuedWellness=null;ask({kind:'wellness',cue:next});return;}
 ignoreUntil=performance.now()+350;segmenter?.setEnabled(true);pacer.listening(performance.now());$('#voice-retry').hidden=true;$('#user-state').textContent='Đang nghe bạn';state('listening','Đang nghe. Bạn có thể trả lời bằng tiếng Việt hoặc tiếng Nhật.');
}
function fail(error,mode='listen'){
 if(!active)return;companion.complete();busy=false;paused=true;segmenter?.setEnabled(false);retryMode=mode;
 $('#voice-retry').textContent=mode==='speech'?'Nghe lại câu hỏi':'Nói lại';$('#voice-retry').hidden=false;
 state('error',error.name==='TimeoutError'?'Gemini phản hồi chậm. Bạn có thể thử lại.':error.message);
}
async function speak(text,ticket){
 lastText=text;state('thinking','Đang chuẩn bị giọng Nhật…');
 const bytes=await post('/api/speech',{text},true);if(!active||ticket!==generation)return;
 const buffer=await context.decodeAudioData(bytes);if(!active||ticket!==generation)return;
 await context.resume();if(!active||ticket!==generation)return;const analyser=context.createAnalyser();analyser.fftSize=256;
 const source=context.createBufferSource();source.buffer=buffer;source.connect(analyser);analyser.connect(context.destination);playback=source;
 state('speaking','Robot bên phải đang nói. Hãy trả lời khi robot nói xong.');
 const samples=new Float32Array(analyser.fftSize);
 const tick=()=>{if(playback!==source||!active||ticket!==generation)return;analyser.getFloatTimeDomainData(samples);window.dispatchEvent(new CustomEvent('robot:companion',{detail:{state:'speaking',level:Math.min(1,rms(samples)*9+.03),cue:lastCue}}));animation=requestAnimationFrame(tick);};
 await new Promise((resolve,reject)=>{playbackDone=resolve;source.onended=()=>{cancelAnimationFrame(animation);source.disconnect();analyser.disconnect();if(playback===source){playback=null;playbackDone=null;}resolve();};try{source.start();tick();}catch(error){reject(error);}});
}
async function ask(prompt){
 if(!active||busy)return;const ticket=generation;busy=true;segmenter?.setEnabled(false);lastCue=prompt.cue||null;
 const kind=prompt.kind||'checkin';
 state('thinking',kind==='greeting'?'Robot đang chuẩn bị lời chào…':kind==='followup'?'Robot đang gợi tiếp câu chuyện…':kind==='wellness'?'Mimo đang gửi nhắc nhở chăm sóc…':'Robot nhận thấy nét mặt thay đổi và đang hỏi thăm…');
 try{
  const data=await post('/api/chat',{kind,...(prompt.cue?{cue:prompt.cue}:{}),history:[...history]});if(!active||ticket!==generation)return;
  $('#robot-message').textContent=data.text;remember(kind==='greeting'?'会話を始める':kind==='followup'?'しばらく返答がない。返事を強要せず、直前の話題に沿って一度だけ話しかける。':kind==='wellness'?(prompt.ja||prompt.cue):cueText[prompt.cue],data.text);
  if(data.action||data.notes!==undefined||data.reminders!==undefined)window.dispatchEvent(new CustomEvent('robot:action',{detail:{action:data.action||null,notes:data.notes,reminders:data.reminders}}));
  try{await speak(data.text,ticket);}catch(error){if(ticket===generation)fail(error,'speech');return;}
  if(ticket===generation){companion.complete();ready();}
 }catch(error){if(ticket===generation)fail(error);}
}
async function replyVoice(wav){
 talking(false);
 if(!active||busy)return;const ticket=generation;busy=true;segmenter?.setEnabled(false);state('thinking','Đã nghe xong. Gemini đang hiểu lời bạn nói…');
 try{
  const data=await post('/api/voice',{audio:asBase64(wav),history:[...history]});if(!active||ticket!==generation)return;
  if(!data.transcript||!data.text){emptyTurns++;if(emptyTurns>=2){fail(new Error('Chưa nghe rõ giọng nói. Bạn bấm Nói lại rồi nói gần micro hơn.'));return;}ready();return;}
  emptyTurns=0;$('#your-message').textContent=data.transcript;companion.reply(data.transcript,performance.now());pacer.answered(companion.lastReplyIntent,performance.now());$('#robot-message').textContent=data.text;remember(data.transcript,data.text);
  if(data.action||data.notes!==undefined||data.reminders!==undefined)window.dispatchEvent(new CustomEvent('robot:action',{detail:{action:data.action||null,notes:data.notes,reminders:data.reminders}}));
  try{await speak(data.text,ticket);}catch(error){if(ticket===generation)fail(error,'speech');return;}
  if(ticket===generation)ready();
 }catch(error){if(ticket===generation)fail(error);}
}
function stop(){
 talking(false);
 clearInterval(silenceTimer);silenceTimer=null;lastFaceAt=-Infinity;queuedWellness=null;wellnessCooldowns.clear();
 active=false;busy=false;paused=false;generation++;request?.abort();request=null;cancelAnimationFrame(animation);segmenter?.setEnabled(false);
 try{playback?.stop();}catch{}playbackDone?.();playbackDone=null;playback=null;
 if(processor)processor.onaudioprocess=null;for(const node of [mic,processor,muter])try{node?.disconnect();}catch{}
 if(context&&context.state!=='closed')context.close().catch(()=>{});context=null;segmenter=null;mic=null;processor=null;muter=null;history.length=0;
 $('#voice-retry').hidden=true;state('idle','');
}
async function begin(stream){
 const ticket=++generation;active=true;busy=false;paused=false;emptyTurns=0;lastCue=null;history.length=0;companion=new Companion();pacer=new ConversationPacer();
 await unlock();if(!active||ticket!==generation)return;
 if(!stream.getAudioTracks().length)throw new Error('Chưa có tín hiệu micro. Hãy cho phép micro rồi thử lại.');
 mic=context.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));processor=context.createScriptProcessor(4096,1,1);muter=context.createGain();muter.gain.value=0;
 segmenter=new VoiceSegmenter({sampleRate:context.sampleRate,onStart:()=>{talking(true);pacer.speaking();$('#user-state').textContent='Bạn đang nói…';state('listening','Đang nghe bạn. Ngừng nói một chút để robot trả lời.');},onSegment:replyVoice});
 processor.onaudioprocess=event=>{if(active&&!busy&&performance.now()>=ignoreUntil)segmenter.process(event.inputBuffer.getChannelData(0),performance.now());};
 mic.connect(processor);processor.connect(muter);muter.connect(context.destination);
 silenceTimer=setInterval(()=>{
  const now=performance.now();
  if(!active||busy||paused||segmenter?.recording||segmenter?.voiceSince!==null||now-lastFaceAt>2000)return;
  if(pacer.poll(now))ask({kind:'followup'});
 },500);
 await ask({kind:'greeting'});
}
window.addEventListener('robot:session',event=>{if(!event.detail.active){stop();return;}begin(event.detail.stream).catch(error=>{const message=error.message;stop();state('error',message);});});
window.addEventListener('robot:observation',event=>{
 if(!active)return;
 if(event.detail.motion)lastFaceAt=event.detail.now;else lastFaceAt=-Infinity;
 if(busy||paused||segmenter?.recording||segmenter?.voiceSince!==null)return;
 const prompt=companion.observe(event.detail.motion,event.detail.now,event.detail.emotion,event.detail.cue);if(prompt)ask(prompt);
});
window.addEventListener('robot:wellness',event=>{
 const detail=event.detail||{};
 const cue=detail.cue;if(!cue)return;
 const now=performance.now();
 const cooldown=WELLNESS_COOLDOWNS[cue]??90000;
 const last=wellnessCooldowns.get(cue);
 if(last!==undefined&&now-last<cooldown)return;
 wellnessCooldowns.set(cue,now);
 if(active&&voiceConfigured){
  if(!busy&&!paused&&!segmenter?.recording&&segmenter?.voiceSince===null){
   ask({kind:'wellness',cue,ja:detail.ja});
  }else if(busy){
   queuedWellness=cue;
  }
  return;
 }
 if(detail.ja)$('#robot-message').textContent=detail.ja;
 if(detail.vi)$('#companion-state').textContent=detail.vi;
 lastCue=cue;
 window.dispatchEvent(new CustomEvent('robot:companion',{detail:{state:'idle',level:0,cue}}));
});
$('#voice-retry').addEventListener('click',async()=>{
 if(!active||busy)return;
 try{await unlock();if(retryMode==='speech'&&lastText){const ticket=generation;busy=true;segmenter?.setEnabled(false);await speak(lastText,ticket);if(ticket===generation){companion.complete();ready();}}else{emptyTurns=0;ready();}}catch(error){fail(error,retryMode);}
});
fetch('/api/status').then(response=>response.json()).then(data=>{voiceConfigured=!!data.configured;$('#chat-provider').textContent=data.configured?'Giọng Nhật qua Gemini':'Chưa cấu hình khóa Gemini trên máy chủ.';}).catch(()=>{$('#chat-provider').textContent='Hãy chạy bằng MO-ROBOT-CAMERA.bat để kết nối âm thanh.';});
