# Nightline: design

**Why:** a personal game where atmosphere comes first: a rain-soaked cyberpunk city and a night train through snowy mountains, played in first person in a browser.

**Status:** direction agreed in chat on 2026-12-25. The owner chose gunfights as the core of play.

## Goals
- First-person shooter that runs in a desktop browser with no install.
- Several missions on several maps, joined by one story.
- Progress is saved automatically; Continue returns to the last checkpoint.
- City: tall towers, many screens, wet ground that really mirrors the lights, futuristic and 90s-JDM-inspired cars.
- Train: long, crosses open snow, tunnels and bridges. Each surface shakes differently and disturbs aim and footing.

## Non-goals (for now)
Driving, multiplayer, phones and gamepads, cloud saves, photorealism, real car badges or brands.

## Anti-goals
- Shaking that makes people sick with no way out (there is a slider, down to 0).
- Shaking that is only cosmetic. It must matter in a fight.
- Losing progress because a save is damaged or old.

## Approaches considered
1. **Three.js + TypeScript, everything generated in code (chosen).** Loads fast, full control of the wet-ground effect, nothing to license.
2. Babylon.js: more built in, but no clear gain for this game.
3. Unity or Godot web export: strong editors, heavy downloads, awkward to build from text.

## Story
You are a courier. Paracetamol, a fixer, has data that proves the Orison Group is switching off a district that still has people in it. You take the data, and leave on the Nightline, the last train north.

Paracetamol wears a long blue-grey coat with orange piping, a thick orange scarf and boots, has dark hair tucked behind one ear, and wears no glasses. One hand always holds a paper cup; the other talks. Between lines they shift their weight, look about, sip and warm their hands. Everything is small: a person waiting in the rain, not an actor.

| # | Mission | Map | State |
|---|---|---|---|
| 1 | Dead Drop | City | First playable |
| 2 | Skyline | Rooftops | First playable; design in `2026-12-26-skyline-design.md` |
| 3 | Northbound | Train | First playable |
| 4 | Runaway | Train | Later |
| 5 | Whiteout | Mountain | First playable; follows Northbound |
| 6 | Treeline | Mountain, then valley | First playable; design in `2026-12-26-treeline-design.md` |
| 7 | Proving Ground | The range behind the power station | First playable; design in `2026-12-27-proving-ground-design.md` |
| 8 | Breakwater | The storm barrier, home | First playable; design in `2026-12-29-breakwater-design.md` |

### Dead Drop
Walk from the alley to the noodle bar, talk to Paracetamol, survive the ambush, fight up the avenue, pull the data in the plaza while it is attacked, reach the station gates.

The second pass (2026-12-29) kept the layout, the solid boxes and the fights, and made again what the player sees:

| What | Now |
|---|---|
| Station hall | Ticket gates with readers and lit arrows, a ceiling of long panels, yellow guide strips. At the end platform doors of glass, and behind them the night train with its lamps on: the player sees what they cannot reach. |
| Highway | Legs poured in one piece, with a head that opens under the road |
| Street | Rounded kerb stones, lamps with a bent arm, bolts and a hatch, road barriers instead of a plain wall at the south end |
| Signs | The wide ones hang on two levels, so none covers another |
| Rain | Stops under the highway and inside the hall |

Cars, barriers and walls further off are drawn from a coarse copy. That took 15 to 23% of the triangles off the busiest streets.

### Skyline
The gates shut again, so the way to the train is over the roofs: an unfinished tower and its lift, three rooftops crossed on big pads, a rubbish barge that leans when it turns, a gunship over a helipad, and a jump onto the Nightline as it leaves. Falling costs health, never progress. Full design: `2026-12-26-skyline-design.md`.

### Northbound
Board at the rear. Fight forward through passenger, dining and cargo carriages, cross an open flatcar in the snow, take the engine, and override its controls.

The second pass (2026-12-29) kept the layout, the solid boxes and the fights, and made again what the player sees:

| What | Now |
|---|---|
| Snow by the track | A steep bank with crusts and lumps the plough has thrown up |
| Flatcar | Snow blown over the planks in streaks, thick only where nobody walks; a tarpaulin with pleats, eyelets and a knotted rope; strapped drums; rust in patches and runs; a caged lamp by the door at each end |
| Engine | A sculpted nose with louvres, hatches, hand rails, ringed headlamps, buffers and a plough |
| Halt and hut | A platform of slabs under lumpy snow, lit by its own lamps |

The carriages ahead are drawn from a coarse copy.

### Whiteout
Orison has cut the network, so the proof cannot leave the train. An old radio station above the line can still reach the city. The Nightline is stopped by snow at Kazamine-guchi, and you climb.

| Step | What happens |
|---|---|
| Get past the patrol | Three guards around the halt. The first whiteout comes here, and the conductor explains it. |
| Cross the snowfield | Six guards and a drone. Rocks on the right, fences on the left. Fight, or cross while they are blind. |
| Start the generator | A log hut with two doors and four windows. The engine needs 38 s to warm up, and two waves come for it. Then lamps light one by one up the mountain, and the shutter of the snow gallery opens. |
| Cross the ice | A frozen lake. Three drones and three guards. The wind is strongest here and only the pushed-up ice stops it. |
| Clear the station | A yard and one big room with three doors. Five guards, a heavy and a drone. |
| Send the broadcast | 54 s at the transmitter while the storm peaks. Three waves, through three doors. |
| Go out to the terrace | The wind drops. The mast is sending, the valley wakes up window by window, and Paracetamol is back on the radio. |

The conductor talks by radio all the way. Paracetamol is only heard at the end, because nothing reaches the city before that.

The second pass (2026-12-29) kept the layout, the solid boxes and the fights, and made again what the player sees:

| What | Now |
|---|---|
| Rocks | Broken blocks grown together, with joints and beds, snow on the level parts only. They fill their solid box better than before. |
| Snow | Drifts run out into the ground, wind banks behind the fences, the player leaves footprints |
| Lake | No more orange patches on the ice |
| Peaks | Buttresses and notches instead of cones (also seen behind Treeline) |
| Things | Snow groomer with real tracks, plank boats, drums, wood piles, mast feet with plates and bolts |
| Plants | Dry grass and twigs beside the path |

Far blocks are drawn from a coarse copy, drifts and grass end at a distance, and both come nearer at Medium and Low.

### Treeline
Whiteout did not end it: Orison comes back for the desk. The player is driven off the terrace, falls into the valley, and finds a better rifle in a wrecked car. Through a wood where patrols listen, past a dead tank, into the power station Orison switched off. Three breakers and the desk bring the light back to District 9; the train picks the player up below. Full design: `2026-12-26-treeline-design.md`.

## Play
- Move, sprint, jump, crouch, aim, fire, reload, interact.
- Pistol (endless reserve), SMG, shotgun.
- Enemies: guard, heavy, drone. They take cover positions, fire in bursts and miss more in the dark.
- Health recovers slowly to 50; med stims do the rest.

## Train surfaces
| Surface | Shake | Effect |
|---|---|---|
| Snow | light sway | small aim drift |
| Bridge | slow, wide roll, gusts | pushes you sideways |
| Tunnel | darkness, hard jolts | throws aim off, staggers everyone |

Crouching braces you and cuts all of it by more than half. The next surface is announced a few seconds ahead.

## Mountain storm
| | Climb | Broadcast |
|---|---|---|
| Clear air between gusts | 15 to 20 s | 9 to 12 s |
| Warning before a gust | 4 s | 4 s |
| Gust | 8 s | 10 s |

- **A gust hides everybody.** Guards see 46 m in clear air, 8 m in a gust and 4.8 m if you crouch. Whoever loses you stops firing, walks to where you were last seen, and searches from there. A shot tells them roughly where you are.
- **You find them by their visors**, which shine through the snow to about 14 m. That is the player's edge.
- **The wind pushes you sideways**, always from the valley, and spoils aim. Crouching cuts it by two thirds, something solid on the windward side by three quarters. On the ice it is 40% stronger. Standing still, you hardly slide.
- The board counts down to a gust and to the end of it. The wind rises for the same 4 s.

## Saving
One versioned record in the browser's local storage: mission, checkpoint, health, weapons, ammo, unlocked missions, settings. A damaged or unknown record is ignored, never a crash.
