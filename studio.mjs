import {FaceMachine,STATES} from './behavior.mjs';
import {neutralMotion} from './expression.mjs';
const $=s=>document.querySelector(s);
const machine=new FaceMachine();
const modelNames={neutral:'Trung tính',happiness:'Vui',sadness:'Buồn',surprise:'Bất ngờ',anger:'Giận',disgust:'Khó chịu',fear:'Lo lắng',contempt:'Khinh thường'};
const initial=['#your-message','#robot-message','#user-state','#companion-state'].map(s=>[$(s),$(s).textContent]);
let teaching=false;
let mode='idle',pose=null,lastTracked=null,start=0,previous=null,prevDraw=0,lastLog=-Infinity,nextReplay=0,talking=false;
const records=[],ticks=[],events=[];
const set=(s,v)=>{if($(s).textContent!==v)$(s).textContent=v;};
const emit=(name,detail)=>window.dispatchEvent(new CustomEvent('robot:'+name,{detail}));
function connection(text){set('#connection',text);}
for(const [j,h] of [5,10,19,31,16,41,23,13,26,15,7].entries()){
 const bar=document.createElement('i');bar.style.cssText='height:'+h+'px;color:hsl('+(185-j*1.6)+' 73% 71%);animation-delay:-'+j*.19+'s';
 if(j>5)bar.style.color=['#bfc6c8','#dfc1a3','#efb688','#efaa73','#f9b980'][j-6];
 $('#wave').append(bar);
}
function reset(source){
 mode=source;lastTracked=null;machine.reset(mode==='sim');start=performance.now();previous=null;prevDraw=0;lastLog=-Infinity;ticks.length=records.length=events.length=0;
 document.body.className=mode;$('#export').disabled=true;
 set('#source',mode==='live'?'Camera trực tiếp':'Dữ liệu mô phỏng');
 connection(mode==='live'?'Đã kết nối':'Đang mô phỏng');
 $('#replay').hidden=mode==='live';
 for(const [el,text] of initial)el.textContent=text;
}
function done(){
 mode='idle';talking=false;document.body.className='';connection('Chưa kết nối');
 for(const [el,text] of initial)el.textContent=text;
 $('#replay').hidden=false;$('#calibration').hidden=true;
 set('#expression-label','Chờ camera');set('#reaction-label','Sẵn sàng');
 $('.right').style.removeProperty('--tone');
 emit('frame',{state:'idle',motion:null,entered:performance.now()});
 if(records.length)drawStats(start+records.at(-1).ms);
 if(records.length)set('#source',records.at(-1).type==='sim'?'Mô phỏng · đã dừng':'Camera · đã dừng');
}
function read(motion,emotion,now,quality=true){
 const f=machine.update(motion,emotion,now,talking,quality);
 if(motion)lastTracked=f.motion;
 else if(f.state!=='away')f.motion=lastTracked;
 emit('frame',f);
 const [label,response,color]=STATES[f.state];
 if(mode==='live'){
  const waiting=f.progress<5000;
  if(!waiting&&previous==='calibrate')emit('calibrated',true);
  $('#calibration').hidden=!waiting;
  if(waiting){
   set('#calibration-text',motion?'Thả lỏng mặt, nhìn thẳng · '+Math.ceil((5000-f.progress)/1000)+' giây':'Đưa mặt vào giữa khung hình');
   $('progress').value=f.progress;
  }
  if(!teaching)emit('observation',{motion:waiting?null:motion,emotion,now,cue:f.state});
 }
 set('#expression-label',label+(f.personal?' · Đã học':''));
 if(previous!==f.state){set('#reaction-label',response);
  $('.right').style.setProperty('--tone',color);
  events.push({at:now,key:f.state});
  while(events.length>1&&events[1].at<now-60000)events.shift();
  if(mode==='sim'){
   set('#your-message',label);set('#user-state','Tín hiệu mô phỏng');
   set('#robot-message',scenes.find(s=>s[0]===f.state)?.[2]||'そばにいるよ。');set('#companion-state',response+' · Minh họa');
  }
 }
 if(teaching){previous=f.state;return;}
 if(mode==='live')ticks.push(now);
 while(ticks.length&&ticks[0]<now-2000)ticks.shift();
 const fps=ticks.length>1?Math.round(10000*(ticks.length-1)/(now-ticks[0]))/10:null;
 const best=emotion?Object.entries(emotion).sort((a,b)=>b[1]-a[1])[0]:null;
 if(now-lastLog>=250||previous!==f.state){
  const angles=pose?[pose.yaw,pose.pitch,pose.roll].map(v=>Math.round(v*180/Math.PI*10)/10):[];
  records.push({type:mode,ms:Math.round(now-start),state:f.state,label,response,personal:f.personal,model:best?.[0]||'',score:best?Number(best[1].toFixed(4)):null,hold:Math.round(f.held),fps,delay:f.latency===null?null:Math.round(f.latency),yaw:angles[0],pitch:angles[1],roll:angles[2],changes:Math.max(0,f.count-1),features:f.details.map(d=>d.label+' '+d.level).join(' | '),blinkL:motion?Math.round(f.motion.eyeBlinkLeft*100):null,blinkR:motion?Math.round(f.motion.eyeBlinkRight*100):null,smileL:motion?Math.round(f.motion.mouthSmileLeft*100):null,smileR:motion?Math.round(f.motion.mouthSmileRight*100):null});
  lastLog=now;$('#export').disabled=false;
 }
 if(!$('#demo').hidden&&(now-prevDraw>=220||previous!==f.state)){drawStats(now);prevDraw=now;}
 previous=f.state;
}
function drawStats(now){
 const r=records.at(-1);if(!r)return;
 const values={face:r.label,response:r.response,score:r.model?modelNames[r.model]+' '+Math.round(r.score*100)+'%':'—',duration:(r.hold/1000).toFixed(1)+' s',fps:r.fps===null?'—':r.fps+' FPS',delay:r.delay===null?'—':r.delay+' ms',angle:r.yaw==null?'—':[r.yaw,r.pitch,r.roll].map(v=>v.toFixed(1)+'°').join(' / '),count:String(r.changes)};
 for(const [k,v] of Object.entries(values))set('#d-'+k,v);
 const details=$('#details');details.replaceChildren();
 if(!r.features)details.textContent=r.state==='calibrate'?'Đang lấy mốc khuôn mặt…':'Chưa có chuyển động rõ';
 else for(const part of r.features.split(' | ').slice(0,6)){
  const split=part.lastIndexOf(' '),level=Number(part.slice(split+1));
  const chip=document.createElement('span');
  chip.textContent=part.slice(0,split);chip.style.setProperty('--level',level+'%');
  chip.title='Cường độ tương đối '+level+'/100';details.append(chip);
 }
 const line=$('#timeline'),legend=$('#legend');line.replaceChildren();legend.replaceChildren();
 const counts=new Map();
 for(const [i,event] of events.entries()){
  const end=events[i+1]?.at??now;
  if(end<=now-60000)continue;
  const time=Math.max(0,end-Math.max(now-60000,event.at));
  const piece=document.createElement('div');piece.style.width=time/600+'%';piece.style.background=STATES[event.key][2];piece.title=STATES[event.key][0]+' · '+(time/1000).toFixed(1)+' s';line.append(piece);
  counts.set(event.key,(counts.get(event.key)||0)+1);
 }
 for(const [key,n] of counts){
  const item=document.createElement('span'),dot=document.createElement('i');dot.style.color=STATES[key][2];item.append(dot,STATES[key][0]+' × '+n);legend.append(item);
 }
}
window.addEventListener('robot:pose',e=>{pose=e.detail;});
window.addEventListener('robot:talking',e=>{talking=e.detail;});
window.addEventListener('robot:tracking',e=>{if(e.detail.active)reset('live');else if(mode==='live')done();});
window.addEventListener('robot:sample',e=>{if(mode==='live')read(e.detail.motion,e.detail.emotion,e.detail.now,e.detail.quality);});
$('#demo-toggle').onclick=()=>{
 const panel=$('#demo');panel.hidden=!panel.hidden;$('#demo-toggle').setAttribute('aria-expanded',String(!panel.hidden));
 document.querySelector('main').classList.toggle('presenting',!panel.hidden);
 if(!panel.hidden){
  drawStats(records.length?records.at(-1).ms+start:performance.now());
  if(window.innerWidth<960&&records.length)panel.scrollIntoView({block:'nearest'});
 }else window.scrollTo({top:0});
};
$('#help-button').onclick=()=>$('#guide').showModal();
$('#close-help').onclick=()=>$('#guide').close();
$('#export').onclick=()=>{
 if(!records.length)return;
 const cols=Object.keys(records[0]);
 const data=[cols.join(','),...records.map(row=>cols.map(k=>row[k]??'').join(','))].join('\r\n');
 const url=URL.createObjectURL(new Blob(['\uFEFF'+data],{type:'text/csv;charset=utf-8'}));
 const link=document.createElement('a');link.href=url;link.download='mimo-'+records[0].type+'-'+Date.now()+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
};
// Feed synthetic movements through the same classifier, debounce and actuators.
const scenes=[
 ['neutral',{},'こんにちは！'],
 ['softSmile',{mouthSmileLeft:.28,mouthSmileRight:.25,cheekSquintLeft:.16,cheekSquintRight:.16},'ふふっ、いいね。'],
 ['halfSmile',{mouthSmileLeft:.82,mouthSmileRight:.12,browOuterUpRight:.72,mouthDimpleLeft:.65,roll:-.12},'その笑顔、いいね。'],
 ['wink',{eyeBlinkLeft:1,mouthSmileLeft:.86,mouthSmileRight:.32,browOuterUpRight:.8,roll:-.18},'ウインク、上手だね！'],
 ['puff',{cheekPuff:.99,mouthPressLeft:.68,mouthPressRight:.69,eyeWideLeft:.32,eyeWideRight:.37},'ぷくっとしたね。'],
 ['oneBrow',{browOuterUpLeft:.95,browDownRight:.28,eyeSquintRight:.46,roll:.11},'どうしたの？'],
 ['raised',{browOuterUpLeft:.84,browOuterUpRight:.86,browInnerUp:.65,eyeWideLeft:.2,eyeWideRight:.19},'気になるの？'],
 ['wide',{eyeWideLeft:.88,eyeWideRight:.86,eyeLookOutLeft:.34,eyeLookInRight:.36},'何か見つけた？'],
 ['squint',{eyeSquintLeft:.85,eyeSquintRight:.76,cheekSquintLeft:.43,cheekSquintRight:.37,browDownLeft:.41,browDownRight:.44},'よく見てみよう。'],
 ['pressed',{mouthPressLeft:.9,mouthPressRight:.83,browDownLeft:.19,browDownRight:.21},'ゆっくりでいいよ。'],
 ['rolled',{mouthRollLower:.88,mouthRollUpper:.58,browOuterUpLeft:.22,browOuterUpRight:.22},'待っているね。'],
 ['funnel',{mouthFunnel:.91,jawOpen:.32,eyeWideLeft:.2,eyeWideRight:.2},'おおっ！'],
 ['sideMouth',{mouthRight:.82,jawRight:.38,browOuterUpLeft:.24,roll:-.08},'まねできたかな？'],
 ['smiling',{mouthSmileLeft:.9,mouthSmileRight:.89,eyeSquintLeft:.52,eyeSquintRight:.54,roll:.12},'いい笑顔だね！'],
 ['laughing',{mouthSmileLeft:.99,mouthSmileRight:.97,eyeSquintLeft:.82,eyeSquintRight:.86,cheekSquintLeft:.68,cheekSquintRight:.7,jawOpen:.63,pitch:-.12},'楽しいね！'],
 ['sadLike',{mouthFrownLeft:.9,mouthFrownRight:.87,browInnerUp:.91,pitch:.13},'何かあったの？'],
 ['surprised',{jawOpen:.72,eyeWideLeft:.87,eyeWideRight:.87,browInnerUp:.7,pitch:-.12},'びっくりしたね！'],
 ['tenseLike',{browDownLeft:.95,browDownRight:.92,mouthPressLeft:.8,mouthPressRight:.8,mouthFrownLeft:.24,mouthFrownRight:.24},'ゆっくり話してね。'],
 ['fear',{eyeWideLeft:.56,eyeWideRight:.56,browInnerUp:.6,mouthStretchLeft:.7,mouthStretchRight:.7,mouthFrownLeft:.25,mouthFrownRight:.25},'そばにいるよ。'],
 ['discomfort',{noseSneerLeft:.78,noseSneerRight:.75,mouthUpperUpLeft:.65,mouthUpperUpRight:.62,browDownLeft:.72,roll:-.11},'どうしたの？'],
 ['thoughtful',{roll:.23,eyeLookUpLeft:.9,eyeLookUpRight:.9},'考えごとかな？'],
 ['pucker',{mouthPucker:.9,narrowing:.9,roll:.06},'まねしてみたよ。'],
 ['yawn',{jawOpen:.7,eyeSquintLeft:.65,eyeSquintRight:.65},'少し休む？'],
 ['eyesClosed',{eyeBlinkLeft:1,eyeBlinkRight:1,pitch:.15},'おやすみ。']
];
function stopReplay(){
 if(mode!=='sim')return;
 clearInterval(nextReplay);done();set('#replay span','Xem mô phỏng');$('#camera-start').hidden=false;
 set('#camera-status','Đã dừng mô phỏng. Bật camera để tương tác trực tiếp.');
}
window.addEventListener('robot:lesson',event=>{teaching=event.detail;if(mode==='sim')stopReplay();});
$('#replay').onclick=()=>{
 if(mode==='sim'){stopReplay();return;}
 if(mode!=='idle'||$('#camera-start').hidden)return;
 reset('sim');$('#camera-start').hidden=true;set('#replay span','Dừng mô phỏng');
 set('#camera-status','Đang phát tình huống mẫu · Camera và micro đều tắt.');set('#voice-status','');
 const step=()=>{
  const now=performance.now(),elapsed=now-start,span=2400,index=Math.floor(elapsed/span)%scenes.length;
  const [key,patch]=scenes[index],phase=elapsed%span;
  const m=neutralMotion();
  const gain=Math.min(1,.5+phase/760,.5+(span-phase)/640);
  for(const [name,value] of Object.entries(patch))m[name]=value*gain;
  m.yaw=.14*Math.sin(elapsed/1600);
  if(key==='wink')m.eyeBlinkLeft=phase<680?1:0;
  if(key==='laughing')m.jawOpen+=.13*Math.sin(phase/85);
  read(m,null,now);
 };
 step();nextReplay=setInterval(step,60);
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopReplay();});
