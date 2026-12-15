import {STATES} from './behavior.mjs';
import {personal,LABELS,Capture} from './personal.mjs';

const $=s=>document.querySelector(s);
const toggle=$('#teach-toggle'),panel=$('#lesson'),select=$('#lesson-label'),capture=$('#capture');
const meter=$('#sample-progress'),guide=$('#lesson-guide'),result=$('#lesson-result');
const profileSelect=$('#profile-select'),profileCreate=$('#profile-create'),profileDelete=$('#profile-delete');
const profileExport=$('#profile-export'),profileImport=$('#profile-import'),profileFile=$('#profile-file');
const profileNewBox=$('#profile-new-box'),profileNewName=$('#profile-new-name'),profileNewSave=$('#profile-new-save'),profileNewCancel=$('#profile-new-cancel');
const labelName=key=>({sadLike:'Buồn',smiling:'Vui · cười',fear:'Lo lắng',yawn:'Ngáp'}[key]||STATES[key][0]);
let latest=null,recording=null,deletion=null,inLesson=false;
function renderProfiles(){
 if(!profileSelect)return;
 const list=personal.profiles||[];
 profileSelect.replaceChildren();
 if(!list.length){
  profileSelect.append(new Option('Mặc định (trình duyệt)','default'));
  profileSelect.value='default';
  if(profileDelete)profileDelete.disabled=true;
  return;
 }
 for(const item of list){
  const total=Object.values(item.samples||{}).reduce((s,g)=>s+(Array.isArray(g)?g.length:0),0);
  profileSelect.append(new Option(item.name+(total?' ('+total+')':''),item.id));
 }
 profileSelect.value=personal.activeProfileId||list[0].id;
 if(profileDelete)profileDelete.disabled=list.length<=1||!!recording;
}
function status(message){
 if(guide.textContent!==message)guide.textContent=message;
}
function counts(){
 const label=select.value||'sadLike';
 select.replaceChildren();
 for(const key of LABELS){
  const n=personal.count(key);
  select.append(new Option(labelName(key)+(n?' · '+n:''),key));
 }
 select.value=label;
 const n=personal.count(label);
 const inactive=personal.count('neutral');
 $('#learned-total').textContent=inactive?personal.total+' mẫu đang dùng · '+inactive+' mẫu cũ đã tắt':personal.total+' mẫu đã lưu';
 $('#lesson-count').textContent=labelName(label)+' · '+n+'/8 mẫu';
 $('#undo-sample').disabled=$('#forget-label').disabled=!n;
 $('#forget-all').disabled=!personal.hasStoredSamples;
}
function controls(){
 select.disabled=!!recording;
 capture.disabled=!recording&&(!latest?.motion||!latest.quality||latest.progress<5000);
 capture.textContent=recording?'Hủy ghi mẫu':personal.count(select.value)?'Thêm mẫu':'Ghi mẫu';
 meter.hidden=!recording;
 $('.memory-tools').hidden=!personal.hasStoredSamples||!!recording||deletion!==null;
 $('#forget-confirm').hidden=deletion===null;
}
function cancel(){
 recording=null;meter.value=0;deletion=null;controls();
}
function prompt(){
 if(!latest)status('Bật camera rồi thả lỏng mặt trong 5 giây đầu.');
 else if(!latest.motion||!latest.quality)status('Nhìn thẳng, đưa mặt gần và đủ sáng để tiếp tục.');
 else if(latest.progress<5000)status('Chờ thanh hiệu chỉnh đầy rồi mới làm biểu cảm.');
 else if(select.value==='sadLike')status('Bấm “'+capture.textContent+'” rồi làm nét buồn tự nhiên, dù chỉ hơi buồn. Giữ khoảng 2 giây khi thanh chạy.');
 else status('Bấm “'+capture.textContent+'”, làm nét mặt “'+labelName(select.value)+'” rồi giữ khoảng 2 giây khi Mimo đang học.');
}
function finishCapture(){
 const label=recording.label;
 try{
  personal.learn(label,recording.frames);
  counts();
  result.textContent='Đã học “'+labelName(label)+'”. Thả lỏng rồi làm lại để kiểm tra. '+(personal.count(label)<3?'Bạn có thể thêm mẫu nhẹ hoặc rõ hơn.':'Mimo sẽ dùng mẫu này ở những lần sau.');
 }catch(error){result.textContent=error.message;}
 cancel();prompt();
}
toggle.onclick=()=>{
 inLesson=!inLesson;
 if(!$('#demo').hidden)$('#demo-toggle').click();
 document.documentElement.classList.toggle('teaching',inLesson);
 window.dispatchEvent(new CustomEvent('robot:lesson',{detail:inLesson}));
 latest=null;panel.hidden=!inLesson;
 if(inLesson)capture.before($('#camera-start'));
 else $('.buttons').prepend($('#camera-start'));
 toggle.setAttribute('aria-expanded',String(inLesson));
 toggle.lastChild.textContent=inLesson?'Học xong':'Dạy Mimo';
 $('h1').textContent=inLesson?'Dạy biểu cảm':'Phòng tương tác';
 result.textContent='';counts();cancel();prompt();
 window.scrollTo({top:0});
};
select.onchange=()=>{result.textContent='';counts();cancel();prompt();};
capture.onclick=()=>{
 if(recording){cancel();status('Đã hủy. Bạn có thể ghi lại khi sẵn sàng.');return;}
 if(!inLesson||!latest?.motion||latest.simulation||latest.progress<5000||!latest.quality)return;
 result.textContent='';deletion=null;
 recording=new Capture(select.value,performance.now());
 controls();status('Chuẩn bị · Làm nét mặt “'+labelName(select.value)+'”');
};
window.addEventListener('robot:frame',({detail:f})=>{
 if(!inLesson||f.simulation)return;
 const wasReady=!!latest?.motion&&latest.quality&&latest.progress===5000;
 latest=f.state==='idle'?null:f;
 if(!latest){cancel();prompt();return;}
 if(!recording){
  const ready=!!f.motion&&f.quality&&f.progress===5000;
  if(ready!==wasReady||f.changed){controls();prompt();}
  return;
 }
 const step=recording.push(f);meter.value=step.progress;
 if(step.complete)finishCapture();
 else status(step.message+' · '+labelName(recording.label));
});
function forget(label,one=false){
 try{personal.remove(label,one);result.textContent=label===null?'Đã xóa toàn bộ mẫu cá nhân.':'Đã cập nhật các mẫu “'+labelName(label)+'”.';}
 catch(error){result.textContent=error.message;}
 counts();cancel();prompt();
}
$('#undo-sample').onclick=()=>forget(select.value,true);
function confirmDelete(all){
 deletion=all?'all':select.value;
 $('#forget-question').textContent=all?'Xóa toàn bộ mẫu đã dạy?':'Xóa tất cả mẫu “'+labelName(select.value)+'”?';
 controls();
}
$('#forget-label').onclick=()=>confirmDelete(false);
$('#forget-all').onclick=()=>confirmDelete(true);
$('#confirm-forget').onclick=()=>{if(deletion!==null)forget(deletion==='all'?null:deletion);};
$('#cancel-forget').onclick=cancel;
if(profileSelect){
 profileSelect.onchange=async()=>{
  if(recording||!personal.serverSynced)return;
  try{
   await personal.switchProfile(profileSelect.value);
   counts();controls();
   result.textContent='Đã chuyển sang hồ sơ “'+(personal.profiles.find(p=>p.id===personal.activeProfileId)?.name||'')+'”.';
  }catch(error){result.textContent=error.message;}
 };
}
if(profileCreate&&profileNewBox){
 profileCreate.onclick=()=>{profileNewBox.hidden=false;if(profileNewName){profileNewName.value='';profileNewName.focus?.();}};
 if(profileNewCancel)profileNewCancel.onclick=()=>{profileNewBox.hidden=true;};
 if(profileNewSave)profileNewSave.onclick=async()=>{
  const name=(profileNewName?.value||'').trim()||'Hồ sơ mới';
  try{
   await personal.createProfile(name);
   profileNewBox.hidden=true;
   renderProfiles();counts();controls();
   result.textContent='Đã tạo và kích hoạt hồ sơ “'+name+'”.';
  }catch(error){result.textContent=error.message;}
 };
}
if(profileDelete){
 profileDelete.onclick=async()=>{
  if(!personal.serverSynced||(personal.profiles?.length||0)<=1)return;
  try{
   await personal.deleteProfile(personal.activeProfileId);
   renderProfiles();counts();controls();
   result.textContent='Đã xóa hồ sơ cũ và chuyển về hồ sơ hiện tại.';
  }catch(error){result.textContent=error.message;}
 };
}
if(profileExport){
 profileExport.onclick=()=>{
  const data=personal.exportProfileData?personal.exportProfileData():{name:'Mặc định',samples:personal.samples};
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url;link.download='mimo-profile-'+Date.now()+'.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
 };
}
if(profileImport&&profileFile){
 profileImport.onclick=()=>profileFile.click?.();
 profileFile.onchange=async()=>{
  const file=profileFile.files?.[0];
  if(!file)return;
  try{
   const text=await file.text();
   await personal.importProfile(text);
   renderProfiles();counts();controls();
   result.textContent='Đã nhập hồ sơ JSON thành công.';
  }catch(error){result.textContent=error.message||'Tệp JSON hồ sơ không hợp lệ.';}
  profileFile.value='';
 };
}
window.addEventListener('robot:profile',()=>{renderProfiles();counts();controls();});
personal.loadProfiles?.().then(()=>{renderProfiles();counts();controls();});
renderProfiles();counts();controls();
