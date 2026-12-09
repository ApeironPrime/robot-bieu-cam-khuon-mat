export function rms(samples){let sum=0;for(const x of samples)sum+=x*x;return Math.sqrt(sum/Math.max(1,samples.length));}
export function encodeWav(chunks,inputRate){
 const length=chunks.reduce((sum,chunk)=>sum+chunk.length,0),all=new Float32Array(length);let offset=0;
 for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.length;}
 const rate=16000,count=Math.min(240000,Math.floor(length*rate/inputRate));
 const output=new ArrayBuffer(44+count*2),view=new DataView(output);
 const text=(at,value)=>{for(let i=0;i<value.length;i++)view.setUint8(at+i,value.charCodeAt(i));};
 text(0,'RIFF');view.setUint32(4,36+count*2,true);text(8,'WAVE');text(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);text(36,'data');view.setUint32(40,count*2,true);
 for(let i=0;i<count;i++){
  const a=Math.floor(i*inputRate/rate),b=Math.max(a+1,Math.min(length,Math.floor((i+1)*inputRate/rate)));let sum=0;
  for(let j=a;j<b;j++)sum+=all[j]||0;const value=Math.max(-1,Math.min(1,sum/(b-a)));
  view.setInt16(44+i*2,value<0?value*32768:value*32767,true);
 }
 return output;
}
export function asBase64(buffer){const bytes=new Uint8Array(buffer);let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(binary);}
export class VoiceSegmenter{
 constructor({sampleRate,onSegment,onStart=()=>{}}){this.rate=sampleRate;this.onSegment=onSegment;this.onStart=onStart;this.enabled=false;this.reset();}
 reset(){this.recording=false;this.chunks=[];this.pre=[];this.preLength=0;this.started=0;this.lastVoice=0;this.voiceSince=null;this.noise=.003;}
 setEnabled(value){this.enabled=value;this.reset();}
 process(input,now){
  if(!this.enabled)return;
  const volume=rms(input),threshold=Math.max(.014,this.noise*2.8);
  if(!this.recording&&volume<threshold)this.noise=Math.max(.002,Math.min(.025,this.noise*.97+volume*.03));
  if(!this.recording){
   const chunk=input.slice();this.pre.push(chunk);this.preLength+=chunk.length;
   while(this.preLength>this.rate*.35&&this.pre.length>1)this.preLength-=this.pre.shift().length;
   if(volume>threshold){if(this.voiceSince===null)this.voiceSince=now;}else this.voiceSince=null;
   if(this.voiceSince===null||now-this.voiceSince<120)return;
   this.recording=true;this.started=now;this.lastVoice=now;this.chunks=[...this.pre];this.pre=[];this.preLength=0;this.onStart();return;
  }
  this.chunks.push(input.slice());if(volume>threshold)this.lastVoice=now;
  if(now-this.lastVoice>=1100||now-this.started>=14600){
   const chunks=this.chunks;this.reset();this.enabled=false;
   if(chunks.reduce((sum,c)=>sum+c.length,0)>=this.rate*.2)this.onSegment(encodeWav(chunks,this.rate));
  }
 }
}
