// Sound: the user's .ogg files in sfx/. index.html calls Sfx.update() every frame with what is on screen; this decides what starts and stops.
(function(){
"use strict";
const VOL={commandambience:1,sea:.4,enginestart:.7,enginecruise:.6,engineflank:.7,enginestop:.6,knobsound:5,C1firing:.6,m1:.8,h1:.8,counter:.8,generalquarters:.9,generalquartersRU:.9,generalquartersCN:.9};
const BUS={ambient:["commandambience","sea","knobsound"],engine:["enginestart","enginecruise","engineflank","enginestop"],firing:["CIWSfiring","m1","h1","counter"],alarms:["generalquarters","generalquartersRU","generalquartersCN"]}; // the four volume settings
const level={}; for(const k in BUS){ let v=null; try{ v=localStorage.getItem("emcon.vol."+k); }catch(e){} level[k]=v===null||isNaN(+v)?1:Math.max(0,Math.min(1,+v)); }
const AC=window.AudioContext||window.webkitAudioContext, ctx=AC?new AC():null, buf={};
if(ctx) for(const n in VOL){ const x=new XMLHttpRequest(); x.open("GET","sfx/"+n+".ogg"); x.responseType="arraybuffer"; // XHR, not fetch: the app loads from file://
  x.onload=()=>ctx.decodeAudioData(x.response,b=>{ buf[n]=b; },()=>{}); x.onerror=()=>{}; x.send(); }
const bus={}, out={};
if(ctx) for(const k in BUS){ const g=ctx.createGain(); g.gain.value=level[k]; g.connect(ctx.destination); bus[k]=g; for(const n of BUS[k]) out[n]=g; }
const wake=()=>{ if(ctx&&ctx.state==="suspended"&&!document.hidden) ctx.resume(); };
addEventListener("pointerdown",wake,true);
document.addEventListener("visibilitychange",()=>{ if(!ctx) return; if(document.hidden) ctx.suspend(); else wake(); }); // silent in the background
function play(n,loop,delay){ if(!ctx||!buf[n]||ctx.state!=="running") return null;
  const s=ctx.createBufferSource(), g=ctx.createGain(), h={s,g,done:false}; s.buffer=buf[n]; s.loop=!!loop; if(n==="engineflank") s.playbackRate.value=1.2; g.gain.value=VOL[n]; s.connect(g); g.connect(out[n]);
  s.onended=()=>{ h.done=true; }; s.start(ctx.currentTime+(delay||0)); return h; }
function stop(h){ if(!h||h.done) return; const t=ctx.currentTime; h.g.gain.setValueAtTime(h.g.gain.value,t); h.g.gain.linearRampToValueAtTime(0,t+.15); h.s.stop(t+.16); h.done=true; }
const live=h=>h&&!h.done;
let amb=null, sea=null, gear=null, loop=null, startS=null, stopS=null, c1=null, seen=null, gq=false, notch=null;
function quiet(){ for(const h of [loop,startS,stopS,c1]) stop(h); loop=startS=stopS=c1=null; gear=null; }
function engine(spd,sunk,cruise){
  const g=sunk||!spd?"stop":spd>cruise?"flank":"cruise"; // reverse sounds like cruise
  if(g!==gear){
    if(g==="stop"){ stop(loop); stop(startS); loop=startS=null; if(gear&&!sunk) stopS=play("enginestop"); gear=g; return; }
    let wait=0;
    if(gear==="stop"){ stop(stopS); stopS=null; startS=play("enginestart"); if(startS) wait=buf.enginestart.duration-.2; } // once, then the loop takes over
    else if(live(startS)) wait=Math.max(0,startS.until-ctx.currentTime);
    stop(loop); loop=play("engine"+g,true,wait); if(!loop) return; // not ready yet: try again next frame
    if(startS&&!startS.until) startS.until=ctx.currentTime+wait;
    gear=g; } }
function update(st){ // {menu, game, spd, cruise, sunk, nat, c1, shots:[{uid,w}], foe}
  if(!ctx) return;
  if(st.menu){ stop(sea); sea=null; if(!live(amb)) amb=play("commandambience",true); } else { stop(amb); amb=null; if(!live(sea)) sea=play("sea",true); } // sea only outside the menus
  if(!st.game){ quiet(); return; }
  engine(st.spd,st.sunk,st.cruise);
  if(st.c1&&!live(c1)) c1=play("CIWSfiring"); // never over itself
  const now=new Set(st.shots.map(m=>m.uid));
  if(seen){ const fresh=new Set(st.shots.filter(m=>!seen.has(m.uid)).map(m=>m.w)); for(const w of fresh) play(w); for(const u of seen) now.add(u); }
  seen=now;
  if(st.foe&&!gq){ const n="generalquarters"+(st.nat==="RU"||st.nat==="CN"?st.nat:""); if(play(n)) gq=true; } } // once a match; US call for any other nation
function knob(deg){ const k=Math.floor(deg/10); if(notch!==null&&k!==notch) play("knobsound"); notch=k; }
window.Sfx={update,knob,vol:k=>level[k],setVol(k,v){ level[k]=v; if(bus[k]) bus[k].gain.value=v; try{ localStorage.setItem("emcon.vol."+k,v); }catch(e){} },knobEnd(){ notch=null; },newMatch(){ quiet(); seen=null; gq=false; }};
})();
