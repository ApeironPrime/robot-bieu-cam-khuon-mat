import {extractMotion,FaceMotionFilter,describeMotion} from './expression.mjs';
const $=s=>document.querySelector(s);
const video=$('#webcam');
const start=$('#camera-start'),stop=$('#camera-stop'),status=$('#camera-status');
const filter=new FaceMotionFilter();
let model=null,stream=null,active=false,starting=false,request=0,lastTime=-1,lastInfer=0,lastUI=0,run=0;
function robot(on,value=null){const tracking=!!value?.face;window.dispatchEvent(new CustomEvent('robot:face',{detail:{active:on,tracking,motion:value?.motion,label:tracking?describeMotion(value.motion):''}}));}
function say(message){status.textContent=message;}
function cameraError(e){
 const messages={NotAllowedError:'Bạn chưa cho phép camera. Bấm biểu tượng camera cạnh thanh địa chỉ để cấp quyền rồi thử lại.',NotFoundError:'Không tìm thấy camera. Hãy kiểm tra webcam đã được kết nối.',NotReadableError:'Không mở được camera. Hãy đóng ứng dụng khác đang sử dụng webcam rồi thử lại.',OverconstrainedError:'Camera không hỗ trợ cấu hình này. Hãy thử camera khác.',SecurityError:'Trình duyệt chặn camera. Hãy mở bằng tệp BAT đi kèm.'};
 return messages[e.name]||'Không khởi động được camera. '+e.message;
}
function stopCamera(message='Bật camera để robot làm theo khuôn mặt.'){
 run++;starting=false;active=false;cancelAnimationFrame(request);
 if(stream){for(const track of stream.getTracks())track.stop();stream=null;}
 video.pause();video.srcObject=null;video.hidden=true;
 $('#camera-placeholder').hidden=false;start.disabled=!model;start.hidden=false;stop.disabled=true;stop.hidden=true;
 $('.camera-panel').classList.remove('is-live');
 filter.reset();lastTime=-1;lastInfer=0;lastUI=0;
 $('#expression-label').textContent='Chờ bạn';say(message);robot(false);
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
   robot(true,value);
   if(now-lastUI>240){
    lastUI=now;
    $('#expression-label').textContent=value.face?describeMotion(value.motion):'Đang tìm bạn…';
    say(value.face?'Đang theo dõi khuôn mặt. Thử thay đổi biểu cảm.':'Đưa khuôn mặt vào giữa khung hình, ở nơi đủ sáng.');
    $('.camera-panel').classList.toggle('is-live',value.face);
   }
  }
 }catch(e){stopCamera('Nhận diện bị gián đoạn. Bạn có thể bật camera để thử lại.');console.error(e);return;}
 request=requestAnimationFrame(loop);
}
start.addEventListener('click',async()=>{
 if(active||starting||!model)return;
 starting=true;start.disabled=true;start.hidden=true;stop.disabled=false;stop.hidden=false;stop.textContent='Hủy';const ticket=++run;
 say('Hãy chọn Cho phép trong hộp thoại cấp quyền camera.');
 let acquired=null;
 try{
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw new Error('Hãy đóng trang này rồi chạy MO-ROBOT-CAMERA.bat để mở qua localhost.');
  acquired=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:30,max:30}}});
  if(ticket!==run){acquired.getTracks().forEach(t=>t.stop());return;}
  stream=acquired;video.srcObject=stream;video.hidden=false;
  await video.play();if(ticket!==run)return;
  starting=false;active=true;$('#camera-placeholder').hidden=true;stop.textContent='Tắt camera';filter.reset();lastTime=-1;
  for(const track of stream.getVideoTracks())track.addEventListener('ended',()=>{if(active)stopCamera('Camera đã ngắt kết nối. Kiểm tra webcam rồi bật lại.');});
  robot(true);request=requestAnimationFrame(loop);
 }catch(e){
  if(ticket!==run){acquired?.getTracks().forEach(t=>t.stop());return;}
  stopCamera(cameraError(e));
 }
});
stop.addEventListener('click',()=>stopCamera());
window.addEventListener('pagehide',()=>stopCamera());
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(active||starting))stopCamera('Camera đã tắt khi bạn rời trang. Bấm Bật camera để tiếp tục.');});
async function init(){
 try{
  const {FaceLandmarker,FilesetResolver}=await import('./vendor/vision_bundle.mjs');
  const vision=await FilesetResolver.forVisionTasks('./vendor/wasm');
  model=await FaceLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:'./vendor/face_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true,minFaceDetectionConfidence:.5,minTrackingConfidence:.5,minFacePresenceConfidence:.5});
  start.disabled=false;start.textContent='Bật camera';say('Bấm Bật camera, chọn Cho phép và nhìn vào màn hình.');

 }catch(e){say('Không tải được bộ nhận diện. Hãy chạy MO-ROBOT-CAMERA.bat và giữ nguyên thư mục vendor.');console.error(e);$('#model-retry').hidden=false;}
}
$('#model-retry').addEventListener('click',()=>location.reload());
init();
