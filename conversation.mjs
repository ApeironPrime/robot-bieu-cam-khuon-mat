import {Companion} from './companion.mjs';
const companion=new Companion();
const bubble=document.querySelector('#robot-message'),form=document.querySelector('#reply-form'),input=document.querySelector('#reply-text'),quick=document.querySelector('#quick-replies'),lastReply=document.querySelector('#your-message');
function show(text){bubble.textContent=text;}
window.addEventListener('robot:observation',event=>{
 const prompt=companion.observe(event.detail.motion,event.detail.now);
 if(!prompt)return;
 show(prompt.text);form.hidden=false;quick.hidden=false;
});
function reply(text){
 const answer=companion.reply(text,performance.now());if(!answer)return;
 lastReply.textContent='Bạn: '+text.trim().slice(0,500);lastReply.hidden=false;show(answer);input.value='';quick.hidden=true;
}
form.addEventListener('submit',event=>{event.preventDefault();reply(input.value);});
for(const button of quick.querySelectorAll('button'))button.addEventListener('click',()=>reply(button.textContent));
