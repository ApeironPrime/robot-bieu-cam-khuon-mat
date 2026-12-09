import {Companion} from './companion.mjs';
const companion=new Companion();
const bubble=document.querySelector('#robot-message'),form=document.querySelector('#reply-form'),input=document.querySelector('#reply-text'),quick=document.querySelector('#quick-replies'),lastReply=document.querySelector('#your-message'),provider=document.querySelector('#chat-provider');
const history=[];let busy=false;
const cueText={sadLike:'悲しそうに見える表情（推定）',smiling:'笑顔（推定）',tenseLike:'緊張していそうな表情（推定）',surprised:'驚いたような表情（推定）',eyesClosed:'両目を数秒閉じている'};
function show(text){bubble.textContent=text;}
function setBusy(value){busy=value;form.setAttribute('aria-busy',String(value));for(const el of form.querySelectorAll('input,button'))el.disabled=value;for(const button of quick.querySelectorAll('button'))button.disabled=value;}
function remember(user,answer){history.push({role:'user',text:user.slice(0,600)},{role:'model',text:answer.slice(0,600)});if(history.length>6)history.splice(0,history.length-6);}
async function generate(payload,fallback){
 setBusy(true);provider.textContent='Gemini đang trả lời bằng tiếng Nhật…';
 try{
  const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json','X-Robot-Client':'1'},body:JSON.stringify({...payload,history:[...history]}),signal:AbortSignal.timeout(35000)});
  const data=await response.json();if(!response.ok||typeof data.text!=='string')throw new Error(data.message||'Gemini chưa trả về nội dung.');
  show(data.text);provider.textContent='Gemini · 日本語';remember(payload.kind==='checkin'?cueText[payload.cue]:payload.message,data.text);
 }catch(error){
  show(fallback);provider.textContent='Đang dùng câu mẫu tiếng Nhật. '+(error.name==='TimeoutError'?'Gemini phản hồi chậm.':error.message);remember(payload.kind==='checkin'?cueText[payload.cue]:payload.message,fallback);
 }finally{setBusy(false);}
}
window.addEventListener('robot:observation',async event=>{
 if(busy)return;
 const prompt=companion.observe(event.detail.motion,event.detail.now);if(!prompt)return;
 form.hidden=false;quick.hidden=false;show('少し待ってくださいね。');await generate({kind:'checkin',cue:prompt.cue},prompt.text);
});
async function reply(text){
 if(busy)return;
 const message=text.trim().slice(0,500),fallback=companion.reply(message,performance.now());if(!fallback)return;
 lastReply.textContent='あなた：'+message;lastReply.hidden=false;input.value='';quick.hidden=true;
 if(companion.lastReplyIntent==='defer'||companion.lastReplyIntent==='correction'){show(fallback);remember(message,fallback);provider.textContent='日本語 · 確認メッセージ';return;}
 show('少し待ってくださいね。');await generate({kind:'reply',message},fallback);
}
form.addEventListener('submit',event=>{event.preventDefault();return reply(input.value);});
for(const button of quick.querySelectorAll('button'))button.addEventListener('click',()=>reply(button.textContent));
fetch('/api/status').then(response=>response.json()).then(data=>{if(!busy)provider.textContent=data.configured?'Gemini · 日本語':'Chưa có khóa Gemini. Đang dùng câu mẫu tiếng Nhật.';}).catch(()=>{if(!busy)provider.textContent='Chạy ứng dụng bằng MO-ROBOT-CAMERA.bat để kết nối Gemini.';});
