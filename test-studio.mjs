import assert from 'node:assert/strict';
import {personal,LABELS,Capture} from './personal.mjs';
import vm from 'node:vm';
import fs from 'node:fs';
import {extractMotion,FaceMotionFilter,neutralMotion} from './expression.mjs';
import {FaceMachine,STATES} from './behavior.mjs';

let replayStep,now=0,raf,initCount=0,releases=0,videoOnly=false,denyAll=false,resolveStream,wait=false;
const elements=new Map(),sessions=[],frames=[],requests=[],bus=new EventTarget(),dom=new EventTarget();
class Element extends EventTarget{
 constructor(){super();this.style={setProperty(){},removeProperty(){}};this.classList={contains:()=>false,toggle(){}};}
 setAttribute(){}before(){}prepend(){}append(){}replaceChildren(){}pause(){}async play(){}
}
const el=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
const video=el('#webcam');Object.assign(video,{videoWidth:640,videoHeight:480,readyState:3,currentTime:0});
Object.assign(dom,{querySelector:el,createElement:()=>new Element(),body:new Element()});
const audio=new EventTarget(),camera=new EventTarget();audio.stop=camera.stop=()=>releases++;
const stream=()=>({getTracks:()=>videoOnly?[camera]:[camera,audio],getVideoTracks:()=>[camera],getAudioTracks:()=>videoOnly?[]:[audio]});
const mediaDevices={getUserMedia:async opts=>{
 requests.push(opts);
 if(denyAll||(videoOnly&&opts.audio))throw Object.assign(new Error('No device'),{name:denyAll?'NotAllowedError':'NotFoundError'});
 if(wait)return new Promise(resolve=>resolveStream=resolve);
 return stream();
}};
let detected=true,patch={};
const points=Array.from({length:478},()=>({x:.5,y:.5}));points[33]={x:.3,y:.36};points[263]={x:.7,y:.36};points[1]={x:.5,y:.55};
const detectForVideo=()=>detected?{faceLandmarks:[points],faceBlendshapes:[{categories:Object.entries(patch).map(([categoryName,score])=>({categoryName,score}))}]}:{};
const sandbox={window:Object.assign(bus,{isSecureContext:true}),document:dom,performance:{now:()=>now},CustomEvent,console,
 setInterval:fn=>(replayStep=fn,1),clearInterval:()=>replayStep=null,setTimeout,fetch:async()=>({json:async()=>({configured:true})}),navigator:{mediaDevices},
 requestAnimationFrame:f=>(raf=f,1),cancelAnimationFrame:()=>raf=null,
 neutralMotion,FaceMachine,STATES,FaceMotionFilter,extractMotion,
 LocalExpressionModel:class{async init(){initCount++;}reset(){}async sample(){}current(){return null;}},
 loadVision:async()=>({FilesetResolver:{forVisionTasks:async()=>({})},FaceLandmarker:{createFromOptions:async()=>({detectForVideo})}})
};
bus.addEventListener('robot:session',e=>sessions.push(e.detail.active));
bus.addEventListener('robot:frame',e=>frames.push(e.detail));
const storage=new Map();
personal.storage={setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
Object.assign(sandbox,{personal,LABELS,Capture,Option:class{}});
dom.documentElement=new Element();bus.scrollTo=()=>{};
el('#teach-toggle').lastChild={};el('#demo').hidden=true;
for(const file of ['studio.mjs','camera.mjs','lesson.mjs']){
 const script=fs.readFileSync(new URL(file,import.meta.url),'utf8').replace(/^import .*?;\r?\n/gm,'').replace("import('./vendor/vision_bundle.mjs')",'loadVision()');
 vm.runInNewContext('(()=>{'+script+'\n})()',sandbox);
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const click=id=>el(id).dispatchEvent(new Event('click'));
function tick(ms){for(let i=0;i<ms;i+=100){video.currentTime+=.1;raf(now+=100);}}
await flush();assert.equal(initCount,1);assert.equal(requests.length,0);
click('#camera-start');await flush();assert.equal(video.srcObject.getTracks().length,2);
tick(3000);assert.equal(sessions.length,0);assert.equal(frames.at(-1).state,'calibrate');
detected=false;tick(1300);detected=true;tick(2700);
assert.deepEqual(sessions,[true]);assert.equal(frames.at(-1).state,'neutral');
patch={mouthFrownLeft:.36,mouthFrownRight:.36,browInnerUp:.24};tick(1200);
assert.equal(frames.at(-1).state,'sadLike');assert.equal(el('#reaction-label').textContent,'Quan tâm');
assert.equal(el('#export').disabled,false);
assert.equal(el('#calibration').hidden,true);
click('#camera-stop');assert.deepEqual(sessions,[true,false]);assert.equal(releases,2);assert.equal(video.srcObject,null);
videoOnly=true;patch={};click('#camera-start');await flush();tick(5600);
assert.equal(requests.at(-1).audio,false);assert.equal(frames.at(-1).state,'neutral');
assert.equal(sessions.filter(Boolean).length,1,'Camera-only mode must not start audio');
dom.hidden=true;dom.dispatchEvent(new Event('visibilitychange'));assert.equal(releases,3);assert.equal(video.srcObject,null);
dom.hidden=false;videoOnly=false;denyAll=true;click('#camera-start');await flush();
assert.match(el('#camera-status').textContent,/chưa cho phép/);assert.equal(el('#camera-start').hidden,false);
denyAll=false;wait=true;click('#camera-start');click('#camera-stop');resolveStream(stream());await flush();
assert.equal(releases,5);assert.equal(video.srcObject,null);
console.log('PASS camera to studio including calibration, exactly one voice session, live reaction, denied access, microphone fallback, hide and cancellation.');

const beforeReplay=requests.length,offset=frames.length;
el('#replay').onclick();
for(let i=0;i<1000;i++){now+=60;replayStep();}
const seen=new Set(frames.slice(offset).map(f=>f.state));
for(const key of Object.keys(STATES).filter(k=>!['idle','away','calibrate'].includes(k)))assert(seen.has(key),key);
assert.equal(requests.length,beforeReplay);assert(frames.slice(offset).every(f=>f.simulation&&!f.emotion));
el('#replay').onclick();assert.equal(replayStep,null);
console.log('PASS all 24 scenarios through the live state machine, without opening camera or fabricating FER+ estimates.');

wait=false;
const teach=el('#teach-toggle'),capture=el('#capture');
teach.onclick();
assert.equal(el('#lesson-label').value,'sadLike');
assert.equal(el('#lesson').hidden,false);
assert(!LABELS.includes('neutral'));
click('#camera-start');await flush();
assert.equal(requests.at(-1).audio,false);
tick(2200);assert.equal(capture.disabled,true);
tick(3400);assert.equal(capture.disabled,false);
assert.equal(sessions.filter(Boolean).length,1);
assert.equal(el('#expression-label').textContent,'Đang quan sát');
patch={mouthFrownLeft:.058,mouthFrownRight:.053,browInnerUp:.051};
capture.onclick();tick(2400);capture.onclick();assert.equal(storage.size,0);
capture.onclick();tick(3900);
assert.equal(personal.count('sadLike'),1);
tick(1000);assert.equal(frames.at(-1).personal,true);
assert.equal(el('#export').disabled,true);
assert.match(el('#expression-label').textContent,/Đã học/);
teach.onclick();assert.equal(video.srcObject,null);
patch={};click('#camera-start');await flush();tick(5500);
assert.equal(sessions.filter(Boolean).length,2);
patch={mouthFrownLeft:.045,mouthFrownRight:.042,browInnerUp:.036};
tick(1600);assert.equal(frames.at(-1).state,'sadLike');assert.equal(frames.at(-1).personal,true);
teach.onclick();assert.equal(video.srcObject,null);
el('#forget-all').onclick();el('#cancel-forget').onclick();assert.equal(storage.size,1);
el('#forget-label').onclick();el('#confirm-forget').onclick();assert.equal(storage.size,0);
assert.equal(personal.total,0);
console.log('PASS camera-only teaching, cancel, save, learned response on next session and confirmed removal.');
