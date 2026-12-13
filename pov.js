// Animated 3D sea and sky in the Bridge window strip. three.js is loaded on first use; without it the CSS sea shows.
// Pov.init(getState): getState() -> {on, nat ("US"|"RU"|"CN": which foredeck), sky:[top,mid,horizon,sea,deep,stars], hour, hdg (deg), spd (kn), sway, ssm:[ids], sam:[ids]}
// Launches: an id not seen before in ssm/sam starts a climb from the foredeck. Ages run even while the window is hidden,
// so a launch ordered on another station is still in the air if the Bridge is opened in time.
// The main menu gets the same scene behind it with random launches: drawn small, then blurred by the GPU (no CSS filter).
// Pov.snap(canvas): copy the current picture (for the still copy of the room used when changing station).
(function(){
"use strict";
let get=null, gl=null, mc=null, loading=false, failed=false, last=0, seen=null, shots=[], heel=0, lastHdg=null, menu=null, menuShots=[], menuWait=1;
const MAXP=240, TRAIL=3.2, FLY={sam:3.2,ssm:3}, STEP={sam:.022,ssm:.028}; // smoke puff cap, seconds a puff lasts, seconds of flight, seconds between puffs
function watch(s,dt){
  const now=new Set(); for(const k of ["ssm","sam"]) for(const id of s[k]||[]){ const key=k+id; now.add(key); if(seen&&!seen.has(key)) shots.push({kind:k,age:0,n:id,tube:s.nat==="RU"}); }
  seen=now; shots=age(shots,dt);
  // heel: the ship leans away from the turn (turning right = lean to port), more at speed
  let d=lastHdg===null?0:((s.hdg-lastHdg+540)%360)-180; lastHdg=s.hdg; if(Math.abs(d)>30||!dt) d=0;
  const want=Math.max(-.13,Math.min(.13,d/(dt||1)*s.spd*.0022)); heel+=(want-heel)*Math.min(1,dt*1.5);
}
const age=(list,dt)=>{ for(const q of list) q.age+=dt; return list.filter(q=>q.age<FLY[q.kind]+TRAIL).slice(-12); };
// where a round is t seconds after launch: x = window heights right of centre, f = window height from the top, k = size (smaller as it goes away)
function path(q,t){
  const r=((q.n*37)%11-5)/5, x0=r*.09, f0=q.f0||.84; // the menu launches from below the screen
  if(q.kind==="ssm") return {x:(q.tube?(q.n%2?.16:-.16):x0)+r*.015*t, f:f0-.06*t-.11*t*t, k:1/(1+.12*t)}; // SSM/ASM: straight up
  const s=q.n%2?1:-1; return {x:x0+s*(.11*t+.045*t*t), f:f0-.27*t-.012*t*t, k:1/(1+.4*t)}; // SAM: climbs away, leaning a little
}
// all points for this frame, oldest smoke first: {x,f,size (window heights),a}
function points(shots,h,fx,xk){ // h, fx, xk: window height in px, sprite scale, sideways squeeze
  const smoke=[], fire=[], round=[], rnd=(a,b)=>{ const v=Math.sin(a*12.9898+b*78.233)*43758.5453; return v-Math.floor(v); };
  for(let i=shots.length-1;i>=0;i--){ const q=shots[i], fly=FLY[q.kind], big=q.kind==="ssm", B=big?1.7:1, step=STEP[q.kind], padN=big?12:0;
    if(q.age<fly){ const p=path(q,q.age), ahead=path(q,q.age+.05), fl=1+.25*Math.sin(q.age*47);
      const ang=Math.atan2((ahead.x-p.x)*xk,p.f-ahead.f), len=(big?.22:.18)*p.k, tx=-Math.sin(ang)*len*fx*.42/xk, tf=Math.cos(ang)*len*fx*.42; // tail of the round
      round.push({x:p.x,f:p.f,size:len,a:1,ang});
      for(let j=big?6:2;j>=1;j--){ const b=path(q,Math.max(0,q.age-.035*j)), w=rnd(j,Math.floor(q.age*30))-.5; // flame tongue behind the round
        fire.push({x:b.x+tx+w*.025*(big?1:0),f:b.f+tf+.02*p.k*j*.6*fx,size:.14*p.k*fl*B*(1-.1*(j-1)),a:.85-.09*(j-1),c:0}); }
      fire.push({x:p.x+tx,f:p.f+tf,size:.06*p.k*B,a:1,c:1});
      if(big&&q.age<.9){ const k=1-q.age/.9, o=path(q,0); for(const s of [-1,0,1]) fire.push({x:o.x+s*(.08+q.age*.25),f:o.f+.01,size:(s?.2:.42)*(.6+.4*k),a:.8*k,c:0}); } } // blast on the deck
    for(let n=Math.floor(Math.min(q.age,fly)/step);n>=0&&smoke.length<MAXP;n--){ const te=n*step, a=q.age-te; if(a>TRAIL) break;
      const p=path(q,te), j=rnd(q.n,n)-.5, j2=rnd(n,q.n)-.5, pad=n<padN?1:0; // the first puffs boil out sideways over the deck
      if(!big){ smoke.push({x:p.x+j*.012*(1+a*2), f:p.f+.02*p.k+j2*.008*(1+a*2)-a*.008, size:(.05+a*.04)*p.k, a:.42*Math.pow(1-a/TRAIL,1.3)*Math.min(1,.4+a*5), age:a, thin:1}); continue; } // SAM: a thin unbroken line
      smoke.push({x:p.x+j*(.04+a*(.06+pad*.3*B)), f:p.f+.03*p.k+j2*(.02+a*.04)-a*.012*(1-pad), size:(.09+a*(.11+pad*.06))*p.k*(big?1.5:1), a:(big?.85:.75)*Math.pow(1-a/TRAIL,1.4)*Math.min(1,.35+a*6), age:a}); } }
  return {smoke:smoke.sort((m,n)=>n.age-m.age), fire, round};
}
function build(cv,soft){ // soft = blurred (menu): the scene is drawn at this scale into a buffer, then smeared onto a sharper canvas
  const T=window.THREE; T.ColorManagement.enabled=false;
  const ren=new T.WebGLRenderer({canvas:cv,antialias:!soft,powerPreference:"low-power"});
  ren.outputColorSpace=T.LinearSRGBColorSpace; ren.setPixelRatio(soft?Math.min(devicePixelRatio||1,1):Math.min(devicePixelRatio||1,1.5));
  const px=()=>soft||ren.getPixelRatio(); // pixels per CSS px where the scene is drawn
  let blur=null;
  if(soft){ const rt=()=>new T.WebGLRenderTarget(2,2), A=rt(), B=rt(), flat2=new T.OrthographicCamera(-1,1,1,-1,0,1), quad=new T.Scene();
    const m=new T.ShaderMaterial({uniforms:{map:{value:null},d:{value:new T.Vector2()}},depthTest:false,depthWrite:false,
      vertexShader:"varying vec2 v;void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }",
      // 9-tap gaussian along d
      fragmentShader:"uniform sampler2D map;uniform vec2 d;varying vec2 v;void main(){ vec4 c=texture2D(map,v)*.227; c+=(texture2D(map,v+d)+texture2D(map,v-d))*.1945; c+=(texture2D(map,v+d*2.)+texture2D(map,v-d*2.))*.1216; c+=(texture2D(map,v+d*3.)+texture2D(map,v-d*3.))*.054; c+=(texture2D(map,v+d*4.)+texture2D(map,v-d*4.))*.0162; gl_FragColor=c; }"});
    quad.add(new T.Mesh(new T.PlaneGeometry(2,2),m));
    const pass=(from,to,x,y)=>{ m.uniforms.map.value=from.texture; m.uniforms.d.value.set(x,y); ren.setRenderTarget(to); ren.render(quad,flat2); };
    blur={size(w,h){ const W=Math.max(2,Math.round(w*soft)), H=Math.max(2,Math.round(h*soft)); A.setSize(W,H); B.setSize(W,H); },
      draw(){ ren.setRenderTarget(A); ren.render(scene,cam); pass(A,B,1/A.width,0); pass(B,A,0,1/A.height); pass(A,B,.7/A.width,0); pass(B,null,0,.7/A.height); }}; }
  const scene=new T.Scene(), cam=new T.PerspectiveCamera(35,2,1,9000); cam.position.set(0,10,0);
  const U={top:{value:new T.Color()},mid:{value:new T.Color()},hor:{value:new T.Color()},sea:{value:new T.Color()},deep:{value:new T.Color()},
    stars:{value:0},sunDir:{value:new T.Vector3(0,1,0)},sunCol:{value:new T.Color()},time:{value:0},yaw:{value:0},off:{value:new T.Vector2()},run:{value:0},lum:{value:1},flow:{value:0}};
  const SKYF="vec3 skyCol(vec3 d){ float h=max(d.y,0.); vec3 c=mix(hor,mid,smoothstep(0.,.16,h)); c=mix(c,top,smoothstep(.16,.7,h)); float s=max(dot(d,sunDir),0.); return c+sunCol*(pow(s,600.)*1.4+pow(s,12.)*.22); }";
  const HEAD="uniform vec3 top,mid,hor,sea,deep,sunDir,sunCol;uniform float stars,time,yaw,run,lum,flow;uniform vec2 off;varying vec3 vP;";
  const NOISE="float h2(vec2 v){ return fract(sin(dot(v,vec2(12.9,78.2)))*43758.5); } float noise(vec2 v){ vec2 i=floor(v),f=fract(v); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y); }";
  const VERT="varying vec3 vP;void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }";
  const sky=new T.Mesh(new T.SphereGeometry(6000,32,16),new T.ShaderMaterial({uniforms:U,side:T.BackSide,depthWrite:false,vertexShader:VERT,
    fragmentShader:HEAD+SKYF+"void main(){ vec3 d=normalize(vP); vec3 c=skyCol(d);"+
    // stars sit on a heading-stabilised grid so they swing when the ship turns
    "vec2 g=vec2((atan(d.x,-d.z)+yaw)*140.,d.y*140.); float r=fract(sin(dot(floor(g),vec2(12.9,78.2)))*43758.5);"+
    "if(r>.993&&d.y>.02) c+=vec3(.8,.9,1.)*stars*smoothstep(.35,0.,length(fract(g)-.5)); gl_FragColor=vec4(c,1.); }"}));
  scene.add(sky);
  const water=new T.Mesh(new T.PlaneGeometry(14000,14000),new T.ShaderMaterial({uniforms:U,vertexShader:VERT,
    fragmentShader:HEAD+SKYF+NOISE+`void main(){
      vec2 p=vP.xz+off; vec3 V=normalize(cameraPosition-vP); float dist=length(cameraPosition-vP), far=1./(1.+dist*.006);
      vec2 n=vec2(0.); vec2 d=vec2(.8,.6); float f=.07, a=.11;
      for(int i=0;i<6;i++){ float ph=dot(p,d)*f+time*sqrt(9.8*f)+sin(dot(p,vec2(-d.y,d.x))*f*.47)*1.7; n+=d*cos(ph)*a*(1.-smoothstep(.7,2.2,fwidth(ph))); d=mat2(.36,.93,-.93,.36)*d; f*=1.55; a*=.86; }
      vec3 N=normalize(vec3(-n.x*far,1.,-n.y*far));
      vec3 R=reflect(-V,N); R.y=abs(R.y);
      float fr=.04+.96*pow(1.-max(dot(N,V),0.),5.);
      vec3 blue=vec3(.03,.2,.4)*lum;
      vec3 c=mix(mix(mix(deep,sea,max(dot(N,V),0.)),blue,.5),mix(skyCol(R),blue*1.5,.6),fr*.75);
      vec2 q=p*vec2(.22,.07); float fl=noise(q)*noise(q*2.7+11.); fl=smoothstep(.5,.72,fl)*run*(1.-smoothstep(.5,1.5,fwidth(q.x)+fwidth(q.y)));
      c=mix(c,mix(hor,vec3(1.),.45)*lum,fl*.7); c=mix(c,mix(hor,blue*1.5,.5),smoothstep(700.,6000.,dist)); gl_FragColor=vec4(c,1.); }`}));
  water.rotation.x=-Math.PI/2; scene.add(water);
  // ---- the tip of the bow and its foam, fixed to the ship (camera space; u,f = position in the window) ----
  scene.add(cam);
  const ship=new T.Group(); cam.add(ship);
  const flat=c=>{ const m=new T.MeshBasicMaterial({color:c,side:T.DoubleSide,depthTest:false,transparent:true}); m.userData.base=new T.Color(c); return m; };
  // a few fixed tones, lit from above: enough to read as a solid deck
  const side=flat(0x171d23), lip=flat(0x55606a), edge=flat(0x252c33), deck=flat(0x49535c), crown=flat(0x626d77), lit=flat(0x8b97a2), dark=flat(0x1b2127), rail=flat(0xc4ced7);
  const foamU={time:U.time,run:U.run,lum:U.lum,flow:U.flow,k:{value:1}};
  const foam=new T.ShaderMaterial({uniforms:foamU,transparent:true,depthTest:false,side:T.DoubleSide,
    vertexShader:"varying vec2 v;void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    // v.x: -1..1 across the patch, v.y: 0 ahead of the stem .. 1 window bottom
    fragmentShader:"uniform float time,run,lum,flow,k;varying vec2 v;"+NOISE+`void main(){
      float x=(v.x*2.-1.), y=1.-v.y, hull=max(0.,(y-.22)/.78)*.42, d=abs(x)-hull, spread=(.1+.45*y)*(.4+.6*run);
      float band=smoothstep(-.06,.04,d)*(1.-smoothstep(spread*.3,spread,d))*smoothstep(.08,.3,y);
      vec2 q=vec2(d*14.,y*9.-flow); float n=noise(q)*.65+noise(q*2.6+vec2(0.,-flow))*.35;
      float spray=(1.-smoothstep(0.,.22,length(vec2(x*1.6,y-.24))))*noise(vec2(x*16.,y*16.+time*5.));
      float a=(band*smoothstep(.34,.7,n)+spray*.8*run)*min(1.,run*1.6);
      gl_FragColor=vec4(vec3(.86,.91,.95)*lum,clamp(a,0.,1.)); }`});
  const piece=(m,order,par)=>{ const o=new T.Mesh(new T.BufferGeometry(),m); o.renderOrder=order; o.frustumCulled=false; (par||ship).add(o); return o; };
  const wake=piece(foam,1), parts=[side,lip,edge,deck,crown,dark,lit,rail].map((m,i)=>piece(m,i+2));
  // deck fittings, painted over the deck in this order: shadow, side faces, front faces, tops, highlights, barrels
  const fit=[0x1b2128,0x56626e,0x6f7d8a,0x9aa9b6,0xdbe5ee,0x39434d].map((c,i)=>piece(flat(c),i+10)), mats=[side,lip,edge,deck,crown,dark,lit,rail,...fit.map(o=>o.material)];
  let nat="US";
  function layBow(){
    const th=Math.tan(cam.fov*Math.PI/360), z=10;
    const P=(u,f)=>new T.Vector3((u-.5)*2*th*cam.aspect*z, ((1-2*f)+cam.projectionMatrix.elements[9])*th*z, -z);
    // the bow has one size in pixels (from the screen's short side), in the window and behind the menu, so portrait does not thin it
    const M=Math.min(innerWidth,innerHeight), u=soft?.45*M/h:1; // u: unit for the small heights below
    const half=.18*M/w*(nat==="RU"?.92:nat==="CN"?1.05:1), tip=soft?1-.12*M/h:.66, end=tip+.18*M/h; // only the front of it shows
    for(const [m,red,grey] of [[deck,0x7e342c,0x49535c],[crown,0x8f3f35,0x626d77],[edge,0x58251f,0x252c33]]) m.userData.base.set(nat==="RU"?red:grey);
    const at=(k,s)=>[.5+s*half*Math.pow(k,.75), tip+(end-tip)*k]; // k: 0 stem .. 1 window bottom, s: -1 port .. 1 starboard
    const G=parts.map(()=>[]), [H,L,E,D,C,K,Lt,R]=G, quad=(out,a,b,c,d)=>{ const A=P(...a), B=P(...b), c3=P(...c), d3=P(...d); out.push(A,B,c3,A,c3,d3); };
    const line=(out,a,b,px)=>{ const A=P(...a), B=P(...b), n=new T.Vector3(A.y-B.y,B.x-A.x,0).normalize().multiplyScalar(px*th*z/h), q=[A.clone().add(n),B.clone().add(n),B.clone().sub(n),A.clone().sub(n)]; out.push(q[0],q[1],q[2],q[0],q[2],q[3]); };
    const up=(q,k)=>[q[0],q[1]-(.03+.075*k)*u];
    const N=10;
    for(let i=0;i<N;i++){ const a=i/N, b=(i+1)/N, strip=(out,s0,s1)=>quad(out,at(a,s0),at(a,s1),at(b,s1),at(b,s0));
      strip(E,-1,1); strip(D,-.82,.82); strip(C,-.38,.38); // dark waterway, deck, raised crown
      for(const s of [-1,1]){ const A=at(a,s), B=at(b,s), dr=k=>(.025+.07*k)*u;
        quad(H,A,B,[B[0]+s*.012*b,B[1]+dr(b)],[A[0]+s*.012*a,A[1]+dr(a)]); // hull side, falling away into the sea
        quad(L,A,B,[B[0]+s*.003,B[1]+dr(b)*.3],[A[0]+s*.003,A[1]+dr(a)*.3]);
        line(Lt,A,B,.6+b);
        line(R,up(A,a),up(B,b),.7+b); line(R,[A[0],(A[1]+up(A,a)[1])/2],[B[0],(B[1]+up(B,b)[1])/2],.4+.4*b); } }
    // breakwater: a V across the foredeck, lit top edge over a shaded face, with its shadow aft of it
    const bw=.17, V=[at(bw-.2,0),at(bw,-.8),at(bw,.8)];
    for(const e of [V[1],V[2]]){ const low=(q,d)=>[q[0],q[1]+d*u];
      quad(E,low(V[0],.012),low(e,.014),low(e,.04),low(V[0],.032)); quad(K,low(V[0],-.022),low(e,-.03),low(e,.014),low(V[0],.012)); line(Lt,low(V[0],-.022),low(e,-.03),1.2); }
    // anchor chains and bollards
    for(const s of [-1,1]){ line(K,at(.6,s*.16),at(1,s*.3),2);
      for(const k of [.3,.74]){ const q=at(k,s*.62), r=(.006+.008*k)*u*h/w*2, t=(.02+.03*k)*u; quad(K,[q[0]-r,q[1]],[q[0]+r,q[1]],[q[0]+r+s*r,q[1]+t*.5],[q[0]-r+s*r,q[1]+t*.5]);
        quad(L,[q[0]-r*.6,q[1]-t],[q[0]+r*.6,q[1]-t],[q[0]+r*.6,q[1]],[q[0]-r*.6,q[1]]); line(Lt,[q[0]-r,q[1]-t],[q[0]+r,q[1]-t],1+k); } }
    for(let i=0;i<=6;i++){ const k=i/6; for(const s of [-1,1]){ const A=at(k,s); line(R,A,up(A,k),.6+.8*k); } }
    line(R,[.5,tip],[.5,tip-.11*u],2);
    const F=fit.map(()=>[]), [Sh,Sd,Fr,Tp,Hi,Br]=F, poly=(out,q)=>{ for(let i=1;i<q.length-1;i++) out.push(P(...q[0]),P(...q[i]),P(...q[i+1])); };
    const sc=k=>.75+.25*k, lift=(q,d)=>[q[0],q[1]-d*u];
    // a raised block on the deck from k0 (forward) to k1 (aft), s0..s1 across; taper pulls the roof in
    const block=(k0,k1,s0,s1,ht,tp)=>{ const sm=(s0+s1)/2, km=(k0+k1)/2, base=[at(k0,s0),at(k0,s1),at(k1,s1),at(k1,s0)],
        roof=[[k0,s0],[k0,s1],[k1,s1],[k1,s0]].map(([k,s])=>lift(at(k+(km-k)*tp,s+(sm-s)*tp),ht*sc(k)));
      poly(Sh,[at(k0+.04,s0*1.2),at(k0+.04,s1*1.2),at(k1+.07,s1*1.2),at(k1+.07,s0*1.2)]);
      poly(Sd,[base[0],base[3],roof[3],roof[0]]); poly(Sd,[base[1],base[2],roof[2],roof[1]]); poly(Fr,[base[3],base[2],roof[2],roof[3]]); poly(Tp,roof);
      line(Hi,roof[3],roof[2],1); line(Hi,roof[0],roof[3],.7); };
    // flush launch hatches: nx by ny cells inside a plate
    const cells=(k0,k1,s0,s1,nx,ny,up)=>{ const q=(i,j)=>{ const k=k0+(k1-k0)*j; return lift(at(k,s0+(s1-s0)*i),up*sc(k)); };
      poly(Fr,[q(-.06,-.08),q(1.06,-.08),q(1.06,1.08),q(-.06,1.08)]);
      for(let j=0;j<ny;j++) for(let i=0;i<nx;i++){ const a=(i+.12)/nx, b=(i+.88)/nx, c=(j+.16)/ny, d=(j+.84)/ny; poly(Br,[q(a,c),q(b,c),q(b,d),q(a,d)]); line(Hi,q(a,c),q(b,c),.6); } };
    if(nat==="US"){ // one wide flush hatch field
      cells(.16,.34,-.5,.5,8,3,0);
    } else if(nat==="RU"){ // big slanted tubes down both sides
      for(const s of [-1,1]) for(const o of [.72,.4]){ const a=lift(at(.42,s*o),.008), b=lift(at(.2,s*o),.05), d=Math.max(3,h*u*.022);
        line(Sh,at(.44,s*o*1.08),at(.24,s*o*1.08),d); line(Sd,a,b,d); line(Tp,lift(a,.012),lift(b,.012),d*.45); line(Hi,lift(a,.02),lift(b,.02),.7); }
    } else { // two raised blocks of large square hatches, port and starboard
      for(const s of [-1,1]){ block(.18,.36,s*.08,s*.64,.026,.06); cells(.2,.34,s*.14,s*.58,3,2,.026); }
    }
    F.forEach((tri,i)=>{ fit[i].geometry.dispose(); fit[i].geometry=new T.BufferGeometry().setFromPoints(tri); });
    G.forEach((tri,i)=>{ parts[i].geometry.dispose(); parts[i].geometry=new T.BufferGeometry().setFromPoints(tri); });
    const x=Math.min(.5,half*2.4), f0=tip-.07*u, q=[P(.5-x,f0),P(.5+x,f0),P(.5+x,end),P(.5-x,end)];
    wake.geometry.dispose(); wake.geometry=new T.BufferGeometry().setFromPoints([q[0],q[1],q[2],q[0],q[2],q[3]]);
    wake.geometry.setAttribute("uv",new T.Float32BufferAttribute([0,1, 1,1, 1,0, 0,1, 1,0, 0,0],2));
  }
  // ---- launches: soft round sprites in the same window coordinates as the bow ----
  const sprites=(max,blend)=>{ const g=new T.BufferGeometry(), at=(n,size)=>g.setAttribute(n,new T.BufferAttribute(new Float32Array(max*size),size).setUsage(T.DynamicDrawUsage));
    at("position",3); at("size",1); at("col",4);
    const o=new T.Points(g,new T.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,blending:blend,
      vertexShader:"attribute float size;attribute vec4 col;varying vec4 c;void main(){ c=col; gl_PointSize=size; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader:"varying vec4 c;void main(){ float a=1.-smoothstep(.25,1.,length(gl_PointCoord-.5)*2.); gl_FragColor=vec4(c.rgb,c.a*a); }"}));
    o.frustumCulled=false; o.renderOrder=blend===T.AdditiveBlending?21:20; ship.add(o); return o; };
  const smokeO=sprites(MAXP,T.NormalBlending), fireO=sprites(128,T.AdditiveBlending);
  // a plain generic round: body, pointed nose, tail fins; ang = lean from upright, clockwise
  const roundO=sprites(16,T.NormalBlending); roundO.renderOrder=22;
  roundO.geometry.setAttribute("ang",new T.BufferAttribute(new Float32Array(16),1).setUsage(T.DynamicDrawUsage));
  roundO.material.vertexShader="attribute float size,ang;attribute vec4 col;varying vec4 c;varying float r;void main(){ c=col; r=ang; gl_PointSize=size; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }";
  roundO.material.fragmentShader=`varying vec4 c;varying float r;void main(){ vec2 p=gl_PointCoord-.5;
    float y=dot(p,vec2(sin(r),-cos(r))), x=dot(p,vec2(cos(r),sin(r))), w=.07;
    float body=step(-.36,y)*step(y,.24)*step(abs(x),w), nose=step(.24,y)*step(y,.46)*step(abs(x),w*(.46-y)/.22), fin=step(-.42,y)*step(y,-.2)*step(abs(x),w+(-.2-y)*.55);
    if(body+nose+fin<.5) discard;
    vec3 k=c.rgb*(x>.015?.62:1.); if(nose>.5) k*=.55; gl_FragColor=vec4(k,c.a); }`;
  const fx=()=>soft?.62*Math.min(innerWidth,innerHeight)/h:1, xk=()=>soft?Math.min(1,w/h*.9):1; // behind the menu: same-size sprites, narrower spread in portrait
  function put(o,list,color){
    const g=o.geometry, P=g.attributes.position, S=g.attributes.size, K=g.attributes.col, th=Math.tan(cam.fov*Math.PI/360), z=10, n=Math.min(list.length,S.count);
    for(let i=0;i<n;i++){ const q=list[i], c=color(q);
      P.setXYZ(i,q.x*xk()*h/w*2*th*cam.aspect*z, ((1-2*q.f)+cam.projectionMatrix.elements[9])*th*z, -z); S.setX(i,q.size*fx()*h*px()); K.setXYZW(i,c[0],c[1],c[2],q.a); if(g.attributes.ang) g.attributes.ang.setX(i,q.ang); }
    P.needsUpdate=S.needsUpdate=K.needsUpdate=true; if(g.attributes.ang) g.attributes.ang.needsUpdate=true; g.setDrawRange(0,n);
  }
  const C=new T.Color(); let t=0, w=0, h=0;
  function draw(dt,s,list){
    if(cv.clientWidth!==w||cv.clientHeight!==h||nat!==(s.nat||"US")){ nat=s.nat||"US"; w=cv.clientWidth; h=cv.clientHeight; ren.setSize(w,h,false); if(blur) blur.size(w,h);
      cam.aspect=w/h; cam.fov=2*Math.atan(h/2/(.714*Math.min(innerWidth,innerHeight)))*180/Math.PI; // same scale either way round
      cam.updateProjectionMatrix();
      cam.projectionMatrix.elements[9]=.16; // horizon a little under the middle of the window
      layBow(); }
    t+=dt; U.time.value=t%1000;
    ["top","mid","hor","sea","deep"].forEach((k,i)=>U[k].value.set(s.sky[i])); U.stars.value=s.sky[5];
    const hd=s.hdg*Math.PI/180, rush=s.spd>0?.65:1, spd=s.spd*.514*5*rush; U.yaw.value=hd; // water rushes 5x true speed so it can be felt
    U.run.value=Math.min(1,Math.abs(s.spd)/24); U.flow.value=(U.flow.value+s.spd*dt*.35*rush)%1000;
    U.off.value.y-=spd*dt; // bow is -z, so the water runs aft
    // sun (moon at night): rises east, south at noon (looks only), turned by the ship's heading
    const day=s.hour>6&&s.hour<19, k=((s.hour-(day?6:19)+24)%24)/(day?13:11), el=Math.sin(k*Math.PI)*(day?.85:.6)+.04, az=Math.PI/2+k*Math.PI-hd;
    U.sunDir.value.set(Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el));
    const low=Math.max(0,1-el*2.5);
    U.sunCol.value.set(day?"#fff2d8":"#8fa6cc"); if(day) U.sunCol.value.lerp(C.set("#ff8a3a"),low); else U.sunCol.value.multiplyScalar(.45);
    const sw=s.sway?1:0; cam.rotation.z=(Math.sin(t*.7)*.022+(s.heel||0))*sw; cam.position.y=10+Math.sin(t*.6)*.6*sw;
    const lum=day?1-low*.4:.3; U.lum.value=lum; for(const m of mats) m.color.copy(m.userData.base).multiplyScalar(lum);
    const pt=points(list,h,fx(),xk()), b=Math.max(.72,lum), grey=[.86*b,.87*b,.9*b];
    put(smokeO,pt.smoke,q=>q.age<.25&&!q.thin?[1,.72,.42]:grey); put(fireO,pt.fire,q=>q.c?[1,.95,.75]:[1,.5,.12]); put(roundO,pt.round,()=>[.93*b,.94*b,.96*b]);
    if(blur) blur.draw(); else ren.render(scene,cam);
  }
  return {draw};
}
const canvas=()=>document.querySelector("#scene canvas");
function step(now){
  requestAnimationFrame(step); if(now-last<32) return; const gap=Math.min(1,(now-last)/1000), dt=Math.min(.1,gap); last=now;
  const cv=canvas(), s=get(), show=s.on&&!failed; watch(s,gap); s.heel=heel;
  if(drawMenu(s,show,dt,gap)) return; // the menu covers the bridge
  cv.style.display=show&&gl?"":"none";
  if(!show||document.getElementById("scene").dataset.s!=="0"||!cv.parentNode.getClientRects().length) return; // #scene is hidden in portrait: do not even load three.js (the canvas itself starts hidden, so test its parent)
  if(!window.THREE) return load();
  try{ if(!gl){ gl=build(cv); cv.style.display=""; } if(cv.clientWidth) gl.draw(dt,s,shots); }
  catch(e){ console.warn(e); failed=true; cv.style.display="none"; }
}
function drawMenu(s,show,dt,gap){
  const m=document.getElementById("menu"), on=show&&m.classList.contains("show");
  if(mc) mc.style.display=on&&menu?"block":"none";
  if(!on) return false;
  if(!window.THREE){ load(); return true; }
  try{
    if(!menu){ mc=document.createElement("canvas"); mc.id="menuSea"; m.prepend(mc); menu=build(mc,.45); mc.style.display="block"; }
    menuShots=age(menuShots,gap); menuWait-=gap;
    if(menuWait<=0){ menuWait=2.5+Math.random()*4; menuShots.push({f0:1.08,kind:Math.random()<.5?"ssm":"sam",age:0,n:1+Math.floor(Math.random()*99),tube:s.nat==="RU"}); }
    const k=((s.hour-(s.hour>6&&s.hour<19?6:19)+24)%24)/(s.hour>6&&s.hour<19?13:11); // face near the sun or moon
    menu.draw(dt,{nat:s.nat,sky:s.sky,hour:s.hour,hdg:115+k*180,spd:14,sway:true},menuShots);
  }catch(e){ console.warn(e); menu=null; if(mc) mc.remove(); mc=null; return false; }
  return true;
}
function load(){
  if(loading) return; loading=true;
  const e=document.createElement("script"); e.src="three.min.js"; e.onerror=()=>{ failed=true; }; document.head.appendChild(e);
}
function snap(to){ const cv=canvas(); if(gl&&cv.clientWidth){ gl.draw(0,Object.assign(get(),{heel}),shots); to.width=cv.width; to.height=cv.height; to.getContext("2d").drawImage(cv,0,0); } }
window.Pov={init(f){ get=f; requestAnimationFrame(step); }, snap};
})();
