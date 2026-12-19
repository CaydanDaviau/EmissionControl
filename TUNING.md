# Tuning guide

Values you can change by hand. Everything in `sim.js` lives in the `CFG` object at the top (`Sim.CFG`). Units: nm, kt, seconds, degrees. "real s" = real time (not scaled by the Time button); "sim s" = scaled by the Time button.

## Movement (`sim.js`, `CFG`)
| Key | Value | Meaning |
|---|---|---|
| `FLANK` | 30 kt | top speed |
| `CRUISE` | 15 kt | formation/patrol speed |
| `REVERSE` | -8 kt | astern speed |
| `ACCEL` | 0.5 kt/sim s | acceleration |
| `TURN` | 3 deg/sim s | turn rate at full steering speed |
| `TURN_FULL_AT` | 8 kt | speed for 100% turn rate |
| `TURN_MIN` | 0.2 | fraction of turn rate when slow/stopped |
| `MSL_WARP` | 5 | game speed cap for m0s and COUNTERs in flight (multiplayer split clock only; single player has no cap) |
| `TURN_WARP` | 2 | game speed cap for ship turn rate (multiplayer split clock only) |
| `ROOM_TIMER_X` | `{5: 2}` | multiplayer room speed -> reload and salvo-delay durations are divided by this (5x room: half as long); set on each unit as `tk` at match start |
| `ALLY.OFFSET` | 15 nm | ally escort slot abeam (starboard) |
| `REPAIR.TIME` / `TIME_ZERO` / `GAIN` | 180 s / 300 s / 35 % | one repair; a section at 0 takes `TIME_ZERO` (also restarts at that time if hit down to 0 while repaired); gain in % of hpMax |
| `DEGRADED.BRIDGE` | 0.15 | acceleration and top speed lost after a repaired bridge |
| `DEGRADED.SENSORS` | 0.25 | radar range lost |
| `DEGRADED.AMMO` | 0.5 | share of every weapon slot lost, once, when weapons return |
| `DEGRADED.RELOAD_X` | 2 | COUNTER, LR COUNTER, chaff, noisemaker reload multiplier |
| `DAMAGE.DRIFT_DECEL` | 1 kt/s | destroyed ship, or ship with bridge out, slows down |

## Sensors (`sim.js`, `CFG`)
| Key | Value | Meaning |
|---|---|---|
| `RADAR.RANGE` | 70 nm | radar range (ours; enemy uses `emit.range`, set in `index.html`) |
| `RADAR.HORIZON` | 32 nm | hard detection cap for radar |
| `RADAR.PERIOD` | 4 s | sweep period |
| `RADAR.RCS_REF` | 10000 m2 | reference RCS (normal ship) |
| `RADAR.Q_HIT` / `Q_MISS` / `Q_DROP` | 0.35 / 0.08 / 0.10 | track quality gain on hit, loss on miss, drop threshold |
| `RADAR.H_ANT` | 100 ft | unused |
| `ESM.RANGE_FACTOR` | 2 | ESM range = this x emitter radar range |
| `ESM.DUCT` | 1.3 | ESM cap = `RADAR.HORIZON` x this (~41.6 nm) |
| `ESM.SIGMA` | 10 deg | bearing error (drives FIX accuracy) |
| `ESM.INTERVAL` | 2 s | ESM roll interval |
| `ESM.HOLD` | 15 s | how long a bearing is kept |
| `ESM.H_ANT` | 100 ft | unused |
| `IDENTIFY.TIME` | 20 s | identify time at `D_REF` for a normal ship |
| `IDENTIFY.D_REF` | 10 nm | reference distance |
| `IDENTIFY.MIN` / `MAX` | 5 / 90 s | clamp |
| `LINK.EMIT` | 25 nm | how far LINK emission can be heard |
| `FIX.LIFE` | 5 s | ESM fix marker lifetime |
| `FIX.FRESH` | 2.5 s | max age of the bearings used |
| `FIX.MIN_SIN` | 0.05 | min crossing angle (sine); lower = accepts shallow crossings |
| `FIX.MAXR` | 120 nm | max fix distance |

## Weapons and damage (`sim.js`, `CFG`)
| Key | Value | Meaning |
|---|---|---|
| `WEAPON.COUNTDOWN` | 5 s | launch countdown (real s) |
| `WEAPON.ARRIVE` | 0.5 nm | arrival radius |
| `WEAPON.SEEKER` | 5 nm | unused (per-weapon `seeker` replaced it) |
| `WEAPONS.m1` | range 70, speed 408, turn 10, seeker 5 | M1 |
| `WEAPONS.h1` | range 150, speed 602, turn 8, seeker 10 | H1 |
| `DAMAGE.P_HIT` | 0.9 | hit chance on arrival |
| `WEAPONS.m1.hp` | 100 | damage value, split at random over the 4 sections |
| `WEAPONS.h1.hp` | 200 | same |
| `WEAPONS.tor.hp`, `WEAPONS.rt.hp` | 200 | same |
| `SHIPS.<id>.hpMax` | 100 (default) | hit points per section; 100 = 1 HP per % |
| `DAMAGE.DEBUG_DIST` | 20 nm | debug m0 start distance |

## Ships (`sim.js`, `SHIPS`)
Display names (radar, jammer, weapons, defense) live in `shipnames.js` and are merged into `SHIPS` at load.
`kt` = top speed, `tubes` = torpedo tubes, `ld` = default m0s. The sum of `ld` is the hull's m0 slots (m0s only, one slot each; `h1Cost` hulls pay more). Torpedoes (one per tube), are fixed and take no slots; chaff and noisemakers come from their own pool (`DECOY_SLOTS`). Rocket torpedoes (`rt`, generic display names RT-A / RT-B / RT-C in `sim.js`, replaced by the real names in `shipnames.js`) are fixed too: `WEAPON.RT.AMMO` (8) on hulls that have an `rt` field; `rtRange` overrides the weapon range per hull (`pr11551`: 27 nm, default 12). `WEAPON.RT.SHORT` (3 nm) = how far short of the aim point or track the carrier splashes; from there it is a normal `tor`.

| Hull | kt | M1 | H1 | COUNTER | LR COUNTER | total |
|---|---|---|---|---|---|---|
| Spruance | 32.5 | 8 | 45 | 24 | 0 | 77 |
| Arleigh Burke | 31 | 8 | 16 | 58 | 16 | 98 |
| Ticonderoga | 32.5 | 8 | 26 | 72 | 24 | 130 |
| Sovremenny | 32.7 | 8 | 0 | 48 | 0 | 56 |
| Udaloy II | 29 | 8 | 0 | 64 | 0 | 72 |
| Slava | 32 | 0 | 16 | 40 | 64 | 120 |
| Type 052C | 29 | 0 | 8 | 0 | 48 | 56 |
| Type 052D | 30 | 0 | 16 | 16 | 32 | 64 |
| Type 055 | 30 | 0 | 24 | 24 | 64 | 112 |

## Defense (`sim.js`, `CFG.DEFENSE`, same numbers for player, enemy and ally)
| Key | Value | Meaning |
|---|---|---|
| `DECOY_SLOTS` | 30 | one pool for chaff + noisemakers, apart from the m0 slots; picked on the loadout page |
| `CHAFF.P` | 0.8 | chance per m0 per use (rolled once) |
| `CHAFF.AMMO` | 20 | default chaff pick |
| `CHAFF.CD` | 120 s | reload (one value at every game speed) |
| `CHAFF.RANGE` | 4 nm | only m0s this close are affected |
| `NOISE.P` | 0.8 | chance per torpedo per use (rolled once) |
| `NOISE.AMMO` | 10 | default noisemaker pick |
| `NOISE.CD` | 300 s | reload; own timer |
| `NOISE.RANGE` | 2 nm | only torpedoes this close are affected |
| `C1.RANGE` | 1 nm | engagement range |
| `C1.P` | 0.4 | chance per m0, rolled once (one target at a time) |
| `COUNTER.RANGE` | 25 nm | launch range |
| `COUNTER.P` | 0.5 | chance per round |
| `COUNTER.AMMO` | 16 | COUNTERs |
| `COUNTER.SPEED` | 2000 kt | flight speed |
| `COUNTER.RELOAD` | 22 s | fallback; each hull sets `counterReload` / `lrReload` in `SHIPS`: destroyers 7 / 12 s, cruisers 5.5 / 9.5 s, pr1164 6.5 / 11 s |
| `MISS_TIME` | 10 s | how long a failed round flies on (grey) |
| `ECM.RANGE` | 20 nm | jams m0s inside this |
| `ECM.P` | 0.06 per real s | jam chance per m0 |
| `ECM.EMIT` | 40 nm | enemy ESM hears our ECM at this emitter range |
| `X_TIME` | 10 s | how long a destroyed m0's X stays |
| `STRAY` | 60 nm | diverted or jammed m0 removed beyond this |

Rules (not numbers): chaff acts on m0s only and noisemakers on torpedoes only (the other kind gives "Invalid target" and nothing is used); a diverted torpedo flies straight until its fuel is out; ECM and C1 act on M1s and H1s, for AI and players alike; COUNTERs go at H1s first, then M1s.

## Enemy and ally AI (`sim.js`, `CFG.AI`)
| Key | Value | Meaning |
|---|---|---|
| `DUTY_PERIOD` | 60 s | radar cycle length |
| `DUTY_ON` | 20 s | radar on per cycle |
| `SWEEP` | 4 s | detection roll interval while radar on |
| `SHIP_RCS` | 10000 | RCS the AI assumes for ships |
| `COAST` | 0.02 q/s | track decay while its radar is silent |
| `TURN` | 3 deg/s | AI turn rate |
| `WP_NM` | 1 nm | waypoint switch radius |
| `FIRE_Q` | 0.5 | min track quality to fire |
| `FIRE_CD` | 30 s | seconds between launches |
| `SALVO_P` | 0.35 | chance a shot at a solid track is a salvo (never at a FIX); the weapon mix also includes `rt` on fitted hulls |
| `SALVO_MIN` / `SALVO_MAX` | 2 / 4 | salvo size range (capped by loaded ammo and `salvoCap`) |

AI radar rule: a track shot needs the AI's radar on (it is duty-cycled) and SENSORS alive; otherwise only aim-point shots at a FIX. A shot that reaches its last known position without finding the ship searches the weapon's cone ahead (same as aim-point shots).
| `FIX_CD` | 180 s | one probing shot at an ESM fix per this time |
| `HOLD` | 0.8 | keeps us at this x its radar range (56 nm at range 70) |
| `BAND` | 4 nm | +/- band around the hold distance |
| `GIVE_UP` | 180 s | no track for this long, back to patrol |
| `INV_HOLD` | 60 s | keeps investigating after the ESM bearing stops |
| `REACT_MIN` / `REACT_MAX` | 2 / 5 s | defense reaction delay |
| `SHIP_H`, `H_ANT` | 60 / 100 ft | unused |

## Hardcoded in `index.html`
| Where | Value | Meaning |
|---|---|---|
| `const EDGE` | 40 nm | enemy 1 spawn distance (due north) |
| `contacts = [mkEnemy(...)]` | enemy 2 at 070 deg, 38 nm | spawns; `mkEnemy(id, brg, R, aiSeed, seed)` |
| `mkEnemy` | `emit {name, range 70}`, speed 15 | enemy radar name/range, start speed |
| `mkEnemy` waypoints | +-10 east, +2..+14 north of spawn | patrol box |
| `Sim.newAlly(15,0)` and reset | 15, 0 | ally start position (two places, incl. debug reset) |
| `const RANGES` | 5,10,20,40,70,100,150,200,300 | scope range steps |
| `const TS` | 1, 5, 20 | Time button steps |
| `bannerT = 8` | 8 s | hit/strike banner duration |
| `setTimeout(...,400)` / `setInterval(fn,60)` | 400 / 60 ms | heading arrow hold-repeat |
| `LAT0`, `LON0` | 41 deg 11.295 N, 21 deg 26.496 E | start position |

Seeds (`aiSeed`, `seed`, `newEsm(20261113)`) are in the same `mkEnemy`/`contacts` lines: change them to get different dice.

## Points and tech tree (`tech.js`)
Points are saved per nation on the device (`localStorage` key `emcon.tech`) and paid on the end screen to the nation of the hull played. Stats are counted in `sim.js` (`bump`): ships sunk by your m0s, hostiles you identified, m0s defeated by COUNTER / C1 / chaff / ECM.
| Key | Value | Meaning |
|---|---|---|
| `PAY.kill` | 25 | per enemy ship sunk by your m0 |
| `PAY.id` | 3 | per hostile identified (once per track) |
| `PAY.icpt` | 4 | per incoming m0 defeated |
| `PAY.win` | 40 | match win (not for a draw or loss) |
| `COST` | 0 / 150 / 400 | tier 1 free, tier 2, tier 3 (that nation's points, in order) |
| `TREE` | US dd963 > ddg51 > cg47, RU pr956 > pr11551 > pr1164, CN t052c > t052d > t055 | unlock order |

Locks apply to the ship pickers (singleplayer and room); AI ships and room defaults are not locked. The menu button `DEBUG: +500 POINTS EACH` grants points for testing.

## Neutral traffic (`sim.js`, `TRAFFIC`)
| Key | Value | Meaning |
|---|---|---|
| `CARGO` | 6 | cargo ships per match |
| `KT` | 10-18 kt | cruise speed |
| `HALF` / `MIN_HALF` | 40 / 12 nm | half length of a lane |
| `AREA` | 30 nm | lane centres around the battle area |
| `RADAR` | 12 nm | navigation radar (ESM hears it at about 2x) |
| `RIGS` / `HUNITS` | 2 / 2 | oil rigs and work hunits |
| `HUNIT_KT` | 80-140 kt | hunit cruise |
| `HUNIT_EDGE` | 70 nm | how far out they fly |
| `HOVER` | 60-180 sim s | hover over a rig |

`CFG.AIR_KT` = 40: a track faster than this shows the hunit symbol.

Points: `PAY.civ` in `tech.js` = 25 lost per cargo ship sunk (from that match's earnings only). Stationary identify: `IDENTIFY.STILL` = 1.5.

## Sonar (`sim.js`, `SONAR`)
| Key | Value | Meaning |
|---|---|---|
| `PASSIVE` | 2 / 7 / 14 nm | hearing range on a target stopped / 15 kt / 30 kt |
| `TORP` / `A_TORP` | 6 / 3 nm | torpedo, passive / active |
| `ACTIVE` | 6 nm | active range, `ARC` 120 deg ahead, every `PING` 6 s |
| `HEARD` | 2 | ping heard at this x its range |
| `SELF_KT` / `SELF_MIN` | 8 kt / 0.3 | own noise: hearing drops above `SELF_KT`, to `SELF_MIN` at flank |
| `HULL` | per hull | n = noise, p = passive, a = active |

AI sonar and hiding: `CFG.AISONAR` (real s unless noted).
| Key | Value | Meaning |
|---|---|---|
| `LISTEN_LEN` / `LISTEN_EVERY` | 40 / 150 | patrol: slows to 8 kt to listen |
| `INV_LEN` / `INV_EVERY` | 20 / 60 | same while investigating |
| `INV_LV` / `LOUD` | 0.4 / 0.6 | contact strength to go and look / to ping |
| `PING_ON` / `PING_OFF` | 30 / 60 | active sonar burst, then rest |
| `HIDE_GAP` / `HIDE_LEN` | 240 / 150 | a hiding trick every 1-2 x GAP, lasting LEN (radar off) |
| `ROCK_NM` / `ROCK_AT` | 12 / 0.4 nm | rock search range / stops this close |
| `CARGO_KT` | 11 to 17 | speed while posing as cargo |

## Salvo (CFG.WEAPON.SALVO)
Delay 60 s, 1 s between launches, hulls with `salvoCap` (pr1164: 8) max per salvo, fan 12° per m0 (max 45°) for the first 6 nm.

## Ship hunits (`sim.js`, `CFG.HUNIT`, `SHIPS[hull].hunit`)
Each hull lists its hunit type id and count (`SHIPS[hull].hunit = { type, count }`); a hull without it carries none. Altitudes in ft, rates in ft/s.
| Key | Value | Meaning |
|---|---|---|
| `START` | 30 s | Send to lift-off (game time, scales with match speed) |
| `ALT_DEFAULT` / `ALT_MAX` / `ALT_MIN` | 500 / 3000 / 50 ft | height after lift-off / ceiling / lowest ordered height |
| `CLIMB` | 25 ft/s | climb and descent rate |
| `KT_MAX` / `ACCEL` / `TURN` | 130 kt / 5 kt/s / 6 deg/s | speed limit, acceleration, turn rate |
| `HALF_K` / `BACK_KT` | 0.5 / 20 kt | 1/2 throttle = `KT_MAX` x K; BACK speed (flies backwards) |
| `HP` | 100 | hunit hit points (out of play at 0) |
| `RADAR_RANGE` / `RCS` | 40 nm / 3000 | own radar range, detectable size |
| `LOW_ALT` / `LOW_DETECT_K` | 300 ft / 0.25 | at or below this height the detection range is multiplied by K |
| `ECM_RANGE` / `ECM_MIN_ALT` | 20 nm / 500 ft | ECM reach, lowest height where it works |
| `FLARES` | 30 | flare count per hunit |
| `SONOBUOYS` / `SONOBUOY_BATTERY` | 3 / 300 s | count per hunit, base battery |

Launch (H1): `START` is divided by the unit's timer factor `tk` like repairs, and does not run while the game is paused. Send is a captain command (`send_hunit`, `cancel_hunit`), the same for human and AI units.

One deck spot (H2): only one hunit is on deck (`deck` / `starting`) at a time; the others wait in the hangar and are brought out by Send when the deck is free ("Deck occupied." otherwise). Flight (H2): commands `hunit_speed` (`thr`: max / half / hover / back, or `kt`), `hunit_course`, `hunit_alt`, same for human and AI. The first speed or course order ends the hold over the ship; after that the hunit flies on its own (hover stays where it is). Flight runs on the motion clock (`stepUnit`), climb on the timer clock.

## Guns (`sim.js`, `SHIPS[hull].guns`, HD6)
Only hulls with separated turret meshes list `guns` (currently `dd963`; `ddg51` and `cg47` have none yet). Array order matches the 3D model's turret order. Degrees and deg/s.
| Key | `dd963` (G1 bow / G2 stern) | Meaning |
|---|---|---|
| `cls` | `"close"` / `"close"` | range class (`"close"` or `"long"`) |
| `idle` | `0` / `180` deg | resting bearing relative to bow (0 = ahead, 180 = astern) |
| `lim` | `150` / `150` deg | half-arc either side of `idle` (outside = blocked by own ship) |
| `rate` | `25` / `25` deg/s | traverse and elevation rate |
| `elMin` / `elMax` | `-10` / `65` deg | elevation limits |
| `elIdle` | `7` / `7` deg | resting elevation |

Aim state (`u.aim = { brg, el }`, true bearing) and turret state (`u.gun[] = { brg, want, el, blocked }`) are updated in `stepUnit` and sent in `viewFor` (`own.aim`, `own.guns`). Commands `aim_guns` and `aim_stop` belong to WEAPONS (index 2); destroying WEAPONS clears `u.aim` and returns turrets to idle.

### Gun fire (HD7, `CFG.GUNS`)
| Key | Value | Meaning |
|---|---|---|
| `RANGE.close` / `RANGE.long` | `8` / `20` nm | ground range at 45 deg; reach = RANGE x sin(2 x elevation) |
| `SPEED` | `0.4` nm/s | shell speed (game time) |
| `RELOAD` | `4` s | per turret |
| `HIT_R` | `0.06` nm | other-team ship within this of the impact point is rolled (`DAMAGE.P_HIT`) |
| `ALIGN` | `2` deg | turret must be this close to the aim to fire |
| `HP` | `12` | damage points per hit (split over the 4 sections as for any hit) |
| `guns[].ammo` | `40` | rounds per turret (in `SHIPS`) |
Command `fire_gun` (`i` = turret index, Weapons role). Refusals: No aim, Blocked, No ammo, Reloading, Turning, Aim above the horizon, Weapons out of action. AI ships with `guns` aim at the nearest other-team ship inside close reach and fire the close turrets (`aiGunStep`).

## Thermal scope (`SHIPS[hull].thermal`, generation 1 to 3; default 1)
Gen 1: green, low quality (TV static + scan lines). Gen 2: white, low quality (TV static + scan lines). Gen 3: white, high quality (sharp, high contrast, brightest units). Sea and sky are dimmed (`dimM` alpha .6 / .72 in `view3d.js`). The static is a 128x72 noise canvas (`#scpNoise`, opacity .3 gen 1, .22 gen 2) redrawn every 70 ms. Missiles are drawn 3.5x larger with a bigger flame in thermal. Hulls: gen 3 = t052d, t055; gen 2 = ddg51, pr1164; the rest gen 1.
