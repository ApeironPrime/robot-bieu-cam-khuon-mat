// FER+ runs locally. No webcam frame leaves the browser.
export const EMOTIONS=['neutral','happiness','surprise','sadness','anger','disgust','fear','contempt'];
export function probabilities(logits){
 const max=Math.max(...logits),values=Array.from(logits,x=>Math.exp(x-max)),sum=values.reduce((a,b)=>a+b,0);
 return Object.fromEntries(EMOTIONS.map((name,i)=>[name,values[i]/sum]));
}
export class LocalExpressionModel{
 constructor(){this.canvas=document.createElement('canvas');this.canvas.width=this.canvas.height=64;this.ctx=this.canvas.getContext('2d',{willReadFrequently:true});this.busy=false;this.lastRun=-Infinity;this.scores=null;this.at=0;this.samples=0;this.epoch=0;}
 async init(){
  this.ort=await import('./vendor/emotion/ort.wasm.min.mjs');
  this.ort.env.wasm.numThreads=1;this.ort.env.wasm.wasmPaths=new URL('./vendor/emotion/',import.meta.url).href;
  this.session=await this.ort.InferenceSession.create('./vendor/emotion/emotion-ferplus-8.onnx',{executionProviders:['wasm'],graphOptimizationLevel:'all'});
 }
 reset(){this.epoch++;this.scores=null;this.samples=0;this.at=0;}
 current(now){return this.samples>=3&&now-this.at<1800?this.scores:null;}
 async sample(video,points,now){
  if(!this.session||this.busy||now-this.lastRun<300)return;
  this.busy=true;this.lastRun=now;const epoch=this.epoch;
  try{
   // A square face crop with a small border, followed by 64x64 grayscale 0..255.
   const xs=points.map(p=>p.x*video.videoWidth),ys=points.map(p=>p.y*video.videoHeight);
   const cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2;
   const size=Math.min(video.videoWidth,video.videoHeight,Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))*1.12);
   const x=Math.max(0,Math.min(video.videoWidth-size,cx-size/2)),y=Math.max(0,Math.min(video.videoHeight-size,cy-size/2));
   this.ctx.drawImage(video,x,y,size,size,0,0,64,64);
   const rgba=this.ctx.getImageData(0,0,64,64).data,input=new Float32Array(4096);
   for(let i=0;i<input.length;i++)input[i]=rgba[4*i]*.299+rgba[4*i+1]*.587+rgba[4*i+2]*.114;
   const result=await this.session.run({[this.session.inputNames[0]]:new this.ort.Tensor('float32',input,[1,1,64,64])});
   if(epoch!==this.epoch)return;
   const scores=probabilities(result[this.session.outputNames[0]].data);
   this.scores=Object.fromEntries(EMOTIONS.map(name=>[name,this.scores?this.scores[name]*.55+scores[name]*.45:scores[name]]));
   this.samples++;this.at=performance.now();
  }finally{this.busy=false;}
 }
}
