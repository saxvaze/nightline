# Breakwater Implementation Plan

> Executed natively in one session. The owner approved building straight after the design.

**Goal:** A seventh mission on a storm barrier at sea, with a wave that takes part in the fight and two new weapons.

**Architecture:** Numbers first, without graphics: `tide.ts` (when the wave comes, whom it reaches), `breakwaterShape.ts` (layout) and `rush.ts` (who lands when). Drawing reads those numbers: `world/Sea.ts` and `breakwaterScenery.ts`. `Game` connects the wave to bodies, sound and the board, as it does for the storm of the mountain.

**Tech stack:** three.js 0.188, TypeScript, Vitest. Everything generated in code.

**Spec:** `docs/superpowers/specs/2026-12-29-breakwater-design.md`

## Global constraints
- Rules in `CLAUDE.md` hold. Solid boxes match what is drawn. No new `PointLight`. Camera motion scaled by `settings.shake`.
- Weapons, light and enemies on the other maps do not change.
- Commit and publish only when the owner asks.

## Review focus
1. A checkpoint with 150 rounds loaded comes back with 150 (the save cuts at 99 today).
2. Coming from Treeline or Proving Ground with other guns: the player has the pistol and can still finish.
3. The wave at a low frame rate, or while a great shot is shown: nobody is skipped, nobody hit twice.
4. Continue at any step: earlier `leave()` calls leave gates, doors and boats right.
5. The player in a landing boat, on a crate or in a doorway when the wave comes.

## Tasks
- [ ] **1 Weapons.** `Save.ts`: `WeaponId` gains `undertow`, `monsoon`; `mag` up to 999. `weapons.ts`: `WEAPONS` entries as in the spec, `SEA_ORDER = ['pistol', 'undertow', 'monsoon']`, `WeaponSpec.pierce?: number`, `WeaponSpec.brace?: number`. `reload.ts`: two tables. Models in `undertow.ts` and `monsoon.ts` on the `Bench`. `Player.ts`, `Game.fire`, `Game.collect`, `Audio.shot`. Tests in `tests/sea.test.ts`: one body hit downs a guard at 60 m, the shot passes one body and not two, crouching halves the spread of the Monsoon, 150 rounds survive a save, both reloads start and end at rest.
- [ ] **2 The wave.** `src/maps/tide.ts`: `TIDE` table; `class Tide { phase: 'calm' | 'soon' | 'wave'; left; plan: 'steady' | 'quick' | 'off' | 'last'; front: number | null; set(plan); call(); update(dt) }`; `reached(from, to, x)`; `sheltered(world, p)`. Tests: always 4 s of warning, every body passed exactly once at 10, 60 and 240 frames a second, a wall on the sea side shelters and one on the land side does not.
- [ ] **3 Layout.** `src/maps/breakwaterShape.ts`: `GROUND`, `walls()`, `COVER`, `HALL`, `SPANS`, `BOATS`, `PATROL`, `floorAt`, `wetAt`. Tests: a way on foot from the start to the last wheel; every spawn is free and dry or sheltered; shelter within 8 m everywhere on the walkway and 14 m elsewhere; 1 m between solid things.
- [ ] **4 The sea.** `src/world/Sea.ts`: `Sea` (Gerstner waves, foam from the folding of the surface, the ridge of the big wave), `Wash` (the sheet on the deck), `Spray`. Coarser when `DETAIL.lite`.
- [ ] **5 The map.** `breakwaterScenery.ts` (sky, lighthouse, district, tetrapods, gates, hall, patrol boat, landing boats) and `breakwater.ts`. `GameMap` entry in `Game.MAPS`, `MissionDef['map']`, `SPACES_OF`, `spaceAt`, ambience, board (`Hud.tide`).
- [ ] **6 The mission.** `src/missions/rush.ts` (table; test: 60 enemies, under 120 s, three boats) and `breakwater.ts`; `MISSIONS`, `next` of Proving Ground.
- [ ] **7 Play.** Bot: at least 10 runs, 0 to 2 deaths on average. Look at every place on computer and phone version. Draw calls, triangles, frame time against Skyline in the same minutes.
- [ ] **8 Finish.** All tests, typecheck, build. `CLAUDE.md`, main design document, memory.
