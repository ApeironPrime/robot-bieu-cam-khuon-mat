// Personal templates contain only calibrated changes, never coordinates, images or voice.
const STORAGE_KEY='mimo.motion.v1';
export const LABELS=['sadLike','neutral','smiling','tenseLike','surprised','pucker','softSmile','halfSmile','laughing','puff','pressed','rolled','funnel','sideMouth','raised','oneBrow','squint','wide','fear','discomfort','eyesClosed','thoughtful','yawn','wink'];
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
function valid(v){return Array.isArray(v)&&v.length===size&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<=1);}
export class PersonalMemory{
 constructor(storage){
  this.samples={};this.storage=storage;
  try{
   if(storage===undefined&&typeof window!=='undefined')this.storage=window.localStorage;
   const data=JSON.parse(this.storage?.getItem(STORAGE_KEY)||'{}');
   for(const key of LABELS){
    const group=data?.[key];
    if(Array.isArray(group))this.samples[key]=group.filter(valid).slice(-MAX_PER_LABEL);
   }
  }catch{this.samples={};}
 }
 count(key){return this.samples[key]?.length||0;}
 get total(){return LABELS.reduce((sum,k)=>sum+this.count(k),0);}
 save(next){
  if(!this.storage)throw Error('Trình duyệt đang chặn lưu mẫu. Hãy cho phép lưu dữ liệu trang rồi thử lại.');
  try{
   if(Object.keys(next).length)this.storage.setItem(STORAGE_KEY,JSON.stringify(next));
   else this.storage.removeItem(STORAGE_KEY);
  }catch{throw Error('Chưa lưu được mẫu trên trình duyệt này. Hãy kiểm tra dung lượng và quyền lưu dữ liệu.');}
  this.samples=next;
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
  if(label!=='neutral'&&magnitude<.16)throw Error('Mẫu còn quá giống mặt thư giãn. Hãy làm rõ biểu cảm thêm một chút.');
  if(label==='pucker'&&center[channels.indexOf('narrowing')]<=.36)throw Error('Môi chưa thu hẹp rõ. Hãy nhìn thẳng rồi chu môi thêm một chút.');
  if(label==='neutral'&&magnitude>.68)throw Error('Thả lỏng mắt và môi rồi thử lại mẫu bình thường.');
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
    if(label==='neutral'){
     if(d<.14&&strength<.55)best=Math.min(best,d/.31);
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
