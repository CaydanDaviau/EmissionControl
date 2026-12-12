// 3D look outside (tap the Bridge window): the head lifts off the tilted monitor and looks ahead. three.js is loaded on first use; without WebGL the CSS window stays.
// Pov.open(getState) / Pov.close(). getState() -> {sky:[top,mid,horizon,sea,deep,stars], hour, hdg (deg), spd (kn), sway, scope (canvas)}
(function(){
"use strict";
let ov=null, gl=null, raf=0, get=null, loading=false, lean=0, dir=1; // lean: 0 = head over the monitor, 1 = looking outside
const msg=t=>{ const e=ov.querySelector("i"); e.textContent=t; e.style.display=t?"":"none"; };
function shell(){
  ov=document.createElement("div"); ov.id="pov";
  ov.style.cssText="position:fixed;inset:0;z-index:60;background:#000;display:none;touch-action:none";
  ov.innerHTML='<i style="position:absolute;left:0;right:0;top:45%;z-index:2;text-align:center;color:#cfe"></i><button style="position:absolute;z-index:2;right:12px;bottom:calc(14px + env(safe-area-inset-bottom));width:auto;padding:10px 18px">BACK TO CONSOLE</button>';
  ov.querySelector("button").onclick=back; document.body.appendChild(ov);
}
// ---- the inside of the bridge (same for every ship): windows and a console with the monitor tilted towards you.
// Everything is placed by screen position (u: 0 left..1 right, f: 0 top..1 bottom) at a depth, so it fits any screen shape.
function makeRoom(T){
  const scene=new T.Scene(), cam=new T.PerspectiveCamera(60,1,.05,60), body=new T.Group(); scene.add(body);
  const hemi=new T.HemisphereLight(0xdfe8f0,0x30343a,1), lamp=new T.DirectionalLight(0xffffff,.6); lamp.position.set(-.3,1,-.2); scene.add(hemi,lamp);
  const lam=c=>new T.MeshLambertMaterial({color:c,flatShading:true,side:T.DoubleSide}), flat=c=>new T.MeshBasicMaterial({color:c,side:T.DoubleSide});
  const wall=lam(0x5d656d), post=lam(0x757e86), roof=lam(0x343a40), desk=lam(0x8a929a), panel=lam(0x202327), black=lam(0x121416), key=lam(0xb9c0c6), floor=lam(0x3a3f44);
  const pic=document.createElement("canvas"), pg=pic.getContext("2d"), tex=new T.CanvasTexture(pic);
  tex.generateMipmaps=false; tex.minFilter=T.LinearFilter;
  const scrM=new T.MeshBasicMaterial({map:tex,side:T.DoubleSide});
  const view={pos:new T.Vector3(), quat:new T.Quaternion(), hy:.4, fov:60};
  const down={pos:new T.Vector3(), quat:new T.Quaternion()};
  function layout(aspect){
    body.traverse(o=>{ if(o.geometry) o.geometry.dispose(); }); body.clear();
    const tall=aspect<1, fov=tall?66:52, th=Math.tan(fov*Math.PI/360), tw=th*aspect;
    const hy=tall?.36:.27, top=tall?.17:.07, sill=tall?.51:.47; view.hy=hy; view.fov=fov;
    const P=(u,f,z)=>new T.Vector3((u-.5)*2*tw*z, (hy-f)*2*th*z, -z);
    const mesh=(geo,m)=>{ const o=new T.Mesh(geo,m); body.add(o); return o; };
    const quad=(a,b,c,d,m)=>{ const g=new T.BufferGeometry().setFromPoints([a,b,c,a,c,d]);
      g.setAttribute("uv",new T.Float32BufferAttribute([0,1, 1,1, 1,0, 0,1, 1,0, 0,0],2)); g.computeVertexNormals(); return mesh(g,m); };
    const Z=3.2; // window wall
    const band=(u0,f0,u1,f1,m,z)=>quad(P(u0,f0,z||Z),P(u1,f0,z||Z),P(u1,f1,z||Z),P(u0,f1,z||Z),m);
    band(-.6,-1,1.6,top,roof); band(-.6,top,1.6,top+.012,black,Z-.01);
    band(-.6,sill,1.6,1.6,wall); band(-.6,sill-.006,1.6,sill+.008,post,Z-.02);
    // wide windows: only the corner posts on a phone held upright
    (tall?[[.045,.07],[.955,.07]]:[[.02,.04],[.31,.022],[.69,.022],[.98,.04]]).forEach(([u,w])=>{ const lean=(u-.5)*.05;
      quad(P(u-w/2+lean,top,Z-.03),P(u+w/2+lean,top,Z-.03),P(u+w/2-lean,sill,Z-.03),P(u-w/2-lean,sill,Z-.03),post); });
    // console: a desk sloping from the far edge (under the windows) down to the near edge
    const zB=2.1, zF=1.25, fB=sill+.035, fF=tall?.88:.95;
    const BL=P(tall?.05:.14,fB,zB), BR=P(tall?.95:.86,fB,zB), FL=P(tall?-.04:.06,fF,zF), FR=P(tall?1.04:.94,fF,zF);
    const up=new T.Vector3().subVectors(BR,BL).cross(new T.Vector3().subVectors(FL,BL)).normalize(); if(up.y<0) up.negate();
    const D=(u,v,lift)=>BL.clone().lerp(BR,u).lerp(FL.clone().lerp(FR,u),v).addScaledVector(up,lift||0);
    const patch=(u0,v0,u1,v1,m,lift)=>quad(D(u0,v0,lift),D(u1,v0,lift),D(u1,v1,lift),D(u0,v1,lift),m);
    patch(0,0,1,1,desk);
    const drop=new T.Vector3(0,-1.4,0);
    [[D(0,1),D(1,1)],[D(0,0),D(0,1)],[D(1,1),D(1,0)]].forEach(([a,b])=>quad(a,b,b.clone().add(drop),a.clone().add(drop),wall));
    quad(P(-1,1,zF).add(drop),P(2,1,zF).add(drop),P(2,sill,Z).setY(P(2,1,zF).y-1.4),P(-1,sill,Z).setY(P(-1,1,zF).y-1.4),floor);
    const unit=BL.distanceTo(BR)*(tall?1:.65); // size of the fittings
    const rod=(a,b,r,m)=>{ const d=new T.Vector3().subVectors(b,a), o=mesh(new T.CylinderGeometry(r,r,d.length(),10),m);
      o.position.copy(a).addScaledVector(d,.5); o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()); return o; };
    rod(D(.01,.015,unit*.045),D(.99,.015,unit*.045),unit*.009,black);
    for(const u of [.04,.35,.65,.96]) rod(D(u,.015),D(u,.015,unit*.045),unit*.007,black);
    // the monitor
    const s0=tall?.16:.27, s1=1-s0, v0=.08, v1=.66;
    patch(s0-.018,v0-.025,s1+.018,v1+.025,black,.006); const grid=new T.PlaneGeometry(1,1,16,16), pt=grid.attributes.position, uv=grid.attributes.uv;
    for(let i=0;i<pt.count;i++){ const q=D(s0+(s1-s0)*uv.getX(i),v1+(v0-v1)*uv.getY(i),.012); pt.setXYZ(i,q.x,q.y,q.z); }
    mesh(grid,scrM);
    // side panels: lamps, knobs, switches
    const lit=["#3fbf8a","#ffb02e","#d8dde0","#ff4a3a"];
    const disc=(u,v,r,h,m)=>{ const o=mesh(new T.CylinderGeometry(r*.85,r,h,14),m); o.position.copy(D(u,v,h/2+.008)); o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),up); return o; };
    const pw=s0-.05;
    for(const [u0,right] of [[.015,false],[s1+.035,true]]){
      patch(u0,.05,u0+pw,.34,panel,.006); patch(u0,.38,u0+pw,.7,panel,.006);
      for(let i=0;i<3;i++){ const u=u0+pw*(.2+i*.3);
        disc(u,.11,unit*.011,unit*.01,flat(lit[right?(i+2)%4:i]));
        for(const v of right?[.2,.29]:[.24]) disc(u,v,unit*.017,unit*.022,black);
      }
      if(right) for(let i=0;i<5;i++) patch(u0+pw*.1,.44+i*.05,u0+pw*.9,.46+i*.05,black,.009);
      else{ rod(D(u0+pw*.35,.43,unit*.03),D(u0+pw*.35,.64,unit*.03),unit*.017,black); for(const v of [.43,.64]) disc(u0+pw*.35,v,unit*.026,unit*.03,black);
        for(const v of [.46,.55]) patch(u0+pw*.66,v,u0+pw*.9,v+.05,key,.012); }
    }
    // keyboard and trackball
    patch(.2,.75,.62,.95,black,.008);
    for(let r=0;r<4;r++) for(let c=0;c<11;c++) patch(.21+c*.037,.765+r*.045,.21+c*.037+.028,.765+r*.045+.03,panel,.016);
    patch(.68,.75,.82,.95,black,.008); disc(.75,.85,unit*.028,unit*.028,panel);
    for(const u of [.695,.785]) for(const v of [.775,.875]) patch(u,v,u+.022,v+.05,key,.014);
    ["#e8d040","#e8e8e8","#d84a3a","#3a7ad8","#3aa860"].forEach((c,i)=>patch(.85+i*.018,.76,.858+i*.018,.93,flat(c),.01));
    // the two head poses: standing back looking ahead, and bent over the monitor
    const mid=D(.5,(v0+v1)/2), w=D(s0,(v0+v1)/2).distanceTo(D(s1,(v0+v1)/2));
    down.pos.copy(mid).addScaledVector(up,w/(2*tw)*1.02);
    const far=D(.5,v0).sub(D(.5,v1)).normalize();
    down.quat.setFromRotationMatrix(new T.Matrix4().lookAt(down.pos,mid,far));
    // screen picture: same shape as the monitor
    pic.width=768; pic.height=Math.max(64,Math.round(768*D(.5,v0).distanceTo(D(.5,v1))/w)); tex.dispose();
  }
  // the monitor shows the live tactical scope
  function screen(src){
    pg.fillStyle="#04120b"; pg.fillRect(0,0,pic.width,pic.height);
    if(src&&src.width&&src.height){ const k=Math.max(pic.width/src.width,pic.height/src.height);
      pg.drawImage(src,(pic.width-src.width*k)/2,(pic.height-src.height*k)/2,src.width*k,src.height*k); }
    tex.needsUpdate=true;
  }
  return {scene,cam,hemi,lamp,view,down,layout,screen};
}
function build(){
  const T=window.THREE; T.ColorManagement.enabled=false;
  const ren=new T.WebGLRenderer({antialias:true,powerPreference:"low-power"});
  ren.outputColorSpace=T.LinearSRGBColorSpace; ren.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
  ren.domElement.style.cssText="position:absolute;inset:0;width:100%;height:100%"; ov.prepend(ren.domElement);
  const scene=new T.Scene(), cam=new T.PerspectiveCamera(60,1,1,9000), rig=new T.Group(), room=makeRoom(T);
  ren.autoClear=false;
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
  // only the tip of the bow shows over the window sill: kept plain so it fits any hull
  for(const k of [-1,1]){ const w=box(6.5,1,.2,light,k*3,7.5,-55); w.rotation.y=-k*.45; }
  box(.15,3,.15,light,0,8.5,-72);
  const EYE=new T.Vector3(0,19,13); // level: standing on the bridge
  const hemi=new T.HemisphereLight(0xffffff,0x202830,1), sun=new T.DirectionalLight(0xffffff,1); scene.add(hemi,sun);
  const size=()=>{ const w=innerWidth,h=innerHeight; ren.setSize(w,h,false); room.layout(w/h);
    for(const c of [cam,room.cam]){ c.aspect=w/h; c.fov=room.view.fov; c.updateProjectionMatrix(); } };
  // move both cameras between the monitor (e=0) and the windows (e=1); the horizon is placed by shifting the lens
  function pose(e){
    room.cam.position.lerpVectors(room.down.pos,room.view.pos,e); room.cam.quaternion.slerpQuaternions(room.down.quat,room.view.quat,e);
    for(const c of [cam,room.cam]){ c.updateProjectionMatrix(); c.projectionMatrix.elements[9]=(2*room.view.hy-1)*e; }
    // the ship rolls with you, so it is the horizon that moves
    cam.position.copy(EYE).applyQuaternion(rig.quaternion).add(rig.position);
    cam.quaternion.copy(rig.quaternion).multiply(room.cam.quaternion);
  }
  const C=new T.Color(), white=new T.Color(1,1,1);
  let t=0;
  let shot=-1;
  function draw(dt,s,e){
    t+=dt; U.time.value=t%1000;
    if(shot<0||t-shot>.5){ shot=t; room.screen(s.scope); }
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
    room.hemi.color.copy(hemi.color).lerp(white,.6); room.hemi.intensity=day?3.2:1.9; room.lamp.color.copy(U.sunCol.value); room.lamp.intensity=day?1.5:.9;
    pose(e); ren.clear(); ren.render(scene,cam); ren.clearDepth(); ren.render(room.scene,room.cam);
  }
  return {ren,draw,size,fresh:()=>{ shot=-1; }};
}
const ease=k=>k*k*(3-2*k);
function loop(){
  let last=performance.now();
  const step=now=>{ raf=requestAnimationFrame(step); if(now-last<32&&lean===(dir>0?1:0)) return; const dt=Math.min(.1,(now-last)/1000); last=now;
    lean=Math.max(0,Math.min(1,lean+dir*dt/.7)); gl.draw(dt,get(),ease(lean)); if(dir<0&&lean===0) close(); };
  gl.size(); gl.fresh(); gl.draw(0,get(),ease(lean)); raf=requestAnimationFrame(step);
}
// back to the console: lean down to the monitor first
function back(){ if(gl&&raf) dir=-1; else close(); }
function start(){
  try{ if(!gl) gl=build(); msg(""); cancelAnimationFrame(raf); loop(); }
  catch(e){ console.warn(e); msg("3D view is not supported on this device"); }
}
function open(getState){
  get=getState; lean=0; dir=1; if(!ov) shell(); ov.style.display="block";
  if(window.THREE) return start();
  if(loading) return; loading=true; msg("LOADING…");
  const s=document.createElement("script"); s.src="three.min.js";
  s.onload=()=>{ loading=false; if(ov.style.display!=="none") start(); };
  s.onerror=()=>{ loading=false; s.remove(); msg("3D view failed to load"); };
  document.head.appendChild(s);
}
function close(){ cancelAnimationFrame(raf); raf=0; if(ov) ov.style.display="none"; }
addEventListener("resize",()=>{ if(gl&&ov.style.display!=="none") gl.size(); });
window.Pov={open,close};
})();
