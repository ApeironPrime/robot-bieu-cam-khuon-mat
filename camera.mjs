import {extractMotion,FaceMotionFilter,describeMotion} from './expression.mjs';
import {LocalExpressionModel} from './emotion.mjs';
import {expressionCue} from './companion.mjs';
const $=s=>document.querySelector(s);
const video=$('#webcam');
const start=$('#camera-start'),stop=$('#camera-stop'),status=$('#camera-status');
const filter=new FaceMotionFilter();
const emotionModel=new LocalExpressionModel();let emotionReady=false;
const emotionLabels={sadLike:'Có vẻ buồn',smiling:'Đang cười',tenseLike:'Có vẻ căng thẳng',surprised:'Có vẻ bất ngờ',eyesClosed:'Đang nhắm mắt'};
let model=null,stream=null,active=false,starting=false,request=0,lastTime=-1,lastInfer=0,lastUI=0,run=0;
function robot(on,value=null){const tracking=!!value?.face;window.dispatchEvent(new CustomEvent('robot:face',{detail:{active:on,tracking,motion:value?.motion,label:tracking?describeMotion(value.motion):''}}));}
function say(message){status.textContent=message;}
function cameraError(e){
 const messages={NotAllowedError:'Bạn chưa cho phép camera hoặc micro. Bấm biểu tượng camera cạnh thanh địa chỉ để cấp quyền rồi thử lại.',NotFoundError:'Không tìm thấy camera. Hãy kiểm tra webcam đã được kết nối.',NotReadableError:'Không mở được camera. Hãy đóng ứng dụng khác đang sử dụng webcam rồi thử lại.',OverconstrainedError:'Camera không hỗ trợ cấu hình này. Hãy thử camera khác.',SecurityError:'Trình duyệt chặn camera. Hãy mở bằng tệp BAT đi kèm.'};
 return messages[e.name]||'Không khởi động được camera. '+e.message;
}
function stopCamera(message='Bắt đầu để hai robot nhận biểu cảm và trò chuyện.'){
 run++;starting=false;active=false;cancelAnimationFrame(request);
 if(stream){for(const track of stream.getTracks())track.stop();stream=null;}
 video.pause();video.srcObject=null;
 start.disabled=!model;start.hidden=false;stop.disabled=true;stop.hidden=true;
 filter.reset();emotionModel.reset();lastTime=-1;lastInfer=0;lastUI=0;
 $('#expression-label').textContent='Chờ bạn';say(message);robot(false);window.dispatchEvent(new CustomEvent('robot:session',{detail:{active:false}}));
 window.dispatchEvent(new CustomEvent('robot:observation',{detail:{motion:null,now:performance.now()}}));
}
function loop(now){
 if(!active)return;
 try{
  if(video.readyState>=2&&video.currentTime!==lastTime&&now-lastInfer>=50){
   lastTime=video.currentTime;lastInfer=now;
   const result=model.detectForVideo(video,now);
   const points=result.faceLandmarks?.[0];
   const raw=points&&result.faceBlendshapes?.[0]?.categories?extractMotion(result.faceBlendshapes[0].categories,points,video.videoHeight/video.videoWidth):null;
   const value=filter.update(raw,now);
   if(points&&emotionReady)emotionModel.sample(video,points,now).catch(error=>{emotionReady=false;emotionModel.reset();console.error('Local expression model unavailable',error);});
   if(!points)emotionModel.reset();
   const emotion=raw?emotionModel.current(now):null;
   robot(true,value);
   window.dispatchEvent(new CustomEvent('robot:observation',{detail:{motion:raw?value.motion:null,emotion,now}}));
   if(now-lastUI>240){
    lastUI=now;
    const cue=raw?expressionCue(value.motion,emotion):null;
    $('#expression-label').textContent=value.face?(emotionLabels[cue]||describeMotion(value.motion)):'Đang tìm bạn…';
    say(value.face?(emotionReady?'Đang theo dõi nét mặt · bộ phân loại biểu cảm trên máy.':'Đang theo dõi chuyển động mặt · bộ phân loại bổ sung chưa sẵn sàng.'):'Đưa khuôn mặt vào giữa khung hình, ở nơi đủ sáng.');
   }
  }
 }catch(e){stopCamera('Nhận diện bị gián đoạn. Bạn có thể bật camera để thử lại.');console.error(e);return;}
 request=requestAnimationFrame(loop);
}
start.addEventListener('click',async()=>{
 if(active||starting||!model)return;
 starting=true;start.disabled=true;start.hidden=true;stop.disabled=false;stop.hidden=false;stop.textContent='Hủy';const ticket=++run;
 say('Hãy cho phép camera và micro để bắt đầu trò chuyện.');
 let acquired=null;
 try{
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw new Error('Hãy đóng trang này rồi chạy MO-ROBOT-CAMERA.bat để mở qua localhost.');
  acquired=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:30,max:30}}});
  if(ticket!==run){acquired.getTracks().forEach(t=>t.stop());return;}
  stream=acquired;video.srcObject=stream;
  await video.play();if(ticket!==run)return;
  starting=false;active=true;stop.textContent='Dừng trò chuyện';filter.reset();lastTime=-1;
  for(const track of stream.getVideoTracks())track.addEventListener('ended',()=>{if(active)stopCamera('Camera đã ngắt kết nối. Kiểm tra webcam rồi bật lại.');});
  robot(true);window.dispatchEvent(new CustomEvent('robot:session',{detail:{active:true,stream}}));request=requestAnimationFrame(loop);
 }catch(e){
  if(ticket!==run){acquired?.getTracks().forEach(t=>t.stop());return;}
  stopCamera(cameraError(e));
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
  start.disabled=false;start.textContent='Bắt đầu trò chuyện';say('Bấm Bắt đầu trò chuyện, cho phép camera và micro.');

 }catch(e){say('Không tải được bộ nhận diện. Hãy chạy MO-ROBOT-CAMERA.bat và giữ nguyên thư mục vendor.');console.error(e);$('#model-retry').hidden=false;}
}
$('#model-retry').addEventListener('click',()=>location.reload());
init();
