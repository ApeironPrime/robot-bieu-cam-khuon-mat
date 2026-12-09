import {neutralMotion} from './expression.mjs';
function mountRobot(canvas,{assistant=false,cyan='#76d8f1'}={}){
const ctx=canvas.getContext('2d');
let assistantState={state:'idle',level:0,cue:null};
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let target=neutralMotion(),motion=neutralMotion(),tracking=false,width=500,height=360,last=0;

function oval(x,y,rx,ry,color){ctx.beginPath();ctx.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),0,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();}
function box(x,y,w,h,r,fill,edge){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(edge){ctx.strokeStyle=edge;ctx.lineWidth=2;ctx.stroke();}}
function line(p,color=cyan,weight=5){ctx.beginPath();ctx.moveTo(p[0],p[1]);p.length===6?ctx.quadraticCurveTo(...p.slice(2)):ctx.lineTo(...p.slice(2));ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.lineCap='round';ctx.stroke();}
function mouth(m){
 if(m.faceGeometry>.5){
  ctx.save();ctx.translate(m.mouthShift*90,23);
  const points=Array.from({length:12},(_,i)=>({x:m['inner'+i+'X']*90,y:m['inner'+i+'Y']*90}));
  ctx.beginPath();ctx.moveTo((points[11].x+points[0].x)/2,(points[11].y+points[0].y)/2);
  for(let i=0;i<12;i++){const a=points[i],b=points[(i+1)%12];ctx.quadraticCurveTo(a.x,a.y,(a.x+b.x)/2,(a.y+b.y)/2);}
  ctx.closePath();ctx.fillStyle='#0a1820';ctx.fill();ctx.strokeStyle=cyan;ctx.lineWidth=3;ctx.stroke();ctx.restore();
 }else{
  const smile=(m.mouthSmileLeft+m.mouthSmileRight)/2,frown=(m.mouthFrownLeft+m.mouthFrownRight)/2;
  const half=26+smile*10-m.mouthPucker*16;
  if(m.jawOpen>.2)oval(0,22,Math.max(8,half*.6),5+m.jawOpen*17,cyan);
  else line([-half,15-m.mouthSmileLeft*10+m.mouthFrownLeft*9,0,27+smile*12-frown*23,half,15-m.mouthSmileRight*10+m.mouthFrownRight*9],cyan,4);
 }
}
function draw(now){
 const dt=last?Math.min(80,now-last):16;last=now;
 const alpha=1-Math.exp(-dt/32);for(const key in motion)motion[key]+=(target[key]-motion[key])*alpha;
 const m=motion,t=reduced?0:now/1000;
 ctx.clearRect(0,0,width,height);ctx.save();const scale=Math.min(width/310,height/330);ctx.translate(width/2,height/2+1);ctx.scale(scale,scale);
 ctx.globalAlpha=.09;oval(0,134,107,8,'#233c4a');ctx.globalAlpha=1;
 box(-66,101,132,27,14,'#243b49','#526b79');box(-40,63,80,51,19,'#1a2a35','#526b79');box(-12,78,24,5,3,cyan);
 ctx.translate(m.yaw*12,m.pitch*10);ctx.rotate(m.roll);
 line([0,-106,0,-125],'#526b79',4);oval(0,-131,7,7,cyan);
 box(-124,-48,17,39,8,'#243b49','#526b79');box(107,-48,17,39,8,'#243b49','#526b79');
 box(-110,-108,220,173,40,'#253c49','#526b79');box(-96,-94,192,144,30,'#0f1c25');
 for(const [side,x] of [['Left',-43],['Right',43]]){
  const blink=tracking&&!assistant?m['eyeBlink'+side]:(!reduced&&t%5.2>5.04?1:0);
  const lookX=(m['eyeLookOut'+side]-m['eyeLookIn'+side])*(side==='Left'?-1:1)*6;
  const lookY=(m['eyeLookDown'+side]-m['eyeLookUp'+side])*5;
  const measured=m.eyeGeometry>.5?Math.min(1.4,m['eyeAspect'+side]/.27):1;
  const eyeHeight=Math.max(2,((34+m['eyeWide'+side]*13-m['eyeSquint'+side]*13)*(1-blink))*(.4+.6*measured));
  if(blink>.75)line([x-13,-29,x,-25,x+13,-29],cyan,4);
  else box(x-11+lookX,-30-eyeHeight/2+lookY,22,eyeHeight,Math.min(11,eyeHeight/2),cyan);
  const outer=-62-m['browOuterUp'+side]*11,inner=-62-m.browInnerUp*11+m['browDown'+side]*12;
  const a=side==='Left'?outer:inner,b=side==='Left'?inner:outer;
  ctx.globalAlpha=.55;line([x-16,a,x,-66-m['browOuterUp'+side]*6,x+16,b],cyan,3);ctx.globalAlpha=1;
 }
 mouth(m);ctx.restore();requestAnimationFrame(draw);
}
if(!assistant)window.addEventListener('robot:face',e=>{tracking=e.detail.active&&e.detail.tracking;target=tracking?e.detail.motion:neutralMotion();canvas.setAttribute('aria-label',tracking?'Robot bên trái biểu thị: '+e.detail.label:'Robot bên trái đang chờ camera');canvas.closest('.robot-stage').classList.toggle('is-tracking',tracking);});
else window.addEventListener('robot:companion',e=>{assistantState={...assistantState,...e.detail};target=neutralMotion();target.mouthSmileLeft=target.mouthSmileRight=.2;target.jawOpen=assistantState.state==='speaking'?Math.max(.03,assistantState.level):0;target.roll=assistantState.state==='listening'?-.04:0;if(assistantState.cue==='sadLike')target.browInnerUp=.22;tracking=assistantState.state!=='idle';canvas.setAttribute('aria-label','Robot bên phải: '+assistantState.state);});
new ResizeObserver(()=>{const rect=canvas.getBoundingClientRect();width=rect.width;height=rect.height;const ratio=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);}).observe(canvas);
requestAnimationFrame(draw);

}
mountRobot(document.querySelector("#robot-face"));
mountRobot(document.querySelector("#companion-face"),{assistant:true,cyan:"#f0bf74"});
