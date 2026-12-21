// index.html's inline scripts must parse: one syntax error there leaves a dead menu with no 3D view.
const test=require('node:test'), assert=require('node:assert'), fs=require('fs'), path=require('path');
test('inline scripts parse',()=>{ const s=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'), all=[...s.matchAll(/<script>\n([\s\S]*?)\n<\/script>/g)];
  assert.ok(all.length>0); for(const m of all) assert.doesNotThrow(()=>new Function(m[1])); });
