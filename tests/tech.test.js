const test = require("node:test"), assert = require("node:assert/strict"), Tech = require("../tech.js"), Lobby = require("../lobby.js"), Sim = require("../sim.js");
const store = (init) => { const m = new Map(init ? [[Tech.KEY, init]] : []); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, v); } }; };

test("tree: three hulls per nation, all nine are real ships, tiers in the planned order", () => {
  assert.deepEqual(Tech.NATIONS, ["US", "RU", "CN"]); assert.deepEqual(Tech.TREE.US, ["dd963", "ddg51", "cg47"]); assert.deepEqual(Tech.TREE.RU, ["pr956", "pr11551", "pr1164"]); assert.deepEqual(Tech.TREE.CN, ["t052c", "t052d", "t055"]);
  for (const n of Tech.NATIONS) for (const h of Tech.TREE[n]) { assert.equal(Tech.nationOf(h), n); assert.ok(Lobby.SHIP_TYPES.some(t => t.id === h), h); assert.equal(Sim.SHIPS[h].nation, n, "same nation as the sim class"); }
  assert.equal(Tech.nationOf("nope"), null); assert.equal(Tech.tierOf("cg47"), 2); assert.equal(Tech.tierOf("nope"), -1);
});

test("unlock: tier 1 free; tiers in order; paid from that nation's pool only", () => {
  const s = Tech.fresh(); assert.ok(Tech.owned(s, "dd963") && Tech.owned(s, "pr956") && Tech.owned(s, "t052c")); assert.ok(!Tech.owned(s, "ddg51"));
  assert.match(Tech.unlock(s, "cg47").msg, /previous/, "no skipping a tier"); assert.match(Tech.unlock(s, "ddg51").msg, /Need 150 US/);
  s.pts.RU = 999; assert.equal(Tech.unlock(s, "ddg51").ok, false, "RU points do not buy a US hull");
  s.pts.US = 160; const r = Tech.unlock(s, "ddg51"); assert.ok(r.ok && r.cost === 150); assert.equal(s.pts.US, 10); assert.ok(Tech.owned(s, "ddg51"));
  assert.match(Tech.unlock(s, "ddg51").msg, /Already/); assert.match(Tech.unlock(s, "cg47").msg, /Need 400 US/); s.pts.US = 400; assert.ok(Tech.unlock(s, "cg47").ok); assert.equal(s.pts.US, 0);
  assert.equal(Tech.unlock(s, "bogus").ok, false); assert.equal(Tech.unlock(s, "dd963").ok, false, "tier 1 is already yours");
});

test("payout: per kill / ID / intercept, win bonus once; bad input pays nothing", () => {
  const P = Tech.PAY, p = Tech.payout({ kills: 2, ids: 3, icpt: 4 }, true); assert.deepEqual([p.kills, p.ids, p.icpt, p.win], [2 * P.kill, 3 * P.id, 4 * P.icpt, P.win]); assert.equal(p.total, 2 * P.kill + 3 * P.id + 4 * P.icpt + P.win);
  assert.equal(Tech.payout({ kills: 1 }, false).win, 0, "a loss or draw: no win bonus, the rest still pays"); assert.equal(Tech.payout({ kills: 1 }, false).total, P.kill);
  assert.equal(Tech.payout(null, false).total, 0); assert.equal(Tech.payout({ kills: -5, ids: "x", icpt: NaN }, false).total, 0);
});

test("award: goes to the nation of the hull played; unknown hull or nothing earned changes nothing", () => {
  const s = Tech.fresh(); assert.equal(Tech.award(s, "t055", 70), 70); assert.deepEqual(s.pts, { US: 0, RU: 0, CN: 70 }); assert.equal(Tech.award(s, "pr1164", 12.9), 12); assert.equal(s.pts.RU, 12);
  assert.equal(Tech.award(s, "nope", 50), 0); assert.equal(Tech.award(s, "dd963", 0), 0); assert.equal(Tech.award(s, "dd963", -3), 0); assert.deepEqual(s.pts, { US: 0, RU: 12, CN: 70 });
});

test("save/load round trip; damaged or tampered saves are cleaned", () => {
  const st = store(), s = Tech.fresh(); s.pts.US = 500; Tech.unlock(s, "ddg51"); assert.ok(Tech.save(st, s)); const b = Tech.load(st); assert.deepEqual(b, s); assert.ok(Tech.owned(b, "ddg51"));
  assert.deepEqual(Tech.load(store("{not json")), Tech.fresh()); assert.deepEqual(Tech.load(store()), Tech.fresh()); assert.deepEqual(Tech.load({ getItem() { throw new Error("blocked"); } }), Tech.fresh());
  const t = Tech.clean({ pts: { US: -4, RU: "9", CN: 12.7, XX: 5 }, own: { cg47: true, ddg51: false, t052d: true, nope: true } });
  assert.deepEqual(t.pts, { US: 0, RU: 0, CN: 12 }); assert.ok(Tech.owned(t, "t052d") && !Tech.owned(t, "cg47") && !Tech.owned(t, "ddg51"), "a tier 3 without its tier 2 is dropped"); assert.ok(!t.own.nope);
  assert.equal(Tech.save({ setItem() { throw new Error("full"); } }, s), false);
});

test("every hull has a silhouette; loadout items are limited only by the points budget", () => {
  for (const n of Tech.NATIONS) for (const h of Tech.TREE[n]) assert.match(Tech.silhouette(h), /^<svg [^>]*><path /, h); assert.equal(Tech.silhouette("nope"), "");
  for (const i of Lobby.ITEMS) assert.equal(i.max, Math.floor(Lobby.BUDGET / i.cost), i.id); assert.equal(Lobby.ITEMS.find(i => i.id === "asm").max, 13);
  const r = Lobby.newRoom({ name: "x", mode: "solo", max: 4 }, "host", "H"); Lobby.move(r, "host", "A"); for (const [it, n] of [["ssm", 0], ["sam", 0], ["decoy", 0]]) assert.ok(Lobby.act(r, "host", { a: "load", id: "host", item: it, n }).ok);
  assert.ok(Lobby.act(r, "host", { a: "load", id: "host", item: "asm", n: 13 }).ok, "13 ASM = 78 pts fits in 80");
});
test("passive picture needs the passive receiver on", () => {
  const u = Sim.newShip(); u.land = true; u.x = 0; u.y = 0; u.esmOff = true; assert.deepEqual(Sim.echoView([u], [], u), []);
});
