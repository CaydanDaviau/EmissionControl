// Animated 3D sea and sky in the Bridge window strip. three.js is loaded on first use; without it the CSS sea shows.
// Pov.init(getState): getState() -> {on, sky:[top,mid,horizon,sea,deep,stars], hour, hdg (deg), spd (kn), sway}
// Pov.snap(canvas): copy the current picture (for the still copy of the room used when changing station).
(function(){
"use strict";
let get=null, gl=null, loading=false, failed=false, last=0;
function build(cv){
  const T=window.THREE; T.ColorManagement.enabled=false;
  const ren=new T.WebGLRenderer({canvas:cv,antialias:true,powerPreference:"low-power"});
  ren.outputColorSpace=T.LinearSRGBColorSpace; ren.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
  const scene=new T.Scene(), cam=new T.PerspectiveCamera(35,2,1,9000); cam.position.set(0,13,0);
  const U={top:{value:new T.Color()},mid:{value:new T.Color()},hor:{value:new T.Color()},sea:{value:new T.Color()},deep:{value:new T.Color()},
    stars:{value:0},sunDir:{value:new T.Vector3(0,1,0)},sunCol:{value:new T.Color()},time:{value:0},yaw:{value:0},off:{value:new T.Vector2()}};
  const SKYF="vec3 skyCol(vec3 d){ float h=max(d.y,0.); vec3 c=mix(hor,mid,smoothstep(0.,.16,h)); c=mix(c,top,smoothstep(.16,.7,h)); float s=max(dot(d,sunDir),0.); return c+sunCol*(pow(s,600.)*1.4+pow(s,12.)*.22); }";
  const HEAD="uniform vec3 top,mid,hor,sea,deep,sunDir,sunCol;uniform float stars,time,yaw;uniform vec2 off;varying vec3 vP;";
  const VERT="varying vec3 vP;void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }";
  const sky=new T.Mesh(new T.SphereGeometry(6000,32,16),new T.ShaderMaterial({uniforms:U,side:T.BackSide,depthWrite:false,vertexShader:VERT,
    fragmentShader:HEAD+SKYF+"void main(){ vec3 d=normalize(vP); vec3 c=skyCol(d);"+
    // stars sit on a heading-stabilised grid so they swing when the ship turns
    "vec2 g=vec2((atan(d.x,-d.z)+yaw)*140.,d.y*140.); float r=fract(sin(dot(floor(g),vec2(12.9,78.2)))*43758.5);"+
    "if(r>.993&&d.y>.02) c+=vec3(.8,.9,1.)*stars*smoothstep(.35,0.,length(fract(g)-.5)); gl_FragColor=vec4(c,1.); }"}));
  scene.add(sky);
  const water=new T.Mesh(new T.PlaneGeometry(14000,14000),new T.ShaderMaterial({uniforms:U,vertexShader:VERT,
    fragmentShader:HEAD+SKYF+`void main(){
      vec2 p=vP.xz+off; vec3 V=normalize(cameraPosition-vP); float dist=length(cameraPosition-vP), far=1./(1.+dist*.006);
      vec2 n=vec2(0.); vec2 d=vec2(.8,.6); float f=.07, a=.11;
      for(int i=0;i<6;i++){ float ph=dot(p,d)*f+time*sqrt(9.8*f)+sin(dot(p,vec2(-d.y,d.x))*f*.47)*1.7; n+=d*cos(ph)*a; d=mat2(.36,.93,-.93,.36)*d; f*=1.55; a*=.86; }
      vec3 N=normalize(vec3(-n.x*far,1.,-n.y*far));
      vec3 R=reflect(-V,N); R.y=abs(R.y);
      float fr=.04+.96*pow(1.-max(dot(N,V),0.),5.);
      vec3 c=mix(mix(deep,sea,max(dot(N,V),0.)),skyCol(R),fr);
      c=mix(c,hor,smoothstep(500.,5000.,dist)); gl_FragColor=vec4(c,1.); }`}));
  water.rotation.x=-Math.PI/2; scene.add(water);
  const C=new T.Color(); let t=0, w=0, h=0;
  function draw(dt,s){
    if(cv.clientWidth!==w||cv.clientHeight!==h){ w=cv.clientWidth; h=cv.clientHeight; ren.setSize(w,h,false);
      cam.aspect=w/h; cam.fov=2*Math.atan(Math.tan(35*Math.PI/180)/cam.aspect)*180/Math.PI; cam.updateProjectionMatrix();
      cam.projectionMatrix.elements[9]=.16; } // horizon a little under the middle of the window
    t+=dt; U.time.value=t%1000;
    ["top","mid","hor","sea","deep"].forEach((k,i)=>U[k].value.set(s.sky[i])); U.stars.value=s.sky[5];
    const hd=s.hdg*Math.PI/180, spd=s.spd*.514; U.yaw.value=hd;
    U.off.value.y-=spd*dt; // bow is -z, so the water runs aft
    // sun (moon at night): rises east, south at noon (looks only), turned by the ship's heading
    const day=s.hour>6&&s.hour<19, k=((s.hour-(day?6:19)+24)%24)/(day?13:11), el=Math.sin(k*Math.PI)*(day?.85:.6)+.04, az=Math.PI/2+k*Math.PI-hd;
    U.sunDir.value.set(Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el));
    const low=Math.max(0,1-el*2.5);
    U.sunCol.value.set(day?"#fff2d8":"#8fa6cc"); if(day) U.sunCol.value.lerp(C.set("#ff8a3a"),low); else U.sunCol.value.multiplyScalar(.45);
    const sw=s.sway?1:0; cam.rotation.z=Math.sin(t*.7)*.022*sw; cam.position.y=13+Math.sin(t*.6)*.6*sw;
    ren.render(scene,cam);
  }
  return {draw};
}
const canvas=()=>document.querySelector("#scene canvas");
function step(now){
  requestAnimationFrame(step); if(now-last<32) return; const dt=Math.min(.1,(now-last)/1000); last=now;
  const cv=canvas(), s=get(), show=s.on&&!failed; cv.style.display=show&&gl?"":"none";
  if(!show||document.getElementById("scene").dataset.s!=="0") return;
  if(!window.THREE) return load();
  try{ if(!gl){ gl=build(cv); cv.style.display=""; } if(cv.clientWidth) gl.draw(dt,s); }
  catch(e){ console.warn(e); failed=true; cv.style.display="none"; }
}
function load(){
  if(loading) return; loading=true;
  const e=document.createElement("script"); e.src="three.min.js"; e.onerror=()=>{ failed=true; }; document.head.appendChild(e);
}
function snap(to){ const cv=canvas(); if(gl&&cv.clientWidth){ gl.draw(0,get()); to.width=cv.width; to.height=cv.height; to.getContext("2d").drawImage(cv,0,0); } }
window.Pov={init(f){ get=f; requestAnimationFrame(step); }, snap};
})();
