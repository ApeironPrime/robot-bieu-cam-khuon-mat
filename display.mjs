const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const mean=(m,key)=>(m[key+'Left']+m[key+'Right'])/2;
function mouth(c,m,color,curve){
 const smile=mean(m,'mouthSmile'),press=mean(m,'mouthPress'),frown=mean(m,'mouthFrown');
 const curl=Math.max(m.mouthRollLower,m.mouthRollUpper),purse=Math.max(m.mouthPucker,m.mouthFunnel*.78);
 const shift=clamp(m.mouthLeft-m.mouthRight+.63*(m.jawLeft-m.jawRight),-1,1);
 const x=320+clamp(m.mouthShift*180-shift*47,-74,74),y=282+11*(m.mouthShrugUpper-m.mouthShrugLower);
 const gap=clamp(Math.max(m.jawOpen,m.lipGap*2.7)-.4*press-.28*curl);
 const width=clamp(50+smile*25+mean(m,'mouthStretch')*38-purse*32-press*7-curl*16,16,110);
 const open=clamp((gap-.05)*61+14*m.mouthFunnel+11*m.mouthPucker,0,57);
 const geom=m.faceGeometry>.65&&m.mouthWidth>.08;
 const centerY=clamp(4+smile*30-frown*34+9*(m.mouthLowerDownLeft+m.mouthLowerDownRight),-34,35);
 const lift=side=>-m['mouthSmile'+side]*32+m['mouthFrown'+side]*36-m['mouthDimple'+side]*13-m['noseSneer'+side]*10;
 // The first lip index is the user's right corner (mirrored on the display).
 // Mix both 12-point contours with the rig so motion stays visible at small sizes.
 const contour=(outer=false)=>{
  const pts=[];
  for(let i=0;i<12;i++){
   const a=i*Math.PI/6,u=Math.cos(a),v=Math.sin(a),side=u>0?'Right':'Left';
   const edge=Math.abs(u)**1.8;
   let dx=u*(width+(outer?5:0));
   let dy=lift(side)*edge+centerY*(1-edge)-v*(open+(outer?7:0));
   dy-=Math.max(0,v)*m['mouthUpperUp'+side]*16;
   dy+=Math.max(0,-v)*m['mouthLowerDown'+side]*15;
   if(geom){
    const key=(outer?'outer':'inner')+i;
    const observed=m[key+'X']*253,observedY=m[key+'Y']*282;
    dx=dx*.36+observed*.64;
    dy=dy*.52+observedY*.66;
    if(!outer&&i%6===0)dy+=clamp(m['outer'+i+'Y']*68,-10,10);
   }
   pts.push([x+clamp(dx,-119,119),y+clamp(dy,-69,75)]);
  }
  c.beginPath();c.moveTo((pts[11][0]+pts[0][0])/2,(pts[11][1]+pts[0][1])/2);
  for(let i=0;i<12;i++){
   const a=pts[i],b=pts[(i+1)%12];
   c.quadraticCurveTo(...a,(a[0]+b[0])/2,(a[1]+b[1])/2);
  }
  c.closePath();
 };
 const narrow=clamp(press+.65*curl);
 if(geom||open>3||purse>.3){
  c.save();c.globalAlpha=.14+.32*narrow+.18*purse;
  contour(true);c.strokeStyle=color;c.lineWidth=7;c.stroke();c.restore();
  contour();c.fillStyle='#071626';c.fill();c.strokeStyle=color;c.lineWidth=13-6*narrow;c.stroke();
  if(open>12&&smile>.36){
   c.save();c.clip();c.shadowBlur=0;c.globalAlpha=.85;c.fillStyle=color;
   c.beginPath();c.ellipse(x,y+open*.89+centerY*.6,width*.61,open*.48,0,0,Math.PI*2);c.fill();c.restore();
  }
 }else{
  curve(x-width,y+lift('Left'),x,y+2*centerY*(1-narrow),x+width,y+lift('Right'),15-7*narrow,color);
 }
 if(press>.23||curl>.25){
  const offset=12+curl*8;
  curve(x-width*.54,y+offset,x,y+offset+7*curl,x+width*.54,y+offset,4+3*narrow,color);
 }
 for(const [side,dir] of [['Left',-1],['Right',1]]){
  const amount=m['mouthDimple'+side]+m['mouthSmile'+side]*.47;
  if(amount>.35){
   const px=x+dir*(width+15),py=y+lift(side);
   curve(px,py-7,px+dir*8,py,px,py+8,clamp(amount*7,3,8),color);
  }
 }
}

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
   const smile=m['mouthSmile'+side],cheek=m['cheekSquint'+side],sneer=m['noseSneer'+side];
   const squint=clamp(m['eyeSquint'+side]+cheek*.38+sneer*.25),wide=m['eyeWide'+side];
   const dx=(m['eyeLookOut'+side]-m['eyeLookIn'+side])*sign*55;
   const dy=(m['eyeLookDown'+side]-m['eyeLookUp'+side])*42;
   const y=187+dy-9*cheek+6*m['browDown'+side],eye=x+dx;
   const aspect=m.eyeGeometry>.5?.68+.32*clamp(m['eyeAspect'+side]/.27,.3,1.45):1;
   const h=clamp((111+wide*51-squint*79)*(1-blink)*aspect,8,163);
   const w=66+wide*13+squint*15-blink*6;
   const laugh=clamp((smile-.42)*1.9)*clamp((squint-.16)*2.5);
   const happy=joy?Math.max(.88,laugh):laugh;
   const tilt=(m['browDown'+side]*.32-m.browInnerUp*.26)*sign;
   c.save();c.translate(eye,y);c.rotate(-tilt);
   const bend=clamp((blink-.44)*2.7+happy,0,1);
   if(bend<.99){
    c.globalAlpha=1-bend;
    const glow=c.createLinearGradient(0,-h/2,0,h/2);glow.addColorStop(0,'#edffff');glow.addColorStop(.27,color);glow.addColorStop(1,color);
    shape(-w/2,-h/2,w,h,Math.min(w,h)/2,glow);
   }
   if(bend>.01){
    c.globalAlpha=bend;
    const arch=blink>.58&&smile<.35?21:-22-33*Math.max(smile,happy);
    curve(-42,6,0,arch,42,6,14+6*happy,color);
   }
   c.restore();
   const inner=-Math.max(m.browInnerUp,m['innerHeight'+side]||0)*46+m['browDown'+side]*47;
   const outer=-m['browOuterUp'+side]*53+sneer*16;
   const activity=clamp((Math.abs(inner)+Math.abs(outer))/19);
   if(activity>.035){
    c.save();c.globalAlpha=activity*.92;
    const by=Math.min(89,y-h/2-21);
    curve(x+sign*55,Math.max(33,by+outer),x,Math.max(23,by-26+(inner+outer)*.44),x-sign*53,Math.max(31,by+inner),12,color);c.restore();
   }
   const puff=m.cheekPuff,blush=clamp(.28+.55*smile+.35*cheek+.35*puff),cx=x+sign*(52+15*puff),cy=275-15*cheek-8*smile;
   c.save();c.shadowBlur=8;c.globalAlpha=blush;
   const tone=assistant?'#ff917a':'#59dcf7';
   for(let j=-1;j<=1;j++)curve(cx+j*15-6,cy+8,cx+j*15,cy,cx+j*15+5,cy-9,6+2*cheek,tone);
   if(puff>.06){
    c.globalAlpha=clamp(puff*1.6);
    curve(cx+sign*18,cy-19-puff*15,cx+sign*(46+puff*38),cy,cx+sign*11,cy+21+puff*17,6+6*puff,color);
   }
   if(sneer>.18){
    const nx=x-sign*76;c.globalAlpha=clamp(sneer*1.5);
    curve(nx,cy-39,nx-sign*16,cy-30,nx-sign*15,cy-12,7,color);
   }
   c.restore();
  }
  mouth(c,m,color,curve);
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
