// Rules for a gentle check-in, not a measurement of someone's inner mood.
const average=(m,a,b)=>((m[a]||0)+(m[b]||0))/2;
export function expressionCue(m){
 if(!m)return null;
 const smile=average(m,'mouthSmileLeft','mouthSmileRight'),frown=average(m,'mouthFrownLeft','mouthFrownRight');
 const eyes=average(m,'eyeWideLeft','eyeWideRight'),down=average(m,'browDownLeft','browDownRight');
 if(smile>.45&&frown<.2)return 'smiling';
 if(Math.min(m.eyeBlinkLeft||0,m.eyeBlinkRight||0)>.78)return 'eyesClosed';
 if(frown>.25&&(m.browInnerUp||0)>.22&&smile<.2)return 'sadLike';
 if(down>.45&&average(m,'mouthPressLeft','mouthPressRight')>.2&&smile<.2)return 'tenseLike';
 if((m.jawOpen||0)>.55&&(eyes>.3||(m.browInnerUp||0)>.4))return 'surprised';
 return null;
}
export const CHECK_INS={
 sadLike:{hold:4000,text:'少し元気がないように見えます。何かありましたか？'},
 smiling:{hold:2500,text:'笑顔ですね。何かうれしいことがありましたか？'},
 tenseLike:{hold:4000,text:'少し緊張しているように見えます。よかったら話してみませんか？'},
 surprised:{hold:1800,text:'何かびっくりすることがありましたか？'},
 eyesClosed:{hold:3000,text:'少し目を休めませんか？'}
};
export class Companion{
 constructor(){this.candidate=null;this.since=null;this.lastSample=null;this.nextPrompt=0;this.pending=false;this.latched=null;this.neutralSince=null;this.lastByCue=new Map();}
 observe(m,now){
  const gap=this.lastSample!==null&&now-this.lastSample>750;this.lastSample=now;
  if(!m||gap){this.candidate=null;this.since=null;this.neutralSince=null;if(!m)return null;}
  const cue=expressionCue(m);
  if(!cue){
   this.candidate=null;this.since=null;
   if(this.neutralSince===null)this.neutralSince=now;
   if(now-this.neutralSince>=1500)this.latched=null;
   return null;
  }
  this.neutralSince=null;
  if(cue!==this.candidate){this.candidate=cue;this.since=now;}
  if(this.pending||now<this.nextPrompt||this.latched===cue||now-this.since<CHECK_INS[cue].hold)return null;
  const last=this.lastByCue.get(cue);
  if(last!==undefined&&now-last<90000)return null;
  this.pending=true;this.latched=cue;this.nextPrompt=now+30000;this.lastByCue.set(cue,now);
  return {cue,text:CHECK_INS[cue].text};
 }
 reply(text,now){
  const message=String(text).trim().slice(0,500);if(!message)return null;
  const normalized=message.normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/[đĐ]/g,'d').toLowerCase();
  this.pending=false;this.candidate=null;this.since=null;this.nextPrompt=Math.max(this.nextPrompt,now+60000);
  this.lastReplyIntent='share';
  if(/de sau|khong muon|dung hoi|khong hoi|de minh yen/.test(normalized)||/あとで|後で|今は話したくない|聞かないで|やめて/.test(message)){
   this.lastReplyIntent='defer';
   this.nextPrompt=Math.max(this.nextPrompt,now+300000);
   return 'わかりました。今はそっとしておきますね。';
  }
  if(/minh on|toi on|khong buon|chi thu|dang thu|test/.test(normalized)||/大丈夫|元気です|悲しくない|テスト|試して/.test(message)){this.lastReplyIntent='correction';return '教えてくれてありがとう。表情だけでは気持ちがわからないこともありますね。';}
  return '話してくれてありがとう。よかったら、もう少し聞かせてください。';
 }
}
