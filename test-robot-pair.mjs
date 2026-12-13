import assert from 'node:assert/strict';
import {neutralMotion,extractMotion} from './expression.mjs';
import {STATES,FaceMachine,responsePose,servo,classifyFace} from './behavior.mjs';
import {Companion} from './companion.mjs';
import {oled,software} from './display.mjs';
const m=values=>({...neutralMotion(),...values});
const machine=new FaceMachine();
let now=0,frame;
function feed(patch,ms,scores=null,talking=false){
 for(let i=0;i<ms;i+=50)frame=machine.update(patch===null?null:m(patch),scores,now+=50,talking);
 return frame;
}
const relaxed={mouthFrownLeft:.23,mouthFrownRight:.21,browInnerUp:.18,pitch:.11,faceGeometry:1,mouthWidth:.62,outer0Y:.03,outer6Y:.03};
assert.equal(feed(null,500).state,'away');
feed(relaxed,2000);const before=frame.progress;
feed(null,2500);assert.equal(frame.progress,before);
feed({mouthSmileLeft:.8,mouthSmileRight:.9},1000);assert.equal(frame.progress,before);
feed(relaxed,3400);assert.equal(frame.state,'neutral');assert(Math.abs(frame.motion.pitch)<1e-5);
feed(relaxed,1000);assert.equal(frame.state,'neutral','Naturally lowered corners are a reference, not a check-in');
const slight={...relaxed,mouthFrownLeft:.32,mouthFrownRight:.3,outer0Y:.08,outer6Y:.08,browInnerUp:.34};
assert.equal(feed(slight,500).state,'neutral');
assert.equal(feed(slight,300).state,'sadLike');assert.equal(frame.latency,650);
const companion=new Companion();let prompt;
for(let i=0;i<85;i++){feed(slight,50);prompt=companion.observe(frame.motion,now,null,frame.state)||prompt;}
assert.equal(prompt.cue,'sadLike');
const concerned=responsePose(frame,{state:'speaking',level:.7},now);
assert.equal(concerned.mouthSmileLeft,0);assert.equal(concerned.jawOpen,.7);assert(guardFinite(concerned));
function guardFinite(v){return Object.values(v).every(Number.isFinite);}
assert.equal(feed(relaxed,600).state,'neutral');
assert.equal(feed({eyeBlinkLeft:1,eyeBlinkRight:1},200).state,'neutral');
assert.equal(feed({eyeBlinkLeft:1},250).state,'wink');
assert.equal(responsePose(frame,{},now).eyeBlinkRight,1);
assert.equal(frame.motion.eyeBlinkRight,0);
feed(relaxed,700);feed({jawOpen:.9,eyeSquintLeft:.5,eyeSquintRight:.5},1300,null,true);
assert.notEqual(frame.state,'yawn','Talking must not look like yawning');
assert.equal(feed(null,100).state,'neutral');assert.equal(feed(null,500).state,'away');
assert.equal(feed(relaxed,50).state,'neutral');
for(const [state,patch,emotion] of [
 ['smiling',{mouthSmileLeft:.7,mouthSmileRight:.8}],
 ['tenseLike',{browDownLeft:.9,browDownRight:.9,mouthPressLeft:.5,mouthPressRight:.5}],
 ['yawn',{jawOpen:.8,eyeSquintLeft:.6,eyeSquintRight:.6}],
 ['surprised',{jawOpen:.6,eyeWideLeft:.7,eyeWideRight:.7}],
 ['thoughtful',{eyeLookUpLeft:.84,eyeLookUpRight:.7,roll:.25}],
 ['discomfort',{}, {disgust:.81,neutral:.13}],
 ['fear',{}, {fear:.68,neutral:.3}],
 ['pucker',{...relaxed,mouthPucker:.82,mouthWidth:.48}],['eyesClosed',{eyeBlinkLeft:.97,eyeBlinkRight:.95}]
]){
 const turn=feed(patch,1400,emotion);assert.equal(turn.state,state);
 assert(guardFinite(responsePose(turn,{state:'listening'},now)));
}
assert.equal(classifyFace(m({}),{sadness:.7,neutral:.3},{sadness:.69}),'neutral');
const pose={yaw:0,pitch:0,roll:0},target={yaw:1,pitch:-1,roll:.7};
servo(pose,target,20);assert(pose.yaw<=.033&&pose.pitch>=-.0231);
for(let i=0;i<90;i++)servo(pose,target,25);
assert(pose.yaw<=.55&&pose.pitch>=-.32&&pose.roll<=.36&&pose.yaw>.54);
const points=Array.from({length:478},()=>({x:.5,y:.45}));points[33].x=.25;points[263].x=.58;
assert(extractMotion([],points).positionX>0);
// Exercise all face drawings and the non-WebGL path with a finite-coordinate guard.
const ops=[];
const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(obj,key)=>obj[key]||((...args)=>{for(const arg of args)if(typeof arg==='number')assert(Number.isFinite(arg));ops.push(key);})});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
const display=oled(),draw=software({width:430,height:360,getContext:()=>ctx},display.screen,'#62cffe');
for(const state of Object.keys(STATES)){
 const turn=responsePose({state,entered:0},{state:'listening'},230);
 display.paint(turn,'#62cffe',0,true,state==='smiling');draw(turn,STATES[state][2]);
}
assert.equal(ops.filter(x=>x==='drawImage').length,Object.keys(STATES).length);
assert.equal(ops.filter(x=>x==='save').length,ops.filter(x=>x==='restore').length);
console.log('PASS personal calibration, held cues, FER+ bias, speech, independent poses, servo limits, OLED and software rendering.');
