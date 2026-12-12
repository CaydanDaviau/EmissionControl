# 3D POV plan. Trigger: user says "start 3d test"

## Goal
Better combat POV (outside the console window): depth, own ordnance launches seen climbing with cheap smoke.
Later: same scene, blurred, looping behind the main menu with occasional launches.
Engine: three.js. One POV model at first; later one per nation (US/RU/CN), never per hull.

## Rules
Be concise. One stage at a time, user tests on phone before the next. Push to `main`.

## Current code
- Window = `#scene` (`#sea`, `#mull`) in index.html: a CSS strip ~9vh tall (11vh in the other layout). `data-s` = station; sea shows only on station 0, others draw CSS interiors. `paintSky()`/`dayHour()` set time of day; `body.sway` rolls the sea.
- Launches: new uid in `missiles` with side "own" (SSM/ASM), and in `ship.def.sams` (SAM). Works for host and guest; no sim.js change needed.
- App is loaded from `file:///android_asset`: ES module imports fail there. Bundle to a classic IIFE script (esbuild) or pin three@0.160.0 `three.min.js`. Commit the file, no CDN.
- New files must be added to `copyWeb` (android/app/build.gradle) and `paths` in .github/workflows/android.yml.

## Stages
1. **3D test:** `pov.js` + vendored three: a canvas behind the console on station 0 with sky, sea (cheap scrolling shader/texture), low-poly foredeck with launcher cells, time of day, gentle roll. Fallback to CSS sea if WebGL fails.
2. **Launches:** climb + flame + pooled smoke sprites (one shared texture, hard cap ~150). Vertical for SAM, angled for SSM.
3. **Menu loop:** same scene, random launches. Blur by rendering at low resolution (not CSS filter).
4. **Per-nation models** (procedural boxes first; Blender/glTF later, licensed assets only; glTF over file:// needs embedding).

## Performance budget
30 fps cap, pixel ratio <= 1.5, no real-time shadows or post-processing, < 30k triangles, pause when hidden or not on screen. Add an on/off setting.

## Ask at start
The window strip is too short to show a launch well. Default: make it taller on station 0 (~25vh, monitor shrinks). Alternative: a tap-to-look-outside full view. Confirm with the user.
