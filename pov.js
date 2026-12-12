// 3D look outside (tap the Bridge window). three.js is loaded on first use; without WebGL the CSS window stays.
// Pov.open(getState) / Pov.close(). getState() -> {sky:[top,mid,horizon,sea,deep,stars], hour, hdg (deg), spd (kn), sway}
(function(){
"use strict";
let ov=null, gl=null, raf=0, get=null, loading=false;
const msg=t=>{ const e=ov.querySelector("i"); e.textContent=t; e.style.display=t?"":"none"; };
function shell(){
  ov=document.createElement("div"); ov.id="pov";
  ov.style.cssText="position:fixed;inset:0;z-index:60;background:#000;display:none;touch-action:none";
  ov.innerHTML='<i style="position:absolute;left:0;right:0;top:45%;text-align:center;color:#cfe"></i><button style="position:absolute;right:12px;bottom:calc(14px + env(safe-area-inset-bottom));width:auto;padding:10px 18px">BACK TO CONSOLE</button>';
  ov.querySelector("button").onclick=close; document.body.appendChild(ov);
}
function build(){
  const T=window.THREE; T.ColorManagement.enabled=false;
  const ren=new T.WebGLRenderer({antialias:true,powerPreference:"low-power"});
  ren.outputColorSpace=T.LinearSRGBColorSpace; ren.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
  ren.domElement.style.cssText="position:absolute;inset:0;width:100%;height:100%"; ov.prepend(ren.domElement);
  const scene=new T.Scene(), cam=new T.PerspectiveCamera(60,1,1,9000), rig=new T.Group();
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
  water.rotation.x=-Math.PI/2; scene.add(water); scene.add(rig);
  // ---- one generic foredeck (procedural, metres; bow = -z). Per-nation models come later ----
  const mat=c=>new T.MeshLambertMaterial({color:c,flatShading:true});
  const grey=mat(0x8a929a), deckM=mat(0x4c5258), dark=mat(0x2b2f33), light=mat(0xa4abb2), hatch=mat(0x70787f);
  const add=(geo,m,x,y,z,par)=>{ const o=new T.Mesh(geo,m); o.position.set(x,y,z); (par||rig).add(o); return o; };
  const box=(w,h,d,m,x,y,z,par)=>add(new T.BoxGeometry(w,h,d),m,x,y,z,par);
  const HULL=[[-9,20],[-9.5,-20],[-7.5,-46],[-4,-62],[0,-74],[4,-62],[7.5,-46],[9.5,-20],[9,20]];
  const shape=new T.Shape(HULL.map(([x,z])=>new T.Vector2(x,-z)));
  const hull=add(new T.ExtrudeGeometry(shape,{depth:7,bevelEnabled:false}),[deckM,grey],0,0,0); hull.rotation.x=-Math.PI/2; // deck top at y=7
  const post=(x,z)=>box(.12,1.1,.12,light,x,7.55,z);
  for(let i=0;i<HULL.length-1;i++){ const [ax,az]=HULL[i],[bx,bz]=HULL[i+1], len=Math.hypot(bx-ax,bz-az), k=Math.ceil(len/3);
    for(let j=0;j<k;j++) post((ax+(bx-ax)*j/k)*.97,az+(bz-az)*j/k);
    const r=box(.07,.07,len,light,(ax+bx)*.485,8.1,(az+bz)/2); r.rotation.y=Math.atan2((bx-ax)*.97,bz-az); }
  // gun mount
  add(new T.CylinderGeometry(2.4,2.6,.6,16),dark,0,7.3,-46);
  add(new T.CylinderGeometry(1.5,2.2,2,8),light,0,8.6,-46);
  const brl=add(new T.CylinderGeometry(.18,.22,6,8),dark,0,9.1,-50.5); brl.rotation.x=Math.PI/2+.07;
  // vertical launch cells
  box(8.6,.5,12.6,grey,0,7.25,-30);
  for(let c=0;c<4;c++) for(let r=0;r<8;r++) box(1.6,.2,1.2,hatch,-2.85+c*1.9,7.6,-35.25+r*1.5);
  // canted anti-ship canisters, one bank each side
  for(const s of [-1,1]){ box(3,.6,3,dark,s*5.6,7.3,-13);
    const bank=new T.Group(); bank.position.set(s*5.6,8.4,-13); bank.rotation.set(.3,-s*.35,0,"YXZ"); rig.add(bank);
    for(const [x,y] of [[-.55,0],[.55,0],[-.55,1.05],[.55,1.05]]){ const t=add(new T.CylinderGeometry(.48,.48,6,10),grey,x,y,0,bank); t.rotation.x=Math.PI/2; const cap=add(new T.CylinderGeometry(.5,.5,.2,10),dark,x,y,-3,bank); cap.rotation.x=Math.PI/2; } }
  // breakwater, anchor gear, forward superstructure lip
  for(const s of [-1,1]){ const w=box(6.5,1,.2,light,s*3,7.5,-55); w.rotation.y=-s*.45; box(.8,.5,1.6,dark,s*1.6,7.25,-63); }
  box(.15,3,.15,light,0,8.5,-72);
  // deck fittings below the bridge
  box(3,.35,3,grey,0,7.15,-3); box(2,.1,2,hatch,0,7.38,-3);
  for(const s of [-1,1]){ for(const z of [-2,-20,-42]) for(const d of [0,.9]) add(new T.CylinderGeometry(.22,.25,.7,8),dark,s*7.6,7.35,z+d+(z<-30?6:0)); box(1.4,1.1,2.2,grey,s*6.4,7.5,3); }
  for(const z of [-22,-8,2]) box(5,.02,.12,hatch,0,7.02,z);
  cam.position.set(0,19,13); cam.lookAt(0,10,-50); rig.add(cam);
  const hemi=new T.HemisphereLight(0xffffff,0x202830,1), sun=new T.DirectionalLight(0xffffff,1); scene.add(hemi,sun);
  const size=()=>{ const w=innerWidth,h=innerHeight; ren.setSize(w,h,false); cam.aspect=w/h;
    cam.fov=Math.max(50,2*Math.atan(Math.tan(27*Math.PI/180)/cam.aspect)*180/Math.PI); cam.updateProjectionMatrix(); };
  const C=new T.Color(), white=new T.Color(1,1,1);
  let t=0;
  function draw(dt,s){
    t+=dt; U.time.value=t%1000;
    ["top","mid","hor","sea","deep"].forEach((k,i)=>U[k].value.set(s.sky[i])); U.stars.value=s.sky[5];
    const hd=s.hdg*Math.PI/180, spd=s.spd*.514; U.yaw.value=hd;
    U.off.value.y-=spd*dt; // bow is -z, so the water runs aft
    // sun (moon at night): rises east, south at noon (looks only), turned by the ship's heading
    const day=s.hour>6&&s.hour<19, k=((s.hour-(day?6:19)+24)%24)/(day?13:11), el=Math.sin(k*Math.PI)*(day?.85:.6)+.04, az=Math.PI/2+k*Math.PI-hd;
    U.sunDir.value.set(Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el));
    const low=Math.max(0,1-el*2.5);
    U.sunCol.value.set(day?"#fff2d8":"#8fa6cc"); if(day) U.sunCol.value.lerp(C.set("#ff8a3a"),low); else U.sunCol.value.multiplyScalar(.45);
    sun.position.copy(U.sunDir.value); sun.color.copy(U.sunCol.value); sun.intensity=day?1.7:.7;
    hemi.color.copy(U.mid.value).lerp(white,.35); hemi.groundColor.copy(U.sea.value); hemi.intensity=day?1.5:1.9; if(!day) hemi.color.lerp(white,.25);
    const sw=s.sway?1:0; rig.rotation.z=Math.sin(t*.7)*.026*sw; rig.rotation.x=Math.sin(t*.47)*.008*sw; rig.position.y=Math.sin(t*.6)*.5*sw;
    ren.render(scene,cam);
  }
  return {ren,draw,size};
}
function loop(){
  let last=performance.now();
  const step=now=>{ raf=requestAnimationFrame(step); if(now-last<32) return; const dt=Math.min(.1,(now-last)/1000); last=now; gl.draw(dt,get()); };
  gl.size(); gl.draw(0,get()); raf=requestAnimationFrame(step);
}
function start(){
  try{ if(!gl) gl=build(); msg(""); cancelAnimationFrame(raf); loop(); }
  catch(e){ console.warn(e); msg("3D view is not supported on this device"); }
}
function open(getState){
  get=getState; if(!ov) shell(); ov.style.display="block";
  if(window.THREE) return start();
  if(loading) return; loading=true; msg("LOADING…");
  const s=document.createElement("script"); s.src="three.min.js";
  s.onload=()=>{ loading=false; if(ov.style.display!=="none") start(); };
  s.onerror=()=>{ loading=false; s.remove(); msg("3D view failed to load"); };
  document.head.appendChild(s);
}
function close(){ cancelAnimationFrame(raf); if(ov) ov.style.display="none"; }
addEventListener("resize",()=>{ if(gl&&ov.style.display!=="none") gl.size(); });
window.Pov={open,close};
})();
