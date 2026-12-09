import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {Companion} from './companion.mjs';
import {neutralMotion} from './expression.mjs';
const handlers={},elements=new Map(),calls=[];let now=0,nextError=false;
function element(id){if(!elements.has(id))elements.set(id,{hidden:true,textContent:'',value:'',disabled:false,setAttribute(){},addEventListener:(type,f)=>handlers[id+':'+type]=f});return elements.get(id);}
const okay=element('okay'),later=element('later'),send=element('send');okay.textContent='大丈夫です';later.textContent='あとで';
element('#quick-replies').querySelectorAll=()=>[okay,later];element('#reply-form').querySelectorAll=()=>[element('#reply-text'),send];
const fetch=async(url,options)=>{
 if(url==='/api/status')return {json:async()=>({configured:true})};
 const payload=JSON.parse(options.body);calls.push(payload);assert.equal(options.headers['X-Robot-Client'],'1');assert(!('motion' in payload));assert(!('image' in payload));assert(!('key' in payload));
 if(nextError){nextError=false;return {ok:false,json:async()=>({message:'quota'})};}
 return {ok:true,json:async()=>({text:payload.kind==='checkin'?'何かありましたか？':'日本語でお話ししましょう。',provider:'gemini'})};
};
const sandbox={Companion,fetch,AbortSignal:{timeout:()=>undefined},performance:{now:()=>now},document:{querySelector:element},window:{addEventListener:(type,f)=>handlers[type]=f}};
vm.runInNewContext(fs.readFileSync(new URL('./conversation.mjs',import.meta.url),'utf8').replace(/^import .*?;\r?\n/gm,''),sandbox);await new Promise(r=>setImmediate(r));
const sad={...neutralMotion(),mouthFrownLeft:.7,mouthFrownRight:.7,browInnerUp:.5};
for(now=0;now<=4000;now+=100)await handlers['robot:observation']({detail:{motion:sad,now}});
assert.equal(calls.length,1);assert.equal(calls[0].cue,'sadLike');assert.equal(element('#robot-message').textContent,'何かありましたか？');assert.equal(element('#reply-form').hidden,false);
await handlers['okay:click']();assert.match(element('#robot-message').textContent,/表情だけ/);assert.equal(calls.length,1,'Quick acknowledgement uses no API request');
element('#reply-text').value='今日は宿題が難しかったです。';await handlers['#reply-form:submit']({preventDefault(){}});
assert.equal(calls.length,2);assert(calls[1].history.some(message=>message.text.includes('大丈夫です')));assert.equal(element('#reply-text').value,'');
element('#reply-text').value='<img src=x onerror=alert(1)>';
const pending=handlers['#reply-form:submit']({preventDefault(){}});handlers['#reply-form:submit']({preventDefault(){}});await pending;
assert.equal(calls.length,3,'Concurrent submissions do not duplicate API use');assert.equal(element('#your-message').textContent,'あなた：<img src=x onerror=alert(1)>');
nextError=true;element('#reply-text').value='少し疲れました。';await handlers['#reply-form:submit']({preventDefault(){}});
assert.match(element('#chat-provider').textContent,/câu mẫu/);assert.match(element('#robot-message').textContent,/話してくれて/);assert.equal(element('#reply-text').disabled,false);
console.log('PASS Japanese Gemini UI, text-only requests, short context, local acknowledgement, duplicate prevention, text escaping and clearly labeled fallback.');
