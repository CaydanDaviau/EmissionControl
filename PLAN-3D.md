# Plan: external 3D view (2026-12-16)

One stage at a time, each pushed and checked on the phone. Opened with ^ on every station, also a destroyed one. Pixel render, dark outline, moving water, orbit + pinch.

## Rules
- 1:1 scale (1 unit = 1 m). This is the world, not a symbolic display.
- Shows everything within render distance, detected or not: it works as visual detection.
- Game keeps running while in the view. Portrait and landscape. Daylight only for now.
- Loaded from `file:///android_asset`: classic scripts only. New files go in `copyWeb` (android/app/build.gradle) and `paths` (android.yml).

## Stages
- **V1+V2 (done, to check on phone):** old Bridge window and landscape 3D styling removed; `view3d.js` with own ship, sea, wake, turning tilt. Spruance model, placeholder for other hulls.
- **V3: events (done, to check on phone).** Launches, smoke, splashes, hits and damage, read from the player's view (missiles and torpedoes: only detected ones). Check: a salvo at 1x and at 15x.
- **V4: terrain (done, to check on phone).** Coastlines and islands from the same map data as the scopes, low-poly, same palette. Heights: `terrain.js`, built by `tools/make-terrain.js` from SRTM square J35. Check: a coast is at the same bearing in 3D and on the scope.
- **V5: other units (done, to check on phone).** Ships, helicopters, surfaced subs within render distance. Submerged = not drawn. Camera focus switch + telephoto zoom (no enlarging).
- **V6: hull models.** One hull per session: trace a side + top scale drawing, iterate on an artifact page, port into view3d.js once approved (Spruance done). Every Mk 45 uses the Spruance gun model. Then helicopters and subs.

## Later
Radar masking by terrain height (`terrain.js` has the data; today any island blocks).
Night and weather (hook up the existing Time of day setting).
