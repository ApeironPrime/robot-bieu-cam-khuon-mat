import assert from 'node:assert/strict';
import {neutralMotion} from './expression.mjs';
import {baseline,relativeMotion,classifyFace,facialDetails,FaceMachine,STATES} from './behavior.mjs';
import {Capture,PersonalMemory,LABELS,vector} from './personal.mjs';
import {Companion} from './companion.mjs';

const data=new Map();
const store={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
const memory=new PersonalMemory(store);
const rest={...neutralMotion(),faceGeometry:1,mouthWidth:.62,mouthPucker:.16};
const base=baseline(Array(30).fill(rest));
const face={...rest,mouthPucker:.98};
const subtle={...face,browDownLeft:.21,browDownRight:.18,mouthPressLeft:.17,mouthPressRight:.19};
const normal=relativeMotion(rest,base),sample=relativeMotion(subtle,base);
const frames=m=>Array.from({length:20},()=>vector(m));
assert.equal(new Set(LABELS).size,24);
for(const key of LABELS)assert.ok(Object.hasOwn(STATES,key));
for(const m of [face,{...face,mouthWidth:.59},{...face,mouthWidth:.42,yaw:.42},{...face,faceGeometry:0}]){
 assert.equal(classifyFace(m,null,base),'neutral');
 assert(!facialDetails(relativeMotion(m,base)).some(x=>x.label==='Chu môi'));
}
assert.equal(classifyFace({...face,mouthWidth:.46},null,base),'pucker');
assert.equal(classifyFace({...face,mouthWidth:.46},null,base,true),'neutral');
assert.equal(classifyFace({...face,mouthWidth:.46,mouthFrownLeft:.28,mouthFrownRight:.3,browInnerUp:.25},null,base),'sadLike');
assert.equal(classifyFace(subtle,null,base),'neutral');
assert.throws(()=>memory.learn('sadLike',frames(normal)),/thư giãn/);
assert.throws(()=>memory.learn('pucker',frames(sample)),/thu hẹp/);
assert.throws(()=>memory.learn('sadLike',frames(sample).slice(0,8)),/đủ khung/);
assert.throws(()=>memory.learn('sadLike',[...frames(sample),...frames(normal)]),/thay đổi/);
const capture=new Capture('sadLike',0);
const valid={motion:sample,state:'neutral',progress:5000,quality:true};
let now=0,step;
for(const invalid of [{quality:false},{simulation:true},{motion:null},{progress:4000},{motion:{...sample,yaw:.6}}]){
 capture.push({...valid,now:now+=1900});
 assert(capture.frames.length);
 assert.equal(capture.push({...valid,...invalid,now:now+=50}).progress,0);
 assert.equal(capture.frames.length,0);
}
for(let i=0;i<72;i++)step=capture.push({...valid,now:now+=50});
assert(step.complete);
memory.learn('sadLike',capture.frames);
memory.learn('neutral',frames(normal));
assert.throws(()=>memory.learn('pressed',frames(sample)),/quá giống/);
const saved=JSON.parse([...data.values()][0]);
assert.deepEqual(Object.keys(saved),['sadLike','neutral']);
assert.deepEqual(saved.sadLike,[vector(sample)]);
assert.equal(sample.mouthPucker,0);

const reload=new PersonalMemory(store);
assert.equal(reload.match(sample),'sadLike');
assert.equal(reload.match(normal),'neutral');
assert.equal(reload.match({...sample,pitch:.41}),null);
assert.equal(reload.match(sample,true),null);
assert.equal(reload.match({...sample,mouthSmileLeft:.92,mouthSmileRight:.92}),null);
const machine=new FaceMachine(reload),buddy=new Companion();
let f,check;
for(let t=0;t<10500;t+=50){
 const observation=t<=5100?{...rest,mouthPucker:.3,mouthWidth:.6}:{...subtle,mouthWidth:.6,browDownLeft:.19,mouthPressRight:.17};
 f=machine.update(observation,null,t);
 check??=buddy.observe(f.motion,t,null,f.state);
}
assert.equal(f.state,'sadLike');
assert.equal(f.personal,true);
assert.equal(check.cue,'sadLike');
assert.match(check.text,/何か/);
assert.equal(machine.update(subtle,null,10500,false,false).personal,false);
machine.reset(true);
assert.equal(machine.update(sample,null,10600).personal,false);
const two=new PersonalMemory(store);
two.learn('pressed',frames({...sample,browDownLeft:.4}));
assert.equal(two.match({...sample,browDownLeft:.305}),null);
for(let i=0;i<10;i++)two.learn('sadLike',frames(sample));
assert.equal(two.count('sadLike'),8);
two.remove('sadLike',true);assert.equal(two.count('sadLike'),7);
two.remove('sadLike');assert.equal(new PersonalMemory(store).total,2);
two.remove(null);assert.equal(data.size,0);
const failed=new PersonalMemory({getItem:()=>'{',setItem(){throw Error();}});
assert.throws(()=>failed.learn('sadLike',frames(sample)),/Chưa lưu/);
assert.equal(failed.total,0);
console.log('PASS pucker suppression, training quality, storage reload, subtle sadness, Japanese check-in, ambiguity, speech, simulation and erasure.');
