import {STATES} from './behavior.mjs';
import {personal,LABELS,Capture} from './personal.mjs';

const $=s=>document.querySelector(s);
const toggle=$('#teach-toggle'),panel=$('#lesson'),select=$('#lesson-label'),capture=$('#capture');
const meter=$('#sample-progress'),guide=$('#lesson-guide'),result=$('#lesson-result');
const labelName=key=>({sadLike:'Buồn',smiling:'Vui · cười',fear:'Lo lắng',yawn:'Ngáp'}[key]||STATES[key][0]);
let latest=null,recording=null,deletion=null,inLesson=false;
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
counts();controls();
