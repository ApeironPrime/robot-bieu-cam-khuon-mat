import {personal} from './personal.mjs';

const $=s=>document.querySelector(s);
const panel=$('#assistant-panel');
const panelToggle=$('#assistant-toggle');
const panelBody=$('#assistant-body');
const toast=$('#wellness-toast');
const toastTitle=$('#toast-title');
const toastText=$('#toast-text');
const toastClose=$('#toast-close');

const pomoPhaseEl=$('#pomo-phase');
const pomoTimeEl=$('#pomo-time');
const pomoCyclesEl=$('#pomo-cycles');
const pomoToggleBtn=$('#pomo-toggle');
const pomoResetBtn=$('#pomo-reset');
const pomoSkipBtn=$('#pomo-skip');

const setWork=$('#set-work');
const setShort=$('#set-short');
const setLong=$('#set-long');
const setEye2020=$('#set-eye2020');
const setSensitivity=$('#set-sensitivity');
const saveSettingsBtn=$('#save-focus-settings');

const ytBox=$('#youtube-fallback');
const ytLink=$('#youtube-link');
const notesList=$('#notes-list');
const noteInput=$('#note-input');
const noteTag=$('#note-tag');
const noteAddBtn=$('#note-add');

const remindersList=$('#reminders-list');
const remTitleInput=$('#reminder-title');
const remMinsInput=$('#reminder-minutes');
const remAddBtn=$('#reminder-add');

let notes=[],reminders=[],toastTimer=0,audioCtx=null;
const triggeringIds=new Set();

function formatMs(ms){
 const total=Math.max(0,Math.ceil((ms||0)/1000));
 return String(Math.floor(total/60)).padStart(2,'0')+':'+String(total%60).padStart(2,'0');
}

function formatDueTime(ms){
 try{
  return new Date(ms).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'});
 }catch{return '';}
}

function showToast(title,text,color='#74baff'){
 if(!toast)return;
 clearTimeout(toastTimer);
 if(toastTitle)toastTitle.textContent=title;
 if(toastText)toastText.textContent=text;
 toast.style.setProperty('--toast-color',color);
 toast.hidden=false;
 toastTimer=setTimeout(()=>{toast.hidden=true;},10000);
}

if(toastClose)toastClose.onclick=()=>{if(toast)toast.hidden=true;};

async function apiGet(path){
 const res=await fetch(path);
 if(!res.ok)throw new Error('Không tải được dữ liệu.');
 return res.json();
}

async function apiPost(path,payload,binary=false){
 const res=await fetch(path,{
  method:'POST',
  headers:{'Content-Type':'application/json','X-Robot-Client':'1'},
  body:JSON.stringify(payload),
 });
 if(!res.ok){
  let msg='Yêu cầu thất bại.';
  try{msg=(await res.json()).message||msg;}catch{}
  throw new Error(msg);
 }
 return binary?res.arrayBuffer():res.json();
}

function renderNotes(){
 if(!notesList)return;
 notesList.replaceChildren();
 if(!notes.length){
  const empty=document.createElement('li');
  empty.className='empty-item';
  empty.textContent='Chưa có ghi chú nào. Hãy nói “メモして” hoặc thêm thủ công.';
  notesList.append(empty);
  return;
 }
 for(const item of [...notes].reverse()){
  const li=document.createElement('li');
  li.className='list-item';
  const body=document.createElement('div');
  body.className='item-main';
  const text=document.createElement('span');
  text.textContent=item.content;
  body.append(text);
  if(item.tag){
   const tag=document.createElement('em');
   tag.className='item-tag';
   tag.textContent=item.tag;
   body.append(tag);
  }
  const del=document.createElement('button');
  del.className='mini-del';
  del.type='button';
  del.textContent='×';
  del.title='Xóa ghi chú';
  del.onclick=async()=>{
   try{
    const data=await apiPost('/api/notes',{action:'delete',id:item.id});
    notes=data.notes||[];
    renderNotes();
   }catch(err){showToast('Lỗi ghi chú',err.message,'#ffa39a');}
  };
  li.append(body,del);
  notesList.append(li);
 }
}

function renderReminders(){
 if(!remindersList)return;
 remindersList.replaceChildren();
 if(!reminders.length){
  const empty=document.createElement('li');
  empty.className='empty-item';
  empty.textContent='Chưa có nhắc lịch. Hãy nói “15分後に…教えて” hoặc thêm bên dưới.';
  remindersList.append(empty);
  return;
 }
 for(const item of reminders){
  const li=document.createElement('li');
  li.className='list-item'+(item.done?' is-done':'');
  const body=document.createElement('div');
  body.className='item-main';
  const title=document.createElement('span');
  title.textContent=item.title;
  const meta=document.createElement('small');
  meta.textContent=(item.done?'Đã nhắc · ':'Lúc ')+formatDueTime(item.dueAt);
  body.append(title,meta);

  const actions=document.createElement('div');
  actions.className='item-actions';
  if(!item.done){
   const doneBtn=document.createElement('button');
   doneBtn.className='mini-btn';
   doneBtn.type='button';
   doneBtn.textContent='✓';
   doneBtn.title='Đánh dấu đã xong';
   doneBtn.onclick=async()=>{
    try{
     const data=await apiPost('/api/reminders',{action:'complete',id:item.id,done:true});
     reminders=data.reminders||[];
     renderReminders();
    }catch(err){showToast('Lỗi nhắc lịch',err.message,'#ffa39a');}
   };
   actions.append(doneBtn);
  }
  const del=document.createElement('button');
  del.className='mini-del';
  del.type='button';
  del.textContent='×';
  del.title='Xóa nhắc lịch';
  del.onclick=async()=>{
   try{
    const data=await apiPost('/api/reminders',{action:'delete',id:item.id});
    reminders=data.reminders||[];
    renderReminders();
   }catch(err){showToast('Lỗi nhắc lịch',err.message,'#ffa39a');}
  };
  actions.append(del);
  li.append(body,actions);
  remindersList.append(li);
 }
}

function handleYoutubeAction(action){
 if(!action?.url)return;
 if(ytBox&&ytLink){
  ytLink.href=action.url;
  ytLink.textContent='Mở YouTube: '+(action.query||'Nhạc nền');
  ytBox.hidden=false;
 }
 const opened=window.open(action.url,'_blank','noopener,noreferrer');
 if(!opened){
  showToast('Trình duyệt chặn tab mới','Bấm nút “Mở YouTube” trong bảng Trợ lý để nghe: '+(action.query||''),'#ffb778');
 }
}

async function speakReminderJapanese(title){
 try{
  const AudioCtx=window.AudioContext||window.webkitAudioContext;
  if(!AudioCtx)return;
  const bytes=await apiPost('/api/speech',{text:`時間ですよ。「${title}」の時間です。`},true);
  if(!audioCtx||audioCtx.state==='closed')audioCtx=new AudioCtx();
  await audioCtx.resume();
  const buffer=await audioCtx.decodeAudioData(bytes);
  const src=audioCtx.createBufferSource();
  src.buffer=buffer;
  src.connect(audioCtx.destination);
  src.start();
 }catch{}
}

async function checkDueReminders(){
 const now=Date.now();
 for(const item of reminders){
  if(item.done||item.dueAt>now||triggeringIds.has(item.id))continue;
  triggeringIds.add(item.id);
  try{
   const data=await apiPost('/api/reminders',{action:'complete',id:item.id,done:true});
   reminders=data.reminders||reminders.map(r=>r.id===item.id?{...r,done:true}:r);
   renderReminders();
   showToast('⏰ Đến giờ nhắc lịch',`「${item.title}」 (${formatDueTime(item.dueAt)})`,'#ffb778');
   window.dispatchEvent(new CustomEvent('robot:reminder-due',{detail:{id:item.id,title:item.title}}));
   speakReminderJapanese(item.title);
  }catch{}finally{
   triggeringIds.delete(item.id);
  }
 }
}

function syncSettingsInputs(settings){
 if(!settings)return;
 if(setWork)setWork.value=settings.workMinutes??25;
 if(setShort)setShort.value=settings.shortBreakMinutes??5;
 if(setLong)setLong.value=settings.longBreakMinutes??15;
 if(setEye2020)setEye2020.value=settings.eye2020Minutes??20;
 if(setSensitivity)setSensitivity.value=settings.eyeRubSensitivity??'medium';
}

if(panelToggle&&panelBody){
 panelToggle.onclick=()=>{
  const expanded=panelToggle.getAttribute('aria-expanded')==='true';
  panelToggle.setAttribute('aria-expanded',String(!expanded));
  panelBody.hidden=expanded;
 };
}

if(pomoToggleBtn)pomoToggleBtn.onclick=()=>window.dispatchEvent(new CustomEvent('robot:pomodoro-toggle'));
if(pomoResetBtn)pomoResetBtn.onclick=()=>window.dispatchEvent(new CustomEvent('robot:pomodoro-reset'));
if(pomoSkipBtn)pomoSkipBtn.onclick=()=>window.dispatchEvent(new CustomEvent('robot:pomodoro-skip'));

if(saveSettingsBtn){
 saveSettingsBtn.onclick=async()=>{
  try{
   await personal.updateSettings({
    workMinutes:Number(setWork?.value)||25,
    shortBreakMinutes:Number(setShort?.value)||5,
    longBreakMinutes:Number(setLong?.value)||15,
    eye2020Minutes:Number(setEye2020?.value)||20,
    eyeRubSensitivity:setSensitivity?.value||'medium',
   });
   showToast('Đã lưu cài đặt','Cập nhật bộ đếm Pomodoro và độ nhạy phát hiện dụi mắt.','#62edb3');
  }catch(err){showToast('Lỗi cài đặt',err.message,'#ffa39a');}
 };
}

if(noteAddBtn&&noteInput){
 const submitNote=async()=>{
  const content=noteInput.value.trim();
  if(!content)return;
  try{
   const data=await apiPost('/api/notes',{action:'add',content,tag:noteTag?.value.trim()||''});
   notes=data.notes||[];
   noteInput.value='';if(noteTag)noteTag.value='';
   renderNotes();
  }catch(err){showToast('Lỗi ghi chú',err.message,'#ffa39a');}
 };
 noteAddBtn.onclick=submitNote;
 noteInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();submitNote();}});
}

if(remAddBtn&&remTitleInput){
 const submitReminder=async()=>{
  const title=remTitleInput.value.trim();
  const mins=Math.max(1,Math.min(1440,Number(remMinsInput?.value)||15));
  if(!title)return;
  try{
   const data=await apiPost('/api/reminders',{action:'add',title,dueAt:Date.now()+mins*60000});
   reminders=data.reminders||[];
   remTitleInput.value='';
   renderReminders();
  }catch(err){showToast('Lỗi nhắc lịch',err.message,'#ffa39a');}
 };
 remAddBtn.onclick=submitReminder;
 remTitleInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();submitReminder();}});
}

window.addEventListener('robot:pomodoro',e=>{
 const d=e.detail||{};
 const labels={idle:'Sẵn sàng',work:d.running?'Đang tập trung':'Tạm dừng',shortBreak:'Nghỉ ngắn',longBreak:'Nghỉ dài'};
 if(pomoPhaseEl)pomoPhaseEl.textContent=labels[d.phase]||'Sẵn sàng';
 if(pomoTimeEl)pomoTimeEl.textContent=formatMs(d.remainingMs);
 if(pomoCyclesEl)pomoCyclesEl.textContent=`Chu kỳ: ${d.completedCycles||0}`;
 if(pomoToggleBtn)pomoToggleBtn.textContent=d.running?'Tạm dừng':'Bắt đầu';
});

window.addEventListener('robot:profile',e=>syncSettingsInputs(e.detail?.settings));

window.addEventListener('robot:wellness-ui',e=>{
 const d=e.detail||{};
 showToast(d.ja||'Mimo nhắc bạn',d.vi||'',d.color||'#74baff');
 const right=$('.right');
 if(right&&d.color)right.style.setProperty('--tone',d.color);
});

window.addEventListener('robot:action',e=>{
 const d=e.detail||{};
 if(Array.isArray(d.notes)){notes=d.notes;renderNotes();}
 if(Array.isArray(d.reminders)){reminders=d.reminders;renderReminders();}
 if(d.action?.type==='open_youtube')handleYoutubeAction(d.action);
});

syncSettingsInputs(personal.settings);
Promise.allSettled([apiGet('/api/notes'),apiGet('/api/reminders')]).then(([nRes,rRes])=>{
 if(nRes.status==='fulfilled'&&Array.isArray(nRes.value.notes)){notes=nRes.value.notes;renderNotes();}
 if(rRes.status==='fulfilled'&&Array.isArray(rRes.value.reminders)){reminders=rRes.value.reminders;renderReminders();}
});
setInterval(checkDueReminders,5000);
