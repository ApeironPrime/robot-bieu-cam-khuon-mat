// The same animated OLED is used on the 3D model and in the fallback renderer.
export function oled(){
 const screen=document.createElement('canvas');screen.width=640;screen.height=416;
 const c=screen.getContext('2d');
 const shape=(x,y,w,h,r,fill)=>{c.fillStyle=fill;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();};
 const curve=(a,b,d,e,x,y,width,color)=>{
  c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.beginPath();c.moveTo(a,b);c.quadraticCurveTo(d,e,x,y);c.stroke();
 };
 const paint=(m,color,autoBlink,assistant,joy)=>{
  c.clearRect(0,0,640,416);const glass=c.createLinearGradient(0,0,140,416);
  glass.addColorStop(0,'#253747');glass.addColorStop(.36,'#0b1826');glass.addColorStop(.83,'#06111e');glass.addColorStop(1,'#101e2e');
  shape(0,0,640,416,142,glass);
  c.save();c.clip();
  c.fillStyle='#ffffff08';c.beginPath();c.moveTo(0,0);c.lineTo(495,0);c.bezierCurveTo(295,40,170,250,0,240);c.fill();
  curve(30,87,47,15,165,14,5,'#ffffff35');c.restore();
  c.shadowColor=color;c.shadowBlur=21;
  for(const [side,x,sign] of [['Left',179,-1],['Right',461,1]]){
   const blink=Math.max(autoBlink,m['eyeBlink'+side]);
   const squint=m['eyeSquint'+side],wide=m['eyeWide'+side];
   const dx=(m['eyeLookOut'+side]-m['eyeLookIn'+side])*sign*40;
   const dy=(m['eyeLookDown'+side]-m['eyeLookUp'+side])*30;
   const y=185+dy,eye=x+dx,aspect=m.eyeGeometry>.5?.55+.45*Math.min(1.4,m['eyeAspect'+side]/.27):1;
   const h=Math.max(9,(113+wide*42-squint*66)*(1-blink)*aspect);
   if(joy&&blink<.6)curve(eye-45,y+8,eye,y-52,eye+45,y+8,20,color);
   else if(blink>.73)curve(eye-38,y,eye,y+15,eye+38,y,14,color);
   else{
    const glow=c.createLinearGradient(0,y-h/2,0,y+h/2);glow.addColorStop(0,'#f0ffff');glow.addColorStop(.21,color);glow.addColorStop(1,color);
    shape(eye-33,y-h/2,66,h,32,glow);
   }
   const inner=-m.browInnerUp*43+m['browDown'+side]*40,outer=-m['browOuterUp'+side]*35;
   if(Math.abs(inner)+Math.abs(outer)>4||m.browInnerUp>.15){
    curve(x+sign*42,87+outer,x,65+(inner+outer)*.5,x-sign*40,87+inner,10,color);
   }
   c.shadowBlur=9;c.save();c.globalAlpha=.66;
   for(let j=0;j<3;j++)curve(x+sign*46+j*15-20,274,x+sign*46+j*15-14,265,x+sign*46+j*15-9,257,7,assistant?'#ff8f79':'#55cce6');
   c.restore();c.shadowBlur=21;
  }
  const x=320+m.mouthShift*205,y=282;
  const smile=(m.mouthSmileLeft+m.mouthSmileRight)/2,frown=(m.mouthFrownLeft+m.mouthFrownRight)/2;
  const jaw=Math.max(m.jawOpen,m.lipGap*1.9),pucker=m.mouthPucker;
  if(m.faceGeometry>.5){
   const points=Array.from({length:12},(_,i)=>[x+m['inner'+i+'X']*245,y+m['inner'+i+'Y']*260]);
   c.beginPath();c.moveTo((points[11][0]+points[0][0])/2,(points[11][1]+points[0][1])/2);
   for(let i=0;i<12;i++){const a=points[i],b=points[(i+1)%12];c.quadraticCurveTo(...a,(a[0]+b[0])/2,(a[1]+b[1])/2);}
   c.closePath();c.lineWidth=11;c.strokeStyle=color;c.stroke();
  }else if(jaw>.15||pucker>.5){
   c.fillStyle=color;c.beginPath();c.ellipse(x,y,Math.max(18,41+smile*19-pucker*27-jaw*10),Math.min(49,12+jaw*42+pucker*7),0,0,Math.PI*2);c.fill();
   if(pucker>.5){c.fillStyle='#101926';c.beginPath();c.ellipse(x,y,8,9,0,0,Math.PI*2);c.fill();}
  }else{
   const half=44+smile*23;
   curve(x-half,y-m.mouthSmileLeft*18+m.mouthFrownLeft*20,x,y+10+smile*62-frown*72,x+half,y-m.mouthSmileRight*18+m.mouthFrownRight*20,15,color);
  }
  c.shadowBlur=0;
 };
 return {screen,paint};
}

// Software fallback for browsers with WebGL disabled. Uses identical servo angles.
export function software(canvas,screen,accent){
 const c=canvas.getContext('2d');
 return (pose,led)=>{
  const w=canvas.width,h=canvas.height,s=Math.min(w/380,h/340);
  c.clearRect(0,0,w,h);c.save();c.translate(w/2,h/2);c.scale(s,s);
  const shade=(y,len,...colors)=>{const g=c.createLinearGradient(0,y,0,y+len);colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));return g;};
  const oval=(x,y,rx,ry,fill)=>{c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*Math.PI);c.fillStyle=fill;c.fill();};
  const box=(x,y,w,h,r,fill)=>{c.fillStyle=fill;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();};
  const ceramic=(y,h)=>shade(y,h,'#fdfefe','#e4eaf1','#c6d1de','#8799b0');
  oval(0,138,98,13,'#030b1666');box(-77,98,154,38,18,'#334458');oval(0,123,76,15,led);
  box(-77,90,154,35,16,ceramic(90,37));oval(0,97,76,15,'#d3dce6');oval(0,94,53,11,'#8699ae');
  box(-34,38,68,61,16,shade(38,60,'#111d29','#465769','#263447'));box(-24,83,48,4,2,led);
  c.translate(pose.yaw*15,pose.pitch*17-21);c.rotate(pose.roll);c.scale(Math.cos(pose.yaw*.8),Math.cos(pose.pitch));
  const offset=pose.yaw*62;
  box(-5,-122,10,38,5,'#879eb8');oval(0,-121,12,12,accent);oval(-3,-125,4,3,'#fff9');
  for(const dir of [-1,1]){
   const x=122*dir-offset*.45;
   box(x-22,-41,44,83,20,ceramic(-41,83));box(x-16,-34,32,69,16,'#263649');box(x-12,-29,24,58,12,accent);
  }
  box(-126,-94,252,183,60,ceramic(-94,183));
  box(-112+offset*.62,-79,224,151,47,'#4c6276');
  box(-110+offset*.62,-77,220,147,44,'#081221');
  c.drawImage(screen,-107+offset*.62,-73,214,139);c.restore();
 };
}
