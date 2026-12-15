import assert from 'node:assert/strict';
import {PomodoroTimer,WellnessMonitor,CUE_COOLDOWNS} from './focus.mjs';
import {neutralMotion} from './expression.mjs';

const m=(patch={})=>({...neutralMotion(),...patch});

// 1. Pomodoro state machine & 20-20-20 eye rule
const pomo=new PomodoroTimer({workMinutes:25,shortBreakMinutes:5,longBreakMinutes:15,cyclesBeforeLong:4,eye2020Minutes:20});
assert.equal(pomo.phase,'idle');
pomo.start(0);
assert.equal(pomo.phase,'work');
// At 20 minutes, eye2020 fires
let events=pomo.tick(20*60000);
assert.deepEqual(events.map(e=>e.cue),['eye2020']);
// At 25 minutes, pomodoroBreak -> shortBreak
events=pomo.tick(25*60000);
assert.deepEqual(events.map(e=>e.cue),['pomodoroBreak']);
assert.equal(pomo.phase,'shortBreak');
// Finish shortBreak -> back to work
events=pomo.tick(30*60000);
assert.deepEqual(events.map(e=>e.cue),['pomodoroResume']);
assert.equal(pomo.phase,'work');
// Advance 3 more cycles -> 4th work completion triggers longBreak
for(let c=0;c<3;c++){
 events=pomo.skip(30*60000);
 if(c<2){assert.equal(pomo.phase,'shortBreak');pomo.skip(30*60000);}
}
assert.equal(pomo.phase,'longBreak');

// 2. Yawn detection & 90s cooldown
const monitor=new WellnessMonitor('medium');
let alerts=monitor.observe({state:'yawn',motion:m({jawOpen:.7}),quality:true},1000);
assert.deepEqual(alerts.map(a=>a.cue),['yawn']);
alerts=monitor.observe({state:'yawn',motion:m({jawOpen:.7}),quality:true},50000);
assert.equal(alerts.length,0,'Cooldown prevents repeat yawn alert within 90s');
alerts=monitor.observe({state:'yawn',motion:m({jawOpen:.7}),quality:true},1000+CUE_COOLDOWNS.yawn);
assert.deepEqual(alerts.map(a=>a.cue),['yawn']);

// 3. Eye fatigue: (a) eyesClosed >= 2.5s in focus, (b) squint >= 4s, (c) > 24 blinks/min
const f1=new WellnessMonitor('medium');
assert.equal(f1.observe({state:'eyesClosed',motion:m({eyeBlinkLeft:.9,eyeBlinkRight:.9}),quality:true},1000,{inFocus:true}).length,0);
assert.equal(f1.observe({state:'eyesClosed',motion:m({eyeBlinkLeft:.9,eyeBlinkRight:.9}),quality:true},3400,{inFocus:true}).length,0);
alerts=f1.observe({state:'eyesClosed',motion:m({eyeBlinkLeft:.9,eyeBlinkRight:.9}),quality:true},3500,{inFocus:true});
assert.equal(alerts[0]?.cue,'eyeFatigue');
assert.equal(alerts[0]?.reason,'eyesClosed');

const f2=new WellnessMonitor('medium');
assert.equal(f2.observe({state:'squint',motion:m({eyeSquintLeft:.5,eyeSquintRight:.5}),quality:true},1000).length,0);
alerts=f2.observe({state:'squint',motion:m({eyeSquintLeft:.5,eyeSquintRight:.5}),quality:true},5000);
assert.equal(alerts[0]?.cue,'eyeFatigue');
assert.equal(alerts[0]?.reason,'squint');

const f3=new WellnessMonitor('medium');
let rateAlert=null;
for(let i=0;i<26;i++){
 const t=1000+i*1500;
 f3.observe({state:'neutral',motion:m(),quality:true},t);
 const res=f3.observe({state:'neutral',motion:m({eyeBlinkLeft:.7,eyeBlinkRight:.7}),quality:true},t+200);
 if(res.length)rateAlert=res[0];
}
assert.equal(rateAlert?.cue,'eyeFatigue');
assert.equal(rateAlert?.reason,'blinkRate');

// 4. Eye rub heuristic: onset -> occlusion (350-2200ms) -> recovery signs
const rub=new WellnessMonitor('medium');
// Onset with asymmetric blink
assert.equal(rub.observe({state:'neutral',motion:m({eyeBlinkLeft:.82,eyeBlinkRight:.1}),quality:true},1000).length,0);
// Hand covers eye (quality false / away) for 700ms
assert.equal(rub.observe({state:'away',motion:null,quality:false},1100).length,0);
assert.equal(rub.observe({state:'away',motion:null,quality:false},1700).length,0);
// Face reappears with residual squint / browDown
alerts=rub.observe({state:'neutral',motion:m({eyeSquintLeft:.28,eyeSquintRight:.26,browDownLeft:.22}),quality:true},1850);
assert.deepEqual(alerts.map(a=>a.cue),['eyeRub']);
// Cooldown prevents immediate second eyeRub
assert.equal(rub.observe({state:'neutral',motion:m({eyeBlinkLeft:.85,eyeBlinkRight:.1}),quality:true},2000).length,0);
assert.equal(rub.observe({state:'away',motion:null,quality:false},2100).length,0);
assert.equal(rub.observe({state:'neutral',motion:m({eyeSquintLeft:.3}),quality:true},2700).length,0);

// Reject occlusion without recovery signs or outside duration window
const rubFalse=new WellnessMonitor('medium');
rubFalse.observe({state:'neutral',motion:m({eyeBlinkLeft:.82,eyeBlinkRight:.1}),quality:true},1000);
rubFalse.observe({state:'away',motion:null,quality:false},1100);
assert.equal(rubFalse.observe({state:'neutral',motion:m(),quality:true},1200).length,0,'Too short occlusion');

// Sensitivity tuning (low vs high)
const rubLow=new WellnessMonitor('low');
rubLow.observe({state:'neutral',motion:m({eyeBlinkLeft:.42,eyeBlinkRight:.02}),quality:true},1000);
rubLow.observe({state:'away',motion:null,quality:false},1100);
assert.equal(rubLow.observe({state:'neutral',motion:m({eyeSquintLeft:.3}),quality:true},1700).length,0,'Low sensitivity ignores mild asymmetry');

const rubHigh=new WellnessMonitor('high');
rubHigh.observe({state:'neutral',motion:m({eyeBlinkLeft:.42,eyeBlinkRight:.02}),quality:true},1000);
rubHigh.observe({state:'away',motion:null,quality:false},1100);
assert.equal(rubHigh.observe({state:'neutral',motion:m({eyeSquintLeft:.3}),quality:true},1700)[0]?.cue,'eyeRub');

console.log('PASS PomodoroTimer, 20-20-20 rule, yawn, eyeFatigue (closed/squint/rate), eyeRub heuristic, sensitivity and cooldowns.');
