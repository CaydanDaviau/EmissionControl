// Converts a .glb / .gltf (embedded buffers) or .obj into a game hull file (int16 cm triangle soup, one entry per colour).
// node tools/model-convert.js <model.glb|obj> <config.json> <out.js>
// node tools/model-convert.js <model> --list        (prints nodes / materials with triangle counts and size, to write the config)
// Zero dependencies. Textures are not sampled: colour comes from the material base colour (or the config).
//
// config.json:
// { "fn":"buildPr", "title":"Pr. 1234 hull", "credit":"Based on \"Name\" by Author, CC-BY-4.0", "url":"https://sketchfab.com/...",
//   "up":"y", "fwd":"+x", "right":"+z",     // source axes -> game (bow +x, starboard +z, up y). Defaults y / +x / +z. "right" is derived if omitted.
//   "length":150,                            // scale so the kept parts are this long (m) along x; or "scale":0.01
//   "waterline":"min"|<y in source units after scale>, "draft":0,   // y=0 at the lowest kept vertex (+draft metres below it shifts up)
//   "centerX":"mid"|"none",                  // centre the kept parts on x (default mid)
//   "weld":0.02,                             // metres; vertices snapped to this grid, degenerate triangles dropped (simplify: raise to 0.3-0.5)
//   "extract":[{"name":"gun","box":[x0,x1,y0,y1,z0,z1],"origin":[x,y,z]}],  // pull loose pieces out as parts.gun (no name = delete)
//   "cut":true,                              // clip away everything below the waterline
//   "deck":[{"color":"8a3d36","maxY":12}],   // near-horizontal faces take the first matching colour (minX/maxX/minY/maxY in game metres)
//   "marks":[{"color":"e4e8ea","y":9.65,"ring":[x,z,r,width]}], // flat paint: "ring" or "bar":[x,z,length,width]
//   "texture":[{"sample":"hex","color":"hex"}], // palette for rules with "texture":true: colour by nearest texture sample (PNG only)
//   "default":"drop"|"keep",                 // parts no rule matches (default drop)
//   "parts":[ {"node":"regex"|"material":"regex", "color":"bcc2c5"|"material", "edges":false, "drop":true, "mirror":true} ] }
// First matching rule wins. "color":"material" keeps the material colour. "edges":false adds "!" to the key (flat marking, no outline).
// "mirror":true duplicates the part across the centreline (z -> -z) when the source model is a half.
const fs=require('fs'), path=require('path');
const [src,cfgPath,out]=process.argv.slice(2);
if(!src){ console.error('usage: model-convert.js <model> <config.json|--list> <out.js>'); process.exit(1); }

function decodePng(b){ const zlib=require('zlib'); let o=8,W,H,bd,ct,pal=null,idat=[];
  while(o<b.length){ const len=b.readUInt32BE(o),ty=b.toString('latin1',o+4,o+8),d=b.subarray(o+8,o+8+len); if(ty==='IHDR'){ W=d.readUInt32BE(0);H=d.readUInt32BE(4);bd=d[8];ct=d[9]; if(d[12]) throw new Error('interlaced PNG not supported'); } else if(ty==='PLTE') pal=d; else if(ty==='IDAT') idat.push(d); o+=12+len; }
  if(bd!==8) throw new Error('only 8-bit PNG textures are supported');
  const ch={0:1,2:3,3:1,4:2,6:4}[ct], raw=zlib.inflateSync(Buffer.concat(idat)), st=W*ch, px=Buffer.alloc(H*st), bpp=ch;
  for(let y=0;y<H;y++){ const f=raw[y*(st+1)]; for(let x=0;x<st;x++){ const v=raw[y*(st+1)+1+x], a=x>=bpp?px[y*st+x-bpp]:0, u=y?px[(y-1)*st+x]:0, c=x>=bpp&&y?px[(y-1)*st+x-bpp]:0;
    px[y*st+x]=(f===0?v:f===1?v+a:f===2?v+u:f===3?v+((a+u)>>1):(()=>{ const pp=a+u-c,pa=Math.abs(pp-a),pb=Math.abs(pp-u),pc=Math.abs(pp-c); return v+(pa<=pb&&pa<=pc?a:pb<=pc?u:c); })())&255; } }
  const rgb=Buffer.alloc(W*H*3); for(let i=0;i<W*H;i++){ if(ct===3){ const k=px[i]*3; rgb[i*3]=pal[k];rgb[i*3+1]=pal[k+1];rgb[i*3+2]=pal[k+2]; } else if(ct===0||ct===4){ rgb[i*3]=rgb[i*3+1]=rgb[i*3+2]=px[i*ch]; } else { rgb[i*3]=px[i*ch];rgb[i*3+1]=px[i*ch+1];rgb[i*3+2]=px[i*ch+2]; } }
  return {W,H,rgb}; }
// ---------- loaders: return [{node,material,color:[r,g,b],tris:Float64Array(9n)}] in source space ----------
function mulM(a,b){ const o=new Array(16).fill(0); for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k]; return o; }
function trsM(t=[0,0,0],q=[0,0,0,1],s=[1,1,1]){ const [x,y,z,w]=q;
  return [(1-2*(y*y+z*z))*s[0],2*(x*y+z*w)*s[0],2*(x*z-y*w)*s[0],0, 2*(x*y-z*w)*s[1],(1-2*(x*x+z*z))*s[1],2*(y*z+x*w)*s[1],0, 2*(x*z+y*w)*s[2],2*(y*z-x*w)*s[2],(1-2*(x*x+y*y))*s[2],0, t[0],t[1],t[2],1]; }
function xf(M,x,y,z){ return [M[0]*x+M[4]*y+M[8]*z+M[12],M[1]*x+M[5]*y+M[9]*z+M[13],M[2]*x+M[6]*y+M[10]*z+M[14]]; }
function loadGltf(file){
  let json,bin; const buf=fs.readFileSync(file);
  if(buf.readUInt32LE(0)===0x46546C67){ let o=12; while(o<buf.length){ const len=buf.readUInt32LE(o),type=buf.readUInt32LE(o+4),d=buf.subarray(o+8,o+8+len); if(type===0x4E4F534A) json=JSON.parse(d.toString()); else if(type===0x004E4942) bin=d; o+=8+len; } }
  else json=JSON.parse(buf.toString());
  const bufs=(json.buffers||[]).map((b,i)=>{ if(b.uri===undefined) return bin; if(b.uri.startsWith('data:')) return Buffer.from(b.uri.split(',')[1],'base64'); return fs.readFileSync(path.join(path.dirname(file),decodeURIComponent(b.uri))); });
  const comp={5120:[1,Int8Array],5121:[1,Uint8Array],5122:[2,Int16Array],5123:[2,Uint16Array],5125:[4,Uint32Array],5126:[4,Float32Array]}, nc={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
  function acc(i){ const a=json.accessors[i],bv=json.bufferViews[a.bufferView],[sz,T]=comp[a.componentType],n=nc[a.type],stride=bv.byteStride||sz*n,base=(bv.byteOffset||0)+(a.byteOffset||0),b=bufs[bv.buffer],out=new Float64Array(a.count*n);
    const norm=a.normalized&&a.componentType!==5126, div={5120:127,5121:255,5122:32767,5123:65535}[a.componentType];
    for(let k=0;k<a.count;k++)for(let c=0;c<n;c++){ const off=base+k*stride+c*sz; let v=sz===1?(T===Int8Array?b.readInt8(off):b.readUInt8(off)):sz===2?(T===Int16Array?b.readInt16LE(off):b.readUInt16LE(off)):(T===Uint32Array?b.readUInt32LE(off):b.readFloatLE(off)); out[k*n+c]=norm?v/div:v; } return out; }
  const mats=json.materials||[], parts=[], scene=json.scenes[json.scene||0];
  function walk(ni,P,names){ const n=json.nodes[ni], M=mulM(P,n.matrix||trsM(n.translation,n.rotation,n.scale)), nm=names.concat(n.name||('node'+ni));
    if(n.mesh!==undefined){ const m=json.meshes[n.mesh]; m.primitives.forEach((pr,pi)=>{ if(pr.mode!==undefined&&pr.mode!==4) return;
      const P0=acc(pr.attributes.POSITION), I=pr.indices!==undefined?acc(pr.indices):null, cnt=I?I.length:P0.length/3, t=new Float64Array(cnt*3), U0=pr.attributes.TEXCOORD_0!==undefined?acc(pr.attributes.TEXCOORD_0):null, uv=U0?new Float64Array(cnt*2):null;
      for(let i=0;i<cnt;i++){ const v=I?I[i]:i, p=xf(M,P0[v*3],P0[v*3+1],P0[v*3+2]); t[i*3]=p[0];t[i*3+1]=p[1];t[i*3+2]=p[2]; if(U0){ uv[i*2]=U0[v*2]; uv[i*2+1]=U0[v*2+1]; } }
      const mt=mats[pr.material], f=(mt&&mt.pbrMetallicRoughness&&mt.pbrMetallicRoughness.baseColorFactor)||[.8,.8,.8,1];
      const ti=mt&&mt.pbrMetallicRoughness&&mt.pbrMetallicRoughness.baseColorTexture, im=ti!==undefined&&ti!==null?json.images[json.textures[ti.index].source]:null;
      let png=null; if(im) png=()=>decodePng(im.bufferView!==undefined?(()=>{ const v=json.bufferViews[im.bufferView]; return bufs[v.buffer].subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength); })():im.uri.startsWith('data:')?Buffer.from(im.uri.split(',')[1],'base64'):fs.readFileSync(path.join(path.dirname(file),decodeURIComponent(im.uri))));
      parts.push({uv,png,node:nm.join('/'),material:(mt&&mt.name)||('mat'+(pr.material??'none')),color:f.slice(0,3).map(c=>c<=.0031308?c*12.92:1.055*Math.pow(c,1/2.4)-.055),tris:t}); }); }
    (n.children||[]).forEach(c=>walk(c,M,nm)); }
  const I4=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]; scene.nodes.forEach(n=>walk(n,I4,[]));
  return parts; }
function loadObj(file){
  const mtl={}, dir=path.dirname(file), V=[], parts={}; let cur='default', obj='obj', mname='default';
  const lines=fs.readFileSync(file,'utf8').split(/\r?\n/);
  for(const l of lines){ const w=l.trim().split(/\s+/); if(w[0]==='mtllib'){ try{ let m=null; for(const q of fs.readFileSync(path.join(dir,w.slice(1).join(' ')),'utf8').split(/\r?\n/)){ const x=q.trim().split(/\s+/); if(x[0]==='newmtl') m=x[1]; else if(x[0]==='Kd'&&m) mtl[m]=[+x[1],+x[2],+x[3]]; } }catch(e){} } }
  for(const l of lines){ const w=l.trim().split(/\s+/);
    if(w[0]==='v') V.push([+w[1],+w[2],+w[3]]); else if(w[0]==='o'||w[0]==='g') obj=w.slice(1).join(' ')||obj; else if(w[0]==='usemtl') mname=w[1];
    else if(w[0]==='f'){ const idx=w.slice(1).map(s=>{ const i=parseInt(s); return i<0?V.length+i:i-1; }), key=obj+'\n'+mname; const p=parts[key]||(parts[key]={node:obj,material:mname,color:mtl[mname]||[.8,.8,.8],tris:[]});
      for(let k=1;k+1<idx.length;k++) for(const j of [idx[0],idx[k],idx[k+1]]) p.tris.push(...V[j]); } }
  return Object.values(parts).map(p=>({...p,tris:Float64Array.from(p.tris)})); }

const ext=path.extname(src).toLowerCase(); let parts=ext==='.obj'?loadObj(src):loadGltf(src);

// ---------- --list ----------
if(cfgPath==='--list'){ const ext3=a=>{ const mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9]; for(let i=0;i<a.length;i+=3)for(let c=0;c<3;c++){ mn[c]=Math.min(mn[c],a[i+c]); mx[c]=Math.max(mx[c],a[i+c]); } return mn.map((v,i)=>(mx[i]-v).toFixed(2)); };
  const all=Float64Array.from(parts.flatMap(p=>Array.from(p.tris))); console.log('whole model size (x,y,z, source units):',ext3(all).join(' x '),' triangles:',all.length/9);
  for(const p of parts) console.log(String(p.tris.length/9).padStart(7),'tris  size',ext3(p.tris).join(' x ').padEnd(24),'colour',p.color.map(c=>Math.round(c*255).toString(16).padStart(2,'0')).join(''),' material',JSON.stringify(p.material),' node',JSON.stringify(p.node)); process.exit(0); }

// ---------- convert ----------
const cfg=JSON.parse(fs.readFileSync(cfgPath,'utf8')); if(!out){ console.error('missing out.js'); process.exit(1); }
const ax={x:0,y:1,z:2}, sg=s=>s[0]==='-'?-1:1, an=s=>ax[s.replace(/[+-]/,'')];
const up=cfg.up||'y', fwd=cfg.fwd||'+x'; let right=cfg.right; const used=[an(up),an(fwd)];
if(!right){ const rest=[0,1,2].find(i=>!used.includes(i)); // right-handed game frame: bow +x, up +y, starboard +z => x cross y = z
  const U=an(up),F=an(fwd),su=sg(up),sf=sg(fwd),e=[[0,0,0],[0,0,0],[0,0,0]]; const u=[0,0,0],f=[0,0,0]; u[U]=su; f[F]=sf;
  const c=[f[1]*u[2]-f[2]*u[1],f[2]*u[0]-f[0]*u[2],f[0]*u[1]-f[1]*u[0]]; right=(c[rest]>0?'+':'-')+'xyz'[rest]; }
const R=[an(fwd),an(up),an(right)], S=[sg(fwd),sg(up),sg(right)]; // game x,y,z from source
const rules=cfg.parts||[]; const kept=[];
for(const p of parts){ let rule=null; for(const r of rules){ const t=r.node!==undefined?p.node:r.material!==undefined?p.material:null; if(t===null) continue; if(new RegExp(r.node??r.material,'i').test(t)){ rule=r; break; } }
  if(!rule){ if(cfg.default==='keep') rule={color:'material'}; else continue; } if(rule.drop) continue;
  if(rule.texture){ // split by texture colour: each triangle takes the nearest entry of cfg.texture ([{sample:"hex seen in the texture", color:"hex used", edges?:false}])
    if(!p.png||!p.uv) throw new Error('part "'+p.node+'" has no texture/UVs'); const tx=p.png(), pal=cfg.texture||[]; if(!pal.length) throw new Error('config "texture" palette is empty');
    const nrm=(r,g,b)=>{ const m=r+g+b+30; return [r/m,g/m,b/m,(r+g+b)/765]; }, ref=pal.map(e=>{ const v=parseInt(e.sample,16); return nrm(v>>16,v>>8&255,v&255); }), bins=pal.map(()=>[]);
    for(let i=0;i<p.tris.length;i+=9){ const n=i/3, u=(p.uv[n*2]+p.uv[n*2+2]+p.uv[n*2+4])/3, v=(p.uv[n*2+1]+p.uv[n*2+3]+p.uv[n*2+5])/3, x=Math.min(tx.W-1,Math.floor((((u%1)+1)%1)*tx.W)), y=Math.min(tx.H-1,Math.floor((((v%1)+1)%1)*tx.H)), k=(y*tx.W+x)*3, q=nrm(tx.rgb[k],tx.rgb[k+1],tx.rgb[k+2]);
      let best=0,bd=1e9; ref.forEach((e,j)=>{ const d=(q[0]-e[0])**2+(q[1]-e[1])**2+(q[2]-e[2])**2+.15*(q[3]-e[3])**2; if(d<bd){ bd=d; best=j; } }); for(let j=0;j<9;j++) bins[best].push(p.tris[i+j]); }
    pal.forEach((e,j)=>{ if(!bins[j].length) return; const t=Float64Array.from(bins[j]), tt=new Float64Array(t.length); for(let i=0;i<t.length;i+=3) for(let c=0;c<3;c++) tt[i+c]=S[c]*t[i+R[c]];
      const inv=(R[0]>R[1])+(R[0]>R[2])+(R[1]>R[2]); kept.push({rule:{...rule,edges:e.edges},color:e.color.replace('#',''),t:tt,flip:S[0]*S[1]*S[2]*(inv%2?-1:1)<0}); }); continue; }
  const t=new Float64Array(p.tris.length); for(let i=0;i<t.length;i+=3) for(let c=0;c<3;c++) t[i+c]=S[c]*p.tris[i+R[c]];
  // mirror flips handedness of the frame transform; fix winding if the axis map is a reflection
  const inv=(R[0]>R[1])+(R[0]>R[2])+(R[1]>R[2]), det=S[0]*S[1]*S[2]*(inv%2?-1:1);
  kept.push({rule,color:rule.color&&rule.color!=='material'?rule.color.replace('#',''):p.color.map(c=>Math.round(c*255).toString(16).padStart(2,'0')).join(''),t,flip:det<0}); }
if(!kept.length){ console.error('no parts kept: check "parts" patterns with --list'); process.exit(1); }
let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9]; for(const k of kept) for(let i=0;i<k.t.length;i+=3)for(let c=0;c<3;c++){ mn[c]=Math.min(mn[c],k.t[i+c]); mx[c]=Math.max(mx[c],k.t[i+c]); }
const sc=cfg.scale||(cfg.length?cfg.length/(mx[0]-mn[0]):1), cx=cfg.centerX==='none'?0:(mn[0]+mx[0])/2, wl=cfg.waterline==='min'||cfg.waterline===undefined?mn[1]:cfg.waterline/sc, draft=cfg.draft||0, weld=cfg.weld??.02;
const groups={}; let tris=0, dropped=0, clipped=0;
for(const k of kept){ const key=k.color+(k.rule.edges===false?'!':''), arr=groups[key]||(groups[key]=[]);
  const emit=(mir)=>{ for(let i=0;i<k.t.length;i+=9){ let poly=[0,1,2].map(j=>[(k.t[i+j*3]-cx)*sc,(k.t[i+j*3+1]-wl)*sc+draft,k.t[i+j*3+2]*sc*(mir?-1:1)]);
      if(cfg.cut){ const c=[]; for(let j=0;j<poly.length;j++){ const A=poly[j],B=poly[(j+1)%poly.length]; if(A[1]>=0) c.push(A); if((A[1]>=0)!==(B[1]>=0)){ const f=A[1]/(A[1]-B[1]); c.push(A.map((a,m)=>a+(B[m]-a)*f)); } } poly=c; }
      for(let f=1;f+1<poly.length;f++){ const v=[poly[0],poly[f],poly[f+1]].map(q=>q.map(a=>Math.round(a/weld)*weld));
        if((v[0].join()===v[1].join())||(v[1].join()===v[2].join())||(v[0].join()===v[2].join())){ dropped++; continue; }
        const ar=[0,1,2].map(m=>v[1][m]-v[0][m]), br=[0,1,2].map(m=>v[2][m]-v[0][m]), cr=[ar[1]*br[2]-ar[2]*br[1],ar[2]*br[0]-ar[0]*br[2],ar[0]*br[1]-ar[1]*br[0]], len=Math.hypot(...cr); if(len<1e-9){ dropped++; continue; }
        if(k.flip!==!!mir) v.reverse();
        const cy=(v[0][1]+v[1][1]+v[2][1])/3, cxm=(v[0][0]+v[1][0]+v[2][0])/3, dk=Math.abs(cr[1])/len>.9&&[].concat(cfg.deck||[]).find(q=>cy>=(q.minY??-1e9)&&cy<=(q.maxY??1e9)&&cxm>=(q.minX??-1e9)&&cxm<=(q.maxX??1e9)), d=dk?dk.color.replace('#',''):null, to=d?(groups[d]||(groups[d]=[])):arr;
        for(const p of v) for(const a of p){ const c=Math.round(a*100); if(Math.abs(c)>32767){ clipped++; to.push(Math.sign(c)*32767); } else to.push(c); } tris++; } } };
  emit(false); if(k.rule.mirror) emit(true); }
if(clipped) console.warn('WARNING:',clipped,'coordinates beyond +-327 m were clamped; check "length"/"scale"');
// deck entries with "minArea": connected patches smaller than that (m2), e.g. tops of launchers and mounts, go back to "fallback" colour
for(const q of [].concat(cfg.deck||[])){ if(!q.minArea) continue; const key=q.color.replace('#',''), a=groups[key]; if(!a) continue; const n=a.length/9, up=[...Array(n).keys()], find=i=>{ while(up[i]!==i) i=up[i]=up[up[i]]; return i; }, at=new Map(), area=new Array(n).fill(0);
  for(let i=0;i<n;i++) for(let j=0;j<3;j++){ const v=a.slice(i*9+j*3,i*9+j*3+3).join(); if(at.has(v)) up[find(i)]=find(at.get(v)); else at.set(v,i); }
  for(let i=0;i<n;i++){ const t=a.slice(i*9,i*9+9); area[find(i)]+=Math.abs((t[5]-t[2])*(t[6]-t[0])-(t[3]-t[0])*(t[8]-t[2]))/2/1e4; }
  const fb=q.fallback.replace('#',''), to=groups[fb]||(groups[fb]=[]), keep=[]; for(let i=0;i<n;i++) (area[find(i)]<q.minArea?to:keep).push(...a.slice(i*9,i*9+9)); groups[key]=keep; }
// flat painted markings in game metres: {"color":"e4e8ea","y":9.1,"ring":[x,z,radius,width]} or {"color":..,"y":..,"bar":[x,z,length,width]}
for(const m of cfg.marks||[]){ const arr=groups[m.color.replace('#','')+'!']||(groups[m.color.replace('#','')+'!']=[]), quad=(q)=>{ for(const i of [0,1,2,0,2,3]){ arr.push(Math.round(q[i][0]*100),Math.round(m.y*100),Math.round(q[i][1]*100)); } tris+=2; };
  if(m.ring){ const [x,z,r,w]=m.ring, pt=(k,d)=>[x+d*Math.cos(k/32*2*Math.PI),z+d*Math.sin(k/32*2*Math.PI)]; for(let k=0;k<32;k++) quad([pt(k,r),pt(k+1,r),pt(k+1,r-w),pt(k,r-w)]); }
  if(m.bar){ const [x,z,l,w]=m.bar; quad([[x-l/2,z-w/2],[x+l/2,z-w/2],[x+l/2,z+w/2],[x-l/2,z+w/2]]); } }
const b64=a=>Buffer.from(new Int16Array(a).buffer).toString('base64');
const fn=cfg.fn||'buildHull', title=cfg.title||'Hull', creditLine=cfg.credit?`Based on ${cfg.credit}. Modified: simplified, recoloured.`:'';
// "extract": connected pieces lying wholly inside a box [x0,x1,y0,y1,z0,z1] leave the hull and become their own part (turrets), relative to "origin"
const ext_={};
if(cfg.extract){ const T=[]; for(const [k,a] of Object.entries(groups)) if(!k.endsWith('!')) for(let i=0;i<a.length;i+=9) T.push({k,t:a.slice(i,i+9)});
  const up=T.map((_,i)=>i), find=i=>{ while(up[i]!==i) i=up[i]=up[up[i]]; return i; }, at=new Map();
  T.forEach((q,i)=>{ for(let j=0;j<3;j++){ const v=q.t.slice(j*3,j*3+3).join(); if(at.has(v)) up[find(i)]=find(at.get(v)); else at.set(v,i); } });
  const bb=new Map(); T.forEach((q,i)=>{ const r=find(i), b=bb.get(r)||[1e9,-1e9,1e9,-1e9,1e9,-1e9]; q.t.forEach((v,j)=>{ const c=j%3; b[c*2]=Math.min(b[c*2],v/100); b[c*2+1]=Math.max(b[c*2+1],v/100); }); bb.set(r,b); });
  for(const k of Object.keys(groups)) if(!k.endsWith('!')) groups[k]=[];
  T.forEach((q,i)=>{ const b=bb.get(find(i)), e=cfg.extract.find(e=>[0,2,4].every(c=>b[c]>=e.box[c]&&b[c+1]<=e.box[c+1]));
    if(!e){ groups[q.k].push(...q.t); return; } if(!e.name) return; const g=ext_[e.name]||(ext_[e.name]={}); (g[q.k]||(g[q.k]=[])).push(...q.t.map((v,j)=>v-Math.round((e.origin||[0,0,0])[j%3]*100))); }); }
const enc=o=>Object.entries(o).filter(([,a])=>a.length).map(([k,a])=>`"${k}": "${b64(a)}"`).join(',\n');
const js=`// ${title} for EMCON.${creditLine?' '+creditLine:''}${cfg.url?'\n// '+cfg.url:''}
// 1 unit = 1 m, bow +x, starboard +z, water y = 0. Positions are int16 centimetres; key = colour, "!" = flat marking (drawn over the deck).
function ${fn}(THREE){
const D={${enc(groups)}}, X={${Object.entries(ext_).map(([n,o])=>`${n}:{${enc(o)}}`).join(',\n')}}, E=new THREE.LineBasicMaterial({color:0x3b454d,transparent:true,opacity:.55});
const make=D=>{ const g=new THREE.Group(); for(const c in D){const s=atob(D[c]),b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);
 const p=Float32Array.from(new Int16Array(b.buffer),v=>v/100),q=new THREE.BufferGeometry();q.setAttribute("position",new THREE.BufferAttribute(p,3));q.computeVertexNormals();
 const mk=c.endsWith("!"),m=new THREE.Mesh(q,new THREE.MeshLambertMaterial({color:parseInt(c,16),flatShading:true,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:mk?-3:1,polygonOffsetUnits:mk?-3:1}));
 if(!mk)m.add(new THREE.LineSegments(new THREE.EdgesGeometry(q,32),E));g.add(m);} return g; };
const parts={}; for(const n in X) parts[n]=make(X[n]);
return {group:make(D),spin:new THREE.Group(),parts};
}
`;
fs.writeFileSync(out,js);
const size=[0,1,2].map(i=>((mx[i]-mn[i])*sc).toFixed(1));
console.log(`${out}: ${tris} triangles (${dropped} degenerate dropped), ${Object.keys(groups).length} colours, ${(js.length/1024).toFixed(0)} KB, size ${size.join(' x ')} m (x,y,z before axis map: ${size[0]} long)`);
