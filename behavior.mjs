import {neutralMotion} from './expression.mjs';
import {expressionCue} from './companion.mjs';

// Label, observable response, LED color and minimum evidence duration (ms).
export const STATES={
 idle:['Chờ camera','Sẵn sàng','#ffb36b',0],
 away:['Đang tìm bạn','Chờ bạn','#9daec5',420],
 calibrate:['Đang hiệu chỉnh','Quan sát','#9dc6ff',0],
 neutral:['Thư giãn','Chú ý','#ffb36b',500],
 smiling:['Đang cười','Vui cùng bạn','#62edb3',280],
 sadLike:['Có vẻ buồn','Quan tâm','#74baff',650],
 tenseLike:['Cau mày','Trấn an','#adadff',550],
 surprised:['Ngạc nhiên','Bất ngờ','#ffce61',230],
 fear:['Có vẻ lo lắng','Động viên','#ab9dff',650],
 discomfort:['Nhăn mặt','Hỏi thăm','#fc9f85',600],
 eyesClosed:['Nhắm mắt','Thư giãn','#94a3ed',850],
 thoughtful:['Đang suy tư','Chờ lắng nghe','#7ed1f7',950],
 yawn:['Có vẻ đang ngáp','Nhắc nghỉ ngơi','#b7a4f8',1050],
 wink:['Nháy mắt','Nháy mắt đáp lại','#ff92bf',110],
 pucker:['Chu môi','Tinh nghịch','#ff93ab',350]
};
const limit=(v,a,b)=>Math.min(b,Math.max(a,v));
const avg=(m,name)=>(m[name+'Left']+m[name+'Right'])/2;
const corners=m=>(m.outer0Y+m.outer6Y)/2;
const keys=['mouthFrownLeft','mouthFrownRight','mouthSmileLeft','mouthSmileRight','browInnerUp','browDownLeft','browDownRight','eyeBlinkLeft','eyeBlinkRight','jawOpen','pitch','yaw','roll','lipCorner','sadness'];
export function baseline(samples){
 return Object.fromEntries(keys.map(k=>{
  const values=samples.map(s=>s[k]||0).sort((a,b)=>a-b);
  return [k,values[Math.floor(values.length/2)]||0];
 }));
}
export function classifyFace(m,emotion,base={},talking=false){
 const calibrated={...m};
 for(const k of keys.slice(0,10)){
  const floor=Math.min(.55,base[k]||0);
  calibrated[k]=limit((m[k]-floor)/(1-floor),0,1);
 }
 const f=calibrated,blink=avg(f,'eyeBlink'),wide=avg(f,'eyeWide'),smile=avg(f,'mouthSmile');
 const spread=Math.abs(f.eyeBlinkLeft-f.eyeBlinkRight);
 if(spread>.49&&Math.max(f.eyeBlinkLeft,f.eyeBlinkRight)>.62)return 'wink';
 if(!talking&&f.jawOpen>.55&&wide<.18&&smile<.28&&(blink>.24||avg(f,'eyeSquint')>.19))return 'yawn';
 if(blink>.72)return 'eyesClosed';
 if(smile>.38)return 'smiling';
 if(!talking&&f.mouthPucker>.58&&f.jawOpen<.36)return 'pucker';
 if(f.jawOpen>.38&&(wide>.22||f.browInnerUp>.42))return 'surprised';
 if(wide>.31&&f.browInnerUp>.25&&avg(f,'mouthStretch')>.28&&smile<.2)return 'fear';
 const bilateral=Math.min(f.mouthFrownLeft,f.mouthFrownRight);
 const droop=m.faceGeometry>.5&&Number.isFinite(base.lipCorner)&&corners(m)-base.lipCorner>.034;
 const sadScore=emotion?.sadness||0;
 const sadRise=sadScore>(base.sadness||0)+.13;
 if(!talking&&smile<.2&&f.jawOpen<.34&&(
   (bilateral>.10||droop)&&(f.browInnerUp>.10||bilateral>.32||(sadRise&&sadScore>.25))||
   (droop&&bilateral>.075)||(sadRise&&sadScore>.42&&f.browInnerUp>.12)))return 'sadLike';
 if(avg(f,'browDown')>.36&&avg(f,'mouthPress')>.14)return 'tenseLike';
 if(avg(f,'noseSneer')>.42&&avg(f,'mouthUpperUp')>.2)return 'discomfort';
 if(emotion&&Object.keys(emotion).length){
  const [[top,score],second]=Object.entries(emotion).sort((a,b)=>b[1]-a[1]);
  if(score>.51&&score-(second?.[1]||0)>.15){
   const found={anger:'tenseLike',fear:'fear',disgust:'discomfort',contempt:'discomfort',surprise:'surprised',sadness:'sadLike',happiness:'smiling'}[top];
   if(found&&(found!=='sadLike'||sadRise)&&(!talking||!['sadLike','surprised','discomfort'].includes(found)))return found;
  }
 }
 if(Math.abs(m.roll-(base.roll||0))>.15&&Math.max(avg(m,'eyeLookUp'),avg(m,'eyeLookIn'),avg(m,'eyeLookOut'))>.24)return 'thoughtful';
 const cue=expressionCue(f);
 return cue&&(!talking||cue!=='sadLike')?cue:'neutral';
}
export class FaceMachine{
 constructor(){this.reset();}
 reset(simulation=false){
  this.state='idle';this.entered=0;this.candidate=null;this.samples=[];this.progress=simulation?5000:0;
  this.base={};this.lastValid=null;this.last=null;this.lastFace=null;this.simulation=simulation;this.latency=null;this.count=0;
 }
 enter(key,now,latency=null){
  if(this.state!==key){this.state=key;this.entered=now;this.latency=latency;this.count++;}
  this.candidate=null;
 }
 update(m,emotion,now,talking=false){
  const gap=this.last===null?0:now-this.last;this.last=now;
  if(gap>500)this.candidate=null;
  if(!m){
   this.candidate=null;
   if(this.lastFace===null||now-this.lastFace>420)this.enter('away',now);
  }else{
   const step=this.lastValid===this.lastFace&&this.lastFace!==null?Math.min(150,now-this.lastFace):0;
   this.lastFace=now;
   if(this.progress<5000){
    this.enter('calibrate',now);
    if(gap<=500&&step<=gap&&Math.abs(m.yaw)<.45&&Math.abs(m.roll)<.4&&m.jawOpen<.38&&avg(m,'eyeBlink')<.6&&avg(m,'mouthSmile')<.45){
     this.lastValid=now;
     this.samples.push(Object.fromEntries(keys.map(k=>[k,k==='lipCorner'?corners(m):k==='sadness'?emotion?.sadness:m[k]])));
     this.progress=Math.min(5000,this.progress+step);
    }
    if(this.progress===5000){this.base=baseline(this.samples);this.samples=[];this.enter('neutral',now);}
   }else{
    const next=classifyFace(m,emotion,this.base,talking);
    if(this.state==='idle'||this.state==='away')this.enter('neutral',now);
    if(next===this.state)this.candidate=null;
    else{
     if(this.candidate!==next){this.candidate=next;this.since=now;}
     if(now-this.since>=STATES[next][3])this.enter(next,now,now-this.since);
    }
   }
  }
  const motion=m?{...m}:null;
  if(m)for(const k of ['pitch','roll','yaw'])motion[k]-=this.base[k]||0;

  return {state:this.state,changed:this.entered===now,entered:this.entered,held:now-this.entered,latency:this.latency,
   motion,now,emotion,progress:this.progress,simulation:this.simulation,count:this.count};
 }
}
export function responsePose(frame,voice,t,reduce=false){
 const m=neutralMotion(),state=frame.state,age=Math.max(0,t-frame.entered)/1000;
 const wave=reduce?0:Math.sin(age*6)*Math.exp(-age*1.8);
 const both=(key,v)=>{m[key+'Left']=m[key+'Right']=v;};
 m.yaw=-.19;m.roll=.045;both('mouthSmile',.32);
 switch(state){
  case 'smiling':both('mouthSmile',1);both('eyeSquint',.75);m.pitch=.13*wave;m.roll=.08;break;
  case 'sadLike':both('mouthSmile',0);both('mouthFrown',.62);m.browInnerUp=.95;m.roll=.21;m.pitch=.10;both('eyeSquint',.24);break;
  case 'tenseLike':both('mouthSmile',0);both('mouthFrown',.18);m.browInnerUp=.55;m.pitch=.08+.1*wave;m.roll=-.07;break;
  case 'surprised':both('eyeWide',1);m.browInnerUp=1;m.jawOpen=.58;m.pitch=-.12;m.roll=-.04;break;
  case 'fear':m.browInnerUp=.76;both('eyeWide',.38);m.pitch=.05+.1*wave;m.roll=.13;both('mouthSmile',.12);break;
  case 'discomfort':both('mouthSmile',.01);m.browOuterUpLeft=.95;m.roll=-.18;m.yaw=-.27;break;
  case 'eyesClosed':both('eyeBlink',.92);m.pitch=.16;both('mouthSmile',.14);break;
  case 'yawn':both('eyeSquint',.72);m.jawOpen=.37;m.pitch=.14;break;
  case 'thoughtful':m.roll=.19;m.browOuterUpRight=.88;both('eyeLookUp',.7);break;
  case 'wink':m.eyeBlinkRight=age<.52?1:0;both('mouthSmile',.8);m.roll=-.13;break;
  case 'pucker':m.mouthPucker=.96;m.roll=-.18;break;
  case 'away':both('eyeSquint',.65);both('mouthSmile',.02);m.pitch=.14;m.yaw=-.03;break;
  case 'calibrate':m.yaw=-.11;m.roll=0;break;
 }
 if(voice.state==='speaking'){m.mouthPucker=0;m.jawOpen=Math.max(.02,voice.level);}
 if(voice.state==='thinking')m.eyeLookUpLeft=m.eyeLookUpRight=.62;
 return m;
}
// All pose values are radians. The low pass and rate limits also apply to replay.
export function servo(current,target,dt){
 for(const [k,bound,speed] of [['yaw',.55,1.65],['pitch',.32,1.15],['roll',.36,1.5]]){
  const delta=limit(target[k]||0,-bound,bound)-current[k];
  current[k]+=limit(delta*(1-Math.exp(-dt/92)),-speed*dt/1000,speed*dt/1000);
 }
 return current;
}
