import assert from 'node:assert/strict';
import {Companion,ConversationPacer,expressionCue,CHECK_INS} from './companion.mjs';
import {neutralMotion} from './expression.mjs';
const motion=patch=>({...neutralMotion(),...patch});
const sad=motion({mouthFrownLeft:.65,mouthFrownRight:.65,browInnerUp:.5});
const happy=motion({mouthSmileLeft:.7,mouthSmileRight:.7});
function feed(c,m,start,end){let prompt=null;for(let t=start;t<=end;t+=100){const p=c.observe(m,t);if(p)prompt=p;}return prompt;}
assert.equal(expressionCue(sad),'sadLike');assert.equal(expressionCue(happy),'smiling');
assert.equal(expressionCue(motion({jawOpen:.9})),null,'Talking alone does not imply surprise');
assert.equal(expressionCue(motion({eyeBlinkLeft:1})),null,'A wink does not imply tiredness');
assert.equal(expressionCue(motion({mouthFrownLeft:.8})),null,'One lowered corner is insufficient for a sad check-in');
const c=new Companion();assert.equal(feed(c,sad,0,3900),null);assert.match(c.observe(sad,4000).text,/元気がないよう/);
assert.equal(feed(c,happy,4100,9000),null,'Do not interrupt a pending reply');
assert.match(c.reply('Mình ổn',9100),/表情だけ/);assert.equal(feed(c,sad,9200,70000),null,'Holding the same expression never repeats the question');
feed(c,neutralMotion(),70100,72000);assert.equal(feed(c,sad,72100,93900),null,'Per-expression cooldown still applies');assert(c.observe(sad,94000));
assert.match(c.reply('Để sau nhé',94100),/そっとして/);feed(c,neutralMotion(),94200,96200);assert.equal(feed(c,happy,96300,394000),null);assert(c.observe(happy,394100));
const gaps=new Companion();feed(gaps,sad,0,2000);gaps.observe(null,2100);assert.equal(feed(gaps,sad,2200,6100),null);assert(gaps.observe(sad,6200));
const sparse=new Companion();sparse.observe(sad,0);assert.equal(sparse.observe(sad,5000),null,'A gap cannot count as a held expression');
const shortBlink=new Companion();assert.equal(feed(shortBlink,motion({eyeBlinkLeft:1,eyeBlinkRight:1}),0,300),null);shortBlink.observe(neutralMotion(),400);
for(const [cue,patch] of [['smiling',{mouthSmileLeft:.8,mouthSmileRight:.8}],['tenseLike',{browDownLeft:.8,browDownRight:.8,mouthPressLeft:.5,mouthPressRight:.5}],['surprised',{jawOpen:.8,eyeWideLeft:.6,eyeWideRight:.6}],['eyesClosed',{eyeBlinkLeft:.95,eyeBlinkRight:.95}]]){const engine=new Companion();const result=feed(engine,motion(patch),0,CHECK_INS[cue].hold);assert.equal(result?.cue,cue);}
const empty=new Companion();feed(empty,sad,0,4000);assert.equal(empty.reply('   ',4100),null);assert(empty.pending);assert.match(empty.reply('Một ngày khó khăn',4200),/話してくれて/);
console.log('PASS five expression check-ins, stable holds, uncertainty, speech/wink rejection, camera gaps, pending replies, correction, no-repeat latch, cooldown and defer.');

const japanese=new Companion();assert.match(japanese.reply('あとで',1000),/そっとして/);assert.equal(japanese.lastReplyIntent,'defer');assert.match(japanese.reply('大丈夫です',2000),/表情だけ/);assert.equal(japanese.lastReplyIntent,'correction');

assert.equal(expressionCue(motion({mouthFrownLeft:.23,mouthFrownRight:.24,browInnerUp:.16})), 'sadLike');
assert.equal(expressionCue(neutralMotion()),null);
assert.equal(expressionCue(neutralMotion(),{neutral:.1,sadness:.85,happiness:.05}),'sadLike');
assert.equal(expressionCue(neutralMotion(),{neutral:.45,sadness:.5,happiness:.05}),null);
const noisy=new Companion();feed(noisy,sad,0,2000);feed(noisy,neutralMotion(),2100,2400);assert.equal(feed(noisy,sad,2500,3900),null);assert(noisy.observe(sad,4000),'A short fluctuation must not erase a sustained cue');
const pacer=new ConversationPacer();pacer.listening(0);assert(!pacer.poll(17999));assert(pacer.poll(18000));pacer.listening(19000);assert(!pacer.poll(48999));assert(pacer.poll(49000));pacer.listening(50000);assert(!pacer.poll(100000));pacer.answered('defer',100000);pacer.listening(100001);assert(!pacer.poll(200000));assert(pacer.poll(400001));pacer.answered('share',400010);pacer.listening(400020);pacer.speaking();assert(!pacer.poll(900000));
console.log('PASS subtle sadness, FER+ confidence/margin gate, neutral rejection, brief fluctuations, silence pacing and defer.');
