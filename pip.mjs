// Picture-in-Picture mode: Document PiP (preferred) with canvas-to-video PiP fallback.
const $=s=>document.querySelector(s);
const pipBtn=$('#pip-toggle');
const rightCard=$('.right');
const mimoStage=$('#mimo-stage');
const companionCanvas=$('#companion-face');

let pipWin=null,pipVideo=null,pipStream=null,pipTimer=0,observer=null,placeholder=null;
let currentMic={muted:false,available:false};
let currentPomo={running:false,phase:'idle',remainingMs:25*60000};
let alertTimeout=0;

function formatMs(ms){
 const total=Math.max(0,Math.ceil((ms||0)/1000));
 const m=String(Math.floor(total/60)).padStart(2,'0');
 const s=String(total%60).padStart(2,'0');
 return `${m}:${s}`;
}

function phaseLabel(phase,running){
 if(phase==='work')return running?'Tập trung':'Tạm dừng';
 if(phase==='shortBreak')return 'Nghỉ ngắn';
 if(phase==='longBreak')return 'Nghỉ dài';
 return 'Sẵn sàng';
}

function updateToggleButton(active){
 if(!pipBtn)return;
 pipBtn.setAttribute('aria-pressed',String(active));
 const span=pipBtn.querySelector('span');
 if(span)span.textContent=active?'Đóng PiP':'Cửa sổ nổi (PiP)';
}

function syncPipControls(){
 if(!pipWin||pipWin.closed)return;
 const doc=pipWin.document;
 const phaseEl=doc.getElementById('pip-pomo-phase');
 const timeEl=doc.getElementById('pip-pomo-time');
 const pomoBtn=doc.getElementById('pip-pomo-btn');
 const micBtn=doc.getElementById('pip-mic-btn');
 const msgJa=doc.getElementById('pip-msg-ja');
 const msgVi=doc.getElementById('pip-msg-vi');
 if(phaseEl)phaseEl.textContent=phaseLabel(currentPomo.phase,currentPomo.running);
 if(timeEl)timeEl.textContent=formatMs(currentPomo.remainingMs);
 if(pomoBtn)pomoBtn.textContent=currentPomo.running?'Tạm dừng':'Bắt đầu';
 if(micBtn){
  micBtn.disabled=!currentMic.available;
  micBtn.textContent=currentMic.muted?'Bật mic':'Tắt mic';
  micBtn.dataset.muted=String(currentMic.muted);
 }
 if(msgJa)msgJa.textContent=$('#robot-message')?.textContent||'';
 if(msgVi)msgVi.textContent=$('#companion-state')?.textContent||'';
}

function showPipAlert(text,tone='info'){
 if(!pipWin||pipWin.closed)return;
 const el=pipWin.document.getElementById('pip-alert');
 if(!el)return;
 clearTimeout(alertTimeout);
 el.textContent=text;
 el.dataset.tone=tone;
 el.hidden=!text;
 if(text)alertTimeout=setTimeout(()=>{if(el)el.hidden=true;},9000);
}

function closePipCleanup(){
 observer?.disconnect();observer=null;
 clearInterval(pipTimer);pipTimer=0;
 clearTimeout(alertTimeout);
 if(placeholder&&mimoStage){
  placeholder.replaceWith(mimoStage);
  placeholder=null;
 }else if(rightCard&&mimoStage&&!rightCard.contains(mimoStage)){
  rightCard.append(mimoStage);
 }
 if(pipStream){
  for(const t of pipStream.getTracks())t.stop();
  pipStream=null;
 }
 if(pipVideo){pipVideo.remove();pipVideo=null;}
 pipWin=null;
 updateToggleButton(false);
 window.dispatchEvent(new CustomEvent('robot:pip',{detail:{active:false,window:null}}));
}

async function openDocumentPip(){
 pipWin=await window.documentPictureInPicture.requestWindow({width:340,height:420});
 const doc=pipWin.document;
 doc.title='Mimo · Trợ lý để bàn';
 const link=doc.createElement('link');
 link.rel='stylesheet';
 link.href=new URL('studio.css',location.href).href;
 doc.head.append(link);
 const style=doc.createElement('style');
 style.textContent=`
  html,body{height:100%;margin:0;overflow:hidden;background:#0a101b;color:#eff5fc;font:500 13px/1.4 Manrope,"Segoe UI",sans-serif}
  .pip-shell{display:flex;flex-direction:column;height:100%;padding:10px 12px;gap:8px;box-sizing:border-box;background:radial-gradient(ellipse 80% 60% at 50% 35%,#172a3f,transparent),#0a101b}
  .pip-top{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border-radius:12px;background:#111b2a;border:1px solid #293648}
  .pip-pomo{display:flex;align-items:center;gap:8px;font-weight:700}
  #pip-pomo-phase{font-size:12px;color:#60e3ee;background:#132c39;padding:2px 8px;border-radius:999px}
  #pip-pomo-time{font-size:15px;font-variant-numeric:tabular-nums;color:#fff}
  #pip-alert{padding:6px 10px;border-radius:10px;background:#262f46;border:1px solid #74baff;color:#eef6ff;font-size:12px;font-weight:600}
  #pip-alert[data-tone=warn]{background:#3a272a;border-color:#ffb778;color:#ffe6d1}
  .pip-stage{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center}
  .pip-stage .viewport{height:185px;margin:0}
  .pip-stage .pose{min-height:22px;font-size:12px}
  .pip-caption{padding:8px 10px;border-radius:12px;background:#090f1ad8;border:1px solid #ffffff16;min-height:48px}
  #pip-msg-ja{font-size:13px;font-weight:700;color:#eff5fc;line-height:1.35}
  #pip-msg-vi{font-size:11px;color:#a0aec2;margin-top:2px}
  .pip-controls{display:grid;grid-template-columns:1fr 1fr auto;gap:6px}
  .pip-controls button{padding:7px 9px;font-size:12px;border-radius:10px;min-height:34px}
  #pip-mic-btn[data-muted=true]{color:#ffa599;border-color:#a25850;background:#372329}
 `;
 doc.head.append(style);

 const shell=doc.createElement('div');
 shell.className='pip-shell';
 shell.innerHTML=`
  <div class="pip-top">
   <div class="pip-pomo"><span id="pip-pomo-phase">Sẵn sàng</span><span id="pip-pomo-time">25:00</span></div>
   <span style="font-size:11px;color:#a0aec2">Mimo PiP</span>
  </div>
  <div id="pip-alert" hidden></div>
  <div class="pip-stage right" id="pip-stage-slot"></div>
  <div class="pip-caption">
   <div id="pip-msg-ja" lang="ja"></div>
   <div id="pip-msg-vi"></div>
  </div>
  <div class="pip-controls">
   <button class="primary" id="pip-pomo-btn">Bắt đầu</button>
   <button id="pip-mic-btn">Tắt mic</button>
   <button id="pip-close-btn">Đóng PiP</button>
  </div>
 `;
 doc.body.append(shell);

 if(mimoStage&&rightCard){
  placeholder=document.createElement('div');
  placeholder.className='pip-placeholder';
  placeholder.textContent='Mimo đang hiển thị ở cửa sổ nổi (PiP).';
  mimoStage.replaceWith(placeholder);
  doc.getElementById('pip-stage-slot').append(mimoStage);
 }

 doc.getElementById('pip-pomo-btn').onclick=()=>window.dispatchEvent(new CustomEvent('robot:pomodoro-toggle'));
 doc.getElementById('pip-mic-btn').onclick=()=>window.dispatchEvent(new CustomEvent('robot:mic-toggle'));
 doc.getElementById('pip-close-btn').onclick=()=>pipWin?.close();

 const jaEl=$('#robot-message'),viEl=$('#companion-state');
 observer=new MutationObserver(()=>syncPipControls());
 if(jaEl)observer.observe(jaEl,{childList:true,characterData:true,subtree:true});
 if(viEl)observer.observe(viEl,{childList:true,characterData:true,subtree:true});

 pipWin.addEventListener('pagehide',closePipCleanup);
 updateToggleButton(true);
 syncPipControls();
 window.dispatchEvent(new CustomEvent('robot:pip',{detail:{active:true,window:pipWin}}));
}

async function openVideoPipFallback(){
 if(!companionCanvas||typeof companionCanvas.captureStream!=='function'||!document.pictureInPictureEnabled){
  throw new Error('Trình duyệt này chưa hỗ trợ Picture-in-Picture.');
 }
 const comp=document.createElement('canvas');
 comp.width=340;comp.height=420;
 const ctx=comp.getContext('2d');
 const renderComposite=()=>{
  ctx.fillStyle='#0a101b';ctx.fillRect(0,0,340,420);
  ctx.fillStyle='#111b2a';ctx.fillRect(10,10,320,38);
  ctx.fillStyle='#60e3ee';ctx.font='700 14px sans-serif';
  ctx.fillText(`${phaseLabel(currentPomo.phase,currentPomo.running)} · ${formatMs(currentPomo.remainingMs)}`,22,34);
  if(companionCanvas.width&&companionCanvas.height){
   ctx.drawImage(companionCanvas,15,58,310,270);
  }
  ctx.fillStyle='#090f1a';ctx.fillRect(10,336,320,74);
  ctx.fillStyle='#eff5fc';ctx.font='600 13px sans-serif';
  const msg=($('#robot-message')?.textContent||'').slice(0,38);
  ctx.fillText(msg,20,364);
  ctx.fillStyle='#a0aec2';ctx.font='500 11px sans-serif';
  ctx.fillText(($('#companion-state')?.textContent||'').slice(0,46),20,388);
 };
 renderComposite();
 pipTimer=setInterval(renderComposite,42);
 pipStream=comp.captureStream(24);
 pipVideo=document.createElement('video');
 pipVideo.muted=true;pipVideo.playsInline=true;
 pipVideo.style.cssText='position:fixed;opacity:0;width:1px;height:1px;pointer-events:none';
 pipVideo.srcObject=pipStream;
 document.body.append(pipVideo);
 await pipVideo.play();
 await pipVideo.requestPictureInPicture();
 pipVideo.addEventListener('leavepictureinpicture',closePipCleanup,{once:true});
 updateToggleButton(true);
 window.dispatchEvent(new CustomEvent('robot:pip',{detail:{active:true,window:null}}));
}

async function togglePip(){
 if(pipWin&&!pipWin.closed){pipWin.close();return;}
 if(document.pictureInPictureElement){
  await document.exitPictureInPicture().catch(()=>{});
  closePipCleanup();
  return;
 }
 try{
  if(window.documentPictureInPicture?.requestWindow)await openDocumentPip();
  else await openVideoPipFallback();
 }catch(error){
  closePipCleanup();
  const status=$('#camera-status');
  if(status)status.textContent=error.message||'Không mở được cửa sổ nổi PiP.';
 }
}

if(pipBtn)pipBtn.addEventListener('click',togglePip);
window.addEventListener('robot:mic',e=>{currentMic={...currentMic,...e.detail};syncPipControls();});
window.addEventListener('robot:pomodoro',e=>{currentPomo={...currentPomo,...e.detail};syncPipControls();});
window.addEventListener('robot:wellness-ui',e=>{
 const d=e.detail||{};
 showPipAlert(d.vi||d.ja||'',d.cue==='pomodoroResume'?'info':'warn');
});
window.addEventListener('robot:reminder-due',e=>{
 const title=e.detail?.title||'';
 if(title)showPipAlert('⏰ Nhắc lịch: '+title,'warn');
});
