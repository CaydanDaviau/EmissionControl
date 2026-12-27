// External 3D view, opened with ^ on any station (also a destroyed one). Pixel render at 1:1 scale: 1 unit = 1 m, water is y=0, world +x = east, +z = south, ship models have the bow at +x.
// View3d.init(getState): getState() -> {type, name, x, y (nm), hdg (deg), spd (kn), rate (game speed, 0 = paused), radar, sway, land, close, plus the event fields read by stepFx}
// three.js is loaded on first use; nothing is rendered while the view is closed.
(function(){
"use strict";
let get=null, gl=null, el=null, raf=0;
const LV=[["low",400],["medium",540],["high",900]]; let lv=1; try{ const q=localStorage.getItem("emcon.pix"); if(q==="0"||q==="1"||q==="2") lv=+q; }catch(e){}
function dom(){
  el=document.createElement("div"); el.id="v3d"; el.hidden=true;
  el.innerHTML='<style>#v3d{position:fixed;inset:0;z-index:18;background:#1d4668;touch-action:none;font-family:"Roboto Mono",monospace}#v3d[hidden]{display:none}'+
  '#v3d canvas{position:absolute;inset:0;width:100%;height:100%;}#v3d svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}'+
  '#v3d .tag{position:absolute;background:#eef2f4;border:2px solid #10181f;border-left:6px solid #2f6fe0;box-shadow:2px 2px 0 #10181f;padding:1px 6px;font-size:12px;font-weight:bold;color:#10181f;white-space:nowrap;pointer-events:none;text-transform:uppercase}#v3d .t2{border-left-color:#ffa51f}#v3d [hidden]{display:none}'+
  '#v3d .v3bar{position:absolute;left:auto;right:calc(50% + 66px);bottom:calc(env(safe-area-inset-bottom) + 10px);display:flex;gap:6px;justify-content:flex-end;flex-wrap:nowrap;padding:0}'+
  '#v3d button{font:bold 11px "Roboto Mono",monospace;text-transform:uppercase;color:#fff;border-radius:50%;padding:0;min-width:44px;height:44px;text-shadow:0 1px 3px #000}'+
  '#v3d .v3cam{position:absolute;right:calc(env(safe-area-inset-right) + 10px);top:calc(env(safe-area-inset-top) + 56px);display:flex;gap:6px}#v3d .v3cam button{width:40px;height:40px;min-width:0;display:flex;align-items:center;justify-content:center}#v3d .v3cam svg{z-index:1;position:static;width:22px;height:22px;inset:auto}'+
  '#v3d button.x{position:absolute;right:calc(env(safe-area-inset-right) + 10px);top:calc(env(safe-area-inset-top) + 8px);width:46px;height:42px;padding:0;font-size:20px}'+
  '#v3d .v3look{position:absolute;left:calc(env(safe-area-inset-left) + 10px);right:66px;top:calc(env(safe-area-inset-top) + 8px);display:flex;gap:6px}#v3d .v3look .who{min-width:0;min-height:42px}#v3d .v3look .prev,#v3d .v3look .next{width:42px;font-size:16px}'+
  '#v3d.menu{pointer-events:none}#v3d.menu .v3look,#v3d.menu .v3cam,#v3d.menu .v3bar,#v3d.menu button.x,#v3d.menu .tag{display:none!important}'+
  '#v3d .err{position:absolute;top:40%;left:16px;right:16px;text-align:center;color:#eef2f4}</style>'+
  '<canvas></canvas><svg><polyline fill="none" stroke="#2f6fe0" stroke-width="2"/><polyline fill="none" stroke="#ffa51f" stroke-width="2"/></svg>'+
  '<div class="tag t1" hidden></div><div class="tag t2" hidden>RADAR ON</div><div class="err" hidden></div>'+
  '<div class="v3look"><button class="prev" aria-label="Previous contact">&#9664;</button><button class="who">Own ship</button><button class="next" aria-label="Next contact">&#9654;</button></div>'+
  '<div class="v3bar"><button class="hc" hidden></button><button class="ld" hidden></button></div><div class="v3cam"><button class="cam" aria-label="Camera: free / follow"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"><path d="M3 8h4l1.5-2.5h7L17 8h4v11H3z"/><circle cx="12" cy="13" r="3.6"/></svg></button></div>'+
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
// ship shading added to every ship material: dark boot stripe at the waterline, darker toward the sea, a sun-side highlight with warm sun / cool shade, and a sky-vs-sea term (faces turned down are darker)
const SUNW={value:new THREE.Vector3(.5,.8,.6).normalize()};
// weathered paint: one tileable map (soft mottling, fine grain, faint streaks), grey 50% = no change; seeded, built once; mapped on the hull by object-space position (triplanar), 5 m per tile
const SHIPTEX=(()=>{ const N=512, c=document.createElement("canvas"); c.width=c.height=N; const x=c.getContext("2d"); let sd=777; const r=()=>(sd=(sd*1664525+1013904223)>>>0)/4294967296;
  x.fillStyle="#808080"; x.fillRect(0,0,N,N);
  const wrap=f=>{ for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++){ x.save(); x.translate(i*N,j*N); f(); x.restore(); } };
  for(let k=0;k<90;k++){ const px=r()*N, py=r()*N, rd=30+r()*90, v=r()<.5?255:0, a=.03+r()*.04; wrap(()=>{ const g=x.createRadialGradient(px,py,0,px,py,rd); g.addColorStop(0,"rgba("+v+","+v+","+v+","+a+")"); g.addColorStop(1,"rgba("+v+","+v+","+v+",0)"); x.fillStyle=g; x.fillRect(px-rd,py-rd,rd*2,rd*2); }); }
  const im=x.getImageData(0,0,N,N), d=im.data; for(let i=0;i<d.length;i+=4){ const n=(r()-.5)*16; d[i]+=n; d[i+1]+=n; d[i+2]+=n; } x.putImageData(im,0,0);
  x.lineCap="round"; // faint water / rust streaks, mostly vertical
  for(let k=0;k<70;k++){ const px=r()*N, py=r()*N, len=60+r()*220, w=1.5+r()*4, a=.04+r()*.07, dk=r()<.8;
    wrap(()=>{ x.strokeStyle=dk?"rgba(0,0,0,"+a+")":"rgba(255,255,255,"+a*.7+")"; x.lineWidth=w; x.beginPath(); x.moveTo(px,py); x.lineTo(px+(r()-.5)*6,py+len); x.stroke(); }); }
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=4; t.needsUpdate=true; return t; })();
// ambient occlusion baked offline (tools/bake-ao.py, ao-*.js); only one hull is drawn at a time, so one shared slot
const AOU={value:null}, aoMaps={};
function baked(root,k){ const d=window.AO&&window.AO[k]; if(!d) return; const list=[]; root.traverse(o=>{ if(o.isMesh&&o.material&&o.material.userData.ship) list.push(o); });
  const n=o=>(o.geometry.index||o.geometry.attributes.position).count/3;
  if(list.length!==d.counts.length||list.some((o,i)=>n(o)!==d.counts[i])){ console.warn("AO bake is out of date for "+k); return; }
  const b=atob(d.uv), u=new Uint16Array(Uint8Array.from(b,c=>c.charCodeAt(0)).buffer); let at=0;
  for(const o of list){ let g=o.geometry; g=o.geometry=g.index?g.toNonIndexed():g.clone(); const len=g.attributes.position.count*2; g.setAttribute("aouv",new THREE.BufferAttribute(u.slice(at,at+len),2,true)); at+=len; }
  const t=aoMaps[k]=new THREE.TextureLoader().load(d.png); t.flipY=false; }
function shade(sh){ sh.uniforms.sunW=SUNW; sh.uniforms.aoTex=AOU; sh.uniforms.shipTex={value:SHIPTEX};
  sh.vertexShader=sh.vertexShader.replace("void main() {","varying float vWY;\nattribute vec2 aouv;\nvarying vec2 vAo;\nattribute float bk;\nvarying float vBk;\nvarying vec3 vLP;\nvoid main() {").replace("#include <begin_vertex>","#include <begin_vertex>\nvAo=aouv; vWY=(modelMatrix*vec4(transformed,1.)).y; vBk=bk; vLP=transformed;");
  sh.fragmentShader=sh.fragmentShader.replace("void main() {","varying float vWY;\nvarying vec2 vAo;\nuniform sampler2D aoTex;\nvarying float vBk;\nvarying vec3 vLP;\nuniform sampler2D shipTex;\nuniform vec3 sunW;\nvoid main() {").replace("#include <shadowmap_pars_fragment>","#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>").replace("#include <opaque_fragment>",`
  { vec3 Lv=normalize((viewMatrix*vec4(sunW,0.)).xyz), Uv=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz), Vv=normalize(vViewPosition);
    float lit=getShadowMask(), sd=max(dot(normal,Lv),0.), up=dot(normal,Uv)*.5+.5, nv=clamp(dot(normal,Vv),0.,1.);
    // own lighting: sky ambient + sun, more contrast between lit and shaded faces than the scene lights give; metal sheen (sun highlight, sky at grazing angles) on light paint only, dark decks stay matte
    float lum=dot(diffuseColor.rgb,vec3(.333));
    if(abs(lum-.218)<.02&&vBk>-1.5){ diffuseColor.rgb=vec3(.435,.459,.482); lum=.459; } // only real decks are dark: roofs the models paint deck grey get hull paint
    outgoingLight=diffuseColor.rgb*(mix(.45,.72,up)*vec3(.93,.99,1.08)*(.9+.1*smoothstep(1.,22.,vWY))+1.35*sd*lit*vec3(1.12,1.,.82)); // warm sun, cool shade, cast shadows
    outgoingLight*=1.-.1*smoothstep(.85,.97,up)*(1.-smoothstep(.65,.8,lum)); // decks and flat tops a step darker than the walls
    // cheap analytic environment: reflection vector looks up a sky gradient above the horizon and dark sea below; paint is semi-gloss, so reflectance grows at grazing angles, tinted by the paint colour; dark decks stay mostly matte
    vec3 Rv=reflect(-Vv,normal); float ry=dot(Rv,Uv);
    vec3 env=mix(vec3(.20,.29,.35),mix(vec3(.82,.88,.93),vec3(.42,.58,.78),smoothstep(.0,.9,ry)),smoothstep(-.12,.1,ry));
    float gl=smoothstep(.1,.34,lum), rf=(.08+.40*pow(1.-nv,3.))*(.35+.65*gl)*(1.-.85*smoothstep(.72,.95,up));
    env=mix(env,vec3(dot(env,vec3(.333))),.65);
    outgoingLight=mix(outgoingLight,env*(.3+diffuseColor.rgb*1.1)*(.55+.9*sd*.5+.35),rf*.85*(1.-.8*smoothstep(.6,.8,lum)));
    vec3 Gn=normalize(normal+Uv*.3*(1.-abs(dot(normal,Uv)))); float nh=max(dot(Gn,normalize(Lv+Vv)),0.), sp=(pow(nh,30.)*.4+pow(nh,4.)*.22)*(.45+.55*gl);
    outgoingLight+=vec3(1.,.93,.78)*(sp*.8+pow(1.-nv,3.)*sd*.15+(.07+.14*sd)*(1.-smoothstep(3.,13.,vWY)))*(1.-.8*smoothstep(.6,.8,lum))*(1.-smoothstep(.85,.97,up));
    vec3 an=pow(abs(normalize(cross(dFdx(vLP),dFdy(vLP)))),vec3(4.)); an/=an.x+an.y+an.z;
    float tx=texture2D(shipTex,vLP.zy*.2).r*an.x+texture2D(shipTex,vLP.xz*.2).r*an.y+texture2D(shipTex,vLP.xy*.2).r*an.z;
    // weathered steel, no plate grid: cloudy blotches, fine grain and faint run-off streaks. Hull and superstructure walls only (not decks, white parts or the masts above 22 m)
    { float side=(1.-smoothstep(.75,.9,abs(dot(normal,Uv))))*(1.-smoothstep(.65,.8,lum))*(1.-smoothstep(21.5,22.5,vWY)), u=an.x>an.z?vLP.z:vLP.x, y=vLP.y;
      vec2 q=vec2(u,y);
      float big=texture2D(shipTex,q*.045+.31).r-.5, mid=texture2D(shipTex,q.yx*.13+.67).r-.5, fine=texture2D(shipTex,q*.55).r-.5, run=texture2D(shipTex,vec2(u*.3,y*.045)).r-.5;
      vec3 over=max(outgoingLight-.68,0.); outgoingLight=mix(outgoingLight,min(outgoingLight,vec3(.68))+over/(1.+over*2.6),side);
      outgoingLight*=1.+side*(big*1.25+mid*1.0+fine*.75+min(run,0.)*.9);
    }
    // non-skid deck: matte charcoal with coarse grit, worn blotches, fore-and-aft scuffs and faint strip joints (flat tops only, white parts keep their paint)
    { float deck=step(vBk,-1.5)*smoothstep(.85,.97,up);
      float grit=texture2D(shipTex,vLP.xz*.9).r-.5, wear=texture2D(shipTex,vLP.xz*.06+.43).r-.5;
      vec3 dk=vec3(.245,.245,.248)*(.85+.6*sd*lit)*(1.+grit*1.3+wear*1.1);
      outgoingLight=mix(outgoingLight,dk,deck); }
    if(vAo.x+vAo.y>0.) outgoingLight*=mix(1.,texture2D(aoTex,vAo).r,.7);
    outgoingLight=mix(vec3(.07,.08,.09),outgoingLight,smoothstep(1.05,1.25,vWY)); outgoingLight=mix(vec3(.33,.07,.06),outgoingLight,smoothstep(.3,.45,vWY)); }
  #include <opaque_fragment>`); }
const M=c=>{ const m=new THREE.MeshLambertMaterial({color:c,flatShading:true,clippingPlanes:clip,side:THREE.DoubleSide}); m.onBeforeCompile=shade; m.userData.ship=true; return m; };
const mastM=new THREE.MeshBasicMaterial({color:0x6e767d,clippingPlanes:clip,transparent:true,opacity:.8,blending:THREE.NoBlending}), pipeM=M(0x7a7f84);
const hullM=M(0x6f757b), deckM=M(0x34383b), supM=M(0x6f757b), darkM=M(0x4a5157), blackM=M(0x22272c), lightM=M(0xe4e8ea);
const lineM=new THREE.LineBasicMaterial({color:0x39434b,clippingPlanes:clip,transparent:true,opacity:.8,blending:THREE.NoBlending}), edgeM=new THREE.LineBasicMaterial({visible:false,clippingPlanes:clip,transparent:true,opacity:.8,blending:THREE.NoBlending});
function mesh(g,m,x,y,z){ const o=new THREE.Mesh(g,m); o.position.set(x||0,y||0,z||0); ship.add(o); return o; }
const box=(x,y,z,l,h,w,m)=>mesh(new THREE.BoxGeometry(l,h,w),m||supM,x,y+h/2,z); // y = base height
function cyl(x,y,z,r,h,m,r2){ return mesh(new THREE.CylinderGeometry(r2===undefined?r:r2,r,h,8),m||supM,x,y+h/2,z); }
function lines(pts){ const g=new THREE.BufferGeometry().setFromPoints(pts.map(p=>new THREE.Vector3(...p))); ship.add(new THREE.LineSegments(g,lineM)); }
// a block whose top is smaller than its base (sloped sides)
function taper(x,y,z,l,h,w,tl,tw,m){ const g=new THREE.BoxGeometry(l,h,w), p=g.attributes.position; for(let i=0;i<p.count;i++) if(p.getY(i)>0){ p.setX(i,p.getX(i)*tl/l); p.setZ(i,p.getZ(i)*tw/w); } g.computeVertexNormals(); return mesh(g,m||supM,x,y+h/2,z); }
function quad(list,a,b,c,d){ list.push(...a,...b,...c,...a,...c,...d); }
function solid(tris,m){ const g=new THREE.BufferGeometry(); g.setAttribute("position",new THREE.Float32BufferAttribute(tris,3)); g.computeVertexNormals(); return mesh(g,m); }
let spin=null, aft=null;
// shared Mk 45 gun (faceted shield + barrel), used by every hull with one; x, y in metres on the deck, dir -1 = faces aft. Its turret is driven by s.guns[i], in build order.
function mk45(x,y,dir){
 const g=new THREE.Group(); g.position.set(x,y,0); if(dir<0) g.rotation.y=Math.PI; ship.add(g); let P=g;
 const mesh=(geo,m,edges=true)=>{ const o=new THREE.Mesh(geo,m); if(edges) o.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo,30),edgeM)); P.add(o); return o; };
 const solid=(t,m)=>{ const q=new THREE.BufferGeometry(); q.setAttribute("position",new THREE.Float32BufferAttribute(t,3)); q.computeVertexNormals(); return mesh(q,m); };
 let o=mesh(new THREE.CylinderGeometry(2,2.2,.55,12),supM); o.position.y=.275;
 // sections back to front: [x bottom, x top, half-width bottom, half-width shoulder, half-width top, height]
 const C=[[-2.3,-2.2,1.55,1.6,1.2,2.75],[.5,.3,1.65,1.7,1.15,2.95],[2.35,1.55,.95,.95,.6,2.6]];
 const ring=([xb,xt,a,m,c,h])=>{const xm=xb+(xt-xb)*.55;return [[xb,.55,a],[xm,.55+h*.55,m],[xt,.55+h,c],[xt,.55+h,-c],[xm,.55+h*.55,-m],[xb,.55,-a]]};
 const t=[],R=C.map(ring);
 for(let i=0;i<R.length-1;i++) for(let k=0;k<6;k++) quad(t,R[i][k],R[i][(k+1)%6],R[i+1][(k+1)%6],R[i+1][k]);
 for(const r of [R[0],R[R.length-1]]) for(let k=1;k<5;k++) t.push(...r[0],...r[k],...r[k+1]);
 solid(t,supM);
 const el=new THREE.Group(); el.position.set(1.5,2.15,0); el.rotation.z=.12; g.add(el); P=el; const mz=new THREE.Object3D(); mz.position.set(8,0,0); el.add(mz); (ship.userData.tur||(ship.userData.tur=[])).push({g,el,mz});
 o=mesh(new THREE.BoxGeometry(1.3,1.35,.6),blackM,false); o.position.set(.15,0,0);
 const tube=(r0,r1,l,x0,m)=>{const q=mesh(new THREE.CylinderGeometry(r1,r0,l,8),m,false);q.rotation.z=-Math.PI/2;q.position.x=x0+l/2};
 tube(.21,.19,2,.5,darkM); tube(.16,.11,5.3,2.5,darkM); tube(.14,.14,.35,7.8,blackM);
}
function spruance(){
// traced from a side + top drawing: x,y below are side-view pixels, half-widths and z are top-view pixels; X, Y, W turn them into metres
let P=ship;
function mesh(g,m,edges=true){ const o=new THREE.Mesh(g,m); if(edges) o.add(new THREE.LineSegments(new THREE.EdgesGeometry(g,30),edgeM)); P.add(o); return o; }
function solid(t,m){ const g=new THREE.BufferGeometry(); g.setAttribute("position",new THREE.Float32BufferAttribute(t,3)); g.computeVertexNormals(); return mesh(g,m); }
function quad(l,a,b,c,d){l.push(...a,...b,...c,...a,...c,...d)}
// x, y in side-view pixels; half-widths and z in top-view pixels
const X=p=>(p-28.5)/9.694-85.85, Y=p=>(405-p)/9.694, W=p=>p/9.58;
const H=[[28.5,358,65,55],[150,359,71,64],[212,360,75,70],[240,354,76,72],[262,343,77,73],[280,333,78,74],[400,333,81,78],[560,333,81,79],[900,333,81,78],[1100,333,80,73],[1197,334,74,61],[1290,328,67,48],[1389,322,55,34],[1500,316,38,18],[1602,311,19,2],[1693,308,1,.5]];
const bow=p=>Math.min(p,1602);
{const side=[],deck=[],boot=[];
 for(let i=0;i<H.length-1;i++){const a=H[i],b=H[i+1], f=(h,y,s)=>{const k=y/Y(h[1]), x0=X(bow(h[0])); return [x0+(X(h[0])-x0)*k,y,s*W(h[3]+(h[2]-h[3])*k)]};
  for(const s of [1,-1]){quad(side,f(a,.7,s),f(b,.7,s),f(b,Y(b[1]),s),f(a,Y(a[1]),s));quad(boot,f(a,-1,s),f(b,-1,s),f(b,.7,s),f(a,.7,s));}
  quad(deck,[X(a[0]),Y(a[1]),W(a[2])],[X(b[0]),Y(b[1]),W(b[2])],[X(b[0]),Y(b[1]),-W(b[2])],[X(a[0]),Y(a[1]),-W(a[2])]);}
 const a=H[0];quad(side,[X(a[0]),-1,W(a[3])],[X(a[0]),Y(a[1]),W(a[2])],[X(a[0]),Y(a[1]),-W(a[2])],[X(a[0]),-1,-W(a[3])]);
 solid(side,hullM);solid(deck,deckM);solid(boot,blackM);}
function prism(o,y0,y1,m=supM,lean=0,open=-1){const t=[];for(let i=0;i<o.length-1;i++){const [p,a]=o[i],[q,b]=o[i+1],x0=X(p),x1=X(q);
 for(const s of [1,-1])quad(t,[x0,Y(y0),s*W(a)],[x1,Y(y0),s*W(b)],[x1,Y(y1),s*W(b)],[x0,Y(y1),s*W(a)]);if(i!==open)quad(t,[x0,Y(y1),W(a)],[x1,Y(y1),W(b)],[x1,Y(y1),-W(b)],[x0,Y(y1),-W(a)]);}
 for(const [p,h] of [o[0],o[o.length-1]])quad(t,[X(p),Y(y0),W(h)],[X(p),Y(y1),W(h)],[X(p),Y(y1),-W(h)],[X(p),Y(y0),-W(h)]);if(lean){const fx=X(o[o.length-1][0]);for(let i=0;i<t.length;i+=3)if(Math.abs(t[i]-fx)<1e-6&&Math.abs(t[i+1]-Y(y0))<1e-6)t[i]+=(Y(y1)-Y(y0))*Math.tan(lean*Math.PI/180);}
return solid(t,m);}
function box(x0,x1,y0,y1,z0,z1,m=supM,inset=0){const g=new THREE.BoxGeometry(X(x1)-X(x0),Y(y1)-Y(y0),W(z1-z0)),p=g.attributes.position;
 for(let i=0;i<p.count;i++)if(p.getY(i)>0&&inset){p.setX(i,p.getX(i)*(1-inset));p.setZ(i,p.getZ(i)*(1-inset));}
 g.computeVertexNormals(); const o=mesh(g,m);o.position.set((X(x0)+X(x1))/2,(Y(y0)+Y(y1))/2,W((z0+z1)/2));return o;}
function cyl(x,yb,yt,z,r,m=supM,rt=r,n=10){const h=Y(yt)-Y(yb),o=mesh(new THREE.CylinderGeometry(rt/9.6,r/9.6,h,n),m);o.position.set(X(x),Y(yb)+h/2,W(z));return o;}
function ball(x,y,z,r,m=lightM){const o=mesh(new THREE.SphereGeometry(r/9.6,10,7),m,false);o.position.set(X(x),Y(y),W(z));return o;}
function beam(a,b,r=.28,m=mastM){const A=new THREE.Vector3(X(a[0]),Y(a[1]),W(a[2])),B=new THREE.Vector3(X(b[0]),Y(b[1]),W(b[2])),d=B.clone().sub(A),o=new THREE.Mesh(new THREE.BoxGeometry(r,d.length(),r),m);o.position.copy(A).addScaledVector(d,.5);o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());P.add(o);}
function lines(pts){const g=new THREE.BufferGeometry().setFromPoints(pts);P.add(new THREE.LineSegments(g,lineM));}
function rail(a,b){const A=new THREE.Vector3(X(a[0]),Y(a[1]),W(a[2])),B=new THREE.Vector3(X(b[0]),Y(b[1]),W(b[2])),n=Math.max(1,Math.ceil(A.distanceTo(B)/3)),u=new THREE.Vector3(0,1.1,0),L=[A.clone().add(u),B.clone().add(u)];for(let k=0;k<=n;k++){const p=A.clone().lerp(B,k/n);L.push(p,p.clone().add(u));}lines(L);}
function plat(x0,x1,y,hw,zc=0){box(x0,x1,y+4,y,zc-hw,zc+hw);for(const s of [-1,1])rail([x0,y,zc+s*hw],[x1,y,zc+s*hw]);rail([x0,y,zc-hw],[x0,y,zc+hw]);rail([x1,y,zc-hw],[x1,y,zc+hw]);}
// superstructure
prism([[210,25],[232,42],[275,75],[280,75.2],[365,78]],360,333,supM,0,3); // no top where the hull deck already is
prism([[365,78],[575,80]],333,305);
prism([[575,81],[716,81]],333,247);
box(631,711,247,207,12,72,supM,.08);
box(585,630,247,232,-52,-12,lightM);
prism([[716,70],[736,52],[850,52],[885,75],[935,79]],333,272);
box(716,755,272,226,-15,14); box(755,776,272,249,-15,14);
prism([[935,66],[1102,66]],333,246);
box(942,1025,246,204,-55,0,supM,.08);
box(1017,1057,246,221,20,52,lightM);
prism([[1102,79],[1140,76.5]],334,246);
prism([[1140,76.5],[1180,74],[1197,70]],334,252,supM,3);
prism([[1140,76.5],[1180,74],[1197,70]],252,237);
prism([[1168,75.2],[1180,74.5],[1197.8,70.5]],249,243,blackM);
box(911,937,277,272,-91,91);
for(const [xs,zs,yb,yt] of [[[649,670,691],[27,57],207,191],[[962,983,1004],[-42,-13],204,188]]) for(const x of xs) for(const z of zs){cyl(x,yb,yt,z,7,pipeM);cyl(x,yt+3,yt-1,z,7.6,blackM);}
// flight deck markings
box(372,562,305,304,-60,60,darkM);
box(437,440,304,303,-57,57,lightM);
for(const a of [.52,-.52]){const o=box(365,557,304,303,-1.5,1.5,lightM);o.rotation.y=a;}
// guns
function gun(x,deck,dir){ mk45(X(x),Y(deck),dir); }
gun(1389,323,1); gun(163,359,-1);
// VLS
box(1215,1300,330,324,-38,37,darkM);
for(let i=0;i<8;i++)for(let j=0;j<8;j++)box(1219+i*10+(i>3?3:0),1226+i*10+(i>3?3:0),324,323,-35+j*9+(j>3?1:0),-29+j*9+(j>3?1:0),lightM);
// Sea Sparrow launcher
cyl(272,333,313,0,8,darkM);
aft=new THREE.Group(); aft.position.set(X(272),Y(313),0); aft.rotation.y=Math.PI; ship.add(aft); P=aft; // trains on the target before the COUNTER leaves, then follows it; +x = firing direction
for(const s of [-1,1]){ const o=mesh(new THREE.BoxGeometry(4.1,1.45,1.88),darkM); o.position.set(0,-.1,s*1.36); }
mesh(new THREE.BoxGeometry(1.25,.62,1.05),darkM);
P=ship;
// stern launcher / decoy
box(38,62,357,340,40,58,lightM);
// C1
function c1(x,deck,z){cyl(x,deck,deck-10,z,10,darkM);cyl(x,deck-10,deck-32,z,9,lightM,5);box(x+5,x+24,deck-15,deck-18,z-1.5,z+1.5,blackM);}
c1(1163,237,-48); c1(652,247,-62);
// Harpoon canisters
for(const [zc,s] of [[52,1],[-31,-1]]) for(let k=0;k<4;k++){const x=898+k*10;beam([x,262,zc-s*14],[x,240,zc+s*16],.75,lightM);}
// boats
for(const z of [-50,51]){box(718,766,300,288,z-10,z+10,lightM,.2);}
// torpedo / small houses
for(const z of [-45,45]) box(893,906,333,321,z-18,z+18,darkM);
// lattice mast: base and top rectangles [x0,x1,y,halfwidth]
function lattice(b,t,n=5){const at=(i,c)=>{const k=i/n,l=(u,v)=>u+(v-u)*k;return [c[0]?l(b[1],t[1]):l(b[0],t[0]),l(b[2],t[2]),c[1]*l(b[3],t[3])]},C=[[1,1],[1,-1],[0,-1],[0,1]];
 for(let j=0;j<4;j++){const c=C[j],d=C[(j+1)%4];beam(at(0,c),at(n,c),.5);for(let i=0;i<n;i++){beam(at(i,c),at(i+1,d),.22);beam(at(i+1,c),at(i+1,d),.22);}}}
// forward mast
lattice([1080,1152,246,32],[1096,1130,112,11]);
plat(1092,1192,168,30); ball(1170,157,0,13); box(1150,1188,192,172,-9,9,lightM);
plat(1092,1172,122,26); box(1140,1152,118,107,-4,4,darkM); ball(1160,104,0,9,darkM);
plat(1097,1145,67,19); beam([1104,112,0],[1104,32,0],.3); beam([1088,128,-80],[1088,128,80],.3);
// aft mast
lattice([792,857,272,30],[814,856,148,12]);
plat(770,857,190,28); ball(786,171,0,6,darkM);
plat(812,873,143,22); box(852,866,139,127,-5,5,darkM);
beam([818,147,0],[816,22,0],.4); plat(789,850,75,17); plat(803,829,42,10); beam([798,130,-58],[798,130,58],.3);
spin=new THREE.Group(); spin.position.set(X(861),Y(114),0); ship.add(spin);
{const o=new THREE.Mesh(new THREE.BoxGeometry(.6,1.8,5.6),darkM); spin.add(o);}
// whips and wires
for(const [x,y0,y1,z] of [[696,207,110,40],[960,204,108,-20],[988,204,108,-20],[860,272,230,0],[870,272,230,0]]) beam([x,y0,z],[x,y1,z],.12,darkM);
const V=(x,y)=>new THREE.Vector3(X(x),Y(y),0); lines([V(850,76),V(1100,69),V(873,147),V(1086,125)]);
// rails
for(let i=0;i<H.length-1;i++){const a=H[i],b=H[i+1]; if((b[0]<=212)||a[0]>=1197) for(const s of [1,-1]) rail([a[0],a[1],s*a[2]],[b[0],b[1],s*b[2]]);}
for(const s of [-1,1]){rail([275,333,s*77],[365,333,s*78]);rail([365,333,s*80],[1100,333,s*80]);rail([575,247,s*81],[716,247,s*81]);rail([716,272,s*52],[935,272,s*52]);rail([935,246,s*66],[1102,246,s*66]);rail([1102,246,s*79],[1140,246,s*76]);}
rail([28.5,358,-65],[28.5,358,65]);
// hull number
{const c=document.createElement("canvas");c.width=256;c.height=96;const g=c.getContext("2d");g.font="bold 92px sans-serif";g.textAlign="center";g.textBaseline="middle";g.lineWidth=8;g.strokeStyle="#333a40";g.strokeText("963",128,50);g.fillStyle="#f2f4f5";g.fillText("963",128,50);
 const m=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,alphaTest:.5,side:THREE.DoubleSide,clippingPlanes:clip});
 const at=p=>{let i=0;while(p>H[i+1][0])i++;const a=H[i],b=H[i+1],t=(p-a[0])/(b[0]-a[0]);return a.map((v,k)=>v+(b[k]-v)*t)};
 for(const s of [1,-1]){const Q=[],U=[];for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){const p=1540+(s>0?u:1-u)*58,py=363-v*32,h=at(p),y=Y(py);Q.push(X(p),y,s*(W(h[3]+(h[2]-h[3])*y/Y(h[1]))+.2));U.push(u,v);}
  const gm=new THREE.BufferGeometry();gm.setAttribute("position",new THREE.Float32BufferAttribute(Q,3));gm.setAttribute("uv",new THREE.Float32BufferAttribute(U,2));ship.add(new THREE.Mesh(gm,m));}}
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
// ---- other units (V5): everything in the view's `units` list, at its real size and place ----
const protos={}, others=new Map();
const MODEL=t=>t==="dd963"||t==="ddg51"||t==="cg47"||t==="pr956"||t==="pr11551"?t:null; // hulls with their own model
// imported hulls are flat shaded, which shows every bow plate as its own triangle: average the normals of neighbouring faces that meet at a shallow angle (steeper below the deck line, 30 deg above), sharp edges stay sharp
function smooth(root,deg){ root.traverse(o=>{ const m=o.isMesh&&o.material; if(!m||!m.isMeshLambertMaterial||!m.flatShading||o.geometry.index) return; const g=o.geometry, P=g.attributes.position, n=P.count, F=n/3, fn=new Float32Array(F*3), ar=new Float32Array(F), key=new Float64Array(n), map=new Map();
    for(let f=0;f<F;f++){ const i=f*3, ax=P.getX(i), ay=P.getY(i), az=P.getZ(i), ux=P.getX(i+1)-ax, uy=P.getY(i+1)-ay, uz=P.getZ(i+1)-az, vx=P.getX(i+2)-ax, vy=P.getY(i+2)-ay, vz=P.getZ(i+2)-az, cx=uy*vz-uz*vy, cy=uz*vx-ux*vz, cz=ux*vy-uy*vx, l=Math.hypot(cx,cy,cz);
      if(l>0){ fn[i]=cx/l; fn[i+1]=cy/l; fn[i+2]=cz/l; ar[f]=l; }
      for(let k=0;k<3;k++){ const kk=((Math.round(P.getX(i+k)*100)+32768)*65536+(Math.round(P.getY(i+k)*100)+32768))*65536+(Math.round(P.getZ(i+k)*100)+32768); key[i+k]=kk; const a=map.get(kk); if(a) a.push(f); else map.set(kk,[f]); } }
    const N=new Float32Array(n*3), lo=Math.cos((deg||30)*Math.PI/180), hi=Math.cos((deg||50)*Math.PI/180);
    for(let i=0;i<n;i++){ const f=(i/3)|0, c=P.getY(i)<9?hi:lo; let x=0, y=0, z=0; for(const q of map.get(key[i])){ if(!ar[q]) continue; const d=fn[f*3]*fn[q*3]+fn[f*3+1]*fn[q*3+1]+fn[f*3+2]*fn[q*3+2]; if(d>c||q===f){ x+=fn[q*3]*ar[q]; y+=fn[q*3+1]*ar[q]; z+=fn[q*3+2]*ar[q]; } }
      const l=Math.hypot(x,y,z)||1; N[i*3]=x/l; N[i*3+1]=y/l; N[i*3+2]=z/l; }
    g.setAttribute("normal",new THREE.BufferAttribute(N,3)); m.flatShading=false; m.needsUpdate=true; }); }
// helicopter pad on the Ticonderoga flight deck (plan drawing: outer circle, fore-aft and cross line); height found by dropping a ray onto the deck
function heliPad(b,cx,cz,r){ b.updateMatrixWorld(true); const rc=new THREE.Raycaster(new THREE.Vector3(cx+r*.95,30,cz+r*.35),new THREE.Vector3(0,-1,0)), h=rc.intersectObject(b,true).find(q=>q.object.isMesh); if(!h) return; const y=h.point.y+.04,
    mat=new THREE.MeshBasicMaterial({color:0xe4e8ea,clippingPlanes:clip,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}), add=g=>{ g.rotateX(-Math.PI/2); const o=new THREE.Mesh(g,mat); o.position.set(cx,y,cz); b.add(o); };
  { const pm=M(0x34383b); pm.polygonOffset=true; pm.polygonOffsetFactor=pm.polygonOffsetUnits=-2; const g=new THREE.PlaneGeometry(14.8,12); g.rotateX(-Math.PI/2); const o=new THREE.Mesh(g,pm); o.position.set(cx-.15,y-.01,cz); b.add(o); } // non-skid deck, darker than the hull grey
  add(new THREE.RingGeometry(r-.22,r+.22,72)); add(new THREE.PlaneGeometry(2*r,.3)); add(new THREE.PlaneGeometry(.3,r*1.1)); }
function panelLines(root){ root.traverse(o=>{ if(o.isLineSegments&&o.parent&&o.parent.isMesh){ o.visible=false; } }); }
function recolor(root){ root.traverse(o=>{ if(!o.isMesh) return; const g=o.geometry, C=g.attributes.color, N=g.attributes.normal, m=o.material, P=g.attributes.position;
    const is=(r,gg,b,h)=>Math.abs(r*255-(h>>16))<2&&Math.abs(gg*255-(h>>8&255))<2&&Math.abs(b*255-(h&255))<2;
    const dark=C?is(C.getX(0),C.getY(0),C.getZ(0),0x4a5157):m.color.getHex()===0x4a5157; if(!dark) return;
    g.computeBoundingBox(); const col=C?C.array:new Float32Array(P.count*3).fill(0); if(!C){ for(let i=0;i<P.count;i++) m.color.toArray(col,i*3); g.setAttribute("color",new THREE.BufferAttribute(col,3)); m.vertexColors=true; m.color.setHex(0xffffff); }
    for(let i=0;i<P.count;i+=3){ const flat=Math.abs(N.getY(i))>.9, high=P.getY(i)>14.5; // flat plates = VLS; anything up high = illuminator domes
      const h=high?0xe4e8ea:flat?0x6f757b:0; if(h) for(let k=0;k<3;k++){ col[(i+k)*3]=(h>>16)/255; col[(i+k)*3+1]=(h>>8&255)/255; col[(i+k)*3+2]=(h&255)/255; } } }); }
function burke(){ const b=buildBurke(THREE).group; recolor(b); smooth(b); panelLines(b); b.traverse(o=>{ if(o.material) o.material.clippingPlanes=clip; }); ship.add(b); mk45(49.3,8.5,1); }
function tico(){ const b=buildTico(THREE).group; smooth(b); panelLines(b); heliPad(b,-42.6,0,5.6); b.traverse(o=>{ if(o.material) o.material.clippingPlanes=clip; }); ship.add(b); mk45(53.05,7.5,1); mk45(-72.5,4.1,-1); }
function sov(){ const b=buildSov(THREE).group; smooth(b); panelLines(b); ship.add(b); buildAK130(THREE,ship,49.6,9.99,1); buildAK130(THREE,ship,-56.57,6.92,-1); ship.userData.tur.slice(-2).forEach(t=>smooth(t.g,70)); ship.traverse(o=>{ if(o.material) o.material.clippingPlanes=clip; }); } // two AK-130 (ak130.js), smoothed
// Pr. 1155.1: the model's own gun house and barrel, used for both forecastle mounts (same turret contract as mk45)
function udaloy(){ const m=buildUdaloy(THREE), b=m.group; smooth(b); panelLines(b); ship.add(b);
  for(const [x,y] of [[45.1,10.95],[35.2,11.7]]){ const g=new THREE.Group(), el=new THREE.Group(), mz=new THREE.Object3D(), h=m.parts.turret.clone(), t=m.parts.barrel.clone(); g.position.set(x,y,0); el.position.set(1.5,2.25,0); t.rotation.z=-.12; mz.position.set(4.3,0,0);
    el.add(t,mz); g.add(h,el); el.rotation.z=.12; smooth(g); panelLines(g); ship.add(g); (ship.userData.tur||(ship.userData.tur=[])).push({g,el,mz}); }
  ship.traverse(o=>{ if(o.material) o.material.clippingPlanes=clip; }); }
const BUILD={ dd963:spruance, ddg51:burke, cg47:tico, pr956:sov, pr11551:udaloy, ship:placeholder,
  cargo(){ const t=[], d=[], P=[[-90,12,10,9],[55,14,12,9],[78,8,4,11],[92,.2,.1,13]];
    for(let i=0;i<P.length-1;i++){ const [x0,d0,w0,h0]=P[i], [x1,d1,w1,h1]=P[i+1];
      for(const s of [1,-1]) quad(t,[x0,-1,s*w0],[x1,-1,s*w1],[x1,h1,s*d1],[x0,h0,s*d0]);
      quad(d,[x0,h0,d0],[x1,h1,d1],[x1,h1,-d1],[x0,h0,-d0]); }
    quad(t,[-90,-1,10],[-90,9,12],[-90,9,-12],[-90,-1,-10]); solid(t,M(0x7d3f38)); solid(d,deckM);
    const C=[0x3f6f8f,0xa8763a,0x5d7d55,0x9a4f45].map(M);
    for(let i=0;i<8;i++) for(let j=-1;j<=1;j++) box(-52+i*13.5,9,j*7.6,12.4,5.2+2.6*((i+j+3)%3),7,C[(i*2+j+5)%4]);
    box(-74,9,0,16,22,22,lightM); box(-78,31,0,6,7,6,darkM); },
  rig(){ for(const x of [-28,28]) for(const z of [-28,28]) box(x,-1,z,8,26,8,M(0xc79332));
    box(0,25,0,72,8,72,supM); box(-20,33,-16,26,12,30,lightM); box(16,33,14,16,48,16,darkM); box(30,33,-24,28,2,24,deckM); },
  hunit(){ box(0,0,0,10,2.6,2.5,darkM); box(-9,1.2,0,9,.9,.8,darkM); box(-13,1,0,1.4,3.4,.5,darkM);
    spin=new THREE.Group(); spin.position.set(0,3.2,0); ship.add(spin);
    for(const [l,w] of [[16,.6],[.6,16]]){ const o=new THREE.Mesh(new THREE.BoxGeometry(l,.15,w),blackM); spin.add(o); } } };
const SIZE={ship:160,cargo:185,rig:90,hunit:20}, TALL={ship:15,cargo:15,rig:40,hunit:2};
function makeUnit(k){
  if(!protos[k]){ const keep=[ship,spin,aft]; ship=new THREE.Group(); spin=aft=null; BUILD[k](); if(spin) spin.name="spin"; protos[k]=ship; [ship,spin,aft]=keep; }
  const g=protos[k].clone(true); g.rotation.order="YXZ"; scene.add(g); return g; }
function stepUnits(dt,s){
  const live=new Set();
  for(const q of s.units||[]){ const id=String(q.id); let u=others.get(id);
    if(!u){ const k=q.kind==="ship"?(MODEL(q.type)||"ship"):BUILD[q.kind]?q.kind:"ship";
      u={k,g:makeUnit(k),x:q.x*1852,z:-q.y*1852,h:q.hdg,sink:q.sunk?40:0}; u.spin=u.g.getObjectByName("spin"); others.set(id,u); }
    live.add(id); u.q=q;
    const tx=q.x*1852, tz=-q.y*1852, r=u.h*Math.PI/180, v=q.spd*.514444*s.rate*dt, e=Math.min(1,dt*2);
    if(Math.hypot(tx-u.x,tz-u.z)>1500){ u.x=tx; u.z=tz; }
    u.x+=Math.sin(r)*v; u.z-=Math.cos(r)*v; u.x+=(tx-u.x)*e; u.z+=(tz-u.z)*e;
    u.h+=(((q.hdg-u.h)%360+540)%360-180)*Math.min(1,dt*4);
    u.sink=q.sunk?Math.min(40,u.sink+dt*Math.min(s.rate,4)):0;
    u.y=u.k==="hunit"?(q.alt!==undefined?(u.y||0)+(Math.max(8,q.alt*.3048)-(u.y||0))*e:150):-u.sink*1.6;
    u.g.visible=u.sink<40; u.g.position.set(u.x-px,u.y,u.z-pz); u.g.rotation.y=(90-u.h)*Math.PI/180;
    if(u.spin){ if(u.k==="hunit") u.spin.rotation.y+=dt*25; } }
  for(const [id,u] of others) if(!live.has(id)){ scene.remove(u.g); others.delete(id); }
}
// look: the camera stays at own ship and points a telephoto lens at another unit (no enlarging, only a narrower field of view)
let look=null, zoom=1, thermalOn=false;
const brgOf=u=>(Math.atan2(u.x-px,-(u.z-pz))*180/Math.PI+360)%360;
function setLook(id){ look=id; const u=others.get(id);
  if(u){ const d=Math.hypot(u.x-px,u.z-pz), span=(SIZE[u.k]||160)*2.6; zoom=Math.max(1,Math.min(40,32/(2*Math.atan(span/2/d/Math.max(1,cam.aspect))*180/Math.PI))); } }
function cycleLook(step){
  const L=[...others].filter(([,u])=>u.g.visible).sort((a,b)=>brgOf(a[1])-brgOf(b[1])).map(e=>e[0]); L.unshift(null);
  setLook(L[(L.indexOf(look)+step+L.length)%L.length]); }
const made={};
// baked shading (a vertex attribute, 0 = none): undersides of decks and overhangs, and the lower walls of the superstructure, are darker
// the decks are the big low flat areas: upward triangles below 11.5 m, joined by shared corners, over 150 m2 in all. VLS hatches, launchers, boxes and roofs stay in hull paint. Flag: bk = -2
function markDeck(root){ const up=[], par=[], at=new Map(), a=new THREE.Vector3(), b=new THREE.Vector3(), c=new THREE.Vector3(), n=new THREE.Vector3(), e=new THREE.Vector3();
  const find=i=>{ while(par[i]!==i) i=par[i]=par[par[i]]; return i; };
  root.traverse(o=>{ if(!o.isMesh||!o.material||!o.material.userData.ship||o.material.color.getHex()===0x8a3d36) return; const g=o.geometry, P=g.attributes.position, I=g.index, nT=(I?I.count:P.count)/3; // red-painted tops (Pr. 956 helipad) are not deck
    for(let t=0;t<nT;t++){ const v=[0,1,2].map(k=>I?I.getX(t*3+k):t*3+k); a.fromBufferAttribute(P,v[0]).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(P,v[1]).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(P,v[2]).applyMatrix4(o.matrixWorld);
      n.subVectors(b,a).cross(e.subVectors(c,a)); const L=n.length(); if(L<1e-6||Math.abs(n.y)/L<.9||Math.max(a.y,b.y,c.y)>11.5) continue;
      const id=up.length; up.push({g,v,area:L/2}); par.push(id);
      for(const q of [a,b,c]){ const key=q.x.toFixed(1)+","+q.y.toFixed(1)+","+q.z.toFixed(1), j=at.get(key); if(j===undefined) at.set(key,id); else par[find(id)]=find(j); } } });
  const area=[]; up.forEach((t,i)=>{ const r=find(i); area[r]=(area[r]||0)+t.area; });
  up.forEach((t,i)=>{ if(area[find(i)]>150) for(const k of t.v) t.g.attributes.bk.setX(k,-2); }); }
function bake(root){ root.updateMatrixWorld(true); const nm=new THREE.Matrix3(), v=new THREE.Vector3(), n=new THREE.Vector3(), S=(a,b,x)=>{ const t=Math.max(0,Math.min(1,(x-a)/(b-a))); return t*t*(3-2*t); };
  root.traverse(o=>{ if(!o.isMesh||!o.material||!o.material.userData.ship) return; let g=o.geometry; if(g.attributes.bk) o.geometry=g=g.clone(); if(!g.attributes.normal) g.computeVertexNormals();
    const P=g.attributes.position, N=g.attributes.normal, B=new Float32Array(P.count); nm.getNormalMatrix(o.matrixWorld);
    for(let i=0;i<P.count;i++){ v.fromBufferAttribute(P,i).applyMatrix4(o.matrixWorld); n.fromBufferAttribute(N,i).applyMatrix3(nm).normalize();
      B[i]=n.y<-.35?Math.min(.5,-n.y*.55):Math.abs(n.y)<.6&&v.y>8?.24*(1-S(10,26,v.y)):0; }
    g.setAttribute("bk",new THREE.BufferAttribute(B,1)); }); markDeck(root); }
// hull-contact foam: a flat white strip along the waterline contour (cut from the hull triangles at y=.3), wider toward the bow
// the sea's own foam pattern (same maps and weights as the sea shader), scrolled so it streams aft along the hull
const FOAMGLSL=`uniform sampler2D sea; uniform float t; uniform vec2 off;
 float seaAt(vec2 q,float k,out vec2 g){ vec4 ta=texture2D(sea,q/170.+vec2(t*.024,t*.014)); vec2 wp=(ta.xy-.5)*.05;
  vec4 tb=texture2D(sea,q/52.+vec2(-t*.055,t*.04)+wp), tc=texture2D(sea,q/15.+vec2(t*.12,-t*.095)-wp*2.);
  g=((ta.xy-.5)*3.4+(tb.xy-.5)*3.*(1.-smoothstep(300.,2500.,k))+(tc.xy-.5)*2.*(1.-smoothstep(120.,1200.,k)))*(1.-.5*smoothstep(1500.,6000.,k)); return tb.z*.6+tc.z*.55+(ta.w-.5)*.9+(tb.w-.5)*.5; }`;
function foam(root){ root.updateMatrixWorld(true); const Y0=.3, tri=[], v=new THREE.Vector3();
  root.traverse(o=>{ if(!o.isMesh||!o.material||!o.material.userData.ship) return; const g=o.geometry, P=g.attributes.position, I=g.index, nT=(I?I.count:P.count)/3;
    for(let t=0;t<nT;t++){ const T9=new Float32Array(9); for(let k=0;k<3;k++){ v.fromBufferAttribute(P,I?I.getX(t*3+k):t*3+k).applyMatrix4(o.matrixWorld); T9[k*3]=v.x; T9[k*3+1]=v.y; T9[k*3+2]=v.z; } tri.push(T9); } });
  // waterline contour of the hull rolled by ph about its long axis (the sea plane in the hull's own frame is y*cos-z*sin=Y0): [x,z] segments in the yaw frame
  const cut=ph=>{ const c0=Math.cos(ph), s0=Math.sin(ph), seg=[];
    for(const T of tri){ const c=[]; for(let k=0;k<3;k++){ const k2=(k+1)%3, a=T[k*3+1]*c0-T[k*3+2]*s0, b=T[k2*3+1]*c0-T[k2*3+2]*s0;
        if((a-Y0)*(b-Y0)<0){ const f=(Y0-a)/(b-a), y=T[k*3+1]+(T[k2*3+1]-T[k*3+1])*f, z=T[k*3+2]+(T[k2*3+2]-T[k*3+2])*f; c.push([T[k*3]+(T[k2*3]-T[k*3])*f, z*c0+y*s0]); } }
      if(c.length===2&&(c[0][0]!==c[1][0]||c[0][1]!==c[1][1])) seg.push(c); } return seg; };
  const s0=cut(0); if(!s0.length) return; let x0=1e9, x1=-1e9; for(const [a,b] of s0){ x0=Math.min(x0,a[0],b[0]); x1=Math.max(x1,a[0],b[0]); }
  const cx=(x0+x1)/2, nB=Math.ceil((x1-x0)/2)+1, BS=(x1-x0)/(nB-1), PM=.18, N=25, ST=2*PM/(N-1), strip=new THREE.Group(), TP=[], TN=[], ms=[];
  const mat=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{sea:back.uniforms.sea,t:back.uniforms.t,off:back.uniforms.off},
    vertexShader:"attribute float fo; varying float vf; varying vec2 vp; void main(){ vf=fo; vp=(modelMatrix*vec4(position,1.)).xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader:"precision highp float; varying float vf; varying vec2 vp; "+FOAMGLSL+" void main(){ vec2 g; float fm=seaAt(vp+off,0.,g); if(fm+(1.-vf)*.62<1.2) discard; gl_FragColor=vec4(.9,.95,.97,1.); }"});
  // one strip and one pair of half-width tables per roll step (-PM..PM): the foam and the bow wave follow the waterline of the hull as it heels, not the level one
  for(let n=0;n<N;n++){ const seg=n===(N-1)/2?s0:cut(-PM+n*ST), pos=[], fo=[], tp=new Float32Array(nB), tn=new Float32Array(nB);
    for(const [a,b] of seg){ let dx=b[0]-a[0], dz=b[1]-a[1]; const l=Math.hypot(dx,dz); let nx=-dz/l, nz=dx/l; if(nx*((a[0]+b[0])/2-cx)+nz*(a[1]+b[1])/2<0){ nx=-nx; nz=-nz; }
      const w=k=>.5+1.8*Math.pow(Math.max(0,((k-x0)/(x1-x0)-.6)/.4),1.5), wa=w(a[0]), wb=w(b[0]), y=.12;
      pos.push(a[0],y,a[1],b[0],y,b[1],a[0]+nx*wa,y,a[1]+nz*wa, b[0],y,b[1],b[0]+nx*wb,y,b[1]+nz*wb,a[0]+nx*wa,y,a[1]+nz*wa); fo.push(0,0,1,0,1,1);
      const xa=Math.min(a[0],b[0]), xb=Math.max(a[0],b[0]); // exact half-width at each station x where the contour crosses it
      if(xb>xa) for(let i=Math.max(0,Math.ceil((xa-x0)/BS)), xi; i<nB&&(xi=x0+i*BS)<=xb; i++){ const z=a[1]+(b[1]-a[1])*(xi-a[0])/(b[0]-a[0]); if(z>0) tp[i]=Math.max(tp[i],z); else tn[i]=Math.max(tn[i],-z); } }
    for(const A of [tp,tn]){ A[nB-1]=0; let k0=-1; for(let i=0;i<nB-1;i++) if(A[i]>0){ k0=i; break; } if(k0<0) continue; for(let i=0;i<k0;i++) A[i]=A[k0]; for(let i=k0+1;i<nB-1;i++) if(!A[i]) A[i]=A[i-1]; } // stem = 0 at x1, gaps filled
    TP.push(tp); TN.push(tn);
    const g=new THREE.BufferGeometry(); g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3)); g.setAttribute("fo",new THREE.Float32BufferAttribute(fo,1));
    const m=new THREE.Mesh(g,mat); m.frustumCulled=false; m.position.y=-.09; m.visible=false; strip.add(m); ms.push(m); } // level frame, at the water
  let cur=-1; const sel=ph=>{ const i=Math.max(0,Math.min(N-1,Math.round((ph+PM)/ST))); if(i!==cur){ if(cur>=0) ms[cur].visible=false; ms[i].visible=true; cur=i; } };
  const q=(A,x)=>{ const u=Math.max(0,Math.min(nB-1,(x-x0)/BS)), i=Math.floor(u), j=Math.min(nB-1,i+1), f=u-i; return A[i]*(1-f)+A[j]*f; };
  return {x0,x1,strip,sel,hw:(x,ph,sd)=>{ const u=Math.max(0,Math.min(N-1,(ph+PM)/ST)), i=Math.floor(u), j=Math.min(N-1,i+1), f=u-i, A=sd>0?TP:TN; return q(A[i],x)*(1-f)+q(A[j],x)*f; }}; }
// bow wave: a raised sheet of white water on each side, climbing the hull at the stem and falling away aft; its height follows speed and the turn (scale.y, set every frame)
function bowWave(root,F){ const L=F.x1-F.x0, NU=96, NV=12, out=[], X1=F.x1, DM=L*1.1,
  mk=()=>new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{sea:back.uniforms.sea,t:back.uniforms.t,off:back.uniforms.off,H:{value:1},ex:{value:0}},
    // arch profile across the wave (zero slope at both edges): sea level at the hull, a crest a few metres out, back to sea level further out. Runs the whole ship length, widening gradually aft.
    vertexShader:"attribute float s; attribute float hw0; attribute float pf; attribute float sd; attribute float wv; attribute float tip; varying float vh; varying vec3 vW,vN; uniform float H,ex; void main(){ vec3 p=position; float a=pow(s,.6), sn=sin(3.14159*a), cs=cos(1.5708*s), pr=mix(sn*sn,cs*cs,tip); p.y=-.1+H*pf*pr; float wE=wv+1.1*H*pf*(1.-.65*tip); p.z=sd*(hw0+(1.-tip)*(ex*pf+.5*(p.y+.1))+s*wE); vh=pf*pr*min(1.3,H*.4);"+
      " float dy=H*pf*mix(sin(6.28318*a)*3.14159*.6*pow(max(s,.03),-.4),-1.5708*sin(3.14159*s),tip)/wE; vN=mat3(modelMatrix)*normalize(vec3(0.,1.,-sd*dy)); vW=(modelMatrix*vec4(p,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }",
    // same shading chain as the sea shader (maps, distance fades, fresnel, sun glint, foam, haze) so the wave's edge and the sea are the same colour
    fragmentShader:"precision highp float; varying float vh; varying vec3 vW,vN; "+FOAMGLSL+` void main(){ vec3 dv=vW-cameraPosition; float k=length(dv); vec3 d=dv/k; vec2 g; float fm=seaAt(vW.xz+off,k,g);
      g+=-vN.xz*2.6/(max(vN.y,.2)*.9); vec3 N=normalize(vec3(-g.x*.9,1.,-g.y*.9)); float hi=smoothstep(70.,320.,cameraPosition.y), nv=clamp(dot(N,-d),0.,1.), fr=clamp(.03+pow(1.-nv,4.)*.97,0.,1.);
      vec3 wc=mix(vec3(.015,.11,.2),vec3(.04,.27,.41),clamp(.5+g.x*.5+g.y*.35,0.,1.)), c=mix(wc,vec3(.42,.58,.72),fr*.7);
      vec3 L=normalize(vec3(.5,.8,.6)), Rf=reflect(d,N); c+=vec3(1.,.95,.85)*pow(max(dot(Rf,L),0.),500.)*.8*(1.-smoothstep(1500.,8000.,k))*(1.-.7*hi);
      c+=vec3(.05,.1,.12)*vh; c*=vec3(.52,.63,.62); float kf=1.15*vh*vh; c=mix(c,vec3(.9,.95,.97),smoothstep(1.17-kf,1.32-kf,fm)*.8*(1.-smoothstep(200.,1600.,k))*(1.-.4*hi));
      c*=.9+.2*clamp(dot(g,vec2(.5,.8))*.5+.5,0.,1.); c=mix(c,vec3(.8,.87,.92),smoothstep(400.,6000.,k)*.8); gl_FragColor=vec4(c,1.); }`});
  for(const side of [-1,1]){ const pos=[], sv=[], hv=[], pv=[], dv=[], wv=[], tv=[], ix=[], xs=[], ks=[];
    for(let i=0;i<=NU;i++){ const dd=-1.6+i/NU*(DM+1.6), x=X1-dd, t1=dd<0?Math.max(0,1+dd/1.6):1, sm=(a,b,v)=>{ const u=Math.max(0,Math.min(1,(v-a)/(b-a))); return u*u*(3-2*u); },
        pf=(dd<0?Math.sqrt(t1):1)*(1-.7*sm(3,L*.9,dd))*(1-sm(L*.9,DM,dd)), w=1.1+8.4*sm(-3,L*.8,dd), tp=1-sm(.5,9,dd);
      xs.push(dd<0?X1:x); ks.push(t1);
      for(let j=0;j<=NV;j++){ pos.push(x,0,0); sv.push(j/NV); hv.push(0); pv.push(pf); dv.push(side); wv.push(w); tv.push(tp); } }
    for(let i=0;i<NU;i++) for(let j=0;j<NV;j++){ const a=i*(NV+1)+j, b=a+NV+1; ix.push(a,b,a+1,a+1,b,b+1); }
    const g=new THREE.BufferGeometry(); g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3)); g.setAttribute("s",new THREE.Float32BufferAttribute(sv,1)); g.setAttribute("hw0",new THREE.Float32BufferAttribute(hv,1)); g.setAttribute("pf",new THREE.Float32BufferAttribute(pv,1)); g.setAttribute("sd",new THREE.Float32BufferAttribute(dv,1)); g.setAttribute("wv",new THREE.Float32BufferAttribute(wv,1)); g.setAttribute("tip",new THREE.Float32BufferAttribute(tv,1)); g.setIndex(ix);
    const ha=g.attributes.hw0, upd=ph=>{ for(let i=0;i<=NU;i++){ const h=Math.max(0,F.hw(xs[i],ph,side)*ks[i]-.25); for(let j=0;j<=NV;j++) ha.array[i*(NV+1)+j]=h; } ha.needsUpdate=true; }; // wave starts at the real waterline of the rolled hull
    const m=new THREE.Mesh(g,mk()); m.userData.upd=upd; upd(0); m.frustumCulled=false; m.visible=false; root.add(m); out.push(m); }
  return out; }
function use(type){
  const k=MODEL(type)||"other";
  if(!made[k]){ ship=new THREE.Group(); ship.rotation.order="YXZ"; aft=null; (BUILD[k]||placeholder)(); ship.traverse(o=>{ const m=o.isMesh&&o.material; if(m&&!m.transparent) o.castShadow=o.receiveShadow=true; if(m&&m.isMeshLambertMaterial&&!m.transparent&&!m.userData.ship){ m.userData.ship=true; m.onBeforeCompile=shade; } }); bake(ship); baked(ship,k); const F=foam(ship); const wg=new THREE.Group(); scene.add(wg); if(F) wg.add(F.strip); made[k]={g:ship,spin,aft,wg,strip:F&&F.strip,F,bow:F&&F.x1,bw:F&&bowWave(wg,F)}; scene.add(ship); }
  for(const n in made){ made[n].g.visible=n===k; made[n].wg.visible=n===k; }
  AOU.value=aoMaps[k]||null; ship=made[k].g; spin=made[k].spin; aft=made[k].aft; return k;
}
scene.add(new THREE.HemisphereLight(0xffffff,0x6d7884,3.0)); const sun=new THREE.DirectionalLight(0xfff6e8,2.0); sun.position.set(.5,.8,.6); scene.add(sun);
R.localClippingEnabled=true; R.shadowMap.enabled=true; R.shadowMap.type=THREE.PCFSoftShadowMap;
sun.castShadow=true; sun.position.set(.5,.8,.6).normalize().multiplyScalar(250); sun.shadow.mapSize.set(2048,2048); { const c=sun.shadow.camera; c.left=c.bottom=-95; c.right=c.top=95; c.near=100; c.far=420; } sun.shadow.bias=-.0004; sun.shadow.normalBias=.25;
const cam=new THREE.PerspectiveCamera(32,1,2,70000);
const V={q:[.72,.2,280],s:[Math.PI/2,.07,300],t:[Math.PI/2,1.25,420],b:[.12,.1,270]};
let [az,ev,dist]=V.q, yaw=0, follow=false, preset=V.q, mFrame=false;
try{ follow=localStorage.getItem("emcon.cam3d")==="follow"; }catch(e){}
const aim=new THREE.Vector3(0,11,0); let hm=false; // hm: camera follows the hunit being flown
let scp=null; // aim scope (HD6): the camera sits above the bridge and looks along the aim bearing / elevation through a narrow lens
function place(){ const u=look!==null&&others.get(look);
  if(scp){ if(cam.fov!==scp.fov){ cam.fov=scp.fov; cam.updateProjectionMatrix(); } const b=scp.brg*Math.PI/180, e=scp.el*Math.PI/180; cam.position.set(0,40,0); cam.lookAt(Math.sin(b)*Math.cos(e)*1000,40+Math.sin(e)*1000,-Math.cos(b)*Math.cos(e)*1000); cam.updateMatrixWorld(); return; }
  if(look!==null&&(!u||!u.g.visible)) look=null;
  const fov=look!==null?32/zoom:32; if(cam.fov!==fov){ cam.fov=fov; cam.updateProjectionMatrix(); }
  if(look!==null){ cam.position.set(0,48,0); if(window.Terrain&&tiles.size) cam.position.y=Math.max(48,window.Terrain.height(px/NM,-pz/NM)+15);
    cam.lookAt(u.x-px,u.y+TALL[MODEL(u.k)?"ship":u.k],u.z-pz); cam.updateMatrixWorld(); return; }
  const d=dist*Math.max(1,1.45/cam.aspect), a=follow?az-yaw:az; // follow: az is relative to the bow; free: az is a compass angle
  cam.position.set(aim.x+d*Math.cos(ev)*Math.cos(a),aim.y+d*Math.sin(ev),aim.z+d*Math.cos(ev)*Math.sin(a)); if(window.Terrain&&tiles.size) cam.position.y=Math.max(cam.position.y,window.Terrain.height((px+cam.position.x)/NM,-(pz+cam.position.z)/NM)+15); // not inside a hill
  cam.lookAt(aim); cam.updateMatrixWorld(); }
// sea texture: one tileable 256px map built once at start (R,G = surface slope, B = foam mask, A = height); the shader scrolls three scales of it
const seaTex=(()=>{ const N=256, hv=new Float32Array(N*N), fv=new Float32Array(N*N); let sd=12345; const rnd=()=>(sd=(sd*1664525+1013904223)>>>0)/4294967296;
  for(const [P,a,fo] of [[4,1,0],[8,.55,0],[16,.3,.5],[32,.16,1],[64,.08,1]]){ const L=new Float32Array(P*P); for(let i=0;i<L.length;i++) L[i]=rnd();
    for(let y=0;y<N;y++) for(let x=0;x<N;x++){ const fx=x/N*P, fy=y/N*P, ix=Math.floor(fx), iy=Math.floor(fy); let u=fx-ix, w=fy-iy; u=u*u*u*(u*(u*6-15)+10); w=w*w*w*(w*(w*6-15)+10);
      const x0=ix%P, y0=iy%P, x1=(ix+1)%P, y1=(iy+1)%P, v=(L[y0*P+x0]*(1-u)+L[y0*P+x1]*u)*(1-w)+(L[y1*P+x0]*(1-u)+L[y1*P+x1]*u)*w;
      hv[y*N+x]+=v*a; if(fo) fv[y*N+x]+=(1-Math.abs(2*v-1))*fo*a*5; } }
  const d=new Uint8Array(N*N*4); let mx=0; for(let i=0;i<N*N;i++) mx=Math.max(mx,hv[i]);
  for(let y=0;y<N;y++) for(let x=0;x<N;x++){ const i=y*N+x, gx=hv[y*N+(x+1)%N]-hv[y*N+(x+N-1)%N], gy=hv[((y+1)%N)*N+x]-hv[((y+N-1)%N)*N+x];
    d[i*4]=Math.max(0,Math.min(255,128+gx*N*1.3)); d[i*4+1]=Math.max(0,Math.min(255,128+gy*N*1.3)); d[i*4+2]=Math.max(0,Math.min(255,fv[i]*130)); d[i*4+3]=hv[i]/mx*255; }
  const t=new THREE.DataTexture(d,N,N,THREE.RGBAFormat); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.magFilter=THREE.LinearFilter; t.minFilter=THREE.LinearMipmapLinearFilter; t.generateMipmaps=true; t.anisotropy=4; t.needsUpdate=true; return t; })();
const back=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,
 uniforms:{sea:{value:seaTex},inv:{value:new THREE.Matrix4()},eye:{value:new THREE.Vector3()},t:{value:0},off:{value:new THREE.Vector2()},rot:{value:new THREE.Vector2(1,0)},run:{value:0},turn:{value:0},bow:{value:77}},
 vertexShader:"varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,0.,1.); }",
 fragmentShader:`precision highp float; varying vec2 v; uniform sampler2D sea; uniform mat4 inv; uniform vec3 eye; uniform float t,run,turn,bow; uniform vec2 off,rot;
 float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
 float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
 vec3 rgb(float r,float g,float b){ return vec3(r,g,b)/255.; }
 const float AMP=1.2;
 float wv(vec2 p,vec2 d,float f,float a,float sp,float fade,inout vec2 g){
  if(fade<.01) return 0.; float ph=dot(p,d)*f+t*sp, e=exp(sin(ph)-1.), A=a*fade;
  g+=A*e*cos(ph)*f*d; return A*e; }
 float hgt(vec2 p,float k,out vec2 g){
  g=vec2(0.);
  vec2 q=p+(vec2(n(p*.015),n(p*.015+9.))-.5)*30.;
  float am=AMP*(.75+.5*n(p*.009+4.));
  float f1=1.-smoothstep(300.,1800.,k),f2=1.-smoothstep(120.,900.,k),f3=1.-smoothstep(50.,420.,k);
  float ht=0.;
  ht+=wv(q,normalize(vec2(.8,.6)),.11,1.3*am,.85,1.,g);
  ht+=wv(q,normalize(vec2(-.35,.94)),.19,.8*am,1.0,1.,g);
  vec2 qf=p+(vec2(n(p*.05+3.),n(p*.05+11.))-.5)*45.; float pm=.3+1.3*n(p*.02+1.);   // finer waves: bent and patchy
  ht+=wv(qf,normalize(vec2(.97,-.25)),.34,.4*am*pm,1.25,f1,g);
  ht+=wv(qf,normalize(vec2(.3,-.95)),.58,.2*am*pm,1.5,f1,g);
  ht+=wv(qf,normalize(vec2(-.8,-.6)),.95,.1*am*pm,1.8,f2,g);
  ht+=wv(qf,normalize(vec2(.6,.8)),1.9,.05*am*pm,2.3,f3,g);
  return ht; }
 float wv(vec2 q,float f1,float f2,out vec2 g){ vec2 ww=q+(vec2(n(q*.02),n(q*.02+7.))-.5)*30.; vec2 d1=vec2(.8,.6),d2=vec2(-.45,.89),d3=vec2(.96,-.28);
  float p1=dot(ww,d1)*.14+t*.8, p2=dot(ww,d2)*.27+t*1.1, p3=dot(ww,d3)*.62+t*1.5, a1=1.5,a2=.75*f1,a3=.35*f2;
  g=cos(p1)*a1*.14*d1+cos(p2)*a2*.27*d2+cos(p3)*a3*.62*d3; return sin(p1)*a1+sin(p2)*a2+sin(p3)*a3; }
 void main(){
  vec4 w=inv*vec4(v,1.,1.); vec3 d=normalize(w.xyz/w.w-eye);
  if(d.y>-0.0015){ float y=d.y, a=atan(d.z,d.x);
    vec3 c=mix(vec3(.8,.85,.87),vec3(.36,.54,.73),smoothstep(0.,.45,y)); // hazy horizon, deeper blue above
    vec2 s=d.xz/(max(y,0.)+.12)+vec2(t*.002,0.); // cloud layer seen in perspective: flatter and smaller toward the horizon
    float cl=n(s*1.3)*.5+n(s*2.9+7.)*.27+n(s*6.3+3.)*.15+n(s*13.+11.)*.08;
    float cv=smoothstep(.48,.74,cl)*smoothstep(.015,.14,y);
    c=mix(c,mix(vec3(.72,.77,.82),vec3(.97,.97,.96),smoothstep(.55,.85,cl)),cv*.85);
    gl_FragColor=vec4(c,1.); return; }
  float k=-eye.y/d.y; vec2 p=(eye+d*k).xz;      // metres from own ship, world axes
  vec2 q=p+off;                                 // fixed to the water
  // sea (smooth style): three scrolling scales of one tileable map (mipmapped, so it softens by itself with distance)
  float hi=smoothstep(70.,320.,eye.y);
  vec4 ta=texture2D(sea,q/170.+vec2(t*.024,t*.014));
  vec2 wp=(ta.xy-.5)*.05;
  vec4 tb=texture2D(sea,q/52.+vec2(-t*.055,t*.04)+wp), tc=texture2D(sea,q/15.+vec2(t*.12,-t*.095)-wp*2.);
  float fb=1.-smoothstep(300.,2500.,k), fc=1.-smoothstep(120.,1200.,k);
  vec2 g=((ta.xy-.5)*3.4+(tb.xy-.5)*3.*fb+(tc.xy-.5)*2.*fc)*(1.-.5*smoothstep(1500.,6000.,k));
  vec3 N=normalize(vec3(-g.x*.9,1.,-g.y*.9));
  float nv=clamp(dot(N,-d),0.,1.), fr=clamp(.03+pow(1.-nv,4.)*.97,0.,1.);
  vec3 wc=mix(vec3(.015,.11,.2),vec3(.04,.27,.41),clamp(.5+g.x*.5+g.y*.35,0.,1.));
  vec3 c=mix(wc,vec3(.42,.58,.72),fr*.7);
  vec3 L=normalize(vec3(.5,.8,.6)), Rf=reflect(d,N); float sp=pow(max(dot(Rf,L),0.),500.)*.8;
  c+=vec3(1.,.95,.85)*sp*(1.-smoothstep(1500.,8000.,k))*(1.-.7*hi);
  c*=vec3(.52,.63,.62); // darker, greener water; foam below stays white. Same factor in the bow wave and wake churn
  float fm=tb.z*.6+tc.z*.55+(ta.w-.5)*.9+(tb.w-.5)*.5; // crests of the bigger swell carry the foam
  c=mix(c,vec3(.9,.95,.97),smoothstep(1.17,1.32,fm)*.8*(1.-smoothstep(200.,1600.,k))*(1.-.4*hi));
  c*=.9+.2*clamp(dot(g,vec2(.5,.8))*.5+.5,0.,1.); // slope shading moves with the waves
  c=mix(c,vec3(.8,.87,.92),smoothstep(400.,6000.,k)*.8);
  vec2 l=vec2(p.x*rot.x-p.y*rot.y,p.x*rot.y+p.y*rot.x); // ship axes: bow is +x
  float z=abs(l.y);
  if(run>.02){ float f=n(q*vec2(.3,.3)+t*.6);
    if(l.x<-62.&&l.x>-62.-90.*run&&z<9.+(-62.-l.x)*.09&&f>.2) c*=.8; // dark disturbed water behind the stern
    float hw=l.x>30.?8.*clamp((76.-l.x)/46.,0.,1.):8.;
    float o=-sign(l.y)*turn, m=clamp(1.+.9*o,.3,2.); // turning: the outer side digs in (more foam), the inner side less
    if(l.x>-70.&&l.x<70.&&z>hw&&z<hw+7.&&f>.2) c*=1.-.12*run*m; // water pushed aside along the hull
  }
  gl_FragColor=vec4(c,1.); }`});
// stern wake: points dropped on the water as the ship passes, so it curves through a turn and stays there
const WN=140, WC=[-205,-28,-9,0,9,28,205], wake=[];
const wakeG=new THREE.BufferGeometry(), wAt=(n,k)=>{ const a=new THREE.BufferAttribute(new Float32Array(WN*WC.length*k),k).setUsage(THREE.DynamicDrawUsage); wakeG.setAttribute(n,a); return a; };
const wP=wAt("position",3), wD=wAt("wk",3);
{ const ix=[], C=WC.length; for(let i=0;i<WN-1;i++) for(let j=0;j<C-1;j++){ const a=i*C+j, b=a+C; ix.push(a,b,a+1,a+1,b,b+1); } wakeG.setIndex(ix); }
const wakeM=new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide,uniforms:{sea:back.uniforms.sea,t:back.uniforms.t,off:back.uniforms.off},
 vertexShader:"attribute vec3 wk; varying vec3 k; varying vec2 p; void main(){ k=wk; p=position.xz; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }",
 fragmentShader:"precision highp float; varying vec3 k; varying vec2 p; "+FOAMGLSL+` void main(){ float run=k.z; if(run<.02) discard; float u=k.x/run, z=abs(k.y), w=6.+u*.07*run;
  vec2 g; float fm=seaAt(p+off,0.,g);
  float edge=1.-smoothstep(w*.45,w*1.5,z+(fm-.9)*5.), age=1.-smoothstep(20.,430.,u), d=edge*age*smoothstep(.02,.35,run), kf=.4*d;
  float foam=smoothstep(1.12-kf,1.55-kf,fm)*.86*smoothstep(0.,.25,d), churn=.3*d;
  float a=foam+churn*(1.-foam); if(a<.01) discard;
  gl_FragColor=vec4(mix(vec3(.16,.42,.52)*vec3(.52,.63,.62),vec3(.9,.95,.97),foam/a),a); }`});
const wakeO=new THREE.Mesh(wakeG,wakeM); wakeO.frustumCulled=false;
const sea2=new THREE.Scene(); sea2.add(wakeO);
function stepWake(gdt,run,st){
  st=st||82; const sx=px-st*Math.cos(yaw), sz=pz+st*Math.sin(yaw);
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
// bow spray: fine droplets thrown up from the bow wave crest (pixel-sized, ballistic), plus a denser low mist; more of it with speed and on the outer side of a turn (alpha .8 = no dark outline)
const spray=[], mist=[], sM=new THREE.Matrix4(), sV=new THREE.Vector3(), sC=[0xf4f9fa,0xdcebf1,0xbad3e0].map(c=>new THREE.Color(c)), oweS=[0,0];
function dots(N,size){ const g=new THREE.BufferGeometry(), P=new THREE.BufferAttribute(new Float32Array(N*3),3).setUsage(THREE.DynamicDrawUsage), C=new THREE.BufferAttribute(new Float32Array(N*3),3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute("position",P); g.setAttribute("color",C); const o=new THREE.Points(g,new THREE.PointsMaterial({size,sizeAttenuation:true,vertexColors:true,transparent:true,opacity:.8,blending:THREE.NoBlending})); o.frustumCulled=false; scene.add(o); return {o,P,C,N}; }
const sprayD=dots(1300,.34), mistD=dots(2400,.2); // size in metres: droplets shrink with distance
function stepSpray(gdt,kn,bow,F,roll){
  const run=Math.min(1,Math.max(0,kn-3)/27), c=Math.cos(yaw), n=Math.sin(yaw), r=Math.random, turn=Math.max(-1,Math.min(1,-heel/.1)), v=kn*.514;
  const emit=(list,D,k,rate,big)=>{ oweS[k]=Math.min(40,oweS[k]+gdt*rate);
    for(;oweS[k]>=1;oweS[k]--){ if(list.length>=D.N) continue;
      const side=r()<.5?-1:1, m=Math.max(.3,Math.min(2,1-.9*side*turn)), back=Math.pow(r(),2.2)*(big?30:48), lx=bow-back, hw=F?F.hw(lx,roll,side):(lx>30?8*Math.max(0,Math.min(1,(76-lx)/46)):8), sw=u=>{ u=Math.max(0,Math.min(1,(u+3)/123)); return u*u*(3-2*u); },
        lz=side*(hw+.35*(1.1+8.4*sw(back))+r()*1.2), fade=1-back/70, up=(big?2.5+r()*5.5:1+r()*2.5)*(.5+run)*m*fade, out=side*(big?1+r()*3.5:.5+r()*2.2)*(.4+run)*m, fw=v*(.35+r()*.35);
      const q={x:px+lx*c+lz*n,z:pz-lx*n+lz*c,y:.4+r()*.5,vx:fw*c+out*n,vz:-fw*n+out*c,vy:up,a:0,l:big?.7+r()*.9:.4+r()*.6,t:r()<.6?0:r()<.7?1:2}; list.push(q);
      if(big&&r()<.5) mote(q.x,q.y+.2,q.z,{vx:q.vx,vy:q.vy*.8,vz:q.vz,g:9,s:1.3+r()*2.6*(.5+run),grow:.9,o:.5,life:.7+r()*.9,kind:4,drag:.5}); } }; // a spray sprite for every other droplet
  emit(spray,sprayD,0,260*Math.pow(run,2.2),true); emit(mist,mistD,1,900*Math.pow(run,1.6),false);
  for(const [list,D] of [[spray,sprayD],[mist,mistD]]){ let k=0;
    for(let i=list.length-1;i>=0;i--){ const q=list[i]; q.a+=gdt; q.vy-=9.8*gdt; q.vx*=1-.6*gdt; q.vz*=1-.6*gdt; q.x+=q.vx*gdt; q.y+=q.vy*gdt; q.z+=q.vz*gdt;
      if(q.y<0||q.a>q.l){ list.splice(i,1); continue; } }
    for(const q of list){ const col=sC[q.t], f=q.a/q.l*.45; D.P.setXYZ(k,q.x-px,q.y,q.z-pz); D.C.setXYZ(k++,col.r-.2*f,col.g-.12*f,col.b-.05*f); }
    D.o.geometry.setDrawRange(0,k); D.P.needsUpdate=D.C.needsUpdate=true; }
}
// ---- events: launches, smoke, splashes, hits, damage. Read from the state each frame; effects live in world metres ----
const FN=2200, parts=[], fxM=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.8,blending:THREE.NoBlending}),FN);
const col=h=>new THREE.Color(h), SMOKE=[col(0xd9dde0),col(0xb4babf),col(0x8d949a)], BLACK=[col(0x2b2f33),col(0x44494e),col(0x5c6167)], FIRE=[col(0xfff2b0),col(0xffa51f),col(0xe2531c)], FOAM=[col(0xf0f6f8),col(0xd7e7ee),col(0xb3cfdd)];
fxM.frustumCulled=false; fxM.count=0; fxM.setColorAt(0,FOAM[0]); scene.add(fxM);
const rnd=(a,b)=>a+Math.random()*(b-a);
// n particles around (x,y,z): pal = colours, r = size, spread = start scatter, side/up = speeds, life in s, g = gravity (negative rises), grow per s
const SOFT=new Map([[SMOKE,{k:0,o:.5,d:.7}],[BLACK,{k:3,o:.8,d:.35}],[FIRE,{k:2,o:1,d:0}]]); // smoke and fire are soft sprites; o.ico keeps the old solid blobs (tracers, debris)
function puff(x,y,z,n,pal,r,o){ const S=o.ico?null:SOFT.get(pal);
  for(let i=0;i<n;i++){ const a=rnd(0,6.283), h=rnd(0,o.side||0), k=o.spread||0;
    if(S){ mote(x+rnd(-k,k),y+rnd(-k,k)*.4,z+rnd(-k,k),{vx:Math.cos(a)*h+(o.vx||0),vy:rnd(.4,1)*(o.up||0)+(o.vy||0),vz:Math.sin(a)*h+(o.vz||0),s:2*r*rnd(.7,1.3),g:(o.g||0)-(S.k===2?0:.4),grow:(o.grow||0)*1.5,o:o.o||S.o,life:o.life*rnd(.7,1.2),kind:S.k,drag:o.drag!==undefined?o.drag:S.d}); continue; }
    if(parts.length>=FN) parts.shift();
    parts.push({x:x+rnd(-k,k),y:y+rnd(-k,k)*.4,z:z+rnd(-k,k),vx:Math.cos(a)*h+(o.vx||0),vy:rnd(.4,1)*(o.up||0),vz:Math.sin(a)*h+(o.vz||0),s:r*rnd(.6,1.3),g:o.g||0,grow:o.grow||0,a:0,life:o.life*rnd(.7,1.2),c:pal[(Math.random()*pal.length)|0]}); } }
const explode=(x,y,z)=>{ puff(x,y,z,45,FIRE,3.5,{side:22,up:20,life:1.1,grow:.8}); puff(x,y,z,35,BLACK,4,{side:9,up:11,life:7,grow:.35,spread:6}); puff(x,y,z,18,SMOKE,.8,{side:35,up:30,g:9.8,life:3,ico:true}); };
const splash=(x,z)=>{ puff(x,0,z,60,FOAM,2.2,{side:5,up:38,g:14,life:4,spread:3}); puff(x,.3,z,30,FOAM,2.5,{side:12,life:4,grow:.4}); };
function m0Mesh(){ const g=new THREE.Group(), b=(l,h,w,m,x)=>{ const o=new THREE.Mesh(new THREE.BoxGeometry(l,h,w),m); o.position.x=x; g.add(o); };
  const body=new THREE.MeshLambertMaterial({color:0xe4e8ea}), dark=new THREE.MeshLambertMaterial({color:0x4a5157});
  b(5,.6,.6,body,0); b(.8,.45,.45,dark,2.9); b(1,.08,2.4,dark,-1.9); b(1,2.4,.08,dark,-1.9); scene.add(g); return g; }
const VLS=[41,8.6,0], AFT=[-60.7,10.2,0]; let sovSide=1;
// world position of a point on the deck of the ship nearest to o, and that ship's own position
function mount(s,o,p){ let u=s, bd=1e9; for(const v of [s,...(s.allies||[])]){ const d=Math.hypot(o.x-v.x,o.y-v.y); if(d<bd){ bd=d; u=v; } }
  if(p===AFT&&u.type==="ddg51") p=[-38.8,7.4,0]; // aft launcher block
  if(u.type==="cg47") p=p===AFT?[-59,8,0]:p===VLS?[41.6,8,0]:p; // VLS decks
  let L=null; if(u.type==="pr956"){ if(p===VLS){ p=[26,10.6,(sovSide=-sovSide)*6.3]; const h=hv(u.hdg), c=Math.cos(.44); L=[h[0]*c,Math.sin(.44),h[1]*c]; } else if(p===AFT) p=[-30,11,0]; } // aft launcher on the hangar roof; P-270 canisters abreast the bridge, alternating sides, 25 deg up toward the bow
  if(u.type==="pr11551"){ if(p===VLS){ p=[25.2,13.4,(sovSide=-sovSide)*5.1]; const h=hv(u.hdg), c=Math.cos(.245); L=[h[0]*c,Math.sin(.245),h[1]*c]; } else if(p===AFT) p=[57.5,12.5,0]; } // quad canisters abreast the bridge, alternating sides, 14 deg up toward the bow; Kinzhal cells on the forecastle
  if(u===s){ const w=ship.localToWorld(new THREE.Vector3(...p)); return {x:w.x+px,y:w.y,z:w.z+pz,ox:wx(u),oz:wz(u),L}; }
  const h=hv(u.hdg); return {x:wx(u)+h[0]*p[0]-h[1]*p[2],y:p[1],z:wz(u)+h[1]*p[0]+h[0]*p[2],ox:wx(u),oz:wz(u),L}; }
// soft sprites (chaff bloom and foil, decoy bubbles): world-sized, alpha blended
const SN=9000, soft=[], softG=new THREE.BufferGeometry(), sAt=(n,k)=>{ const a=new THREE.BufferAttribute(new Float32Array(SN*k),k).setUsage(THREE.DynamicDrawUsage); softG.setAttribute(n,a); return a; };
const softP=sAt("position",3), softD=sAt("d",4); // d = size m, opacity, kind (0 cloud, 1 foil glint), seed
const softM=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{k:{value:500}},
 vertexShader:"attribute vec4 d; uniform float k; varying vec4 q; void main(){ q=d; vec4 m=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=clamp(d.x*k/max(-m.z,1.),d.z>.5?1.5:1.,256.); }",
 fragmentShader:`precision highp float; varying vec4 q; float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
 float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
 void main(){ vec2 c=gl_PointCoord*2.-1.; float r=length(c); if(r>1.) discard; float kd=q.z; // kind: 0 grey smoke, 1 foil glint, 2 flame, 3 dark smoke, 4 water spray
  if(kd>.5&&kd<1.5){ gl_FragColor=vec4(vec3(.93,.95,.98),q.y); return; }
  float t=n(c*2.3+q.w*31.)*.5+n(c*5.+q.w*17.)*.3+n(c*11.+q.w*7.)*.2, e=r+(.5-t)*.8;
  if(kd>1.5&&kd<2.5){ float a=q.y*(1.-smoothstep(.15,1.,e)); if(a<.01) discard; gl_FragColor=vec4(mix(vec3(1.,.5,.1),vec3(1.,.95,.7),1.-smoothstep(0.,.6,e)),a); return; }
  float a=q.y*(1.-smoothstep(.2,1.,e)), lit=clamp(.55-c.y*.45+(t-.5)*.6,0.,1.); if(a<.01) discard;
  vec3 col=kd>3.5?mix(vec3(.74,.84,.9),vec3(1.),lit):kd>2.5?mix(vec3(.06,.065,.07),vec3(.28,.29,.31),lit):mix(vec3(.5,.55,.6),vec3(.92,.93,.94),lit);
  gl_FragColor=vec4(col,a); }`});
const softO=new THREE.Points(softG,softM); softO.frustumCulled=false; scene.add(softO);
function mote(x,y,z,o){ if(soft.length>=SN) soft.shift(); soft.push(Object.assign({x,y,z,vx:0,vy:0,vz:0,a:0,seed:Math.random()},o)); }
// noisemaker: a patch of boiling water, drawn flat on the sea with the sea's own foam pattern
const decoys=[], discG=new THREE.CircleGeometry(1,32); discG.rotateX(-Math.PI/2);
function decoy(x,z){ const m=new THREE.Mesh(discG,new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide,uniforms:{sea:back.uniforms.sea,t:back.uniforms.t,off:back.uniforms.off,f:{value:0}},
  vertexShader:"varying vec2 p,c; void main(){ c=position.xz; vec4 w=modelMatrix*vec4(position,1.); p=w.xz; gl_Position=projectionMatrix*viewMatrix*w; }",
  fragmentShader:"precision highp float; varying vec2 p,c; uniform float f; "+FOAMGLSL+` void main(){ vec2 g; float fm=seaAt((p+off)*1.6,0.,g), r=length(c)+(fm-.9)*.22, d=(1.-smoothstep(.35,1.,r))*f;
   float foam=smoothstep(1.15-1.1*d,1.5-1.1*d,fm)*.9*smoothstep(0.,.2,d), churn=.4*d, a=foam+churn*(1.-foam); if(a<.01) discard;
   gl_FragColor=vec4(mix(vec3(.2,.5,.58),vec3(.9,.95,.97),foam/a),a); }`}));
  m.frustumCulled=false; sea2.add(m); decoys.push({x,z,a:0,m}); }
const dropDecoy=d=>{ sea2.remove(d.m); d.m.material.dispose(); };
function stepSoft(gdt){
  for(let i=decoys.length-1;i>=0;i--){ const d=decoys[i]; d.a+=gdt; if(d.a>30){ dropDecoy(d); decoys.splice(i,1); continue; }
    const r=7+22*Math.sqrt(d.a/30); d.m.position.set(d.x-px,0,d.z-pz); d.m.scale.set(r,1,r); d.m.material.uniforms.f.value=Math.min(1,d.a*2)*(1-Math.max(0,(d.a-14)/16));
    if(d.a<16) for(let k=Math.random()<gdt*30?1:0;k>0;k--) mote(d.x+rnd(-5,5),.4,d.z+rnd(-5,5),{vy:rnd(3,8),g:12,s:rnd(.8,2),grow:1.5,o:.7,life:1.1,kind:0}); }
  let n=0;
  for(let i=0;i<soft.length;i++){ const q=soft[i]; q.a+=gdt; if(q.a>q.life||q.y<0) continue;
    q.vy-=q.g*gdt; const drag=Math.max(0,1-(q.drag||0)*gdt); q.vx*=drag; q.vz*=drag; if(q.drag&&q.vy<-q.sink) q.vy=-q.sink; else if(q.drag) q.vy*=drag;
    q.x+=q.vx*gdt; q.y+=q.vy*gdt; q.z+=q.vz*gdt; soft[n]=q;
    const fade=Math.min(1,q.a*6)*Math.min(1,(q.life-q.a)/(q.life*.45)), tw=q.kind===1?Math.pow(Math.max(0,Math.sin(q.a*9+q.seed*60)),6)*.85+.15:1;
    softP.setXYZ(n,q.x-px,q.y,q.z-pz); softD.setXYZW(n,q.s*(1+q.grow*Math.sqrt(q.a)),q.o*fade*tw,q.kind,q.seed); n++; }
  soft.length=n; softG.setDrawRange(0,n); softP.needsUpdate=softD.needsUpdate=true;
  softM.uniforms.k.value=rt.height/(2*Math.tan(cam.fov*Math.PI/360));
}
const shots=new Map(), flying=new Map(); let counters=[], gone=[], seen=null, chaffT=0;
const ARC=1200, PEAK=170, XAXIS=new THREE.Vector3(1,0,0), DIR=new THREE.Vector3(); // vertical launch: ARC = metres until it settles to cruise
// nose along the path since the last frame (unchanged while paused); returns the direction
function point(f,x,y,z){ if(f.p){ DIR.set(x-f.p[0],y-f.p[1],z-f.p[2]); if(DIR.lengthSq()>.01) f.mesh.quaternion.setFromUnitVectors(XAXIS,DIR.normalize()); } f.p=[x,y,z]; f.mesh.position.set(x-px,y,z-pz); return DIR.set(1,0,0).applyQuaternion(f.mesh.quaternion); }
const HGT={m1:70,h1:100,rt:180}, wx=o=>o.x*1852, wz=o=>-o.y*1852, hv=h=>{ const r=(h||0)*Math.PI/180; return [Math.sin(r),-Math.cos(r)]; };
function trail(f,x,y,z,pal,r,life){ const d=Math.hypot(x-f.x,y-f.y,z-f.z); if(d<6) return; const n=d>800?0:Math.min(40,Math.ceil(d/9));
  for(let i=0;i<n;i++){ const k=i/n; puff(f.x+(x-f.x)*k,f.y+(y-f.y)*k,f.z+(z-f.z)*k,1,pal,r,{life,grow:.35,spread:1,side:.6,up:.8,o:pal===SMOKE?.4:undefined}); }
  f.x=x; f.y=y; f.z=z; }
function reset(){ for(const e of shots.values()){ scene.remove(e.l,e.m); e.l.geometry.dispose(); } shots.clear(); for(const f of flying.values()) if(f.mesh) scene.remove(f.mesh); for(const q of counters) scene.remove(q.mesh); flying.clear(); counters=[]; gone=[]; parts.length=0; soft.length=0; decoys.forEach(dropDecoy); decoys.length=0; chaffT=0; seen=null; }
function stepFx(gdt,dt,s){
  stepSoft(gdt);
  const ships=[s,...(s.allies||[])], nearShip=o=>ships.some(u=>Math.hypot(o.x-u.x,o.y-u.y)<.5), first=!seen;
  const launch=(x,y,z,L)=>{ const a=L||[0,1,0]; // booster blast along the launch axis, backblast, and a smoke cloud that hangs and drifts
    puff(x,y,z,14,FIRE,1.5,{side:1.5,life:.4,vx:a[0]*28,vy:a[1]*28,vz:a[2]*28,spread:.6}); puff(x,y,z,8,FIRE,1.2,{side:2,life:.3,vx:-a[0]*14,vy:-a[1]*14+2,vz:-a[2]*14,spread:.6});
    puff(x,y,z,26,SMOKE,2.4,{side:5,up:2,life:8,grow:.4,spread:3,vx:a[0]*9,vy:a[1]*9,vz:a[2]*9,drag:.6}); puff(x,y,z,10,SMOKE,3.2,{side:3,life:10,grow:.35,spread:5,vx:-a[0]*4,vz:-a[2]*4,drag:.4}); };
  // m0s and torpedoes
  const live=new Set();
  for(const m of s.m0s||[]){ live.add(m.uid); let f=flying.get(m.uid);
    if(!f){ const born=!first&&nearShip(m); f={age:born?0:9,dead:m.state==="dead",x:wx(m),y:0,z:wz(m)}; f.y=m.w==="tor"?.3:HGT[m.w]||20; flying.set(m.uid,f); if(born){ if(m.w==="tor") splash(f.x,f.z); else{ const a=f.from=mount(s,m,VLS); f.x=a.x; f.y=a.y; f.z=a.z; launch(a.x,a.y,a.z,a.L); } } }
    f.m=m; f.age+=gdt;
    if(m.state==="dead"){ if(!f.dead){ f.dead=true; explode(f.x,f.y,f.z); } if(f.mesh){ scene.remove(f.mesh); f.mesh=null; } continue; }
    const tor=m.w==="tor", cruise=HGT[m.w]||20; let x=wx(m), z=wz(m), y=tor?.3:cruise;
    if(f.from&&!tor){ const a0=f.from, ox=x-a0.ox, oz=z-a0.oz, d=Math.hypot(ox,oz), u=d/ARC; // climbs straight up first, then tips over toward the target
      if(u<1){ const k=u*(2-u)*u, a=d?k*ARC/d:0; x=a0.x+(a0.ox-a0.x)*u+ox*a; z=a0.z+(a0.oz-a0.z)*u+oz*a; y=a0.y+(cruise-a0.y)*u; const L=a0.L; if(L){ const e=4050*u*(1-u)*(1-u); x+=L[0]*e; y+=L[1]*e; z+=L[2]*e; } else y+=PEAK*Math.sin(Math.PI*Math.sqrt(u))**2; } else f.from=null; } // canister launch: leaves along the launcher axis, eases onto the track; vertical cells climb straight up first
    if(tor) trail(f,x,y,z,FOAM,1.1,14);
    else{ if(!f.mesh){ f.mesh=m0Mesh(); const h=hv(m.hdg); f.mesh.quaternion.setFromUnitVectors(XAXIS,DIR.set(h[0],0,h[1])); if(f.from) f.mesh.quaternion.setFromUnitVectors(XAXIS,f.from.L?DIR.set(...f.from.L):DIR.set(0,1,0)); }
      const v=point(f,x,y,z); f.mesh.scale.setScalar(thermalOn?3.5:1);
      if(gdt){ puff(x-v.x*4,y-v.y*4,z-v.z*4,thermalOn?6:2,FIRE,thermalOn?2.2:.9,{life:thermalOn?.3:.12,spread:.4,ico:true}); trail(f,x,y,z,SMOKE,1.4,5); } } }
  for(const [id,f] of flying) if(!live.has(id)){ if(!f.dead) gone.push({f,t:0}); if(f.mesh) scene.remove(f.mesh); flying.delete(id); }
  gone=gone.filter(g=>(g.t+=dt)<1.5);
  // interceptors (no stable id between updates: matched by position)
  const old=counters; counters=[];
  for(const q of s.counters||[]){ if(q.t>0||q.wait) continue; let i=old.findIndex(o=>Math.hypot(o.sx-q.x,o.sy-q.y)<.3), f;
    if(i>=0) f=old.splice(i,1)[0];
    else{ const born=!first&&nearShip(q); const a=born?mount(s,q,q.lr?VLS:AFT):null; f={x:a?a.x:wx(q),y:a?a.y:350,z:a?a.z:wz(q),from:a,mesh:m0Mesh()}; if(a) launch(a.x,a.y,a.z); }
    f.sx=q.x; f.sy=q.y; let x=wx(q), z=wz(q), d=1e6;
    const a0=f.from; if(a0){ d=Math.hypot(x-a0.ox,z-a0.oz); const k=Math.max(0,1-d/600); x+=(a0.x-a0.ox)*k; z+=(a0.z-a0.oz)*k; } // leaves from the launcher, then joins the sim's track
    let rem=1e9, th=20; for(const t of flying.values()) if(!t.dead&&t.m.w!=="tor"){ const r=Math.hypot(t.x-x,t.z-z); if(r<rem){ rem=r; th=t.y; } }
    const y=Math.min((a0?a0.y:10)+d*.8,350,th+rem*.5); // straight diagonal climb, then direct down to the target
    if(!f.p){ const h=hv(q.hdg); f.mesh.quaternion.setFromUnitVectors(XAXIS,DIR.set(h[0],f.from?.8:0,h[1]).normalize()); }
    point(f,x,y,z); trail(f,x,y,z,SMOKE,1,4); counters.push(f); }
  for(const o of old) scene.remove(o.mesh);
  if(ship.userData.tur&&s.guns) ship.userData.tur.forEach((t,i)=>{ const q=s.guns[i]; if(q){ t.g.rotation.y=-q.brg*Math.PI/180; t.el.rotation.z=q.el*Math.PI/180; } }); // turret bearing from the bow (clockwise), barrel elevation
  if(aft){ const q=[...(s.counters||[])].reverse().find(q=>!q.lr&&Math.hypot(q.x-s.x,q.y-s.y)<25); const want=q?(90-q.hdg)*Math.PI/180-yaw:Math.PI;
    aft.rotation.y+=Math.atan2(Math.sin(want-aft.rotation.y),Math.cos(want-aft.rotation.y))*Math.min(1,dt*4); }
  // gun fire (HD7): muzzle flash on a new shot, a bright shell on an arc, splash or burst at the impact point
  { const g=s.gunSeq||0; if(seen&&seen.gun!==undefined&&g!==seen.gun&&s.aimNow){ const sh=(s.shells||[])[(s.shells||[]).length-1], t=ship.userData.tur&&ship.userData.tur[sh?sh.i:0]; ship.updateMatrixWorld(true); const v=new THREE.Vector3(), d=new THREE.Vector3(); const b=hv(s.aimNow.brg), flash=(X,Y,Z,d,k)=>{ puff(X,Y,Z,7,FIRE,.7*k,{side:1,life:.16,vx:d.x*30,vy:d.y*30,vz:d.z*30}); puff(X,Y,Z,1,FIRE,1.5*k,{life:.09}); puff(X+d.x,Y+d.y,Z+d.z,9,SMOKE,1*k,{side:1.5,life:4,grow:.6,vx:d.x*9,vy:d.y*9+.6,vz:d.z*9,drag:1.2,spread:.5}); };
      if(t&&t.tw){ t.el.localToWorld(d.set(1,0,0)); t.el.getWorldPosition(v); d.sub(v).normalize(); for(const z of [-t.tw,t.tw]){ const p=t.el.localToWorld(new THREE.Vector3(5.4,-.05,z)); flash(p.x+px,p.y,p.z+pz,d,1); } } // twin barrels: one flash at each muzzle, thrown along the barrel
      else{ if(t) t.mz.getWorldPosition(v); else v.set(0,12,0); d.set(b[0],.15,b[1]).normalize(); flash(v.x+px,v.y,v.z+pz,d,2.2); }
    }
    { const NP=20, TAIL=450, WID=1.8, now=new Set(), pos=(e,f)=>{ const w=Math.max(0,1-f); return [(e.sx+(e.tx-e.sx)*f)*1852-px+e.ox*w,4*f*(1-f)*e.pk+12+e.oy*w,-(e.sy+(e.ty-e.sy)*f)*1852-pz+e.oz*w]; }; // straight from the muzzle to the impact point: the muzzle offset fades out over the whole flight // streak = tapered ribbon facing the camera, TAIL m long behind a shell (steel body, brass-coloured tip)
      for(const q of s.shells||[]){ now.add(q.id); let e=shots.get(q.id); if(!e){ const g=new THREE.BufferGeometry(); g.setAttribute("position",new THREE.BufferAttribute(new Float32Array((NP+1)*6),3)); const ix=[]; for(let k=0;k<NP;k++){ const i=k*2; ix.push(i,i+1,i+2,i+1,i+3,i+2); } g.setIndex(ix);
          const l=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.9,depthWrite:false,fog:false,side:THREE.DoubleSide})); l.frustumCulled=false; scene.add(l);
          const m=new THREE.Group(); const body=new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.2,6,10),new THREE.MeshBasicMaterial({color:0x7d858c})), tip=new THREE.Mesh(new THREE.ConeGeometry(1.2,3.5,10),new THREE.MeshBasicMaterial({color:0xc9a24a})); tip.position.y=4.75; m.add(body,tip); m.frustumCulled=false; scene.add(m);
          e={l,m,f:q.f,qf:q.f,err:0,fade:0,ox:0,oy:0,oz:0}; shots.set(q.id,e);
          const t=ship.userData.tur&&ship.userData.tur[q.i]; if(t){ ship.updateMatrixWorld(true); const p=new THREE.Vector3(); if(t.tw){ p.set(5.4,-.05,q.b?t.tw:-t.tw); t.el.localToWorld(p); } else t.mz.getWorldPosition(p); e.ox=p.x-(q.sx*1852-px); e.oy=p.y-12; e.oz=p.z-(-q.sy*1852-pz); } }
        Object.assign(e,{sx:q.sx,sy:q.sy,tx:q.tx,ty:q.ty,pk:q.pk}); if(q.f!==e.qf){ e.qf=q.f; e.err=q.f-e.f; } e.f=Math.min(1,e.f+gdt*q.r); { const c=e.err*Math.min(1,dt*4); e.f+=c; e.err-=c; } } // runs on between host samples; each new sample's error fades out instead of snapping
      for(const [id,e] of shots){ if(!now.has(id)){ e.f=1; e.fade+=dt; e.m.visible=false; e.l.material.opacity=.9*Math.max(0,1-e.fade/.8); if(e.fade>=.8){ scene.remove(e.l,e.m); e.l.geometry.dispose(); shots.delete(id); continue; } }
        const D=Math.hypot(e.tx-e.sx,e.ty-e.sy)*1852||1, f1=e.f, f0=Math.max(0,f1-TAIL/D), a=e.l.geometry.attributes.position, P=[]; for(let k=0;k<=NP;k++) P.push(pos(e,f0+(f1-f0)*k/NP));
        for(let k=0;k<=NP;k++){ const p=P[k], n=P[Math.min(NP,k+1)], o=P[Math.max(0,k-1)], tx=n[0]-o[0], ty=n[1]-o[1], tz=n[2]-o[2], vx=p[0]-cam.position.x, vy=p[1]-cam.position.y, vz=p[2]-cam.position.z;
          let sx=ty*vz-tz*vy, sy=tz*vx-tx*vz, sz=tx*vy-ty*vx; const l=Math.hypot(sx,sy,sz)||1, w=WID/2*k/NP/l; a.setXYZ(k*2,p[0]+sx*w,p[1]+sy*w,p[2]+sz*w); a.setXYZ(k*2+1,p[0]-sx*w,p[1]-sy*w,p[2]-sz*w); } a.needsUpdate=true;
        if(e.m.visible){ const h=P[NP], b=P[NP-1]; e.m.position.set(h[0],h[1],h[2]); DIR.set(h[0]-b[0],h[1]-b[1],h[2]-b[2]).normalize(); e.m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),DIR); } } }
    const im=s.gunImp; if(im&&seen&&seen.imp!==undefined&&im.seq!==seen.imp){ if(im.hit) explode(wx(im),9,wz(im)); else splash(wx(im),wz(im)); } }
  // hit and miss results arrive as messages
  const onShip=u=>{ const h=hv(u.hdg), k=rnd(-50,50); return [wx(u)+h[0]*k,wz(u)+h[1]*k]; };
  if(seen){
    if(s.hitSeq!==seen.hit){ const a=/> (\S+)/.exec(s.hitMsg), u=a?(s.allies||[]).find(v=>String(v.id)===a[1]):s;
      if(u){ const [x,z]=onShip(u); if(/HIT/.test(s.hitMsg)) explode(x,9,z); else splash(x+rnd(30,70),z+rnd(30,70)); } }
    if(s.strikeSeq!==seen.strike){ const g=gone.pop(); if(g){ if(/HIT/.test(s.strikeMsg)) explode(g.f.x,9,g.f.z); else splash(g.f.x,g.f.z); } }
    if(s.chaff<seen.chaff){ chaffT=2; }
    if(s.noise<seen.noise){ const h=hv(s.hdg); const x=wx(s)-h[0]*120, z=wz(s)-h[1]*120; decoy(x,z); for(let i=0;i<60;i++) mote(x+rnd(-3,3),.5,z+rnd(-3,3),{vx:rnd(-5,5),vz:rnd(-5,5),vy:rnd(6,18),g:12,s:rnd(1,2.6),grow:1.2,o:.8,life:2.6,kind:0}); }
  }
  seen={gun:s.gunSeq||0,imp:s.gunImp?s.gunImp.seq:0,hit:s.hitSeq,strike:s.strikeSeq,chaff:s.chaff,noise:s.noise};
  const h=hv(s.hdg);
  // chaff: each round bursts into a soft grey bloom, then a cloud of foil that glints as it sinks
  if(chaffT>0&&gdt){ const first=chaffT===2; chaffT-=gdt;
    for(const [k,m] of [[-1,0],[1,0],[0,-1],[0,1]]){ const x=wx(s)-h[1]*90*k+h[0]*120*m, z=wz(s)+h[0]*90*k+h[1]*120*m, spread=(y,o)=>{ const a=rnd(0,6.283), v=rnd(0,o.v); mote(x+rnd(-4,4),y+rnd(-4,4),z+rnd(-4,4),Object.assign(o,{vx:Math.cos(a)*v,vz:Math.sin(a)*v})); };
      if(first){ for(let i=0;i<14;i++) spread(150,{v:16,vy:rnd(-5,9),g:.5,drag:1.1,sink:1.2,s:rnd(7,13),grow:.7,o:.5,life:rnd(9,13),kind:0}); }
      const c=gdt*110; for(let i=Math.floor(c+Math.random());i>0;i--) spread(150,{v:30,vy:rnd(-8,14),g:2,drag:1.2,sink:rnd(2,4),s:rnd(.45,.9),grow:0,o:.95,life:rnd(7,12),kind:1}); } }
  // close-in gun: tracers toward the engaged m0
  const tg=s.c1!=null&&flying.get(s.c1);
  if(tg&&!tg.dead&&gdt){ const x=wx(s)+h[0]*30, z=wz(s)+h[1]*30, dx=tg.x-x, dy=tg.y-18, dz=tg.z-z, d=Math.hypot(dx,dy,dz)||1, v=900;
    for(let i=0;i<3;i++){ const k=rnd(0,40); puff(x+dx/d*k,18+dy/d*k,z+dz/d*k,1,FIRE,.6,{vx:dx/d*v+rnd(-8,8),vz:dz/d*v+rnd(-8,8),life:Math.min(1.6,d/v),ico:true}); const q=parts[parts.length-1]; q.vy=dy/d*v+rnd(-8,8); } }
  // damage on own ship: a fire per lost station, heavy smoke when sinking
  const spots=s.sunk?(sunkT<12?[30,5,-20,-55]:[]):[20,-28,45,-60].slice(0,s.damage||0);
  for(const k of spots) if(gdt){ const x=wx(s)+h[0]*k, z=wz(s)+h[1]*k; if(Math.random()<gdt*14) puff(x,13,z,1,BLACK,2.6,{up:5,side:1.2,vx:3,life:12,grow:.5,drag:.25}); if(Math.random()<gdt*18) puff(x,11,z,1,FIRE,1.6,{up:5,side:1,life:.5,spread:2}); }
  // move and draw
  let n=0;
  for(let i=0;i<parts.length;i++){ const q=parts[i]; q.a+=gdt; if(q.a>q.life||q.y<-1) continue; q.vy-=q.g*gdt; q.x+=q.vx*gdt; q.y+=q.vy*gdt; q.z+=q.vz*gdt; parts[n]=q;
    const r=q.s*(1+q.a*q.grow)*Math.min(1,(q.life-q.a)/(q.life*.3)); sM.makeScale(r,r,r).setPosition(q.x-px,q.y,q.z-pz); fxM.setMatrixAt(n,sM); fxM.setColorAt(n++,q.c); }
  parts.length=n; fxM.count=n; fxM.instanceMatrix.needsUpdate=fxM.instanceColor.needsUpdate=true;
}
// ---- terrain: the scopes' coastlines (Sim.LAND) with real heights (terrain.js). Built in grid tiles around own ship, fine near, coarse far; haze hides the rest ----
const NM=1852, SEE=55000, FINE=14000, landM=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
const farM=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,opacity:.8,blending:THREE.NoBlending}); // alpha .8 = no dark outline far off
const GROUND=[[9,0xc2b694],[120,0x7f8a5c],[320,0x6b7a50],[600,0x77735a],[950,0x8a8378],[1e9,0xaaa59c]].map(([h,c])=>[h,new THREE.Color(c).multiplyScalar(.68)]);
scene.fog=new THREE.Fog(0xccdeeb,400,9000); const FOG_N=400, FOG_F=9000; // same haze colour and onset as the sea shader, so far ships and land fade with the water; thermal sees through it
const tiles=new Map();
function cut(p,axis,v,keep){ const out=[]; for(let i=0;i<p.length;i++){ const a=p[i], b=p[(i+1)%p.length], A=(a[axis]-v)*keep, B=(b[axis]-v)*keep;
  if(A>=0) out.push(a); if((A<0&&B>0)||(A>0&&B<0)){ const k=A/(A-B), q=[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k]; q[axis]=v; out.push(q); } } return out; }
const strip=(p,axis,lo,hi)=>cut(cut(p,axis,lo,1),axis,hi,-1);
function tileGeo(i,j,step){ const T=window.Terrain, s=T.cell*step, size=T.cell*T.n, x0=i*size, y0=j*size, pos=[], col=[], nor=[];
  const grid=v=>Math.abs(v/s-Math.round(v/s))<1e-6;
  let edges=[], seen=new Map();
  // ground height: the real one, held down near the shore so it slopes into the water
  const ground=(x,y)=>{ let m=1e9; for(const [ax,ay,ex,ey] of edges){ const t=Math.max(0,Math.min(1,((x-ax)*ex+(y-ay)*ey)/(ex*ex+ey*ey||1))); m=Math.min(m,Math.hypot(x-ax-ex*t,y-ay-ey*t)); }
    return Math.min(Math.max(.2,T.height(x,y)),.2+m*NM*.3); };
  const at=q=>{ const k=q[0].toFixed(6)+","+q[1].toFixed(6); let v=seen.get(k); if(v) return v;
    const e=.03, h=grid(q[0])&&grid(q[1])?ground(q[0],q[1]):.2, gx=(ground(q[0]+e,q[1])-ground(q[0]-e,q[1]))/(2*e*NM), gy=(ground(q[0],q[1]+e)-ground(q[0],q[1]-e))/(2*e*NM), l=Math.hypot(gx,1,gy);
    let n=1; while(n<GROUND.length-1&&h>GROUND[n][0]) n++;
    const [h0,c0]=GROUND[n-1], [h1,c1]=GROUND[n], f=Math.max(0,Math.min(1,(h-h0)/(Math.min(h1,1400)-h0))), c=c0.clone().lerp(c1,f);
    v={p:[(q[0]-x0)*NM,h,-(q[1]-y0)*NM],n:[-gx/l,1/l,gy/l],c:[c.r,c.g,c.b]}; seen.set(k,v); return v; };
  function tri(...vs){ for(const v of vs){ pos.push(...v.p); nor.push(...v.n); col.push(...v.c); } }
  const wall=(a,b)=>{ const A=at(a), B=at(b), low=v=>({p:[v.p[0],-1,v.p[2]],n:v.n,c:v.c}); tri(A,B,low(B)); tri(A,low(B),low(A)); };
  for(const L of window.Sim.LAND){ const B=L.box; if(B[2]<x0||B[0]>x0+size||B[3]<y0||B[1]>y0+size) continue;
    const isle=strip(strip(L.p,0,x0,x0+size),1,y0,y0+size); if(isle.length<3) continue;
    edges=L.p.map((q,n)=>{ const r=L.p[(n+1)%L.p.length]; return [q[0],q[1],r[0]-q[0],r[1]-q[1]]; }); seen=new Map();
    for(let r=0;r<T.n/step;r++){ const ly=y0+r*s, row=strip(isle,1,ly,ly+s); if(row.length<3) continue;
      for(let c=0;c<T.n/step;c++){ const lx=x0+c*s, p=strip(row,0,lx,lx+s).filter((q,n,l)=>{ const o=l[(n+l.length-1)%l.length]; return Math.hypot(q[0]-o[0],q[1]-o[1])>1e-7; }); if(p.length<3) continue;
        let area=0; for(let n=0;n<p.length;n++){ const a=p[n], b=p[(n+1)%p.length]; area+=a[0]*b[1]-b[0]*a[1]; } if(Math.abs(area)<1e-8) continue;
        const v=p.map(at);
        for(const [a,b,c2] of THREE.ShapeUtils.triangulateShape(p.map(q=>new THREE.Vector2(q[0],q[1])),[])) tri(v[a],v[b],v[c2]);
        for(let n=0;n<p.length;n++){ const m=(n+1)%p.length, a=p[n], b=p[m];
          const onGrid=ax=>Math.abs(a[ax]-b[ax])<1e-7&&grid(a[ax]), border=(onGrid(0)&&(Math.abs(a[0]-x0)<1e-6||Math.abs(a[0]-x0-size)<1e-6))||(onGrid(1)&&(Math.abs(a[1]-y0)<1e-6||Math.abs(a[1]-y0-size)<1e-6));
          if(border) wall(a,b); } } } } // walls only on tile edges (hides gaps between fine and coarse); the shore itself slopes to the water
  if(!pos.length) return null;
  const g=new THREE.BufferGeometry(); g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3)); g.setAttribute("color",new THREE.Float32BufferAttribute(col,3)); g.setAttribute("normal",new THREE.Float32BufferAttribute(nor,3)); return g; }
const drop=t=>{ if(t.mesh){ scene.remove(t.mesh); t.mesh.geometry.dispose(); } };
function stepLand(s){
  const T=window.Terrain; if(!s.land||!T||!window.Sim){ tiles.forEach(drop); tiles.clear(); return; }
  const size=T.cell*T.n*NM, want=[], keep=new Set(), ci=Math.floor(px/size), cj=Math.floor(-pz/size), R=Math.ceil(SEE/size);
  for(let i=ci-R;i<=ci+R;i++) for(let j=cj-R;j<=cj+R;j++){ const d=Math.hypot(Math.max(i*size-px,0,px-(i+1)*size),Math.max(j*size+pz,0,-pz-(j+1)*size)); if(d>SEE) continue;
    const k=i+","+j, t=tiles.get(k), step=d<(t&&t.step===1?FINE+1500:FINE)?1:4; keep.add(k); if(!t||t.step!==step) want.push({k,i,j,d,step}); }
  for(const [k,t] of tiles) if(!keep.has(k)){ drop(t); tiles.delete(k); }
  want.sort((a,b)=>a.d-b.d); const t0=performance.now();
  for(const w of want){ const g=tileGeo(w.i,w.j,w.step), old=tiles.get(w.k); if(old) drop(old); let mesh=null;
    if(g){ mesh=new THREE.Mesh(g,w.step===1?landM:farM); scene.add(mesh); } tiles.set(w.k,{mesh,step:w.step,i:w.i,j:w.j});
    if(performance.now()-t0>8) break; } // a few tiles per frame, nearest first
  for(const t of tiles.values()) if(t.mesh) t.mesh.position.set(t.i*size-px,0,-t.j*size-pz);
}
const full=new THREE.PlaneGeometry(2,2), flat=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
const bg=new THREE.Scene(); bg.add(new THREE.Mesh(full,back));
const rt=new THREE.WebGLRenderTarget(4,4,{samples:2,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});
const comp=new THREE.ShaderMaterial({transparent:true,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,depthTest:false,depthWrite:false,uniforms:{m:{value:rt.texture},px:{value:new THREE.Vector2()},th:{value:0}},
 vertexShader:"varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }",
 fragmentShader:"precision highp float; varying vec2 v; uniform sampler2D m; uniform vec2 px; uniform float th; void main(){ vec4 c=texture2D(m,v); if(th<.5){ gl_FragColor=c; return; } if(c.a>.5){ if(th>0.){ float l=dot(c.rgb,vec3(.3,.59,.11)); gl_FragColor=vec4(vec3(min(1.,(th>2.5?.62:.5)+l*(th>2.5?.5:.4))),1.); return; } gl_FragColor=vec4(floor(c.rgb*24.+.5)/24.,1.); return; } float a=max(max(texture2D(m,v+vec2(px.x,0.)).a,texture2D(m,v-vec2(px.x,0.)).a),max(texture2D(m,v+vec2(0.,px.y)).a,texture2D(m,v-vec2(0.,px.y)).a)); if(a<.9) discard; gl_FragColor=vec4(.07,.1,.13,1.); }"});
const top=new THREE.Scene(); top.add(new THREE.Mesh(full,comp));
const rt2=new THREE.WebGLRenderTarget(4,4,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
const thM=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{m:{value:rt2.texture},th:{value:1},t:{value:0},res:{value:new THREE.Vector2(360,200)}},
 vertexShader:"varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }",
 fragmentShader:"precision highp float; varying vec2 v; uniform sampler2D m; uniform float th,t; uniform vec2 res; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } void main(){ vec3 c=texture2D(m,v).rgb; float l=dot(c,vec3(.3,.59,.11)); float k=th>2.5?1.6:th>1.5?1.15:1.2; l=clamp((l-.5)*k+.5+(th>2.5?.08:.04),0.,1.); if(th<2.5){ vec2 p=floor(v*res); float n=h(p+floor(t*14.)*7.31); l=mix(l,n,th<1.5?.8:.5); l*=.88+.12*step(.5,fract(p.y*.5)); } gl_FragColor=vec4(th<1.5?l*vec3(.25,1.,.38):vec3(l),1.); }"}), thS=new THREE.Scene(); thS.add(new THREE.Mesh(full,thM));
const dimM=new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,uniforms:{a:{value:0}},vertexShader:"void main(){ gl_Position=vec4(position.xy,0.,1.); }",fragmentShader:"precision highp float; uniform float a; void main(){ gl_FragColor=vec4(0.,0.,0.,a); }"}), dimS=new THREE.Scene(); dimS.add(new THREE.Mesh(full,dimM));
let W=1,H=1;
function size(){ const r=el.getBoundingClientRect(); if(!r.width||!r.height) return; W=r.width; H=r.height; const short=Math.min(LV[lv][1],Math.min(W,H)*(window.devicePixelRatio||1)), k=short/Math.min(W,H);
  const w=Math.round(W*k), h=Math.round(H*k); R.setSize(w,h,false); rt.setSize(w,h); rt2.setSize(w,h); thM.uniforms.res.value.set(w,h); comp.uniforms.px.value.set(1/w,1/h); cam.aspect=W/H; cam.updateProjectionMatrix();
 }
const ro=new ResizeObserver(size); ro.observe(el);
const lines2=el.querySelectorAll("polyline");
function tag(e,line,pt,dx,dy,on){ e.hidden=!on; line.style.display=on?"":"none"; if(!on) return;
  const p=ship.localToWorld(new THREE.Vector3(...pt)).project(cam), x=(p.x+1)/2*W, y=(1-p.y)/2*H;
  const w=e.offsetWidth, h=e.offsetHeight, lx=Math.max(8,Math.min(W-w-64,x+dx-w)), ly=Math.max(8,Math.min(H-h-60,y+dy));
  e.style.left=lx+"px"; e.style.top=ly+"px"; const left=x<lx+w/2, ex=left?lx:lx+w; line.setAttribute("points",ex+","+(ly+h/2)+" "+(ex+(left?-12:12))+","+(ly+h/2)+" "+x+","+y); }
const still=matchMedia("(prefers-reduced-motion: reduce)").matches;
// ---- ship hunits (stage H1): a simple model, on deck at the stern, rotors spin up slowly while the engine starts, then it lifts off and holds over the ship ----
const hunitM=M(0x4d565c), hunitBladeM=M(0x1b1f23), hunits=new Map(), HUNIT_DECK=[-58,6.5,0], FT=.3048;
function makeHUnit(){ const g=new THREE.Group(), add=(geo,m,x,y,z,par)=>{ const o=new THREE.Mesh(geo,m); o.position.set(x,y,z); (par||g).add(o); return o; };
  add(new THREE.BoxGeometry(7.5,2.6,2.4),hunitM,0,1.9,0); add(new THREE.BoxGeometry(7.5,.7,.7),hunitM,-6.8,2.4,0); add(new THREE.BoxGeometry(.5,2,.3),hunitM,-10.3,3,0);
  add(new THREE.BoxGeometry(.4,.5,2.4),hunitBladeM,-.5,.45,0); add(new THREE.BoxGeometry(.3,.4,3.6),hunitBladeM,-1.8,.4,0); // skids
  const rot=new THREE.Group(); rot.position.set(.4,3.5,0); g.add(rot); for(let i=0;i<4;i++){ const b=add(new THREE.BoxGeometry(.5,.06,7.4),hunitBladeM,0,0,0,rot); b.position.set(0,0,0); const pv=new THREE.Group(); rot.add(pv); pv.rotation.y=i*Math.PI/2; pv.add(b); b.position.z=3.7; }
  const tr=new THREE.Group(); tr.position.set(-10.3,3.4,.35); g.add(tr); add(new THREE.BoxGeometry(.12,2,.12),hunitBladeM,0,0,0,tr); add(new THREE.BoxGeometry(.12,.12,2),hunitBladeM,0,0,0,tr);
  g.userData={rot,tr,ang:0}; scene.add(g); return g; }
// waypoint of the hunit being flown: an orange beam and ring at its place, until reached or replaced
let wpm=null;
function stepWp(s,q){ const w=q&&q.state==="air"&&q.wp; if(!w){ if(wpm) wpm.visible=false; return; }
  if(!wpm){ const mat=new THREE.MeshBasicMaterial({color:0xffb02e}); wpm=new THREE.Group(); const beam=new THREE.Mesh(new THREE.CylinderGeometry(6,6,500,6),mat); beam.position.y=250; const ring=new THREE.Mesh(new THREE.TorusGeometry(40,5,4,16),mat); ring.rotation.x=Math.PI/2; ring.position.y=3; wpm.add(beam,ring); scene.add(wpm); }
  wpm.visible=true; wpm.position.set(w.x*1852-px,0,-w.y*1852-pz); }
function stepHUnits(dt,s){ const live=new Set(); ship.updateMatrixWorld();
  for(const q of s.hunits||[]){ if(q.state==="lost"||q.state==="hangar") continue; live.add(q.id); let g=hunits.get(q.id); if(!g){ g=makeHUnit(); hunits.set(q.id,g); }
    const free=(q.state==="air"||q.state==="returning")&&!q.hold&&q.x!==undefined, d0=g.userData;
    const y2=((q.alt||0)+(q.vs||0)*.1)*FT; d0.ay=d0.ay===undefined?y2:d0.ay+(y2-d0.ay)*Math.min(1,dt*8); // height: the sim sends it at 10 Hz, so it is led by the vertical speed and eased, not drawn in steps
    if(free){ // free flight: runs on locally between sim updates (extrapolated, then eased to the sim's value), like the ship
      if(!d0.sm){ d0.sm={x:px+g.position.x,z:pz+g.position.z,h:(d0.hd===undefined?q.hdg:d0.hd)}; }
      const m=d0.sm, tx2=q.x*1852, tz2=-q.y*1852; if(Math.hypot(tx2-m.x,tz2-m.z)>600){ m.x=tx2; m.z=tz2; m.h=q.hdg; }
      const r2=m.h*Math.PI/180, v2=(q.spd||0)*.514444*s.rate*dt; m.x+=Math.sin(r2)*v2; m.z-=Math.cos(r2)*v2; const e2=Math.min(1,dt*.5); m.x+=(tx2-m.x)*e2; m.z+=(tz2-m.z)*e2;
      m.h+=(((q.hdg-m.h)%360+540)%360-180)*Math.min(1,dt*4); d0.hd=m.h;
            g.position.set(m.x-px,d0.ay,m.z-pz); g.rotation.y=(90-m.h)*Math.PI/180; }
    else { const p=ship.localToWorld(new THREE.Vector3(HUNIT_DECK[0],HUNIT_DECK[1],HUNIT_DECK[2])); p.y+=d0.ay; if(d0.sm) d0.off={x:g.position.x-p.x,z:g.position.z-p.z}; // coming in over the deck: the offset from free flight fades out, no jump
      if(d0.off){ const f=Math.exp(-dt*1.2); d0.off.x*=f; d0.off.z*=f; p.x+=d0.off.x; p.z+=d0.off.z; if(Math.hypot(d0.off.x,d0.off.z)<.3) d0.off=null; }
      d0.sm=null; d0.hd=undefined; g.position.copy(p); g.rotation.y=yaw; }
    const w=q.state==="starting"?Math.pow(q.prog||0,2)*32:(q.state==="air"||q.state==="returning")?32:0, d=g.userData; d.ang+=dt*w; d.rot.rotation.y=d.ang; d.tr.rotation.z=d.ang*3; g.visible=true; }
  for(const [id,g] of hunits) if(!live.has(id)){ scene.remove(g); hunits.delete(id); } }
let sunkT=0, T=0, px=null, pz=0, hd=0, sp0=0, heel=0;
function draw(dt,s){
  const kind=use(s.type); if(!still) T+=dt;
  // position and heading run on locally between sim updates and ease toward the sim's values
  const tx=s.x*1852, tz=-s.y*1852;
  if(px===null||Math.hypot(tx-px,tz-pz)>600){ wake.length=spray.length=mist.length=0; reset(); sunkT=s.sunk?40:0; px=tx; pz=tz; hd=s.hdg; sp0=s.spd; heel=0; }
  const dh=(((s.hdg-hd)%360+540)%360-180)*Math.min(1,dt*4); hd+=dh; sp0+=(s.spd-sp0)*Math.min(1,dt*3);
  const v=sp0*.514444*s.rate*dt, r0=hd*Math.PI/180;
  px+=Math.sin(r0)*v; pz-=Math.cos(r0)*v; const e=Math.min(1,dt*.5); px+=(tx-px)*e; pz+=(tz-pz)*e;
  // turning tilt: the ship leans out of the turn (right turn = lean to port), more at speed
  const lean=s.rate&&dt?Math.max(-.14,Math.min(.14,-dh/(dt*s.rate)*Math.abs(sp0)*.0018)):0; heel+=(lean-heel)*Math.min(1,dt*1.5);
  yaw=(90-hd)*Math.PI/180;
  if(s.menu){ if(!mFrame){ mFrame=true; follow=false; preset=null; ev=.1; dist=185; const r=s.hdg*Math.PI/180; az=Math.atan2(-Math.cos(r),Math.sin(r))+.55; } } // menu scene: fixed bow-quarter view, the ship comes toward the screen
  if(preset){ az=follow?preset[0]:preset[0]-yaw; preset=null; }
  const sw=s.sway&&!still?1:0; ship.rotation.set(heel+Math.sin(T*.8)*.022*sw,yaw,Math.sin(T*.55)*.006*sw);
  if(spin&&s.radar) spin.rotation.y+=dt*1.6;
  const gdt=dt*Math.min(s.rate,4);
  const bowX=(made[kind]&&made[kind].bow)||73;
  { const bw=made[kind]&&made[kind].bw; if(bw){ const wg=made[kind].wg; wg.position.set(ship.position.x,0,ship.position.z); wg.rotation.set(0,ship.rotation.y,0); wg.visible=sunkT<1; const rn=Math.min(1,Math.max(0,sp0-3)/27), tn=Math.max(-1,Math.min(1,-heel/.1)); const rl=ship.rotation.x; if(made[kind].strip){ made[kind].strip.visible=rn<.25; made[kind].F.sel(rl); } bw.forEach((o,j)=>{ const m=Math.max(.3,Math.min(2,1-.9*(j?1:-1)*tn)); o.visible=rn>.04; o.material.uniforms.H.value=Math.max(.01,2.5*rn*rn*m); if(o.visible) o.userData.upd(rl); }); } }
  stepWake(dt*s.rate,Math.min(1,Math.max(0,sp0)/30),kind==="ddg51"?64:kind==="pr956"?74:kind==="pr11551"?78:82); stepSpray(gdt,sp0,bowX,made[kind]&&made[kind].F,ship.rotation.x);
  stepFx(gdt,dt,s); stepLand(s); stepUnits(dt,s);
  sunkT=s.sunk?Math.min(40,sunkT+gdt):0; ship.position.y=-sunkT*1.25; // 50 m down: the mastheads go under too
  if(s.sunk) ship.rotation.set(0,yaw,0); ship.updateMatrixWorld();
  stepHUnits(dt,s); { const hg=s.hunitCam&&hunits.get(s.hunitCam)||null; if(!!hg!==hm){ hm=!!hg; dist=hm?70:280; preset=null; } if(hg) aim.set(hg.position.x,hg.position.y+2,hg.position.z); else aim.set(0,s.menu?26:11,0);
    const hb=$(".hc"), t=s.hunitAir?(hm?"Ship":"{{huT}}"):""; hb.hidden=!t||!s.cap; if(t&&hb.textContent!==t) hb.textContent=t;
    const fq=hm&&(s.hunits||[]).find(q=>q.id===s.hunitCam), lb=$(".ld"), lt=fq?(fq.state==="returning"?"Cancel land":"Land"):""; lb.hidden=!lt||!s.cap; if(lt&&lb.textContent!==lt) lb.textContent=lt; stepWp(s,fq); }
  scp=s.scope||null; { const th=scp&&scp.thermal?Math.max(1,Math.min(3,scp.gen|0||1)):0; comp.uniforms.th.value=th; dimM.uniforms.a.value=th?(th>2?.72:.6):0; thM.uniforms.th.value=th; thM.uniforms.t.value=T; scene.fog.near=th?1e8:FOG_N; scene.fog.far=th?1e9:FOG_F; thermalOn=th>0; } place(); ship.updateMatrixWorld();
  if(!scp){ const w=cam.getWorldDirection(new THREE.Vector3()); camDir={brg:(Math.atan2(w.x,-w.z)*180/Math.PI+360)%360, el:Math.asin(Math.max(-1,Math.min(1,w.y)))*180/Math.PI}; } // where the normal camera looks, for the binoculars
  const U=back.uniforms, wrap=x=>((x%20000)+20000)%20000;
  U.t.value=T%3600; U.off.value.set(wrap(px),wrap(pz)); U.rot.value.set(Math.cos(yaw),Math.sin(yaw));
  U.bow.value=bowX; U.run.value=Math.min(1,Math.abs(s.spd)/30); U.turn.value=Math.max(-1,Math.min(1,-heel/.1));
  U.eye.value.copy(cam.position); U.inv.value.multiplyMatrices(cam.matrixWorld,cam.projectionMatrixInverse);
  R.setRenderTarget(rt); R.setClearColor(0,0); R.clear(); R.render(scene,cam);
  const tm=thM.uniforms.th.value>0; R.setRenderTarget(tm?rt2:null); R.clear(); R.render(bg,flat); R.render(sea2,cam); if(dimM.uniforms.a.value>0) R.render(dimS,flat); R.render(top,flat); if(tm){ R.setRenderTarget(null); R.clear(); R.render(thS,flat); }
  { const u=look!==null&&others.get(look), t=u?(u.q.mine&&u.q.name?u.q.name+" \u00b7 ":"")+"BRG "+String(Math.round(brgOf(u))%360).padStart(3,"0")+" \u00b7 "+Math.round(zoom)+"\u00d7":"Own ship", e=$(".who"); if(e.textContent!==t) e.textContent=t; }
  const sp=kind==="dd963", t1=$(".t1"); if(t1.textContent!==s.name) t1.textContent=s.name;
  tag(t1,lines2[0],sp?[25.1,38.5,0]:kind==="ddg51"?[16,43,0]:kind==="cg47"?[22.5,35,0]:kind==="pr956"?[28,22,0]:kind==="pr11551"?[12,40,0]:[12,33,0],-70,-30,!s.sunk&&look===null&&!hm); tag($(".t2"),lines2[1],sp?[-4.6,39.5,0]:kind==="ddg51"?[17,32,0]:kind==="cg47"?[-5,47,0]:kind==="pr956"?[-17,37,0]:kind==="pr11551"?[-25,24,0]:[-10,19,0],170,-30,s.radar&&!s.sunk&&look===null&&!hm);
}
const P=new Map(); let gap=0;
const clampD=d=>Math.max(hm?25:150,Math.min(hm?800:3000,d));
cv.onpointerdown=e=>{ cv.setPointerCapture(e.pointerId); P.set(e.pointerId,[e.clientX,e.clientY]); gap=0; };
cv.onpointermove=e=>{ const o=P.get(e.pointerId); if(!o) return; const dx=e.clientX-o[0], dy=e.clientY-o[1]; P.set(e.pointerId,[e.clientX,e.clientY]);
  if(look!==null){ if(P.size===2){ const [a,b]=[...P.values()], g=Math.hypot(a[0]-b[0],a[1]-b[1]); if(gap&&g) zoom=Math.max(1,Math.min(40,zoom*g/gap)); gap=g; } return; }
  if(P.size===1){ az+=dx*.008; ev=Math.max(.03,Math.min(1.45,ev+dy*.005)); }
  else { const [a,b]=[...P.values()], g=Math.hypot(a[0]-b[0],a[1]-b[1]); if(gap&&g) dist=clampD(dist*gap/g); gap=g; } };
cv.onpointerup=cv.onpointercancel=e=>{ P.delete(e.pointerId); gap=0; };
cv.onwheel=e=>{ e.preventDefault(); if(look!==null) zoom=Math.max(1,Math.min(40,zoom/(1+e.deltaY*.001))); else dist=clampD(dist*(1+e.deltaY*.001)); };
const camUi=()=>{ $(".cam").classList.toggle("on",follow); $(".cam").title=follow?"Camera: follow":"Camera: free"; };
$(".ld").onclick=()=>{ if(window.View3d.onLand) window.View3d.onLand(); };
$(".hc").onclick=()=>{ if(window.View3d.onHUnit) window.View3d.onHUnit(); };
$(".cam").onclick=()=>{ az+=follow?-yaw:yaw; follow=!follow; try{ localStorage.setItem("emcon.cam3d",follow?"follow":"free"); }catch(e){} camUi(); }; camUi();
$(".prev").onclick=()=>cycleLook(-1); $(".next").onclick=()=>cycleLook(1); $(".who").onclick=()=>{ look=null; };
return {draw,size,setQ(){ size(); },dispose(){ tiles.forEach(drop); ro.disconnect(); R.dispose(); R.forceContextLoss(); }};
}
// main menu scene: the selected hull sails a fixed course (no sim); menuF() returns its type id
let menuF=null, mS=null;
function menuState(dt){ const t=menuF()||"dd963"; if(!mS) mS={menu:true,type:t,name:t,x:0,y:0,hdg:80,spd:15,rate:1,sway:true,radar:false,land:false,close:false,sunk:false,cap:false,hunitAir:false,hunits:[],units:[],counters:[],m0s:[],allies:[],shells:[],guns:null,damage:0,noise:0,chaff:0,c1:null,hitSeq:0,hitMsg:"",strikeSeq:0,strikeMsg:"",gunSeq:0,gunImp:null,aimNow:null,scope:null,hunitCam:null};
  mS.type=mS.name=t; const r=mS.hdg*Math.PI/180; mS.x+=Math.sin(r)*mS.spd/3600*dt; mS.y+=Math.cos(r)*mS.spd/3600*dt; return mS; }
function menu(on,f){ if(on){ if(menuF){ menuF=f||menuF; return; } if(raf) close(); menuF=f; mS=null; open(); if(el) el.classList.add("menu"); } else if(menuF){ menuF=null; mS=null; close(); } }
let camDir=null; // set by draw()
let last=0;
function frame(ms){
  raf=requestAnimationFrame(frame); if(ms-last<11) return; /* 60 fps (90 on a 90 Hz screen) */ const dt=Math.min(.1,(ms-last)/1000); last=ms;
  const s=menuF?menuState(dt):get(); if(s.close) return close();
  if(!gl){ if(!window.THREE) return; try{ gl=build(); gl.size(); }catch(e){ console.warn(e); cancelAnimationFrame(raf); raf=0; return fail("This device could not start 3D graphics."); } }
  gl.draw(dt,s);
}
function open(){
  if(!el) dom(); if(raf) return; el.hidden=false; el.querySelector(".err").hidden=true;
  if(!window.THREE&&!document.getElementById("threeJs")){ const e=document.createElement("script"); e.id="threeJs"; e.src="three.min.js"; e.onerror=()=>{ e.remove(); cancelAnimationFrame(raf); raf=0; fail("The 3D library did not load."); }; document.head.appendChild(e); }
  if(!window.Terrain&&!document.getElementById("terrJs")){ const e=document.createElement("script"); e.id="terrJs"; e.src="terrain.js"; e.onerror=()=>e.remove(); document.head.appendChild(e); }
  raf=requestAnimationFrame(frame);
}
function close(){ cancelAnimationFrame(raf); raf=0;
  if(gl){ gl.dispose(); gl=null; } // give the WebGL context and its memory back while the 2D screens are up
  if(el){ el.remove(); el=null; } }
window.View3d={init(f){ get=f; }, quality:()=>lv, setQuality(i){ lv=Math.max(0,Math.min(2,i|0)); try{ localStorage.setItem("emcon.pix",String(lv)); }catch(e){} if(gl) gl.setQ(); }, open, close, menu, isOpen:()=>!!raf, camView:()=>raf?camDir:null };
})();
