import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {Companion,ConversationPacer} from './companion.mjs';
import {VoiceSegmenter,asBase64,rms} from './audio-utils.mjs';
import {neutralMotion} from './expression.mjs';
const elements=new Map(),handlers={},events=[],calls=[];let now=0,processor=null,contexts=[],holdVoice=false,resolveVoice,failVoice=false;
for(const name of ['voice-status','companion-state','camera-start','voice-retry','user-state','robot-message','your-message','camera-stop','chat-provider'])elements.set('#'+name,{hidden:false,textContent:'',addEventListener:(type,f)=>handlers['#'+name+':'+type]=f,click(){handlers['#'+name+':click']?.();}});
function node(){return {connect(){},disconnect(){},gain:{value:0}};}
class AudioContext{
 constructor(){this.state='running';this.sampleRate=16000;this.destination={};contexts.push(this);}
 async resume(){this.state='running';}async close(){this.state='closed';}
 createMediaStreamSource(){return node();}createGain(){return node();}createScriptProcessor(){processor=node();return processor;}
 createAnalyser(){return {...node(),fftSize:256,getFloatTimeDomainData(data){data.fill(.05);}};}
 createBufferSource(){return {...node(),start(){queueMicrotask(()=>this.onended?.());},stop(){this.onended?.();}};}
 async decodeAudioData(){return {duration:1};}
}
const voiceResult={transcript:'今日は少し疲れました。',text:'お疲れさまです。少し休みませんか？'};
const fetch=async(path,options)=>{
 if(path==='/api/status')return {json:async()=>({configured:true})};
 const payload=JSON.parse(options.body);calls.push({path,payload,signal:options.signal});
 if(path==='/api/speech')return {ok:true,arrayBuffer:async()=>new ArrayBuffer(48)};
 if(path==='/api/voice'&&failVoice){failVoice=false;return {ok:false,json:async()=>({message:'quota'})};}
 if(path==='/api/voice'&&holdVoice)return new Promise(resolve=>resolveVoice=()=>resolve({ok:true,json:async()=>voiceResult}));
 return {ok:true,json:async()=>path==='/api/voice'?voiceResult:{text:'何かありましたか？'}};
};
let frame=0;
let timer=null;
const sandbox={Companion,ConversationPacer,setInterval:f=>(timer=f,1),clearInterval:()=>{timer=null;},VoiceSegmenter,asBase64,rms,fetch,Float32Array,MediaStream:class{constructor(tracks){this.tracks=tracks;}},AbortController,AbortSignal:{any:signals=>signals[0],timeout:()=>null},performance:{now:()=>now},requestAnimationFrame:()=>++frame,cancelAnimationFrame(){},window:{AudioContext,addEventListener:(type,f)=>handlers[type]=f,dispatchEvent:e=>events.push(e.detail)},CustomEvent:class{constructor(type,data){this.type=type;this.detail=data.detail;}},document:{documentElement:{dataset:{}},querySelector:selector=>{assert(elements.has(selector),selector);return elements.get(selector);}}};
vm.runInNewContext(fs.readFileSync(new URL('./conversation.mjs',import.meta.url),'utf8').replace(/^import .*?;\r?\n/gm,''),sandbox);
const flush=()=>new Promise(resolve=>setImmediate(resolve));await flush();
handlers['#camera-start:click']();handlers['robot:session']({detail:{active:true,stream:{getAudioTracks:()=>[{}]}}});await flush();
assert.equal(calls[0].payload.kind,'greeting');
const sad={...neutralMotion(),mouthFrownLeft:.7,mouthFrownRight:.7,browInnerUp:.5};
for(now=0;now<=4000;now+=100)handlers['robot:observation']({detail:{motion:sad,now}});await flush();
assert.deepEqual(calls.map(c=>c.path),['/api/chat','/api/speech','/api/chat','/api/speech']);assert(events.some(e=>e.state==='speaking'&&e.level>.03),'Speaking motion follows the analyser');
function feedSpeech(){
 for(let i=0;i<5;i++){now+=100;processor.onaudioprocess({inputBuffer:{getChannelData:()=>new Float32Array(1600).fill(.2)}});}
 for(let i=0;i<13;i++){now+=100;processor.onaudioprocess({inputBuffer:{getChannelData:()=>new Float32Array(1600).fill(.001)}});}
}
now+=500;feedSpeech();await flush();
assert.equal(calls.filter(c=>c.path==='/api/voice').length,1);assert.equal(calls.filter(c=>c.path==='/api/speech').length,3);assert.equal(elements.get('#your-message').textContent,voiceResult.transcript);assert(calls.find(c=>c.path==='/api/voice').payload.audio.length>1000);
// More than one successful microphone turn must automatically rearm listening.
for(let turn=0;turn<3;turn++){now+=500;feedSpeech();await flush();}
assert.equal(calls.filter(c=>c.path==='/api/voice').length,4);
const latest=calls.filter(c=>c.path==='/api/voice').at(-1);assert.equal(latest.payload.history.at(-2).text,voiceResult.transcript);
// Silence with a visible face gently continues the conversation, at most twice.
for(const wait of [18001,30001]){now+=wait;handlers['robot:observation']({detail:{motion:neutralMotion(),now}});timer();await flush();}
assert.equal(calls.filter(c=>c.payload.kind==='followup').length,2);
now+=60000;handlers['robot:observation']({detail:{motion:neutralMotion(),now}});timer();await flush();
assert.equal(calls.filter(c=>c.payload.kind==='followup').length,2);
// User speech resets the silence allowance, while a defer suppresses followups.
voiceResult.transcript='Để sau nhé';now+=500;feedSpeech();await flush();now+=20000;
handlers['robot:observation']({detail:{motion:neutralMotion(),now}});timer();await flush();
assert.equal(calls.filter(c=>c.payload.kind==='followup').length,2);
holdVoice=true;now+=500;feedSpeech();assert(resolveVoice,'Voice request started');const speechBefore=calls.filter(c=>c.path==='/api/speech').length;
handlers['robot:session']({detail:{active:false}});resolveVoice();await flush();
assert.equal(calls.filter(c=>c.path==='/api/speech').length,speechBefore,'A stopped session cannot play a stale reply');assert.equal(contexts.at(-1).state,'closed');assert.equal(timer,null);assert(calls.filter(c=>c.path==='/api/voice').at(-1).signal.aborted);assert.equal(events.at(-1).state,'idle');
holdVoice=false;failVoice=true;handlers['#camera-start:click']();handlers['robot:session']({detail:{active:true,stream:{getAudioTracks:()=>[{}]}}});await flush();now+=500;feedSpeech();await flush();
assert.equal(elements.get('#voice-retry').hidden,false);const beforeErrorPrompts=calls.length;
for(let i=0;i<50;i++){now+=100;handlers['robot:observation']({detail:{motion:sad,now}});}await flush();assert.equal(calls.length,beforeErrorPrompts,'An audio error pauses automatic requests');
await handlers['#voice-retry:click']();now+=500;feedSpeech();await flush();assert.equal(elements.get('#voice-retry').hidden,true);handlers['robot:session']({detail:{active:false}});
console.log('PASS face cue → spoken question → four automatic microphone turns → Japanese speech, greeting, two bounded contextual followups and defer; sound-driven mouth, no text input, cancellation and audio cleanup.');
