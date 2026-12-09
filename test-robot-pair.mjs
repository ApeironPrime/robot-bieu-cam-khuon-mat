import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {neutralMotion} from './expression.mjs';
const handlers={},frames=[],traces=[[],[]];
const canvases=traces.map((trace,index)=>({
 getContext(){return new Proxy({},{get:(_,key)=>(...args)=>{for(const arg of args)if(typeof arg==='number')assert(Number.isFinite(arg));traces[index].push([key,...args]);},set:()=>true});},
 getBoundingClientRect:()=>({width:400,height:320}),setAttribute(){},closest:()=>({classList:{toggle(){}}})
}));
const sandbox={neutralMotion,Float32Array,Math,devicePixelRatio:1,matchMedia:()=>({matches:false}),document:{querySelector:selector=>selector==='#robot-face'?canvases[0]:canvases[1]},window:{addEventListener:(type,f)=>handlers[type]=f},ResizeObserver:class{constructor(f){this.f=f}observe(){this.f()}},requestAnimationFrame:f=>frames.push(f)};
vm.runInNewContext(fs.readFileSync(new URL('./robot-face.mjs',import.meta.url),'utf8').replace(/^import .*?;\r?\n/gm,''),sandbox);
let now=0;
function step(){for(let i=0;i<30;i++){const next=frames.splice(0);traces[0]=[];traces[1]=[];for(const f of next)f(now+=16);}}
handlers['robot:face']({detail:{active:true,tracking:true,motion:{...neutralMotion(),eyeBlinkLeft:1,mouthFrownLeft:.6,mouthFrownRight:.6},label:'test'}});step();
assert.equal(traces[0].filter(c=>c[0]==='roundRect'&&c[3]===22).length,1,'Left robot independently mirrors a wink');
assert.equal(traces[1].filter(c=>c[0]==='roundRect'&&c[3]===22).length,2,'Companion keeps its own eyes');
handlers['robot:companion']({detail:{state:'speaking',level:.8,cue:'sadLike'}});step();
const openMouth=commands=>commands.some(c=>c[0]==='ellipse'&&c[1]===0&&c[2]===22&&c[4]>15);
assert(openMouth(traces[1]),'Right mouth opens from the audio level');assert(!openMouth(traces[0]),'Assistant audio never drives the user avatar');
handlers['robot:companion']({detail:{state:'listening',level:0}});step();assert(!openMouth(traces[1]));
for(const commands of traces)assert.equal(commands.filter(c=>c[0]==='save').length,commands.filter(c=>c[0]==='restore').length);
console.log('PASS two independent robots: left face mirroring, right sound-driven mouth, listening pose and finite balanced rendering.');
