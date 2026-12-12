import * as T from './vendor/three/three.mjs';
import {RoundedBoxGeometry} from './vendor/three/rounded.mjs';

export function makeModel(canvas,display,accent){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'low-power'});
 renderer.setClearColor(0,0);
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-2,2,1.7,-1.7,.1,50);
 camera.position.set(0,.87,10);camera.lookAt(0,0,0);
 const group=(parent,x=0,y=0,z=0)=>{const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g;};
 const body=group(scene,0,-.03),neck=group(body,0,-.77),head=group(neck,0,1.00);
 const mat=(color,roughness=.34,metalness=.12)=>new T.MeshStandardMaterial({color,roughness,metalness});
 const pearl=mat(0xe6edf4,.32,.14),trim=mat(0x93a5bd,.34,.52),graphite=mat(0x233448,.38,.38),black=mat(0x07121e,.26,.18);
 const light=new T.MeshBasicMaterial({color:accent}),led=new T.MeshBasicMaterial({color:accent});
 const enamel=mat(accent,.23,.22);enamel.emissive.set(accent);enamel.emissiveIntensity=.17;
 const mesh=(parent,geo,material,x,y,z)=>{const o=new T.Mesh(geo,material);parent.add(o);o.position.set(x,y,z);return o;};
 const box=(p,w,h,d,r,m,x,y,z)=>mesh(p,new RoundedBoxGeometry(w,h,d,5,r),m,x,y,z);
 const cyl=(p,a,b,h,m,x,y,z)=>mesh(p,new T.CylinderGeometry(a,b,h,80),m,x,y,z);
 const ball=(p,r,m,x,y,z)=>mesh(p,new T.SphereGeometry(r,32,20),m,x,y,z);
 // Weighted desk foot with a continuous LED ring, central gimbal and rubber sole.
 const base=group(body,0,-1.18);base.scale.z=.84;
 cyl(base,.735,.70,.085,graphite,0,-.132,0);
 cyl(base,.77,.745,.055,led,0,-.068,0);
 cyl(base,.72,.77,.16,pearl,0,.037,0);
 cyl(base,.67,.72,.052,pearl,0,.143,0);
 cyl(base,.46,.51,.042,trim,0,.18,0);
 cyl(base,.405,.425,.067,graphite,0,.223,0);
 for(let j=-2;j<=2;j++)ball(base,.016,graphite,j*.055,.04,.744-j*j*.002);
 cyl(body,.255,.31,.325,graphite,0,-.815,0);
 cyl(body,.274,.28,.028,led,0,-.868,0);
 ball(neck,.29,trim,0,.062,0);
 box(head,.72,.32,.57,.14,graphite,0,-.823,0);
 box(head,2.48,1.78,1.35,.54,pearl,0,0,0);
 // Separate ear cups rotate with the neck. Side rings show the color of the avatar.
 for(const sign of [-1,1]){
  const ear=group(head,sign*1.15,.005,-.045);ear.rotation.z=-sign*Math.PI/2;
  cyl(ear,.40,.42,.16,graphite,0,.06,0);
  cyl(ear,.39,.398,.05,light,0,.155,0);
  cyl(ear,.35,.39,.145,pearl,0,.25,0);
  cyl(ear,.315,.35,.048,trim,0,.345,0);
  cyl(ear,.276,.308,.025,graphite,0,.381,0);
  cyl(ear,.235,.245,.018,enamel,0,.403,0);
  cyl(ear,.16,.17,.022,pearl,0,.425,0);
 }
 cyl(head,.096,.139,.085,graphite,0,.91,-.04);
 cyl(head,.034,.043,.21,trim,0,1.041,-.04);
 ball(head,.105,enamel,0,1.18,-.04);ball(head,.047,light,0,1.213,.027);
 // Nested rounded extrusions keep a constant radius even on the thin screen bezel.
 function faceplate(w,h,r,z,depth,material){
  // Build each corner once. Near-duplicate seam vertices cause a visible bevel spike.
  const points=[];
  for(let quadrant=0;quadrant<4;quadrant++){
   const cx=(quadrant===0||quadrant===3?1:-1)*(w/2-r);
   const cy=(quadrant<2?1:-1)*(h/2-r);
   for(let j=0;j<=20;j++){
    const angle=(quadrant+j/20)*Math.PI/2;
    points.push(new T.Vector2(cx+r*Math.cos(angle),cy+r*Math.sin(angle)));
   }
  }
  const s=new T.Shape(points);
  mesh(head,new T.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelSize:.032,bevelThickness:.025,bevelSegments:4,curveSegments:12}),material,0,-.008,z);
 }
 faceplate(2.18,1.46,.467,.415,.21,pearl);
 faceplate(2.108,1.382,.438,.57,.117,trim);
 faceplate(2.069,1.35,.418,.63,.081,black);
 const texture=new T.CanvasTexture(display);texture.colorSpace=T.SRGBColorSpace;
 texture.generateMipmaps=false;texture.minFilter=T.LinearFilter;
 const screenMat=new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false});
 mesh(head,new T.PlaneGeometry(2.055,1.336),screenMat,0,-.008,.74);
 scene.add(new T.HemisphereLight(0xf7fbff,0xb5c0db,1.48));
 function illuminate(x,y,z,color,intensity){const light=new T.DirectionalLight(color,intensity);light.position.set(x,y,z);scene.add(light);}
 illuminate(-3,6,4,0xffffff,2.05);illuminate(5,2,1,0xd6e8ff,.64);illuminate(1,4,-3,accent,2.1);
 const bounce=new T.PointLight(accent,.8,4);bounce.position.set(-1,-1.5,1);scene.add(bounce);
 let width=0,height=0;
 return (pose,tint)=>{
  if(width!==canvas.width||height!==canvas.height){
   width=canvas.width;height=canvas.height;renderer.setSize(width,height,false);
   camera.top=Math.max(1.735,1.8*height/width);camera.bottom=-camera.top;
   camera.right=camera.top*width/height;camera.left=-camera.right;camera.updateProjectionMatrix();
  }
  led.color.set(tint);neck.rotation.set(pose.pitch,pose.yaw,-pose.roll,'YXZ');
  texture.needsUpdate=true;renderer.render(scene,camera);
 };
}
