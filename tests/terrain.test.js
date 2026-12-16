const test = require("node:test"), assert = require("node:assert");
const T = require("../terrain.js"), S = require("../sim.js");
const peak = name => { const B = S.LAND.find(L => L.name === name).box; let m = 0; for (let x = B[0]; x < B[2]; x += T.cell) for (let y = B[1]; y < B[3]; y += T.cell) m = Math.max(m, T.height(x, y)); return m; };
test("terrain: peak heights line up with the map islands", () => {
  for (const [name, lo, hi] of [["Naxos", 850, 1050], ["Samos", 1250, 1450], ["Ikaria", 900, 1060], ["Santorini", 400, 600]]) { const h = peak(name); assert.ok(h > lo && h < hi, name + " " + h); }
});
test("terrain: no height far from any island", () => assert.strictEqual(T.height(500, 500), 0));
