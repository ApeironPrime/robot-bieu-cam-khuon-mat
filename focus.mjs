// Focus Pomodoro timer + real-time local yawn, eye fatigue and eye rub detector.
export const DEFAULT_FOCUS_SETTINGS={
 workMinutes:25,
 shortBreakMinutes:5,
 longBreakMinutes:15,
 cyclesBeforeLong:4,
 eye2020Minutes:20,
 eyeRubSensitivity:'medium',
};

export const WELLNESS_MESSAGES={
 yawn:{
  ja:'あくびが出ましたね。少し背伸びをして、お水を飲みませんか？',
  vi:'Bạn vừa ngáp — hãy vươn vai, uống ngụm nước hoặc nghỉ mắt 1–2 phút nhé.',
  color:'#b7a4f8',
 },
 eyeRub:{
  ja:'目をこすらないでくださいね。そっと目を閉じて20秒ほど休めましょう。',
  vi:'Đừng dụi mắt mạnh nhé! Hãy nhắm mắt thư giãn hoặc nhìn ra xa 20 giây.',
  color:'#fc9f85',
 },
 eyeFatigue:{
  ja:'目が疲れているようです。20秒ほど遠くを見て、意識してまばたきしましょう。',
  vi:'Có dấu hiệu mỏi mắt — hãy áp dụng quy tắc 20-20-20 và chớp mắt đều hơn.',
  color:'#74baff',
 },
 eye2020:{
  ja:'20分たちました。20秒間、6メートルほど遠くを見て目を休めましょう。',
  vi:'Đã 20 phút nhìn màn hình — hãy nhìn xa ~6m trong 20 giây để bảo vệ mắt.',
  color:'#62edb3',
 },
 pomodoroBreak:{
  ja:'集中お疲れさまでした！少し休憩しましょう。',
  vi:'Hết phiên tập trung rồi! Hãy đứng dậy thư giãn một chút.',
  color:'#62edb3',
 },
 pomodoroResume:{
  ja:'休憩終わりです。次の集中タイム、いっしょに頑張りましょう！',
  vi:'Hết giờ nghỉ rồi — cùng bắt đầu phiên tập trung tiếp theo nhé!',
  color:'#60e3ee',
 },
};

export const CUE_COOLDOWNS={
 yawn:90000,
 eyeRub:90000,
 eyeFatigue:180000,
 eye2020:180000,
 pomodoroBreak:10000,
 pomodoroResume:10000,
};

const RUB_THRESHOLDS={
 low:{asym:.55,squint:.55,blink:.80,minAway:450,maxAway:2000},
 medium:{asym:.45,squint:.45,blink:.72,minAway:350,maxAway:2200},
 high:{asym:.35,squint:.35,blink:.62,minAway:280,maxAway:2400},
};

export class PomodoroTimer{
 constructor(settings={}){
  this.settings={...DEFAULT_FOCUS_SETTINGS,...settings};
  this.reset();
 }
 configure(settings={}){
  const prevWork=this.settings.workMinutes;
  this.settings={...this.settings,...settings};
  if(this.phase==='idle'||(!this.running&&this.phase==='work'&&this.remainingMs===prevWork*60000)){
   this.remainingMs=this.settings.workMinutes*60000;
  }
 }
 reset(now=null){
  this.phase='idle';
  this.running=false;
  this.completedCycles=0;
  this.remainingMs=this.settings.workMinutes*60000;
  this.screenTimeMs=0;
  this.lastTick=now;
  this.eye2020Triggered=false;
 }
 start(now=0){
  if(this.phase==='idle')this.phase='work';
  if(this.remainingMs<=0)this.remainingMs=this.settings.workMinutes*60000;
  this.running=true;
  this.lastTick=now;
 }
 pause(now=null){
  if(now!==null&&this.running)this.tick(now);
  this.running=false;
  this.lastTick=null;
 }
 toggle(now=0){
  if(this.running)this.pause(now);
  else this.start(now);
  return this.snapshot();
 }
 skip(now=0){
  const events=this._advancePhase();
  this.lastTick=this.running?now:null;
  return events;
 }
 _advancePhase(){
  const events=[];
  if(this.phase==='work'||this.phase==='idle'){
   this.completedCycles++;
   const isLong=this.completedCycles%this.settings.cyclesBeforeLong===0;
   this.phase=isLong?'longBreak':'shortBreak';
   this.remainingMs=(isLong?this.settings.longBreakMinutes:this.settings.shortBreakMinutes)*60000;
   this.screenTimeMs=0;
   this.eye2020Triggered=false;
   events.push({cue:'pomodoroBreak',phase:this.phase,cycle:this.completedCycles});
  }else{
   this.phase='work';
   this.remainingMs=this.settings.workMinutes*60000;
   events.push({cue:'pomodoroResume',phase:this.phase,cycle:this.completedCycles});
  }
  return events;
 }
 tick(now){
  if(!this.running)return [];
  if(this.lastTick===null){this.lastTick=now;return [];}
  const dt=Math.max(0,now-this.lastTick);
  this.lastTick=now;
  if(!dt)return [];
  const events=[];
  this.remainingMs=Math.max(0,this.remainingMs-dt);
  if(this.phase==='work'){
   this.screenTimeMs+=dt;
   const eyeLimit=this.settings.eye2020Minutes*60000;
   if(this.screenTimeMs>=eyeLimit){
    this.screenTimeMs-=eyeLimit;
    events.push({cue:'eye2020',phase:this.phase,cycle:this.completedCycles});
   }
  }
  if(this.remainingMs<=0){
   events.push(...this._advancePhase());
  }
  return events;
 }
 snapshot(){
  return {
   phase:this.phase,
   running:this.running,
   remainingMs:this.remainingMs,
   completedCycles:this.completedCycles,
   screenTimeMs:this.screenTimeMs,
   settings:{...this.settings},
  };
 }
}

export class WellnessMonitor{
 constructor(sensitivity='medium'){
  this.setSensitivity(sensitivity);
  this.reset();
 }
 setSensitivity(sensitivity){
  this.sensitivity=Object.hasOwn(RUB_THRESHOLDS,sensitivity)?sensitivity:'medium';
 }
 reset(){
  this.lastTriggered=new Map();
  this.closedSince=null;
  this.squintSince=null;
  this.wasBlinkOrSquint=false;
  this.blinkEvents=[];
  this.rubPhase='idle';
  this.onsetAt=0;
  this.occludedAt=0;
  this.recoverUntil=0;
 }
 _canTrigger(cue,now){
  const last=this.lastTriggered.get(cue);
  const cooldown=CUE_COOLDOWNS[cue]??90000;
  if(last!==undefined&&now-last<cooldown)return false;
  this.lastTriggered.set(cue,now);
  return true;
 }
 observe(sample,now,options={}){
  if(!sample||sample.simulation)return [];
  const events=[];
  const inFocus=!!options.inFocus;
  const state=sample.state;
  const motion=sample.motion;
  const quality=sample.quality!==false;
  const cfg=RUB_THRESHOLDS[this.sensitivity];

  // 1. Yawn detection from Behavior FSM
  if(state==='yawn'&&this._canTrigger('yawn',now)){
   events.push({cue:'yawn',at:now});
  }

  // 2. Eye fatigue detection (60s sliding window)
  const blink=motion?((motion.eyeBlinkLeft||0)+(motion.eyeBlinkRight||0))/2:0;
  const squint=motion?((motion.eyeSquintLeft||0)+(motion.eyeSquintRight||0))/2:0;
  const browDown=motion?((motion.browDownLeft||0)+(motion.browDownRight||0))/2:0;
  const isClosed=state==='eyesClosed'||(motion&&quality&&blink>.72);
  const isSquint=state==='squint'||(motion&&quality&&squint>.38&&blink<.56);

  if(isClosed&&inFocus){
   if(this.closedSince===null)this.closedSince=now;
   if(now-this.closedSince>=2500&&this._canTrigger('eyeFatigue',now)){
    events.push({cue:'eyeFatigue',reason:'eyesClosed',at:now});
   }
  }else this.closedSince=null;

  if(isSquint){
   if(this.squintSince===null)this.squintSince=now;
   if(now-this.squintSince>=4000&&this._canTrigger('eyeFatigue',now)){
    events.push({cue:'eyeFatigue',reason:'squint',at:now});
   }
  }else this.squintSince=null;

  const activeEyeEvent=motion&&quality&&(blink>.58||squint>.42||state==='eyesClosed'||state==='squint');
  if(activeEyeEvent&&!this.wasBlinkOrSquint){
   this.blinkEvents.push(now);
  }
  this.wasBlinkOrSquint=!!activeEyeEvent;
  while(this.blinkEvents.length&&this.blinkEvents[0]<now-60000)this.blinkEvents.shift();
  if(this.blinkEvents.length>24&&this._canTrigger('eyeFatigue',now)){
   this.blinkEvents.length=0;
   events.push({cue:'eyeFatigue',reason:'blinkRate',at:now});
  }

  // 3. Eye rub heuristic: onset (asym/squint/blink) -> brief occlusion (350-2200ms) -> recovery signs
  const hasGoodFace=!!motion&&state!=='away'&&quality;
  if(this.rubPhase==='idle'){
   if(hasGoodFace){
    const asym=Math.abs((motion.eyeBlinkLeft||0)-(motion.eyeBlinkRight||0));
    if(asym>cfg.asym||squint>cfg.squint||blink>cfg.blink){
     this.rubPhase='onset';
     this.onsetAt=now;
    }
   }
  }else if(this.rubPhase==='onset'){
   if(!hasGoodFace){
    if(now-this.onsetAt<=1600){
     this.rubPhase='occluded';
     this.occludedAt=now;
    }else this.rubPhase='idle';
   }else{
    const asym=Math.abs((motion.eyeBlinkLeft||0)-(motion.eyeBlinkRight||0));
    if(asym>cfg.asym||squint>cfg.squint||blink>cfg.blink)this.onsetAt=now;
    else if(now-this.onsetAt>1500)this.rubPhase='idle';
   }
  }else if(this.rubPhase==='occluded'){
   if(now-this.occludedAt>cfg.maxAway){
    this.rubPhase='idle';
   }else if(hasGoodFace){
    const occDur=now-this.occludedAt;
    if(occDur>=cfg.minAway){
     const maxSquint=Math.max(motion.eyeSquintLeft||0,motion.eyeSquintRight||0);
     const signs=squint>.20||maxSquint>.25||browDown>.18||Math.abs(motion.roll||0)>.08||state==='squint'||state==='discomfort';
     if(signs){
      this.rubPhase='idle';
      if(this._canTrigger('eyeRub',now))events.push({cue:'eyeRub',at:now});
     }else{
      this.rubPhase='recovering';
      this.recoverUntil=now+800;
     }
    }else this.rubPhase='idle';
   }
  }else if(this.rubPhase==='recovering'){
   if(now>this.recoverUntil||!hasGoodFace){
    this.rubPhase='idle';
   }else{
    const maxSquint=Math.max(motion.eyeSquintLeft||0,motion.eyeSquintRight||0);
    const signs=squint>.20||maxSquint>.25||browDown>.18||Math.abs(motion.roll||0)>.08||state==='squint'||state==='discomfort';
    if(signs){
     this.rubPhase='idle';
     if(this._canTrigger('eyeRub',now))events.push({cue:'eyeRub',at:now});
    }
   }
  }

  return events;
 }
}

function emitWellness(event){
 const meta=WELLNESS_MESSAGES[event.cue]||{};
 const detail={...event,ja:meta.ja||'',vi:meta.vi||'',color:meta.color||'#74baff'};
 window.dispatchEvent(new CustomEvent('robot:wellness',{detail}));
 window.dispatchEvent(new CustomEvent('robot:wellness-ui',{detail}));
}

if(typeof window!=='undefined'&&typeof document!=='undefined'){
 const timer=new PomodoroTimer();
 const monitor=new WellnessMonitor();
 let tickHandle=0,latestSample=null,latestFrame=null;

 const publishTimer=()=>{
  window.dispatchEvent(new CustomEvent('robot:pomodoro',{detail:timer.snapshot()}));
 };
 const ensureTicker=()=>{
  if(timer.running&&!tickHandle){
   tickHandle=setInterval(()=>{
    const events=timer.tick(performance.now());
    publishTimer();
    for(const ev of events)emitWellness(ev);
   },1000);
  }else if(!timer.running&&tickHandle){
   clearInterval(tickHandle);tickHandle=0;
  }
 };

 window.addEventListener('robot:profile',e=>{
  const s=e.detail?.settings;
  if(!s)return;
  timer.configure(s);
  monitor.setSensitivity(s.eyeRubSensitivity);
  publishTimer();
 });
 window.addEventListener('robot:pomodoro-toggle',()=>{
  timer.toggle(performance.now());
  ensureTicker();
  publishTimer();
 });
 window.addEventListener('robot:pomodoro-reset',()=>{
  timer.reset(performance.now());
  ensureTicker();
  publishTimer();
 });
 window.addEventListener('robot:pomodoro-skip',()=>{
  const events=timer.skip(performance.now());
  ensureTicker();
  publishTimer();
  for(const ev of events)emitWellness(ev);
 });
 window.addEventListener('robot:sample',e=>{
  latestSample=e.detail;
  const merged={...(latestFrame||{}),motion:e.detail.motion,quality:e.detail.quality};
  const events=monitor.observe(merged,e.detail.now,{inFocus:timer.running&&timer.phase==='work'});
  for(const ev of events)emitWellness(ev);
 });
 window.addEventListener('robot:frame',e=>{
  latestFrame=e.detail;
  if(e.detail.state==='idle'){monitor.reset();return;}
  if(e.detail.simulation)return;
  const events=monitor.observe(e.detail,e.detail.now,{inFocus:timer.running&&timer.phase==='work'});
  for(const ev of events)emitWellness(ev);
 });
 publishTimer();
}
