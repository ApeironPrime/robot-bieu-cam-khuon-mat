// Personal templates contain only calibrated changes, never coordinates, images or voice.
const STORAGE_KEY='mimo.motion.v1';
export const LABELS=['sadLike','smiling','tenseLike','surprised','pucker','softSmile','halfSmile','laughing','puff','pressed','rolled','funnel','sideMouth','raised','oneBrow','squint','wide','fear','discomfort','eyesClosed','thoughtful','yawn','wink'];
export const DEFAULT_SETTINGS={workMinutes:25,shortBreakMinutes:5,longBreakMinutes:15,cyclesBeforeLong:4,eye2020Minutes:20,eyeRubSensitivity:'medium'};
const MAX_PER_LABEL=8;
const pairs=['mouthFrown','mouthSmile','browDown','browOuterUp','eyeWide','eyeSquint','eyeBlink','mouthPress','cheekSquint','mouthStretch','noseSneer','mouthUpperUp'];
const channels=[...pairs.flatMap(p=>[p+'Left',p+'Right']),'browInnerUp','cheekPuff','mouthFunnel','mouthPucker','mouthRollUpper','mouthRollLower','jawOpen','jawLeft','jawRight','mouthLeft','mouthRight','narrowing'];
const size=channels.length+4;
const clamp=(v,a=-1,b=1)=>Math.max(a,Math.min(b,v||0));
const norm=a=>Math.sqrt(a.reduce((sum,x)=>sum+x*x,0));
const distance=(a,b)=>Math.sqrt(a.reduce((sum,x,i)=>sum+(x-b[i])**2,0));
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
export function vector(m){
 const v=channels.map(key=>clamp(m[key],0,1));
 // A single uncertain mouth or eyelid score must not dominate a whole example.
 for(let i=0;i<channels.length;i++){
  if(channels[i]==='mouthPucker')v[i]*=.52;
  if(channels[i].startsWith('eyeBlink'))v[i]*=.72;
 }
 const vertical=(m.eyeLookUpLeft+m.eyeLookUpRight-m.eyeLookDownLeft-m.eyeLookDownRight)/2;
 v.push(clamp(vertical)*.27,clamp(m.roll*2)*.27,clamp((m.lipGapChange??m.lipGap)*3)*.48,clamp(m.mouthShift*4)*.33);
 return v.map(value=>Math.round(value*1000)/1000);
}
// For very faint examples, compare small movements around the brows, eyes
// and mouth without letting head tilt, gaze or a blink supply the evidence.
const subtleIndices=channels.flatMap((key,i)=>/^(mouthFrown|brow|eyeSquint|mouthPress|cheekSquint)/.test(key)?[i]:[]);
const subtleFeatures=v=>subtleIndices.map(i=>Math.max(0,v[i]-.008));
function valid(v){return Array.isArray(v)&&v.length===size&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<=1);}
export class PersonalMemory{
 constructor(storage){
  this.samples={};this.storage=storage;
  this.activeProfileId='default';this.profiles=[];this.settings={...DEFAULT_SETTINGS};
  this.serverSynced=false;this.syncQueue=Promise.resolve();
  try{
   if(storage===undefined&&typeof window!=='undefined')this.storage=window.localStorage;
   const data=JSON.parse(this.storage?.getItem(STORAGE_KEY)||'{}');
   // Keep old examples recoverable, but exclude them from learning and matching.
   for(const key of [...LABELS,'neutral']){
    const group=data?.[key];
    if(Array.isArray(group))this.samples[key]=group.filter(valid).slice(-MAX_PER_LABEL);
   }
  }catch{this.samples={};}
 }
 _emitProfile(){
  if(typeof window!=='undefined'&&typeof CustomEvent==='function'){
   const active=this.profiles.find(p=>p.id===this.activeProfileId)||null;
   window.dispatchEvent(new CustomEvent('robot:profile',{detail:{activeProfileId:this.activeProfileId,profiles:this.profiles,profile:active,settings:this.settings}}));
  }
 }
 _writeLocal(next){
  if(!this.storage)return;
  try{
   if(Object.keys(next).length)this.storage.setItem(STORAGE_KEY,JSON.stringify(next));
   else this.storage.removeItem(STORAGE_KEY);
  }catch{}
 }
 _filterSamples(raw){
  const clean={};
  for(const key of [...LABELS,'neutral']){
   const group=raw?.[key];
   if(Array.isArray(group)){
    const kept=group.filter(valid).slice(-MAX_PER_LABEL);
    if(kept.length)clean[key]=kept;
   }
  }
  return clean;
 }
 _applyServerState(data){
  this.activeProfileId=data.activeProfileId||'default';
  this.profiles=Array.isArray(data.profiles)?data.profiles:[];
  const active=this.profiles.find(p=>p.id===this.activeProfileId)||this.profiles[0]||null;
  this.settings={...DEFAULT_SETTINGS,...(active?.settings||{})};
  const next=this._filterSamples(active?.samples||{});
  this.samples=next;
  this._writeLocal(next);
  this._emitProfile();
  return active;
 }
 async _postProfile(payload){
  const res=await fetch('/api/profiles',{method:'POST',headers:{'Content-Type':'application/json','X-Robot-Client':'1'},body:JSON.stringify(payload)});
  const data=await res.json().catch(()=>({}));
  if(!res.ok)throw Error(data.message||'Không lưu được hồ sơ lên máy chủ.');
  return data;
 }
 async loadProfiles(){
  if(typeof fetch!=='function')return null;
  try{
   const res=await fetch('/api/profiles');
   if(!res?.ok)return null;
   const data=await res.json();
   if(!Array.isArray(data?.profiles))return null;
   this.serverSynced=true;
   const active=data.profiles.find(p=>p.id===data.activeProfileId)||data.profiles[0];
   const serverEmpty=!active?.samples||!Object.keys(active.samples).length;
   if(serverEmpty&&this.hasStoredSamples){
    const migrated=await this._postProfile({action:'save_samples',id:active.id,samples:this.samples});
    this._applyServerState(migrated);
    return migrated;
   }
   this._applyServerState(data);
   return data;
  }catch{return null;}
 }
 async createProfile(name){
  const data=await this._postProfile({action:'create',name:String(name||'').trim()||'Hồ sơ mới',settings:this.settings});
  this.serverSynced=true;
  this._applyServerState(data);
  return data;
 }
 async switchProfile(id){
  const data=await this._postProfile({action:'switch',id});
  this.serverSynced=true;
  this._applyServerState(data);
  return data;
 }
 async renameProfile(id,name){
  const data=await this._postProfile({action:'rename',id:id||this.activeProfileId,name});
  this.serverSynced=true;
  this._applyServerState(data);
  return data;
 }
 async deleteProfile(id){
  const data=await this._postProfile({action:'delete',id});
  this.serverSynced=true;
  this._applyServerState(data);
  return data;
 }
 async updateSettings(settings){
  const nextSettings={...this.settings,...settings};
  this.settings=nextSettings;
  if(!this.serverSynced){this._emitProfile();return null;}
  const data=await this._postProfile({action:'save_samples',id:this.activeProfileId,settings:nextSettings});
  this._applyServerState(data);
  return data;
 }
 async importProfile(rawJson,name){
  const parsed=typeof rawJson==='string'?JSON.parse(rawJson):rawJson;
  const payload=name?{action:'import',name,data:parsed}:{action:'import',data:parsed};
  const data=await this._postProfile(payload);
  this.serverSynced=true;
  this._applyServerState(data);
  return data;
 }
 exportProfileData(){
  const active=this.profiles.find(p=>p.id===this.activeProfileId);
  return {name:active?.name||'Mặc định',exportedAt:new Date().toISOString(),samples:this.samples,settings:this.settings};
 }
 count(key){return this.samples[key]?.length||0;}
 get hasStoredSamples(){return this.total>0||this.count('neutral')>0;}
 get total(){return LABELS.reduce((sum,k)=>sum+this.count(k),0);}
 save(next){
  if(!this.storage)throw Error('Trình duyệt đang chặn lưu mẫu. Hãy cho phép lưu dữ liệu trang rồi thử lại.');
  try{
   if(Object.keys(next).length)this.storage.setItem(STORAGE_KEY,JSON.stringify(next));
   else this.storage.removeItem(STORAGE_KEY);
  }catch{throw Error('Chưa lưu được mẫu trên trình duyệt này. Hãy kiểm tra dung lượng và quyền lưu dữ liệu.');}
  this.samples=next;
  if(this.serverSynced&&typeof fetch==='function'){
   const id=this.activeProfileId;
   this.syncQueue=this.syncQueue.then(()=>this._postProfile({action:'save_samples',id,samples:next}).then(data=>{
    this.profiles=data.profiles||this.profiles;
    this._emitProfile();
   })).catch(err=>console.warn('Profile sync failed',err));
  }
 }
 remove(label,one=false){
  if(label===null){this.save({});return;}
  const next={...this.samples};
  if(one&&this.count(label)>1)next[label]=next[label].slice(0,-1);
  else delete next[label];
  this.save(next);
 }
 learn(label,frames){
  if(!LABELS.includes(label)||frames.length<10||!frames.every(valid))throw Error('Chưa đủ khung hình rõ. Nhìn thẳng rồi thử lại.');
  const center=frames[0].map((_,i)=>median(frames.map(v=>v[i])));
  const magnitude=norm(center);
  const spread=frames.map(v=>distance(v,center)).sort((x,y)=>x-y);
  if(spread[Math.floor(frames.length*.75)]>Math.max(.20,.38*magnitude))throw Error('Nét mặt thay đổi nhiều. Giữ cùng một biểu cảm trong lúc thu mẫu.');
  if(label==='sadLike'){
   if(magnitude<.24&&norm(subtleFeatures(center))<.045)throw Error('Chưa thấy thay đổi rõ ở mắt, mày hoặc môi. Thử giữ nét buồn lâu hơn hoặc hạ nhẹ khóe môi.');
  }else if(magnitude<.16)throw Error('Chưa thấy chuyển động rõ. Thử lại với biểu cảm rõ hơn một chút.');
  if(label==='pucker'&&center[channels.indexOf('narrowing')]<=.36)throw Error('Môi chưa thu hẹp rõ. Hãy nhìn thẳng rồi chu môi thêm một chút.');
  for(const other of LABELS){
   if(other===label)continue;
   for(const example of this.samples[other]||[]){
    if(distance(example,center)<Math.max(.11,.21*magnitude))throw Error('Mẫu này quá giống một nhãn đã lưu. Thử lại rõ hơn hoặc xóa mẫu gán nhầm.');
   }
  }
  this.save({...this.samples,[label]:[...(this.samples[label]||[]),center].slice(-MAX_PER_LABEL)});
  return center;
 }
 match(m,talking=false){
  if(!this.total||talking||Math.abs(m.yaw)>.38||Math.abs(m.pitch)>.31)return null;
  const query=vector(m),strength=norm(query);
  const ranked=[];
  for(const label of LABELS){
   if(!this.count(label))continue;
   let best=Infinity;
   for(const ref of this.samples[label]){
    const length=norm(ref),d=distance(query,ref);
    if(label==='sadLike'&&length<.24){
     // A low-amplitude template needs a matching change, not just proximity to zero.
     if(d>Math.max(.105,length*.8)||strength>length*2.1)continue;
     const a=subtleFeatures(query),b=subtleFeatures(ref),ra=norm(a),rb=norm(b);
     if(ra<.035||rb<.045||ra<rb*.52||ra>rb*1.95)continue;
     const alignment=a.reduce((sum,x,i)=>sum+x*b[i],0)/(ra*rb);
     if(alignment<.82)continue;
     best=Math.min(best,distance(a,b)/Math.max(.1,(ra+rb)/2));
     continue;
    }
    if(strength<.13||strength<length*.48||strength>length*1.85)continue;
    const cosine=query.reduce((total,v,i)=>total+v*ref[i],0)/(strength*length);
    if(cosine<.78)continue;
    // Normalized Euclidean distance rejects unrelated movements even with one similar feature.
    best=Math.min(best,d/Math.max(.38,(strength+length)/2));
   }
   if(Number.isFinite(best))ranked.push({label,distance:best});
  }
  ranked.sort((a,b)=>a.distance-b.distance);
  const [winner,second]=ranked;
  if(!winner||winner.distance>.54||(second&&second.distance-winner.distance<.105))return null;
  return winner.label;
 }
}
export const personal=new PersonalMemory();
export class Capture{
 constructor(label,start){this.label=label;this.start=start;this.frames=[];this.last=null;this.first=null;}
 push(f){
  if(f.simulation||!f.motion||f.progress<5000||f.state==='away'||Math.abs(f.motion.yaw)>.38||Math.abs(f.motion.pitch)>.31||f.quality===false){
   this.frames=[];this.last=null;this.first=null;this.start=f.now;
   return {message:'Nhìn thẳng, giữ mặt gần và đủ sáng.',progress:0};
  }
  const remaining=1800-(f.now-this.start);
  if(remaining>0)return {message:'Chuẩn bị · '+Math.ceil(remaining/1000)+' giây',progress:0};
  if(this.last!==null&&f.now-this.last>380){this.frames=[];this.first=null;}
  this.first??=f.now;
  if(this.last===null||f.now-this.last>=40){
   this.frames.push(vector(f.motion));this.last=f.now;
  }
  const progress=Math.min(1,(f.now-this.first)/1800,this.frames.length/10);
  return {message:'Đang học · Giữ nguyên nét mặt',progress,complete:progress===1};
 }
}
