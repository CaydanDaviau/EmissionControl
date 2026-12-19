// Main menu background: a real AI-vs-AI battle (Sim) shown like the in-game expanded scope, from one blue ship. Always on, whatever the settings.
(function(){
"use strict";
const Sim=window.Sim, Lobby=window.Lobby, SPEED=15, HALF=45, M=20, Z=1.6, SOFT=1/3; // game speed, nm from the centre to the near screen edge, canvas bleed (hides the blurred border), zoom of lines and symbols (so they survive the blur), SOFT is the blur buffer's share of screen size
const COL={ally:"#4da3ff",unk:"#ffd83a",host:"#ff4a4a"}, TAU=Math.PI*2;
const cv=document.getElementById("menuRadar"), big=document.createElement("canvas"), g=big.getContext("2d");
// Blur on the GPU (a CSS filter lags phones, reading pixels back to blur them in JS was slow too): the scope drawn on `big` is halved,
// blurred sideways then downwards at that size, then stretched smoothly onto `cv`. Gaussian, no blocks.
const gl=cv.getContext("webgl",{alpha:false,antialias:false,depth:false});
let tex=null, half=null, side=null, uStep=null;
function glInit(){
  const sh=(type,src)=>{ const s=gl.createShader(type); gl.shaderSource(s,src); gl.compileShader(s); return s; };
  const pr=gl.createProgram();
  gl.attachShader(pr,sh(gl.VERTEX_SHADER,"attribute vec2 p; varying vec2 v; void main(){ v=p*.5+.5; gl_Position=vec4(p,0.,1.); }"));
  gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,`precision mediump float; uniform sampler2D t; uniform vec2 d; varying vec2 v;
    void main(){ if(d==vec2(0.)){ gl_FragColor=texture2D(t,v); return; }
      gl_FragColor=texture2D(t,v)*.2870+(texture2D(t,v+d*1.32)+texture2D(t,v-d*1.32))*.3266+(texture2D(t,v+d*3.)+texture2D(t,v-d*3.))*.0299; }`));
  gl.linkProgram(pr); gl.useProgram(pr); uStep=gl.getUniformLocation(pr,"d");
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  const texture=()=>{ const x=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,x);
    for(const [k,val] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D,k,val);
    return x; };
  const buffer=()=>({tex:texture(),fb:gl.createFramebuffer(),w:0,h:0});
  tex=texture(); half=buffer(); side=buffer(); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
}
function size(b,w,h){ if(b.w===w&&b.h===h) return; b.w=w; b.h=h;
  gl.bindTexture(gl.TEXTURE_2D,b.tex); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.bindFramebuffer(gl.FRAMEBUFFER,b.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,b.tex,0); }
function pass(src,dst,dx,dy){ gl.bindFramebuffer(gl.FRAMEBUFFER,dst?dst.fb:null); gl.viewport(0,0,dst?dst.w:cv.width,dst?dst.h:cv.height);
  gl.bindTexture(gl.TEXTURE_2D,src); gl.uniform2f(uStep,dx,dy); gl.drawArrays(gl.TRIANGLES,0,3); }
function blur(){
  const w=Math.round(big.width/2), h=Math.round(big.height/2);
  size(half,w,h); size(side,w,h);
  gl.bindTexture(gl.TEXTURE_2D,tex); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,big);
  pass(tex,half,0,0); pass(half.tex,side,1/w,0); pass(side.tex,half,0,1/h); pass(half.tex,null,0,0); // the stretch is a pass of its own: blurring while stretching leaves stripes
}
if(gl){ glInit(); cv.addEventListener("webglcontextlost",e=>e.preventDefault()); cv.addEventListener("webglcontextrestored",glInit); }
let W=null, me=null, trk=new Map(), ang=0, last=0, warm=0, quiet=0;
function start(){
  const room=Lobby.newRoom({name:"menu",mode:"solo",max:10},"v","V"); room.counts={A:2,B:2}; room.land=true;
  W=Sim.newWorld(Sim.buildMatch(room,Math.floor(Math.random()*1e9)),[]); me=null; trk=new Map(); warm=600; quiet=0; }
const centre=()=>{ if(!me||me.sunk) me=W.units.find(u=>u.team==="blue"&&!u.sunk); return me; };
function paint(prev,adv){ // contacts move only when the sweep passes them, as in the game
  for(const u of W.units){ if(u.team==="blue") continue;
    const b=(Math.atan2(u.x-me.x,u.y-me.y)*180/Math.PI+360)%360, t=trk.get(u.id);
    if((b-prev+360)%360<=adv) trk.set(u.id,{x:u.x,y:u.y,hdg:u.hdg,sunk:u.sunk,hits:t?t.hits+1:1,age:0,n:t?t.n:trk.size+1}); }
}
function draw(){
  const w=(innerWidth+2*M)/Z, h=(innerHeight+2*M)/Z, s=Z*SOFT*2;
  if(big.width!==Math.round(w*s)||big.height!==Math.round(h*s)){ big.width=Math.round(w*s); big.height=Math.round(h*s); cv.width=Math.round(w*Z); cv.height=Math.round(h*Z); cv.style.width=w*Z+"px"; cv.style.height=h*Z+"px"; }
  g.setTransform(s,0,0,s,0,0); g.fillStyle="#000"; g.fillRect(0,0,w,h);
  const cx=w/2, cy=h/2, px=Math.min(innerWidth,innerHeight)/Z/2/HALF, V=Math.hypot(w,h)/2; // min side: same size in portrait and landscape
  const X=x=>cx+(x-me.x)*px, Y=y=>cy-(y-me.y)*px, A=b=>(b-90)*Math.PI/180;
  g.strokeStyle="#14402a"; g.fillStyle="#5fae7c"; g.lineWidth=1; g.font="11px monospace"; g.textAlign="left"; g.textBaseline="middle";
  for(let d=0;d<360;d+=30){ g.beginPath(); g.moveTo(cx,cy); g.lineTo(cx+Math.cos(A(d))*V,cy+Math.sin(A(d))*V); g.stroke(); }
  for(let r=20;r*px<V;r+=20){ g.beginPath(); g.arc(cx,cy,r*px,0,TAU); g.stroke(); g.fillText(r,cx+4,cy-r*px-6); }
  g.strokeStyle="#fff"; g.lineWidth=1.3;
  for(const L of Sim.LAND){ g.beginPath(); for(const [x,y] of L.p) g.lineTo(X(x),Y(y)); g.closePath(); g.stroke(); }
  g.lineWidth=1.5; for(let i=0;i<22;i++){ g.strokeStyle="rgba(63,191,138,"+(.55*(1-i/22)).toFixed(3)+")"; g.beginPath(); g.moveTo(cx,cy); g.lineTo(cx+Math.cos(A(ang-i*2))*V,cy+Math.sin(A(ang-i*2))*V); g.stroke(); }
  const line=(x,y,a,from,to)=>{ g.beginPath(); g.moveTo(x+Math.cos(a)*from,y+Math.sin(a)*from); g.lineTo(x+Math.cos(a)*to,y+Math.sin(a)*to); g.stroke(); };
  const cross=(x,y,r)=>{ g.beginPath(); g.moveTo(x-r,y-r); g.lineTo(x+r,y+r); g.moveTo(x+r,y-r); g.lineTo(x-r,y+r); g.stroke(); };
  g.lineWidth=1.6;
  for(const t of trk.values()){ const x=X(t.x), y=Y(t.y), idd=t.hits>2; // unknown (yellow) first, then identified hostile
    g.globalAlpha=1-.65*Math.min(1,t.age/Sim.CFG.RADAR.PERIOD); g.strokeStyle=g.fillStyle=idd?COL.host:COL.unk;
    if(t.sunk){ g.strokeStyle=COL.host; cross(x,y,10); continue; }
    g.strokeRect(x-7,y-7,14,14); if(idd) line(x,y,A(t.hdg),0,24);
    g.fillText(String(t.n).padStart(4,"0"),x+14,y); }
  g.globalAlpha=1;
  for(const u of W.units){ if(u.team!=="blue") continue; const x=X(u.x), y=Y(u.y), own=u===me;
    g.strokeStyle=g.fillStyle=u.sunk?COL.host:own?"#fff":COL.ally;
    if(u.sunk) cross(x,y,7);
    else { if(own) g.strokeRect(x-7,y-7,14,14); else { g.beginPath(); g.arc(x,y,8,A(u.hdg)+.7,A(u.hdg)-.7+TAU); g.stroke(); g.fillRect(x-2,y-2,4,4); } line(x,y,A(u.hdg),0,own?24:22); }
    if(!own) g.fillText(String(u.id).toUpperCase(),x+14,y); }
  const air=(o,col,label,size)=>{ const x=X(o.x), y=Y(o.y); g.strokeStyle=g.fillStyle=col; g.lineWidth=1.8;
    g.beginPath(); g.moveTo(x-size,y+1); g.lineTo(x,y+1-size); g.lineTo(x+size,y+1); g.stroke(); line(x,y,A(o.hdg||0),label?7:0,size*2+4);
    if(label){ g.font="bold 8px monospace"; g.textAlign="center"; g.fillText(label,x,y+1); g.font="11px monospace"; g.textAlign="left"; } };
  for(const m of W.m0s){ if(m.state==="dead"){ g.strokeStyle="#fff"; g.lineWidth=1.5; cross(X(m.x),Y(m.y),4); continue; }
    const foe=m.team?m.team!=="blue":m.side==="enemy"; air(m,m.state?"#777":!foe?"#00e5ff":m.tid===me.id?"#ff3b3b":"#ff9a2e",m.lbl||"M"+m.n,10); }
  for(const u of W.units) for(const q of u.def?u.def.counters:[]) air(q,q.miss?"rgba(130,130,130,.55)":u.team==="blue"?(u===me?"#00e5ff":"#3d8bff"):"#ff3b3b","",7);
  if(gl) blur();
}
function frame(now){ requestAnimationFrame(frame); if(now-last<15) return; const dt=Math.min(.1,(now-last)/1000); last=now;
  const on=!!document.querySelector(".ov.show:not(#endOv)")&&!(!document.body.classList.contains("pre")&&document.querySelector(".ov.show:not(#endOv)")===document.getElementById("menu")&&window.View3d&&View3d.isOpen()); cv.style.display=on?"":"none"; if(!on) return;
  if(!W||quiet>25||!centre()) start();
  if(warm>0){ for(let i=0;i<12&&warm>0;i++){ Sim.stepWorld(W,1,SPEED); warm=W.m0s.length?0:warm-1; } // open when the shooting starts
    if(warm>0||!centre()) return; paint(0,360); for(const t of trk.values()) t.hits=3; }
  Sim.stepWorld(W,dt,dt*SPEED); if(!centre()) return;
  quiet=W.m0s.length&&!W.over?0:quiet+dt; // battle over or nothing flying for a while: a new one
  const prev=ang, adv=dt*360/Sim.CFG.RADAR.PERIOD; ang=(ang+adv)%360;
  for(const t of trk.values()) t.age+=dt;
  paint(prev,adv); draw(); }
requestAnimationFrame(frame);
})();
