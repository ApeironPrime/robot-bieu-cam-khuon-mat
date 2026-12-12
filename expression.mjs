// Blendshape intensities are movement scores, not emotion probabilities.
export function features(categories){
 const b=Object.fromEntries(categories.map(c=>[c.categoryName,c.score]));
 const avg=(a,c)=>((b[a]||0)+(b[c]||0))/2;
 return {smile:avg('mouthSmileLeft','mouthSmileRight'),frown:avg('mouthFrownLeft','mouthFrownRight'),blink:avg('eyeBlinkLeft','eyeBlinkRight'),jaw:b.jawOpen||0,brow:b.browInnerUp||0,wide:avg('eyeWideLeft','eyeWideRight'),down:avg('browDownLeft','browDownRight')};
}
export function classify(f,sensitivity=1){
 const k=1/sensitivity;
 if(f.smile>.40*k)return 'happy';
 if(f.blink>.67*k)return 'sleep';
 if(f.jaw>.37*k&&(f.brow>.23*k||f.wide>.22*k))return 'surprise';
 if(f.down>.43*k&&f.smile<.23)return 'angry';
 if(f.frown>.20*k&&f.brow>.15*k)return 'sad';
 return 'idle';
}
export class ExpressionFilter{
 constructor(){this.reset()}
 reset(){this.smooth=null;this.candidate='idle';this.since=0;this.current='idle';this.lastFace=null;}
 update(raw,now,sensitivity=1){
  if(!raw){
   // A brief missed frame preserves the previous expression.
   if(this.lastFace===null||now-this.lastFace>600){this.reset();return {mood:'idle',face:false,values:null};}
   return {mood:this.current,face:true,values:this.smooth};
  }
  if(this.lastFace===null)this.smooth={...raw};
  else for(const k in raw)this.smooth[k]=this.smooth[k]*.65+raw[k]*.35;
  this.lastFace=now;
  const next=classify(this.smooth,sensitivity);
  if(next!==this.candidate){this.candidate=next;this.since=now;}
  if(now-this.since>=(next==='sleep'?950:320))this.current=next;
  return {mood:this.current,face:true,values:this.smooth};
 }
}

// Preserve independent left/right movements instead of choosing a preset face.
export const BLENDSHAPES = ['browDownLeft','browDownRight','browInnerUp','browOuterUpLeft','browOuterUpRight','cheekPuff','cheekSquintLeft','cheekSquintRight','eyeBlinkLeft','eyeBlinkRight','eyeLookDownLeft','eyeLookDownRight','eyeLookInLeft','eyeLookInRight','eyeLookOutLeft','eyeLookOutRight','eyeLookUpLeft','eyeLookUpRight','eyeSquintLeft','eyeSquintRight','eyeWideLeft','eyeWideRight','jawForward','jawLeft','jawOpen','jawRight','mouthClose','mouthDimpleLeft','mouthDimpleRight','mouthFrownLeft','mouthFrownRight','mouthFunnel','mouthLeft','mouthLowerDownLeft','mouthLowerDownRight','mouthPressLeft','mouthPressRight','mouthPucker','mouthRight','mouthRollLower','mouthRollUpper','mouthShrugLower','mouthShrugUpper','mouthSmileLeft','mouthSmileRight','mouthStretchLeft','mouthStretchRight','mouthUpperUpLeft','mouthUpperUpRight','noseSneerLeft','noseSneerRight'];
const clamp=(n,min=-1,max=1)=>Math.max(min,Math.min(max,Number.isFinite(n)?n:0));
export const OUTER_LIP=[61,40,37,0,267,270,291,321,314,17,84,91];
export const INNER_LIP=[78,81,82,13,312,311,308,402,317,14,87,178];
const GEOMETRY_KEYS=['browHeightLeft','browHeightRight','innerHeightLeft','innerHeightRight','irisXLeft','irisXRight','irisYLeft','irisYRight','irisGeometry','browGeometry','faceGeometry','eyeGeometry','eyeAspectLeft','eyeAspectRight','mouthShift','mouthWidth','lipGap',...OUTER_LIP.flatMap((_,i)=>['outer'+i+'X','outer'+i+'Y']),...INNER_LIP.flatMap((_,i)=>['inner'+i+'X','inner'+i+'Y'])];
export function neutralMotion(){return Object.fromEntries([...BLENDSHAPES,'roll','yaw','pitch','positionX','positionY',...GEOMETRY_KEYS].map(key=>[key,0]));}
export function extractMotion(categories,points,aspect=.75){
 const motion=neutralMotion();
 for(const {categoryName,score} of categories)if(BLENDSHAPES.includes(categoryName))motion[categoryName]=clamp(score,0,1);
 if(points?.[263]&&points?.[33]&&points?.[1]){
  const a={x:points[33].x,y:points[33].y*aspect},b={x:points[263].x,y:points[263].y*aspect},nose={x:points[1].x,y:points[1].y*aspect};
  const distance=Math.max(.04,Math.hypot(b.x-a.x,b.y-a.y));
  // Mirror the pose to match the camera preview. Pose is an approximate 2D cue.
  motion.positionX=clamp(1-a.x-b.x);motion.positionY=clamp((a.y+b.y)/aspect-.85);
  motion.roll=clamp(-Math.atan2(b.y-a.y,b.x-a.x),-.65,.65);
  motion.yaw=clamp(-(nose.x-(a.x+b.x)/2)/distance*1.7,-.65,.65);
  motion.pitch=clamp(((nose.y-(a.y+b.y)/2)/distance-.4)*1.2,-.45,.45);
  const ex=(b.x-a.x)/distance,ey=(b.y-a.y)/distance;
  const p=index=>({x:points[index].x,y:points[index].y*aspect});
  const length=(i,j)=>Math.hypot(p(i).x-p(j).x,p(i).y-p(j).y);
  if([...OUTER_LIP,...INNER_LIP].every(i=>Number.isFinite(points[i]?.x)&&Number.isFinite(points[i]?.y))&&length(61,291)>distance*.08){
   const top=p(0),bottom=p(17),center={x:(top.x+bottom.x)/2,y:(top.y+bottom.y)/2};
   motion.faceGeometry=1;
   motion.mouthShift=clamp(-((center.x-nose.x)*ex+(center.y-nose.y)*ey)/distance,-.28,.28);
   motion.mouthWidth=clamp(length(61,291)/distance,0,1.5);
   motion.lipGap=clamp(length(13,14)/distance,0,.8);
   for(const [prefix,indices] of [['outer',OUTER_LIP],['inner',INNER_LIP]])indices.forEach((index,i)=>{
    const point=p(index),dx=point.x-center.x,dy=point.y-center.y;
    motion[prefix+i+'X']=clamp(-(dx*ex+dy*ey)/distance,-.85,.85);
    motion[prefix+i+'Y']=clamp((-dx*ey+dy*ex)/distance,-.55,.55);
   });
  }
  if([362,385,387,263,373,380,33,160,158,133,153,144].every(i=>points[i])&&length(362,263)>.015&&length(33,133)>.015){
   motion.eyeGeometry=1;
   // Compare each brow and iris with its own eye axis. Global roll and translation
   // cancel out, and the sign of the horizontal coordinate matches the mirror.
   const project=(a,b)=>({x:((a.x-b.x)*ex+(a.y-b.y)*ey)/distance,y:((a.y-b.y)*ex-(a.x-b.x)*ey)/distance});
   for(const [side,i,j,arch,inside,iris] of [['Left',362,263,334,336,473],['Right',33,133,105,107,468]]){
    const start=p(i),end=p(j),mid={x:(start.x+end.x)/2,y:(start.y+end.y)/2};
    if(points[334]&&points[336]&&points[105]&&points[107]){
     motion.browGeometry=1;
     motion['browHeight'+side]=clamp(-project(p(arch),mid).y,0,.65);
     motion['innerHeight'+side]=clamp(-project(p(inside),mid).y,0,.65);
    }
    if(points[473]&&points[468]){
     const delta=project(p(iris),mid),width=length(i,j)/distance;
     motion.irisGeometry=1;
     motion['irisX'+side]=clamp(-delta.x/width,-.45,.45);
     motion['irisY'+side]=clamp(delta.y/width,-.35,.35);
    }
   }
   motion.eyeAspectLeft=clamp((length(385,380)+length(387,373))/(2*length(362,263)),0,.65);
   motion.eyeAspectRight=clamp((length(160,144)+length(158,153))/(2*length(33,133)),0,.65);
  }
 }
 return motion;
}
export class FaceMotionFilter{
 constructor(){this.reset();}
 reset(){this.motion=neutralMotion();this.lastFace=null;this.lastUpdate=null;}
 update(raw,now){
  if(!raw){
   if(this.lastFace!==null&&now-this.lastFace<=350)return {face:true,motion:{...this.motion}};
   this.reset();return {face:false,motion:neutralMotion()};
  }
  const dt=this.lastUpdate===null?80:clamp(now-this.lastUpdate,1,180);
  const first=this.lastFace===null;
  for(const key of Object.keys(this.motion)){
   const tau=key.startsWith('eyeBlink')||key.startsWith('eyeAspect')?18:key.startsWith('iris')?38:key.startsWith('inner')||key.startsWith('outer')||key==='lipGap'?32:['roll','yaw','pitch'].includes(key)?90:55;
   const alpha=first?1:1-Math.exp(-dt/tau);
   this.motion[key]+=(raw[key]-this.motion[key])*alpha;
  }
  this.lastFace=now;this.lastUpdate=now;
  return {face:true,motion:{...this.motion}};
 }
}
export function describeMotion(m){
 const labels=[];
 const left=m.eyeBlinkLeft>.58,right=m.eyeBlinkRight>.58;
 if(left&&right)labels.push('Nhắm mắt');
 else if(left&&!right)labels.push('Nháy mắt trái');
 else if(right&&!left)labels.push('Nháy mắt phải');
 else if(Math.max(m.eyeWideLeft,m.eyeWideRight)>.4)labels.push('Mở to mắt');
 const smile=Math.max(m.mouthSmileLeft,m.mouthSmileRight);
 if(m.mouthPucker>.38)labels.push('Chu môi');
 else if(m.mouthFunnel>.4)labels.push('Tròn môi');
 else if(smile>.35)labels.push(Math.abs(m.mouthSmileLeft-m.mouthSmileRight)>.27?'Cười lệch':'Cười');
 else if(Math.max(m.mouthFrownLeft,m.mouthFrownRight)>.3)labels.push('Trễ khóe môi');
 else if(Math.max(m.mouthPressLeft,m.mouthPressRight)>.4)labels.push('Mím môi');
 if(m.jawOpen>.4)labels.push('Há miệng');
 if(Math.max(m.jawLeft,m.jawRight)>.3)labels.push('Lệch hàm');
 if((m.mouthStretchLeft+m.mouthStretchRight)/2>.35)labels.push('Kéo ngang môi');
 if(Math.max(m.mouthRollLower,m.mouthRollUpper)>.35)labels.push('Cuộn môi');
 if(m.browInnerUp>.4||Math.max(m.browOuterUpLeft,m.browOuterUpRight)>.45)labels.push('Nhướng mày');
 else if(Math.max(m.browDownLeft,m.browDownRight)>.4)labels.push('Cau mày');
 if(m.cheekPuff>.35)labels.push('Phồng má');
 if(Math.abs(m.roll)>.18)labels.push('Nghiêng đầu');
 return labels.slice(0,3).join(' · ')||'Đang làm theo bạn';
}
