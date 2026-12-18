// Room (pre-match) state: players and teams. Pure and DOM-free; the host owns it and broadcasts {t:"room"} to guests. Teams: "A", "S" (spectators), "B".
(function (root) {
  const SHIP_TYPES = [{ id: "ddg51", name: "US \u00b7 Arleigh Burke (DDG-51)" }, { id: "dd963", name: "US \u00b7 Spruance (DD-963)" }, { id: "cg47", name: "US \u00b7 Ticonderoga (CG-47)" },
    { id: "pr956", name: "RU \u00b7 Sovremenny (Pr. 956)" }, { id: "pr11551", name: "RU \u00b7 Udaloy II (Pr. 1155.1)" }, { id: "pr1164", name: "RU \u00b7 Slava (Pr. 1164)" },
    { id: "t052c", name: "CN \u00b7 Type 052C" }, { id: "t052d", name: "CN \u00b7 Type 052D" }, { id: "t055", name: "CN \u00b7 Type 055" }]; // stats: Sim.SHIPS
  const ROLES = ["BRIDGE", "SENSORS", "WEAPONS", "DEFENSE"]; // = station index 0..3
  const CREW = 4, MAX_SHIPS = 8;
  const mkShip = () => ({ type: SHIP_TYPES[0].id, cap: null, roles: [null, null, null, null], ready: false });
  const SPEEDS = [1, 5]; // game speed (time compression) choices
  const speedOf = v => SPEEDS.includes(v) ? v : 1, nextSpeed = v => SPEEDS[(SPEEDS.indexOf(speedOf(v)) + 1) % SPEEDS.length];
  // goal: "annihilation" (sink every enemy ship) or "key" (team `def` must keep its key ship alive for `mins`; the other team must sink it). key = player id on the defending team, null = random
  // loadout: each hull's slots = the number of missiles the real ship carries. Slots are for missiles only (torpedoes and decoys are fixed: Sim.defaultLoad).
  const S = typeof module !== "undefined" && module.exports ? require("./sim.js") : root.Sim;
  const ITEMS = [{ id: "ssm", name: "SSM", cost: 1 }, { id: "asm", name: "ASM", cost: 1 }, { id: "counter", name: "SAM", cost: 1 }, { id: "lrcounter", name: "LR SAM", cost: 1 }];
  const DECOYS = [{ id: "chaff", name: "Chaff" }, { id: "noise", name: "Noisemakers" }], DECOY_SLOTS = S.CFG.DEFENSE.DECOY_SLOTS, decoyUsed = lo => (lo.chaff || 0) + (lo.noise || 0); // one pool of decoy slots shared by both, apart from the missile slots
  const shipOf = type => S.SHIPS[type] || S.SHIPS.ddg51, budgetOf = type => shipOf(type).ld.reduce((n, v) => n + v, 0);
  const costOf = (it, type) => it.id === "asm" && shipOf(type).asmCost || it.cost; // some hulls pay more for their heavy anti-ship round
  const maxOf = (it, type) => it.id === "asm" && shipOf(type).asmCost ? shipOf(type).ld[1] : budgetOf(type);
  const loadOf = t => { const o = S.defaultLoad(t && t.type); if (t && t.load) for (const i of ITEMS.concat(DECOYS)) if (t.load[i.id] != null) o[i.id] = t.load[i.id]; return o; }, loadCost = (lo, type) => ITEMS.reduce((n, i) => n + costOf(i, type) * (lo[i.id] || 0), 0);
  const MINS = [5, 10, 15, 20, 30];
  const newGoal = g => { g = g || {}; return { type: g.type === "key" ? "key" : "annihilation", def: g.def === "B" ? "B" : "A", mins: MINS.includes(g.mins) ? g.mins : 15, key: typeof g.key === "string" ? g.key : null }; };
  const keyPick = r => r.goal.type === "key" && r.players.some(p => p.id === r.goal.key && p.team === r.goal.def) ? r.goal.key : null; // a pick that left the defending team falls back to random
  const newRoom = (o, hostId, hostName) => { const mode = o.mode === "solo" ? "solo" : "crew";
    return { name: o.name, mode, pvp: o.pvp === "pve" ? "pve" : "pvp", max: o.max || 4, scenario: o.scenario || "default", speed: speedOf(o.speed), traffic: o.traffic !== false, goal: newGoal(o.goal), players: [{ id: hostId, name: hostName, team: "S", ship: null, type: SHIP_TYPES[0].id }], ships: mode === "crew" ? { A: [mkShip()], B: [mkShip()] } : null }; }; // crew mode: ships per side (empty ship = AI)
  const cap = r => r.mode === "solo" ? Math.ceil(r.max / 2) : Infinity; // solo ship: one player per ship, so a team holds at most half the room (5v5 at 10)
  const find = (r, id) => r.players.find(p => p.id === id);
  const crewOf = (r, team, i) => r.players.filter(p => p.team === team && p.ship === i).sort((a, b) => (a.at || 0) - (b.at || 0)); // in the order they were placed (the first one is the default captain)
  function fixShip(r, team, i) { const sh = r.ships && r.ships[team][i]; if (!sh) return; const m = crewOf(r, team, i).map(p => p.id); // keep captain/roles pointing at members
    if (!m.includes(sh.cap)) sh.cap = m[0] || null; sh.roles = sh.roles.map(x => (m.includes(x) ? x : null)); if (!m.length) sh.ready = false; }
  const fixAll = r => { if (r.ships) for (const t of ["A", "B"]) r.ships[t].forEach((_, i) => fixShip(r, t, i)); };
  function add(r, id, name) { if (find(r, id)) return true; if (r.players.length >= r.max) return false; r.players.push({ id, name, team: "S", ship: null, type: SHIP_TYPES[0].id }); return true; }
  const remove = (r, id) => { r.players = r.players.filter(p => p.id !== id); fixAll(r); };
  function move(r, id, to) { const p = find(r, id); if (!p) return { ok: false, msg: "No such player." }; if (!["A", "S", "B"].includes(to)) return { ok: false, msg: "Bad team." };
    if (r.mode === "crew") return { ok: false, msg: "Crew mode: assign players to ships." };
    if (p.team === to) return { ok: true }; if (to !== "S" && r.players.filter(q => q.team === to).length >= cap(r)) return { ok: false, msg: "Team is full." }; p.team = to; return { ok: true }; }
  // roles for the unassigned stations: random, spread so every crew member gets at least one when there are enough stations (called at match start)
  function autoRoles(r, rand) { if (!r.ships) return; for (const t of ["A", "B"]) r.ships[t].forEach((sh, i) => { const m = crewOf(r, t, i).map(p => p.id); if (!m.length) return;
    const cnt = id => sh.roles.filter(x => x === id).length; const free = [0, 1, 2, 3].filter(k => !sh.roles[k]);
    while (free.length) { const k = free.splice(Math.floor(rand() * free.length), 1)[0], low = Math.min(...m.map(cnt)), pool = m.filter(id => cnt(id) === low); sh.roles[k] = pool[Math.floor(rand() * pool.length)]; } }); }
  // act(room, fromId, msg): every room-screen action from the host or a guest; permission rules live here. "host" is the host's id.
  function act(r, from, msg) { const host = from === "host", NO = m => ({ ok: false, msg: m }), OK = { ok: true }, sh = msg && r.ships && r.ships[msg.team] && r.ships[msg.team][msg.ship];
    if (!msg || typeof msg.a !== "string") return NO("Bad action.");
    const capOrHost = () => sh && (host || sh.cap === from);
    switch (msg.a) {
      case "speed": if (!host) return NO("Host only."); if (!SPEEDS.includes(msg.v)) return NO("Bad speed."); r.speed = msg.v; return OK;
      case "traffic": if (!host) return NO("Host only."); r.traffic = !!msg.v; return OK;
      case "goal": if (!host) return NO("Host only."); r.goal = newGoal({ ...r.goal, ...msg.goal }); return OK;
      case "load": { const it = ITEMS.concat(DECOYS).find(x => x.id === msg.item), isDec = DECOYS.includes(it); if (!it) return NO("Unknown item."); let tgt;
        if (sh) { if (!capOrHost()) return NO("Captain only."); tgt = sh; } else { const p = r.mode === "solo" && find(r, msg.id); if (!p) return NO("Not available."); if (!host && from !== p.id) return NO("Only your own ship."); tgt = p; }
        const lo = loadOf(tgt), bud = budgetOf(tgt.type); lo[it.id] = Math.max(0, Math.min(isDec ? DECOY_SLOTS : maxOf(it, tgt.type), Math.round(+msg.n) || 0)); if (isDec ? decoyUsed(lo) > DECOY_SLOTS : loadCost(lo, tgt.type) > bud) return NO(isDec ? "Not enough decoy slots (" + DECOY_SLOTS + ")." : "Not enough slots (" + bud + ")."); tgt.load = lo; if (sh) sh.ready = false; return OK; }
      case "move": if (!host) return NO("Host only."); return move(r, msg.id, msg.to);
      case "ships": { if (!host) return NO("Host only."); if (r.mode !== "crew" || !r.ships[msg.team]) return NO("Not available."); const n = Math.max(1, Math.min(MAX_SHIPS, Math.round(+msg.n) || 1)), L = r.ships[msg.team];
        while (L.length < n) L.push(mkShip()); if (L.length > n) { L.length = n; for (const p of r.players) if (p.team === msg.team && p.ship >= n) { p.team = "S"; p.ship = null; } } fixAll(r); return OK; }
      case "assign": { if (!host) return NO("Host only."); const p = find(r, msg.id); if (!p) return NO("No such player."); if (r.mode !== "crew") return NO("Not available.");
        if (msg.team === "S") { p.team = "S"; p.ship = null; fixAll(r); return OK; }
        if (!sh) return NO("No such ship."); if (p.team === msg.team && p.ship === msg.ship) return OK; if (crewOf(r, msg.team, msg.ship).length >= CREW) return NO("Ship is full.");
        p.team = msg.team; p.ship = msg.ship; p.at = r.seq = (r.seq || 0) + 1; fixAll(r); return OK; }
      case "captain": { if (!host) return NO("Host only."); if (!sh) return NO("No such ship."); if (!crewOf(r, msg.team, msg.ship).some(p => p.id === msg.id)) return NO("Not on that ship."); sh.cap = msg.id; return OK; }
      case "type": { if (!capOrHost()) return NO("Captain only."); if (!SHIP_TYPES.some(t => t.id === msg.type)) return NO("Unknown ship."); if (sh.type !== msg.type) delete sh.load; sh.type = msg.type; sh.picked = true; sh.ready = false; return OK; }
      case "role": { if (!capOrHost()) return NO("Captain only."); if (!(msg.stn >= 0 && msg.stn < 4)) return NO("Bad station."); if (msg.id !== null && !crewOf(r, msg.team, msg.ship).some(p => p.id === msg.id)) return NO("Not on that ship."); sh.roles[msg.stn] = msg.id; sh.ready = false; return OK; }
      case "ptype": { if (r.mode !== "solo") return NO("Not available."); const p = find(r, msg.id); if (!p) return NO("No such player."); if (!host && from !== p.id) return NO("Only your own ship."); if (!SHIP_TYPES.some(t => t.id === msg.type)) return NO("Unknown ship."); if (p.type !== msg.type) delete p.load; p.type = msg.type; return OK; }
      case "ready": { if (!sh || sh.cap !== from) return NO("Captain only."); if (msg.on && !crewOf(r, msg.team, msg.ship).length) return NO("Empty ship."); sh.ready = !!msg.on; return OK; }
    }
    return NO("Unknown action.");
  }
  // ---- start countdown (the host drives the 1 s ticks): r.count = seconds left or null, r.note = why it was cancelled ----
  const COUNT = 5;
  const waiting = r => r.ships ? ["A", "B"].reduce((n, t) => n + r.ships[t].filter((sh, i) => crewOf(r, t, i).length && !sh.ready).length, 0) : 0; // crewed ships not ready yet (host can force)
  function startCount(r) { if (!r.players.some(p => p.team === "A" || p.team === "B")) return { ok: false, msg: "Put at least one player on a team." }; r.count = COUNT; r.note = ""; return { ok: true }; }
  const cancelCount = (r, why) => { if (r.count == null) return false; r.count = null; r.note = "Start cancelled: " + why; return true; };
  const tickCount = r => { if (r.count == null) return false; if (--r.count > 0) return false; r.count = null; return true; }; // true = start the match now
  const unready = r => { if (r.ships) for (const t of ["A", "B"]) r.ships[t].forEach(s => { s.ready = false; }); r.note = ""; };
  const view = (r, you) => ({ count: r.count == null ? null : r.count, note: r.note || "", waiting: waiting(r),  name: r.name, speed: r.speed, traffic: r.traffic, goal: { ...r.goal, key: keyPick(r) }, mode: r.mode, pvp: r.pvp, max: r.max, scenario: r.scenario, you, players: r.players.map(p => ({ id: p.id, name: p.name, team: p.team, ship: p.ship, at: p.at || 0, type: p.type || SHIP_TYPES[0].id, load: loadOf(p) })), ships: r.ships ? { A: r.ships.A.map(s => ({ ...s, roles: s.roles.slice(), load: loadOf(s) })), B: r.ships.B.map(s => ({ ...s, roles: s.roles.slice(), load: loadOf(s) })) } : null });
  const api = { ITEMS, DECOYS, DECOY_SLOTS, decoyUsed, costOf, budgetOf, maxOf, loadOf, loadCost, MINS, newGoal, keyPick, SPEEDS, speedOf, nextSpeed, newRoom, cap, add, remove, move, view, find, act, autoRoles, crewOf, COUNT, waiting, startCount, cancelCount, tickCount, unready, SHIP_TYPES, ROLES, CREW, MAX_SHIPS };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Lobby = api;
})(typeof self !== "undefined" ? self : this);
