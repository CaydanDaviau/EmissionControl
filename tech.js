// Tech tree + per-nation points. Pure and DOM-free (the page injects localStorage). Three hulls per nation: tier 1 is free, tier 2 and 3 are bought with that nation's points, in order.
// Points are earned by the nation of the hull you played (teams may mix nations): kills, hostile identifications, intercepts, wins. Singleplayer counts.
(function (root) {
  const NATIONS = ["US", "RU", "CN"];
  const TREE = { US: ["dd963", "ddg51", "cg47"], RU: ["pr956", "pr11551", "pr1164"], CN: ["t052c", "t052d", "t055"] }; // tier 1 -> 3
  const COST = [0, 150, 400]; // points of the hull's own nation, per tier
  const PAY = { kill: 25, id: 3, icpt: 4, win: 40 }; // per ship sunk / hostile identified / missile defeated; win = once per match
  const KEY = "emcon.tech";
  const nationOf = h => NATIONS.find(n => TREE[n].includes(h)) || null;
  const tierOf = h => { const n = nationOf(h); return n ? TREE[n].indexOf(h) : -1; }; // 0..2, -1 = unknown hull
  const fresh = () => ({ pts: { US: 0, RU: 0, CN: 0 }, own: {} });
  const owned = (s, h) => { const i = tierOf(h); return i === 0 || (i > 0 && !!s.own[h]); };
  function clean(raw) { const s = fresh(); if (!raw || typeof raw !== "object") return s; // saved data is untrusted: whole non-negative points, only real hulls, never a tier without the one before it
    for (const n of NATIONS) { const v = raw.pts && raw.pts[n]; s.pts[n] = Number.isFinite(v) && v > 0 ? Math.floor(v) : 0; if (raw.own) TREE[n].forEach((h, i) => { if (i > 0 && raw.own[h] === true && owned(s, TREE[n][i - 1])) s.own[h] = true; }); }
    return s; }
  function check(s, h) { const n = nationOf(h), i = tierOf(h); if (!n) return { ok: false, msg: "Unknown hull." }; if (owned(s, h)) return { ok: false, msg: "Already unlocked." };
    if (!owned(s, TREE[n][i - 1])) return { ok: false, msg: "Unlock the previous hull first." }; if (s.pts[n] < COST[i]) return { ok: false, msg: "Need " + COST[i] + " " + n + " points (you have " + s.pts[n] + ")." }; return { ok: true, cost: COST[i] }; }
  function unlock(s, h) { const r = check(s, h); if (!r.ok) return r; s.pts[nationOf(h)] -= r.cost; s.own[h] = true; return r; }
  function payout(st, won) { st = st || {}; const n = k => Math.max(0, Math.floor(+st[k]) || 0), c = { kills: n("kills"), ids: n("ids"), icpt: n("icpt") };
    const p = { kills: c.kills * PAY.kill, ids: c.ids * PAY.id, icpt: c.icpt * PAY.icpt, win: won ? PAY.win : 0 }; p.total = p.kills + p.ids + p.icpt + p.win; p.counts = c; return p; }
  function award(s, hull, pts) { const n = nationOf(hull), v = Math.floor(+pts); if (!n || !(v > 0)) return 0; s.pts[n] += v; return v; }
  function load(store) { try { return clean(JSON.parse(store.getItem(KEY) || "null")); } catch (e) { return fresh(); } }
  function save(store, s) { try { store.setItem(KEY, JSON.stringify(s)); return true; } catch (e) { return false; } }
  const api = { NATIONS, TREE, COST, PAY, KEY, nationOf, tierOf, fresh, owned, clean, check, unlock, payout, award, load, save };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Tech = api;
})(typeof self !== "undefined" ? self : this);
