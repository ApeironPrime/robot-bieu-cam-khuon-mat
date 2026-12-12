// Rules for a gentle check-in, not a measurement of someone's inner mood.
const average=(m,a,b)=>((m[a]||0)+(m[b]||0))/2;
export function expressionCue(m,emotion=null){
 if(!m)return null;
 const smile=average(m,'mouthSmileLeft','mouthSmileRight'),frown=average(m,'mouthFrownLeft','mouthFrownRight');
 const eyes=average(m,'eyeWideLeft','eyeWideRight'),down=average(m,'browDownLeft','browDownRight');
 if(smile>.45&&frown<.2)return 'smiling';
 if(Math.min(m.eyeBlinkLeft||0,m.eyeBlinkRight||0)>.78)return 'eyesClosed';
 // Require multiple physical signs, or a clear local FER+ estimate. A neutral
 // face, head tilt or one lowered mouth corner alone never means sadness.
 if(emotion){
  const ranked=Object.entries(emotion).sort((a,b)=>b[1]-a[1]);
  if(ranked[0]?.[1]>.5&&ranked[0][1]-(ranked[1]?.[1]||0)>.15){
   const cue={sadness:'sadLike',happiness:'smiling',anger:'tenseLike',fear:'tenseLike',surprise:'surprised'}[ranked[0][0]];
   if(cue)return cue;
  }
 }
 if(Math.min(m.mouthFrownLeft||0,m.mouthFrownRight||0)>.16&&smile<.2&&((m.browInnerUp||0)>.12||frown>.42))return 'sadLike';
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
 constructor(){this.candidate=null;this.since=null;this.lastMatch=null;this.lastSample=null;this.nextPrompt=0;this.pending=false;this.latched=null;this.neutralSince=null;this.lastByCue=new Map();}
 observe(m,now,emotion=null,state=undefined){
  const gap=this.lastSample!==null&&now-this.lastSample>1500;this.lastSample=now;
  if(!m||gap){this.candidate=null;this.since=null;this.neutralSince=null;if(!m)return null;}
  const cue=state===undefined?expressionCue(m,emotion):({fear:'tenseLike',discomfort:'tenseLike',yawn:'eyesClosed',laughing:'smiling',softSmile:'smiling',halfSmile:'smiling'}[state]||(Object.hasOwn(CHECK_INS,state)?state:null));
  if(!cue){
   if(this.lastMatch===null||now-this.lastMatch>600){this.candidate=null;this.since=null;}
   if(this.neutralSince===null)this.neutralSince=now;
   if(now-this.neutralSince>=1500)this.latched=null;
   return null;
  }
  this.neutralSince=null;
  this.lastMatch=now;
  if(cue!==this.candidate){this.candidate=cue;this.since=now;}
  if(this.pending||now<this.nextPrompt||this.latched===cue||now-this.since<CHECK_INS[cue].hold)return null;
  const last=this.lastByCue.get(cue);
  if(last!==undefined&&now-last<90000)return null;
  this.pending=true;this.latched=cue;this.nextPrompt=now+15000;this.lastByCue.set(cue,now);
  return {cue,text:CHECK_INS[cue].text};
 }
 complete(){this.pending=false;}
 reply(text,now){
  const message=String(text).trim().slice(0,500);if(!message)return null;
  const normalized=message.normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/[đĐ]/g,'d').toLowerCase();
  this.pending=false;this.candidate=null;this.since=null;this.nextPrompt=Math.max(this.nextPrompt,now+12000);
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

// A bounded conversation, rather than an endless silence -> API loop.
export class ConversationPacer{
 constructor(){this.rounds=0;this.due=Infinity;this.deferredUntil=0;}
 listening(now){this.due=now+(this.rounds?30000:18000);}
 speaking(){this.due=Infinity;}
 answered(intent,now){this.rounds=0;this.deferredUntil=intent==='defer'?now+300000:0;}
 poll(now){
  if(this.rounds>=2||now<this.due||now<this.deferredUntil)return false;
  this.rounds++;this.due=Infinity;return true;
 }
}
