// Renders a hull model file from several angles into one PNG contact sheet, to check it before showing it.
// node tools/render-model.js <model.js> <buildFnName> <out.png> [--size=420]     (needs playwright + chromium)
// Views: side, bow quarter, stern quarter, top, bow, stern. Lighting and flat shading as in the game, no water. Prints bbox and triangle count.
const {chromium}=require('playwright'), http=require('http'), fs=require('fs'), path=require('path');
const [model,fn,out]=process.argv.slice(2), S=+((process.argv.find(a=>a.startsWith('--size='))||'--size=420').slice(7)), root=path.join(__dirname,'..');
if(!out){ console.error('usage: render-model.js <model.js> <buildFn> <out.png>'); process.exit(1); }
const page=`<!doctype html><body style="margin:0;background:#fff"><canvas id=c width=${S*3} height=${S*2}></canvas>
<script src="/three.min.js"></script><script src="/model.js"></script><script>
const T=THREE, r=new T.WebGLRenderer({canvas:c,antialias:true,preserveDrawingBuffer:true}); r.setScissorTest(true); r.setClearColor(0xaebfcc);
const sc=new T.Scene(); sc.background=new T.Color(0xaebfcc); sc.add(new T.AmbientLight(0xffffff,.55)); const L=new T.DirectionalLight(0xffffff,.85); L.position.set(-60,100,80); sc.add(L);
const m=${fn}(T).group; sc.add(m); const bb=new T.Box3().setFromObject(m), ctr=bb.getCenter(new T.Vector3()), sz=bb.getSize(new T.Vector3()), M=Math.max(sz.x,sz.y,sz.z);
const water=new T.Mesh(new T.CircleGeometry(M*.9,48),new T.MeshBasicMaterial({color:0x5b8aa0,side:T.DoubleSide})); water.rotation.x=-Math.PI/2; water.position.y=-.02; sc.add(water);
let tris=0; m.traverse(o=>{ if(o.isMesh&&!o.isLineSegments) tris+=o.geometry.attributes.position.count/3; });
const V=[['side',[0,.02,1]],['bow quarter',[.7,.45,.55]],['stern quarter',[-.7,.45,.55]],['top',[0,1,.0001]],['bow',[1,.12,0]],['stern',[-1,.12,0]]];
V.forEach(([n,d],i)=>{ const x=(i%3)*${S}, y=(1-Math.floor(i/3))*${S}; r.setViewport(x,y,${S},${S}); r.setScissor(x,y,${S},${S});
  const k=n==='top'||n==='side'?new T.OrthographicCamera(-M*.58,M*.58,M*.58,-M*.58,-1000,1000):new T.PerspectiveCamera(30,1,1,2000);
  const dir=new T.Vector3(...d).normalize(); if(k.isPerspectiveCamera) k.position.copy(ctr).addScaledVector(dir,M*1.9); else k.position.copy(ctr).addScaledVector(dir,M);
  if(n==='top') k.up.set(1,0,0); k.lookAt(ctr); r.render(sc,k); });
window.INFO={tris,size:sz.toArray().map(v=>+v.toFixed(1)),min:bb.min.toArray().map(v=>+v.toFixed(2)),max:bb.max.toArray().map(v=>+v.toFixed(2))};
</script>`;
const srv=http.createServer((q,res)=>{ const u=q.url.split('?')[0]; if(u==='/'){ res.writeHead(200,{'content-type':'text/html'}); return res.end(page); }
  const f=u==='/model.js'?path.resolve(model):path.join(root,u); fs.readFile(f,(e,d)=>{ if(e){ res.writeHead(404); return res.end(); } res.writeHead(200,{'content-type':'text/javascript'}); res.end(d); }); })
.listen(0,async()=>{ const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}), p=await b.newPage({viewport:{width:S*3,height:S*2}});
  p.on('pageerror',e=>{ console.error('page error:',e.message); process.exitCode=1; });
  await p.goto('http://localhost:'+srv.address().port+'/'); await p.waitForTimeout(800);
  const info=await p.evaluate(()=>window.INFO); if(!info){ console.error('render failed'); await b.close(); srv.close(); process.exit(1); }
  await p.locator('#c').screenshot({path:out}); console.log(out,JSON.stringify(info),'(views: side, bow quarter, stern quarter / top, bow, stern)'); await b.close(); srv.close(); });
