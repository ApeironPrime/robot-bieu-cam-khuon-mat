import {neutralMotion} from './expression.mjs';
import {STATES,responsePose,servo} from './behavior.mjs';
import {oled,software} from './display.mjs';
let frame={state:'idle',entered:0,motion:null},voice={state:'idle',level:0};
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
window.addEventListener('robot:companion',e=>{voice=e.detail;});
window.addEventListener('robot:frame',e=>{frame=e.detail;});
const keys=Object.keys(neutralMotion()).filter(k=>!['roll','pitch','yaw'].includes(k));
const idle={...neutralMotion(),mouthSmileLeft:.56,mouthSmileRight:.56,yaw:.18,roll:-.052};
function mount(canvas,assistant,model){
 const color=assistant?'#ffb264':'#47e8ff',display=oled(),motion=assistant?responsePose(frame,voice,0):{...idle};
 let render;
 if(model){
  try{render=model.makeModel(canvas,display.screen,color);}catch(e){console.warn('WebGL',e);}
 }
 if(!render){
  if(canvas.getContext('2d')===null){const fresh=canvas.cloneNode();canvas.replaceWith(fresh);canvas=fresh;}
  render=software(canvas,display.screen,color);
 }
 canvas.dataset.renderer=model&&canvas.getContext('webgl2')?'3d':'canvas';
 const resize=()=>{
  const {width,height}=canvas.getBoundingClientRect();const ratio=Math.min(devicePixelRatio||1,1.75);
  canvas.width=Math.max(1,Math.round(width*ratio));canvas.height=Math.max(1,Math.round(height*ratio));
 };
 new ResizeObserver(resize).observe(canvas);resize();
 let label='';
 return (now,dt)=>{
  const reducedMotion=reduced.matches;
  const target=assistant?responsePose(frame,voice,now,reducedMotion):frame.motion||idle;
  const pose={...target};
  if((assistant||!frame.motion)&&!reducedMotion){
   pose.pitch+=.016*Math.sin(now/970+(assistant?1:0));
   pose.roll+=.022*Math.sin(now/1430+(assistant?1.8:0));
  }
  if(assistant&&frame.motion){
   const glance=(frame.motion.positionX||0)*.45-.12;
   pose.eyeLookInRight=pose.eyeLookOutLeft=Math.max(0,-glance);
   pose.eyeLookOutRight=pose.eyeLookInLeft=Math.max(0,glance);
   pose.eyeLookDownLeft=pose.eyeLookDownRight=Math.max(0,(frame.motion.positionY||0)*.5);
   pose.yaw+=Math.min(.12,Math.max(-.12,frame.motion.yaw*.13+(frame.motion.positionX||0)*.17));
   pose.pitch+=Math.min(.07,Math.max(-.07,(frame.motion.positionY||0)*.13));
  }
  servo(motion,pose,dt);
  const alpha=1-Math.exp(-dt/(assistant?62:23));
  for(const key of keys){
   const response=!assistant&&key.startsWith('eyeBlink')?1-Math.exp(-dt/11):alpha;
   motion[key]+=((pose[key]||0)-motion[key])*response;
  }
  const blink=(assistant||!frame.motion)&&!reducedMotion?Math.max(0,1-Math.abs((now+(assistant?700:0))%4700-4460)/108):0;
  const tint=assistant?STATES[frame.state][2]:color;
  display.paint(motion,color,blink,assistant,assistant&&frame.state==='laughing');
  render(motion,tint);
  const next=STATES[frame.state][assistant?1:0]+(!assistant&&frame.details?.length?' · '+frame.details.slice(0,4).map(s=>s.label).join(', '):'');
  if(next!==label){label=next;canvas.setAttribute('aria-label',(assistant?'Mimo · ':'Bạn · ')+next);}
  if(assistant)window.dispatchEvent(new CustomEvent('robot:pose',{detail:{yaw:motion.yaw,pitch:motion.pitch,roll:motion.roll}}));
 };
}
let model=null;
if(document.createElement('canvas').getContext('webgl2')){
 try{model=await import('./model.mjs');}catch(error){console.warn('3D unavailable',error);}
}
const draw=[mount(document.querySelector('#robot-face'),false,model),mount(document.querySelector('#companion-face'),true,model)];
let last=-100,pipActive=false,pipWindow=null;
window.addEventListener('robot:pip',e=>{pipActive=!!e.detail?.active;pipWindow=e.detail?.window||null;});
function animate(now){
 if(pipActive&&document.hidden&&pipWindow&&!pipWindow.closed)pipWindow.requestAnimationFrame(animate);
 else requestAnimationFrame(animate);
 if(now-last<(frame.state==='idle'?40:26))return;
 const dt=Math.min(110,now-last);last=now;
 for(const update of draw)update(now,dt);
}
requestAnimationFrame(animate);
