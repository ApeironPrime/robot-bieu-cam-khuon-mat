import {neutralMotion,BLENDSHAPES} from './expression.mjs';
import {expressionCue} from './companion.mjs';
import {personal} from './personal.mjs';

// Label, observable response, LED color and minimum evidence duration (ms).
export const STATES={
 idle:['Chờ camera','Sẵn sàng','#ffb36b',0],
 away:['Đang tìm bạn','Chờ bạn','#9daec5',420],
 calibrate:['Đang hiệu chỉnh','Quan sát','#9dc6ff',0],
 neutral:['Đang quan sát','Chú ý','#ffb36b',500],
 smiling:['Đang cười','Vui cùng bạn','#62edb3',280],
 sadLike:['Có vẻ buồn','Quan tâm','#74baff',650],
 tenseLike:['Cau mày','Trấn an','#adadff',550],
 surprised:['Ngạc nhiên','Bất ngờ','#ffce61',230],
 fear:['Có vẻ lo lắng','Động viên','#ab9dff',650],
 discomfort:['Nhăn mặt','Hỏi thăm','#fc9f85',600],
 eyesClosed:['Nhắm mắt','Nghỉ mắt','#94a3ed',850],
 thoughtful:['Đang suy tư','Chờ lắng nghe','#7ed1f7',950],
 yawn:['Có vẻ đang ngáp','Nhắc nghỉ ngơi','#b7a4f8',1050],
 wink:['Nháy mắt','Nháy mắt đáp lại','#ff92bf',110],
 softSmile:['Cười nhẹ','Mỉm cười','#8ceac8',240],
 halfSmile:['Cười lệch','Cười tinh nghịch','#ffaaba',230],
 laughing:['Cười lớn','Cười cùng bạn','#65ebb3',220],
 puff:['Phồng má','Phồng má đáp lại','#ffab72',240],
 pressed:['Mím môi','Chú tâm','#a4befc',320],
 rolled:['Cuộn môi','Đợi bạn nói','#c0affe',330],
 funnel:['Tròn môi','Tròn môi theo','#71d9f2',240],
 sideMouth:['Lệch miệng','Bắt chước','#ffa39d',300],
 raised:['Nhướng mày','Tò mò','#ffcf70',200],
 oneBrow:['Nhướng một mày','Nghiêng đầu','#f5b4ff',210],
 squint:['Nheo mắt','Nhìn kỹ','#a2cbff',310],
 wide:['Mở to mắt','Chú ý hơn','#87ecfa',190],
 pucker:['Chu môi','Tinh nghịch','#ff93ab',350]
};
const limit=(v,a,b)=>Math.min(b,Math.max(a,v));
const avg=(m,name)=>(m[name+'Left']+m[name+'Right'])/2;
const corners=m=>(m.outer0Y+m.outer6Y)/2;
const sides=['Left','Right'];
const keys=[...Object.keys(neutralMotion()),'lipCorner','sadness'];
const unit=x=>limit(x,0,1);
const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)]||0;
export function baseline(samples){
 const base={noise:{}};
 for(const k of keys){
  const values=samples.map(s=>s[k]||0);
  base[k]=median(values);
  base.noise[k]=median(values.map(v=>Math.abs(v-base[k])));
 }
 return base;
}
// Median deviations are estimated per channel, not shared across the two eyes.
// Keep the measured contours, and amplify small *changes* only above the noise floor.
export function relativeMotion(m,base={}){
 const f={...m};
 if(!base.noise)return f;
 for(const key of BLENDSHAPES){
  const floor=Math.min(.85,base[key]+Math.min(.05,1.7*base.noise[key]));
  f[key]=unit((m[key]-floor)/(1-floor));
 }
 for(const k of ['pitch','yaw','roll','mouthShift'])f[k]-=base[k];
 const shift=(k,scale)=>{
  const diff=m[k]-base[k],dead=Math.min(.017,base.noise[k]*2+.002);
  return Math.sign(diff)*unit((Math.abs(diff)-dead)*scale);
 };
 const straight=Math.abs(f.yaw)<.35&&Math.abs(f.pitch)<.26;
 for(const side of sides){
  if(m.browGeometry>.5&&base.browGeometry>.5&&straight){
   const arch=shift('browHeight'+side,11),inner=shift('innerHeight'+side,12);
   f['browOuterUp'+side]=Math.max(f['browOuterUp'+side],arch);
   f['browDown'+side]=Math.max(f['browDown'+side],-inner);
   f['innerHeight'+side]=Math.max(0,inner);
  }else f['innerHeight'+side]=0;
  if(m.eyeGeometry>.5&&base['eyeAspect'+side]>.1){
   const ratio=m['eyeAspect'+side]/base['eyeAspect'+side];
   f['eyeAspect'+side]=limit(ratio*.27,0,.48);
   f['eyeBlink'+side]=Math.max(f['eyeBlink'+side],unit((.74-ratio)*1.65));
   f['eyeWide'+side]=Math.max(f['eyeWide'+side],unit((ratio-1.09)*1.55));
  }
  if(m.irisGeometry>.5&&base.irisGeometry>.5&&f['eyeBlink'+side]<.55){
   const x=shift('irisX'+side,5.6)*(side==='Left'?-1:1),y=shift('irisY'+side,6.5);
   for(const [k,value] of [['Out',x],['In',-x],['Down',y],['Up',-y]]){
    const name='eyeLook'+k+side;
    f[name]=unit(.52*f[name]+.73*Math.max(0,value));
   }
  }
  if(straight&&m.faceGeometry>.5&&base.faceGeometry>.5&&m.jawOpen<.48){
   const d=shift(side==='Left'?'outer6Y':'outer0Y',7.2);
   f['mouthSmile'+side]=Math.max(f['mouthSmile'+side],-d);
   f['mouthFrown'+side]=Math.max(f['mouthFrown'+side],d);
  }
 }
 f.browInnerUp=Math.max(f.browInnerUp,Math.min(f.innerHeightLeft,f.innerHeightRight));
 f.narrowing=0;
 f.lipGapChange=m.lipGap-base.lipGap;
 if(straight&&m.faceGeometry>.5&&base.faceGeometry>.5){
  // The raw pucker score can be high even at rest. Require a real decrease in
  // normalized lip width relative to this session's median, beyond camera noise.
  const loss=base.mouthWidth-m.mouthWidth;
  const noise=Math.max(.012,3*base.noise.mouthWidth);
  f.narrowing=base.mouthWidth>.12?unit((loss-noise)/(base.mouthWidth*.19)):0;
  f.mouthPucker*=unit((f.narrowing-.26)*2.4);
 }else f.mouthPucker=0;
 if(m.faceGeometry>.5&&base.faceGeometry>.5){
  // Center habitual lip asymmetry while retaining the gap between upper/lower lips.
  for(const i of [0,6]){
   const offset=limit(base['outer'+i+'Y'],-.055,.055);
   for(const key of ['outer','inner'])f[key+i+'Y']-=offset;
  }
 }
 return f;
}
export function classifyFace(m,emotion,base={},talking=false,f=relativeMotion(m,base)){
 const blink=avg(f,'eyeBlink'),wide=avg(f,'eyeWide'),smile=avg(f,'mouthSmile');
 const maxSmile=Math.max(f.mouthSmileLeft,f.mouthSmileRight),asymmetry=Math.abs(f.mouthSmileLeft-f.mouthSmileRight);
 const raised=Math.max(f.browOuterUpLeft,f.browOuterUpRight),pressed=avg(f,'mouthPress');
 const smileEyes=avg(f,'cheekSquint')+avg(f,'eyeSquint');
 const spread=Math.abs(f.eyeBlinkLeft-f.eyeBlinkRight);
 if(spread>.49&&Math.max(f.eyeBlinkLeft,f.eyeBlinkRight)>.62)return 'wink';
 if(!talking&&f.jawOpen>.55&&wide<.18&&smile<.28&&(blink>.24||avg(f,'eyeSquint')>.19))return 'yawn';
 if(smile>.47&&f.jawOpen>.29&&(!talking||smileEyes>.32))return 'laughing';
 if(blink>.72)return 'eyesClosed';
 if(!talking&&f.cheekPuff>.32&&f.jawOpen<.3)return 'puff';
 if(maxSmile>.32&&asymmetry>.23&&Math.abs(f.yaw)<.36)return 'halfSmile';
 if(smile>.38)return 'smiling';
 if(f.jawOpen>.38&&(wide>.22||f.browInnerUp>.42))return 'surprised';
 if(wide>.31&&f.browInnerUp>.25&&avg(f,'mouthStretch')>.28&&smile<.2)return 'fear';
 if(!talking&&f.mouthFunnel>.38&&f.jawOpen>.10)return 'funnel';
 if(!talking&&Math.max(f.mouthRollUpper,f.mouthRollLower)>.46&&f.jawOpen<.23)return 'rolled';
 if(!talking&&Math.max(Math.abs(f.jawRight-f.jawLeft),Math.abs(f.mouthLeft-f.mouthRight))>.32&&Math.abs(f.yaw)<.32)return 'sideMouth';
 const bilateral=Math.min(f.mouthFrownLeft,f.mouthFrownRight);
 const droop=m.faceGeometry>.5&&Number.isFinite(base.lipCorner)&&corners(m)-base.lipCorner>.034;
 const sadScore=emotion?.sadness||0;
 const sadRise=sadScore>(base.sadness||0)+.13;
 if(!talking&&smile<.2&&f.jawOpen<.34&&(
   (bilateral>.10||droop)&&(f.browInnerUp>.10||bilateral>.32||(sadRise&&sadScore>.25))||
   (bilateral>.055&&f.browInnerUp>.06&&smile<.08&&sadRise&&sadScore>.25)||
   (droop&&bilateral>.075)||(sadRise&&sadScore>.42&&f.browInnerUp>.12)))return 'sadLike';
 if(avg(f,'browDown')>.36&&avg(f,'mouthPress')>.14)return 'tenseLike';
 if(avg(f,'noseSneer')>.42&&avg(f,'mouthUpperUp')>.2)return 'discomfort';
 if(!talking&&pressed>.27&&f.jawOpen<.18)return 'pressed';
 if(raised>.29&&Math.abs(f.browOuterUpLeft-f.browOuterUpRight)>.23)return 'oneBrow';
 if(smile>.16&&(Math.min(f.mouthSmileLeft,f.mouthSmileRight)>.08||smileEyes>.23))return 'softSmile';
 if(Math.abs(f.roll)>.15&&Math.max(avg(f,'eyeLookUp'),avg(f,'eyeLookIn'),avg(f,'eyeLookOut'))>.24)return 'thoughtful';
 if(avg(f,'eyeSquint')>.38&&blink<.56&&(!talking||f.jawOpen<.45))return 'squint';
 if(wide>.38&&f.jawOpen<.35)return 'wide';
 if(raised>.38||f.browInnerUp>.43)return 'raised';
 if(!talking&&f.mouthPucker>.68&&f.jawOpen<.26&&smile<.12&&bilateral<.1&&
   f.narrowing>.47&&pressed<.18&&f.mouthFunnel<.34)return 'pucker';
 if(emotion&&Object.keys(emotion).length){
  const [[top,score],second]=Object.entries(emotion).sort((a,b)=>b[1]-a[1]);
  if(score>.51&&score-(second?.[1]||0)>.15){
   const found={anger:'tenseLike',fear:'fear',disgust:'discomfort',contempt:'discomfort',surprise:'surprised',sadness:'sadLike',happiness:'smiling'}[top];
   if(found&&(found!=='sadLike'||sadRise)&&(!talking||!['sadLike','surprised','discomfort'].includes(found)))return found;
  }
 }

 const cue=expressionCue(f);
 return cue&&(!talking||cue!=='sadLike')?cue:'neutral';
}
// Keep the simultaneously active regions separate from the one state used for speech.
export function facialDetails(f){
 if(!f)return [];
 const parts=[];
 const add=(label,amount,threshold)=>{if(amount>threshold)parts.push({label,level:Math.round(unit(amount)*100)});};
 const pair=(prefix,both,left,right,threshold)=>{
  const l=f[prefix+'Left'],r=f[prefix+'Right'];
  add(Math.abs(l-r)>.20?(l>r?left:right):both,Math.max(l,r),threshold);
 };
 pair('eyeBlink','Nhắm mắt','Nháy mắt trái','Nháy mắt phải',.54);
 pair('eyeSquint','Nheo mắt','Nheo trái','Nheo phải',.29);
 pair('eyeWide','Mở to mắt','Mở to mắt trái','Mở to mắt phải',.27);
 pair('browOuterUp','Nhướng mày','Nhướng mày trái','Nhướng mày phải',.22);
 pair('browDown','Cau mày','Hạ mày trái','Hạ mày phải',.29);
 add('Nâng giữa mày',f.browInnerUp,.19);
 pair('mouthSmile','Cười','Cười lệch trái','Cười lệch phải',.14);
 pair('mouthFrown','Trễ khóe môi','Trễ môi trái','Trễ môi phải',.10);
 add('Phồng má',f.cheekPuff,.22);if(f.narrowing>.47)add('Chu môi',f.mouthPucker,.55);add('Tròn môi',f.mouthFunnel,.29);
 add('Mím môi',avg(f,'mouthPress'),.21);add('Cuộn môi',Math.max(f.mouthRollLower,f.mouthRollUpper),.33);
 add('Há miệng',f.jawOpen,.21);add('Nhăn mũi',avg(f,'noseSneer'),.26);
 const shift=f.mouthLeft-f.mouthRight+f.jawLeft-f.jawRight;
 add(shift>0?'Lệch miệng trái':'Lệch miệng phải',Math.abs(shift),.26);
 add('Nghiêng đầu',Math.abs(f.roll)/.36,.32);
 if(Math.max(f.eyeBlinkLeft,f.eyeBlinkRight)<.48){
  const gaze=(f.eyeLookOutRight+f.eyeLookInLeft-f.eyeLookOutLeft-f.eyeLookInRight)/2;
  add(gaze>0?'Nhìn phải':'Nhìn trái',Math.abs(gaze),.31);
  const vertical=avg(f,'eyeLookDown')-avg(f,'eyeLookUp');
  add(vertical>0?'Nhìn xuống':'Nhìn lên',Math.abs(vertical),.32);
 }
 return parts.sort((a,b)=>b.level-a.level);
}
export class FaceMachine{
 constructor(memory=personal){this.memory=memory;this.reset();}
 reset(simulation=false){
  this.state='idle';this.entered=0;this.candidate=null;this.samples=[];this.progress=simulation?5000:0;
  this.base={};this.winkSide=null;this.lastValid=null;this.last=null;this.lastFace=null;this.simulation=simulation;this.latency=null;this.count=0;
 }
 enter(key,now,latency=null){
  if(this.state!==key){this.state=key;this.entered=now;this.latency=latency;this.count++;}
  this.candidate=null;
 }
 update(m,emotion,now,talking=false,quality=true){
  const gap=this.last===null?0:now-this.last;this.last=now;
  let motion=m?{...m}:null,match=null;
  if(gap>500)this.candidate=null;
  if(!m){
   this.candidate=null;
   if(this.lastFace===null||now-this.lastFace>420)this.enter('away',now);
  }else{
   const step=this.lastValid===this.lastFace&&this.lastFace!==null?Math.min(150,now-this.lastFace):0;
   this.lastFace=now;
   if(this.progress<5000){
    this.enter('calibrate',now);
    if(quality&&gap<=500&&step<=gap&&Math.abs(m.yaw)<.45&&Math.abs(m.roll)<.4&&m.jawOpen<.38&&avg(m,'eyeBlink')<.6&&avg(m,'mouthSmile')<.45){
     this.lastValid=now;
     this.samples.push(Object.fromEntries(keys.map(k=>[k,k==='lipCorner'?corners(m):k==='sadness'?emotion?.sadness:m[k]])));
     this.progress=Math.min(5000,this.progress+step);
    }
    if(this.progress===5000){this.base=baseline(this.samples);this.samples=[];motion=relativeMotion(m,this.base);this.enter('neutral',now);}
   }else{
    motion=relativeMotion(m,this.base);
    const standard=classifyFace(m,emotion,this.base,talking,motion);
    if(!this.simulation&&quality)match=this.memory?.match(motion,talking)??null;
    // An explicit wink or blink should remain visible when a slower expression is held.
    if(['wink','eyesClosed'].includes(standard)&&match!==standard)match=null;
    if(match==='pucker'&&standard!=='pucker'&&!(motion.narrowing>.36))match=null;
    const next=match||standard;
    if(this.state==='idle'||this.state==='away')this.enter('neutral',now);
    if(next===this.state&&this.candidate&&this.candidate!=='neutral'&&now-this.previousMatch<135){
     // Ignore a noisy frame but never switch without another matching observation.
     this.since+=Math.max(0,gap);
    }else if(next===this.state)this.candidate=null;
    else{
     this.previousMatch=now;
     if(this.candidate!==next){this.candidate=next;this.since=now;}
     if(now-this.since>=STATES[next][3]){
      this.winkSide=next==='wink'?(motion.eyeBlinkLeft>=motion.eyeBlinkRight?'Left':'Right'):null;
      this.enter(next,now,now-this.since);
     }
    }
   }
  }
  return {state:this.state,personal:match!==null&&match===this.state,quality,winkSide:this.winkSide,changed:this.entered===now,entered:this.entered,held:now-this.entered,latency:this.latency,
   details:this.progress===5000?facialDetails(motion):[],motion,now,emotion,progress:this.progress,simulation:this.simulation,count:this.count};
 }
}
export function responsePose(frame,voice,t,reduce=false){
 const m=neutralMotion(),state=frame.state,age=Math.max(0,t-frame.entered)/1000;
 const f=frame.motion||neutralMotion();
 const amount=Math.max(f.mouthSmileLeft,f.mouthSmileRight);
 const sign=f.mouthSmileLeft>f.mouthSmileRight?-1:1;
 const wave=reduce?0:Math.sin(age*6)*Math.exp(-age*1.8);
 const both=(key,v)=>{m[key+'Left']=m[key+'Right']=v;};
 m.yaw=-.19;m.roll=.045;both('mouthSmile',.32);
 switch(state){
  case 'softSmile':both('mouthSmile',.22+amount*.63);both('cheekSquint',.23);m.roll=.075;m.pitch=.045*wave;break;
  case 'halfSmile':m.mouthSmileLeft=.19+.8*f.mouthSmileRight;m.mouthSmileRight=.19+.8*f.mouthSmileLeft;
   if(Math.max(f.browOuterUpLeft,f.browOuterUpRight)<.24)m[sign<0?'browOuterUpRight':'browOuterUpLeft']=.66;m.roll=.145*sign;break;
  case 'laughing':both('mouthSmile',.98);both('eyeSquint',.91);both('cheekSquint',.9);
   m.jawOpen=.28+f.jawOpen*.45+.13*wave;m.pitch=-.06+.16*wave;m.roll=-.08;break;
  case 'smiling':both('mouthSmile',.38+.6*amount);both('eyeSquint',.22+.52*amount);both('cheekSquint',.5*amount);m.pitch=.13*wave;m.roll=.08;break;
  case 'puff':m.cheekPuff=.45+.55*f.cheekPuff;both('mouthSmile',0);both('mouthPress',.72);both('eyeWide',.39);m.roll=-.12;break;
  case 'pressed':both('mouthSmile',0);both('mouthPress',.62);m.browInnerUp=.32;m.pitch=.08;break;
  case 'rolled':both('mouthSmile',0);m.mouthRollLower=.82;both('browOuterUp',.44);m.roll=.08;break;
  case 'funnel':both('mouthSmile',0);m.mouthFunnel=.85;m.jawOpen=.24+.3*f.jawOpen;both('eyeWide',.26);break;
  case 'sideMouth':m.mouthLeft=f.mouthRight+f.jawRight;m.mouthRight=f.mouthLeft+f.jawLeft;
   m.roll=(m.mouthLeft>m.mouthRight?.13:-.13);both('mouthSmile',.12);break;
  case 'raised':both('browOuterUp',.75);m.browInnerUp=.43;m.pitch=-.09;both('eyeWide',.25);break;
  case 'oneBrow':m.browOuterUpRight=f.browOuterUpLeft;m.browOuterUpLeft=f.browOuterUpRight;
   m.roll=f.browOuterUpLeft>f.browOuterUpRight?-.16:.16;both('mouthSmile',.09);break;
  case 'squint':both('eyeSquint',.81);both('browDown',.32);both('mouthSmile',.08);m.pitch=.08;break;
  case 'wide':both('eyeWide',.85);both('browOuterUp',.4);m.pitch=-.045;break;
  case 'sadLike':{
   const strength=unit(Math.max(avg(f,'mouthFrown'),f.browInnerUp,frame.emotion?.sadness||0));
   both('mouthSmile',0);both('mouthFrown',.34+.44*strength);m.browInnerUp=.51+.48*strength;
   m.roll=.11+.12*strength;m.pitch=.045+.095*strength;both('eyeSquint',.12+.25*strength);break;
  }
  case 'tenseLike':both('mouthSmile',0);both('mouthFrown',.18);m.browInnerUp=.55;m.pitch=.08+.1*wave;m.roll=-.07;break;
  case 'surprised':both('eyeWide',1);m.browInnerUp=1;m.jawOpen=.58;m.pitch=-.12;m.roll=-.04;break;
  case 'fear':m.browInnerUp=.76;both('eyeWide',.38);m.pitch=.05+.1*wave;m.roll=.13;both('mouthSmile',.12);break;
  case 'discomfort':both('mouthSmile',.01);m.browOuterUpLeft=.95;m.roll=-.18;m.yaw=-.27;break;
  case 'eyesClosed':both('eyeBlink',.92);m.pitch=.16;both('mouthSmile',.14);break;
  case 'yawn':both('eyeSquint',.72);m.jawOpen=.37;m.pitch=.14;break;
  case 'thoughtful':m.roll=.19;m.browOuterUpRight=.88;both('eyeLookUp',.7);break;
  case 'wink':{
   const left=frame.winkSide?frame.winkSide==='Left':f.eyeBlinkLeft>=f.eyeBlinkRight;
   m[left?'eyeBlinkRight':'eyeBlinkLeft']=age<.48?1:0;
   both('mouthSmile',.45+.52*amount);m.roll=left?-.13:.13;break;
  }
  case 'pucker':m.mouthPucker=.96;m.roll=-.18;break;
  case 'away':both('eyeSquint',.65);both('mouthSmile',.02);m.pitch=.14;m.yaw=-.03;break;
  case 'calibrate':m.yaw=-.11;m.roll=0;break;
 }
 // A response has a primary intent, but smaller movements can coexist with it.
 if(frame.motion&&!['away','calibrate','idle'].includes(state)){
  if(!['sadLike','fear','tenseLike','discomfort'].includes(state)){
   for(const [side,other] of [['Left','Right'],['Right','Left']]){
    m['browOuterUp'+side]=Math.max(m['browOuterUp'+side],.65*f['browOuterUp'+other]);
    m['mouthSmile'+side]=Math.max(m['mouthSmile'+side],.59*f['mouthSmile'+other]);
    m['cheekSquint'+side]=Math.max(m['cheekSquint'+side],.55*f['cheekSquint'+other]);
   }
   m.cheekPuff=Math.max(m.cheekPuff,f.cheekPuff*.64);
   if(state==='wink'){
    m.mouthSmileLeft=unit(m.mouthSmileLeft*.56+.55*f.mouthSmileRight);
    m.mouthSmileRight=unit(m.mouthSmileRight*.56+.55*f.mouthSmileLeft);
   }
   m.roll=limit(m.roll-.25*f.roll,-.27,.27);
  }
 }
 if(voice.state==='speaking'){m.mouthPucker=m.mouthFunnel=m.mouthPressLeft=m.mouthPressRight=m.mouthRollLower=0;m.jawOpen=Math.max(.02,voice.level);}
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
