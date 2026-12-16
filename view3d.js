// External 3D view, opened with ^ on the Bridge. Pixel render at 1:1 scale: 1 unit = 1 m, water is y=0, world +x = east, +z = south, ship models have the bow at +x.
// View3d.init(getState): getState() -> {type, name, x, y (nm), hdg (deg), spd (kn), rate (game speed, 0 = paused), radar, sway, close}
// three.js is loaded on first use; nothing is rendered while the view is closed.
(function(){
"use strict";
let get=null, gl=null, el=null, raf=0;
const LV=[["low",260],["medium",360],["high",540]]; let lv=1;
function dom(){
  el=document.createElement("div"); el.id="v3d"; el.hidden=true;
  el.innerHTML='<style>#v3d{position:fixed;inset:0;z-index:18;background:#1d4668;touch-action:none;font-family:"Roboto Mono",monospace}#v3d[hidden]{display:none}'+
  '#v3d canvas{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated}#v3d svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}'+
  '#v3d .tag{position:absolute;background:#eef2f4;border:2px solid #10181f;border-left:6px solid #2f6fe0;box-shadow:2px 2px 0 #10181f;padding:1px 6px;font-size:12px;font-weight:bold;color:#10181f;white-space:nowrap;pointer-events:none;text-transform:uppercase}#v3d .t2{border-left-color:#ffa51f}#v3d [hidden]{display:none}'+
  '#v3d .v3bar{position:absolute;left:0;right:0;bottom:calc(env(safe-area-inset-bottom) + 8px);display:flex;gap:6px;justify-content:center;flex-wrap:wrap;padding:0 12px}'+
  '#v3d button{font:bold 11px "Roboto Mono",monospace;text-transform:uppercase;background:#eef2f4;color:#10181f;border:2px solid #10181f;border-radius:0;box-shadow:2px 2px 0 #10181f;padding:10px 8px}'+
  '#v3d button.x{position:absolute;right:calc(env(safe-area-inset-right) + 10px);top:calc(env(safe-area-inset-top) + 8px);width:46px;height:42px;padding:0;font-size:20px}'+
  '#v3d .err{position:absolute;top:40%;left:16px;right:16px;text-align:center;color:#eef2f4}</style>'+
  '<canvas></canvas><svg><polyline fill="none" stroke="#2f6fe0" stroke-width="2"/><polyline fill="none" stroke="#ffa51f" stroke-width="2"/></svg>'+
  '<div class="tag t1" hidden></div><div class="tag t2" hidden>RADAR ON</div><div class="err" hidden></div>'+
  '<div class="v3bar"><button data-v="q">Quarter</button><button data-v="s">Side</button><button data-v="t">Top</button><button data-v="b">Bow</button><button class="cam"></button><button class="px"></button></div>'+
  '<button class="x" aria-label="Close">&#10005;</button>';
  document.body.appendChild(el);
  el.querySelector(".x").onclick=close;
}
const fail=m=>{ const e=el.querySelector(".err"); e.hidden=false; e.textContent=m; };
function build(){
const T3=window.THREE, THREE=T3, $=s=>el.querySelector(s), cv=$("canvas");
const R=new THREE.WebGLRenderer({canvas:cv,antialias:false,powerPreference:"low-power"});
R.autoClear=false; R.outputColorSpace=THREE.LinearSRGBColorSpace; THREE.ColorManagement.enabled=false;
const scene=new THREE.Scene();
let ship=null;
const clip=[new THREE.Plane(new THREE.Vector3(0,1,0),0.2)];
const M=c=>new THREE.MeshLambertMaterial({color:c,flatShading:true,clippingPlanes:clip,side:THREE.DoubleSide});
const mastM=new THREE.MeshBasicMaterial({color:0xd6dbde,clippingPlanes:clip,transparent:true,opacity:.8,blending:THREE.NoBlending}), pipeM=M(0x8b807a);
const hullM=M(0x929aa1), deckM=M(0x7b8288), supM=M(0xbcc2c5), darkM=M(0x4a5157), blackM=M(0x22272c), lightM=M(0xe4e8ea);
const lineM=new THREE.LineBasicMaterial({color:0x39434b,clippingPlanes:clip,transparent:true,opacity:.8,blending:THREE.NoBlending}), edgeM=new THREE.LineBasicMaterial({color:0x5b646b,clippingPlanes:clip,transparent:true,opacity:.8,blending:THREE.NoBlending});
function mesh(g,m,x,y,z){ const o=new THREE.Mesh(g,m); o.position.set(x||0,y||0,z||0); o.add(new THREE.LineSegments(new THREE.EdgesGeometry(g,30),edgeM)); ship.add(o); return o; }
const box=(x,y,z,l,h,w,m)=>mesh(new THREE.BoxGeometry(l,h,w),m||supM,x,y+h/2,z); // y = base height
function cyl(x,y,z,r,h,m,r2){ return mesh(new THREE.CylinderGeometry(r2===undefined?r:r2,r,h,8),m||supM,x,y+h/2,z); }
function lines(pts){ const g=new THREE.BufferGeometry().setFromPoints(pts.map(p=>new THREE.Vector3(...p))); ship.add(new THREE.LineSegments(g,lineM)); }
// a block whose top is smaller than its base (sloped sides)
function taper(x,y,z,l,h,w,tl,tw,m){ const g=new THREE.BoxGeometry(l,h,w), p=g.attributes.position; for(let i=0;i<p.count;i++) if(p.getY(i)>0){ p.setX(i,p.getX(i)*tl/l); p.setZ(i,p.getZ(i)*tw/w); } g.computeVertexNormals(); return mesh(g,m||supM,x,y+h/2,z); }
function quad(list,a,b,c,d){ list.push(...a,...b,...c,...a,...c,...d); }
function solid(tris,m){ const g=new THREE.BufferGeometry(); g.setAttribute("position",new THREE.Float32BufferAttribute(tris,3)); g.computeVertexNormals(); return mesh(g,m); }
let spin=null;
function spruance(){
// hull sections: x, half-width at deck, half-width at water, deck height
const S=[[-86,6.8,5.6,4.2],[-66.8,7.6,6.8,4.2],[-62.7,7.8,7,7],[-31,8.4,8,7],[28,8.3,7.7,7.1],[35,7.7,6.6,7.3],[45.6,6.1,4.6,7.7],[56,4.8,3,8.5],[66,3.1,1.5,9.2],[77,1.5,.4,10],[86,.1,.1,10.7]];
const bx=x=>x>=86?76:x>=77?73:x;
{ const side=[], deck=[], boot=[];
  for(let i=0;i<S.length-1;i++){ const [x0,d0,w0,h0]=S[i], [x1,d1,w1,h1]=S[i+1];
    for(const s of [1,-1]){ quad(side,[bx(x0),.7,s*w0],[bx(x1),.7,s*w1],[x1,h1,s*d1],[x0,h0,s*d0]); quad(boot,[bx(x0),-1,s*w0],[bx(x1),-1,s*w1],[bx(x1),.7,s*w1],[bx(x0),.7,s*w0]); }
    quad(deck,[x0,h0,d0],[x1,h1,d1],[x1,h1,-d1],[x0,h0,-d0]); }
  const [x,d,w,h]=S[0]; quad(side,[x,-1,w],[x,h,d],[x,h,-d],[x,-1,-w]);
  solid(side,hullM); solid(deck,deckM); solid(boot,blackM); }
// hull number on both bows, lying on the hull plating
{ const c=document.createElement("canvas"); c.width=256; c.height=96; const g=c.getContext("2d"); g.font="bold 92px sans-serif"; g.textAlign="center"; g.textBaseline="middle"; g.lineWidth=8; g.strokeStyle="#333a40"; g.strokeText("963",128,50); g.fillStyle="#f2f4f5"; g.fillText("963",128,50);
  const tx=new THREE.CanvasTexture(c), m=new THREE.MeshBasicMaterial({map:tx,transparent:true,alphaTest:.5,side:THREE.DoubleSide});
  const hz=(x,y)=>{ let i=0; while(x>S[i+1][0]) i++; const a=S[i], b=S[i+1], t=(x-a[0])/(b[0]-a[0]), d=a[1]+(b[1]-a[1])*t, w=a[2]+(b[2]-a[2])*t, h=a[3]+(b[3]-a[3])*t; return w+(d-w)*(y-.7)/(h-.7)+.15; };
  for(const s of [1,-1]){ const l=s>0?63:74, r=s>0?74:63, P=[], U=[]; // text reads left to right from outside
    const v=[[l,3,0,0],[r,3,1,0],[r,7.2,1,1],[l,7.2,0,1]]; for(const i of [0,1,2,0,2,3]){ const [x,y,u,w]=v[i]; P.push(x,y,s*hz(x,y)); U.push(u,w); }
    const gm=new THREE.BufferGeometry(); gm.setAttribute("position",new THREE.Float32BufferAttribute(P,3)); gm.setAttribute("uv",new THREE.Float32BufferAttribute(U,2)); ship.add(new THREE.Mesh(gm,m)); } }
function gun(x,y,dir){ cyl(x,y,0,3,.7,darkM); taper(x,y+.7,0,5.6,3.8,4.6,3.2,2.8,lightM); box(x+dir*5.8,y+2.6,0,7,.45,.45,darkM); }
function beam(a,b,r,m){ const A=new THREE.Vector3(...a), B=new THREE.Vector3(...b), d=B.clone().sub(A), o=new THREE.Mesh(new THREE.BoxGeometry(r,d.length(),r),m||mastM); o.position.copy(A).addScaledVector(d,.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()); ship.add(o); }
function dome(x,y,z,r){ mesh(new THREE.SphereGeometry(r,8,6),lightM,x,y,z); }
// platform with a light railing
function deckAt(x,y,z,l,w){ box(x,y,z,l,.5,w,supM); const X=l/2, Z=w/2, C=[[X,Z],[X,-Z],[-X,-Z],[-X,Z]]; for(let i=0;i<4;i++){ const a=C[i], b=C[(i+1)%4]; beam([x+a[0],y+1.5,z+a[1]],[x+b[0],y+1.5,z+b[1]],.18); beam([x+a[0],y+.5,z+a[1]],[x+a[0],y+1.5,z+a[1]],.18); } }
// plan outline [x, half-width] kept just inside the deck edge
function prism(o,y0,y1,m){ const t=[]; for(let i=0;i<o.length-1;i++){ const [x0,a]=o[i], [x1,b]=o[i+1];
    for(const s of [1,-1]) quad(t,[x0,y0,s*a],[x1,y0,s*b],[x1,y1,s*b],[x0,y1,s*a]); quad(t,[x0,y1,a],[x1,y1,b],[x1,y1,-b],[x0,y1,-a]); }
  for(const [x,h] of [o[0],o[o.length-1]]) quad(t,[x,y0,h],[x,y1,h],[x,y1,-h],[x,y0,-h]); return solid(t,m); }
// deck-edge outline between two stations, so a block sits exactly on the hull side
function edge(a,b){ const at=x=>{ let i=0; while(x>S[i+1][0]) i++; const p=S[i], q=S[i+1]; return p[1]+(q[1]-p[1])*(x-p[0])/(q[0]-p[0]); }; return [a,...S.map(p=>p[0]).filter(x=>x>a&&x<b),b].map(x=>[x,at(x)+.03]); }
// forward gun and vertical launch cells
gun(53,8.3,1);
box(37.6,7.2,0,8.6,.5,7.8,darkM); for(let i=0;i<8;i++) for(let j=0;j<8;j++) if(i!==4&&j!==4) box(34+i*1.05,7.7,-3.3+j*.95,.75,.12,.65,lightM);
// forward superstructure: flush with the hull sides, no rails; bridge on top
prism(edge(5,33),6.9,13.6,supM);
prism([[14,7],[28,7],[33,6.6]],13.6,14.9,lightM); prism([[26,6.8],[33,6.4]],14.9,17,lightM); prism([[26,6.9],[33.15,6.5]],15.6,16.3,blackM);
box(10,13.6,0,9,2,12,supM);
for(const s of [1,-1]){ for(const x of [9,11.4,13.8]) box(x,10,s*8.45,2,1.5,.2,darkM); box(31.5,17,s*5,2,1,1.6,lightM); }
// midships house (inset, with a side walkway) and the aft block, flush again
box(-5,7,0,20,4.6,12.6,supM); box(-5,11.6,0,8,1.4,9,supM);
prism(edge(-31,-14.5),6.9,13,supM); box(-22,13,0,13,3,13,supM); box(-28,16,3,4,1.6,4,lightM); dome(-26,18.6,-3,1.1); box(-26,16,-3,2,1.6,2,supM);
// flight deck on top of the after deckhouse
prism(edge(-52,-31),6.9,11.3,supM); box(-41.5,11.3,0,20,.12,14,darkM);
box(-41.5,11.45,0,.35,.05,11,lightM); for(const r of [.56,-.56]){ const l=box(-41.5,11.45,0,23,.05,.3,lightM); l.rotation.y=r; }
// funnels: forward one to port, aft one to starboard, six uptakes each
function funnel(x,z,y,h){ box(x,y,z,9,h,8,supM); box(x,y+h,z,9.4,.5,8.4,darkM); for(const dx of [-2.6,0,2.6]) for(const dz of [-2,2]){ cyl(x+dx,y+h+.5,z+dz,.9,1.5,pipeM); cyl(x+dx,y+h+2,z+dz,1,.5,blackM); } }
funnel(12.5,-2.4,13.6,6.4); funnel(-19.5,2.6,16,4);
// boats and launchers amidships
for(const s of [1,-1]){ taper(-12,11.8,s*6.6,6,1.1,2,7.4,2.3,lightM); for(const k of [0,1.6]){ const c=box(3-k*.4,13+k*.35,s*3+k*s,5.6,.9,.9,lightM); c.rotation.y=s*1.15; c.rotation.z=.22; } }
// lattice masts
function lattice(x,y,top,a,b,lean){ const n=4, at=(i,c)=>{ const t=i/n, r=a+(b-a)*t; return [x+lean*t+c[0]*r,y+t*(top-y),c[1]*r]; }, C=[[1,1],[1,-1],[-1,-1],[-1,1]];
  for(let k=0;k<4;k++){ const c=C[k], d=C[(k+1)%4]; beam(at(0,c),at(n,c),.55); for(let i=0;i<n;i++){ beam(at(i,c),at(i+1,d),.26); beam(at(i+1,c),at(i+1,d),.26); } } }
lattice(23.5,13.6,29.5,3.8,1.4,3);                 // forward, taller, raked aft legs
deckAt(28,24.5,0,8,7); dome(31.6,26.6,0,1.7); deckAt(26.5,29.5,0,5.5,7.5); box(27.5,30.6,0,1.6,1.8,1.6,supM); dome(29,31.2,1.6,.8);
deckAt(26.5,34.8,0,3.6,5); beam([26.5,29.5,0],[26.5,39,0],.45); beam([26.5,37,-1.4],[26.5,37,1.4],.22);
lattice(-4,7,29,3.6,1.1,0);                        // aft
deckAt(-5,23,0,7.5,5.5); deckAt(-3,28,0,5,4); dome(-1,30.3,0,.9);
deckAt(-6,34,0,2.4,6); beam([-4,28,0],[-6,34,0],.45); beam([-6,34,0],[-6,39.5,0],.4); deckAt(-6,38,0,1.2,2.6);
spin=new THREE.Group(); spin.position.set(-1.3,32.35,0); ship.add(spin); cyl(-1.3,30.6,0,.25,.8,darkM); // turning air-search antenna
{ const g=new THREE.BoxGeometry(.7,2,5.6), o=new THREE.Mesh(g,darkM); spin.add(o); }
// close-in guns, Sea Sparrow box, after gun on the low stern
function ciws(x,y,z){ cyl(x,y,z,1.1,1.1,darkM); cyl(x,y+1.1,z,1,2.3,lightM,.6); box(x+1.3,y+1.6,z,2,.3,.3,blackM); }
ciws(30,17,-4.6); ciws(-30,16,5);
box(-61.6,7,0,3,1.1,3,darkM); box(-61.6,8.1,0,3.6,2,4.6,lightM); box(-63.5,8.3,0,.3,1.6,3.8,blackM);
gun(-73,4.2,-1);
// rails: open foredeck, quarterdeck and the after deck edges (none along the flush superstructure sides)
function rail(a,b){ const P=new THREE.Vector3(...a), Q=new THREE.Vector3(...b), n=Math.max(1,Math.ceil(P.distanceTo(Q)/3)); lines([[a[0],a[1]+1.1,a[2]],[b[0],b[1]+1.1,b[2]]]); for(let k=0;k<=n;k++){ const p=P.clone().lerp(Q,k/n); lines([[p.x,p.y,p.z],[p.x,p.y+1.1,p.z]]); } }
{ const at=x=>{ let i=0; while(i<S.length-2&&x>S[i+1][0]) i++; const p=S[i], q=S[i+1]; return p[1]+(q[1]-p[1])*(x-p[0])/(q[0]-p[0]); }, hy=x=>{ let i=0; while(x>S[i+1][0]) i++; const p=S[i], q=S[i+1]; return p[3]+(q[3]-p[3])*(x-p[0])/(q[0]-p[0]); };
  for(const [x0,x1] of [[-86,-52],[35,86]]){ const X=[x0,...S.map(p=>p[0]).filter(x=>x>x0&&x<x1),x1]; for(let i=0;i<X.length-1;i++) for(const s of [1,-1]) rail([bx(X[i]),hy(X[i]),s*at(X[i])],[bx(X[i+1]),hy(X[i+1]),s*at(X[i+1])]); }
  rail([-86,4.2,-6.8],[-86,4.2,6.8]);
  for(const s of [1,-1]){ rail([-52,11.3,s*at(-52)],[-31,11.3,s*at(-31)]); rail([-31,13,s*at(-31)],[-14.5,13,s*at(-14.5)]); rail([-28.5,16,s*6.5],[-15.5,16,s*6.5]); }
  rail([-52,11.3,-at(-52)],[-52,11.3,at(-52)]); rail([-31,13,-at(-31)],[-31,13,at(-31)]); }
beam([83,10.5,0],[83,14,0],.22); beam([-85,4.2,0],[-86.5,9,0],.22);
for(const s of [1,-1]) box(79,7,s*1.6,1.6,1.4,.5,blackM);
lines([[26.5,37,0],[-6,38,0],[26.5,29.5,3],[30,17,6],[26.5,29.5,-3],[30,17,-6]]);
}
// stand-in for hulls that have no model yet
function placeholder(){
  const t=[], d=[], P=[[-77,7,5.5,6],[20,8.5,7.5,6],[55,5,3,8],[78,.1,.1,10]];
  for(let i=0;i<P.length-1;i++){ const [x0,d0,w0,h0]=P[i], [x1,d1,w1,h1]=P[i+1];
    for(const s of [1,-1]) quad(t,[x0,-1,s*w0],[x1,-1,s*w1],[x1,h1,s*d1],[x0,h0,s*d0]);
    quad(d,[x0,h0,d0],[x1,h1,d1],[x1,h1,-d1],[x0,h0,-d0]); }
  quad(t,[-77,-1,5.5],[-77,6,7],[-77,6,-7],[-77,-1,-5.5]); solid(t,hullM); solid(d,deckM);
  box(5,6,0,58,7,14,supM); box(20,13,0,18,6,11,lightM); box(-10,13,0,12,6,8,supM);
  cyl(12,19,0,.6,14,darkM); box(50,8,0,6,3,5,lightM);
}
const made={};
function use(type){
  const k=type==="dd963"?"dd963":"other";
  if(!made[k]){ ship=new THREE.Group(); ship.rotation.order="YXZ"; (k==="dd963"?spruance:placeholder)(); made[k]={g:ship,spin}; scene.add(ship); }
  for(const n in made) made[n].g.visible=n===k;
  ship=made[k].g; spin=made[k].spin; return k;
}
scene.add(new THREE.HemisphereLight(0xffffff,0x6d7884,3.0)); const sun=new THREE.DirectionalLight(0xfff6e8,2.0); sun.position.set(.5,.8,.6); scene.add(sun);
R.localClippingEnabled=true;
const cam=new THREE.PerspectiveCamera(32,1,2,60000);
const V={q:[.72,.2,280],s:[Math.PI/2,.07,300],t:[Math.PI/2,1.25,420],b:[.12,.1,270]};
let [az,ev,dist]=V.q, yaw=0, follow=false, preset=V.q;
try{ follow=localStorage.getItem("emcon.cam3d")==="follow"; }catch(e){}
const aim=new THREE.Vector3(0,11,0);
function place(){ const d=dist*Math.max(1,1.45/cam.aspect), a=follow?az-yaw:az; // follow: az is relative to the bow; free: az is a compass angle
  cam.position.set(aim.x+d*Math.cos(ev)*Math.cos(a),aim.y+d*Math.sin(ev),aim.z+d*Math.cos(ev)*Math.sin(a)); cam.lookAt(aim); cam.updateMatrixWorld(); }
const back=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,
 uniforms:{inv:{value:new THREE.Matrix4()},eye:{value:new THREE.Vector3()},t:{value:0},off:{value:new THREE.Vector2()},rot:{value:new THREE.Vector2(1,0)},run:{value:0}},
 vertexShader:"varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,0.,1.); }",
 fragmentShader:`precision highp float; varying vec2 v; uniform mat4 inv; uniform vec3 eye; uniform float t,run; uniform vec2 off,rot;
 float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
 float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
 vec3 rgb(float r,float g,float b){ return vec3(r,g,b)/255.; }
 void main(){
  vec4 w=inv*vec4(v,1.,1.); vec3 d=normalize(w.xyz/w.w-eye);
  if(d.y>-0.0015){ float y=d.y, a=atan(d.z,d.x);
    vec3 c= y<.02?rgb(226.,234.,238.): y<.07?rgb(196.,213.,224.): rgb(160.,189.,211.);
    float cl=n(vec2(a*9.+t*.004,y*55.)); if(y>.085&&cl>.72) c=rgb(143.,161.,177.); if(y<.005) c=rgb(112.,158.,188.);
    gl_FragColor=vec4(c,1.); return; }
  float k=-eye.y/d.y; vec2 p=(eye+d*k).xz;      // metres from own ship, world axes
  vec2 q=p+off;                                 // fixed to the water
  float s=n(q*vec2(.035,.085)+vec2(0.,t*.05))*.65+n(q*vec2(.1,.22)-vec2(t*.06,0.))*.35;
  s=mix(s,.5,smoothstep(700.,2600.,k));
  vec3 c= s<.34?rgb(29.,64.,94.): s<.55?rgb(39.,85.,122.): s<.68?rgb(50.,104.,143.): rgb(74.,127.,164.);
  if(n(q*vec2(.16,.55))>.83&&s>.6&&k<900.) c=rgb(164.,198.,218.);
  c=mix(c,rgb(108.,152.,183.),smoothstep(900.,5000.,k));
  vec2 l=vec2(p.x*rot.x-p.y*rot.y,p.x*rot.y+p.y*rot.x); // ship axes: bow is +x
  float z=abs(l.y), f=n(q*vec2(.3,.3)+t*.6);
  if(run>.02){
    float hw=l.x>30.?8.*clamp((76.-l.x)/46.,0.,1.):8.;
    if(l.x>-84.&&l.x<74.&&z>hw-1.&&z<hw+.4+(1.1+max(0.,62.-l.x)*.025)*run&&f>.38+max(0.,36.-l.x)/400.+(1.-run)*.25) c=rgb(232.,241.,244.);
  }
  gl_FragColor=vec4(c,1.); }`});
// stern wake: points dropped on the water as the ship passes, so it curves through a turn and stays there
const WN=140, WC=[-205,-28,-9,0,9,28,205], wake=[];
const wakeG=new THREE.BufferGeometry(), wAt=(n,k)=>{ const a=new THREE.BufferAttribute(new Float32Array(WN*WC.length*k),k).setUsage(THREE.DynamicDrawUsage); wakeG.setAttribute(n,a); return a; };
const wP=wAt("position",3), wD=wAt("wk",3);
{ const ix=[], C=WC.length; for(let i=0;i<WN-1;i++) for(let j=0;j<C-1;j++){ const a=i*C+j, b=a+C; ix.push(a,b,a+1,a+1,b,b+1); } wakeG.setIndex(ix); }
const wakeM=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,side:THREE.DoubleSide,uniforms:{t:back.uniforms.t,off:back.uniforms.off},
 vertexShader:"attribute vec3 wk; varying vec3 k; varying vec2 p; void main(){ k=wk; p=position.xz; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }",
 fragmentShader:`precision highp float; varying vec3 k; varying vec2 p; uniform float t; uniform vec2 off;
 float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
 float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
 void main(){ float run=k.z; if(run<.02) discard; float u=k.x/run, z=abs(k.y), f=n((p+off)*.3+t*.6);
  if(z<6.+u*.07*run&&f>.3+u/650.) gl_FragColor=vec4(vec3(232.,241.,244.)/255.,1.);
  else if(abs(z-(7.+u*.3*run))<1.6+u*.008&&f>.5+u/900.) gl_FragColor=vec4(vec3(150.,190.,212.)/255.,1.);
  else discard; }`});
const wakeO=new THREE.Mesh(wakeG,wakeM); wakeO.frustumCulled=false;
const sea2=new THREE.Scene(); sea2.add(wakeO);
function stepWake(gdt,run){
  const sx=px-82*Math.cos(yaw), sz=pz+82*Math.sin(yaw);
  for(const q of wake) q.age+=gdt;
  if(!wake.length||Math.hypot(sx-wake[0].x,sz-wake[0].z)>7){ wake.unshift({x:sx,z:sz,run,age:0}); if(wake.length>WN-1) wake.pop(); }
  while(wake.length&&wake[wake.length-1].age>180) wake.pop();
  const L=[{x:sx,z:sz,run,age:0},...wake], C=WC.length; let d=0, nx=Math.sin(yaw), nz=Math.cos(yaw);
  for(let i=0;i<L.length;i++){ const q=L[i], a=L[Math.max(0,i-1)], b=L[Math.min(L.length-1,i+1)];
    if(i) d+=Math.hypot(q.x-a.x,q.z-a.z);
    const tx=a.x-b.x, tz=a.z-b.z, m=Math.hypot(tx,tz); if(i&&m>.5){ nx=-tz/m; nz=tx/m; }
    for(let j=0;j<C;j++){ wP.setXYZ(i*C+j,q.x-px+nx*WC[j],0,q.z-pz+nz*WC[j]); wD.setXYZ(i*C+j,d+q.age*4,WC[j],q.run); } }
  wP.needsUpdate=wD.needsUpdate=true; wakeG.setDrawRange(0,(L.length-1)*(C-1)*6);
}
// bow foam: a pool of small flat streaks lying along the hull, more of it and further aft with speed (alpha .8 = no dark outline)
const SN=420, spray=[], sprayO=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.8,blending:THREE.NoBlending}),SN);
const sC=[0xf0f6f8,0xd7e7ee,0xb3cfdd].map(c=>new THREE.Color(c));
sprayO.frustumCulled=false; sprayO.count=0; sprayO.setColorAt(0,sC[0]); scene.add(sprayO);
const sM=new THREE.Matrix4(), sV=new THREE.Vector3(); let owe=0;
function stepSpray(gdt,kn,bow){
  const run=Math.min(1,Math.max(0,kn-3)/27); owe=Math.min(30,owe+gdt*400*Math.pow(run,.4));
  const c=Math.cos(yaw), n=Math.sin(yaw), r=Math.random;
  for(;owe>=1;owe--){ if(spray.length>=SN) continue;
    const side=r()<.5?-1:1, len=32+run*50, u=Math.pow(r(),1.5), back=u*len, stem=Math.max(0,1-back/14);
    const lx=bow-back, lz=side*(Math.min(8,back*.16)+.3+r()*(.8+run*1.8)), out=side*(.8+r()*2.6)*(.5+run), fw=kn*.514*(.45+r()*.3);
    spray.push({x:px+lx*c+lz*n,z:pz-lx*n+lz*c,y:.25,vx:fw*c+out*n,vz:-fw*n+out*c,vy:(.8+r()*2.2+stem*r()*2.6)*(.85+.15*run),s:(.4+r()*.5)*(.95+.3*run)*(1-.4*u),l:2+r()*2.5,t:sC[r()<.55?0:r()<.7?1:2],a:0}); }
  let k=0;
  for(let i=spray.length-1;i>=0;i--){ const q=spray[i]; q.a+=gdt; q.vy-=9.8*gdt; q.x+=q.vx*gdt; q.y+=q.vy*gdt; q.z+=q.vz*gdt;
    if(q.y<0||q.a>2){ spray.splice(i,1); continue; }
    const z=q.s*(1+q.a); sM.makeRotationY(yaw).scale(sV.set(z*q.l,z*.5,z*.85)).setPosition(q.x-px,q.y,q.z-pz); sprayO.setMatrixAt(k,sM); sprayO.setColorAt(k++,q.t); }
  sprayO.count=k; sprayO.instanceMatrix.needsUpdate=sprayO.instanceColor.needsUpdate=true;
}
const full=new THREE.PlaneGeometry(2,2), flat=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
const bg=new THREE.Scene(); bg.add(new THREE.Mesh(full,back));
const rt=new THREE.WebGLRenderTarget(4,4,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
const comp=new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,uniforms:{m:{value:rt.texture},px:{value:new THREE.Vector2()}},
 vertexShader:"varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }",
 fragmentShader:"precision highp float; varying vec2 v; uniform sampler2D m; uniform vec2 px; void main(){ vec4 c=texture2D(m,v); if(c.a>.5){ gl_FragColor=vec4(floor(c.rgb*24.+.5)/24.,1.); return; } float a=max(max(texture2D(m,v+vec2(px.x,0.)).a,texture2D(m,v-vec2(px.x,0.)).a),max(texture2D(m,v+vec2(0.,px.y)).a,texture2D(m,v-vec2(0.,px.y)).a)); if(a<.9) discard; gl_FragColor=vec4(.07,.1,.13,1.); }"});
const top=new THREE.Scene(); top.add(new THREE.Mesh(full,comp));
let W=1,H=1;
function size(){ const r=el.getBoundingClientRect(); if(!r.width||!r.height) return; W=r.width; H=r.height; const short=Math.min(LV[lv][1],Math.min(W,H)*(window.devicePixelRatio||1)), k=short/Math.min(W,H);
  const w=Math.round(W*k), h=Math.round(H*k); R.setSize(w,h,false); rt.setSize(w,h); comp.uniforms.px.value.set(1/w,1/h); cam.aspect=W/H; cam.updateProjectionMatrix();
  $(".px").textContent="Pixels: "+LV[lv][0]; }
const ro=new ResizeObserver(size); ro.observe(el);
const lines2=el.querySelectorAll("polyline");
function tag(e,line,pt,dx,dy,on){ e.hidden=!on; line.style.display=on?"":"none"; if(!on) return;
  const p=ship.localToWorld(new THREE.Vector3(...pt)).project(cam), x=(p.x+1)/2*W, y=(1-p.y)/2*H;
  const w=e.offsetWidth, h=e.offsetHeight, lx=Math.max(8,Math.min(W-w-64,x+dx-w)), ly=Math.max(8,Math.min(H-h-60,y+dy));
  e.style.left=lx+"px"; e.style.top=ly+"px"; const left=x<lx+w/2, ex=left?lx:lx+w; line.setAttribute("points",ex+","+(ly+h/2)+" "+(ex+(left?-12:12))+","+(ly+h/2)+" "+x+","+y); }
const still=matchMedia("(prefers-reduced-motion: reduce)").matches;
let T=0, px=null, pz=0, hd=0, sp0=0, heel=0;
function draw(dt,s){
  const kind=use(s.type); if(!still) T+=dt;
  // position and heading run on locally between sim updates and ease toward the sim's values
  const tx=s.x*1852, tz=-s.y*1852;
  if(px===null||Math.hypot(tx-px,tz-pz)>600){ wake.length=spray.length=0; px=tx; pz=tz; hd=s.hdg; sp0=s.spd; heel=0; }
  const dh=(((s.hdg-hd)%360+540)%360-180)*Math.min(1,dt*4); hd+=dh; sp0+=(s.spd-sp0)*Math.min(1,dt*3);
  const v=sp0*.514444*s.rate*dt, r0=hd*Math.PI/180;
  px+=Math.sin(r0)*v; pz-=Math.cos(r0)*v; const e=Math.min(1,dt*.5); px+=(tx-px)*e; pz+=(tz-pz)*e;
  // turning tilt: the ship leans out of the turn (right turn = lean to port), more at speed
  const lean=s.rate&&dt?Math.max(-.14,Math.min(.14,-dh/(dt*s.rate)*Math.abs(sp0)*.0018)):0; heel+=(lean-heel)*Math.min(1,dt*1.5);
  yaw=(90-hd)*Math.PI/180;
  if(preset){ az=follow?preset[0]:preset[0]-yaw; preset=null; }
  const sw=s.sway&&!still?1:0; ship.rotation.set(heel+Math.sin(T*.8)*.022*sw,yaw,Math.sin(T*.55)*.006*sw);
  if(spin&&s.radar) spin.rotation.y+=dt*1.6;
  const gdt=dt*Math.min(s.rate,4);
  stepWake(dt*s.rate,Math.min(1,Math.max(0,sp0)/30)); stepSpray(gdt,sp0,kind==="dd963"?77:73);
  place(); ship.updateMatrixWorld();
  const U=back.uniforms, wrap=x=>((x%20000)+20000)%20000;
  U.t.value=T%3600; U.off.value.set(wrap(px),wrap(pz)); U.rot.value.set(Math.cos(yaw),Math.sin(yaw));
  U.run.value=Math.min(1,Math.abs(s.spd)/30);
  U.eye.value.copy(cam.position); U.inv.value.multiplyMatrices(cam.matrixWorld,cam.projectionMatrixInverse);
  R.setRenderTarget(rt); R.setClearColor(0,0); R.clear(); R.render(scene,cam);
  R.setRenderTarget(null); R.clear(); R.render(bg,flat); R.render(sea2,cam); R.render(top,flat);
  const sp=kind==="dd963", t1=$(".t1"); if(t1.textContent!==s.name) t1.textContent=s.name;
  tag(t1,lines2[0],sp?[26.5,39,0]:[12,33,0],-70,-30,true); tag($(".t2"),lines2[1],sp?[-6,39.5,0]:[-10,19,0],170,-30,s.radar);
}
const P=new Map(); let gap=0;
const clampD=d=>Math.max(150,Math.min(3000,d));
cv.onpointerdown=e=>{ cv.setPointerCapture(e.pointerId); P.set(e.pointerId,[e.clientX,e.clientY]); gap=0; };
cv.onpointermove=e=>{ const o=P.get(e.pointerId); if(!o) return; const dx=e.clientX-o[0], dy=e.clientY-o[1]; P.set(e.pointerId,[e.clientX,e.clientY]);
  if(P.size===1){ az+=dx*.008; ev=Math.max(.03,Math.min(1.45,ev+dy*.005)); }
  else { const [a,b]=[...P.values()], g=Math.hypot(a[0]-b[0],a[1]-b[1]); if(gap&&g) dist=clampD(dist*gap/g); gap=g; } };
cv.onpointerup=cv.onpointercancel=e=>{ P.delete(e.pointerId); gap=0; };
cv.onwheel=e=>{ e.preventDefault(); dist=clampD(dist*(1+e.deltaY*.001)); };
el.querySelectorAll("[data-v]").forEach(b=>b.onclick=()=>{ preset=V[b.dataset.v]; [az,ev,dist]=preset; if(!follow) az-=yaw; });
const camUi=()=>{ $(".cam").textContent="Cam: "+(follow?"follow":"free"); };
$(".cam").onclick=()=>{ az+=follow?-yaw:yaw; follow=!follow; try{ localStorage.setItem("emcon.cam3d",follow?"follow":"free"); }catch(e){} camUi(); }; camUi();
$(".px").onclick=()=>{ lv=(lv+1)%3; size(); };
return {draw,size,dispose(){ ro.disconnect(); R.dispose(); R.forceContextLoss(); }};
}
let last=0;
function frame(ms){
  raf=requestAnimationFrame(frame); if(ms-last<11) return; /* 60 fps (90 on a 90 Hz screen) */ const dt=Math.min(.1,(ms-last)/1000); last=ms;
  const s=get(); if(s.close) return close();
  if(!gl){ if(!window.THREE) return; try{ gl=build(); gl.size(); }catch(e){ console.warn(e); cancelAnimationFrame(raf); raf=0; return fail("This device could not start 3D graphics."); } }
  gl.draw(dt,s);
}
function open(){
  if(!el) dom(); if(raf) return; el.hidden=false; el.querySelector(".err").hidden=true;
  if(!window.THREE&&!document.getElementById("threeJs")){ const e=document.createElement("script"); e.id="threeJs"; e.src="three.min.js"; e.onerror=()=>{ e.remove(); cancelAnimationFrame(raf); raf=0; fail("The 3D library did not load."); }; document.head.appendChild(e); }
  raf=requestAnimationFrame(frame);
}
function close(){ cancelAnimationFrame(raf); raf=0;
  if(gl){ gl.dispose(); gl=null; } // give the WebGL context and its memory back while the 2D screens are up
  if(el){ el.remove(); el=null; } }
window.View3d={init(f){ get=f; }, open, close, isOpen:()=>!!raf};
})();
