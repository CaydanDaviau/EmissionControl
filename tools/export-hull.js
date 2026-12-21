// Dumps a hull's ship-shaded meshes (ship frame, metres) for tools/bake-ao.py, straight from the running game.
// node tools/export-hull.js <type> <out.json>   (needs playwright + chromium)
const {chromium}=require('playwright'), http=require('http'), fs=require('fs'), path=require('path');
const [type,out]=process.argv.slice(2), root=path.join(__dirname,'..'), HOOK='ship=made[k].g;';
const srv=http.createServer((q,r)=>{ const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));
  fs.readFile(f,(e,d)=>{ if(e){ r.writeHead(404); return r.end(); }
    if(f.endsWith('view3d.js')){ d=String(d); if(!d.includes(HOOK)) throw new Error('export hook not found in view3d.js'); d=d.replace(HOOK,HOOK+' window.__ship=ship; window.__k=k;'); }
    r.writeHead(200,{'content-type':f.endsWith('.html')?'text/html':f.endsWith('.js')?'text/javascript':'application/octet-stream'}); r.end(d); }); })
.listen(0,async()=>{
  const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}), p=await b.newPage();
  await p.goto('http://localhost:'+srv.address().port+'/index.html'); await p.waitForTimeout(1500);
  await p.evaluate(t=>{ const M=window.View3d.menu; window.View3d.menu=(on,f)=>M(on,()=>t); window.View3d.menu(true); },type);
  await p.waitForFunction(t=>window.__k===t,type,{timeout:60000});
  const d=await p.evaluate(()=>{ const T=window.THREE, s=window.__ship; s.updateMatrixWorld(true); const inv=s.matrixWorld.clone().invert(), v=new T.Vector3(), res=[];
    s.traverse(o=>{ if(!o.isMesh||!o.material.userData.ship) return; const g=o.geometry, P=g.attributes.position, I=g.index, n=I?I.count:P.count, M=inv.clone().multiply(o.matrixWorld), a=[];
      for(let i=0;i<n;i++){ v.fromBufferAttribute(P,I?I.getX(i):i).applyMatrix4(M); a.push(+v.x.toFixed(3),+v.y.toFixed(3),+v.z.toFixed(3)); } res.push(a); });
    return res; });
  fs.writeFileSync(out,JSON.stringify(d)); console.log(type,d.length,'meshes'); await b.close(); srv.close(); });
