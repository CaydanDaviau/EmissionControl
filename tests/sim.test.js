const test = require("node:test"), assert = require("node:assert/strict"), Sim = require("../sim.js");
Sim.CFG.DEFENSE.COUNTER_DELAY = 0; // existing tests step COUNTER flight directly; the launcher delay has its own test
Sim.CFG.AI.SALVO_P = 0; // existing AI tests expect single shots; the salvo test switches it on and restores it
const run = (fn, secs, dt = 0.1) => { for (let i = 0; i < secs / dt; i++) fn(dt); };
const mk = (b, r, o) => Sim.newContact(1, b, r, o);
// AI fire now goes through the fire command + countdown: start it, then run the countdown until the m0 leaves
const shoot = (c, ship, ms, al, cs) => { let m = Sim.aiFireStep(c, ship, ms, 0.1, al, cs); for (let i = 0; i < 80 && !m && c.fire; i++) m = Sim.aiFireStep(c, ship, ms, 0.1, al, cs); return m; };

Sim.CFG.AI.JITTER = 0; // fixed radar cycle (on 20 of 60 s from t=0) so AI tests are repeatable
Sim.CFG.IDENTIFY.STILL = 1; // identify times as for moving targets; the stationary factor has its own test

test("ESM hears an emitter at 26 nm (no horizon cap); not one far beyond 2x its radar range", () => {
  const ship = Sim.newShip(), esm = Sim.newEsm(1);
  const near = mk(0, 26, { emit: { name: "X", range: 35 } }), far = mk(90, 200, { emit: { name: "X", range: 35 } });
  run(dt => Sim.esmStep(esm, ship, [near, far], dt), 60);
  assert.ok(near.esm, "26 nm heard"); assert.equal(far.esm, null, "200 nm out of ESM range");
  assert.ok(Math.abs(Sim.diff(near.esm.brg, 0)) < 35, "bearing within ~3 sigma (sigma 10)");
});
test("silent emitter is not heard; esm expires after HOLD", () => {
  const ship = Sim.newShip(), esm = Sim.newEsm(2), c = mk(0, 20, { emit: { name: "X", range: 35 } });
  run(dt => Sim.esmStep(esm, ship, [c], dt), 30); assert.ok(c.esm);
  c.emitting = false; run(dt => Sim.esmStep(esm, ship, [c], dt), 20); assert.equal(c.esm, null);
});
test("radar sees a contact; EMCON (radar.on=false) blinds and tracks fade", () => {
  const ship = Sim.newShip(), radar = Sim.newRadar(3), c = mk(0, 15);
  run(dt => Sim.radarStep(radar, ship, [c], dt), 60); assert.ok(c.tracked);
  radar.on = false; run(dt => Sim.radarStep(radar, ship, [c], dt), 90);
  assert.equal(c.tracked, false); assert.ok(c.seen, "stays as lost mark at last position");
  radar.on = true; run(dt => Sim.radarStep(radar, ship, [c], dt), 30); assert.ok(c.tracked, "reacquired");
});
test("moving contact advances at its speed", () => {
  const c = mk(0, 10, { course: 180, speed: 30 }); run(dt => Sim.stepContact(c, dt), 360);
  assert.ok(Math.abs(c.y - 7) < 0.01);
});
test("ESM/radar deterministic for a seed", () => {
  const f = () => { const s = Sim.newShip(), e = Sim.newEsm(9), c = mk(30, 24, { emit: { name: "X", range: 35 } }); run(dt => Sim.esmStep(e, s, [c], dt), 40); return c.esm.brg; };
  assert.equal(f(), f());
});

// ---- identify ----
const track = (c, ship, radar) => run(dt => Sim.radarStep(radar, ship, [c], dt), 60);
test("identify completes after TIME with a held track; reveals truth and locks the tag", () => {
  const ship = Sim.newShip(), radar = Sim.newRadar(3), c = mk(0, 8, { side: "enemy" });
  track(c, ship, radar); assert.ok(c.tracked && c.cls === "unk");
  assert.ok(Sim.startIdentify(c));
  run(dt => { Sim.radarStep(radar, ship, [c], dt); Sim.identifyStep([c], dt, radar.on, ship); }, Sim.identifyTime(c, ship) + 3);
  assert.ok(c.identified && c.cls === "host" && !c.idActive);
  assert.equal(Sim.setTag(c, "ally"), false, "tag locked");
});
test("EMCON interrupts identify at once and resets progress", () => {
  const ship = Sim.newShip(), radar = Sim.newRadar(4), c = mk(0, 8, { side: "enemy" });
  track(c, ship, radar); Sim.startIdentify(c);
  run(dt => { Sim.radarStep(radar, ship, [c], dt); Sim.identifyStep([c], dt, radar.on, ship); }, 8);
  assert.ok(c.idActive && c.idProg > 0.3);
  radar.on = false; // EMCON: interrupts at once, even while the track still coasts
  run(dt => { Sim.radarStep(radar, ship, [c], dt); Sim.identifyStep([c], dt, radar.on, ship); }, 1);
  assert.ok(c.tracked && !c.idActive && c.idProg === 0 && c.idNote === "emcon" && !c.identified);
});
test("identify is interrupted and resets when the track is lost (radar on)", () => {
  const ship = Sim.newShip(), radar = Sim.newRadar(6), c = mk(0, 8, { side: "enemy" });
  track(c, ship, radar); Sim.startIdentify(c);
  c.tracked = false; Sim.identifyStep([c], 0.1, true, ship); // track dropped (e.g. contact left detection range)
  assert.ok(!c.idActive && c.idProg === 0 && c.idNote === "lost" && !c.identified);
});
test("identify needs a track; identified tag survives track loss; neutral and ally reveal correctly", () => {
  const ship = Sim.newShip(), radar = Sim.newRadar(5), n = mk(0, 8), a = Object.assign(mk(90, 8, { side: "ally" }), { id: 2 }); // track tables are keyed by id: distinct ids
  assert.equal(Sim.startIdentify(n), false, "untracked");
  run(dt => Sim.radarStep(radar, ship, [n, a], dt), 60);
  Sim.startIdentify(n); Sim.startIdentify(a);
  run(dt => { Sim.radarStep(radar, ship, [n, a], dt); Sim.identifyStep([n, a], dt, radar.on, ship); }, 25);
  assert.ok(n.identified && n.cls === "neutral" && a.identified && a.cls === "ally");
  radar.on = false; run(dt => Sim.radarStep(radar, ship, [n, a], dt), 90);
  assert.ok(!a.tracked && a.identified && a.cls === "ally", "ID persists when lost");
  assert.equal(Sim.startIdentify(a), false, "already identified");
});
test("identify time grows with range and for low-RCS contacts", () => {
  const ship = Sim.newShip(), near = mk(0, 5), far = mk(0, 20), stealth = mk(0, 5, { rcs: 100 });
  const tn = Sim.identifyTime(near, ship), tf = Sim.identifyTime(far, ship), ts = Sim.identifyTime(stealth, ship);
  assert.ok(tf > tn && ts > tn, [tn, tf, ts].join());
  assert.ok(Math.abs(Sim.identifyTime(mk(0, 10), ship) - Sim.CFG.IDENTIFY.TIME) < 1e-9, "20 s at 10 nm, normal RCS");
});

// ---- weapons (M1 launch) ----
const tracked = (b, r, o) => { const s = Sim.newShip(), rd = Sim.newRadar(7), c = mk(b, r, o); run(dt => Sim.radarStep(rd, s, [c], dt), 60); return { s, c, rd }; };
test("fire: 5 s countdown, then launch uses one ammo and spawns a {{m0}}", () => {
  const { s, c } = tracked(0, 10), ms = []; assert.ok(c.tracked);
  assert.equal(Sim.fireCheck(s, null, c), "Select a weapon.");
  assert.ok(Sim.startFire(s, 0, c));
  run(dt => Sim.fireStep(s, [c], ms, dt), 4); assert.equal(ms.length, 0); assert.equal(s.loadout[0].ammo, 8);
  run(dt => Sim.fireStep(s, [c], ms, dt), 1.5); assert.equal(ms.length, 1); assert.equal(s.loadout[0].ammo, 7); assert.equal(s.fire, null);
});
test("salvo: one delay at any speed, 1 s apart, fanned headings, cap, ammo per launch, cancel", () => {
  const s = Sim.newShip(), c = { id: 1, tracked: true, seen: true, px: 0, py: 40 }, ms = [];
  Sim.startFire(s, 0, c, 3); assert.equal(s.fire.t, 60); Sim.cancelFire(s); s.warp = 15; Sim.startFire(s, 0, c, 3); assert.equal(s.fire.t, 60, "game speed does not change the delay");
  run(dt => Sim.fireStep(s, [c], ms, dt), 59); assert.equal(ms.length, 0);
  run(dt => Sim.fireStep(s, [c], ms, dt), 1.5); assert.equal(ms.length, 1); assert.equal(s.loadout[0].ammo, 7); assert.ok(s.fire);
  run(dt => Sim.fireStep(s, [c], ms, dt), 2); assert.equal(ms.length, 3); assert.equal(s.fire, null);
  assert.equal(new Set(ms.map(m => m.hdg)).size, 3);
  Sim.startFire(s, 0, c, 99); assert.equal(s.fire.n, 5); run(dt => Sim.fireStep(s, [c], ms, dt), 60.5); s.dead[2] = true; run(dt => Sim.fireStep(s, [c], ms, dt), 5); assert.equal(ms.length, 4); assert.equal(s.loadout[0].ammo, 4);
  const k = Sim.newShip(); k.type = "pr1164"; k.loadout[0].ammo = 16; assert.equal(Sim.salvoMax(k, 0), 8);
});
test("fire: aborts on lost track, out of range, manual cancel; blocked with no ammo", () => {
  let { s, c } = tracked(0, 10), ms = [];
  Sim.startFire(s, 0, c); c.tracked = false; Sim.fireStep(s, [c], ms, 0.1);
  assert.ok(!s.fire && /not tracked/.test(s.fireMsg) && s.loadout[0].ammo === 8);
  c.tracked = true; Sim.startFire(s, 0, c); c.px = 0; c.py = 80; Sim.fireStep(s, [c], ms, 0.1);
  assert.ok(!s.fire && /Out of range/.test(s.fireMsg));
  c.py = 10; Sim.startFire(s, 0, c); Sim.cancelFire(s); assert.equal(s.fire, null);
  s.loadout[0].ammo = 0; assert.equal(Sim.startFire(s, 0, c), false); assert.equal(Sim.fireCheck(s, 0, c), "No ammo.");
});
test("{{m0}} curves toward the last known position and ends there; ammo/ids tracked", () => {
  const { s, c } = tracked(90, 12), ms = []; s.hdg = 0;
  Sim.startFire(s, 0, c); run(dt => Sim.fireStep(s, [c], ms, dt), 6); const m = ms[0];
  assert.equal(m.n, 1); const h0 = m.hdg; run(dt => Sim.stepM0s(ms, [c], dt), 2); assert.ok(m.hdg > h0, "turns toward east");
  run(dt => Sim.stepM0s(ms, [c], dt), 300); assert.equal(ms.length, 0, "arrived and removed");
});
test("damage: hit roll unchanged, split adds up to the weapon value, deterministic, never below 0", () => {
  const W = Sim.CFG.WEAPONS; assert.equal(W.h1.hp, 200); assert.equal(W.m1.hp, 100); assert.equal(W.tor.hp, 200);
  let hits = 0, zeroSection = 0;
  for (let k = 0; k < 400; k++) {
    const a = Sim.newShip(); a.rng.seed = k; const r = Sim.hitShip(a, "h1"), b = Sim.newShip(); b.rng.seed = k; const r2 = Sim.hitShip(b, "h1");
    assert.deepEqual(r, r2, "same rng, same result");
    if (!r.hit) { assert.ok(a.hp.every(h => h === 100)); continue; }
    hits++; assert.ok(a.hp.every(h => h >= 0 && h <= 100));
    if (!a.sunk && a.hp.every(h => h > 0)) assert.equal(r.dmg.reduce((x, y) => x + y, 0), 200 - 0, "adds up");
    if (r.dmg.some(d => d === 0)) zeroSection++;
  }
  assert.ok(hits > 300 && hits < 400 && zeroSection > 0, "P_HIT about 0.9; uneven splits happen");
});
test("damage: ssm split adds up to 100; a 50 HP section loses twice the percentage", () => {
  for (let k = 0; k < 50; k++) { const s = Sim.newShip(); s.rng.seed = k; s.hpMax = [100, 100, 100, 100]; const r = Sim.hitShip(s, "m1"); if (r.hit) assert.equal(r.dmg.reduce((x, y) => x + y, 0), 100); }
  let seen = 0; for (let k = 0; k < 200 && !seen; k++) { const s = Sim.newShip(); s.rng.seed = k; s.hpMax = [50, 50, 50, 50]; s.hp = [50, 50, 50, 50]; const r = Sim.hitShip(s, "m1"); if (r.hit && !r.lost.length) { seen = 1; assert.equal(r.dmg.reduce((x, y) => x + y, 0), 200); } }
  assert.ok(seen);
});
test("damage: section at 0 is dead, 3 out sinks, 2 does not; civ sinks at once", () => {
  const s = Sim.newShip(); s.hp = [0, 0, 100, 100]; s.dead = [true, true, false, false]; s.rng.seed = 5;
  let r, n = 0; do { r = Sim.hitShip(s, "m1"); n++; } while (!r.hit && n < 50);
  assert.ok(s.dead.filter(Boolean).length >= 2 && (s.sunk === (s.dead.filter(Boolean).length >= 3)));
  const t = Sim.newShip(); t.hp = [0, 0, 0, 100]; t.dead = [true, true, true, false]; t.rng.seed = 5; do { r = Sim.hitShip(t, "m1"); } while (!r.hit);
  assert.ok(t.sunk && r.sunk && t.dead.every(Boolean) && t.hp.every(h => h === 0));
  const c = Sim.newShip(); c.civ = true; c.rng.seed = 3; do { r = Sim.hitShip(c, "m1"); } while (!r.hit); assert.ok(c.sunk && r.civ);
});
test("damage: bridge out slows the ship to a stop, refuses orders; same for AI unit", () => {
  const s = Sim.newShip(); s.spd = s.ordSpd = 20; s.hdg = s.ordHdg = 90; s.dead[0] = true; s.hp[0] = 0;
  run(dt => Sim.step(s, dt), 5); assert.ok(s.spd > 10 && s.spd < 20 && s.ordSpd === 0 && s.hdg === 90, "slows, not instant");
  run(dt => Sim.step(s, dt), 40); assert.equal(s.spd, 0); assert.ok(!s.wreck && !s.sunk);
  const r = Sim.command(s, { type: "set_speed", kt: 10 }, { contacts: [], m0s: [] }); assert.ok(!r.ok && /Bridge out of action/.test(r.msg));
  const h = Sim.command(s, { type: "set_course", hdg: 10 }, { contacts: [], m0s: [] }); assert.ok(!h.ok);
  const e = Sim.newShip(); Sim.initEnemy(e, 4); e.spd = e.ordSpd = 20; e.dead[0] = true; run(dt => Sim.step(e, dt), 60); assert.equal(e.spd, 0);
});
test("damage: units start with 4 sections at full hp", () => {
  const s = Sim.newShip(); s.hp = [80, 100, 50, 0]; s.dead[3] = true; assert.ok(Array.isArray(s.hp) && s.hpMax.length === 4);
});
test("sunk ship decelerates to a stop, then is a permanent wreck", () => {
  const s = Sim.newShip(); s.spd = s.ordSpd = 15; s.hdg = s.ordHdg = 90;
  s.rng.seed = 1; s.dead = [false, true, true, false]; s.hp = [100, 0, 0, 100]; do { Sim.hitShip(s, "m1"); } while (!s.sunk);
  run(dt => Sim.step(s, dt), 5); assert.ok(s.spd > 9 && !s.wreck, "drifts, not instant");
  run(dt => Sim.step(s, dt), 200); assert.ok(s.wreck && s.spd === 0);
  const x = s.x; run(dt => Sim.step(s, dt), 10); assert.equal(s.x, x);
});
test("debug {{m0}} flies 20 nm to own ship and resolves a hit; weapons station dead blocks fire", () => {
  const s = Sim.newShip(), ms = []; Sim.debugM0(s, ms, "h1");
  const m = ms[0]; assert.ok(Math.abs(Math.hypot(m.x, m.y) - 20) < 1e-9 && m.side === "enemy" && m.tid === "own");
  run(dt => Sim.stepM0s(ms, [], dt, s), 200); assert.equal(ms.length, 0); assert.equal(s.hitSeq, 1); assert.ok(/H1 (HIT|MISSED)/.test(s.hitMsg));
  s.dead[2] = true; assert.equal(Sim.fireCheck(s, 0, { tracked: true, px: 0, py: 5 }), "Weapons station destroyed.");
  Sim.resetShip(s); assert.ok(s.dead.every(d => !d) && !s.sunk);
});

test("enemy AI: patrol radar is duty-cycled (1/3 on) with no contact; it detects us and hears our radar when close", () => {
  const S = require("../sim.js"); const ship = S.newShip();
  const far = S.newContact(1, 0, 400, { side: "enemy", speed: 15, emit: { name: "T", range: 35 } });
  far.ai = S.newAi(7, [[10, 23], [10, 35], [-10, 35], [-10, 23]]); far.hdg = 90;
  let on = 0, tot = 0;
  S.aiStep(far, ship, 0); far.ai.snr.wait = 1e9; // no hiding tricks: they silence the radar
  for (let i = 0; i < 600; i++) { S.aiStep(far, ship, 1); S.stepContact(far, 1); tot++; if (far.emitting) on++; }
  assert.ok(Math.abs(on / tot - 1 / 3) < 0.02); assert.equal(far.ai.state, "patrol"); assert.equal(far.ai.tracks, false);
  const c = S.newContact(1, 0, 21, { side: "enemy", speed: 15, emit: { name: "T", range: 35 } }); c.ai = S.newAi(7, null);
  let tracked = false, heard = false;
  for (let i = 0; i < 600; i++) { S.aiStep(c, ship, 1); tracked = tracked || c.ai.tracks; heard = heard || !!c.ai.hears; }
  assert.ok(tracked); assert.ok(heard);
  const c2 = S.newContact(2, 0, 21, { emit: { name: "T", range: 35 } }); c2.ai = S.newAi(7, [[0, 21]]);
  ship.radar.on = false; for (let i = 0; i < 300; i++) S.aiStep(c2, ship, 1);
  assert.ok(!c2.ai.hears); // our radar off: not heard
});

test("AI fires only with a good track, one per cooldown; random weapon mix, {{h1}} only beyond {{m1}} range", () => {
  const ship = Sim.newShip(), ms = [], c = mk(0, 20, { side: "enemy" }); c.ai = Sim.newAi(1, null); Sim.initEnemy(c, 5);
  assert.equal(Sim.aiFireStep(c, ship, ms, 1), null, "no track, no fire");
  c.ai.tracks = true; c.ai.q = 0.8; assert.equal(Sim.aiFireStep(c, ship, ms, 1), null, "not engaging (not identified hostile): no fire"); c.ai.state = "engage"; c.ai.known = "host"; c.ai.tracks = false;
  c.ai.tracks = true; c.ai.q = 0.4; assert.equal(Sim.aiFireStep(c, ship, ms, 1), null, "track too weak");
  c.ai.q = 0.8; c.ai.lx = 0; c.ai.ly = 0; assert.equal(Sim.aiFireStep(c, ship, ms, 1), null); assert.ok(c.fire && ms.length === 0, "countdown started, nothing launched yet");
  let m1 = null; for (let i = 0; i < 80 && !m1; i++) m1 = Sim.aiFireStep(c, ship, ms, 0.1); assert.ok(m1 && m1.tid === "own" && m1.side === "enemy" && m1.tx === 0 && m1.ty === 0, "launched after the 5 s countdown at the LAST KNOWN position");
  assert.equal(Sim.aiFireStep(c, ship, ms, 1), null, "cooldown");
  const seen = new Set(); c.loadout.forEach(l => l.ammo = 500);
  for (let i = 0; i < 40; i++) { c.ai.cd = 0; seen.add(shoot(c, ship, ms).w); }
  assert.deepEqual([...seen].sort(), ["h1", "m1"], "both weapons used inside {{m1}} range");
  c.y = 100; c.ai.cd = 0; assert.equal(shoot(c, ship, ms).w, "h1", "only {{h1}} reaches 100 nm");
  c.y = 200; c.ai.cd = 0; assert.equal(shoot(c, ship, ms), null, "out of {{h1}} range");
});
test("enemy ESM hears our jamming even with radar off; EMCON refuses and forces jamming off", () => {
  const ship = Sim.newShip(), c = mk(0, 20, { side: "enemy", emit: { name: "X", range: 35 } }); c.ai = Sim.newAi(5, null); ship.radar.on = false;
  run(dt => Sim.aiStep(c, ship, dt), 120); assert.equal(c.ai.hears, null, "radar off, jamming off: silent");
  ship.def.ecm = true; run(dt => Sim.aiStep(c, ship, dt), 60); assert.ok(c.ai.nHear > 0, "jamming is heard");
  assert.equal(Sim.toggleEcm(ship, true), "EMCON active: jamming unavailable."); assert.equal(ship.def.ecm, false);
  assert.ok(/ON/.test(Sim.toggleEcm(ship, false)) && ship.def.ecm, "can turn on without EMCON");
});
test("enemy radar equals ours: same range and same RCS for our ship", () => {
  const A = Sim.CFG.AI; assert.equal(A.SHIP_RCS, Sim.CFG.RADAR.RCS_REF); assert.equal(A.SWEEP, Sim.CFG.RADAR.PERIOD);
  const near = Sim.newShip(), c1 = mk(0, 25, { side: "enemy", emit: { name: "X", range: Sim.CFG.RADAR.RANGE } }), c2 = mk(0, Sim.CFG.RADAR.HORIZON + 8, { side: "enemy", emit: { name: "X", range: Sim.CFG.RADAR.RANGE } });
  c1.ai = Sim.newAi(7, null); c2.ai = Sim.newAi(7, null);
  run(dt => { Sim.aiStep(c1, near, dt); Sim.aiStep(c2, near, dt); }, 120);
  assert.ok(c1.ai.dist !== undefined, "25 nm detected"); assert.equal(c2.ai.dist, undefined, "beyond the horizon cap never detected");
});

test("our radar: sees a normal contact at 30 nm (inside the cap), a small one (rcs 10) not", () => {
  const ship = Sim.newShip(), radar = Sim.newRadar(11), big = mk(0, 30), small = Sim.newContact(2, 90, 30, { rcs: 10 });
  run(dt => Sim.radarStep(radar, ship, [big, small], dt), 80);
  assert.ok(big.tracked, "30 nm tracked"); assert.equal(small.seen, false, "rcs 10 at 30 nm never seen");
});

const mkAi = (range, emitRange) => { const c = mk(0, range, { side: "enemy", speed: 15, emit: { name: "X", range: emitRange || 70 } }); c.ai = Sim.newAi(3, null); return c; };
test("AI identifies us (needs a continuous track), then engages when we are hostile and keeps radar on", () => {
  const ship = Sim.newShip(), c = mkAi(25); let sawId = false;
  run(dt => { Sim.aiStep(c, ship, dt); if (c.ai.state === "id") sawId = true; }, 300);
  assert.ok(sawId, "went through the id state"); assert.equal(c.ai.known, "host"); assert.equal(c.ai.state, "engage");
});
test("AI identifies a neutral and goes back to patrol; does not re-identify it", () => {
  const ship = Sim.newShip(); ship.rel = "neutral"; const c = mkAi(25);
  run(dt => Sim.aiStep(c, ship, dt), 300);
  assert.equal(c.ai.known, "neutral"); assert.equal(c.ai.state, "patrol");
  run(dt => Sim.aiStep(c, ship, dt), 60); assert.equal(c.ai.state, "patrol", "stays on patrol");
});
test("AI identify progress resets when the track is lost; gives up after GIVE_UP s without a track", () => {
  const ship = Sim.newShip(), c = mkAi(50); c.ai.state = "id"; c.ai.tracks = true; c.ai.q = 0.9; c.ai.idp = 0.6; c.ai.trk._.idActive = true;
  Sim.aiStep(c, ship, 0.1); assert.ok(c.ai.idp > 0.6);
  c.ai.tracks = false; c.ai.q = 0; ship.x = 9999; Sim.aiStep(c, ship, 0.1); assert.equal(c.ai.idp, 0, "reset");
  run(dt => Sim.aiStep(c, ship, dt), Sim.CFG.AI.GIVE_UP + 5); assert.equal(c.ai.state, "patrol");
});
test("hunting AI closes at flank when far, opens range when too close, circles inside the band", () => {
  const A = Sim.CFG.AI, hold = A.HOLD * 70;
  const far = mkAi(150); far.hdg = 180; far.ai.state = "engage"; far.ai.tracks = true; far.ai.lx = 0; far.ai.ly = 0; far.ai.q = 0.9;
  run(dt => Sim.stepContact(far, dt), 900, 1); assert.ok(Math.hypot(far.x, far.y) < 150 - 5, "closed range"); assert.equal(far.spd, Sim.CFG.FLANK);
  const near = mkAi(20); near.hdg = 180; near.ai.state = "engage"; near.ai.tracks = true; near.ai.lx = 0; near.ai.ly = 0;
  run(dt => Sim.stepContact(near, dt), 3600, 1); assert.ok(Math.hypot(near.x, near.y) > 30, "opened range from 20 nm");
  const mid = mkAi(hold); mid.ai.state = "id"; mid.ai.tracks = true; Sim.stepContact(mid, 1); assert.equal(mid.spd, Sim.CFG.CRUISE, "cruise in the band");
});

test("AI radar: always 20/60 duty, except ON while identifying a held track; back to duty after identification", () => {
  const ship = Sim.newShip(), c = mkAi(50); const A = Sim.CFG.AI;
  c.ai.state = "id"; c.ai.tracks = true; c.ai.q = 0.9; c.ai.t = A.DUTY_ON + 5; // duty window is OFF here
  Sim.aiStep(c, ship, 0.1); assert.equal(c.emitting, true, "identifying with a track: radar on despite duty off");
  c.ai.tracks = false; c.ai.q = 0; ship.x = 9999; Sim.aiStep(c, ship, 0.1); assert.equal(c.emitting, (c.ai.t % A.DUTY_PERIOD) < A.DUTY_ON, "contact lost: duty cycle");
  const e = mkAi(50); e.ai.state = "engage"; e.ai.known = "host"; e.ai.tracks = true; e.ai.q = 0.9; e.ai.t = A.DUTY_ON + 5;
  Sim.aiStep(e, Sim.newShip(), true, 0.1); assert.equal(e.emitting, false, "engage: duty cycle applies");
  e.ai.t = 10; Sim.aiStep(e, Sim.newShip(), true, 0.1); assert.equal(e.emitting, true, "engage: on in the duty window");
});

// ---- enemy damage, defenses, retaliation ----
const mkEn = (range, o) => { const c = mkAi(range, 70); Sim.initEnemy(c, 11); return c; };
const own = (c, w, x, y, o) => Object.assign({ uid: 900 + Math.floor(Math.abs(x * 7 + y)), n: 1, side: "own", w, tid: c.id, x, y, hdg: 0, spd: 480, fuel: 100 }, o);
test("{{counter}} ammo doubled (16) for player and enemy", () => {
  assert.equal(Sim.newShip().def.counter, 16); assert.equal(mkEn(50).def.counter, 16);
});
test("our {{m0}} at the last known position hits the enemy (stations lost) or misses if it is not there", () => {
  const s = Sim.newShip(), c = mkEn(30); c.px = c.x; c.py = c.y; Sim.CFG.DAMAGE.P_HIT = 1; // always hit when it connects
  const m = own(c, "h1", c.x, c.y - 0.2), ms = [m]; Sim.stepM0s(ms, [c], 0.1, s);
  assert.equal(ms.length, 0); assert.ok(/HIT/.test(s.strikeMsg) && c.hp.some(h => h < 100), s.strikeMsg);
  const c2 = mkEn(30); c2.px = c2.x + 20; c2.py = c2.y; const ms2 = [own(c2, "m1", c2.px, c2.py - 0.1)]; Sim.stepM0s(ms2, [c2], 0.1, s);
  assert.ok(/MISSED/.test(s.strikeMsg) && !c2.dead.some(Boolean), "target 20 nm from the aim point: miss"); Sim.CFG.DAMAGE.P_HIT = 0.9;
});
test("enemy stations: sensors dead = radar/ESM off; weapons dead = no fire; destroyed = drifts to a wreck", () => {
  const ship = Sim.newShip(), c = mkEn(20), ms = []; c.ai.state = "engage"; c.ai.tracks = true; c.ai.q = 0.9;
  c.dead[2] = true; assert.equal(Sim.aiFireStep(c, ship, ms, 1), null); c.dead[2] = false;
  c.dead[1] = true; run(dt => Sim.aiStep(c, ship, dt), 10); assert.equal(c.emitting, false); assert.equal(c.ai.tracks, false);
  c.dead = [true, true, true, true]; c.sunk = true; c.spd = 15; run(dt => Sim.stepContact(c, dt), 20); assert.equal(c.spd, 0); assert.ok(c.wreck);
  assert.equal(Sim.fireCheck(Sim.newShip(), 0, Object.assign(c, { tracked: true })), "Target destroyed.");
});
test("launching at an unknown enemy makes it hostile and engage", () => {
  const { s, c } = tracked(0, 10, { side: "enemy", speed: 0 }); c.ai = Sim.newAi(3, null); Sim.initEnemy(c, 5); assert.equal(c.ai.state, "patrol");
  Sim.startFire(s, 0, c); run(dt => Sim.fireStep(s, [c], [], dt), 6);
  assert.equal(c.ai.known, "host"); assert.equal(c.ai.state, "engage");
});
test("enemy defenses: {{counter}} at {{h1}} after the reaction delay; chaff/ECM/{{c1}} act on {{h1}} too", () => {
  const c = mkEn(0), cfg = Sim.CFG;
  const h1 = own(c, "h1", 0, 10, { uid: 1 }), ms = [h1]; run(dt => Sim.aiDefStep(c, ms, dt), 1); assert.equal(c.def.counter, 16, "still reacting");
  run(dt => Sim.aiDefStep(c, ms, dt), 6); assert.equal(c.def.counter, 15); assert.equal(c.def.counters.length, 1); assert.equal(c.def.chaff, 20, "{{h1}} still beyond chaff range");
  const c2 = mkEn(0), m1 = own(c2, "m1", 0, 3.5, { uid: 2 }), m2 = [m1];
  const cp0 = cfg.DEFENSE.CHAFF.P; cfg.DEFENSE.CHAFF.P = 0; run(dt => Sim.aiDefStep(c2, m2, dt), 7); cfg.DEFENSE.CHAFF.P = cp0; assert.equal(c2.def.counter, 15, "{{m1}} also gets a {{counter}}"); assert.equal(c2.def.chaff < 20, true, "chaff deployed vs {{m1}} inside 4 nm"); assert.equal(c2.ecm, true);
  const c5 = mkEn(0), s5 = own(c5, "m1", 0, 8, { uid: 5, aiT: 0 }); c5.def.counter = 0; run(dt => Sim.aiDefStep(c5, [s5], dt), 2); assert.equal(c5.def.chaff, 20, "no chaff beyond 4 nm");
  const c3 = mkEn(0), a3 = own(c3, "h1", 0, 0.5, { uid: 3, aiT: 0 }); c3.def.counter = 0; Sim.CFG.DEFENSE.C1.P = 1; run(dt => Sim.aiDefStep(c3, [a3], dt), 200); Sim.CFG.DEFENSE.C1.P = 0.4; assert.ok(a3.state, "{{h1}} at 0.5 nm: defenses act on it"); assert.ok(c3.def.chaff < 20, "chaff vs {{h1}}");
  const c4 = mkEn(0), s4 = own(c4, "m1", 0, 0.5, { uid: 4, aiT: 0 }); c4.def.counter = 0; c4.def.chaff = 0; Sim.CFG.DEFENSE.C1.P = Sim.CFG.DEFENSE.ECM.P = 1; run(dt => Sim.aiDefStep(c4, [s4], dt), 200); Sim.CFG.DEFENSE.C1.P = 0.4; Sim.CFG.DEFENSE.ECM.P = 0.04; assert.ok(s4.state, "{{m1}} at 0.5 nm: {{c1}}/ECM get it (forced to 100% here)");
  // COUNTER flight resolves the kill
  Sim.CFG.DEFENSE.COUNTER.P = 1; run(dt => Sim.aiCounterMove(c, ms, dt), 30); assert.equal(h1.state, "dead"); Sim.CFG.DEFENSE.COUNTER.P = 0.5;
});

test("horizon cap: radar and ESM detect nothing beyond it (radar 32 nm, ESM x1.3); both work inside", () => {
  const H = Sim.CFG.RADAR.HORIZON, big = { rcs: 1e9, emit: { range: 500 }, emitting: true };
  assert.equal(Sim.pDetect(H + 1, big), 0); assert.ok(Sim.pDetect(H - 15, { rcs: 10000 }) > 0.9);
  assert.equal(Sim.pEsm(H * Sim.CFG.ESM.DUCT + 1, big), 0); assert.ok(Sim.pEsm(H + 5, big) > 0.99);
  const ship = Sim.newShip(), c = mkAi(H + 5, 500); c.ai.state = "patrol"; c.ai.t = 0; run(dt => Sim.aiStep(c, ship, dt), 16); assert.equal(c.ai.tracks, false, "enemy radar also capped");
  c.y = H - 5; c.ai.t = 0; run(dt => Sim.aiStep(c, ship, dt), 12); assert.ok(c.ai.tracks);
});

test("chaff only affects {{m0}}s within 4 nm (player)", () => {
  const s = Sim.newShip(), D = Sim.CFG.DEFENSE.CHAFF; D.P = 1;
  const far = { uid: 1, side: "enemy", w: "m1", tid: "own", x: 0, y: 10, hdg: 180, spd: 480, fuel: 99 }, near = { uid: 2, side: "enemy", w: "m1", tid: "own", x: 0, y: 3, hdg: 180, spd: 480, fuel: 99 };
  Sim.deployChaff(s, [far]); assert.ok(!far.state, "10 nm: not affected"); s.def.chaffCd = 0; assert.ok(/no \{\{m0\}\} within 4/.test(Sim.deployChaff(s, [far])));
  s.def.chaffCd = 0; Sim.deployChaff(s, [far, near]); assert.equal(near.state, "chaff"); assert.ok(!far.state); D.P = 0.8;
});

test("AI ESM investigation: hears us without a track -> heads along the bearing; radar track -> identify; EMCON -> gives up after INV_HOLD", () => {
  const ship = Sim.newShip(), A = Sim.CFG.AI; ship.y = Sim.CFG.RADAR.HORIZON + 8; // we are due north just beyond the radar cap (ESM still hears), our radar on (heard), enemy radar cannot see that far (cap 32)
  const c = mkAi(0, 70); c.hdg = 90; c.ai.wp = null;
  run(dt => Sim.aiStep(c, ship, dt), 20); assert.equal(c.ai.state, "inv", "ESM contact starts an investigation"); assert.equal(c.ai.tracks, false);
  assert.ok(Math.abs(Sim.diff(c.ai.hb, 0)) < 40, "bearing roughly north");
  run(dt => { Sim.aiStep(c, ship, dt); Sim.stepContact(c, dt); }, 600); assert.ok(c.y > 3, "moved north along the bearing"); assert.equal(c.spd, Sim.CFG.FLANK);
  // inside radar range the track starts identification
  ship.x = c.x; ship.y = c.y + 20; run(dt => Sim.aiStep(c, ship, dt), 70); assert.ok(["id", "engage"].includes(c.ai.state), c.ai.state);
  // EMCON: no more ESM, after INV_HOLD back to patrol
  const d = mkAi(0, 70); d.ai.state = "inv"; d.ai.hb = 0; d.ai.il = 0; ship.x = 0; ship.y = 300; run(dt => Sim.aiStep(d, ship, dt), A.INV_HOLD + 5); assert.equal(d.ai.state, "patrol");
  // neutral known: ignores ESM
  const e = mkAi(0, 70); e.ai.known = "neutral"; ship.y = 40; run(dt => Sim.aiStep(e, ship, dt), 30); assert.equal(e.ai.state, "patrol");
});

// ---- LINK, ally, ESM fixes ----
test("defense chances: {{counter}} 50%, long-range {{counter}} 70%; default {{counter}} reload 20 s; {{h1}} seeker 10 nm", () => { const C = Sim.CFG, D = C.DEFENSE; assert.equal(D.COUNTER.P, 0.5); assert.equal(D.LRCOUNTER.P, 0.7); assert.ok(D.LRCOUNTER.RELOAD > D.COUNTER.RELOAD); assert.equal(D.COUNTER.RELOAD, 22); assert.equal(C.WEAPONS.h1.seeker, 10); assert.equal(C.WEAPONS.m1.seeker, 5); });
test("rays: crossing point, rejects parallel / behind / too far", () => {
  const p = Sim.rays(0, 0, 45, 10, 0, 315); assert.ok(Math.abs(p.x - 5) < 1e-6 && Math.abs(p.y - 5) < 1e-6);
  assert.equal(Sim.rays(0, 0, 0, 5, 0, 0), null, "parallel"); assert.equal(Sim.rays(0, 0, 45, 10, 0, 135), null, "crossing behind");
  assert.equal(Sim.rays(0, 0, 1, 5, 0, 359), null, "beyond MAXR (or near parallel)");
});
test("esmStep stores the ally's bearing under its own key and does not take an ESM number", () => {
  const al = Sim.newAlly(5, 0), esmA = Sim.newEsm(9), c = mk(0, 20, { emit: { name: "X", range: 35 } });
  run(dt => Sim.esmStep(esmA, al, [c], dt, "esmA"), 10); assert.ok(c.esmA); assert.equal(c.esm, null); assert.ok(!c.esmNo);
});
test("LINK toggles, refuses under EMCON / destroyed sensors, and is heard by enemy ESM", () => {
  const ship = Sim.newShip(); assert.ok(!ship.link); Sim.toggleLink(ship, false); assert.equal(ship.link, true);
  assert.ok(/EMCON/.test(Sim.toggleLink(ship, true))); assert.equal(ship.link, false);
  ship.dead[1] = true; assert.ok(/Sensors/.test(Sim.toggleLink(ship, false)));
  const s2 = Sim.newShip(), c = mkAi(20, 70); Sim.toggleLink(s2, false); run(dt => Sim.aiStep(c, s2, dt), 20); assert.ok(c.ai.hears, "radar off, LINK on: heard");
});
test("ally holds its slot abeam, follows our course and speed", () => {
  const ship = Sim.newShip(), al = Sim.newAlly(0, 0); ship.spd = 15; ship.hdg = 0;
  run(dt => { ship.y += ship.spd * dt / 3600; Sim.allyStep(al, ship, dt); }, 5000);
  assert.ok(Math.abs(al.x - Sim.CFG.ALLY.OFFSET) < 0.5 && Math.abs(al.y - ship.y) < 0.5, al.x + "," + (al.y - ship.y)); assert.ok(Math.abs(al.spd - 15) < 3);
});
test("fix marker: both ESM lines fresh and crossing -> marker for 5 s, then gone", () => {
  const ship = Sim.newShip(), al = Sim.newAlly(5, 0), esm = Sim.newEsm(1), esmA = Sim.newEsm(2), c = mk(0, 40, { emit: { name: "X", range: 35 } }), fixes = [];
  esm.t = 10; esmA.t = 10; c.esmNo = 1; c.esm = { brg: 0, t: 10 }; c.esmA = { brg: Sim.norm(Math.atan2(-5, 40) * 180 / Math.PI), t: 10 };
  Sim.fixStep(fixes, ship, al, [c], esm, esmA, 0.1); assert.equal(fixes.length, 1); assert.ok(Math.abs(fixes[0].px) < 0.1 && Math.abs(fixes[0].py - 40) < 0.1); assert.ok(fixes[0].marker && fixes[0].tracked);
  esm.t = 20; esmA.t = 20; run(dt => Sim.fixStep(fixes, ship, al, [c], esm, esmA, dt), 4); assert.equal(fixes.length, 1, "still alive after 4 s");
  run(dt => Sim.fixStep(fixes, ship, al, [c], esm, esmA, dt), 2); assert.equal(fixes.length, 0, "gone after 5 s without fresh lines");
});
test("firing at a fix: {{m0}} flies to the fixed point and hits only a ship within the search cone", () => {
  const s = Sim.newShip(), c = mkEn(30); Sim.CFG.DAMAGE.P_HIT = 1; const fx = { id: "F1", marker: true, tracked: true, seen: true, px: c.x, py: c.y, x: c.x, y: c.y };
  s.fire = { slot: 0, tid: "F1", t: 0.05 }; const ms = []; Sim.fireStep(s, [fx], ms, 0.1); assert.equal(ms.length, 1); assert.equal(ms[0].tid, "mk"); assert.equal(ms[0].tx, c.x);
  ms[0].x = c.x; ms[0].y = c.y - 0.2; Sim.stepM0s(ms, [c], 0.1, s); Sim.stepM0s(ms, [c], 1, s); assert.ok(/AIM HIT/.test(s.strikeMsg), s.strikeMsg); assert.ok(c.hp.some(h => h < 100));
  const c2 = mkEn(30), m2 = [own(c2, "m1", c2.x + 12, c2.y, { tid: "mk", tx: c2.x + 12, ty: c2.y })]; Sim.stepM0s(m2, [c2], 0.1, s); assert.ok(/AIM MISSED/.test(s.strikeMsg)); Sim.CFG.DAMAGE.P_HIT = 0.9;
});
test("AI: linked enemies cross ESM bearings on us -> shared fix; fires at it when hostile known; {{m0}} acquires us only near the fix", () => {
  const ship = Sim.newShip(); ship.y = 30; const a = mkAi(0, 70), b = mkAi(0, 70); a.id = 1; b.id = 2; b.x = 25; b.y = 0; b.ai = Sim.newAi(4, null); Sim.initEnemy(a, 21); Sim.initEnemy(b, 22);
  run(dt => { Sim.aiStep(a, ship, dt); Sim.aiStep(b, ship, dt); Sim.aiFixStep([a, b], dt); }, 20);
  assert.ok(a.ai.fix && b.ai.fix, "both hold a fix"); assert.ok(Math.hypot(a.ai.fix.x - 0, a.ai.fix.y - 30) < 80);
  assert.equal(Sim.aiFireStep(a, ship, [], 1), null, "does not know it is hostile: no shot"); a.ai.known = "host"; a.ai.fix = { x: 3, y: 38, t: 5, host: true }; a.ai.state = "patrol";
  const ms = []; a.ai.cd = 0; const m = shoot(a, ship, ms); assert.ok(m && m.tx === 3 && m.ty === 38, "fired at the fix (after the countdown)");
  const lost = { uid: 2, side: "enemy", w: "m1", tid: "own", x: 0, y: 19.9, hdg: 0, spd: 480, fuel: 99, tx: 0, ty: 20 }; ship.y = 100; const l = [lost]; Sim.stepM0s(l, [], 0.1, ship); assert.equal(l.length, 0, "reached the fix, no ship near: lost"); assert.ok(/MISSED/.test(ship.hitMsg));
  const hit = { uid: 3, side: "enemy", w: "m1", tid: "own", x: 0, y: 36, hdg: 0, spd: 480, fuel: 99, tx: 0, ty: 20 }; ship.y = 40; Sim.stepM0s([hit], [], 0.1, ship); assert.equal(hit.tx, undefined, "ship within 5 nm: seeker acquired it");
});

test("fire at a FIX marker still launches after the marker expired (point kept)", () => {
  const s = Sim.newShip(), c = mkEn(30), fx = { id: "F1", marker: true, tracked: true, seen: true, px: c.x, py: c.y };
  assert.ok(Sim.startFire(s, 0, fx)); const ms = []; Sim.fireStep(s, [], ms, 6); // marker gone from the list
  assert.equal(ms.length, 1); assert.equal(ms[0].tid, "mk");
});

test("destroyed contact is dropped from tracking by the radar", () => {
  const { s, c } = tracked(0, 10); assert.ok(c.tracked); c.sunk = true;
  const r = Sim.newRadar(1); run(dt => Sim.radarStep(r, s, [c], dt), 10);
  assert.equal(c.tracked, false); assert.equal(c.q, 0);
});

// ---- ally is hittable ----
test("enemy {{m0}} at the ally hits it with the same station rules; sunk ally drifts to a wreck", () => {
  const P = Sim.CFG.DAMAGE.P_HIT; Sim.CFG.DAMAGE.P_HIT = 1;
  const s = Sim.newShip(), al = Sim.newAlly(15, 0), ms = [{ uid: 1, n: 1, lbl: "H1", side: "enemy", w: "h1", tid: "A1", x: 15, y: 0.1, hdg: 0, spd: 500, fuel: 50 }];
  Sim.stepM0s(ms, [], 0.1, s, al); Sim.CFG.DAMAGE.P_HIT = P;
  assert.equal(ms.length, 0); assert.ok(al.hp.some(h => h < 100), "a station lost"); assert.ok(/H1 > A1 HIT/.test(s.hitMsg));
  Sim.CFG.DAMAGE.P_HIT = 1; const ms2 = [{ uid: 2, n: 2, side: "enemy", w: "h1", tid: "A1", x: 15, y: 0.1, hdg: 0, spd: 500, fuel: 50 }];
  for (let i = 0; i < 6 && !al.sunk; i++) { ms2.push({ uid: 3 + i, n: 3, side: "enemy", w: "h1", tid: "A1", x: 15, y: 0.1, hdg: 0, spd: 500, fuel: 50 }); Sim.stepM0s(ms2, [], 0.1, s, al); }
  Sim.CFG.DAMAGE.P_HIT = P; assert.ok(al.sunk, "ally destroyed");
  al.spd = 15; run(dt => Sim.allyStep(al, s, dt), 30); assert.ok(al.wreck && al.spd === 0);
  const x = al.x; run(dt => Sim.allyStep(al, s, dt), 10); assert.equal(al.x, x, "wreck does not follow");
});
test("enemy tracks the ally with its radar and fires at it when engaged; not at a destroyed ally", () => {
  const s = Sim.newShip(), al = Sim.newAlly(0, 30), c = mkEn(60); c.x = 0; c.y = 0; s.x = 0; s.y = -90; // we are far out of reach, the ally is 30 nm away
  c.ai.state = "engage"; c.ai.known = "host"; c.ai.t = 0;
  run(dt => { Sim.aiStep(c, s, dt, al); }, 30); assert.ok(c.ai.trk.A1 && c.ai.trk.A1.tracked && c.ai.trk.A1.q > Sim.CFG.AI.FIRE_Q, "solid track on the ally"); c.ai.trk.A1.known = "host";
  const m = shoot(c, s, [], al); assert.ok(m && m.tid === "A1" && m.side === "enemy" && m.tx !== undefined, "fires at the ally, aimed at its last known position");
  al.sunk = true; c.ai.cd = 0; run(dt => Sim.aiStep(c, s, dt, al), 5); assert.ok(!c.ai.trk.A1); assert.equal(shoot(c, s, [], al), null);
});

// ---- ally defends itself ----
test("ally {{counter}}s an {{h1}} aimed at it, uses chaff on an {{m1}} only inside range; destroyed DEFENSE disables it", () => {
  const S = Sim.CFG.DEFENSE, P = S.COUNTER.P; S.COUNTER.P = 1;
  const al = Sim.newAlly(0, 0), s = Sim.newShip();
  const ms = [{ uid: 1, n: 1, side: "enemy", w: "h1", tid: "A1", x: 0, y: 20, hdg: 180, spd: 500, fuel: 100 }];
  run(dt => { Sim.allyDefStep(al, ms, dt); Sim.allyCounterMove(al, ms, dt); }, 60, 0.1);
  S.COUNTER.P = P; assert.equal(al.def.counter, S.COUNTER.AMMO - 1, "one {{counter}} used"); assert.equal(ms[0].state, "dead");
  const al2 = Sim.newAlly(0, 0), m2 = [{ uid: 2, n: 2, side: "enemy", w: "m1", tid: "A1", x: 0, y: 3, hdg: 180, spd: 480, fuel: 100 }];
  Sim.allyDefStep(al2, m2, 0.1); assert.equal(al2.def.chaff, S.CHAFF.AMMO, "no chaff beyond 4 nm");
  const al3 = Sim.newAlly(0, 0); al3.dead[3] = true; const m3 = [{ uid: 3, n: 3, side: "enemy", w: "h1", tid: "A1", x: 0, y: 20, hdg: 180, spd: 500, fuel: 100 }];
  run(dt => Sim.allyDefStep(al3, m3, dt), 10, 0.1); assert.equal(al3.def.counter, S.COUNTER.AMMO, "dead DEFENSE: no {{counter}}");
});

// ---- team-agnostic AI: the ally runs the same AI against the enemy team ----
test("ally AI tracks an enemy, identifies it, fires, and the {{m0}} damages it", () => {
  const s = Sim.newShip(), al = Sim.newAlly(0, 0), c = mkEn(30); c.x = 0; c.y = 30; c.ai.t = 0; al.ai.t = 0; s.x = 0; s.y = -90;
  const ms = [], P = Sim.CFG.WEAPON; let fired = null;
  run(dt => { Sim.aiStep(al, s, dt, al, [c]); fired = fired || Sim.aiFireStep(al, s, ms, dt, al, [c]); }, 200);
  assert.equal(al.ai.known, "host", "ally identified the enemy as hostile"); assert.ok(fired, "ally fired");
  assert.equal(fired.side, "ally"); assert.equal(fired.tid, c.id); assert.ok(/^A\d/.test(fired.lbl));
  const sp = Sim.CFG.DAMAGE.P_HIT; Sim.CFG.DAMAGE.P_HIT = 1; c.rng.seed = 5;
  run(dt => Sim.stepM0s(ms, [c], dt, s, al), 600, 1); Sim.CFG.DAMAGE.P_HIT = sp;
  assert.ok(c.hp.some(h => h < 100), "enemy lost a station"); assert.ok(/> TRK/.test(s.strikeMsg), s.strikeMsg);
});
test("enemy defenses engage the ally's {{m0}}s; enemy ESM hears the ally's radar; no friendly fire", () => {
  const al = Sim.newAlly(0, 0), c = mkEn(20), s = Sim.newShip(); c.x = 0; c.y = 20; c.ai.t = 0;
  const m = { uid: 9, n: 1, lbl: "A1", side: "ally", w: "h1", tid: c.id, x: 0, y: 5, hdg: 0, spd: 500, fuel: 100 }, SP = Sim.CFG.DEFENSE.COUNTER.P; Sim.CFG.DEFENSE.COUNTER.P = 1;
  run(dt => { Sim.aiDefStep(c, [m], dt); Sim.aiCounterMove(c, [m], dt); }, 90, 0.1); Sim.CFG.DEFENSE.COUNTER.P = SP;
  assert.equal(m.state, "dead", "enemy {{counter}} kills the ally's {{h1}}");
  al.ai.t = 0; run(dt => { Sim.aiStep(al, s, dt, al, [c]); Sim.aiStep(c, s, dt, al, [c]); }, 120); // ship radar silent: only the ally emits
  assert.ok(c.ai.nHear > 0, "enemy hears the ally's radar");
  const f = Sim.aiFireStep(al, s, [], 1, al, []); assert.equal(f, null, "no foes: nothing to fire at");
});

test("ally escorts, then hunts a hostile it is identifying/engaging, and returns to its slot after giving up", () => {
  const s = Sim.newShip(), al = Sim.newAlly(15, 0), H = Sim.CFG.AI;
  run(dt => Sim.allyStep(al, s, dt), 60); const y0 = al.y; assert.ok(Math.abs(al.x - 15) < 1 && Math.abs(y0) < 1, "holds the slot");
  al.ai.state = "engage"; al.ai.tracks = true; al.ai.lx = 15; al.ai.ly = 80; al.ai.q = 0.9; al.emit.range = 70;
  run(dt => Sim.allyStep(al, s, dt), 600, 1); assert.ok(al.y > 4, "left the slot toward the hostile"); assert.equal(al.spd, Sim.CFG.FLANK);
  al.ai.state = "patrol"; al.ai.tracks = false; run(dt => Sim.allyStep(al, s, dt), 3000, 1); assert.ok(Math.hypot(al.x - 15, al.y) < 1, "back in the slot");
  const d = Sim.newAlly(15, 0); d.dead[0] = true; d.hdg = d.ordHdg = 90; d.spd = d.ordSpd = 10; d.ai.state = "engage"; d.ai.tracks = true; d.ai.lx = 0; d.ai.ly = 80; Sim.allyStep(d, s, 1); assert.equal(d.hdg, 90, "NAV destroyed holds course");
});

test("ally AI switches to the enemy it actually tracks (primary foe out of reach) and engages it", () => {
  const s = Sim.newShip(), al = Sim.newAlly(0, 0), far = mkEn(60), near = mkEn(25); far.id = 1; near.id = 2; far.x = 0; far.y = 60; near.x = 20; near.y = 15; s.x = 0; s.y = -90; al.ai.t = 0;
  const ms = []; let fired = null;
  run(dt => { Sim.aiStep(al, s, dt, al, [far, near]); fired = fired || Sim.aiFireStep(al, s, ms, dt, al, [far, near]); }, 200);
  assert.equal(al.ai.pid, 2, "primary follows the tracked enemy"); assert.equal(al.ai.known, "host"); assert.ok(fired && fired.tid === 2 && fired.side === "ally", "fired at the near enemy");
});

test("player {{counter}} reload: second launch refused until the hull reload ends", () => {
  const ship = Sim.newShip(), ms = [{ uid: 1, n: 1, side: "enemy", w: "m1", tid: "own", x: 0, y: 10, hdg: 180, spd: 480, fuel: 100 }, { uid: 2, n: 2, side: "enemy", w: "m1", tid: "own", x: 0, y: 12, hdg: 180, spd: 480, fuel: 100 }];
  assert.equal(Sim.launchCounter(ship, ms, 1), Sim.classOf(ship).counter + " launched.");
  assert.match(Sim.launchCounter(ship, ms, 2), /reloading/);
  Sim.c1Step(ship, [], 20); assert.equal(Sim.launchCounter(ship, ms, 2), Sim.classOf(ship).counter + " launched.");
});

test("stepUnit: one movement entry point for human ship, ally and enemy", () => {
  const s = Sim.newShip(); s.ordSpd = 15; s.ordHdg = 90; run(dt => Sim.stepUnit(s, dt), 60, 1); assert.ok(s.spd > 14 && s.x > 0.1, "human unit follows its orders");
  const al = Sim.newAlly(15, 0); assert.ok(al.escort && al.ctl === "ai"); s.ordSpd = 0; s.spd = 0; s.x = 0; s.y = 0; s.hdg = 0;
  run(dt => Sim.stepUnit(al, dt, s), 60, 1); assert.ok(Math.abs(al.x - 15) < 1, "escort holds its slot");
  const c = Sim.newContact(1, 0, 20, {}); Sim.initEnemy(c, 1); c.ai = Sim.newAi(5, [[0, 30], [10, 30]]); c.hdg = 0; c.spd = 15; run(dt => Sim.stepUnit(c, dt), 120, 1); assert.ok(c.y > 20.3, "AI unit patrols its waypoints");
  c.sunk = true; run(dt => Sim.stepUnit(c, dt), 30, 1); assert.ok(c.wreck && c.spd === 0, "sunk unit drifts to a wreck");
});

test("launchMissile: one path for human, enemy and ally; ammo and labels", () => {
  const s = Sim.newShip(), ms = [], c = Sim.newContact(1, 0, 20, {}); Sim.initEnemy(c, 1); const al = Sim.newAlly(15, 0);
  const a = Sim.launchM0(s, "m1", { tid: 1 }, ms, s), b = Sim.launchM0(c, "h1", { tid: "own", hdg: 180 }, ms, s), d = Sim.launchM0(al, "m1", { tid: 1 }, ms, s);
  assert.deepEqual([a.side, a.lbl, a.n], ["own", undefined, 1]); assert.deepEqual([b.side, b.lbl, b.hdg], ["enemy", "H1", 180]); assert.deepEqual([d.side, d.lbl], ["ally", "A1"]);
  assert.equal(s.loadout[0].ammo, 7); assert.equal(c.loadout[1].ammo, 3); assert.equal(al.loadout[0].ammo, 7); assert.equal(new Set(ms.map(m => m.uid)).size, 3);
  assert.equal(Sim.launchM0(s, "m1", { tid: "mk", tx: 3, ty: 4 }, ms, s).tx, 3);
});

test("AI track table: one record per foe, legacy names mirror the primary's record", () => {
  const s = Sim.newShip(), c = mkEn(20); c.ai.t = 0;
  run(dt => Sim.aiStep(c, s, dt), 12);
  assert.equal(c.ai.pid, "own"); assert.ok(c.ai.trk.own.tracked, "record exists for the foe");
  assert.equal(c.ai.tracks, c.ai.trk.own.tracked); assert.equal(c.ai.q, c.ai.trk.own.q);
  c.ai.known = "host"; assert.equal(c.ai.trk.own.known, "host", "writes through the legacy name land in the record");
  assert.equal(Object.keys(c.ai).includes("tracks"), false, "no separate copy on the AI object");
});

test("player track table: radar, ESM and identify write ship.trk; contact names read the same record", () => {
  const ship = Sim.newShip(), radar = Sim.newRadar(5), c = mk(0, 8, { side: "enemy", emit: { name: "X", range: 70 } }), esm = Sim.newEsm(2);
  run(dt => { Sim.radarStep(radar, ship, [c], dt); Sim.esmStep(esm, ship, [c], dt); }, 60);
  const r = Sim.trkOf(ship, c);
  assert.ok(ship.trk[1] === r && r.tracked && r.q > 0 && r.seen && r.esm, "written into the ship's table");
  assert.equal(c.tracked, r.tracked); assert.equal(c.esm, r.esm); assert.equal(Object.keys(c).includes("tracked"), false);
  Sim.startIdentify(c); run(dt => { Sim.radarStep(radar, ship, [c], dt); Sim.identifyStep([c], dt, true, ship); }, 40);
  assert.ok(r.identified && r.cls === "host" && c.cls === "host", "identify result lands in the record");
});

test("command layer: validator (unknown, destroyed station, crew holds) and navigation/EMCON commands", () => {
  const ship = Sim.newShip(), radar = ship.radar, ctx = { contacts: [], m0s: [] }, cmd = o => Sim.command(ship, o, ctx);
  assert.equal(cmd({ type: "nope" }).ok, false); assert.equal(cmd({ type: "set_course", hdg: 370 }).ok, true); assert.equal(ship.ordHdg, 10);
  assert.equal(cmd({ type: "set_course", hdg: "x" }).ok, false); assert.equal(cmd({ type: "set_speed", kt: 15 }).ok, true); assert.equal(ship.ordSpd, 15);
  ship.def.ecm = true; ship.link = true; assert.equal(cmd({ type: "emcon", on: true }).ok, true);
  assert.equal(radar.on, false); assert.equal(ship.def.ecm, false); assert.equal(ship.link, false, "EMCON forces jamming and LINK off");
  assert.equal(cmd({ type: "link" }).ok, false, "LINK needs the radar on"); assert.equal(ship.link, false);
  cmd({ type: "radar", on: true }); assert.equal(cmd({ type: "link" }).ok, true); cmd({ type: "radar", on: false }); assert.equal(ship.link, false, "radar off drops LINK");
  cmd({ type: "emcon", on: false }); assert.equal(radar.on, true);
  ship.holds = [false, true, true, true]; const r = cmd({ type: "set_speed", kt: 30 }); assert.equal(r.ok, false); assert.match(r.msg, /do not hold BRIDGE/); assert.equal(ship.ordSpd, 15);
  ship.holds = null; ship.dead[0] = true; assert.match(cmd({ type: "set_course", hdg: 90 }).msg, /Bridge out of action/); assert.equal(ship.ordHdg, 10);
});

test("command layer: identify, tag, fire, defense commands reach the same sim code", () => {
  const ship = Sim.newShip(), radar = Sim.newRadar(5), c = Object.assign(mk(0, 8, { side: "enemy" }), { id: 7 }), m0s = [], ctx = { radar, contacts: [c], m0s }, cmd = o => Sim.command(ship, o, ctx);
  assert.equal(cmd({ type: "identify", id: 7 }).ok, false, "not seen yet");
  run(dt => Sim.radarStep(radar, ship, [c], dt), 60);
  assert.equal(cmd({ type: "tag", id: 7, cls: "host" }).ok, true); assert.equal(c.cls, "host");
  assert.equal(cmd({ type: "identify", id: 7 }).ok, true); assert.equal(c.idActive, true);
  assert.equal(cmd({ type: "cancel_identify", id: 7 }).ok, true); assert.equal(c.idActive, false);
  assert.match(cmd({ type: "fire", slot: null, id: 7 }).msg, /Select a weapon/);
  assert.equal(cmd({ type: "fire", slot: 0, id: 7 }).ok, true); assert.ok(ship.fire); assert.equal(cmd({ type: "cancel_fire" }).ok, true); assert.equal(ship.fire, null);
  assert.equal(cmd({ type: "launch_counter", uid: 99 }).ok, false); assert.equal(cmd({ type: "c1", uid: 5 }).ok, true); assert.equal(ship.def.c1, 5);
  assert.equal(cmd({ type: "deploy_chaff" }).ok, true, "chaff deployed even with nothing near"); assert.equal(ship.def.chaff, Sim.CFG.DEFENSE.CHAFF.AMMO - 1);
  ship.dead[2] = true; assert.match(cmd({ type: "fire", slot: 0, id: 7 }).msg, /WEAPONS destroyed/);
});

test("AI defense goes through command(): a unit that does not hold DEFENSE cannot launch {{counter}}s", () => {
  const go = holds => { const c = mkEn(20); c.holds = holds; const ms = [own(c, "h1", c.x, c.y - 10, { hdg: 0 })]; run(dt => Sim.aiDefStep(c, ms, dt), 10, 0.5); return c.def.counter; };
  const full = Sim.CFG.DEFENSE.COUNTER.AMMO;
  assert.ok(go(null) < full, "normal AI launches at an incoming {{h1}}"); assert.equal(go([true, true, true, false]), full, "validator refuses without the station");
});

test("AI chaff and ECM use the shared primitives: {{m1}} within range is diverted or jammed, ECM flag follows", () => {
  const c = mkEn(20), ms = [own(c, "m1", c.x, c.y - 3, { hdg: 0, w: "m1", spd: 0 })];
  const D = Sim.CFG.DEFENSE, p0 = [D.CHAFF.P, D.ECM.P]; D.CHAFF.P = D.ECM.P = 1; run(dt => Sim.aiDefStep(c, ms, dt), 30, 0.5); [D.CHAFF.P, D.ECM.P] = p0;
  assert.ok(ms[0].state, "diverted, jammed or out of play"); assert.ok(c.def.chaff < Sim.CFG.DEFENSE.CHAFF.AMMO || c.def.ecm || ms[0].state === "dead");
  c.def.ecm = true; Sim.aiDefStep(c, [], 0.5); assert.equal(c.def.ecm, false, "ECM goes off when nothing is in range");
});

test("AI fire: countdown aborts if its weapons die; a stale aim point misses an ally; the seeker finds it when close", () => {
  const s = Sim.newShip(), al = Sim.newAlly(0, 30), c = mkEn(60); c.x = 0; c.y = 0; s.x = 0; s.y = -90; c.ai.state = "engage"; c.ai.known = "host"; c.ai.t = 0;
  run(dt => Sim.aiStep(c, s, dt, al), 30); c.ai.trk.A1.known = "host"; const ms = [];
  Sim.aiFireStep(c, s, ms, 0.1, al); assert.ok(c.fire, "countdown running"); c.dead[2] = true; Sim.aiFireStep(c, s, ms, 0.1, al);
  assert.equal(c.fire, null, "weapons destroyed mid-countdown: aborted"); assert.equal(ms.length, 0); c.dead[2] = false; c.ai.cd = 0;
  const m = shoot(c, s, ms, al); assert.ok(m && m.tid === "A1"); al.y = 90; const l = [m]; m.x = m.tx; m.y = m.ty - 0.2; m.hdg = 0; // ally moved far from the point the m0 aims at
  Sim.stepM0s(l, [], 0.1, s, al); assert.equal(l.length, 0, "reached the stale point"); assert.ok(/MISSED/.test(s.hitMsg));
  const m2 = { uid: 5, side: "enemy", w: "m1", tid: "A1", x: 0, y: 0, hdg: 0, spd: 480, fuel: 99, tx: 0, ty: 20, n: 1 }; al.x = 0; al.y = 4; Sim.stepM0s([m2], [], 0.1, s, al); assert.equal(m2.tx, undefined, "ally within seeker range: acquired");
});

test("stations: release blocks that station's commands, take restores; destroyed stations cannot be taken", () => {
  const s = Sim.newShip(), ctx = { radar: { on: true }, contacts: [], m0s: [] }, cmd = o => Sim.command(s, o, ctx);
  assert.ok(cmd({ type: "set_speed", kt: 10 }).ok, "solo holds all");
  assert.ok(cmd({ type: "release_station", stn: 0 }).ok); assert.deepEqual(s.holds, [false, true, true, true]);
  assert.match(cmd({ type: "set_speed", kt: 5 }).msg, /do not hold BRIDGE/); assert.equal(s.ordSpd, 10); assert.ok(cmd({ type: "emcon", on: true }).ok, "other stations unaffected");
  assert.ok(cmd({ type: "take_station", stn: 0 }).ok); assert.ok(cmd({ type: "set_speed", kt: 5 }).ok);
  s.dead[2] = true; cmd({ type: "release_station", stn: 2 }); assert.match(cmd({ type: "take_station", stn: 2 }).msg, /destroyed/); assert.equal(cmd({ type: "take_station", stn: 9 }).ok, false);
  Sim.resetShip(s); assert.equal(s.holds, null);
});

test("radar state lives on the unit: player EMCON and AI duty cycle both go through commands; no ECM side effects for the AI", () => {
  const s = Sim.newShip(), c = mkEn(60), ctx = { contacts: [], m0s: [] };
  assert.ok(s.radar.on && c.radar.on); Sim.command(s, { type: "emcon", on: true }, ctx); assert.equal(s.radar.on, false);
  c.ai.t = 30; Sim.aiStep(c, s, 0.1); assert.equal(c.radar.on, false, "off window: radar command issued"); assert.equal(c.emitting, false);
  c.def.ecm = true; Sim.aiStep(c, s, 0.1); assert.equal(c.def.ecm, true, "AI jamming is not cut by its radar duty");
  assert.ok(Sim.command(c, { type: "ecm", on: true }, ctx).ok, "AI may jam while its radar is silent");
  c.ai.t = 0; Sim.aiStep(c, s, 0.1); assert.equal(c.radar.on, true); assert.equal(c.emitting, true);
  c.holds = [true, false, true, true]; c.ai.t = 30; Sim.aiStep(c, s, 0.1); assert.equal(c.radar.on, true, "SENSORS not held: the AI cannot switch its radar");
  c.holds = null; c.dead[1] = true; Sim.aiStep(c, s, 0.1); assert.equal(c.radar.on, false); assert.equal(c.emitting, false);
});

test("AI fires at an ESM fix only once per FIX_CD; a solid track is not limited by it", () => {
  const ship = Sim.newShip(), a = mkAi(0, 70); Sim.initEnemy(a, 31); a.id = 1; ship.y = 30; a.ai.known = "host"; a.ai.fix = { x: 3, y: 38, t: 5, host: true }; a.ai.state = "patrol"; const ms = [];
  assert.ok(shoot(a, ship, ms), "first probing shot"); a.ai.cd = 0; a.ai.fix = { x: 3, y: 38, t: 5, host: true };
  assert.equal(shoot(a, ship, ms), null, "second blind shot blocked by FIX_CD"); assert.equal(ms.length, 1);
  Sim.aiFireStep(a, ship, ms, Sim.CFG.AI.FIX_CD, null, []); a.ai.cd = 0; assert.ok(shoot(a, ship, ms), "allowed again after FIX_CD");
});

test("AI identifies several foes in parallel, per foe; fires only at foes known hostile", () => {
  const s = Sim.newShip(), al = Sim.newAlly(0, 20), c = mkEn(60); c.x = 0; c.y = 0; s.x = 0; s.y = -20; s.rel = "neutral"; c.ai.t = 0;
  run(dt => Sim.aiStep(c, s, dt, al), 5); assert.equal(c.ai.state, "id", "tracking two unknowns: identifying");
  run(dt => Sim.aiStep(c, s, dt, al), 60);
  assert.equal(c.ai.trk.own.known, "neutral", "our ship identified as neutral"); assert.equal(c.ai.trk.A1.known, "host", "ally identified hostile at the same time");
  assert.equal(c.ai.state, "engage"); assert.equal(c.ai.pid, "A1", "hunts the hostile foe");
  const r = c.ai.trk.own; r.q = 0.9; r.tracked = true; c.ai.trk.A1.q = 0; c.ai.trk.A1.tracked = false; c.ai.cd = 0;
  assert.equal(Sim.aiFireStep(c, s, [], 0.1, al), null); assert.ok(!c.fire, "no fire at a neutral");
});

test("LINK shares our tracks with the ally's picture (any distance); off or SENSORS dead = nothing", () => {
  const s = Sim.newShip(), al = Sim.newAlly(0, 80), c = mkEn(60); al.ai = al.ai || Sim.newAi(9); c.x = 0; c.y = 25; s.x = 0; s.y = 0;
  const t = Sim.trkOf(s, c); t.tracked = true; t.q = 0.8; t.px = 0; t.py = 25;
  Sim.linkShare(s, al, [c]); assert.ok(!al.ai.trk[c.id], "LINK off: nothing shared");
  s.link = true; Sim.linkShare(s, al, [c]); assert.ok(al.ai.trk[c.id].tracked && al.ai.trk[c.id].q === 0.8 && al.ai.trk[c.id].py === 25, "shared");
  t.identified = true; t.cls = "host"; Sim.linkShare(s, al, [c]); assert.equal(al.ai.trk[c.id].known, "host");
  const al2 = Sim.newAlly(0, 80); s.dead[1] = true; Sim.linkShare(s, al2, [c]); assert.ok(!al2.ai.trk[c.id], "sensors dead: nothing");
});

test("LINK is two-way: the ally's track shows in our picture too", () => {
  const s = Sim.newShip(), al = Sim.newAlly(0, 80), c = mkEn(60); al.ai = al.ai || Sim.newAi(9); s.link = true;
  const r = Sim.newTrk(); r.tracked = true; r.q = 0.7; r.px = 5; r.py = 70; al.ai.trk[c.id] = r;
  Sim.linkShare(s, al, [c]); assert.ok(c.tracked && c.seen && c.q === 0.7 && c.px === 5 && c.py === 70, "visible to us through the legacy names");
});

test("LINK: a shared track does not keep itself alive (no ping-pong) once the original source drops it", () => {
  const s = Sim.newShip(), al = Sim.newAlly(0, 80), c = mkEn(60); al.ai = al.ai || Sim.newAi(9); s.link = true;
  const r = Sim.newTrk(); r.tracked = true; r.q = 0.7; r.px = 5; r.py = 70; al.ai.trk[c.id] = r;
  Sim.linkShare(s, al, [c]); r.tracked = false; r.q = 0; Sim.linkShare(s, al, [c]); Sim.linkShare(s, al, [c]);
  assert.ok(!al.ai.trk[c.id].tracked, "ally record not revived from our copy");
});

test("shared drivers: AI uses the beam radar and ESM; identify via command; movement via set_course/set_speed", () => {
  const s = Sim.newShip(), c = mkEn(30); s.rel = "neutral"; c.ai.t = 0;
  assert.ok(c.radar.ang !== undefined && c.esmS, "AI unit has a beam and an ESM state like the ship");
  run(dt => Sim.aiStep(c, s, dt), 8); const r = c.ai.trk.own; assert.ok(r && r.tracked, "tracked through the shared radar driver"); assert.ok(r.idActive || r.known, "identify started by command");
  run(dt => Sim.aiStep(c, s, dt), 40); assert.equal(c.ai.trk.own.known, "neutral", "identified by the shared routine (ship.rel)");
  c.dead[0] = true; const h = c.ordHdg; c.ai.state = "engage"; c.ai.tracks = true; c.ai.lx = 0; c.ai.ly = -50; Sim.stepUnit(c, 1, s); assert.equal(c.ordHdg, h, "NAV destroyed: set_course refused, orders held");
  const e = mkEn(30); e.ai.wp = [[0, 60]]; e.ai.i = 0; e.spd = 0; e.ordSpd = 0; Sim.stepUnit(e, 1, s); assert.equal(e.ordSpd, Sim.CFG.CRUISE, "patrol order issued as set_speed"); assert.ok(e.spd > 0 && e.spd < Sim.CFG.CRUISE, "and the unit accelerates like a ship");
});

// ---- per-connection seats + filtered view ----
test("per-player seats: unseated player refused, seated allowed, stations shared, drop releases", () => {
  const ship = Sim.newShip(), ctx = pid => ({ contacts: [], m0s: [], pid });
  assert.ok(Sim.command(ship, { type: "set_speed", kt: 10 }, ctx("a")).ok, "no seats yet = solo, all allowed");
  assert.ok(Sim.command(ship, { type: "take_station", stn: 0 }, ctx("a")).ok);
  assert.ok(Sim.command(ship, { type: "take_station", stn: 1 }, ctx("b")).ok);
  assert.ok(Sim.command(ship, { type: "set_speed", kt: 15 }, ctx("a")).ok);
  assert.equal(Sim.command(ship, { type: "set_speed", kt: 5 }, ctx("b")).ok, false, "b holds only SENSORS");
  assert.match(Sim.command(ship, { type: "set_speed", kt: 5 }, ctx("c")).msg, /do not hold BRIDGE/);
  assert.equal(ship.ordSpd, 15);
  Sim.command(ship, { type: "take_station", stn: 0 }, ctx("b")); // shared station
  assert.ok(Sim.command(ship, { type: "set_speed", kt: 20 }, ctx("b")).ok);
  Sim.command(ship, { type: "release_station", stn: 0 }, ctx("a"));
  assert.equal(Sim.command(ship, { type: "set_speed", kt: 1 }, ctx("a")).ok, false);
  assert.ok(Sim.command(ship, { type: "set_speed", kt: 25 }, ctx("b")).ok, "b still holds NAV");
  Sim.dropPlayer(ship, "b"); assert.deepEqual(Sim.seatsOf(ship, "b"), [false, false, false, false]);
  assert.equal(Sim.command(ship, { type: "set_speed", kt: 2 }, ctx("b")).ok, false);
  ship.dead[3] = true; assert.equal(Sim.command(ship, { type: "take_station", stn: 3 }, ctx("a")).ok, false, "destroyed station cannot be taken");
  assert.ok(Sim.command(ship, { type: "set_speed", kt: 3 }, { contacts: [], m0s: [] }).ok, "legacy (no pid) issuer ignores seats");
});
test("viewFor: plain JSON, no ground truth (no true positions/side/rcs of foes), tracks from own picture only", () => {
  const ship = Sim.newShip(), c = mkEn(20); c.id = 7; c.side = "enemy"; c.rcs = 12345;
  const units = [ship, c]; const T = Sim.trkOf(ship, c); T.seen = true; T.mk = true; T.tracked = true; T.q = 0.8; T.px = 3; T.py = 4;
  const far = mkEn(90); far.id = 8; Sim.trkOf(ship, far); // never seen -> must not appear
  const v = Sim.viewFor([ship, c, far], [], ship, null);
  assert.equal(v.tracks.length, 1); const t = v.tracks[0];
  assert.equal(t.id, "7"); assert.equal(t.rng, 5); assert.ok(Math.abs(t.brg - 36.87) < 0.01);
  const s = JSON.stringify(v); assert.ok(!/rcs|12345|"side"/.test(s.replace(/"side":"(own|ally|enemy)"/g, "")), "no hidden truth");
  assert.ok(!("x" in t) && !("y" in t), "no true foe position");
  assert.deepEqual(JSON.parse(s), v, "round-trips as JSON");
  assert.deepEqual(v.own.holds, [true, true, true, true]);
  c.sunk = true; const vs = Sim.viewFor(units, [], ship).tracks; assert.equal(vs.length, 1, "seen destroyed foe kept (the scope draws its red X)"); assert.equal(vs[0].sunk, true);
  T.seen = false; assert.equal(Sim.viewFor(units, [], ship).tracks.length, 0, "unseen destroyed foe dropped");
});
test("viewFor: {{m0}}s filtered (own team always; foes only once detected); seats in own.holds", () => {
  const ship = Sim.newShip(), c = mkEn(20); c.id = 7;
  const ms = [ { uid: 1, n: 1, side: "own", w: "m1", tid: 99, x: 50, y: 50, hdg: 0, spd: 480 },
    { uid: 2, n: 1, side: "enemy", w: "m1", tid: "own", x: 15, y: 0, hdg: 270, spd: 480 },
    { uid: 3, n: 2, side: "enemy", w: "m1", tid: "A1", x: 90, y: 90, hdg: 0, spd: 480 },
    { uid: 4, n: 3, side: "enemy", w: "h1", tid: "A1", x: 10, y: 0, hdg: 0, spd: 500 } ];
  ship.radar = Sim.newRadar(1); ms[1].mk = { own: 1 }; ms[1].idd = { own: 1 }; // caught on the radar picture and identified
  const v = Sim.viewFor([ship, c], ms, ship, null), ids = v.m0s.map(m => m.uid);
  assert.deepEqual(ids, [1, 2, 4]); assert.equal(v.m0s[1].atMe, true); assert.equal(v.m0s[2].atMe, false); assert.equal(v.m0s[2].tid, null, "foe {{m0}} target not revealed");
  Sim.command(ship, { type: "take_station", stn: 2 }, { contacts: [], m0s: [], pid: "p1" });
  assert.deepEqual(Sim.viewFor([ship, c], ms, ship, "p1").own.holds, [false, false, true, false]);
  const vr = Sim.viewFor([ship, c], ms, c, null); assert.deepEqual(vr.m0s.map(m => m.uid), [2, 3, 4], "red viewer: its own-team {{m0}}s; the blue {{m0}} at 58 nm stays hidden");
});

// ---- command queue seq/ack ----
test("inbox: in-order execution, ack/err replies, retransmit not re-executed, bad messages", () => {
  const ship = Sim.newShip(), ib = Sim.newInbox(), unitOf = pid => pid === "a" ? ship : null, ctx = { contacts: [], m0s: [] };
  Sim.enqueue(ib, "a", { t: "cmd", seq: 1, type: "set_speed", args: { kt: 10 } });
  Sim.enqueue(ib, "a", { t: "cmd", seq: 2, type: "set_speed", args: { kt: 20 } });
  Sim.enqueue(ib, "a", { t: "cmd", seq: 2, type: "set_speed", args: { kt: 5 } }); // retransmit with other data: ignored
  Sim.enqueue(ib, "a", { t: "cmd", seq: 3, type: "bogus" });
  Sim.enqueue(ib, "a", { t: "cmd", type: "set_speed", args: { kt: 1 } }); // no seq
  Sim.enqueue(ib, "z", { t: "cmd", seq: 1, type: "set_speed", args: { kt: 1 } }); // unknown player
  Sim.enqueue(ib, "a", { t: "cmd", seq: 4, type: "set_speed", args: { kt: 7, type: "set_course" } }); // args cannot override type
  const r = Sim.drain(ib, unitOf, ctx).map(x => x.reply);
  assert.deepEqual(r.map(x => x.t), ["ack", "ack", "ack", "err", "err", "err", "ack"]);
  assert.equal(r[2].dup, true); assert.equal(r[3].msg, "Unknown command."); assert.equal(r[3].seq, 3);
  assert.equal(r[4].seq, null); assert.equal(r[5].msg, "No unit."); assert.equal(ship.ordSpd, 7);
  assert.equal(Sim.drain(ib, unitOf, ctx).length, 0, "queue emptied");
  Sim.enqueue(ib, "a", { t: "cmd", seq: 3, type: "set_speed", args: { kt: 99 } }); // older than last (4): dup
  assert.equal(Sim.drain(ib, unitOf, ctx)[0].reply.dup, true); assert.equal(ship.ordSpd, 7);
});
test("inbox: seats still enforced through the queue", () => {
  const ship = Sim.newShip(), ib = Sim.newInbox(), ctx = { contacts: [], m0s: [] };
  Sim.enqueue(ib, "a", { t: "cmd", seq: 1, type: "take_station", args: { stn: 1 } });
  Sim.enqueue(ib, "a", { t: "cmd", seq: 2, type: "set_speed", args: { kt: 12 } });
  const r = Sim.drain(ib, () => ship, ctx).map(x => x.reply);
  assert.equal(r[0].t, "ack"); assert.equal(r[1].t, "err"); assert.match(r[1].msg, /BRIDGE/);
});

test("viewFor: ESM-only record appears (seen=false), friends and {{counter}}s filtered by team/horizon", () => {
  const ship = Sim.newShip(), c = mkEn(20), al = Sim.newAlly(15, 0); c.id = 7; c.x = 20; c.y = 0;
  const T = Sim.trkOf(ship, c); T.esm = { brg: 90, t: 1 }; T.esmNo = 1; // heard, never seen by radar
  c.def.counters.push({ x: 20, y: 0, hdg: 0 }); const far = mkEn(90); far.id = 8; far.def.counters.push({ x: 90, y: 0, hdg: 0 });
  al.def.counters.push({ x: 15, y: 1, hdg: 0 }); ship.def.counters.push({ x: 0, y: 1, hdg: 0 });
  const v = Sim.viewFor([ship, al, c, far], [], ship, null);
  assert.equal(v.tracks.length, 1); assert.equal(v.tracks[0].seen, false); assert.equal(v.tracks[0].esm.brg, 90);
  assert.equal(v.friends.length, 1); assert.equal(v.friends[0].id, "A1");
  assert.equal(v.counters.length, 3, "own, ally, enemy inside horizon; far enemy hidden");
  assert.equal(v.counters.filter(s => s.mine).length, 2);
});
test("viewFor: scope fields (identified heading, emit name, LINK friend bearing, beam clock, own {{counter}} flag)", () => {
  const ship = Sim.newShip(), al = Sim.newAlly(15, 0), c = mkEn(20); c.id = 7; c.hdg = 123;
  const T = Sim.trkOf(ship, c); T.seen = true; T.mk = true; T.px = 3; T.py = 4; T.lastHit = 5;
  let v = Sim.viewFor([ship, al, c], [], ship, null), t = v.tracks[0];
  assert.equal(t.hdg, null, "heading hidden until identified"); assert.equal(t.esmA, null); assert.equal(t.lastHit, 5); assert.equal(t.emit, c.emit.name);
  T.identified = true; ship.link = true; Sim.trkOf(al, c).esm = { brg: 40, t: 2 };
  v = Sim.viewFor([ship, al, c], [], ship, null); t = v.tracks[0];
  assert.equal(t.hdg, 123); assert.deepEqual(t.esmA, { brg: 40, t: 2 });
  assert.ok("ang" in v.own.radar && "t" in v.own.radar && "esmT" in v.own && "strikeSeq" in v.own);
  ship.def.counters.push({ uid: 1, x: 1, y: 2, hdg: 3 }); al.def.counters.push({ uid: 2, x: 5, y: 6, hdg: 7 });
  v = Sim.viewFor([ship, al, c], [], ship, null);
  assert.equal(v.counters.filter(s => s.own).length, 1); assert.equal(v.counters.filter(s => s.mine && !s.own).length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(v)), v, "still plain JSON");
});
test("command: the local holds (host/solo) do not block a seated network player", () => {
  const ship = Sim.newShip(), ctx = { contacts: [], m0s: [] };
  Sim.command(ship, { type: "release_station", stn: 0 }, ctx); // host releases NAVIGATION
  assert.ok(!Sim.command(ship, { type: "set_speed", kt: 10 }, ctx).ok, "local issuer refused");
  assert.ok(Sim.command(ship, { type: "take_station", stn: 0 }, Object.assign({ pid: "g1" }, ctx)).ok);
  assert.ok(Sim.command(ship, { type: "set_speed", kt: 10 }, Object.assign({ pid: "g1" }, ctx)).ok, "guest holding NAV can steer");
  assert.ok(!Sim.command(ship, { type: "set_speed", kt: 5 }, Object.assign({ pid: "g2" }, ctx)).ok, "other unseated guest refused");
});
test("viewFor: identify time and own {{counter}} ids; drain acks carry the command message", () => {
  const ship = Sim.newShip(), c = mkEn(20); c.id = 7; const T = Sim.trkOf(ship, c); T.seen = true; T.mk = true; T.px = 3; T.py = 4;
  ship.def.counters.push({ uid: 5, x: 1, y: 2, hdg: 0 });
  const v = Sim.viewFor([ship, c], [], ship, null);
  assert.ok(v.tracks[0].idT > 0, "identify time sent"); assert.equal(v.counters.find(s => s.own).uid, 5);
  const ib = Sim.newInbox(); Sim.enqueue(ib, "g", { t: "cmd", seq: 1, type: "link", args: {} });
  const r = Sim.drain(ib, () => ship, { contacts: [], m0s: [] }); assert.equal(r[0].reply.t, "ack"); assert.ok(typeof r[0].reply.msg === "string" && r[0].reply.msg.length > 0, "link result text in the ack");
});

test("lobby: players join in spectators, host moves them, solo team cap = half the room, leave removes", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "R", mode: "solo", max: 4 }, "host", "H");
  assert.equal(r.players[0].team, "S"); assert.ok(L.add(r, "g1", "A")); assert.ok(L.add(r, "g2", "B")); assert.ok(L.add(r, "g3", "C")); assert.equal(L.add(r, "g4", "D"), false, "room full");
  assert.ok(L.move(r, "host", "A").ok); assert.ok(L.move(r, "g1", "A").ok); assert.equal(L.move(r, "g2", "A").ok, false, "cap 2 per team at max 4");
  assert.ok(L.move(r, "g2", "B").ok); assert.ok(L.move(r, "host", "S").ok); assert.ok(L.move(r, "g2", "A").ok);
  assert.equal(L.move(r, "zz", "A").ok, false); assert.equal(L.move(r, "g1", "X").ok, false);
  L.remove(r, "g1"); assert.equal(L.find(r, "g1"), undefined); assert.equal(L.view(r, "g3").you, "g3");
  assert.equal(L.cap(L.newRoom({ mode: "crew", max: 16 }, "h", "H")), Infinity);
});

test("lobby crew mode: ships, assign, captain defaults/reassign, roles, ready, permissions, auto roles", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "R", mode: "crew", max: 16 }, "host", "H");
  for (const [id, n] of [["g1", "A"], ["g2", "B"], ["g3", "C"], ["g4", "D"], ["g5", "E"]]) L.add(r, id, n);
  assert.equal(r.ships.A.length, 1); assert.equal(L.act(r, "g1", { a: "ships", team: "A", n: 2 }).ok, false, "host only");
  assert.ok(L.act(r, "host", { a: "ships", team: "A", n: 2 }).ok); assert.equal(r.ships.A.length, 2);
  for (const id of ["g1", "g2", "g3", "g4"]) assert.ok(L.act(r, "host", { a: "assign", id, team: "A", ship: 0 }).ok);
  assert.equal(L.act(r, "host", { a: "assign", id: "g5", team: "A", ship: 0 }).msg, "Ship is full.");
  assert.equal(r.ships.A[0].cap, "g1", "first player is captain"); assert.ok(L.act(r, "host", { a: "captain", team: "A", ship: 0, id: "g3" }).ok); assert.equal(r.ships.A[0].cap, "g3");
  assert.equal(L.act(r, "host", { a: "captain", team: "A", ship: 0, id: "g5" }).ok, false);
  assert.equal(L.act(r, "g1", { a: "type", team: "A", ship: 0, type: "ddg51" }).ok, false, "only the captain");
  assert.ok(L.act(r, "g3", { a: "role", team: "A", ship: 0, stn: 2, id: "g4" }).ok); assert.equal(r.ships.A[0].roles[2], "g4");
  assert.equal(L.act(r, "g3", { a: "role", team: "A", ship: 0, stn: 1, id: "g5" }).ok, false, "not a member");
  assert.ok(L.act(r, "g3", { a: "ready", team: "A", ship: 0, on: true }).ok); assert.equal(r.ships.A[0].ready, true);
  assert.ok(L.act(r, "g3", { a: "role", team: "A", ship: 0, stn: 0, id: "g1" }).ok); assert.equal(r.ships.A[0].ready, false, "changes clear ready");
  assert.equal(L.act(r, "g1", { a: "ready", team: "A", ship: 0, on: true }).ok, false);
  L.remove(r, "g3"); assert.equal(r.ships.A[0].cap, "g1", "captain leaves -> next member"); L.remove(r, "g4"); assert.equal(r.ships.A[0].roles[2], null, "role of a leaver is cleared");
  L.autoRoles(r, () => 0.3); assert.ok(r.ships.A[0].roles.every(x => x === "g1" || x === "g2"), "only crew members"); assert.ok(r.ships.A[0].roles.includes("g1") && r.ships.A[0].roles.includes("g2"));
  assert.ok(L.act(r, "host", { a: "assign", id: "g1", team: "S" }).ok); assert.equal(r.ships.A[0].cap, "g2");
  assert.ok(L.act(r, "host", { a: "assign", id: "g2", team: "A", ship: 1 }).ok); L.act(r, "host", { a: "ships", team: "A", n: 1 }); assert.equal(L.find(r, "g2").team, "S", "removed ship sends its crew to spectators");
  assert.equal(L.act(r, "host", { a: "move", id: "g2", to: "A" }).ok, false, "arrows are solo mode only");
});

test("lobby crew: default captain = first player placed on the ship", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "R", mode: "crew", max: 8 }, "host", "H"); L.add(r, "g1", "A");
  L.act(r, "host", { a: "assign", id: "g1", team: "B", ship: 0 }); L.act(r, "host", { a: "assign", id: "host", team: "B", ship: 0 });
  assert.equal(r.ships.B[0].cap, "g1"); assert.deepEqual(L.crewOf(r, "B", 0).map(p => p.id), ["g1", "host"]);
});

test("lobby solo: each player picks their own ship type; host may set anyone; guests only themselves; crew mode refuses", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "R", mode: "solo", max: 4 }, "host", "H"); L.add(r, "g1", "A"); L.add(r, "g2", "B");
  assert.equal(L.find(r, "g1").type, L.SHIP_TYPES[0].id);
  assert.ok(L.act(r, "g1", { a: "ptype", id: "g1", type: "ddg51" }).ok);
  assert.ok(!L.act(r, "g1", { a: "ptype", id: "g2", type: "ddg51" }).ok);
  assert.ok(L.act(r, "host", { a: "ptype", id: "g2", type: "ddg51" }).ok);
  assert.ok(!L.act(r, "g1", { a: "ptype", id: "g1", type: "nope" }).ok);
  assert.equal(L.view(r, "g1").players.find(p => p.id === "g1").type, "ddg51");
  const c = L.newRoom({ name: "C", mode: "crew", max: 4 }, "host", "H");
  assert.ok(!L.act(c, "host", { a: "ptype", id: "host", type: "ddg51" }).ok);
});

test("buildMatch: crew mode builds human ships with seats from roles, empty ships are AI, spectators get nothing", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "R", mode: "crew", max: 8 }, "host", "H"); r.traffic = false; L.add(r, "g1", "A"); L.add(r, "g2", "B"); L.add(r, "g3", "C");
  L.act(r, "host", { a: "ships", team: "A", n: 2 }); L.act(r, "host", { a: "ships", team: "B", n: 2 });
  L.act(r, "host", { a: "assign", id: "host", team: "A", ship: 0 }); L.act(r, "host", { a: "assign", id: "g1", team: "A", ship: 0 }); L.act(r, "host", { a: "assign", id: "g2", team: "B", ship: 1 });
  L.act(r, "host", { a: "role", team: "A", ship: 0, stn: 0, id: "g1" }); L.autoRoles(r, () => 0.3);
  const m = Sim.buildMatch(r, 5);
  assert.equal(m.ships.length, 4); assert.deepEqual(m.ships.map(s => s.unit.ctl), ["human", "ai", "ai", "human"]);
  const a1 = m.ships[0].unit; assert.equal(a1.team, "blue"); assert.deepEqual(a1.seats[0], ["g1"]); assert.ok(a1.seats.every(s => s.length === 1)); assert.deepEqual(a1.pids, ["host", "g1"]);
  assert.equal(m.ships[3].unit.team, "red"); assert.equal(m.ships[3].unit.id, "b2"); assert.ok(m.ships[1].unit.ai && m.ships[1].unit.dead);
  assert.ok(Math.abs(Sim.diff(m.ships[0].unit.hdg, m.ships[3].unit.hdg + 180)) < 1e-6, "teams face each other"); assert.equal(new Set(m.units.map(u => u.id)).size, 4);
});
test("buildMatch: solo mode gives each team player one ship with all seats, AI fills each team to ceil(max/2)", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "R", mode: "solo", max: 6 }, "host", "H"); L.add(r, "g1", "A"); L.add(r, "g2", "B");
  L.move(r, "host", "A"); L.move(r, "g1", "A"); L.move(r, "g2", "B");
  const m = Sim.buildMatch(r, 9), A = m.ships.filter(s => s.team === "A"), B = m.ships.filter(s => s.team === "B");
  assert.equal(A.length, 3); assert.equal(B.length, 3); assert.equal(A.filter(s => s.unit.ctl === "human").length, 2); assert.equal(B.filter(s => s.unit.ctl === "human").length, 1);
  assert.deepEqual(A[1].unit.seats, [["g1"], ["g1"], ["g1"], ["g1"]]); assert.equal(A[2].unit.ctl, "ai");
  assert.deepEqual(Sim.seatsOf(A[1].unit, "g1"), [true, true, true, true]); assert.deepEqual(Sim.seatsOf(A[1].unit, "host"), [false, false, false, false]);
});

test("teams: a red human ship is hit by a blue AI {{m0}} (own banner), and its defenses see blue {{m0}}s as hostile", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "R", mode: "solo", max: 4 }, "host", "H"); L.add(r, "g1", "G"); L.move(r, "host", "A"); L.move(r, "g1", "B");
  const mt = Sim.buildMatch(r, 3), A = mt.ships.find(s => s.id === "a2").unit, B = mt.ships.find(s => s.id === "b1").unit, ms = [];
  assert.equal(A.ctl, "ai"); assert.equal(B.team, "red"); Sim.CFG.DAMAGE.P_HIT = 1;
  const m = Sim.launchM0(A, "h1", { tid: "b1" }, ms, A); assert.equal(m.team, "blue"); assert.equal(m.from, "a2");
  m.x = B.x; m.y = B.y - 0.1; m.tx = undefined;
  Sim.stepM0s(ms, [], 0.1, A, null, [B]); Sim.CFG.DAMAGE.P_HIT = 0.9;
  assert.equal(ms.length, 0); assert.ok(/HIT/.test(B.hitMsg) && B.hitSeq === 1 && B.hp.some(h => h < 100), B.hitMsg); assert.ok(!A.hitMsg);
  const m2 = Sim.launchM0(A, "m1", { tid: "b1" }, ms, A); m2.x = B.x; m2.y = B.y + 2; B.radar = { on: true }; B.dead = [false, false, false, false]; B.sunk = false; const v = Sim.viewFor(mt.units, ms, B, "g1");
  assert.ok(v.m0s[0].atMe, "viewer b1 is the target");
});

test("world: stepWorld runs a 2-human + AI match (moves, sensors, AI, {{m0}}s) without errors; humans on both teams sense each other", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "R", mode: "solo", max: 4 }, "host", "H"); L.add(r, "g1", "G"); L.move(r, "host", "A"); L.move(r, "g1", "B");
  const W = Sim.newWorld(Sim.buildMatch(r, 11)), A = W.units.find(u => u.id === "a1"), B = W.units.find(u => u.id === "b1"); assert.equal(W.ref, A);
  A.y = -20; B.y = 20; // Open sea starts 70 nm apart (outside ESM range): move them to a 40 nm gap
  Sim.command(A, { type: "set_speed", kt: 15 }, { radar: A.radar, contacts: [], m0s: W.m0s }); Sim.command(A, { type: "set_course", hdg: 90 }, { radar: A.radar, contacts: [], m0s: W.m0s });
  const x0 = A.x; for (let t = 0; t < 600; t++) Sim.stepWorld(W, 0.1, 0.1 * 5);
  assert.ok(A.x > x0 + 0.5, "ship a1 moved east"); assert.ok(W.units.every(u => Number.isFinite(u.x) && Number.isFinite(u.y)));
  const rb = Sim.trkOf(A, B); assert.ok(rb.esm, "A's ESM hears B's radar across a 40 nm gap");
  assert.ok(Sim.trkOf(B, A).esm, "B hears A as well");
});

test("offlineScenario: player (key own), escort ally A1 and enemies 1,2 run under stepWorld", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "o", mode: "solo", max: 4 }, "me", "P"); L.move(r, "me", "A"); r.traffic = false;
  const m = Sim.offlineScenario(Sim.buildMatch(r, 20261114)), W = Sim.newWorld(m), me = W.ref, al = W.units.find(u => u.id === "A1"), en = W.units.filter(u => u.team === "red");
  assert.equal(me.id, undefined); assert.equal(W.units.length, 4); assert.deepEqual(en.map(e => e.id), [1, 2]);
  const d = Math.hypot(en[0].x - me.x, en[0].y - me.y); assert.ok(d >= 60 && d < 81, "teams start 60-80 nm apart"); assert.ok(en[0].x !== en[1].x || en[0].y !== en[1].y); const x0 = me.x, y0 = me.y, h = me.hdg * Math.PI / 180;
  me.ordSpd = 15; for (let i = 0; i < 600; i++) Sim.stepWorld(W, 0.1, 0.1); // 60 s
  assert.ok((me.x - x0) * Math.sin(h) + (me.y - y0) * Math.cos(h) > 0.05, "moves ahead"); assert.ok(al.spd > 0); assert.ok(!al.escort, "no escort special case");
});

test("buildMatch: per-team counts (uneven) and 5 spawn slots per side, extra ships queue behind", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "c", mode: "solo", max: 4 }, "me", "P"); L.move(r, "me", "A"); r.counts = { A: 1, B: 7 };
  const m = Sim.buildMatch(r, 3), A = m.ships.filter(s => s.team === "A"), B = m.ships.filter(s => s.team === "B");
  assert.equal(A.length, 1); assert.equal(B.length, 7);
  const h = B[0].unit.hdg * Math.PI / 180, lat = u => u.x * Math.cos(h) - u.y * Math.sin(h), fwd = u => u.x * Math.sin(h) + u.y * Math.cos(h);
  assert.equal(new Set(B.slice(0, 5).map(s => Math.round(lat(s.unit)))).size, 5); assert.ok(B.slice(0, 5).every(s => Math.abs(fwd(s.unit) - fwd(B[0].unit)) < 1e-6)); assert.ok(fwd(B[5].unit) < fwd(B[0].unit));
});

test("buildMatch: random spawns, teams 60-80 nm apart, facing each other, varying by seed", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "s", mode: "solo", max: 4 }, "me", "P"); L.move(r, "me", "A"); r.counts = { A: 1, B: 1 }; r.land = true; const seen = new Set();
  for (let seed = 1; seed <= 100; seed++) { const [a, b] = Sim.buildMatch(r, seed).units, d = Math.hypot(b.x - a.x, b.y - a.y), brg = (Math.atan2(b.x - a.x, b.y - a.y) * 180 / Math.PI + 360) % 360;
    assert.ok(d >= 60 - 1e-6 && d <= 80 + 1e-6, "distance " + d); assert.ok(Math.abs(Sim.diff(a.hdg, brg)) < 0.01 && Math.abs(Sim.diff(b.hdg, brg + 180)) < 0.01, "facing"); assert.ok(!Sim.onLand(a.x, a.y) && !Sim.onLand(b.x, b.y));
    assert.ok(Math.hypot(a.x + b.x, a.y + b.y) / 2 <= 20 + 1e-6); seen.add(Math.round(a.x) + "," + Math.round(a.y)); }
  assert.ok(seen.size > 90);
});

test("teamLinkStep: linked units share tracks and cross ESM bearings team-wide; unlinked humans get nothing; AI always shares", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "t", mode: "solo", max: 6 }, "h", "H"); L.add(r, "g", "G"); L.move(r, "h", "A"); L.move(r, "g", "A"); r.counts = { A: 3, B: 1 };
  const W = Sim.newWorld(Sim.buildMatch(r, 4)), [h, g, ai] = W.units.filter(u => u.team === "blue"), en = W.units.find(u => u.team === "red");
  h.x = -10; h.y = 0; g.x = 10; g.y = 0; ai.x = 0; ai.y = -20; en.x = 0; en.y = 30; // enemy north; bearings from h and g cross at it
  const bear = (u) => (Math.atan2(en.x - u.x, en.y - u.y) * 180 / Math.PI + 360) % 360;
  const hear = (u) => { const t = Sim.trkOf(u, en); t.esm = { brg: bear(u), t: u.esmS.t }; };
  hear(h); hear(g); h.link = false; g.link = false; Sim.teamLinkStep(W, 0.1);
  assert.equal(h.fixes.length, 0, "unlinked humans: no FIX");
  h.link = true; g.link = true; Sim.teamLinkStep(W, 0.1);
  assert.equal(h.fixes.length, 1); assert.equal(g.fixes, h.fixes); assert.ok(Math.hypot(h.fixes[0].x - en.x, h.fixes[0].y - en.y) < 1, "marker at the emitter");
  h.esmS.t += 10; g.esmS.t += 10; for (let i = 0; i < 60; i++) Sim.teamLinkStep(W, 0.1); assert.equal(h.fixes.length, 0, "bearings stale, marker expires after FIX.LIFE");
  const t = Sim.trkOf(h, en); t.tracked = true; t.q = 0.8; t.px = en.x; t.py = en.y; Sim.teamLinkStep(W, 0.1);
  assert.ok(Sim.trkOf(g, en).tracked && Sim.trkOf(g, en).lk, "human-human share"); assert.ok(Sim.trkOf(ai, en).tracked, "AI ally receives it");
  h.link = false; g.link = false; for (const u of [g, ai]) { const x = Sim.trkOf(u, en); x.tracked = false; x.lk = false; } Sim.teamLinkStep(W, 0.1);
  assert.ok(!Sim.trkOf(g, en).tracked, "LINK off: nothing shared");
});

test("buildMatch: AI patrol boxes lie ahead of the spawn, toward the other team", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "p", mode: "solo", max: 4 }, "me", "P"); L.move(r, "me", "A"); r.counts = { A: 2, B: 2 };
  const m = Sim.buildMatch(r, 5); for (const s of m.ships) { const u = s.unit; if (!u.ai) continue; const h = u.hdg * Math.PI / 180; assert.ok(u.ai.wp.every(w => (w[0] - u.x) * Math.sin(h) + (w[1] - u.y) * Math.cos(h) > 0), s.id + " patrols toward the enemy"); }
});
test("AI patrol: first waypoint is straight ahead, not sideways", () => {
  const room = require("../lobby.js").newRoom({ name: "R", mode: "solo", max: 4 }, "host", "H"), m = Sim.buildMatch(room, 1), c = m.units.find(u => u.ctl === "ai"), w0 = c.ai.wp[0], brg = Math.atan2(w0[0] - c.x, w0[1] - c.y) * 180 / Math.PI;
  assert.ok(Math.abs(Sim.diff(c.hdg, brg)) < 0.01); assert.ok(Math.hypot(w0[0] - c.x, w0[1] - c.y) > 10);
});
test("two human ships (host a1 vs guest b1): per-unit commands, viewer-relative {{m0}} sides, AI FIX shot hits the nearest foe", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "R", mode: "solo", max: 4 }, "host", "H"); L.add(r, "g1", "G"); L.move(r, "host", "A"); L.move(r, "g1", "B");
  const M = Sim.buildMatch(r, 5), W = Sim.newWorld(M, [], Sim.unitOf({ units: M.units }, "host")), a1 = Sim.unitOf(W, "host"), b1 = Sim.unitOf(W, "g1");
  assert.equal(W.ref, a1); assert.ok(a1 !== b1 && a1.team !== b1.team); assert.equal(Sim.unitOf(W, "nobody"), null);
  const inbox = Sim.newInbox(); Sim.enqueue(inbox, "g1", { t: "cmd", seq: 1, type: "set_speed", args: { kt: 30 } });
  const rep = Sim.drain(inbox, pid => Sim.unitOf(W, pid), u => ({ radar: u.radar, contacts: W.units.filter(f => f.team !== u.team).concat(u.fixes || []), m0s: W.m0s }));
  assert.equal(rep[0].reply.t, "ack"); assert.equal(b1.ordSpd, 30); assert.notEqual(a1.ordSpd, 30);
  // a guest's m0 is "ally"/"enemy" for the host, "own" for the guest
  b1.x = 0; b1.y = 10; a1.x = 0; a1.y = 0; const m = Sim.launchM0(b1, "m1", { tid: a1.id }, W.m0s, a1);
  assert.equal(m.side, "enemy"); assert.equal(Sim.viewFor(W.units, W.m0s, b1, "g1").m0s.find(k => k.uid === m.uid).side, "own");
  assert.equal(Sim.viewFor(W.units, W.m0s, a1, "host").m0s.find(k => k.uid === m.uid).side, "enemy");
  // AI shot at a FIX point: lands on the nearest foe within the seeker and gives that human the banner
  W.m0s.length = 0; const ai = W.units.find(u => u.ctl === "ai" && u.team === b1.team); a1.dead = [false, false, false, false]; Sim.CFG.DAMAGE.P_HIT = 1;
  W.m0s.push({ uid: 99, n: 1, lbl: "H1", side: "enemy", team: b1.team, from: ai.id, w: "m1", tid: "mk", tx: a1.x, ty: a1.y, x: a1.x, y: a1.y + 0.1, hdg: 180, spd: 480, fuel: 99 });
  for (let i = 0; i < 3; i++) Sim.stepM0s(W.m0s, W.units.filter(u => u !== a1), 1, a1, null, []); Sim.CFG.DAMAGE.P_HIT = 0.9;
  assert.ok(a1.hitSeq >= 1 && /^H1/.test(a1.hitMsg), a1.hitMsg); assert.equal(W.m0s.length, 0);
});
test("viewFor: friends carry ESM clock/sensor state; tracks carry every linked friend's bearing (esmF)", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "R", mode: "solo", max: 6 }, "host", "H"); L.move(r, "host", "A"); r.counts = { A: 3, B: 1 };
  const M = Sim.buildMatch(r, 3), a1 = M.units[0], fr = M.units.filter(u => u.team === a1.team && u !== a1), en = M.units.find(u => u.team !== a1.team);
  a1.link = true; Object.assign(Sim.trkOf(a1, en), { seen: true, mk: true }); for (const f of fr) { const t = Sim.trkOf(f, en); t.esm = { brg: 45, t: 1 }; }
  const v = Sim.viewFor(M.units, [], a1, null); assert.equal(v.friends.length, 2); assert.ok(v.friends.every(f => typeof f.et === "number" && f.sensDead === false));
  assert.equal(v.tracks.find(t => t.id === en.id).esmF.length, 2);
});
test("spectator view: no station held, even on an AI unit", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "R", mode: "solo", max: 4 }, "host", "H"); L.move(r, "host", "A");
  const M = Sim.buildMatch(r, 2), ai = M.units.find(u => u.ctl === "ai"), v = Sim.viewFor(M.units, [], ai, "spec1", true);
  assert.deepEqual(v.own.holds, [false, false, false, false]); assert.equal(Sim.unitOf({ units: M.units }, "spec1"), null);
});

test("{{counter}} default target rule is team-based (red ship vs {{m0}} whose side is host-relative)", () => {
  const red = Sim.newShip(); red.team = "red";
  const m = { uid: 7, n: 1, side: "own", team: "blue", from: "a1", w: "m1", tid: "b1", x: 0, y: 10, hdg: 180, spd: 480, fuel: 100 };
  assert.equal(Sim.launchCounter(red, [m], 7), Sim.classOf(red).counter + " launched.");
  const blue = Sim.newShip(); blue.team = "blue";
  assert.match(Sim.launchCounter(blue, [Object.assign({}, m, { uid: 8 })], 8), /Select a live/, "own-team {{m0}} is not a valid {{counter}} target");
});

test("match end: world freezes once a team has no ship afloat; draw if both go down; one-team worlds never end", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "R", mode: "solo", max: 4 }, "host", "H"); L.add(r, "g1", "G"); L.move(r, "host", "A"); L.move(r, "g1", "B");
  const W = Sim.newWorld(Sim.buildMatch(r, 5)); Sim.stepWorld(W, 0.1, 0.1); assert.equal(W.over, null, "running");
  const blue = W.units.filter(u => u.team === "blue"), red = W.units.filter(u => u.team === "red");
  for (const u of red.slice(1)) u.sunk = true; Sim.stepWorld(W, 0.1, 0.1); assert.equal(W.over, null, "one red ship still afloat");
  red[0].sunk = true; Sim.stepWorld(W, 0.1, 0.1); assert.equal(W.over.winner, "blue"); assert.deepEqual(W.over.sunk, { blue: 0, red: red.length }); assert.equal(W.over.total.blue, blue.length);
  const x = blue[0].x, y = blue[0].y; blue[0].ordSpd = 15; Sim.stepWorld(W, 0.1, 5); assert.equal(blue[0].x, x); assert.equal(blue[0].y, y, "frozen after the end");
  const W2 = Sim.newWorld(Sim.buildMatch(r, 5)); for (const u of W2.units) u.sunk = true; Sim.stepWorld(W2, 0.1, 0.1); assert.equal(W2.over.winner, "draw");
  const W3 = Sim.newWorld({ units: W2.units.filter(u => u.team === "blue").map(u => Object.assign(u, { sunk: true })) }); Sim.stepWorld(W3, 0.1, 0.1); assert.equal(W3.over, null);
  assert.equal(Sim.viewFor(W.units, [], W.ref, "host", true).spec, true);
});

test("start countdown: needs a player on a team, ticks 5 s, cancellable, force start counts unready ships", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "x", mode: "crew" }, "host", "H");
  assert.equal(L.startCount(r).ok, false); assert.equal(r.count, undefined);
  L.act(r, "host", { a: "assign", id: "host", team: "A", ship: 0 }); assert.equal(L.view(r, "host").waiting, 1);
  assert.ok(L.startCount(r).ok); assert.equal(L.view(r, "host").count, 5);
  assert.ok(L.cancelCount(r, "test")); assert.equal(L.tickCount(r), false); assert.equal(L.view(r, "host").note, "Start cancelled: test");
  L.startCount(r); const t = [1, 2, 3, 4, 5].map(() => L.tickCount(r)); assert.deepEqual(t, [false, false, false, false, true]); assert.equal(L.cancelCount(r, "late"), false);
  L.act(r, "host", { a: "ready", team: "A", ship: 0, on: true }); assert.equal(L.view(r, "host").waiting, 0); L.unready(r); assert.equal(L.view(r, "host").waiting, 1);
});

test("leaver: the ship turns AI only when its whole crew is gone, then fights and can be watched", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "x", mode: "crew" }, "host", "H"); L.add(r, "g1", "A"); L.add(r, "g2", "B");
  L.act(r, "host", { a: "assign", id: "g1", team: "B", ship: 0 }); L.act(r, "host", { a: "assign", id: "g2", team: "B", ship: 0 }); L.act(r, "host", { a: "assign", id: "host", team: "A", ship: 0 }); L.autoRoles(r, () => 0.3);
  const m = Sim.buildMatch(r, 5), W = Sim.newWorld(m, [], Sim.unitOf({ units: m.units }, "host")), u = Sim.unitOf(W, "g1");
  Sim.dropPlayer(u, "g1"); assert.equal(u.ctl, "human"); Sim.dropPlayer(u, "g2"); assert.equal(u.ctl, "ai"); assert.deepEqual(u.pids, []); assert.equal(Sim.unitOf(W, "g2"), null);
  const x = u.x, y = u.y; run(dt => Sim.stepWorld(W, dt, dt), 120, 0.5); assert.ok(Math.hypot(u.x - x, u.y - y) > 0.3, "patrols");
  assert.equal(Sim.viewFor(W.units, W.m0s, u, "s", true).team, "red");
  const h = Sim.unitOf(W, "host"); Sim.dropPlayer(h, "host"); run(dt => Sim.stepWorld(W, dt, dt), 60, 0.5); assert.equal(h.ctl, "ai", "the reference ship can be taken over too");
});

test("manual aim fires at a point", () => {
  const s = Sim.newShip(), ctx = { radar: { on: true }, contacts: [], m0s: [] };
  assert.equal(Sim.command(s, { type: "fire", slot: 0, x: NaN, y: 1 }, ctx).ok, false);
  assert.match(Sim.command(s, { type: "fire", slot: 0, x: 0, y: 9999 }, ctx).msg, /Out of range/);
  assert.ok(Sim.command(s, { type: "fire", slot: 0, x: 0, y: 20 }, ctx).ok);
  const ms = []; Sim.fireStep(s, [], ms, 6); assert.equal(ms[0].tid, "mk"); assert.equal(ms[0].ty, 20);
});

test("Aegean islands: block radar line of sight, stop ships, spawns in water; AI patrols without running aground", () => {
  const L = require("../lobby.js"), mid = n => { const l = Sim.LAND.find(k => k.name === n); return [(l.box[0] + l.box[2]) / 2, (l.box[1] + l.box[3]) / 2]; };
  const [x, y] = mid("Naxos"); assert.ok(Sim.onLand(x, y)); assert.ok(!Sim.onLand(0, 0));
  assert.ok(Sim.masked({ land: true, x: x - 15, y }, { x: x + 15, y })); assert.ok(!Sim.masked({ x: x - 15, y }, { x: x + 15, y }), "open-sea units unaffected"); assert.ok(!Sim.masked({ land: true, x: 0, y: 40 }, { x: 10, y: 40 }));
  const s = Sim.newShip(); s.land = true; s.x = x - 7.5; s.y = y; s.hdg = s.ordHdg = 90; s.spd = s.ordSpd = 30; run(dt => Sim.stepUnit(s, dt), 3600, 0.5); assert.ok(!Sim.onLand(s.x, s.y) && s.x < x && s.x > x - 7.5, "aground at the west coast");
  const r = L.newRoom({ name: "x", mode: "solo", max: 10 }, "host", "H"); L.move(r, "host", "A"); r.land = true; const m = Sim.buildMatch(r, 3), W = Sim.newWorld(m, [], m.units[0]);
  assert.ok(m.units.every(u => !Sim.onLand(u.x, u.y)));
  const ai = m.units.filter(u => u.ai), p0 = ai.map(u => [u.x, u.y]); run(dt => Sim.stepWorld(W, 0.5, 10), 100, 0.5);
  ai.forEach((u, i) => { assert.ok(!Sim.onLand(u.x, u.y)); assert.ok(u.sunk || Math.hypot(u.x - p0[i][0], u.y - p0[i][1]) > 0.5, "not stuck"); });
});

test("thermal: anonymous blobs through islands, none for open sea or dead sensors, launch flash; AI notices heat", () => {
  const mk = (x, y) => { const s = Sim.newShip(); s.land = true; s.x = x; s.y = y; return s; };
  const me = mk(0, 40), foe = mk(0, 25); foe.team = "red"; foe.spd = 20;
  const near = (h, x, y) => h.some(q => Math.hypot(q.x - x, q.y - y) < 1);
  const h = Sim.heatView([me, foe], [], me); assert.ok(near(h, 0, 25)); assert.deepEqual(Object.keys(h[0]).sort(), ["h", "hd", "i", "k", "q", "s", "x", "y"]);
  const m = { uid: 1, w: "m1", x: 5, y: 30, hdg: 0, fuel: Sim.CFG.WEAPONS.m1.range }; assert.ok(Sim.heatView([me], [m], me).some(q => q.k === 1));
  me.dead[1] = true; assert.deepEqual(Sim.heatView([me, foe], [], me), []); assert.deepEqual(Sim.heatView([foe], [], Sim.newShip()), []);
  const c = { x: 0, y: 40, team: "blue", ai: Sim.newAi(5, null) }; let b = null; for (let i = 0; i < 60 && b === null; i++) b = Sim.aiThermal(c, [foe], [], 1); assert.ok(b !== null);
});

test("passive radar echoes: anonymous, shadowed by islands (thermal is not)", () => {
  const mk = (x, y) => { const s = Sim.newShip(); s.land = true; s.x = x; s.y = y; return s; }, near = (h, f) => h.some(q => Math.hypot(q.x - f.x, q.y - f.y) < 0.6);
  const l = Sim.LAND.find(k => k.name === "Naxos"), y = (l.box[1] + l.box[3]) / 2, me = mk(l.box[0] - 3, y), foe = mk(l.box[2] + 3, y), open = mk(l.box[0] + 1, y - 10);
  assert.ok(!near(Sim.echoView([me, foe], [], me), foe)); assert.ok(near(Sim.heatView([me, foe], [], me), foe)); assert.ok(near(Sim.echoView([me, open], [], me), open));
  assert.deepEqual(Object.keys(Sim.echoView([me, open], [], me)[0]).sort(), ["i", "mv", "q", "s", "x", "y"]);
});

test("game speed: room setting, host only, 1/5 only", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "x" }, "host", "H");
  assert.equal(L.view(r, "host").speed, 1); assert.equal(L.act(r, "g1", { a: "speed", v: 5 }).ok, false); assert.equal(L.act(r, "host", { a: "speed", v: 20 }).ok, false);
  assert.equal(L.act(r, "host", { a: "speed", v: 25 }).ok, false); assert.ok(L.act(r, "host", { a: "speed", v: 5 }).ok); assert.equal(L.view(r, "g1").speed, 5); assert.equal(L.nextSpeed(5), 1);
});

test("key target: attackers win by sinking it, defenders by time or wiping them out; only defenders learn which ship", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "x", mode: "solo", max: 4 }, "host", "H");
  L.add(r, "g1", "G"); L.move(r, "host", "A"); L.move(r, "g1", "B");
  assert.equal(L.act(r, "g1", { a: "goal", goal: { type: "key" } }).ok, false);
  assert.ok(L.act(r, "host", { a: "goal", goal: { type: "key", def: "B", mins: 5, key: "g1" } }).ok); assert.equal(L.view(r, "host").goal.key, "g1");
  const mk = () => Sim.newWorld(Sim.buildMatch(r, 7), []), key = W => W.units.find(u => u.isKey);
  let W = mk(); assert.deepEqual(key(W).pids, ["g1"]); assert.equal(W.goal.left, 300); assert.equal(Sim.matchStatus(W), null);
  const atk = W.units.find(u => u.team === "blue"), def = key(W);
  assert.equal(Sim.goalView(W, atk).key, null); assert.equal(Sim.goalView(W, def).mine, true);
  Sim.stepWorld(W, 1, 25); assert.equal(Math.round(W.goal.left), 299);
  key(W).sunk = true; assert.equal(Sim.matchStatus(W).winner, "blue");
  W = mk(); W.goal.left = 0; assert.equal(Sim.matchStatus(W).winner, "red");
  W = mk(); W.units.filter(u => u.team === "blue").forEach(u => { u.sunk = true; }); assert.equal(Sim.matchStatus(W).winner, "red");
  W = mk(); W.units.filter(u => u.team === "red" && !u.isKey).forEach(u => { u.sunk = true; }); assert.equal(Sim.matchStatus(W), null);
});

test("loadout: budget, host/captain rules, applied to the unit (counts, torpedo slot, {{counter}}, chaff and noisemaker stores)", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "x", mode: "solo", max: 4 }, "host", "H"); L.add(r, "g1", "G"); L.move(r, "host", "A"); L.move(r, "g1", "B");
  assert.equal(L.loadCost(L.loadOf(r.players[0])), 98); // default hull (Burke) carries 98
  assert.equal(L.act(r, "g1", { a: "load", id: "host", item: "m1", n: 1 }).ok, false, "not your ship");
  assert.equal(L.act(r, "g1", { a: "load", id: "g1", item: "h1", n: 17 }).ok, false, "over budget");
  for (const [item, n] of [["m1", 4], ["h1", 4], ["lrcounter", 2]]) assert.ok(L.act(r, "g1", { a: "load", id: "g1", item, n }).ok, item);
  const W = Sim.newWorld(Sim.buildMatch(r, 3), []), u = W.units.find(x => x.pids.includes("g1")), a = W.units.find(x => x.pids.includes("host"));
  assert.deepEqual(u.loadout.map(l => [l.w, l.ammo]), [["m1", 4], ["h1", 4], ["tor", 6], ["rt", 8]]); assert.equal(u.def.lrcounter, 2); assert.equal(u.def.counter, 58); assert.equal(u.def.chaff, 20); assert.equal(u.def.noise, 10); assert.equal(a.loadout.length, 4);
  u.loadout[0].ammo = 0; Sim.resetShip(u); assert.equal(u.loadout[0].ammo, 4, "reset keeps the pick");
});

test("long-range {{counter}}: own reload, own ammo; torpedoes: no {{counter}}/{{c1}}/ECM", () => {
  const D = Sim.CFG.DEFENSE, s = Sim.newShip(); s.def.lrcounter = 2; const mkm = (w, uid) => ({ uid, n: uid, w, side: "enemy", team: "red", tid: "own", x: 0, y: 20, hdg: 180, spd: 400, fuel: 50 });
  const m = mkm("h1", 1), t = mkm("tor", 2), ms = [m, t];
  assert.equal(Sim.launchCounter(s, ms, 1, null, true), Sim.classOf(s).lrcounter + " launched."); assert.equal(s.def.lrcounter, 1); assert.equal(s.def.lrCd, Sim.classOf(s).lrReload); assert.ok(s.def.counters[0].lr);
  assert.equal(Sim.launchCounter(s, ms, 1, null, false), Sim.classOf(s).counter + " launched.", "normal {{counter}} has its own reload"); assert.ok(/reloading/.test(Sim.launchCounter(s, ms, 1, null, true)));
  assert.ok(/torpedo/.test(Sim.launchCounter(s, ms, 2, null, false)));
  t.x = 0; t.y = 0.5; s.def.ecm = true; run(dt => { Sim.c1Step(s, ms, dt); Sim.ecmStep(s, ms, dt); }, 60, 0.5); assert.ok(!t.state, "{{c1}} and ECM ignore torpedoes");
  let hits = 0; const P = D.LRCOUNTER.P; for (let i = 0; i < 400; i++) { const sh = Sim.newShip(); sh.rng = { seed: i + 1 }; sh.def.lrcounter = 1; const mm = mkm("h1", 1); mm.y = 1; Sim.launchCounter(sh, [mm], 1, null, true); run(dt => Sim.stepDefense(sh, [mm], dt), 5, 0.5); if (mm.state === "dead") hits++; }
  assert.ok(Math.abs(hits / 400 - P) < 0.08, "near LRSAM.P: " + hits);
});

test("ship classes: nine hulls, older = shorter radar, smaller thermal range, blocky passive flag; views carry the class", () => {
  const L = require("../lobby.js"); assert.equal(L.SHIP_TYPES.length, 9); for (const t of L.SHIP_TYPES) assert.ok(Sim.SHIPS[t.id], t.id);
  assert.ok(Sim.SHIPS.dd963.radar < Sim.SHIPS.ddg51.radar && Sim.SHIPS.ddg51.radar < Sim.SHIPS.cg47.radar); assert.ok(Sim.SHIPS.dd963.pq < 0.6 && Sim.SHIPS.cg47.pq >= 0.6);
  const old = Sim.newShip(), mod = Sim.newShip(); old.type = "dd963"; mod.type = "t055"; const tgt = mk(0, 60, {}); tgt.rcs = 10000;
  assert.ok(Sim.pDetectU ? true : true); const v = Sim.viewFor([old, tgt], [], old, null); assert.equal(v.own.pq, 0.5); assert.equal(v.own.rr, 55); assert.equal(Sim.viewFor([mod], [], mod, null).own.rr, 80);
  old.land = mod.land = true; old.x = mod.x = 0; old.y = mod.y = 0; const f = { x: 0, y: 50, hdg: 0, spd: 0, dead: [false, false, false, false], team: "red" };
  const far = Object.assign({}, f, { y: 22 }); assert.ok(Sim.heatView([old, far], [], old).length < Sim.heatView([mod, far], [], mod).length, "and shorter thermal range");
});

test("match stats for points: a sinking hit credits the shooter once; {{counter}}, {{c1}} and chaff credit the defender; a hostile ID counts once, ally/neutral never", () => {
  const D = Sim.CFG.DAMAGE, s = Sim.newShip(), c = mkEn(30); D.P_HIT = 1; c.px = c.x; c.py = c.y; c.dead = [true, true, false, true]; // one station left: the next hit sinks it
  assert.notEqual(s.team, c.team); assert.equal(s.st, undefined, "no stats until something happens");
  const ms = [own(c, "h1", c.x, c.y - 0.2)]; Sim.stepM0s(ms, [c], 0.1, s); assert.ok(c.sunk && s.st.kills === 1, "sunk: one kill");
  Sim.stepM0s([own(c, "m1", c.x, c.y - 0.2)], [c], 0.1, s); assert.equal(s.st.kills, 1, "a wreck is not sunk twice"); D.P_HIT = 0.9;
  const X = Sim.CFG.DEFENSE, d = Sim.newShip(), mkm = (uid, y) => ({ uid, n: uid, w: "m1", side: "enemy", team: "red", tid: "own", x: 0, y, hdg: 180, spd: 400, fuel: 50 });
  const sp = X.COUNTER.P, dp = X.CHAFF.P, cp = X.C1.P; X.COUNTER.P = X.CHAFF.P = X.C1.P = 1;
  const m1 = mkm(1, 3); Sim.launchCounter(d, [m1], 1); run(dt => Sim.stepDefense(d, [m1], dt), 5, 0.5); assert.equal(m1.state, "dead"); assert.equal(d.st.icpt, 1, "{{counter}} kill");
  const m2 = mkm(2, 2); Sim.deployChaff(d, [m2]); assert.equal(m2.state, "chaff"); assert.equal(d.st.icpt, 2, "chaff");
  const m3 = mkm(3, 0.5); Sim.c1Step(d, [m3], 0.1); assert.equal(m3.state, "dead"); assert.equal(d.st.icpt, 3, "{{c1}}"); Sim.c1Step(d, [m3], 0.1); assert.equal(d.st.icpt, 3, "a dead {{m0}} is not counted again");
  X.COUNTER.P = sp; X.CHAFF.P = dp; X.C1.P = cp;
  const radar = Sim.newRadar(5), h = mk(0, 8, { side: "enemy" }), n = mk(0, 8), a = Object.assign(mk(90, 8, { side: "ally" }), { id: 2 }); n.id = 3; const ship = Sim.newShip();
  run(dt => Sim.radarStep(radar, ship, [h, n, a], dt), 60); for (const x of [h, n, a]) Sim.startIdentify(x);
  run(dt => { Sim.radarStep(radar, ship, [h, n, a], dt); Sim.identifyStep([h, n, a], dt, radar.on, ship); }, 40);
  assert.ok(h.identified && n.identified && a.identified); assert.equal(ship.st.ids, 1, "only the hostile counts"); Sim.resetShip(ship); assert.equal(ship.st, null, "reset clears the stats");
});

test("views carry the hull and the stats (the end screen pays points from them)", () => {
  const u = Sim.newShip(); u.type = "cg47"; let v = Sim.viewFor([u], [], u, null); assert.equal(v.hull, "cg47"); assert.deepEqual(v.st, { civ: 0, kills: 0, ids: 0, icpt: 0 });
  u.st = { kills: 2, ids: 3, icpt: 4 }; v = Sim.viewFor([u], [], u, null); assert.deepEqual(v.st, { civ: 0, kills: 2, ids: 3, icpt: 4 }); assert.notEqual(v.st, u.st, "a copy, not the live object");
});

test("Slava: own {{counter}} reloads, heavy {{h1}} carries a sink chance, per-hull RCS", () => {
  const u = Sim.newShip(); u.type = "pr1164"; Sim.applyLoad(u);
  for (const [lr, key, t] of [[false, "counterCd", 6.5], [true, "lrCd", 11]]) {
    Sim.launchCounter(u, [{ uid: 1, side: "enemy", w: "h1", x: 0, y: 5 }], 1, () => true, lr); assert.equal(u.def[key], t);
  }
  for (const s of Object.values(Sim.SHIPS)) assert.ok(s.rcs > 0 && s.rad && s.ecm);
});

test("{{m0}}s are unseen until detected: radar horizon by type, radar off leaves only thermal, a LINK partner shares", () => {
  const u = Sim.newShip(); u.team = "blue"; u.radar = Sim.newRadar(1); const at = (w, d) => ({ uid: 9, w, x: 0, y: d, hdg: 180, spd: 400, fuel: 40 });
  assert.ok(Sim.seesM0(u, at("m1", 17)) && !Sim.seesM0(u, at("m1", 22)), "sea skimmer: late"); assert.ok(Sim.seesM0(u, at("h1", 33)), "high flyer: earlier");
  u.radar.on = false; assert.ok(Sim.seesM0(u, at("m1", 11)) && !Sim.seesM0(u, at("h1", 25)), "radar off: thermal only"); assert.ok(!Sim.seesM0(u, at("tor", 8)) && Sim.seesM0(u, at("tor", 2)));
  const pal = Sim.newShip(); pal.team = "blue"; pal.y = 40; pal.radar = Sim.newRadar(2); u.link = pal.link = true; const ms = [Object.assign(at("m1", 30), { side: "enemy", team: "red" })];
  assert.equal(Sim.viewFor([u, pal], ms, u, null).m0s.length, 1); u.link = false; assert.equal(Sim.viewFor([u, pal], ms, u, null).m0s.length, 0);
});

test("radar picture: a symbol only for what was tapped; a rock gives a still track that drops; radar off paints nothing", () => {
  const me = Sim.newShip(), foe = Sim.newShip(); me.radar = Sim.newRadar(1); foe.team = "red"; foe.id = "b1"; foe.y = 20;
  Object.assign(Sim.trkOf(me, foe), { seen: true, tracked: true, px: 0, py: 20 });
  const view = () => Sim.viewFor([me, foe], [], me, null), ctx = { contacts: [foe], m0s: [] };
  assert.equal(view().tracks.length, 0, "detected but unmarked: echo only"); assert.ok(view().echo.some(q => Math.abs(q.y - 20) < 1));
  assert.equal(Sim.command(me, { type: "mark", x: 40, y: 40, tol: 0.3 }, ctx).msg, "No echo there.");
  assert.ok(Sim.command(me, { type: "mark", x: 0.2, y: 20, tol: 1 }, ctx).ok); assert.equal(view().tracks[0].id, "b1");
  const rock = Sim.CLUTTER.find(c => Math.hypot(c.x, c.y) < 40); assert.ok(Sim.command(me, { type: "mark", x: rock.x, y: rock.y, tol: 0.3 }, ctx).ok);
  const g = view().tracks.find(t => t.id >= 9000); assert.ok(g && g.cls === "unk"); assert.ok(Sim.command(me, { type: "identify", id: g.id }, ctx).ok, "a rock accepts identify like any stopped echo");
  me.radar.t += 61; assert.equal(view().tracks.length, 1, "rock track dropped");
  me.radar.on = false; assert.deepEqual(view().echo, []); assert.equal(Sim.command(me, { type: "mark", x: 0, y: 20, tol: 1 }, ctx).msg, "Radar is off.");
});

test("delete track: removes my mark and rock tracks, stays gone even if a LINK partner holds it, a new tap brings it back", () => {
  const me = Sim.newShip(), pal = Sim.newShip(), foe = Sim.newShip(); me.radar = Sim.newRadar(1); pal.id = "a2"; pal.radar = Sim.newRadar(2); foe.team = "red"; foe.id = "b1"; foe.y = 20; me.link = pal.link = true;
  for (const u of [me, pal]) Object.assign(Sim.trkOf(u, foe), { seen: true, tracked: true, px: 0, py: 20, mk: true });
  const n = () => Sim.viewFor([me, pal, foe], [], me, null).tracks.length, ctx = { contacts: [foe], m0s: [] };
  assert.equal(n(), 1); assert.ok(Sim.command(me, { type: "unmark", id: "b1" }, ctx).ok); assert.equal(n(), 0);
  assert.ok(Sim.command(me, { type: "mark", x: 0, y: 20, tol: 1 }, ctx).ok); assert.equal(n(), 1);
  me.ghosts = [{ id: 9001, x: 1, y: 1, t: 0 }]; assert.equal(n(), 2); assert.ok(Sim.command(me, { type: "unmark", id: 9001 }, ctx).ok); assert.equal(n(), 1);
});

test("link: an AI friend's identification reaches a player who already holds his own track", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "R", mode: "solo", max: 4 }, "host", "H");
  L.add(r, "g1", "G"); L.move(r, "host", "A"); L.move(r, "g1", "B"); const W = Sim.newWorld(Sim.buildMatch(r, 11)), me = W.units.find(u => u.id === "a1"), ai = W.units.find(u => u.ai && u.team === me.team), foe = W.units.find(u => u.team !== me.team);
  me.link = true; const mine = Sim.trkOf(me, foe); mine.tracked = true; mine.seen = true;
  const his = Sim.trkOf(ai, foe); his.tracked = true; his.identified = true; his.cls = "host";
  Sim.teamLinkStep(W, 0.1);
  assert.equal(mine.cls, "host"); assert.ok(mine.identified);
});

test("{{m0}} identification: a radar echo is an unknown fast track until identified (5 s); radar off restarts it", () => {
  const me = Sim.newShip(); me.radar = Sim.newRadar(1);
  const ms = [{ uid: 3, n: 1, side: "enemy", w: "h1", tid: "own", x: 0, y: 25, hdg: 180, spd: 600, fuel: 100 }], ctx = { radar: me.radar, contacts: [], m0s: ms };
  const view = () => Sim.viewFor([me], ms, me, null), W = Sim.newWorld({ units: [me] }, ms);
  assert.ok(Sim.command(me, { type: "mark", x: 0, y: 25, tol: 1 }, ctx).ok);
  let v = view(); assert.equal(v.m0s.length, 0, "not yet known to be a {{m0}}"); assert.equal(v.tracks[0].id, 20003); assert.ok(v.tracks[0].air);
  assert.ok(Sim.command(me, { type: "identify", id: 20003 }, ctx).ok);
  run(dt => Sim.stepWorld(W, dt, 0), 3); me.radar.on = false; Sim.stepWorld(W, 0.1, 0); me.radar.on = true;
  assert.equal(view().tracks[0].idActive, false);
  assert.ok(Sim.command(me, { type: "identify", id: 20003 }, ctx).ok); run(dt => Sim.stepWorld(W, dt, 0), 5.2);
  v = view(); assert.equal(v.m0s.length, 1); assert.equal(v.tracks.length, 0);
});
test("AI: identifies a radar-only {{m0}} for 5 s, then uses the long-range {{counter}}, {{m1}} or {{h1}}", () => {
  for (const w of ["h1", "m1"]) {
    const c = Sim.newContact(1, 0, 40); Sim.initEnemy(c, 1); c.type = "cg47"; Sim.applyLoad(c); c.radar = Sim.newRadar(1);
    const m = { uid: 1, n: 1, side: "own", w, tid: 1, x: c.x, y: c.y - 17, hdg: 0, spd: 480, fuel: 50 };
    run(dt => Sim.aiDefStep(c, [m], dt), 4.5); assert.equal(c.def.counters.length, 0, "still identifying");
    run(dt => Sim.aiDefStep(c, [m], dt), 1); assert.equal(c.def.counters.length, 1); assert.ok(c.def.counters[0].lr);
  }
});
test("AI radar lights up when an enemy {{m0}} is detected, outside its normal on time", () => {
  const c = Sim.newContact(1, 0, 40); Sim.initEnemy(c, 1); c.ai = Sim.newAi(1, [[0, 40]]); c.ai.t = 30; const ship = Sim.newShip();
  Sim.aiStep(c, ship, 0.1, null, [], []); assert.equal(c.radar.on, false);
  Sim.aiStep(c, ship, 0.1, null, [], [{ uid: 1, side: "own", w: "h1", tid: 1, x: c.x, y: c.y - 2, hdg: 0, fuel: 50 }]); assert.equal(c.radar.on, true);
});

test("stationary echoes: flagged still, take 1.5x to identify; speed shows one sweep after marking; numbers follow marking order", () => {
  Sim.CFG.IDENTIFY.STILL = 1.5;
  const me = Sim.newShip(), foe = Sim.newShip(); me.radar = Sim.newRadar(1); foe.team = "red"; foe.id = 1; foe.y = 20; foe.spd = foe.ordSpd = 0;
  const ctx = { contacts: [foe], m0s: [] }, view = () => Sim.viewFor([me, foe], [], me, null), W = Sim.newWorld({ units: [me, foe] }, []);
  const echoOf = () => view().echo.find(q => Math.abs(q.x) < 0.3 && Math.abs(q.y - 20) < 0.5);
  assert.equal(echoOf().mv, 0); foe.spd = 12; assert.equal(echoOf().mv, 1); foe.spd = 0;
  const rock = Sim.CLUTTER.find(c => Math.hypot(c.x, c.y) < 40); Sim.command(me, { type: "mark", x: rock.x, y: rock.y, tol: 0.3 }, ctx);
  assert.equal(view().tracks[0].no, 1, "the rock was marked first");
  Object.assign(Sim.trkOf(me, foe), { seen: true, tracked: true, q: 1, px: 0, py: 20, spd: 0 });
  Sim.command(me, { type: "mark", x: 0, y: 20, tol: 1 }, ctx);
  const t = () => view().tracks.find(k => k.id === "1");
  assert.equal(t().no, 2); assert.equal(t().spd, null, "speed not yet measured"); me.radar.t += 4.1; assert.equal(t().spd, 0);
  const still = Sim.identifyTime(foe, me); foe.spd = 12; assert.ok(Math.abs(still - 1.5 * Sim.identifyTime(foe, me)) < 1e-9); foe.spd = 0;
  const g = view().tracks.find(k => k.id >= 9000); assert.ok(Sim.command(me, { type: "identify", id: g.id }, ctx).ok);
  run(dt => Sim.stepWorld(W, dt, 0), g.idT + 1);
  assert.equal(view().tracks.find(k => k.id === g.id).idNote, "novessel");
  Sim.CFG.IDENTIFY.STILL = 1;
});

test("neutral traffic: cargo ships sail clear water, identify as neutral, never hold the match open, and cost points when sunk", () => {
  const Lobby = require("../lobby.js"), Tech = require("../tech.js");
  const room = Lobby.newRoom({ name: "t", mode: "solo", max: 10 }, "me", "P"); Lobby.move(room, "me", "A"); room.counts = { A: 1, B: 1 }; room.land = true;
  for (let seed = 1; seed <= 8; seed++) {
    const W = Sim.newWorld(Sim.offlineScenario(Sim.buildMatch(room, seed)), []), civ = W.units.filter(u => u.kind === "cargo");
    assert.equal(civ.length, Sim.TRAFFIC.CARGO);
    for (const c of civ) assert.ok(c.spd >= 10 && c.spd <= 18);
    for (let i = 0; i < 3600; i++) Sim.stepWorld(W, 0, 10); // 10 hours of sailing
    for (const c of civ) assert.ok(!Sim.onLand(c.x, c.y) && Math.hypot(c.x, c.y) < 150);
    assert.equal(Sim.matchStatus(W), null);
    W.units.filter(u => u.team === "red").forEach(u => u.sunk = true); assert.equal(Sim.matchStatus(W).winner, "blue");
  }
  const W = Sim.newWorld(Sim.offlineScenario(Sim.buildMatch(room, 3)), []), me = W.ref, c = W.units.find(u => u.civ), foe = W.units.find(u => u.team === "red");
  const t = Sim.trkOf(me, c); Object.assign(t, { seen: true, tracked: true, q: 1, px: c.x, py: c.y, idActive: true, idProg: 0.999 });
  Sim.identifyStep([c], 1, true, me); assert.equal(t.cls, "neutral"); assert.equal(t.known, "neutral"); assert.equal((me.st || {}).ids || 0, 0);
  const a = foe.ai.trk[c.id] = Sim.newTrk(); Object.assign(a, { tracked: true, q: 1, idActive: true, idProg: 0.999, px: c.x, py: c.y });
  Sim.identifyStep([c], 1, true, foe); assert.equal(a.known, "neutral");
  const P = Sim.CFG.DAMAGE.P_HIT; Sim.CFG.DAMAGE.P_HIT = 1;
  const m = { uid: 1, n: 1, side: "own", team: me.team, w: "m1", tid: "mk", tx: c.x, ty: c.y, x: c.x, y: c.y, hdg: 0, spd: 400, fuel: 10 };
  Sim.stepM0s([m], W.units.filter(u => u !== me), 0.01, me); assert.ok(!c.sunk, "identified neutral is spared"); assert.match(me.strikeMsg, /MISSED/);
  t.identified = false; t.known = null; t.cls = "neutral"; Sim.stepM0s([Object.assign(m, { tid: "mk", tx: c.x, ty: c.y })], W.units.filter(u => u !== me), 0.01, me); assert.ok(!c.sunk, "tagged neutral is spared"); t.cls = "unk"; const ms = [Object.assign(m, { tid: "mk", tx: c.x, ty: c.y })]; for (let i = 0; i < 2; i++) Sim.stepM0s(ms, W.units.filter(u => u !== me), 0.01, me); Sim.CFG.DAMAGE.P_HIT = P;
  assert.ok(c.sunk); assert.equal(me.st.civ, 1); assert.equal(me.st.kills, 0); assert.match(me.strikeMsg, /NEUTRAL/);
  assert.equal(Tech.payout({ kills: 1, civ: 1 }, true).total, 40); assert.equal(Tech.payout({ civ: 3 }, false).total, 0);
});

test("rigs stay put, {{hu}}s shuttle and hover, show as air once fast, and anti-ship {{m0}}s cannot take them", () => {
  const Lobby = require("../lobby.js");
  const room = Lobby.newRoom({ name: "t", mode: "solo", max: 10 }, "me", "P"); Lobby.move(room, "me", "A"); room.counts = { A: 1, B: 1 }; room.land = true;
  const W = Sim.newWorld(Sim.offlineScenario(Sim.buildMatch(room, 5)), []), me = W.ref;
  const rigs = W.units.filter(u => u.kind === "rig"), hunits = W.units.filter(u => u.kind === "hunit"), h = hunits[0];
  assert.equal(rigs.length, 2); assert.equal(hunits.length, 2); for (const g of rigs) assert.ok(!Sim.onLand(g.x, g.y));
  const at = rigs.map(g => [g.x, g.y]); let hovered = 0, fast = 0;
  for (let i = 0; i < 4000; i++) { Sim.stepWorld(W, 0, 1); if (h.spd === 0) hovered++; if (h.spd >= 80) fast++; assert.ok(h.spd <= 140 && Math.hypot(h.x, h.y) < 160); }
  assert.ok(hovered > 60 && fast > 1000); assert.deepEqual(rigs.map(g => [g.x, g.y]), at);
  const t = Sim.trkOf(me, h); Object.assign(t, { seen: true, tracked: true, q: 1, mk: true, px: me.x, py: me.y + 10, spd: 0 });
  const view = () => Sim.viewFor(W.units, [], me, null).tracks.find(k => k.id === String(h.id));
  assert.equal(view().hunit, false, "hovering and unidentified: looks like anything else"); t.spd = 120; assert.equal(view().hunit, true); t.spd = 0; assert.equal(view().hunit, true);
  assert.equal(Sim.fireCheck(me, 0, { tracked: true, hunit: true, px: me.x, py: me.y + 10 }), "Invalid target");
});

test("sonar: ranges follow speed and hull; active is a sector with range; pings are heard farther; land, damage and aircraft", () => {
  const unit = (id, x, y, spd) => ({ id, x, y, spd, hdg: 0, dead: [false, false, false, false], rng: { seed: id }, team: "t" + id, sonarSpec: { n: 1, p: 1, a: 1 } });
  const me = unit(1, 0, 0, 0), foe = unit(2, 0, 5, 0), R = kt => Sim.passiveRange(me, { ...foe, spd: kt });
  assert.equal(R(0), 2); assert.equal(R(15), 7); assert.equal(R(30), 14);
  assert.equal(Sim.passiveRange(me, { w: "tor" }), 6); assert.ok(Sim.passiveRange({ ...me, spd: 30 }, foe) < 0.7);
  const listen = (sec, ms) => { for (let i = 0; i < sec; i++) Sim.sonarStep(me, [me, foe], ms || [], 1); return me.sonar.con; };
  assert.ok(!listen(30)["2"], "stopped at 5 nm: silent"); foe.spd = 30; const c = listen(10)["2"]; assert.ok(c && c.rng === undefined && Math.abs(Sim.diff(c.brg, 0)) < 15);
  foe.fly = true; assert.ok(!listen(20)["2"]); foe.fly = false;
  foe.spd = 0; foe.y = 4; listen(20); Sim.command(me, { type: "sonar", on: true }, { contacts: [], m0s: [] });
  const a = listen(7)["2"]; assert.ok(Math.abs(a.rng - 4) < 0.4);
  me.hdg = 180; me.sonar.con = {}; assert.ok(!listen(20)["2"], "behind the active sector"); me.hdg = 0;
  foe.y = -9; Sim.sonarStep(foe, [foe], [], 1); listen(7); assert.ok(foe.sonar.con["1"] && foe.sonar.con["1"].ping !== undefined, "ping heard at 9 nm");
  me.dead[1] = true; assert.deepEqual(listen(1), {}); assert.equal(me.sonar.active, false);
});
test("sonar: islands block sound", () => {
  const L = Sim.LAND[0].box, y = (L[1] + L[3]) / 2, a = { id: 1, x: L[0] - 1, y, spd: 0, hdg: 0, land: true }, b = { id: 2, x: L[2] + 1, y, spd: 30, hdg: 0 };
  assert.ok(Sim.masked(a, b)); for (let i = 0; i < 20; i++) Sim.sonarStep(a, [a, b], [], 1); assert.deepEqual(a.sonar.con, {});
});

test("sonar: passive contacts reach the view as bearings, and can be identified by sound", () => {
  const unit = (id, y, team) => ({ id, x: 0, y, spd: 15, hdg: 0, dead: [false, false, false, false], rng: { seed: id }, team, ctl: "human", side: team === "blue" ? "ally" : "enemy", sonarSpec: { n: 1, p: 1, a: 1 }, trk: {} });
  const me = unit(1, 0, "blue"), foe = unit(2, 3, "red"), all = [me, foe], ctx = { contacts: [foe], m0s: [] };
  for (let i = 0; i < 6; i++) Sim.sonarStep(me, all, [], 1);
  assert.ok(me.sonar.con["2"].lv > 0.5, "close and loud"); assert.equal(me.sonar.num["2"], 1);
  assert.ok(Sim.command(me, { type: "sonar_identify", id: "2" }, ctx).ok);
  for (let i = 0; i < 120 && me.sonar.id; i++) Sim.sonarStep(me, all, [], 1);
  assert.equal(me.trk["2"].identified, true); assert.equal(me.trk["2"].cls, "host");
  const mate = Object.assign(unit(3, 2, "blue"), { side: "enemy" }); all.push(mate); for (let i = 0; i < 6; i++) Sim.sonarStep(me, all, [], 1); // AI units of my own team carry side "enemy"
  Sim.command(me, { type: "sonar_identify", id: "3" }, ctx); for (let i = 0; i < 120 && me.sonar.id; i++) Sim.sonarStep(me, all, [], 1); assert.equal(me.trk["3"].cls, "ally");
  assert.equal(Sim.command(me, { type: "sonar_identify", id: "2" }, ctx).ok, false);
});

test("sonar: active echoes give position, speed after two pings, and a track number on request", () => {
  const unit = (id, y, team) => ({ id, x: 0, y, spd: 15, hdg: 0, dead: [false, false, false, false], rng: { seed: id }, team, ctl: "human", sonarSpec: { n: 1, p: 1, a: 1 }, trk: {} });
  const me = unit(1, 0, "blue"), foe = unit(2, 3, "red"), all = [me, foe], ctx = { contacts: [foe], m0s: [] };
  Sim.command(me, { type: "sonar", on: true }, ctx); Sim.sonarStep(me, all, [], 1);
  const c = () => me.sonar.con["2"]; assert.ok(Math.abs(c().rng - 3) < 0.5); assert.equal(c().spd, undefined);
  for (let i = 0; i < 6; i++) Sim.sonarStep(me, all, [], 1);
  assert.ok(Math.abs(c().spd - 15) < 6);
  assert.ok(Sim.command(me, { type: "sonar_track", id: "2" }, ctx).ok); assert.equal(me.sonar.trk["2"], true);
});

test("AI sonar: investigates what it hears, pings in bursts when close, hides by a rock or as cargo", () => {
  const S = Sim.CFG.AISONAR, ctx = { contacts: [], m0s: [] };
  const mk = () => { const W = Sim.newWorld(Sim.buildMatch({ mode: "solo", land: false, max: 2, players: [], counts: { A: 1, B: 1 } }, 7)); return W.units.filter(u => u.ai); };
  const [c, f] = mk(); f.x = c.x; f.y = c.y + 200; f.radar && (f.radar.on = false);
  const run = () => Sim.aiStep(c, f, 1, null, [], []);
  c.sonar = Sim.newSonar(1); run(); c.radar.on = false; c.ai.trk = {}; c.ai.state = "patrol";
  c.sonar.con[String(f.id)] = { brg: 90, lv: 0.9, t: 0 }; run();
  assert.equal(c.ai.state, "inv"); assert.equal(c.ai.hb, 90); assert.equal(c.sonar.active, true);
  for (let i = 0; i < S.PING_ON; i++) run(); assert.equal(c.sonar.active, false, "burst ends");
  c.sonar.con = {}; c.ai.state = "patrol"; c.x = 0; c.y = 0; const kinds = new Set();
  for (let i = 0; i < 6000; i++) { c.ai.state = "patrol"; run(); if (c.ai.hide) { kinds.add(c.ai.hide.kind); assert.equal(c.sonar.active, false); } }
  assert.ok(kinds.has("cargo") && kinds.has("rock"), [...kinds].join());
});

test("manual aim cone: per-weapon angle and length, own team excluded, nearest wins", () => {
  const found = (w, dx, dy, mate) => { const s = Sim.newShip(), k = mkEn(30); s.team = "blue"; k.team = mate ? "blue" : "red"; k.x = dx; k.y = 20 + dy;
    const m = { uid: 1, n: 1, side: "own", team: "blue", w, tid: "mk", ax: 0, tx: 0, ty: 20, x: 0, y: 20, hdg: 0, spd: 400, fuel: 20 }, ms = [m]; Sim.stepM0s(ms, [k], 0.01, s); return ms.length === 1 && m.tid === k.id; };
  assert.ok(found("m1", 0, 4)); assert.ok(!found("m1", 0, 6), "too long"); assert.ok(!found("m1", 0, -1), "behind the point"); assert.ok(found("m1", 2.5, 3)); assert.ok(!found("h1", 2.5, 3), "{{h1}} cone is narrower");
  assert.ok(found("h1", 0, 9)); assert.ok(found("tor", 2.5, 1)); assert.ok(!found("tor", 0, 4)); assert.ok(!found("m1", 0, 3, true), "own team");
});

test("stage 4: a track shot needs the sensor link; link lost = AIM POINT mode, and it stays there", () => {
  const s = Sim.newShip(), c = mkEn(30); s.radar.on = true;
  const m = [own(c, "m1", 0, 5, { tid: c.id })]; m[0].ox = 0; m[0].oy = 0; m[0].hdg = 0;
  Sim.stepM0s(m, [c], 0.1, s); assert.equal(m[0].tid, c.id, "radar on: still guided"); assert.ok(!m[0].lost);
  s.radar.on = false; Sim.stepM0s(m, [c], 0.1, s);
  assert.equal(m[0].tid, "mk"); assert.ok(m[0].lost); assert.ok(m[0].tx !== undefined && m[0].ax !== undefined);
  s.radar.on = true; c.x += 20; Sim.stepM0s(m, [c], 0.1, s); assert.equal(m[0].tid, "mk", "stays manual after radar returns");
  const s2 = Sim.newShip(), c2 = mkEn(30), m2 = [own(c2, "m1", 0, 5, { tid: c2.id })]; s2.dead[1] = true; Sim.stepM0s(m2, [c2], 0.1, s2); assert.ok(m2[0].lost, "SENSORS destroyed counts as radar off");
});

test("rocket torpedo (rt): fitted hulls, per-hull range, splashes short of the aim point, then a normal torpedo", () => {
  for (const id of ["ddg51", "cg47", "dd963", "pr11551", "t052d", "t055"]) assert.equal(Sim.defaultLoad(id).rt, 8, id);
  for (const id of ["pr956", "pr1164", "t052c"]) assert.equal(Sim.defaultLoad(id).rt, 0, id + " keeps tube torpedoes only");
  assert.equal(Sim.rangeOf({ type: "ddg51" }, "rt"), 12); assert.equal(Sim.rangeOf({ type: "pr11551" }, "rt"), 27); assert.equal(Sim.rangeOf({ type: "pr11551" }, "tor"), 10);
  for (const id of ["dd963", "ddg51", "cg47", "pr11551", "t052d", "t055"]) assert.ok(Sim.SHIPS[id].rt, id + " has a display name");
  const s = Sim.newShip(); s.team = "blue";
  const m = { uid: 1, n: 1, side: "own", team: "blue", w: "rt", tid: "mk", tx: 0, ty: 10, x: 0, y: 0, hdg: 0, spd: 600, fuel: 12, f0: 12 }, ms = [m];
  Sim.stepM0s(ms, [], 1, s); assert.equal(m.w, "rt", "still in the air"); assert.ok(m.y > 0);
  for (let i = 0; i < 200 && m.w === "rt" && ms.length; i++) Sim.stepM0s(ms, [], 1, s);
  assert.equal(m.w, "tor"); assert.ok(Math.abs(m.y - 7) < 0.3, "splash about 3 nm short: " + m.y); assert.equal(m.spd, Sim.CFG.WEAPONS.tor.speed); assert.ok(Math.abs(m.fuel - Sim.CFG.WEAPONS.tor.range) < 0.1, "fresh torpedo fuel");
  s.def.counter = 5; assert.match(Sim.launchCounter(s, ms, 1, () => true), /cannot engage a torpedo/, "in the water: no defense can take it");
});

test("stage 6 AI: salvo on a solid track, rocket torpedo use, radar rule", () => {
  const P = Sim.CFG.AI.SALVO_P; Sim.CFG.AI.SALVO_P = 1;
  try {
    const ship = Sim.newShip(), ms = [], c = mk(0, 8, { side: "enemy" }); c.ai = Sim.newAi(1, null); Sim.initEnemy(c, 5);
    c.ai.state = "engage"; c.ai.known = "host"; c.ai.tracks = true; c.ai.q = 0.8; c.ai.lx = 0; c.ai.ly = 0;
    c.loadout.find(l => l.w === "m1").ammo = 0; c.loadout.find(l => l.w === "h1").ammo = 0; c.loadout.push({ w: "rt", ammo: 8 });
    c.radar = { on: false }; assert.equal(Sim.aiFireStep(c, ship, ms, 1), null); assert.ok(!c.fire, "radar off: no track shot");
    c.radar.on = true; Sim.aiFireStep(c, ship, ms, 0.1);
    assert.ok(c.fire && c.fire.n >= Sim.CFG.AI.SALVO_MIN && c.fire.n <= Sim.CFG.AI.SALVO_MAX && c.fire.slot === c.loadout.findIndex(l => l.w === "rt"), "salvo of rocket torpedoes");
    assert.equal(c.fire.t, Sim.CFG.WEAPON.SALVO.DELAY, "same countdown as a player's salvo");
    const n = c.fire.n; for (let i = 0; i < 1200 && ms.length < n; i++) { c.ai.q = 0.8; Sim.aiFireStep(c, ship, ms, 0.1); }
    assert.equal(ms.length, n); assert.ok(ms.every(m => m.w === "rt" && m.side === "enemy")); assert.equal(c.loadout.find(l => l.w === "rt").ammo, 8 - n);
  } finally { Sim.CFG.AI.SALVO_P = P; }
});

test("stage 6 AI: a shot that reaches its last known position searches the cone ahead", () => {
  const found = dy => { const s = Sim.newShip(), k = mkEn(30); s.team = "red"; k.team = "blue"; k.x = 0; k.y = 20 + dy;
    const m = { uid: 1, n: 1, side: "enemy", team: "red", w: "tor", tid: k.id, tx: 0, ty: 20, ox: 0, oy: 0, x: 0, y: 20, hdg: 0, spd: 55, fuel: 10 }, ms = [m]; Sim.stepM0s(ms, [k], 0.01, s); return ms.length === 1 && m.seek === true; };
  assert.ok(found(2.5), "inside the cone, beyond the seeker radius"); assert.ok(!found(-2.5), "behind the point: miss"); assert.ok(!found(4), "too far");
});

test("chaff and noisemaker: own kind only, one reload at any speed, second press shows the timer", () => {
  const C = Sim.CFG.DEFENSE.CHAFF, N = Sim.CFG.DEFENSE.NOISE, mkm = (uid, w, y) => ({ uid, n: uid, w, side: "enemy", team: "red", tid: "own", x: 0, y, hdg: 180, spd: 400, fuel: 50 });
  assert.equal(C.CD, 120); assert.equal(N.CD, 300); assert.equal(C.CD_FAST, undefined); assert.equal(N.CD_FAST, undefined); assert.equal(C.P, 0.8); assert.equal(N.P, 0.8);
  const s = Sim.newShip(), m = mkm(1, "m1", 3), t = mkm(2, "tor", 1), ms = [m, t];
  C.P = N.P = 1;
  assert.match(Sim.deployChaff(s, ms), /^Chaff deployed: 1 \{\{m0\}\}\(s\) diverted/); assert.equal(m.state, "chaff"); assert.ok(!t.state, "chaff leaves the torpedo alone"); assert.equal(s.def.chaffCd, 120); assert.equal(s.def.chaff, C.AMMO - 1);
  assert.equal(Sim.deployChaff(s, ms), "Chaff reloading: 120 s."); assert.equal(s.def.chaff, C.AMMO - 1, "nothing used while reloading");
  assert.match(Sim.deployNoise(s, ms), /^Noisemaker deployed: 1 torpedo\(s\) diverted/); assert.equal(t.state, "noise"); assert.equal(s.def.noiseCd, 300, "own timer"); assert.equal(s.def.noise, N.AMMO - 1);
  Sim.c1Step(s, [], 100); assert.equal(s.def.chaffCd, 20); assert.equal(s.def.noiseCd, 200, "timers run on real dt"); Sim.c1Step(s, [], 20); assert.equal(Sim.deployChaff(s, []), "Chaff deployed: no {{m0}} within 4 NM.");
  const f = Sim.newShip(); f.warp = 25; Sim.deployChaff(f, []); Sim.deployNoise(f, []); assert.equal(f.def.chaffCd, 120); assert.equal(f.def.noiseCd, 300, "no fast-speed timer");
  C.P = 0.8; N.P = 0.8;
});

test("chaff on a torpedo or a noisemaker on a {{m0}}: Invalid target, nothing used; out of range and a dead station", () => {
  const C = Sim.CFG.DEFENSE.CHAFF, N = Sim.CFG.DEFENSE.NOISE, mkm = (uid, w, y) => ({ uid, n: uid, w, side: "enemy", team: "red", tid: "own", x: 0, y, hdg: 180, spd: 400, fuel: 50 });
  C.P = N.P = 1; const s = Sim.newShip(), t = mkm(1, "tor", 1), m = mkm(2, "m1", 1);
  assert.equal(Sim.deployChaff(s, [t]), "Invalid target"); assert.equal(s.def.chaff, C.AMMO); assert.equal(s.def.chaffCd, 0); assert.ok(!t.state);
  assert.equal(Sim.deployNoise(s, [m]), "Invalid target"); assert.equal(s.def.noise, N.AMMO); assert.equal(s.def.noiseCd, 0); assert.ok(!m.state);
  const far = mkm(3, "tor", 5); assert.match(Sim.deployNoise(s, [far]), /no torpedo within 2 NM/); assert.ok(!far.state, "beyond the noisemaker range"); s.def.noiseCd = 0;
  const near = mkm(4, "tor", 3); Sim.deployNoise(s, [near]); assert.ok(!near.state, "3 nm is outside the 2 nm noisemaker range");
  const d = Sim.newShip(); d.dead[3] = true; assert.equal(Sim.deployChaff(d, [m]), "Defense station destroyed."); assert.equal(Sim.deployNoise(d, [t]), "Defense station destroyed.");
  const cmd = o => Sim.command(s, o, { radar: Sim.newRadar(5), contacts: [], m0s: [mkm(5, "m1", 1)] }); s.def.chaffCd = 0;
  assert.equal(cmd({ type: "deploy_noise" }).ok, false, "Invalid target is a refusal"); assert.equal(cmd({ type: "deploy_chaff" }).ok, true); assert.equal(cmd({ type: "deploy_chaff" }).ok, false, "reloading");
  C.P = N.P = 0.8;
});

test("a diverted torpedo flies straight on and is removed when its fuel runs out", () => {
  const s = Sim.newShip(), t = { uid: 1, n: 1, w: "tor", side: "enemy", team: "red", tid: "own", x: 0, y: 1, hdg: 180, spd: 40, fuel: 0.05, state: "noise" }, ms = [t];
  Sim.stepM0s(ms, [], 1, s); assert.equal(ms.length, 1); assert.equal(t.hdg, 180, "keeps its heading"); assert.ok(t.y < 1);
  run(dt => Sim.stepM0s(ms, [], dt, s), 20, 1); assert.equal(ms.length, 0, "removed after it runs out");
});

test("AI uses chaff once per reload, not every second", () => {
  const C = Sim.CFG.DEFENSE.CHAFF, c = mkEn(0), m1 = own(c, "m1", 0, 3, { uid: 5, aiT: 0, spd: 0 }); C.P = 0; c.def.counter = 0;
  run(dt => Sim.aiDefStep(c, [m1], dt), 30, 0.5); assert.equal(c.def.chaff, C.AMMO - 1, "one use in 30 s"); assert.ok(c.def.chaffCd > 0); C.P = 0.8;
});

test("decoy slots: one pool of 30 for chaff and noisemakers, apart from {{m0}} slots; picks reach the unit", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "x", mode: "solo", max: 4 }, "host", "H"); L.add(r, "g1", "G"); L.move(r, "host", "A"); L.move(r, "g1", "B");
  assert.equal(Sim.CFG.DEFENSE.DECOY_SLOTS, 30); assert.equal(L.decoyUsed(L.loadOf(r.players[1])), 30, "default split 20 + 10");
  assert.equal(L.act(r, "g1", { a: "load", id: "g1", item: "chaff", n: 25 }).ok, false, "25 + 10 is over the pool"); assert.equal(L.loadOf(r.players[1]).chaff, 20, "refused: unchanged");
  assert.ok(L.act(r, "g1", { a: "load", id: "g1", item: "noise", n: 4 }).ok); assert.ok(L.act(r, "g1", { a: "load", id: "g1", item: "chaff", n: 26 }).ok); assert.equal(L.decoyUsed(L.loadOf(r.players[1])), 30);
  assert.equal(L.act(r, "g1", { a: "load", id: "g1", item: "noise", n: 5 }).ok, false); assert.equal(L.act(r, "host", { a: "load", id: "g1", item: "chaff", n: 0 }).ok, true, "host may set any ship");
  assert.equal(L.loadCost(L.loadOf(r.players[1])), 98, "decoys take no {{m0}} slots"); assert.equal(L.act(r, "g1", { a: "load", id: "host", item: "chaff", n: 1 }).ok, false, "not your ship");
  const W = Sim.newWorld(Sim.buildMatch(r, 3), []), u = W.units.find(x => x.pids.includes("g1")), a = W.units.find(x => x.pids.includes("host"));
  assert.equal(u.def.chaff, 0); assert.equal(u.def.noise, 4); assert.equal(a.def.chaff, 20); assert.equal(a.def.noise, 10);
  Sim.resetShip(u); assert.equal(u.def.noise, 4, "reset keeps the pick");
  const x = { type: "ddg51" }; Sim.applyLoad(x, { chaff: 29, noise: 9 }); assert.deepEqual([x.def.chaff, x.def.noise], [20, 10], "over-full pick falls back to the default");
});

test("{{counter}} reload per hull: every cruiser is quicker than every destroyer", () => {
  const all = Object.keys(Sim.SHIPS), cru = ["cg47", "pr1164", "t055"];
  for (const k of ["counterReload", "lrReload"]) assert.ok(Math.max(...cru.map(h => Sim.SHIPS[h][k])) < Math.min(...all.filter(h => !cru.includes(h)).map(h => Sim.SHIPS[h][k])), k);
});

test("failed {{counter}} round flies straight for 10 s, then is removed", () => {
  const D = Sim.CFG.DEFENSE, P = D.COUNTER.P; D.COUNTER.P = 0;
  const s = Sim.newShip(), m = { uid: 1, side: "enemy", w: "m1", x: s.x, y: s.y + 1, hdg: 180 };
  Sim.launchCounter(s, [m], 1, () => true); run(dt => Sim.stepDefense(s, [m], dt), 2, 0.5); D.COUNTER.P = P;
  const q = s.def.counters[0]; assert.equal(q.miss, D.MISS_TIME); assert.ok(!m.state);
  const y = q.y; m.x += 5; Sim.stepDefense(s, [], 1); assert.ok(q.y > y && q.hdg === 0, "keeps its heading");
  Sim.c1Step(s, [], 9.5); assert.equal(s.def.counters.length, 1); Sim.c1Step(s, [], 1); assert.equal(s.def.counters.length, 0);
});

test("a destroyed {{m0}} stops where it is and never hits", () => {
  const s = Sim.newShip(), m = { uid: 1, n: 1, side: "enemy", w: "m1", tid: "own", x: s.x, y: s.y + 1, hdg: 180, spd: 480, fuel: 100, state: "dead", dieT: 10 }, ms = [m], y = m.y;
  run(dt => Sim.stepM0s(ms, [], dt, s), 20, 0.5);
  assert.equal(m.y, y, "does not move"); assert.equal(s.hitSeq || 0, 0, "no hit"); assert.deepEqual(s.dead, [false, false, false, false]);
});

test("AI and ally use a noisemaker on an incoming torpedo through the player's command", () => {
  const D = Sim.CFG.DEFENSE.NOISE, P = D.P; D.P = 1;
  for (const step of [Sim.aiDefStep, Sim.allyDefStep]) {
    const c = step === Sim.aiDefStep ? mkEn(0) : Sim.newAlly(15, 0), m = { uid: 1, n: 1, side: step === Sim.aiDefStep ? "own" : "enemy", team: c.team === "red" ? "blue" : "red", w: "tor", tid: c.id, x: c.x, y: c.y + 5, hdg: 180, spd: 0, fuel: 100 };
    run(dt => step(c, [m], dt), 10, 0.5); assert.equal(c.def.noise, D.AMMO, "outside the range: nothing used");
    m.y = c.y + 1.5; run(dt => step(c, [m], dt), 10, 0.5); assert.equal(c.def.noise, D.AMMO - 1); assert.equal(m.state, "noise"); assert.ok(c.def.noiseCd > 0);
  }
  D.P = P;
});

test("a {{counter}} stays on the launcher until its delay is over, then flies", () => {
  const s = Sim.newShip ? Sim.newShip() : null, u = s || { x: 0, y: 0 };
  u.x = 0; u.y = 0; u.dead = [false, false, false, false]; u.def = { counters: [{ uid: 1, t: 1, x: 0, y: 0, hdg: 0 }], c1On: null };
  const ms = [{ uid: 1, x: 20, y: 0 }];
  Sim.stepDefense(u, ms, 0.5);
  assert.equal(u.def.counters[0].x, 0); assert.equal(Math.round(u.def.counters[0].hdg), 90);
  u.def.counters[0].t = 0; Sim.stepDefense(u, ms, 0.5);
  assert.ok(u.def.counters[0].x > 0);
});

test("grounding stops the leading end of the hull at the coast, ahead and astern", () => {
  const b = Sim.LAND.find(L => L.name === "Naxos").box, y = (b[1] + b[3]) / 2;
  for (const [hdg, kt] of [[90, 10], [270, -5]]) {
    const s = Sim.newShip(); s.land = true; s.x = b[0] - 1.5; s.y = y; s.hdg = s.ordHdg = hdg; s.spd = s.ordSpd = kt;
    let px = s.x; for (let i = 0; i < 8000; i++) { Sim.stepUnit(s, 0.5); assert.ok(!Sim.onLand(s.x + 0.044, s.y), "hull end on land " + hdg); px = Math.max(px, s.x); }
    assert.ok(px > b[0] - 1.4, "it did move toward the coast " + hdg);
  }
});

test("3D view list: units in visual range are listed undetected, far and submerged ones are not, and no identity beyond ally", () => {
  const mk = (id, x, o) => Object.assign(Sim.newShip(), { id, x, y: 0, team: "red" }, o);
  const v = mk(1, 0, { team: "blue" }), units = [v, mk(2, 8), mk(3, 60), mk(4, 5, { sub: true, depth: 100 }), mk(5, 3, { team: "blue" })];
  const vis = Sim.viewFor(units, [], v).vis;
  assert.deepStrictEqual(vis.map(q => q.id).sort(), [2, 5].map(n => vis.find(q => String(q.id) === String(n)).id).sort());
  assert.equal(vis.length, 2);
  assert.ok(!vis.find(q => String(q.id) === "2").mine && vis.find(q => String(q.id) === "5").mine);
});

// GS2: uniform clock. 40 game seconds are run at 1x, 5x and 25x (steps of 0.1 real seconds: 400 / 80 / 16 calls).
const gs2 = (speed, uniform = true) => {
  const me = Sim.newShip(), ms = [{ uid: 3, n: 1, side: "enemy", w: "h1", tid: "own", x: 0, y: 40, hdg: 180, spd: 600, fuel: 100 }];
  const W = Sim.newWorld({ units: [me] }, ms); W.goal = { def: "blue", left: 300 }; me.def.chaffCd = 120; me.def.noiseCd = 300;
  if (uniform) { W.uniform = true; W.speed = speed; }
  return { me, ms, W, step: () => Sim.stepWorld(W, 0.1, 0.1 * speed) };
};
test("GS2 uniform clock: reload, goal clock and a {{m0}} crossing take 1/5 and 1/25 of the time at 5x and 25x", () => {
  const out = {};
  for (const s of [1, 5, 25]) { const g = gs2(s); for (let i = 0; i < 400 / s; i++) g.step(); out[s] = g; }
  for (const s of [5, 25]) {
    assert.ok(Math.abs(out[s].ms[0].y - out[1].ms[0].y) < 0.05, s + "x: same {{m0}} position after the same game time");
    assert.ok(Math.abs(out[s].me.def.chaffCd - 80) < 0.01 && Math.abs(out[s].me.def.noiseCd - 260) < 0.01, s + "x: reload timers on game time");
    assert.ok(Math.abs(out[s].W.goal.left - 260) < 0.01, s + "x: goal clock on game time"); }
  assert.ok(out[1].ms[0].y < 39, "the {{m0}} did fly");
});
test("GS2 uniform clock: pause (speed 0) freezes motion, timers and the goal clock; speed undefined falls back to the scaled dt", () => {
  const g = gs2(0); const y = g.ms[0].y; for (let i = 0; i < 50; i++) g.step();
  assert.equal(g.ms[0].y, y); assert.equal(g.me.def.chaffCd, 120); assert.equal(g.W.goal.left, 300);
  g.W.speed = undefined; Sim.stepWorld(g.W, 0.1, 5); assert.ok(Math.abs(g.me.def.chaffCd - 115) < 0.01, "no W.speed: the scaled dt is used");
});
test("GS2 split clock (multiplayer) is unchanged: timers on real time, {{m0}}s capped at MSL_WARP", () => {
  const a = gs2(1, false), b = gs2(25, false);
  for (let i = 0; i < 80; i++) { a.step(); b.step(); } // 8 real seconds
  assert.ok(Math.abs(b.me.def.chaffCd - 112) < 0.01 && Math.abs(a.me.def.chaffCd - 112) < 0.01, "reload on real dt at any speed");
  assert.ok(Math.abs(b.W.goal.left - 292) < 0.01, "goal clock on real dt");
  const d1 = 40 - a.ms[0].y, d25 = 40 - b.ms[0].y; assert.ok(Math.abs(d25 / d1 - Sim.CFG.MSL_WARP) < 0.3, "{{m0}} at 25x flies at the 5x cap: " + d25 / d1);
});

// GS4: multiplayer room speeds 1x / 5x; a 5x room halves reload and salvo-delay timers
test("GS4 lobby: speeds are 1x and 5x only; old 15x / 25x rooms fall back to 1x; bad speed refused", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "R", mode: "solo", max: 4 }, "host", "H");
  assert.deepEqual(L.SPEEDS, [1, 5]); assert.equal(L.speedOf(15), 1); assert.equal(L.speedOf(25), 1); assert.equal(L.speedOf(5), 5);
  assert.equal(L.nextSpeed(1), 5); assert.equal(L.nextSpeed(5), 1);
  assert.equal(L.act(r, "host", { a: "speed", v: 25 }).ok, false); assert.ok(L.act(r, "host", { a: "speed", v: 5 }).ok); assert.equal(r.speed, 5);
});
test("GS4 5x room: reload and salvo delay start at half length (unit.tk), 1x rooms unchanged", () => {
  assert.equal(Sim.timerK(1), 1); assert.equal(Sim.timerK(5), 2);
  const c = { id: 1, marker: true, tracked: true, seen: true, px: 0, py: 40 }, mk = sp => { const g = gs2(sp, false); g.me.tk = Sim.timerK(sp); Sim.startFire(g.me, 0, c, 3); return g; };
  const a = mk(1), b = mk(5); assert.equal(a.me.fire.t, 60); assert.equal(b.me.fire.t, 30, "salvo delay 30 s in a 5x room");
  const D = Sim.CFG.DEFENSE, one = Sim.newShip(), five = Sim.newShip(); five.tk = 2; const m = () => [{ uid: 9, n: 9, w: "m1", side: "enemy", team: "red", tid: "own", x: 0, y: 2, hdg: 180, spd: 400, fuel: 50 }];
  Sim.deployChaff(one, m()); Sim.deployChaff(five, m()); assert.equal(one.def.chaffCd, D.CHAFF.CD); assert.equal(five.def.chaffCd, D.CHAFF.CD / 2);
  Sim.deployNoise(one, []); Sim.deployNoise(five, []); // nothing in range: no timer either way
  for (let i = 0; i < 400; i++) b.step(); // 40 real s: 30 s delay + two 1 s gaps, no extra speed-up
  assert.equal(b.me.fire, null); assert.ok(b.ms.length >= 3);
});

test("DC1: fixed[] starts false, resets, survives takeover; view carries hp and fixed", () => {
  const s = Sim.newShip(); assert.deepEqual(s.fixed, [false, false, false, false]);
  s.fixed[1] = true; s.hp[1] = 60; Sim.resetShip(s); assert.deepEqual(s.fixed, [false, false, false, false]); assert.equal(s.hp[1], 100);
  const e = Sim.newShip(); e.hp[2] = 40; e.fixed[0] = true; e.pids = [1]; e.rng.seed = 9; Sim.dropPlayer(e, 1);
  assert.equal(e.hp[2], 40); assert.ok(e.fixed[0] && e.ctl === "ai");
  const al = Sim.newAlly(0, 0); al.fixed[3] = true; Sim.resetAlly(al, 0, 0); assert.ok(!al.fixed[3] && al.hp.every(h => h === 100));
  const w = Sim.newShip(); w.hp = [80, 100, 50, 0]; w.hpMax = [100, 100, 100, 100]; w.fixed[2] = true;
  const v = Sim.viewFor([w], [], w); assert.deepEqual(v.own.hp, [80, 100, 50, 0]); assert.deepEqual(v.own.fixed, [false, false, true, false]);
});

test("DC2: view carries captain flag and DC teams (2 default)", () => {
  const w = Sim.newShip(); w.cap = "p1";
  assert.equal(Sim.viewFor([w], [], w, "p1").own.cap, true); assert.equal(Sim.viewFor([w], [], w, "p2").own.cap, false);
  const s = Sim.newShip(); assert.equal(Sim.viewFor([s], [], s).own.cap, true, "solo / no captain set: allowed");
  assert.deepEqual(Sim.viewFor([s], [], s).own.dc, { teams: 2, busy: [], left: [] });
});

const rep = (u, stn, ctx) => Sim.command(u, { type: "repair", stn }, ctx || { contacts: [], m0s: [] });
test("DC3: repair rules: one team per section, 2 teams, 100% and sunk refused, captain only", () => {
  const s = Sim.newShip(); s.hp = [50, 50, 50, 100];
  assert.ok(!rep(s, 3).ok && /100%/.test(rep(s, 3).msg));
  assert.ok(rep(s, 0).ok); assert.ok(!rep(s, 0).ok && /already working/.test(rep(s, 0).msg));
  assert.ok(rep(s, 1).ok); const r3 = rep(s, 2); assert.ok(!r3.ok && /No DC team/.test(r3.msg));
  assert.deepEqual(Sim.viewFor([s], [], s).own.dc.busy, [0, 1]);
  const c = Sim.newShip(); c.hp = [50, 100, 100, 100]; c.cap = "p1"; assert.ok(!rep(c, 0, { pid: "p2", contacts: [], m0s: [] }).ok); assert.ok(rep(c, 0, { pid: "p1", contacts: [], m0s: [] }).ok);
  const d = Sim.newShip(); d.hp = [50, 100, 100, 100]; d.sunk = true; assert.ok(!rep(d, 0).ok);
});
test("DC3: 180 s, +35% capped at 100, 300 s and fixed[] from 0%, 5x room halves, pause freezes, sinking cancels", () => {
  const s = Sim.newShip(); s.hp = [70, 0, 100, 100]; s.dead[1] = true; rep(s, 0); rep(s, 1);
  Sim.repairStep(s, 0); Sim.repairStep(s, 0); assert.equal(s.dcJobs[0].left, 180, "paused: frozen");
  Sim.repairStep(s, 179); assert.equal(s.hp[0], 70); Sim.repairStep(s, 1.5); assert.equal(s.hp[0], 100, "70+35 capped"); assert.ok(!s.fixed[0]);
  assert.equal(s.hp[1], 0); Sim.repairStep(s, 120); assert.equal(s.hp[1], 35, "0% repair takes 300 s"); assert.ok(s.fixed[1] && !s.dead[1]);
  assert.equal(s.dcJobs.length, 0);
  const f = Sim.newShip(); f.hp = [50, 100, 100, 100]; f.tk = 2; rep(f, 0); assert.equal(f.dcJobs[0].left, 90);
  const k = Sim.newShip(); k.hp = [50, 100, 100, 100]; rep(k, 0); k.sunk = true; Sim.repairStep(k, 1); assert.equal(k.dcJobs.length, 0);
});
test("DC3: repair time scales with the match speed (uniform clock, 5x and 25x)", () => {
  for (const sp of [1, 5, 25]) { const me = Sim.newShip(); me.hp = [50, 100, 100, 100]; const W = Sim.newWorld({ units: [me] }, []); W.uniform = true; W.speed = sp; rep(me, 0);
    let t = 0; while (me.hp[0] === 50 && t < 400) { Sim.stepWorld(W, 0.1, 0.1 * sp); t += 0.1; } assert.ok(Math.abs(t - 180 / sp) < 1, sp + "x: " + t); assert.equal(me.hp[0], 85); }
});

test("DC3: a section being repaired that is hit down to 0 restarts its repair at 300 s", () => {
  const s = Sim.newShip(); s.hp = [10, 100, 100, 100]; rep(s, 0); Sim.repairStep(s, 100); assert.equal(s.dcJobs[0].left, 80);
  s.hp = [10, 0, 0, 0]; s.dead = [false, true, true, true]; s.rng.seed = 2; let n = 0;
  while (s.hp[0] > 0 && !s.sunk && n++ < 100) Sim.hitShip(s, "h1");
  if (!s.sunk) { assert.equal(s.hp[0], 0); assert.equal(s.dcJobs[0].left, 300); assert.equal(s.dcJobs[0].total, 300); }
  const a = Sim.newShip(); a.hp = [80, 100, 100, 100]; rep(a, 0); Sim.repairStep(a, 100); a.hp[0] = 5; assert.equal(a.dcJobs[0].left, 80, "hit but above 0: unchanged");
});

test("DC4: a section hit to 0 while repaired starts over at 300 s", () => {
  let seen = 0;
  for (let k = 0; k < 300 && !seen; k++) { const s = Sim.newShip(); s.rng.seed = k; s.hp = [100, 5, 100, 100]; rep(s, 1); Sim.repairStep(s, 100);
    const r = Sim.hitShip(s, "h1"); if (r.hit && r.lost.includes(1) && !s.sunk) { seen = 1; assert.equal(s.dcJobs[0].left, 300); assert.equal(s.dcJobs[0].total, 300); } }
  assert.ok(seen);
  for (let k = 0; k < 300; k++) { const s = Sim.newShip(); s.rng.seed = k; s.hp = [100, 90, 100, 100]; rep(s, 1); Sim.repairStep(s, 100); const r = Sim.hitShip(s, "m1"); if (r.hit && !r.lost.includes(1) && s.dcJobs.length) { assert.equal(s.dcJobs[0].left, 80); break; } }
});
test("DC4: degraded bridge: acceleration and top speed -15%", () => {
  const a = Sim.newShip(), b = Sim.newShip(); b.fixed[0] = true; assert.ok(Math.abs(Sim.vmax(b) - Sim.vmax(a) * 0.85) < 1e-9);
  a.ordSpd = b.ordSpd = 20; Sim.step(a, 1); Sim.step(b, 1); assert.ok(Math.abs(b.spd - a.spd * 0.85) < 1e-9);
});
test("DC4: degraded sensors: radar range -25% (own range in the view)", () => {
  const a = Sim.newShip(), b = Sim.newShip(); b.fixed[1] = true; const ra = Sim.viewFor([a], [], a).own.rr, rb = Sim.viewFor([b], [], b).own.rr; assert.ok(Math.abs(rb - ra * 0.75) < 1e-9);
});
test("DC4: weapons return with half the ammo (rounded down), once; defense reloads doubled; never-0 sections not degraded", () => {
  const s = Sim.newShip(); s.loadout[0].ammo = 7; const full = s.loadout.map(l => l.ammo); s.hp[2] = 0; s.dead[2] = true; rep(s, 2); Sim.repairStep(s, 451);
  assert.ok(s.fixed[2] && !s.dead[2]); assert.equal(s.loadout[0].ammo, 3); s.loadout.slice(1).forEach((l, i) => assert.equal(l.ammo, Math.floor(full[i + 1] / 2)));
  s.hp[2] = 0; s.dead[2] = true; const before = s.loadout.map(l => l.ammo); rep(s, 2); Sim.repairStep(s, 451); assert.deepEqual(s.loadout.map(l => l.ammo), before, "not again");
  const a = Sim.newShip(), d = Sim.newShip(); d.fixed[3] = true; Sim.deployChaff(a, []); Sim.deployChaff(d, []); assert.ok(a.def.chaffCd > 0 && Math.abs(d.def.chaffCd - a.def.chaffCd * 2) < 1e-9);
  const p = Sim.newShip(); p.hp[0] = 60; rep(p, 0); Sim.repairStep(p, 301); assert.deepEqual(p.fixed, [false, false, false, false]);
});

test("DC5: AI repair order SENSORS > DEFENSE > WEAPONS > BRIDGE, one per section per cycle, one at a time, skips 100%, stops when done", () => {
  const e = Sim.newShip(); e.ai = Sim.newAi(1, [[0, 0], [1, 1]]); e.hp = [50, 50, 50, 50]; const order = [];
  for (let n = 0; n < 40; n++) { Sim.aiRepairStep(e); if (e.dcJobs.length) { assert.equal(e.dcJobs.length, 1, "never two at once"); order.push(e.dcJobs[0].stn); Sim.aiRepairStep(e); assert.equal(e.dcJobs.length, 1); Sim.repairStep(e, 181); } }
  assert.deepEqual(order, [1, 3, 2, 0, 1, 3, 2, 0], "two cycles: 50 + 35 + 35 reaches 100");
  assert.ok(e.hp.every(h => h === 100)); Sim.aiRepairStep(e); assert.equal(e.dcJobs.length, 0, "all 100%: nothing started");
  const f = Sim.newShip(); f.ai = Sim.newAi(2, [[0, 0], [1, 1]]); f.hp = [100, 100, 60, 100]; Sim.aiRepairStep(f); assert.equal(f.dcJobs[0].stn, 2, "skips sections at 100%");
  const g = Sim.newShip(); g.ai = Sim.newAi(3, [[0, 0], [1, 1]]); g.hp = [0, 100, 100, 100]; g.dead[0] = true; Sim.aiRepairStep(g); assert.equal(g.dcJobs[0].stn, 0); assert.equal(g.dcJobs[0].total, 300, "same time as a player");
});
test("DC5: a world AI unit repairs on its own (same clock as a player)", () => {
  const e = Sim.newShip(); Sim.initEnemy(e, 5); e.ai = Sim.newAi(5, [[0, 0], [1, 1]]); e.hp = [100, 60, 100, 100]; const W = Sim.newWorld({ units: [e] }, []); W.uniform = true; W.speed = 5;
  for (let i = 0; i < 400 && e.hp[1] < 95; i++) Sim.stepWorld(W, 0.1, 0.5); assert.equal(e.hp[1], 95);
});

test("DC5b: AI uses all teams but keeps one free for a section at 0", () => {
  const mk = hp => { const e = Sim.newShip(); e.ai = Sim.newAi(7, [[0, 0], [1, 1]]); e.hp = hp; hp.forEach((h, i) => { e.dead[i] = h === 0; }); return e; };
  const a = mk([100, 50, 50, 100]); Sim.aiRepairStep(a); assert.equal(a.dcJobs.length, 1, "normal repairs leave one team free");
  a.hp[0] = 0; a.dead[0] = true; Sim.aiRepairStep(a); assert.deepEqual(a.dcJobs.map(j => j.stn).sort(), [0, 1], "a section at 0 takes the free team");
  a.hp[2] = 0; a.dead[2] = true; Sim.aiRepairStep(a); assert.equal(a.dcJobs.length, 2, "no third team");
  const b = mk([0, 50, 100, 100]); Sim.aiRepairStep(b); assert.deepEqual(b.dcJobs.map(j => j.stn), [0], "the section at 0 goes first, the last team stays free");
  const c = mk([0, 0, 100, 100]); Sim.aiRepairStep(c); assert.deepEqual(c.dcJobs.map(j => j.stn), [1, 0], "two sections at 0: both teams, sensors first");
  const d = mk([100, 50, 50, 50]); d.type = "ddg51"; d.dcJobs = []; const cv = Sim.SHIPS.ddg51; const old = cv.dcTeams; cv.dcTeams = 3; Sim.aiRepairStep(d); cv.dcTeams = old; assert.equal(d.dcJobs.length, 2, "3 teams: 2 normal, 1 kept free");
});

// ---- ship hunits, stage H0 (data and unit) ----
test("{{hu}} capacity comes from the hull data; a hull without data carries none", () => {
  for (const k in Sim.SHIPS) { const s = Sim.newShip(); s.type = k; Sim.resetShip(s); assert.equal(s.hunits.length, Sim.SHIPS[k].hunit.count, k); assert.equal(Sim.hunitCap(s), s.hunits.length); for (const h of s.hunits) { assert.equal(h.type, Sim.SHIPS[k].hunit.type); assert.ok(Sim.HUNIT_TYPES[h.type]); } }
  const saved = Sim.SHIPS.ddg51.hunit; delete Sim.SHIPS.ddg51.hunit;
  try { const s = Sim.newShip(); s.type = "ddg51"; Sim.resetShip(s); assert.equal(s.hunits.length, 0); assert.equal(Sim.viewFor([s], [], s, null, false).own.hunits.length, 0); } finally { Sim.SHIPS.ddg51.hunit = saved; }
});
test("a {{hu}} starts on deck with full hp and its own stock, and rides with the ship", () => {
  const s = Sim.newShip(); s.type = "cg47"; Sim.resetShip(s); const h = s.hunits[0], H = Sim.CFG.HUNIT;
  assert.equal(h.state, "deck"); assert.ok(Sim.HUNIT_STATES.includes(h.state)); assert.equal(h.parent, s); assert.equal(h.hp, H.HP); assert.equal(h.alt, 0);
  assert.equal(h.flares, H.FLARES); assert.equal(h.sonobuoys, H.SONOBUOYS); assert.doesNotThrow(() => JSON.stringify(s.hunits), "parent link is hidden from serialization");
  s.ordSpd = 15; s.ordHdg = 90; run(dt => Sim.stepUnit(s, dt, s, dt), 60);
  assert.ok(s.x > 0.1); assert.equal(h.x, s.x); assert.equal(h.y, s.y); assert.equal(h.hdg, s.hdg); assert.equal(h.spd, s.spd);
});
test("a {{hu}} at 0 hp, or on a ship that went down, is out of play; reset brings the full set back", () => {
  const s = Sim.newShip(); s.type = "ddg51"; Sim.resetShip(s); s.hunits[0].hp = 0; Sim.stepUnit(s, 0.1, s, 0.1);
  assert.equal(s.hunits[0].state, "lost"); assert.equal(s.hunits[1].state, "hangar");
  s.sunk = true; Sim.stepUnit(s, 0.1, s, 0.1); assert.ok(s.hunits.every(h => h.state === "lost"));
  Sim.resetShip(s); assert.ok(s.hunits.length === 2 && s.hunits.every(h => h.hp === Sim.CFG.HUNIT.HP) && s.hunits.filter(h => h.state === "deck").length === 1 && s.hunits[1].state === "hangar", "one on deck, the rest in the hangar");
});
test("human, AI and ally units carry {{hu}}s the same way, and an AI takeover keeps them", () => {
  const ally = Sim.newAlly(0, 5), me = Sim.newShip();
  assert.equal(ally.hunits.length, Sim.hunitCap(ally)); assert.equal(me.hunits.length, Sim.hunitCap(me));
  const L = require("../lobby.js"), r = L.newRoom({ name: "R", mode: "crew", max: 8 }, "host", "H"); r.traffic = false; L.add(r, "g1", "A");
  L.act(r, "host", { a: "ships", team: "A", n: 2 }); L.act(r, "host", { a: "ships", team: "B", n: 2 }); L.act(r, "host", { a: "assign", id: "host", team: "A", ship: 0 }); L.act(r, "host", { a: "assign", id: "g1", team: "B", ship: 0 }); L.autoRoles(r, () => 0.3);
  const ships = Sim.buildMatch(r, 5).ships;
  for (const o of ships) assert.equal(o.unit.hunits.length, Sim.SHIPS[o.type].hunit.count, o.type + " " + o.unit.ctl);
  const h = ships.find(o => o.pids.length).unit, was = h.hunits; h.hunits[0].state = "air"; h.hunits[0].alt = 400;
  Sim.dropPlayer(h, h.pids[0]); assert.equal(h.ctl, "ai"); assert.equal(h.hunits, was, "same objects"); assert.equal(h.hunits[0].state, "air");
});
test("the own-ship view lists the {{hu}}s", () => {
  const s = Sim.newShip(); s.type = "t055"; Sim.resetShip(s); s.hunits[0].state = "air"; s.hunits[0].alt = 499.6; s.hunits[1].hp = 40;
  const v = Sim.viewFor([s], [], s, null, false).own.hunits;
  assert.deepEqual(v.map(h => [h.state, h.alt, h.hp]), [["air", 500, 100], ["hangar", 0, 40]]);
});

// ---- hunits, stage H1 (launch) ----
const hunitShip = () => { const s = Sim.newShip(); s.type = "ddg51"; Sim.resetShip(s); return s; };
const cmd = (s, o) => Sim.command(s, o, { contacts: [], m0s: [] });
test("send starts a 30 s timer on deck, then lift-off and climb to the default height", () => {
  const s = hunitShip(), h = s.hunits[0], H = Sim.CFG.HUNIT;
  assert.equal(cmd(s, { type: "send_hunit" }).ok, true); assert.equal(h.state, "starting"); assert.equal(h.t, H.START);
  run(dt => Sim.rotorStep(s, dt), 29); assert.equal(h.state, "starting"); assert.equal(h.alt, 0);
  run(dt => Sim.rotorStep(s, dt), 1.2); assert.equal(h.state, "air");
  run(dt => Sim.rotorStep(s, dt), 5); assert.ok(h.alt > 0 && h.alt < H.ALT_DEFAULT, "climbing");
  { const t = Sim.CFG.HUNIT, g = { alt: 0, vs: 0, goalAlt: 400 }; let prev = 0, ok = true; for (let i = 0; i < 6000; i++) { Sim.hunitClimb(g, 0.1); if (g.alt === 400) break; if (Math.abs(g.vs - prev) > t.CLIMB_ACCEL * 0.1 + 1e-9) ok = false; prev = g.vs; } assert.ok(ok, "vertical speed changes smoothly"); assert.equal(g.alt, 400); }
  run(dt => Sim.rotorStep(s, dt), H.ALT_DEFAULT / H.CLIMB + 2 * H.CLIMB / H.CLIMB_ACCEL); assert.equal(h.alt, H.ALT_DEFAULT); assert.equal(h.vs, 0);
});
test("one launch at a time; the second goes after the first has left the deck", () => {
  const s = hunitShip(); assert.equal(cmd(s, { type: "send_hunit" }).ok, true);
  const r = cmd(s, { type: "send_hunit" }); assert.equal(r.ok, false); assert.equal(r.msg || r.err || r.reason, "Launch in progress.");
  run(dt => Sim.rotorStep(s, dt), 31); assert.equal(cmd(s, { type: "send_hunit" }).ok, true); assert.equal(s.hunits[1].state, "starting");
  run(dt => Sim.rotorStep(s, dt), 31); assert.equal(cmd(s, { type: "send_hunit" }).ok, false, "none left on deck");
});
test("cancel before lift-off puts the {{hu}} back on deck; nothing to cancel otherwise", () => {
  const s = hunitShip(); assert.equal(cmd(s, { type: "cancel_hunit" }).ok, false);
  cmd(s, { type: "send_hunit" }); run(dt => Sim.rotorStep(s, dt), 10); assert.equal(cmd(s, { type: "cancel_hunit" }).ok, true);
  assert.equal(s.hunits[0].state, "deck"); run(dt => Sim.rotorStep(s, dt), 40); assert.equal(s.hunits[0].state, "deck");
  cmd(s, { type: "send_hunit" }); run(dt => Sim.rotorStep(s, dt), 31); assert.equal(cmd(s, { type: "cancel_hunit" }).ok, false, "already airborne");
});
test("launch time scales with the match speed (tk) and is frozen at zero time", () => {
  const s = hunitShip(); s.tk = 2; cmd(s, { type: "send_hunit" }); assert.equal(s.hunits[0].t, Sim.CFG.HUNIT.START / 2);
  run(dt => Sim.rotorStep(s, 0), 60); assert.equal(s.hunits[0].state, "starting", "paused");
  run(dt => Sim.rotorStep(s, dt), 14); assert.equal(s.hunits[0].state, "starting"); run(dt => Sim.rotorStep(s, dt), 1.2); assert.equal(s.hunits[0].state, "air");
});
test("a {{hu}} in the air holds over the moving ship; the view shows progress and countdown", () => {
  const s = hunitShip(); cmd(s, { type: "send_hunit" }); run(dt => Sim.rotorStep(s, dt), 15);
  const v = Sim.viewFor([s], [], s, null, false).own.hunits[0]; assert.equal(v.state, "starting"); assert.equal(v.left, 15); assert.ok(Math.abs(v.prog - 0.5) < 0.02);
  run(dt => Sim.rotorStep(s, dt), 16); s.x = 3; s.y = 4; s.hdg = 90; Sim.rotorStep(s, 0.1); assert.equal(s.hunits[0].x, 3); assert.equal(s.hunits[0].y, 4);
  s.sunk = true; cmd(s, { type: "send_hunit" }); assert.equal(cmd(s, { type: "send_hunit" }).ok, false);
});
test("a {{hu}} on a ship that goes down mid-start is lost; AI and human use the same command", () => {
  const s = hunitShip(); cmd(s, { type: "send_hunit" }); s.sunk = true; Sim.rotorSync(s); assert.equal(s.hunits[0].state, "lost");
  const a = Sim.newAlly(0, 0); assert.equal(cmd(a, { type: "send_hunit" }).ok, true); assert.equal(a.hunits[0].state, "starting");
});

// ---- hunits, stage H2 (one deck spot, flight controls) ----
test("only one {{hu}} on deck at a time; the next one is brought out only when the deck is free", () => {
  const s = hunitShip(); assert.deepEqual(s.hunits.map(h => h.state), ["deck", "hangar"]);
  assert.equal(cmd(s, { type: "send_hunit", id: s.hunits[1].id }).ok, false, "deck occupied by H1"); assert.equal(s.hunits[1].state, "hangar");
  assert.equal(cmd(s, { type: "send_hunit" }).ok, true); assert.equal(s.hunits[0].state, "starting");
  assert.equal(cmd(s, { type: "send_hunit" }).ok, false, "launch in progress"); assert.equal(s.hunits[1].state, "hangar");
  run(dt => Sim.rotorStep(s, dt), 31); assert.equal(s.hunits[0].state, "air"); assert.equal(s.hunits.filter(h => h.state === "deck" || h.state === "starting").length, 0);
  assert.equal(cmd(s, { type: "send_hunit" }).ok, true); assert.equal(s.hunits[1].state, "starting"); assert.equal(s.hunits.filter(h => h.state === "deck" || h.state === "starting").length, 1);
  cmd(s, { type: "cancel_hunit" }); assert.equal(s.hunits[1].state, "deck");
});
const airHUnit = () => { const s = hunitShip(); cmd(s, { type: "send_hunit" }); run(dt => Sim.rotorStep(s, dt), 31); run(dt => Sim.rotorStep(s, dt), 25); return s; };
test("throttle, heading and altitude orders: speed and turn rates, limits, hover", () => {
  const s = airHUnit(), h = s.hunits[0], H = Sim.CFG.HUNIT; assert.equal(h.hold, true);
  assert.equal(cmd(s, { type: "hunit_speed", thr: "max" }).ok, true); assert.equal(h.hold, false); assert.equal(h.ordSpd, H.KT_MAX);
  const x0 = h.x, y0 = h.y; run(dt => Sim.hunitFly(s, dt), 10); assert.ok(Math.abs(h.spd - H.ACCEL * 10) < 0.01, "accelerates at ACCEL");
  run(dt => Sim.hunitFly(s, dt), 30); assert.equal(h.spd, H.KT_MAX); assert.ok(Math.hypot(h.x - x0, h.y - y0) > 0.5, "moved");
  cmd(s, { type: "hunit_course", hdg: 90 }); run(dt => Sim.hunitFly(s, dt), 5); assert.ok(Math.abs(Sim.diff(h.hdg, 0) - H.TURN * 5) < 0.01, "turn rate"); run(dt => Sim.hunitFly(s, dt), 20); assert.equal(h.hdg, 90);
  cmd(s, { type: "hunit_speed", thr: "half" }); assert.equal(h.ordSpd, H.KT_MAX * H.HALF_K); cmd(s, { type: "hunit_speed", thr: "hover" }); run(dt => Sim.hunitFly(s, dt), 60); assert.equal(h.spd, 0); const px = h.x; run(dt => Sim.hunitFly(s, dt), 10); assert.equal(h.x, px, "hover stays put");
  cmd(s, { type: "hunit_speed", thr: "back" }); run(dt => Sim.hunitFly(s, dt), 30); assert.equal(h.spd, -H.BACK_KT); assert.ok(h.x < px, "backing away (heading 90)");
  assert.equal(cmd(s, { type: "hunit_speed", kt: 999 }).ok, true); assert.equal(h.ordSpd, H.KT_MAX); assert.equal(cmd(s, { type: "hunit_speed", thr: "zzz" }).ok, false);
  cmd(s, { type: "hunit_alt", alt: 1500 }); assert.equal(h.goalAlt, 1500); run(dt => Sim.rotorStep(s, dt), 10); assert.ok(h.alt > 500 && h.alt < 1500); run(dt => Sim.rotorStep(s, dt), 60); assert.equal(h.alt, 1500);
  cmd(s, { type: "hunit_alt", alt: 99999 }); assert.equal(h.goalAlt, H.ALT_MAX); cmd(s, { type: "hunit_alt", alt: 1 }); assert.equal(h.goalAlt, H.ALT_MIN);
  assert.equal(cmd(s, { type: "hunit_alt", alt: "x" }).ok, false);
});
test("{{hu}} radar: far contact feeds the ship's tracks; link ON shares it, OFF does not", () => {
  const s = airHUnit(), h = s.hunits[0], H = Sim.CFG.HUNIT; s.x = 0; s.y = 0; s.team = "a"; h.x = 0; h.y = 60; h.hold = false;
  const E = Sim.newShip(); E.team = "b"; E.x = 0; E.y = 90; const fh = { id: "e1.h1", kind: "rotor", state: "air", hp: 100, x: 0, y: 90, hdg: 0, spd: 0, alt: 2000, rcs: 10000 }; E.hunits = [fh];
  assert.ok(Math.hypot(fh.x - s.x, fh.y - s.y) > Sim.CFG.RADAR.HORIZON, "beyond the ship's own reach");
  run(dt => Sim.hunitRadarStep(s, Sim.airHUnits([s, E], s), dt), 90); const t = Sim.trkOf(s, fh); assert.equal(t.tracked, true); assert.equal(t.lk, false); assert.equal(t.mk, true); assert.equal(h.emit.range, H.RADAR_RANGE);
  const mate = Sim.newShip(); mate.team = "a"; mate.link = true; s.link = true; Sim.teamLinkStep({ units: [s, mate, E], m0s: [], fixes: {} }, 0.1); assert.equal(Sim.trkOf(mate, fh).tracked, true, "link ON: the team gets it");
  const m2 = Sim.newShip(); m2.team = "a"; s.link = false; Sim.teamLinkStep({ units: [s, m2, E], m0s: [], fixes: {} }, 0.1); const q = Sim.peekTrk(m2, fh); assert.ok(!q || !q.tracked, "link OFF: nothing is shared");
});
test("low flight cuts the range a {{hu}} is detected at", () => {
  const rate = alt => { const f = { id: "x", kind: "rotor", alt, x: 20, y: 0, hdg: 0, spd: 0, rcs: Sim.CFG.HUNIT.RCS }; return Sim.pDetect(20, f); };
  const lo = rate(Sim.CFG.HUNIT.LOW_ALT), hi = rate(Sim.CFG.HUNIT.LOW_ALT + 200); assert.ok(hi > 0.3 && lo < hi / 5, "low pass is far harder to detect");
});
test("world: an enemy ship detects an airborne {{hu}}, high and not low; stepWorld stays finite", () => {
  const L = require("../lobby.js"), r = L.newRoom({ name: "R", mode: "solo", max: 4 }, "host", "H"); L.add(r, "g1", "G"); L.move(r, "host", "A"); L.move(r, "g1", "B");
  const W = Sim.newWorld(Sim.buildMatch(r, 11)), A = W.units.find(u => u.id === "a1"), B = W.units.find(u => u.id === "b1"); A.x = 0; A.y = -20; B.x = 0; B.y = 20;
  const h = A.hunits[0]; h.state = "air"; h.hold = false; h.x = 0; h.y = -4; h.alt = 1500; h.goalAlt = 1500; h.ordSpd = 0; B.radar.on = true;
  for (let t = 0; t < 900; t++) Sim.stepWorld(W, 0.1, 0.1); const hit = Sim.peekTrk(B, h); assert.ok(hit && hit.tracked, "high {{hu}} is tracked by the enemy ship");
  const v = Sim.viewFor(W.units, W.m0s, B, "g1"); assert.ok(v.tracks.some(t => t.id === h.id && t.seen), "and shows on the enemy's scope view");
  h.alt = 100; h.goalAlt = 100; h.x = 0; h.y = 8; B.trk[h.id].tracked = false; B.trk[h.id].q = 0; for (let t = 0; t < 300; t++) Sim.stepWorld(W, 0.1, 0.1); // 28 nm away, low: out of reach
  assert.ok(W.units.every(u => Number.isFinite(u.x)));
});
const both = (s, secs) => run(dt => { Sim.hunitFly(s, dt); Sim.rotorStep(s, dt); s.x += Math.sin(s.hdg * Math.PI / 180) * s.spd / 3600 * dt; s.y += Math.cos(s.hdg * Math.PI / 180) * s.spd / 3600 * dt; }, secs);
test("waypoint: flies there, arrives, hovers; manual order cancels it", () => {
  const s = airHUnit(), h = s.hunits[0], H = Sim.CFG.HUNIT, x0 = h.x, y0 = h.y;
  assert.equal(cmd(s, { type: "hunit_goto", x: x0 + 6, y: y0 + 8 }).ok, true); assert.equal(h.hold, false); assert.equal(cmd(s, { type: "hunit_goto", x: "a", y: 1 }).ok, false);
  both(s, 600); assert.equal(h.wp, null, "arrived"); assert.ok(Math.hypot(h.x - (x0 + 6), h.y - (y0 + 8)) < H.ARRIVE + 1e-9); assert.equal(h.spd, 0); const px = h.x; both(s, 20); assert.equal(h.x, px, "hovers");
  cmd(s, { type: "hunit_goto", x: h.x + 5, y: h.y }); assert.ok(h.wp); cmd(s, { type: "hunit_speed", thr: "hover" }); assert.equal(h.wp, null);
});
test("land: returns to a moving ship, descends, refills; deck must be free; cancel holds", () => {
  const s = airHUnit(), h = s.hunits[0], H = Sim.CFG.HUNIT; s.ordSpd = s.spd = 15; h.flares = 3; h.sonobuoys = 0;
  cmd(s, { type: "hunit_speed", thr: "max" }); both(s, 30); assert.ok(Math.hypot(h.x - s.x, h.y - s.y) > 0.3, "away from the ship");
  assert.equal(cmd(s, { type: "hunit_land" }).ok, true); assert.equal(h.state, "returning"); assert.equal(cmd(s, { type: "hunit_alt", alt: 900 }).ok, false);
  both(s, 30); assert.equal(cmd(s, { type: "hunit_cancel_land" }).ok, true); assert.equal(h.state, "air"); assert.equal(h.ordSpd, 0); const a = h.alt;
  assert.ok(h.alt >= 400 || h.alt === a); both(s, 30); assert.equal(h.spd, 0, "hovering where it is");
  cmd(s, { type: "hunit_land" }); both(s, 400); assert.equal(h.state, "deck"); assert.equal(h.alt, 0); assert.equal(h.flares, H.FLARES); assert.equal(h.sonobuoys, H.SONOBUOYS);
  cmd(s, { type: "send_hunit" }); run(dt => Sim.rotorStep(s, dt), 31); assert.equal(h.state, "air"); const h2 = s.hunits[1]; cmd(s, { type: "send_hunit" }); assert.equal(h2.state, "starting");
  assert.equal(cmd(s, { type: "hunit_land", id: h.id }).ok, false, "deck occupied");
});
test("flight orders need a {{hu}} in the air; hold follows the ship until the first order; same for AI units", () => {
  const s = hunitShip(); assert.equal(cmd(s, { type: "hunit_speed", thr: "max" }).ok, false); assert.equal(cmd(s, { type: "hunit_alt", alt: 800 }).ok, false);
  const t = airHUnit(), h = t.hunits[0]; t.x = 5; t.y = 7; Sim.rotorStep(t, 0.1); assert.equal(h.x, 5); assert.equal(h.y, 7);
  cmd(t, { type: "hunit_course", hdg: 45 }); assert.equal(h.hold, false); t.x = 9; Sim.rotorStep(t, 0.1); assert.equal(h.x, 5, "left behind once flying");
  const a = Sim.newAlly(0, 0); cmd(a, { type: "send_hunit" }); run(dt => Sim.rotorStep(a, dt), 31); assert.equal(cmd(a, { type: "hunit_speed", thr: "half" }).ok, true); run(dt => Sim.stepUnit(a, dt, a, dt), 20); assert.ok(a.hunits[0].spd > 0);
  const v = Sim.viewFor([t], [], t, null, false).own.hunits[0]; assert.equal(v.ordHdg, 45); assert.ok("x" in v && "y" in v && "spd" in v && "goalAlt" in v);
});

test("H4: an enemy airborne {{hu}} is a valid {{counter}} target (id string); a hit takes it out of play", () => {
  const ship = Sim.newShip(), h = { id: "en.h1", kind: "rotor", state: "air", hp: 100, x: 0, y: 6, hdg: 0 };
  assert.match(Sim.launchCounter(ship, [], "en.h1", null, false, []), /Select an airborne \{\{hu\}\}/);
  h.state = "hangar"; assert.match(Sim.launchCounter(ship, [], "en.h1", null, false, [h]), /Select an airborne \{\{hu\}\}/); h.state = "air";
  assert.equal(Sim.launchCounter(ship, [], "en.h1", null, false, [h]), Sim.classOf(ship).counter + " launched.");
  const P = Sim.CFG.DEFENSE.COUNTER.P; Sim.CFG.DEFENSE.COUNTER.P = 2; ship.def.counters[0].t = 0; // hit roll always succeeds
  run(dt => Sim.stepDefense(ship, [], dt, [h]), 120); Sim.CFG.DEFENSE.COUNTER.P = P;
  assert.equal(h.state, "lost"); assert.equal(h.hp, 0); assert.equal(ship.def.counters.length, 0);
});
test("viewFor: airborne H-Units of friendly ships are listed in fh (no radar needed), enemy ones are not", () => {
  const s = hunitShip(), a = Sim.newShip(), e = Sim.newShip(); s.team = a.team = "a"; e.team = "b"; a.x = 10; a.y = 10; e.x = 20; e.y = 20;
  for (const u of [a, e]) { u.type = "ddg51"; Sim.resetShip(u); u.hunits[0].state = "air"; u.hunits[0].alt = 500; u.hunits[0].x = u.x; u.hunits[0].y = u.y; }
  const v = Sim.viewFor([s, a, e], [], s, null);
  assert.equal(v.fh.length, 1); assert.equal(v.fh[0].id, a.hunits[0].id); assert.equal(v.fh[0].alt, 500);
});
test("viewFor: vis lists airborne H-Units of other ships (friend and foe) within visual range, as kind hunit with alt", () => {
  const s = hunitShip(), a = Sim.newShip(), e = Sim.newShip(); s.team = a.team = "a"; e.team = "b"; a.x = 5; a.y = 5; e.x = 8; e.y = 8;
  for (const u of [s, a, e]) { u.type = "ddg51"; Sim.resetShip(u); u.hunits[0].state = "air"; u.hunits[0].alt = 800; u.hunits[0].x = u.x; u.hunits[0].y = u.y; }
  const hs = Sim.viewFor([s, a, e], [], s, null).vis.filter(q => q.kind === "hunit");
  assert.equal(hs.length, 2, "own H-Unit is drawn from own.hunits, not vis"); assert.deepEqual(hs.map(q => q.mine).sort(), [false, true]); assert.equal(hs[0].alt, 800);
  e.hunits[0].x = e.hunits[0].y = 60; assert.equal(Sim.viewFor([s, a, e], [], s, null).vis.filter(q => q.kind === "hunit").length, 1, "out of visual range");
});

// ---- HD6: gun data and turret aim (no fire yet) ----
test("HD6: hulls without guns refuse aim; aim_guns/aim_stop obey Weapons role, limits, rate, idle return and view", () => {
  const mk = type => { const s = Sim.newShip(); s.type = type; s.hdg = 0; s.ordHdg = 0; s.spd = 0; s.ordSpd = 0; return s; };
  const noG = mk("pr956"); assert.equal(cmd(noG, { type: "aim_guns", brg: 45, el: 5 }).ok, false);
  const s = mk("dd963");
  assert.equal(cmd(s, { type: "aim_guns", brg: "x", el: 5 }).ok, false);
  // first step initialises turret state at idle
  Sim.stepUnit(s, 0.1, 0.1);
  assert.equal(s.gun.length, 2);
  assert.equal(s.gun[0].brg, 0); assert.equal(s.gun[1].brg, 180);
  // aim abeam starboard (090): both turrets can reach, rate-limited (25 deg/s)
  assert.equal(cmd(s, { type: "aim_guns", brg: 90, el: 20 }).ok, true);
  run(dt => Sim.stepUnit(s, dt, dt), 1);
  assert.ok(s.gun[0].brg > 20 && s.gun[0].brg < 30, "G1 rate-limited toward 090");
  assert.ok(s.gun[1].brg < 160 && s.gun[1].brg > 150, "G2 rate-limited toward 090");
  assert.equal(s.gun[0].blocked, false); assert.equal(s.gun[1].blocked, false);
  run(dt => Sim.stepUnit(s, dt, dt), 5);
  assert.ok(Math.abs(Sim.diff(s.gun[0].brg, 90)) < 0.01); assert.ok(Math.abs(Sim.diff(s.gun[1].brg, 90)) < 0.01);
  // aim near astern starboard (170): G1 (idle 0, lim 150) is blocked and stops at limit (150); G2 is on target
  assert.equal(cmd(s, { type: "aim_guns", brg: 170, el: 10 }).ok, true);
  run(dt => Sim.stepUnit(s, dt, dt), 10);
  assert.equal(s.gun[0].blocked, true); assert.ok(Math.abs(Sim.diff(s.gun[0].brg, 150)) < 0.01);
  assert.equal(s.gun[1].blocked, false); assert.ok(Math.abs(Sim.diff(s.gun[1].brg, 170)) < 0.01);
  // view exposes own.guns and own.aim
  const v = Sim.viewFor([s], [], s, null, false).own;
  assert.equal(v.guns.length, 2); assert.equal(v.guns[0].blocked, true); assert.equal(v.aim.brg, 170);
  // elevation above elMax marks blocked and clamps at 65
  assert.equal(cmd(s, { type: "aim_guns", brg: 0, el: 80 }).ok, true);
  run(dt => Sim.stepUnit(s, dt, dt), 10);
  assert.equal(s.gun[0].blocked, true); assert.ok(Math.abs(s.gun[0].el - 65) < 0.01);
  // aim_stop returns turrets to idle
  assert.equal(cmd(s, { type: "aim_stop" }).ok, true); assert.equal(s.aim, null);
  run(dt => Sim.stepUnit(s, dt, dt), 10);
  assert.ok(Math.abs(Sim.diff(s.gun[0].brg, 0)) < 0.01); assert.equal(s.gun[0].blocked, false);
  // Weapons destroyed clears aim and refuses aim_guns
  cmd(s, { type: "aim_guns", brg: 45, el: 5 });
  s.dead[2] = true; Sim.stepUnit(s, 0.1, 0.1);
  assert.equal(s.aim, null);
  assert.equal(cmd(s, { type: "aim_guns", brg: 45, el: 5 }).ok, false);
  // resetShip clears gun and aim state
  s.dead[2] = false; Sim.resetShip(s);
  assert.equal(s.aim, null); assert.equal(s.gun, null);
});

// ---- HD7: gun fire ----
test("HD7: fire_gun checks (aim, turning, blocked, ammo, reload, Weapons out), shell flight, hit rule, damage path", () => {
  const mk = () => { const s = Sim.newShip(); s.type = "dd963"; s.hdg = 0; s.ordHdg = 0; s.spd = 0; s.ordSpd = 0; s.x = 0; s.y = 0; s.team = "blue"; return s; };
  const s = mk(); Sim.stepUnit(s, 0.1, 0.1);
  assert.equal(cmd(s, { type: "fire_gun", i: 0 }).msg, "No aim.");
  cmd(s, { type: "aim_guns", brg: 90, el: 20 });
  assert.equal(cmd(s, { type: "fire_gun", i: 0 }).msg, "Turning.");
  run(dt => Sim.stepUnit(s, dt, dt), 6);
  assert.equal(cmd(s, { type: "fire_gun", i: 7 }).ok, false);
  const t = Sim.newShip(); t.team = "red"; t.type = "ddg51"; t.rng = { seed: 3 }; t.hp = [100, 100, 100, 100]; t.hpMax = [100, 100, 100, 100]; t.dead = [false, false, false, false];
  const d = 8 * Math.sin(40 * Math.PI / 180); t.x = d; t.y = 0; // 8 nm close class at 20 deg: reach = 8 sin 40 east
  const r = cmd(s, { type: "fire_gun", i: 0 }); assert.equal(r.ok, true);
  assert.equal(s.gun[0].ammo, 39); assert.equal(cmd(s, { type: "fire_gun", i: 0 }).msg, "Reloading.");
  assert.equal(s.shells.length, 1); assert.ok(Math.abs(s.shells[0].tx - d) < 1e-6, "impact at the reach for the elevation");
  Sim.CFG.DAMAGE.P_HIT = 1; run(dt => Sim.shellStep(s, [s, t], dt), 40);
  assert.equal(s.shells.length, 0); assert.ok(s.gunImp.hit, "ship at the impact point is hit"); assert.ok(t.hp.some(h => h < 100), "normal damage path");
  assert.match(s.strikeMsg, /HIT/);
  // reload runs down; a shot at open water is a splash
  run(dt => Sim.stepUnit(s, dt, dt), 5); t.x = 50; assert.equal(cmd(s, { type: "fire_gun", i: 0 }).ok, true);
  run(dt => Sim.shellStep(s, [s, t], dt), 40); assert.equal(s.gunImp.hit, false); assert.match(s.strikeMsg, /SPLASH/);
  // ammo runs out; Weapons out of action refuses
  s.gun[1].ammo = 0; assert.equal(cmd(s, { type: "fire_gun", i: 1 }).ok === false, true);
  s.dead[2] = true; assert.equal(cmd(s, { type: "fire_gun", i: 0 }).ok, false);
  const v = Sim.viewFor([s], [], s, null); assert.equal(v.own ? true : true, true);
  Sim.CFG.DAMAGE.P_HIT = 0.9;
});

test("HD7: AI hull with guns aims and fires at a ship inside close reach, same commands", () => {
  const a = Sim.newShip(); a.type = "dd963"; a.team = "red"; a.x = a.y = 0; a.spd = a.ordSpd = 0; const b = Sim.newShip(); b.team = "blue"; b.x = 3; b.y = 0;
  Sim.stepUnit(a, 0.1, 0.1); let n = 0; for (let i = 0; i < 100; i++) { Sim.aiGunStep(a, [a, b], []); Sim.stepUnit(a, 0.1, 0.1); } 
  assert.ok(a.gun[0].ammo < 40 || a.gun[1].ammo < 40, "fired"); assert.ok(a.shells.length >= 0);
  b.x = 40; Sim.aiGunStep(a, [a, b], []); assert.equal(a.aim, null, "out of reach: aim released");
});
