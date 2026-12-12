import {extractMotion,FaceMotionFilter} from './expression.mjs';
import {LocalExpressionModel} from './emotion.mjs';

const $=s=>document.querySelector(s);
const video=$('#webcam');
const start=$('#camera-start'),stop=$('#camera-stop'),status=$('#camera-status');
const filter=new FaceMotionFilter();
const emotionModel=new LocalExpressionModel();let emotionReady=false;
let voiceStarted=false,voiceEnabled=false,model=null,stream=null,active=false,starting=false,request=0,lastTime=-1,lastInfer=0,lastUI=0,run=0;
function say(message){if(!document.body.classList.contains('sim')&&status.textContent!==message)status.textContent=message;}
function cameraError(e){
 const messages={NotAllowedError:'Bạn chưa cho phép camera hoặc micro. Bấm biểu tượng camera cạnh thanh địa chỉ để cấp quyền rồi thử lại.',NotFoundError:'Không tìm thấy camera. Hãy kiểm tra webcam đã được kết nối.',NotReadableError:'Không mở được camera. Hãy đóng ứng dụng khác đang sử dụng webcam rồi thử lại.',OverconstrainedError:'Camera không hỗ trợ cấu hình này. Hãy thử camera khác.',SecurityError:'Trình duyệt chặn camera. Hãy mở bằng tệp BAT đi kèm.'};
 return messages[e.name]||'Không khởi động được camera. '+e.message;
}
function stopCamera(message='Bắt đầu để hai robot nhận biểu cảm và trò chuyện.'){
 run++;starting=false;active=false;cancelAnimationFrame(request);
 if(stream){for(const track of stream.getTracks())track.stop();stream=null;}
 video.pause();video.srcObject=null;
 start.disabled=!model;start.hidden=false;stop.disabled=true;stop.hidden=true;
 voiceStarted=false;filter.reset();emotionModel.reset();lastTime=-1;lastInfer=0;lastUI=0;
 $('#expression-label').textContent='Chờ camera';$('#replay').hidden=false;say(message);window.dispatchEvent(new CustomEvent('robot:session',{detail:{active:false}}));window.dispatchEvent(new CustomEvent('robot:tracking',{detail:{active:false}}));
 window.dispatchEvent(new CustomEvent('robot:observation',{detail:{motion:null,now:performance.now()}}));
}
function loop(now){
 if(!active)return;
 try{
  if(video.readyState>=2&&video.currentTime!==lastTime&&now-lastInfer>=38){
   lastTime=video.currentTime;lastInfer=now;
   const result=model.detectForVideo(video,now);
   const points=result.faceLandmarks?.[0];
   const raw=points&&result.faceBlendshapes?.[0]?.categories?extractMotion(result.faceBlendshapes[0].categories,points,video.videoHeight/video.videoWidth):null;
   const value=filter.update(raw,now);
   if(points&&emotionReady)emotionModel.sample(video,points,now).catch(error=>{emotionReady=false;emotionModel.reset();console.error('Local expression model unavailable',error);});
   if(!points)emotionModel.reset();
   const emotion=raw?emotionModel.current(now):null;

   window.dispatchEvent(new CustomEvent('robot:sample',{detail:{motion:raw?value.motion:null,emotion,now}}));
   if(now-lastUI>240){
    lastUI=now;
    const span=points?Math.abs(points[263].x-points[33].x)*video.videoWidth:0;
    if(!value.face)say('Đưa khuôn mặt vào giữa khung hình, ở nơi đủ sáng.');
    else if(raw&&span<62)say('Ghé gần camera hơn để Mimo thấy rõ mắt và khóe môi.');
    else if(raw&&Math.abs(raw.yaw)>.49)say('Quay nhẹ về phía camera để cả hai bên mặt đều rõ.');
    else say(emotionReady?'':'Đang dùng các điểm mốc trên mặt vì FER+ chưa sẵn sàng.');
   }
  }
 }catch(e){stopCamera('Nhận diện bị gián đoạn. Bạn có thể bật camera để thử lại.');console.error(e);return;}
 request=requestAnimationFrame(loop);
}
start.addEventListener('click',async()=>{
 if(active||starting||!model)return;
 starting=true;$('#replay').hidden=true;start.disabled=true;start.hidden=true;stop.disabled=false;stop.hidden=false;stop.textContent='Hủy';const ticket=++run;
 say(voiceEnabled?'Hãy cho phép camera và micro để bắt đầu trò chuyện.':'Cho phép camera để nhận biểu cảm.');
 let acquired=null;
 try{
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw new Error('Hãy đóng trang này rồi chạy MO-ROBOT-CAMERA.bat để mở qua localhost.');
  const videoOptions={facingMode:'user',width:{ideal:960},height:{ideal:720},frameRate:{ideal:30,max:30}};
  try{acquired=await navigator.mediaDevices.getUserMedia({audio:voiceEnabled?{echoCancellation:true,noiseSuppression:true,autoGainControl:true}:false,video:videoOptions});}
  catch(error){
   if(ticket!==run||!voiceEnabled||!['NotAllowedError','NotFoundError','NotReadableError'].includes(error.name))throw error;
   acquired=await navigator.mediaDevices.getUserMedia({audio:false,video:videoOptions});
  }
  if(ticket!==run){acquired.getTracks().forEach(t=>t.stop());return;}
  stream=acquired;video.srcObject=stream;
  await video.play();if(ticket!==run)return;
  starting=false;active=true;stop.textContent='Dừng trò chuyện';filter.reset();lastTime=-1;
  for(const track of stream.getAudioTracks())track.addEventListener('ended',()=>{
   if(!active||ticket!==run)return;
   window.dispatchEvent(new CustomEvent('robot:session',{detail:{active:false}}));
   $('#voice-status').textContent='Micro đã ngắt. Mimo vẫn phản ứng theo nét mặt.';
  });
  for(const track of stream.getVideoTracks())track.addEventListener('ended',()=>{if(active)stopCamera('Camera đã ngắt kết nối. Kiểm tra webcam rồi bật lại.');});
  window.dispatchEvent(new CustomEvent('robot:tracking',{detail:{active:true}}));
  if(!stream.getAudioTracks().length||!voiceEnabled){
   stop.textContent='Dừng camera';
   $('#voice-status').textContent='Chỉ nhận diện nét mặt. Hội thoại cần micro và khóa Gemini.';
   $('#your-message').textContent='Đang dùng camera';$('#user-state').textContent='Không thu âm';
   $('#robot-message').textContent='Tương tác bằng biểu cảm';$('#companion-state').textContent='Giọng nói đang tắt';
  }else $('#voice-status').textContent='Mimo sẽ chào bạn sau khi hiệu chỉnh.';

  request=requestAnimationFrame(loop);
 }catch(e){
  if(ticket!==run){acquired?.getTracks().forEach(t=>t.stop());return;}
  stopCamera(cameraError(e));
 }
});
window.addEventListener('robot:calibrated',()=>{
 if(active&&!voiceStarted&&voiceEnabled&&stream.getAudioTracks().some(t=>t.readyState!=='ended')){
  voiceStarted=true;
  window.dispatchEvent(new CustomEvent('robot:session',{detail:{active:true,stream}}));
 }
});
stop.addEventListener('click',()=>stopCamera());
window.addEventListener('pagehide',()=>stopCamera());
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(active||starting))stopCamera('Đã tắt camera và micro khi bạn rời trang. Bấm Bắt đầu để tiếp tục.');});
async function init(){
 try{
  const {FaceLandmarker,FilesetResolver}=await import('./vendor/vision_bundle.mjs');
  const vision=await FilesetResolver.forVisionTasks('./vendor/wasm');
  model=await FaceLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:'./vendor/face_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true,minFaceDetectionConfidence:.5,minTrackingConfidence:.5,minFacePresenceConfidence:.5});
  say('Đang tải bộ phân loại biểu cảm trên máy…');
  try{await emotionModel.init();emotionReady=true;}catch(error){console.error('FER+ unavailable; using movement cues',error);}
  try{voiceEnabled=!!(await (await fetch('/api/status')).json()).configured;}catch{}
  start.disabled=false;$('#start-label').textContent=voiceEnabled?'Bắt đầu trò chuyện':'Bật camera';
  if(!document.body.classList.contains('sim'))say(voiceEnabled?'Cho phép camera và micro, sau đó nhìn thẳng trong 5 giây.':'Nhìn thẳng vào camera trong 5 giây để hiệu chỉnh.');


 }catch(e){say('Không tải được bộ nhận diện. Hãy chạy MO-ROBOT-CAMERA.bat và giữ nguyên thư mục vendor.');console.error(e);$('#model-retry').hidden=false;}
}
$('#model-retry').addEventListener('click',()=>location.reload());
init();
