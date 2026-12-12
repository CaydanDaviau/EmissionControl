// Tech tree + per-nation points. Pure and DOM-free (the page injects localStorage). Three hulls per nation: tier 1 is free, tier 2 and 3 are bought with that nation's points, in order.
// Points are earned by the nation of the hull you played (teams may mix nations): kills, hostile identifications, intercepts, wins. Singleplayer counts.
(function (root) {
  const NATIONS = ["US", "RU", "CN"];
  const TREE = { US: ["dd963", "ddg51", "cg47"], RU: ["pr956", "pr11551", "pr1164"], CN: ["t052c", "t052d", "t055"] }; // tier 1 -> 3
  const COST = [0, 150, 400]; // points of the hull's own nation, per tier
  const PAY = { kill: 25, id: 3, icpt: 4, win: 40 }; // per ship sunk / hostile identified / missile defeated; win = once per match
  // side-view silhouettes (bow to the right, viewBox 0 0 200 40, waterline y=38), drawn after each real class: low flat Spruance, boxy Burke, twin-stack Ticonderoga with fore/aft masts, high-bowed Sovremenny, hangar-heavy Udaloy, Slava with angled tubes and tower mast, slab-sided Type 052C/D, big integrated-mast Type 055
  const SIL = {
    dd963: "M3 31H138L168 29L198 22L190 38H9ZM22 31V22H52V31ZM62 31V21H122V31ZM70 21V13H82V21ZM92 21V12H104V21ZM110 21V8H113V21ZM112 21V17H130V21ZM148 30V25H156V30ZM156 27H168V28.5H156ZM138 30V26H146V30Z",
    ddg51: "M3 31H138L168 29L198 22L190 38H9ZM18 31V24H48V31ZM54 31V22H64V31ZM70 31V21L78 17H128L134 21V31ZM104 17V5H107V17ZM98 10H113V12H98ZM150 30V26H158V30ZM158 27.5H170V29H158Z",
    cg47: "M3 31H138L168 29L198 22L190 38H9ZM12 31V25H30V31ZM50 31V20H60V31ZM64 31V20L72 16H130L136 20V31ZM80 16V8H83V16ZM112 16V4H115V16ZM150 30V26H158V30ZM158 27.5H170V29H158ZM34 30V26H44V30ZM24 27.5H34V29H24Z",
    pr956: "M3 31H120L150 26L198 16L190 38H9ZM104 30V16H138L144 26V30ZM122 16V3H125V16ZM114 8H134V10H114ZM70 31V14H82V31ZM88 31V12H100V31ZM30 31V22H62V31ZM152 25V21H160V25ZM160 22.5H172V24H160Z",
    pr11551: "M3 31H150L170 29L198 21L190 38H9ZM12 31V20H66V31ZM84 31V18H140V31ZM110 18V4H113V18ZM72 31V14H84V31ZM122 18V10H132V18ZM152 30V25H162V30ZM162 26.5H174V28H162Z",
    pr1164: "M3 32H146L172 29L198 20L190 38H9ZM76 32V16H132V32ZM100 16V2H106V16ZM92 6H114V8H92ZM138 32L152 18L156 20L142 32ZM146 32L160 18L164 20L150 32ZM44 32L56 18L60 20L48 32ZM36 32L48 18L52 20L40 32ZM64 32V12H76V32ZM158 28V24H165V28Z",
    t052c: "M3 31H140L168 29L198 21L190 38H9ZM18 31V22H58V31ZM56 31V20H64V31ZM66 31V16L74 12H122L130 18V31ZM98 12V3H101V12ZM78 15H92V24H78ZM148 30V26H156V30ZM156 27.5H166V29H156Z",
    t052d: "M3 31H140L168 29L198 21L190 38H9ZM14 31V21H54V31ZM54 31V20H62V31ZM62 31V14L72 10H128L136 16V31ZM100 10V1H104V10ZM94 4H110V6H94ZM148 30V26H156V30ZM156 27.5H166V29H156Z",
    t055: "M3 32H144L172 30L198 21L190 38H9ZM30 32V20H70V32ZM80 32V14L90 8H134L142 14V32ZM104 8V0H116V8ZM150 30V26H160V30ZM160 27.5H172V29H160Z" };
  const silhouette = id => SIL[id] ? '<svg viewBox="0 0 200 40" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path fill-rule="nonzero" d="' + SIL[id] + '"/></svg>' : "";
  // shown in the tech tree pop-up. year = lead ship commissioned
  const INFO = {
    dd963: { year: 1975, text: "Large anti-submarine destroyer with a quiet gas-turbine hull. Later ships gained a vertical launcher for long-range strike." },
    ddg51: { year: 1991, text: "Aegis destroyer built around a phased-array radar, the backbone of the US surface fleet." },
    cg47: { year: 1983, text: "The first Aegis cruiser: a Spruance hull carrying a phased-array radar, made to command a group's air defense." },
    pr956: { year: 1980, text: "Soviet surface-strike destroyer with supersonic anti-ship missiles, meant to work alongside the Udaloy." },
    pr11551: { year: 1999, text: "A single improved Udaloy (Admiral Chabanenko), adding anti-ship missiles to the anti-submarine design." },
    pr1164: { year: 1982, text: "Soviet missile cruiser with large angled launch tubes, built to strike carrier groups." },
    t052c: { year: 2004, text: "China's first destroyer with fixed phased-array radar and vertically launched long-range air defense." },
    t052d: { year: 2014, text: "Refined 052C with a flat-panel radar and universal launch cells, built in large numbers." },
    t055: { year: 2020, text: "Very large destroyer, often rated a cruiser, with an integrated mast and 112 launch cells." } };
  // tech tree rows; anything not listed is a destroyer
  const CLASSES = ["Destroyer", "Cruiser"], classNameOf = id => ["cg47", "pr1164", "t055"].includes(id) ? "Cruiser" : "Destroyer";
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
  const api = { NATIONS, TREE, COST, PAY, KEY, nationOf, tierOf, fresh, owned, clean, check, unlock, payout, award, load, save, SIL, silhouette, INFO, CLASSES, classNameOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Tech = api;
})(typeof self !== "undefined" ? self : this);
