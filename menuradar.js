// Main menu background: a real AI-vs-AI battle (Sim) shown like the in-game expanded scope, from one blue ship. Always on, whatever the settings.
(function(){
"use strict";
const Sim=window.Sim, Lobby=window.Lobby, SPEED=15, HALF=45, M=20, Z=1.6, SOFT=1/3, RAD=1; // game speed, nm from the centre to the near screen edge, canvas bleed (hides the blurred border), zoom of lines and symbols (so they survive the blur), SOFT is the blur buffer's share of screen size, RAD the box blur radius in its pixels
const COL={ally:"#4da3ff",unk:"#ffd83a",host:"#ff4a4a"}, TAU=Math.PI*2;
const cv=document.getElementById("menuRadar"), out=cv.getContext("2d"), big=document.createElement("canvas"), g=big.getContext("2d"), small=document.createElement("canvas"), sg=small.getContext("2d",{willReadFrequently:true}); // drawn on `big`, halved onto `small`, box blurred there, stretched smoothly onto `cv`: a clean blur without a CSS filter (lags phones)
let tmp=null;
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
  if(big.width!==Math.round(w*s)||big.height!==Math.round(h*s)){ big.width=Math.round(w*s); big.height=Math.round(h*s); small.width=Math.round(w*Z*SOFT); small.height=Math.round(h*Z*SOFT); cv.width=Math.round(w*Z); cv.height=Math.round(h*Z); tmp=new Uint8ClampedArray(small.width*small.height*4); cv.style.width=w*Z+"px"; cv.style.height=h*Z+"px"; }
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
  for(const m of W.missiles){ if(m.state==="dead"){ g.strokeStyle="#fff"; g.lineWidth=1.5; cross(X(m.x),Y(m.y),4); continue; }
    const foe=m.team?m.team!=="blue":m.side==="enemy"; air(m,m.state?"#777":!foe?"#00e5ff":m.tid===me.id?"#ff3b3b":"#ff9a2e",m.lbl||"M"+m.n,10); }
  for(const u of W.units) for(const q of u.def?u.def.sams:[]) air(q,u.team==="blue"?(u===me?"#00e5ff":"#3d8bff"):"#ff3b3b","",7);
  sg.drawImage(big,0,0,small.width,small.height); soften();
  out.imageSmoothingQuality="high"; out.drawImage(small,0,0,cv.width,cv.height);
}
// three box passes each way: close to a gaussian, so no doubled edges or visible blocks
function soften(){
  const W2=small.width, H=small.height, img=sg.getImageData(0,0,W2,H), d=img.data;
  for(let i=0;i<3;i++){ box(d,tmp,H,W2,4,W2*4); box(tmp,d,W2,H,W2*4,4); }
  sg.putImageData(img,0,0);
}
function box(src,dst,lines,len,step,next){ // running average along each line; edges repeat
  const k=1/(2*RAD+1);
  for(let l=0;l<lines;l++) for(let c=0;c<3;c++){ const o=l*next+c, last=o+(len-1)*step;
    let sum=0; for(let j=-RAD;j<=RAD;j++) sum+=src[Math.min(last,Math.max(o,o+j*step))];
    for(let j=0,p=o;j<len;j++,p+=step){ dst[p]=sum*k; dst[p-c+3]=255; sum+=src[Math.min(last,p+(RAD+1)*step)]-src[Math.max(o,p-RAD*step)]; } }
}
function frame(now){ requestAnimationFrame(frame); if(now-last<48) return; const dt=Math.min(.1,(now-last)/1000); last=now;
  const on=!!document.querySelector(".ov.show:not(#endOv)"); cv.style.display=on?"":"none"; if(!on) return;
  if(!W||quiet>25||!centre()) start();
  if(warm>0){ for(let i=0;i<12&&warm>0;i++){ Sim.stepWorld(W,1,SPEED); warm=W.missiles.length?0:warm-1; } // open when the shooting starts
    if(warm>0||!centre()) return; paint(0,360); for(const t of trk.values()) t.hits=3; }
  Sim.stepWorld(W,dt,dt*SPEED); if(!centre()) return;
  quiet=W.missiles.length&&!W.over?0:quiet+dt; // battle over or nothing flying for a while: a new one
  const prev=ang, adv=dt*360/Sim.CFG.RADAR.PERIOD; ang=(ang+adv)%360;
  for(const t of trk.values()) t.age+=dt;
  paint(prev,adv); draw(); }
requestAnimationFrame(frame);
})();
