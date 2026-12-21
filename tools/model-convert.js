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
//   "default":"drop"|"keep",                 // parts no rule matches (default drop)
//   "parts":[ {"node":"regex"|"material":"regex", "color":"bcc2c5"|"material", "edges":false, "drop":true, "mirror":true} ] }
// First matching rule wins. "color":"material" keeps the material colour. "edges":false adds "!" to the key (flat marking, no outline).
// "mirror":true duplicates the part across the centreline (z -> -z) when the source model is a half.
const fs=require('fs'), path=require('path');
const [src,cfgPath,out]=process.argv.slice(2);
if(!src){ console.error('usage: model-convert.js <model> <config.json|--list> <out.js>'); process.exit(1); }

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
      const P0=acc(pr.attributes.POSITION), I=pr.indices!==undefined?acc(pr.indices):null, cnt=I?I.length:P0.length/3, t=new Float64Array(cnt*3);
      for(let i=0;i<cnt;i++){ const v=I?I[i]:i, p=xf(M,P0[v*3],P0[v*3+1],P0[v*3+2]); t[i*3]=p[0];t[i*3+1]=p[1];t[i*3+2]=p[2]; }
      const mt=mats[pr.material], f=(mt&&mt.pbrMetallicRoughness&&mt.pbrMetallicRoughness.baseColorFactor)||[.8,.8,.8,1];
      parts.push({node:nm.join('/'),material:(mt&&mt.name)||('mat'+(pr.material??'none')),color:f.slice(0,3).map(c=>c<=.0031308?c*12.92:1.055*Math.pow(c,1/2.4)-.055),tris:t}); }); }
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
  const t=new Float64Array(p.tris.length); for(let i=0;i<t.length;i+=3) for(let c=0;c<3;c++) t[i+c]=S[c]*p.tris[i+R[c]];
  // mirror flips handedness of the frame transform; fix winding if the axis map is a reflection
  const inv=(R[0]>R[1])+(R[0]>R[2])+(R[1]>R[2]), det=S[0]*S[1]*S[2]*(inv%2?-1:1);
  kept.push({rule,color:rule.color&&rule.color!=='material'?rule.color.replace('#',''):p.color.map(c=>Math.round(c*255).toString(16).padStart(2,'0')).join(''),t,flip:det<0}); }
if(!kept.length){ console.error('no parts kept: check "parts" patterns with --list'); process.exit(1); }
let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9]; for(const k of kept) for(let i=0;i<k.t.length;i+=3)for(let c=0;c<3;c++){ mn[c]=Math.min(mn[c],k.t[i+c]); mx[c]=Math.max(mx[c],k.t[i+c]); }
const sc=cfg.scale||(cfg.length?cfg.length/(mx[0]-mn[0]):1), cx=cfg.centerX==='none'?0:(mn[0]+mx[0])/2, wl=cfg.waterline==='min'||cfg.waterline===undefined?mn[1]:cfg.waterline/sc, draft=cfg.draft||0, weld=cfg.weld??.02;
const groups={}; let tris=0, dropped=0, clipped=0;
for(const k of kept){ const key=k.color+(k.rule.edges===false?'!':''), arr=groups[key]||(groups[key]=[]);
  const emit=(mir)=>{ for(let i=0;i<k.t.length;i+=9){ const v=[0,1,2].map(j=>{ const x=(k.t[i+j*3]-cx)*sc, y=(k.t[i+j*3+1]-wl)*sc+draft, z=k.t[i+j*3+2]*sc*(mir?-1:1); return [x,y,z].map(a=>Math.round(a/weld)*weld); });
      if((v[0].join()===v[1].join())||(v[1].join()===v[2].join())||(v[0].join()===v[2].join())){ dropped++; continue; }
      const ar=[v[1][0]-v[0][0],v[1][1]-v[0][1],v[1][2]-v[0][2]], br=[v[2][0]-v[0][0],v[2][1]-v[0][1],v[2][2]-v[0][2]], cr=[ar[1]*br[2]-ar[2]*br[1],ar[2]*br[0]-ar[0]*br[2],ar[0]*br[1]-ar[1]*br[0]]; if(Math.hypot(...cr)<1e-9){ dropped++; continue; }
      if(k.flip!==!!mir) v.reverse(); for(const p of v) for(const a of p){ const c=Math.round(a*100); if(Math.abs(c)>32767){ clipped++; arr.push(Math.sign(c)*32767); } else arr.push(c); } tris++; } };
  emit(false); if(k.rule.mirror) emit(true); }
if(clipped) console.warn('WARNING:',clipped,'coordinates beyond +-327 m were clamped; check "length"/"scale"');
const b64=a=>Buffer.from(new Int16Array(a).buffer).toString('base64');
const fn=cfg.fn||'buildHull', title=cfg.title||'Hull', creditLine=cfg.credit?`Based on ${cfg.credit}. Modified: simplified, recoloured.`:'';
const body=Object.entries(groups).map(([k,a])=>`"${k}": "${b64(a)}"`).join(',\n');
const js=`// ${title} for EMCON.${creditLine?' '+creditLine:''}${cfg.url?'\n// '+cfg.url:''}
// 1 unit = 1 m, bow +x, starboard +z, water y = 0. Positions are int16 centimetres; key = colour, "!" = flat marking (drawn over the deck).
function ${fn}(THREE){
const D={${body}}, g=new THREE.Group(), E=new THREE.LineBasicMaterial({color:0x3b454d,transparent:true,opacity:.55});
for(const c in D){const s=atob(D[c]),b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);
 const p=Float32Array.from(new Int16Array(b.buffer),v=>v/100),q=new THREE.BufferGeometry();q.setAttribute("position",new THREE.BufferAttribute(p,3));q.computeVertexNormals();
 const k=parseInt(c,16),col=new Float32Array(p.length);
 for(let i=0;i<p.length;i+=3){col[i]=(k>>16)/255;col[i+1]=(k>>8&255)/255;col[i+2]=(k&255)/255;}
 q.setAttribute("color",new THREE.BufferAttribute(col,3));
 const m=new THREE.Mesh(q,new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}));
 if(!c.endsWith("!"))m.add(new THREE.LineSegments(new THREE.EdgesGeometry(q,32),E));g.add(m);}
return {group:g,spin:new THREE.Group()};
}
`;
fs.writeFileSync(out,js);
const size=[0,1,2].map(i=>((mx[i]-mn[i])*sc).toFixed(1));
console.log(`${out}: ${tris} triangles (${dropped} degenerate dropped), ${Object.keys(groups).length} colours, ${(js.length/1024).toFixed(0)} KB, size ${size.join(' x ')} m (x,y,z before axis map: ${size[0]} long)`);
