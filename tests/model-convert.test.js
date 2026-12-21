// tools/model-convert.js: a tiny GLB (one box, y up, +z forward) must come out as a game model file, oriented bow +x, waterline y = 0.
const test=require('node:test'), assert=require('node:assert'), fs=require('fs'), os=require('os'), path=require('path'), {execFileSync}=require('child_process');
function glb(){ const P=[],F=[[0,1,3],[0,3,2],[4,6,7],[4,7,5],[0,4,5],[0,5,1],[2,3,7],[2,7,6],[0,2,6],[0,6,4],[1,5,7],[1,7,3]];
  for(const i of[-1,1])for(const j of[-1,1])for(const k of[-1,1]) P.push(2*i,1+j,20*k+3);          // x +-2, y 0..2, z -17..23: 40 long, offset 3
  const pos=Buffer.from(new Float32Array(P).buffer), idx=Buffer.from(new Uint16Array(F.flat()).buffer), bin=Buffer.concat([pos,idx]);
  const j=Buffer.from(JSON.stringify({asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{name:'Hull',mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0},indices:1,material:0}]}],
    materials:[{name:'grey',pbrMetallicRoughness:{baseColorFactor:[.5,.5,.5,1]}}],buffers:[{byteLength:bin.length}],bufferViews:[{buffer:0,byteOffset:0,byteLength:pos.length},{buffer:0,byteOffset:pos.length,byteLength:idx.length}],
    accessors:[{bufferView:0,componentType:5126,count:8,type:'VEC3'},{bufferView:1,componentType:5123,count:36,type:'SCALAR'}]}).toString()+'   ');
  const jj=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]), bb=Buffer.concat([bin,Buffer.alloc((4-bin.length%4)%4)]), h=Buffer.alloc(12), c=(n,t)=>{ const b=Buffer.alloc(8); b.writeUInt32LE(n,0); b.writeUInt32LE(t,4); return b; };
  h.writeUInt32LE(0x46546C67,0); h.writeUInt32LE(2,4); h.writeUInt32LE(12+8+jj.length+8+bb.length,8); return Buffer.concat([h,c(jj.length,0x4E4F534A),jj,c(bb.length,0x004E4942),bb]); }
test('glb -> model file',()=>{
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'mc-')), cfg=path.join(d,'c.json'), out=path.join(d,'m.js');
  fs.writeFileSync(path.join(d,'m.glb'),glb()); fs.writeFileSync(cfg,JSON.stringify({fn:'buildX',up:'y',fwd:'+z',length:80,parts:[{node:'Hull',color:'6f757b'}]}));
  execFileSync('node',[path.join(__dirname,'../tools/model-convert.js'),path.join(d,'m.glb'),cfg,out]);
  const src=fs.readFileSync(out,'utf8'); assert.match(src,/function buildX\(THREE\)/);
  const b=Buffer.from(src.match(/"6f757b": "([^"]+)"/)[1],'base64'), v=new Int16Array(b.buffer,b.byteOffset,b.length/2);
  assert.strictEqual(v.length,36*3);
  const mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9]; for(let i=0;i<v.length;i+=3)for(let c=0;c<3;c++){ mn[c]=Math.min(mn[c],v[i+c]); mx[c]=Math.max(mx[c],v[i+c]); }
  assert.deepStrictEqual([mn[0],mx[0]],[-4000,4000]);   // 80 m long, centred, bow +x
  assert.deepStrictEqual([mn[1],mx[1]],[0,400]);        // waterline at the lowest vertex, 4 m tall (scale 2)
  assert.deepStrictEqual([mn[2],mx[2]],[-400,400]);     // beam 8 m
});
