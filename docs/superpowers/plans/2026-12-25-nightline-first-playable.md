# Nightline first playable: plan

**Goal:** missions 1 and 2 playable start to finish, with saved progress.
**Spec:** `docs/superpowers/specs/2026-12-25-nightline-design.md`
**Stack:** Three.js, TypeScript, Vite, Vitest. No physics engine and no downloaded models, textures or sounds.

## Review focus
1. A damaged, old or blocked save must not stop the game from starting.
2. A long frame (tab in the background) must not push the player through a wall.
3. Continue must restore a checkpoint with doors open and earlier enemies gone.
4. Losing mouse capture must pause, not leave the player being shot.
5. Shake at 0% must remove camera motion entirely.

## Tasks
- [x] **1. Core rules, test first.** `core/Save.ts`, `world/Collision.ts`, `world/Nav.ts`, `maps/trainRoute.ts`, `missions/MissionRunner.ts`; tests in `tests/`.
- [x] **2. Fighting.** `entities/` player, weapons, enemies, effects; `core/Audio.ts`.
- [x] **3. City and Dead Drop.** `world/WetGround.ts`, `world/cars.ts`, `world/screens.ts`, `maps/city.ts`, `missions/deadDrop.ts`.
- [x] **4. Train and Northbound.** `maps/trainExterior.ts`, `maps/train.ts`, `missions/northbound.ts`.
- [x] **5. Menus and HUD.** `ui/`: title, continue, missions, settings, pause, death, complete.
- [x] **6. Playtest.** Run both missions in a real browser; fix what turns up.
