import assert from 'node:assert/strict';
import fs from 'node:fs';
import {probabilities,LocalExpressionModel} from './emotion.mjs';
import * as ort from './vendor/emotion/ort.wasm.min.mjs';
const scores=probabilities([0,0,0,4,0,0,0,0]);
assert(scores.sadness>.8);assert(Math.abs(Object.values(scores).reduce((a,b)=>a+b)-1)<1e-6);
// Exercise the actual bundled runtime and actual model, not a mocked classifier.
ort.env.wasm.numThreads=1;
const session=await ort.InferenceSession.create(new Uint8Array(fs.readFileSync(new URL('./vendor/emotion/emotion-ferplus-8.onnx',import.meta.url))),{executionProviders:['wasm']});
const result=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',new Float32Array(4096).fill(100),[1,1,64,64])});
const logits=result[session.outputNames[0]].data;
assert.equal(logits.length,8);assert(logits.every(Number.isFinite));assert(Math.abs(logits[0]-4.183054)<.001);
// Test browser crop preprocessing, temporal smoothing and stale-request cleanup.
let crop,release;
globalThis.document={createElement:()=>({getContext:()=>({drawImage:(...args)=>{crop=args;},getImageData:()=>({data:new Uint8ClampedArray(64*64*4).fill(100)})})})};
const model=new LocalExpressionModel();model.ort=ort;model.session=session;
await model.sample({videoWidth:640,videoHeight:480},[{x:.3,y:.2},{x:.6,y:.7}],1000);
assert.equal(crop.length,9);assert.equal(crop[7],64);assert.equal(crop[8],64);assert.equal(model.current(performance.now()),null,'Wait for multiple samples');
await model.sample({videoWidth:640,videoHeight:480},[{x:.3,y:.2},{x:.6,y:.7}],1400);
await model.sample({videoWidth:640,videoHeight:480},[{x:.3,y:.2},{x:.6,y:.7}],1800);
assert(model.current(performance.now()));assert.equal(model.current(performance.now()+1900),null);
model.session={inputNames:['input'],run:()=>new Promise(resolve=>release=resolve)};
const pending=model.sample({videoWidth:640,videoHeight:480},[{x:.3,y:.2},{x:.6,y:.7}],2200);
model.reset();release(result);await pending;assert.equal(model.scores,null,'Late results cannot survive a camera stop or lost face');
await session.release();
console.log('PASS actual FER+ WASM inference, output order, softmax, crop, smoothing, freshness and camera-session cancellation.');
