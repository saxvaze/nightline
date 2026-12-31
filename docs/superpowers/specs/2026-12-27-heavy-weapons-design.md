# The two heavy weapons

Made on 2026-12-27 for Proving Ground, a mission with ten rounds on an open platform. That mission was taken out of the game on 2026-12-31: holding one place through rounds did not fit a game about getting through places. **The weapons stay in the code, finished and tested, and no mission uses them.** The mission itself is in the git history, last in `9139c57`.

| | Cicada (`mg`) | Bonsho (`launcher`) |
|---|---|---|
| What | six short barrels, belt from a box | shoulder tube, one round at a time |
| Colour | electric blue `#5b8cff` | white, with a real fire where it lands |
| Fires | 20 a second, after 0.3 s of spinning up | one, then 2.6 s to load the next |
| Harm | 26 a hit | up to 340, over 9 m |
| Ammunition | never ends, never reloads | never ends |
| Weight | 0.8 of normal speed | 0.5 of normal speed, no sprint |
| Aim | steady | wanders, twice as much while walking |
| Recoil | a steady push up | throws the view up and the player half a step back |
| Voice | a tearing hum with weight under it | the deepest sound in the game: a temple bell struck inside a cannon |

## Where they are
- Models: `src/entities/cicada.ts`, `src/entities/bonsho.ts`. Flight and blast of the round: `src/entities/rocket.ts`, `Game.bigBlast`.
- Numbers: `mg` and `launcher` in `WEAPONS` (`src/entities/weapons.ts`), listed in `HEAVY_ORDER`. `weight` slows the player, `spin` is the time until it fires, `sway` moves the aim, `shove` throws the player back, `belt` means no magazine.
- Sounds: `src/sounds/things.ts`, marked with `gun`, so they load with the weapon on any map.
- Tests: `tests/heavy.test.ts`, `tests/rocket.test.ts`.

## To use them again
1. Give the map a list of guns with them in `GUNS` (`src/core/Game.ts`).
2. Put them in the `kit` of the mission, or hand them over with `g.arm`.
3. Never both without a price: together they answer everything. They were balanced against up to 24 enemies at once, coming from every side.
