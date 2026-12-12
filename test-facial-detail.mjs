import assert from 'node:assert/strict';
import {extractMotion,neutralMotion} from './expression.mjs';
import {relativeMotion,baseline,classifyFace,facialDetails,FaceMachine,responsePose} from './behavior.mjs';
import {oled} from './display.mjs';
const m=patch=>({...neutralMotion(),...patch});
// Translation, distance and roll should not affect measured brow and iris movement.
function mesh(angle=0,scale=1){
 const points=Array.from({length:478},()=>({x:.5,y:.5}));
 const coords={33:[-.20,0],133:[-.08,0],362:[.08,0],263:[.20,0],1:[0,.15],468:[-.14,0],473:[.14,0],
  105:[-.14,-.062],107:[-.08,-.058],334:[.14,-.062],336:[.08,-.058],
  160:[-.16,-.016],158:[-.12,-.016],144:[-.16,.016],153:[-.12,.016],
  385:[.12,-.016],387:[.16,-.016],380:[.12,.016],373:[.16,.016]};
 for(const [index,[x,y]] of Object.entries(coords))points[index]={
  x:.48+scale*(Math.cos(angle)*x-Math.sin(angle)*y),
  y:.4+scale*(Math.sin(angle)*x+Math.cos(angle)*y)};
 return points;
}
const rest=extractMotion([],mesh(),1),base=baseline(Array(25).fill(rest));
const rotated=relativeMotion(extractMotion([],mesh(.21,.79),1),base);
assert(Math.abs(rotated.browOuterUpLeft)<.01&&Math.abs(rotated.eyeLookOutRight)<.01);
const moved=mesh();moved[334].y-=.032;moved[473].x+=.016;moved[468].x+=.016;
const measured=relativeMotion(extractMotion([],moved,1),base);
assert(measured.browOuterUpLeft>.65&&measured.browOuterUpRight<.03);
assert(measured.eyeLookOutLeft>.42&&measured.eyeLookInRight>.42,'Both irises follow the same mirrored gaze');
const user=baseline(Array.from({length:51},(_,i)=>m({browOuterUpLeft:.22+.03*Math.sin(i),mouthSmileLeft:.26,mouthSmileRight:.17})));
assert.equal(classifyFace(m({browOuterUpLeft:.24,mouthSmileLeft:.26,mouthSmileRight:.17}),null,user),'neutral');
assert.equal(classifyFace(m({mouthSmileLeft:.48,mouthSmileRight:.39}),null,user),'softSmile');
const mixed=m({mouthSmileRight:.89,mouthSmileLeft:.12,eyeBlinkRight:.98,browOuterUpLeft:.72,roll:.24});
const machine=new FaceMachine();machine.reset(true);
let frame;
for(let i=0;i<=200;i+=40)frame=machine.update(mixed,null,i);
assert.equal(frame.state,'wink');
assert.deepEqual(new Set(frame.details.map(s=>s.label)),new Set(['Nháy mắt phải','Nhướng mày trái','Cười lệch phải','Nghiêng đầu']));
const friend=responsePose(frame,{},200);
assert.equal(friend.eyeBlinkLeft,1);assert(friend.mouthSmileLeft>friend.mouthSmileRight);
assert(friend.browOuterUpRight>.4);
frame=machine.update(m({}),null,240);
assert.equal(responsePose(frame,{},240).eyeBlinkLeft,1,'A short wink response must not swap eyes mid-animation');
assert.equal(facialDetails(null).length,0);
for(const p of [{mouthPucker:.8},{mouthPressLeft:.8,mouthPressRight:.8},{jawOpen:.35,mouthFunnel:.63},{mouthRollLower:.75}]){
 assert.equal(classifyFace(m(p),null,{},true),'neutral','Talking suppresses lip-only interpretations');
}
const trace=[],ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(obj,key)=>obj[key]||((...args)=>{assert(args.every(Number.isFinite));trace.push([key,...args]);})});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
const panel=oled();
function render(patch){
 trace.length=0;
 panel.paint(m({faceGeometry:1,mouthWidth:.6,inner0X:.24,inner6X:-.24,outer0X:.3,outer6X:-.3,...patch}),'#47e8ff',0,false,false);
 return trace.map(line=>line.join(' '));
}
const still=render({});
assert.notDeepEqual(render({outer6Y:-.08}),still,'The outer lip can move even when the inner lip is shut');
assert.notDeepEqual(render({cheekPuff:.72}),still);
assert.notDeepEqual(render({mouthSmileLeft:.27}),render({mouthSmileRight:.27}));
assert.notDeepEqual(render({mouthPressLeft:.8,mouthPressRight:.8}),render({mouthRollLower:.8}));
console.log('PASS independent brows and irises, scale and roll compensation, personalized noise suppression, compound right wink, lip contours and speech gating.');
