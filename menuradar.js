// Main menu background: a made-up fleet battle seen on a radar scope. Looks only (no Sim), always on, whatever the settings.
(function(){
"use strict";
const R=70, SWEEP=4, TAU=Math.PI*2; // scope radius (nm), seconds per turn
const cv=document.getElementById("menuRadar"), g=cv.getContext("2d"), menu=document.getElementById("menu");
const rnd=(a,b)=>a+Math.random()*(b-a), pick=a=>a[Math.floor(Math.random()*a.length)];
let ships=[], msls=[], booms=[], ang=0, last=0, size=0;
function ship(side){ const a=(side?0:Math.PI)+rnd(-1,1), r=rnd(16,58); // side 0 = blue (south), 1 = red (north)
  return {side, x:Math.sin(a)*r, y:Math.cos(a)*r, hdg:rnd(0,TAU), spd:rnd(.5,1.1), cd:rnd(0,5), lit:null, seen:-9, hp:3}; }
for(let i=0;i<10;i++) ships.push(ship(i%2));
function step(dt){
  for(const s of ships){
    if(Math.hypot(s.x,s.y)>60) s.hdg=Math.atan2(-s.x,-s.y)+rnd(-.5,.5);
    s.x+=Math.sin(s.hdg)*s.spd*dt; s.y+=Math.cos(s.hdg)*s.spd*dt;
    if((s.cd-=dt)<=0){ s.cd=rnd(4,11); const foes=ships.filter(f=>f.side!==s.side);
      if(foes.length) msls.push({side:s.side, x:s.x, y:s.y, t:pick(foes), trail:[], icpt:Math.random()<.55?rnd(5,16):0}); } }
  for(const m of msls){ const dx=m.t.x-m.x, dy=m.t.y-m.y, d=Math.hypot(dx,dy), mv=9*dt;
    m.trail.push([m.x,m.y]); if(m.trail.length>18) m.trail.shift();
    if(!ships.includes(m.t)){ m.done=true; continue; }
    if(d<=Math.max(mv,m.icpt)){ m.done=true; booms.push({x:m.x,y:m.y,age:0,big:!m.icpt});
      if(!m.icpt&&--m.t.hp<=0){ ships.splice(ships.indexOf(m.t),1); ships.push(ship(m.t.side)); } }
    else { m.x+=dx/d*mv; m.y+=dy/d*mv; } }
  msls=msls.filter(m=>!m.done);
  for(const b of booms) b.age+=dt; booms=booms.filter(b=>b.age<1.5);
}
function draw(t,dt){
  const d=Math.ceil(Math.hypot(innerWidth,innerHeight)), k=.5; // the circle reaches the screen corners; drawn at half size
  if(d!==size){ size=d; cv.width=cv.height=Math.round(d*k); cv.style.width=cv.style.height=d+"px"; }
  const c=cv.width/2, px=c/R, X=x=>c+x*px, Y=y=>c-y*px;
  g.fillStyle="#030907"; g.fillRect(0,0,c*2,c*2);
  g.strokeStyle="#1f5a38"; g.lineWidth=1.2;
  for(let i=1;i<=4;i++){ g.beginPath(); g.arc(c,c,c*i/4-1,0,TAU); g.stroke(); }
  for(let i=0;i<12;i++){ g.beginPath(); g.moveTo(c,c); g.lineTo(c+Math.sin(i*TAU/12)*c,c-Math.cos(i*TAU/12)*c); g.stroke(); }
  const prev=ang; ang=(ang+dt*TAU/SWEEP)%TAU;
  for(let i=0;i<30;i++){ g.fillStyle="rgba(63,191,138,"+(.3*(1-i/30)).toFixed(3)+")"; const a=ang-Math.PI/2-i*.03;
    g.beginPath(); g.moveTo(c,c); g.arc(c,c,c,a-.031,a); g.fill(); }
  const u=Math.max(3,c*.012);
  for(const s of ships){ // painted where the sweep last passed, then fading
    const b=(Math.atan2(s.x,s.y)+TAU)%TAU; if((b-prev+TAU)%TAU<=(ang-prev+TAU)%TAU){ s.lit=[s.x,s.y,s.hdg]; s.seen=t; }
    if(!s.lit) continue; const [x,y,h]=s.lit;
    g.globalAlpha=Math.max(.2,1-(t-s.seen)/SWEEP); g.strokeStyle=g.fillStyle=s.side?"#ff3b3b":"#3d8bff"; g.lineWidth=2;
    g.beginPath(); if(s.side){ g.moveTo(X(x),Y(y)-u); g.lineTo(X(x)+u,Y(y)); g.lineTo(X(x),Y(y)+u); g.lineTo(X(x)-u,Y(y)); g.closePath(); } else g.arc(X(x),Y(y),u,0,TAU); g.stroke();
    g.beginPath(); g.moveTo(X(x),Y(y)); g.lineTo(X(x)+Math.sin(h)*u*2.6,Y(y)-Math.cos(h)*u*2.6); g.stroke(); }
  g.globalAlpha=1;
  for(const m of msls){ g.strokeStyle=m.side?"rgba(255,90,80,.55)":"rgba(90,170,255,.55)"; g.lineWidth=1.5;
    g.beginPath(); for(const [x,y] of m.trail) g.lineTo(X(x),Y(y)); g.lineTo(X(m.x),Y(m.y)); g.stroke();
    g.fillStyle="#fff"; g.fillRect(X(m.x)-2,Y(m.y)-2,4,4); }
  for(const b of booms){ const p=b.age/1.5; g.strokeStyle="rgba(255,216,58,"+(1-p).toFixed(2)+")"; g.lineWidth=2.5; g.beginPath(); g.arc(X(b.x),Y(b.y),u*(.5+p*(b.big?4:2)),0,TAU); g.stroke(); }
}
function frame(now){ requestAnimationFrame(frame); if(now-last<32) return; const dt=Math.min(.1,(now-last)/1000); last=now;
  if(!menu.classList.contains("show")) return;
  step(dt); draw(now/1000,dt); }
for(let i=0;i<200;i++) step(.1); // open in mid-battle
requestAnimationFrame(frame);
})();
