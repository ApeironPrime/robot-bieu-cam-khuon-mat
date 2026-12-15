import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {personal} from './personal.mjs';
import {Companion,ConversationPacer} from './companion.mjs';
import {VoiceSegmenter,asBase64,rms} from './audio-utils.mjs';

// 1. Test actions.mjs tool sync, YouTube popup/fallback, notes & reminders + due reminder speech
const els=new Map(),bus=new EventTarget(),openedUrls=[];
class El extends EventTarget{
 constructor(id){super();this.id=id;this.style={setProperty(){}};this.hidden=false;this.value='';this.textContent='';this.children=[];}
 setAttribute(k,v){this[k]=v;}
 getAttribute(k){return this[k];}
 replaceChildren(...nodes){this.children=nodes;}
 append(...nodes){this.children.push(...nodes);}
}
const dom={
 querySelector:s=>{if(!els.has(s))els.set(s,new El(s));return els.get(s);},
 createElement:tag=>new El(tag),
};
let intervalFn=null;
let fetchedSpeech=[];
let remindersState=[{id:'r1',title:'水を飲む',dueAt:1000,done:false,createdAt:500}];
let notesState=[{id:'n1',content:'牛乳を買う',tag:'shop',createdAt:500}];
const fetchMock=async(path,opts)=>{
 if(path==='/api/notes'&&!opts)return {ok:true,json:async()=>({notes:notesState})};
 if(path==='/api/reminders'&&!opts)return {ok:true,json:async()=>({reminders:remindersState})};
 if(path==='/api/reminders'&&opts){
  const body=JSON.parse(opts.body);
  if(body.action==='complete'){
   remindersState=remindersState.map(r=>r.id===body.id?{...r,done:body.done}:r);
  }
  return {ok:true,json:async()=>({reminders:remindersState})};
 }
 if(path==='/api/speech'){
  fetchedSpeech.push(JSON.parse(opts.body));
  return {ok:true,arrayBuffer:async()=>new ArrayBuffer(16)};
 }
 return {ok:true,json:async()=>({})};
};
class AudioCtx{
 constructor(){this.state='running';this.destination={};}
 async resume(){}
 async decodeAudioData(){return {};}
 createBufferSource(){return {connect(){},start(){}};}
}
const actionSandbox={
 personal,
 window:Object.assign(bus,{open:(u)=>{openedUrls.push(u);return null;},AudioContext:AudioCtx}),
 document:dom,
 fetch:fetchMock,
 setInterval:fn=>(intervalFn=fn,1),
 clearInterval:()=>{},
 setTimeout,
 clearTimeout,
 CustomEvent,
 Date:{now:()=>2000},
 console,
};
vm.runInNewContext(fs.readFileSync(new URL('./actions.mjs',import.meta.url),'utf8').replace(/^import .*?;\r?\n/gm,''),actionSandbox);
const flush=()=>new Promise(r=>setImmediate(r));
await flush();

// Trigger open_youtube action with blocked popup -> fallback link visible
bus.dispatchEvent(new actionSandbox.CustomEvent('robot:action',{detail:{
 action:{type:'open_youtube',url:'https://www.youtube.com/results?search_query=lofi',query:'lofi'},
 notes:notesState,
 reminders:remindersState,
}}));
assert.equal(openedUrls[0],'https://www.youtube.com/results?search_query=lofi');
assert.equal(els.get('#youtube-fallback').hidden,false);
assert.equal(els.get('#youtube-link').href,'https://www.youtube.com/results?search_query=lofi');

// Trigger periodic due-reminder check -> marks done and speaks Japanese reminder
await intervalFn();
assert.equal(remindersState[0].done,true);
assert.equal(fetchedSpeech.length,1);
assert.match(fetchedSpeech[0].text,/時間ですよ/);

// 2. Test conversation.mjs immediate wellness handling + queue max 1 + cooldown
const cEls=new Map(),cHandlers={},cCalls=[];
for(const name of ['voice-status','companion-state','camera-start','voice-retry','user-state','robot-message','your-message','camera-stop','chat-provider']){
 cEls.set('#'+name,{hidden:false,textContent:'',addEventListener:(t,f)=>cHandlers['#'+name+':'+t]=f});
}
let cNow=0,holdChat=false,resolveChat=null;
const cFetch=async(path,opts)=>{
 if(path==='/api/status')return {json:async()=>({configured:true})};
 const payload=JSON.parse(opts.body);cCalls.push({path,payload});
 if(path==='/api/speech')return {ok:true,arrayBuffer:async()=>new ArrayBuffer(16)};
 if(path==='/api/chat'&&holdChat)return new Promise(r=>resolveChat=()=>r({ok:true,json:async()=>({text:'挨拶です。'})}));
 return {ok:true,json:async()=>({text:'少し休憩しましょう。'})};
};
function node(){return {connect(){},disconnect(){},gain:{value:0}};}
class cAudio{
 constructor(){this.state='running';this.sampleRate=16000;this.destination={};}
 async resume(){}async close(){}
 createMediaStreamSource(){return node();}createGain(){return node();}createScriptProcessor(){return node();}
 createAnalyser(){return {...node(),fftSize:256,getFloatTimeDomainData(d){d.fill(0);}};}
 createBufferSource(){return {...node(),start(){queueMicrotask(()=>this.onended?.());},stop(){}};}
 async decodeAudioData(){return {};}
}
const convSandbox={
 Companion,ConversationPacer,VoiceSegmenter,asBase64,rms,
 fetch:cFetch,Float32Array,MediaStream:class{},AbortController,AbortSignal:{any:s=>s[0],timeout:()=>null},
 performance:{now:()=>cNow},requestAnimationFrame:()=>1,cancelAnimationFrame(){},setInterval:()=>1,clearInterval(){},
 window:{AudioContext:cAudio,addEventListener:(t,f)=>cHandlers[t]=f,dispatchEvent(){}},
 CustomEvent:class{constructor(t,d){this.type=t;this.detail=d?.detail;}},
 document:{documentElement:{dataset:{}},querySelector:s=>cEls.get(s)},
};
vm.runInNewContext(fs.readFileSync(new URL('./conversation.mjs',import.meta.url),'utf8').replace(/^import .*?;\r?\n/gm,''),convSandbox);
await flush();
holdChat=true;
cHandlers['#camera-start:click']();
cHandlers['robot:session']({detail:{active:true,stream:{getAudioTracks:()=>[{}]}}});
await flush();
// While greeting is in-flight (busy=true), send two wellness events -> max 1 queued
cNow=1000;
cHandlers['robot:wellness']({detail:{cue:'yawn',ja:'あくび'}});
cHandlers['robot:wellness']({detail:{cue:'eyeRub',ja:'こする'}});
holdChat=false;resolveChat();await flush();
const wellnessCalls=cCalls.filter(c=>c.path==='/api/chat'&&c.payload.kind==='wellness');
assert.equal(wellnessCalls.length,1,'Max 1 wellness alert queued while busy');
assert.equal(wellnessCalls[0].payload.cue,'eyeRub');
// Immediate trigger when idle
cNow=5000;
cHandlers['robot:wellness']({detail:{cue:'eyeFatigue',ja:'疲れ'}});
await flush();
assert.equal(cCalls.filter(c=>c.path==='/api/chat'&&c.payload.kind==='wellness').length,2);
// Same cue within cooldown is suppressed
cNow=10000;
cHandlers['robot:wellness']({detail:{cue:'eyeFatigue',ja:'疲れ'}});
await flush();
assert.equal(cCalls.filter(c=>c.path==='/api/chat'&&c.payload.kind==='wellness').length,2);

// 3. Test camera.mjs keeps running on visibilitychange when PiP is active
let camStops=0;
const camEls=new Map(),camBus=new EventTarget(),camDom=new EventTarget();
class CamEl extends EventTarget{
 constructor(){super();this.style={};this.classList={contains:()=>false};this.textContent='';this.hidden=false;}
 pause(){}async play(){}
}
const camEl=s=>{if(!camEls.has(s))camEls.set(s,new CamEl());return camEls.get(s);};
const camTrack=new EventTarget();camTrack.stop=()=>camStops++;
const camStream={getTracks:()=>[camTrack],getVideoTracks:()=>[camTrack],getAudioTracks:()=>[]};
Object.assign(camDom,{querySelector:camEl,body:new CamEl(),documentElement:new CamEl(),hidden:false});
const camSandbox={
 window:Object.assign(camBus,{isSecureContext:true}),
 document:camDom,
 performance:{now:()=>100},
 CustomEvent,
 console,
 setTimeout,clearTimeout,
 fetch:async()=>({json:async()=>({configured:false})}),
 navigator:{mediaDevices:{getUserMedia:async()=>camStream}},
 requestAnimationFrame:()=>1,cancelAnimationFrame(){},
 extractMotion:()=>({}),FaceMotionFilter:class{reset(){}update(){return {face:true,motion:{}};}} ,
 LocalExpressionModel:class{async init(){}reset(){}async sample(){}current(){return null;}},
 loadVision:async()=>({FilesetResolver:{forVisionTasks:async()=>({})},FaceLandmarker:{createFromOptions:async()=>({detectForVideo:()=>({})})}}),
};
vm.runInNewContext(fs.readFileSync(new URL('./camera.mjs',import.meta.url),'utf8').replace(/^import .*?;\r?\n/gm,'').replace("import('./vendor/vision_bundle.mjs')",'loadVision()'),camSandbox);
await flush();
camEl('#camera-start').dispatchEvent(new Event('click'));
await flush();
camBus.dispatchEvent(new camSandbox.CustomEvent('robot:pip',{detail:{active:true,window:null}}));
camDom.hidden=true;
camDom.dispatchEvent(new Event('visibilitychange'));
assert.equal(camStops,0,'Camera stays active when hidden while PiP is open');
camBus.dispatchEvent(new camSandbox.CustomEvent('robot:pip',{detail:{active:false,window:null}}));
camDom.dispatchEvent(new Event('visibilitychange'));
assert.equal(camStops,1,'Camera stops when hidden and PiP is closed');

console.log('PASS actions.mjs YouTube/notes/reminders/due speech, conversation.mjs instant wellness + cooldown + max-1 queue, and camera.mjs PiP visibility.');
