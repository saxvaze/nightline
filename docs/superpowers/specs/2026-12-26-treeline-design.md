# Treeline: design of the fifth mission

## What the owner asked for
- The fourth mission feels as if it stops in the middle. Leave it as it is, and start a new one from its very last point.
- The player is forced forward, to a cliff, and falls. The game goes on somewhere down there.
- Trees, soldiers on patrol. Go near them and they hear you and shoot.
- A new enemy: faster than a soldier, with a knife, who tries to catch the player and cut them.
- Obstacles that are not the usual ones: a power station, a damaged tank, army vehicles. **They are obstacles only. Nothing can be driven.**
- Near the start the player finds a better rifle: an upgrade, detailed and well designed.
- Longer than the other missions. High quality, good physics.

## Story
The broadcast is out and Orison has lost the screens, so it goes for the switch instead: the old power station in the valley feeds District 9. Whoever holds its breakers holds the lights. The courier lands right above it. At the end the Nightline comes for them, and the story has an ending.

## Approaches considered
1. **One new map with a copy of the terrace on top.** The copy would never look quite like the real one, and would have to be kept in step with it.
2. **Start in the mountain map itself, change maps during the fall (chosen).** It is the same place because it is the same place. An objective may name its own `map`; the game loads it behind the black at the end of the fall.
3. **Fall by film only, start in the valley.** Cheaper, but the owner asked to be driven to the edge.

## The rule of this place: they hear you
Fog and trunks hide everybody, so the ear decides. Noise carries, in metres: creeping 2.5, walking 8, running 17, a shot 45. Near the stream and the transformers half as far. A guard who hears something turns, points the torch there and walks over to look. A second noise, or seeing the player, and they shoot. The board at the bottom shows how loud the player is and whether somebody has noticed.

## Enemies
- **Guards on patrol** walk a round with a torch, two or three together.
- **The runner** (kind `runner`): light armour, a knife with a hot edge, one narrow red slit for eyes. Health 60. 6.2 m/s: faster than a guard (3.7) and than walking (4.7), slower than a sprint (7.1). Comes from the side, dodging between trees, raises the knife 0.4 s before it strikes, so a step aside or a shot stops it. A cut costs 16 health and leaves scratches on the screen for a moment. Then it breaks away and comes again. At most two attack at once.

## The rifle
`rifle`, "Meridian": full automatic, accurate far out, a real sight with more zoom, 24 rounds. Colour of its shots: `#d6ff45`. Found in the wrecked scout car a few steps from where the player wakes. It sounds like no other gun: a crack, struck steel on a level note, the bolt snapping home.

## The valley (map `valley`)
North is -z. Everything walked on is at y 0. The cliff is behind the start.

| z | Place |
|---|---|
| 8 to -12 | Foot of the cliff. Deep snow, broken terrace rail, the relay's lamps far above. |
| -12 to -78 | Forest. Scout car at (-7, -17). First patrol round z -40. Stream along z -54, a log bridge at x 3 and a ford at x -12. Second patrol round z -68. |
| -78 to -150 | The old road, along x 0. Wrecks of an old war: tank (5, -112), burnt carrier (-12, -97), truck (13, -91), tipped truck (-8, -127). Orison's camp at x 14 to 25, z -120 to -138. |
| -152 | Wall and steel gate of the power station, towers beside it. |
| -152 to -214 | Switchyard: transformers, frames, arcs. |
| -216 to -262 | Turbine hall, x -19 to 19, 11 m high. Two turbines, three breakers. |
| -262 to -345 | Down through the pines under the pylons to the railway. Platform at z -334, train at z -343. |

## Steps
| # | Step | What happens |
|---|---|---|
| 1 | Get off the terrace | Whiteout's last terrace. Guards and mortars push the player to the rail at the far end; it breaks, and they fall. |
| 2 | Search the wrecked car | Waking in deep snow. The rifle lies in the car. |
| 3 | Get through the woods | Patrols with torches. They hear before they see. |
| 4 | Clear the old road | The tank. The first runners. |
| 5 | Find a detonator in the camp | It lies in the tent. Taking it brings them from three sides. |
| 6 | Take a charge from the truck | Back across the road, more runners. |
| 7 | Blow the gate | Eight seconds to be somewhere else. |
| 8 | Shut off both alarms | The switchyard, corner to corner. More keep coming until both are quiet. Transformers burst when shot, and take people with them. |
| 9 | Clear the turbine hall | Dark, with red alarm light. |
| 10 | Close the breakers | Three, in order. Light comes back with each. |
| 11 | Start the line | Hold the desk for 48 seconds. |
| 12 | Get down to the railway | The whole pack behind. Do not stop. |
| 13 | Hold the platform | 44 seconds, then the train. |

Measured with the bot on 2026-12-26: 6.3 minutes on average over 10 runs (4.8 to 9.7), against 5.8 for Skyline and 3.6 for Whiteout; 10 deaths in those 10 runs.

## Comfort
The fall and the waking are scaled by `settings.shake`. At 0% there is no falling camera: the picture goes black as the edge breaks and comes back in the valley. Both can be skipped.

## The second pass (2026-12-28)
Same layout, same solid boxes, same fights; everything the player sees was made again or refined.

| What | Now |
|---|---|
| Trees | Bark in plates with snow blown into it, trunks that widen into roots, fallen trunks with their root plate |
| Snow | Footprints on the paths and behind the player, twigs and needles, drifts that run out into the ground |
| Stream | Ice shelves along both banks, stones, water that shows its bed, the moon broken up on the ripples |
| Rocks | Rounded and split like real stone, with snow where it would lie |
| Machines | Rounder barrels, wheels, pipes and insulators; the camp's tent with belly, seams and rolled windows |
| Doors | The north exit of the hall is a steel shutter with its sign, slot and handle |
| People | Rounder limbs, cloth and armour close by, a coarser body from 17 m |
| Light | A little more from the sky and off the snow, so dark sides keep their shape. No new lamps |

Weaker computers and phones: at Medium and Low the coarser versions come nearer (`DETAIL.reach`), and phones keep their own light build.
