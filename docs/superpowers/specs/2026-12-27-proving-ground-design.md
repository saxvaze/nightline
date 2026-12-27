# Proving Ground: the sixth mission

Asked for on 2026-12-27: a large polygon with the player in the middle, a little higher than everything else, with a machine gun that never runs dry and a heavy launcher. Rounds that get harder. Enemies come through doors, and a different number of doors opens each round.

## Story
Orison tests its guards in a concrete bowl on the plain behind the power station. In the middle stands the mast that carries its messages to every screen in the country. The courier plugs in there. The file needs ten rounds to go out. When it is out, every screen in the city shows it, and the story is told.

Paracetamol: "They test their guards here. Tonight they test them on you."

## What makes it different
Everywhere else the player moves through enemies. Here the enemies move towards the player. The rule of the place: **you hold the high ground, and the lamps over the doors tell you where they come from.** Standing on one side means the other side is climbing.

- **Reason to move:** doors open on different sides, fast ones climb the two stairs, and a parapet covers only one direction at a time.
- **Two answers:** the machine gun for whoever is close or alone, the launcher for groups while they are still bunched in a doorway.

## The place (`map: 'range'`, `src/maps/range.ts`)
- 88 m across. Straight walls at x and z ±44, corners cut by a saw-tooth of square concrete piers, so solid boxes and picture are the same thing.
- **Twelve doors**, numbered 01 to 12 like the hours on a clock, seen from above, 12 at the far end (-z). Two in each straight wall, one in a gatehouse on each cut corner. Every door is 5 m wide and 4 m high, with a lit tunnel 8 m deep behind it.
- A door says what it will do: dark = shut for this round, amber turning lamp = opens in 3 s, white-blue light falling out of it = open, red = the last ones are out.
- **The platform:** 11 x 11 m, floor at y 2.8, a parapet of plates, every second one 1 m high to crouch behind and the others 0.5 m so that the field is seen from the middle, two stairs (east and west) 2.4 m wide. The mast stands in the middle, 26 m high, with a ring of light that fills by a tenth each round.
- Cover on the ground: test walls full of old hits, concrete blocks, two wrecks, target figures, drums. Never closer than 6 m to the platform, so nobody hides under the player.
- **Colours:** pale concrete, hard white floodlight, Orison blue lines on the ground that turn red while a round runs. Dust hangs low and thick, lit from the doors. Black sky with a low ceiling of cloud, lit from below. No snow, no rain, no neon.
- Small things lie everywhere (cones, drums, cans): the launcher must have something to throw.

## Rounds
| Round | Doors | Enemies | New |
|---|---|---|---|
| 1 | 2 | 10 | guards from the front only |
| 2 | 3 | 16 | from two sides |
| 3 | 4 | 22 | the first fast ones on the stairs |
| 4 | 4 | 28 | behind you |
| 5 | 6 | 34 | the first heavies |
| 6 | 6 | 40 | drones above the parapet |
| 7 | 8 | 48 | |
| 8 | 8 | 56 | heavies in pairs |
| 9 | 10 | 64 | |
| 10 | 12 | 80 | everything, all doors |

- At most 24 alive at once (12 on a phone). The rest wait behind the doors.
- Every round is an objective, so every round is a checkpoint. Between rounds: 7 s of quiet, and stims in the corners of the platform: one up to round 4, two up to round 8, then three.
- The mission ends after round 10. The table is `ROUNDS` in `src/missions/rounds.ts`; a test checks that every round has more enemies than the last, never fewer doors, and only doors that exist.

## The two weapons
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

Both exist only here: they are in the kit of this mission and nowhere else.

## Parts, and who depends on what
- `WeaponId` gains `'mg'` and `'launcher'`. `WeaponSpec` gains optional `weight` (speed), `spin` (seconds until it fires), `sway`, `shove`, `belt` (no magazine) and `rocket`.
- `NavGrid` gains an optional `floor(x, z)`: the height people walk at. Cells more than 0.5 m apart in height are not neighbours. Without it nothing changes.
- `src/entities/rocket.ts`: flight and blast. The blast is `Game.bigBlast(at)`.
- Sound: `Place` gains `'range'`; new calls `cicada`, `spin`, `launch`, `rocket`, `bigBlast`, `slam`, `siren`, `gong`, `heave`, `loadShell`.
- Guards shoot from 30 m at most (`reach`), so they have to come out of the doorways. `theirAim` 0.6 gives the bot 1.5 deaths per run (20 runs, half of them without any), nearly all in round 10. Nobody starts a round with fewer than one stim (rounds 1 to 4), two (5 to 8) or three (9 and 10).

## Limits
Same as elsewhere: 300 draw calls, 1.5 million triangles, 60 frames a second on a laptop with 24 enemies in view and a blast among them. Bodies are cleared sooner here than on other maps.
