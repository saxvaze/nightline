# Longshot: the sniper mission

Asked for by the owner on 2026-12-31: a round with only the small pistol and a sniper rifle from the very start, long views, towers with enemies in them, targets far away and high up, a forest **without snow**, **no drones**, few enemies, a strong and dominant shot from ElevenLabs, and Paracetamol on the radio giving hints while the player aims.

## Place in the story
Id `longshot`, map `cedar`, between Treeline and Proving Ground (`treeline.next = 'longshot'`, `longshot.next = 'proving-ground'`; Proving Ground itself is not touched). The Nightline has come down out of the snow. The line ahead is watched by Orison's towers, so the train stands dark at a forest halt. Paracetamol is inside their cameras and is the player's spotter.

## The rule of this place: thunder hides a shot
A dry summer storm stands over the hills. A flash lights the whole forest, and `THUNDER.lag` seconds later the thunder rolls for `THUNDER.roll` seconds. **A shot fired while it rolls is heard by nobody.** A shot at any other time wakes the group it was fired at, and the marksmen start to look for the flash. A board on the HUD says: quiet, "Thunder in 3", "Fire now". The numbers are in `src/maps/thunder.ts`, one flash in 9 to 13 s. Flashes are soft, at most two in a second.

## The rifle: Raijin
Id `raijin`, bolt action, energy colour violet-white `#e6d9ff`. Damage 150, head 2.4 (body kills a guard, two bodies or one head a heavy), one shot in 1.3 s, magazine 5, 45 in reserve, reload 2.7 s, range 320 m. Heavy, slow to aim (`aim` rate 6), hip fire is hopeless.
- **Scope:** at `aim` over 0.8 the gun disappears and the picture is a round scope: dark outside, reticle, distance in metres, magnification. Wheel changes between 4x and 8x while aiming.
- **Breath:** the view sways a little when scoped (scaled by `settings.shake`, less when crouching). Sprint key holds the breath for 4 s, then it needs to recover.
- Pictures far away must be right through the scope: everything that swaps to a coarse version by distance divides the distance by the magnification (`View.near`).
- Guns of the map: `WOOD_ORDER = ['pistol', 'raijin']`. The checkpoint gives the rifle back, so nobody arrives without it.

## Enemies: 20, no drones, no runners
- **Marksman** (new kind): stays on a tower. Sees you only after a shot that was heard, or when you stand in the open. Its scope glints and a thin red line finds you for 1.7 s before it fires: 34 damage. Duck behind cover and it loses you. It ducks behind its parapet after a shot.
- **Guards out of reach** (further than `reach`) do not shoot. They run for cover, stay down, and look out again. That is what makes them targets.

## The land
A real hill country, not a flat corridor: `CollisionWorld.land` is a height grid that people walk on and that stops shots and sight. x -80 to 140, z 34 to -236, north is -z.

| Place | Where (x, z), height | What |
|---|---|---|
| Halt | (0, 14), y 4 | The Nightline on a line along x at z 20.1. Warm windows, one lamp. Start and end |
| Hide A, fallen cedar | (-2, -18), y 10 | Looks at the landing, 70 m |
| Hide B, lookout rock | (-48, -54), y 13 | Looks at both towers, 110 to 120 m |
| Hide C, over the waterfall | (-36, -96), y 9 | Looks up at the relay, 115 m away and 18 m higher |
| Log landing | (28, -84), y 0 | Log piles, an old army truck, a work lamp. 4 guards |
| Tower 1 | (52, -118), ground 3, floor +10 | Marksman above, guard below |
| Tower 2 | (8, -150), ground 5, floor +10 | Marksman above, guard below |
| Relay on the cliff | (18, -196), y 27 | Three glass insulators to shoot, 3 guards, 1 heavy, 1 marksman on the roof of the hut |
| Signal gantry | (122, 20.1), +7 | The last one, 125 m down the line |

River: from the east past the landing, under hide C over a small fall. The people on the towers and at the relay appear only when the player reaches the hide meant for them (13 and 12 m), or the towers could be cleared from the first hide.

Trees never stand in the line from a hide to its targets (`views`).

## Steps
1. `trail` Follow the trail to the ridge.
2. `landing` Clear the log landing (4). Teaches scope, breath and thunder.
3. `towers` Take both watchtowers (2 marksmen, 2 guards).
4. `relay` Shoot out the relay (3 insulators, then 5 crew).
5. `back` Get back to the train (6 guards in three pairs on the trail, close up: pistol).
6. `signal` One last shot: a marksman on the signal gantry aims at the driver. Then board.

## Ground, plants and wind
Added after the owner played it: the ground was too even, the trunks too straight, the grass a picture, and nothing moved.
- **Ground:** hills, then a path worn into the soil between two banks, then bumps, needles, moss and small stones. Level only at the hides and on the platform.
- **Trees:** eight cedars, each bent in its own way, with ridges in the bark, roots, broken limbs and sprays of needles.
- **Grass and ferns:** every blade and every leaflet is a shape. Short at the hides, so nothing hides a target.
- **Wind:** light, never still, with gusts that cross the wood. It bends the grass first, then the ferns, then the trees behind.

## The train
Curved sides and roof, ribs below the windows, doors with rails. Each window is an opening into a lit carriage with seats, tables, luggage and passengers, and no two in a carriage are alike. Walking along it, the inside shifts behind the frames.

## Look
Deep green-black, moss, wet bark; violet-white lightning; sodium amber only where Orison works, warm yellow only at the train. No snow, no neon. Fireflies near the river, ferns, moss on rock, ground fog in the basin.

## Sound (ElevenLabs)
Raijin: three shots (enormous crack, then a long roll through the hills), bolt, magazine out and in, ready. Thunder: three rolls. Forest at night (loop: crickets, wind in cedars, an owl far off), river (loop), insulator bursting, the marksman's shot. Paracetamol speaks every line in his voice (25 recordings). What just happened goes through `g.news`, which drops lines still waiting, so he never warns about somebody who is already down.

## Measured on 2026-12-31, with the new ground, plants, wind and train
The bot finished 8 of 8 runs without a death, in 120 to 182 s; it ducks faster than a person. 7.5 to 8.2 ms a frame on the owner's Mac at 1440 x 810, of which grass and ferns take 1.0 ms. 116 to 217 draw calls and 1.1 to 1.8 million triangles, the most on the path. The phone version has 101 to 142 draw calls and 0.29 to 0.43 million triangles, looked at on a computer only.
