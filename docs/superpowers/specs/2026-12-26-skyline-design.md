# Skyline: mission design

**Status:** approved and built on 26 December 2026. Difference from the design: guards on the roofs hold their fire beyond 23 m and aim a little worse, because shoot-outs across a gap were deadly and dull; the garden's drones come only when its guards are nearly beaten.

**Why:** the owner asked for more action, and for quick jumps as the way out when taking damage. In Dead Drop a jump helps you escape. In Skyline jumping is how you travel. It also puts you among the flying traffic that is only seen from below today.

**Where it goes:** between Dead Drop and Northbound. It takes the place of "Lockdown (reach the station)", which was planned and never built. Like every mission it can be picked from the list at any time.

## Story
Paracetamol opens the station gates. Orison shuts them again with you outside. The train leaves at 23:40 and the streets are full of guards, so you go up: through an unfinished tower, over the roofs, across the city on a flying barge, and down onto the train as it pulls out.

## Goals
- Jumping between roofs is fun and fair: a player who runs at a pad lands on the other side.
- Five different fights in one mission, each about two minutes.
- The best view in the game.

## Non-goals
Climbing, ropes, flying a craft yourself, cover that breaks, new guns, fighting on several floors at once.

## Must not happen
- A missed jump that costs the mission or feels like the game's fault.
- Motion that makes people sick with no way out.
- A boss that is only a long wait for its health to run down.

## The rule of this place: edges
Every map has a rule that changes how you fight. Here it is the edge of the roof.

- **Falling does not kill.** Drop 9 m below a roof and the screen goes black for half a second. A delivery drone puts you back on the last safe spot, 20 health poorer, never below 15.
- **Edges have low walls** (0.6 m), open only at the pads. You can jump over them; you cannot slip off by accident.
- **The barge leans** when it turns, and slides you towards the edge.

### Big pads
A new kind of pink pad, twice the size, with an arrow on it and a ring of light where you will land.

| | Today's pad | Big pad |
|---|---|---|
| Launch, up and along | 9.8 and 13 m/s | 12.5 and 18 m/s |
| Highest point | 3.0 m | 4.9 m |
| Distance, holding forward | 14 m | 22.5 m |
| Distance, no keys | 11.4 m | 18.4 m |
| Time in the air | 1.2 s | 1.6 s |

**Gaps are 13 m, and the roof you land on is at least 16 m wide.** No ordinary jump (4.8 m) crosses them.

**The pad helps you aim.** It turns your launch 80% of the way towards the landing ring. This matters: without help fewer than half of slanted run-ups landed (41% over 14 m). With it every one did, at up to 60 degrees off and whatever keys were held in the air, even pulling back (30,000 simulated jumps). At 14 m, pulling back already missed one jump in five or more, so 13 m is the limit. It works only when you run roughly towards the ring (within 60 degrees), so nobody is thrown off by walking past.

Shooting in the air is as accurate as on the ground, and enemies hit you a quarter as often, as with today's pads.

## The mission
```
 1 TOWER        2 LIFT      3 ROOFS                    4 BARGE       5 HELIPAD     6 LAST ROOF
 [ floor 12 ] → [ up ] → [tanks]~>[billboard]~>[garden]~>[ barge ]~>[ gunship ]~>[ run ]~> TRAIN
                          ~> = big pad over a 13 m gap
```
Seven objectives, each a checkpoint.

| # | Objective text | What happens | Enemies |
|---|---|---|---|
| 1 | Get to the lift | Unfinished floor: columns, stacked panels, plastic sheets, work lamps. A way through the middle and one along the open edge. The start is behind pallets of blocks, so nobody sees the player until they look round a side. The restarts in the lift (a plated side of the gate) and on the billboard roof (a stair house) are hidden the same way. | 5 guards, 2 drones |
| 2 | Hold the lift | 35 s in an open cage while the city sinks below you. Panels on two sides give cover. | 7 drones in 2 waves |
| 3 | Cross to the billboard | Water tanks and air vents. Then the first big jump. | 4 guards |
| 4 | Reach the barge | A huge screen splits the roof: go round the bright side or the dark side. Then a glass roof garden under violet lamps, where glass stops neither shots nor sight. | 6 guards, 1 heavy, 2 drones |
| 5 | Hold the barge | 60 s on a flying cargo deck among the traffic. Flying cars pull up and drop guards at either end. | 7 guards, 1 heavy |
| 6 | Bring down the gunship | See below. | gunship, 3 guards |
| 7 | Jump onto the train | A run along the last roof with guards behind you and the train rolling out below. One last big pad. Landing on the train ends the mission. | 4 guards |

The train is long and keeps passing until you jump. There is no hidden timer.

### The barge
- It turns every 9 s or so. A horn sounds and the departure-board line shows it 3 s ahead: "Turning left in 3. Hold C to brace."
- For 2.2 s it leans and slides everybody sideways: about 3.9 m standing, 1.3 m crouched (measured with a push of 2.8 m/s). The deck is 9 m wide, so where you stand matters.
- Guards stumble in the turn too. That is the moment to attack.
- The lean is scaled by the shake setting and is gone at 0%, as on the train.

### The gunship
Orison white and blue, twin engines, a searchlight. Its hull shrugs off shots; the two engines do not.
1. **Search.** The light sweeps the roof. Stay out of it or behind cover. Caught for 0.8 s, you are its target.
2. **Attack.** A thin red line shows where it aims for 0.7 s, then it fires for 2.5 s. Cover holds. A pad gets you out.
3. **Turn.** It swings round to your other side, so one hiding place is never enough. For 3 s its engines glow amber and face you: shoot them.

Each engine takes 420 damage: about 25 hits with the Wasp, 14 with the pistol. Losing the first makes it angry and drops 3 guards. Losing the second brings it down past the edge of the roof.

## Lines
Short and dry, over the radio.
- Dead Drop's last line changes from "See you up north, courier." to: "They shut the gates again. The building site next door. Go up."
- Tower: "Twelfth floor. The lift still works. I checked. Twice."
- Lift: "Drones. They heard the lift."
- First big pad: "Delivery drones use those pads. Run at it. Do not think about it."
- First fall: "Caught you. That drone was on its break."
- Barge: "Your ride is a rubbish barge. Do not breathe in."
- Gunship: "That one is new. Shoot the engines, not the paint."
- Last roof: "That is your train. It will not stop, so do not wait for it."

## Look
- **Above the fog.** A sea of cloud fills the streets, lit from below in magenta and cyan. Towers stand out of it. Rain, wind, wet roofs that mirror the screens.
- **Its own colours:** deep indigo sky and teal fog; amber work lamps in the tower; violet in the garden; one huge screen as the brightest thing on the roofs.
- Flying traffic passes at eye level and close by.

The second pass (2026-12-29) kept the layout, the solid boxes, the lamps and the fights, and made again what the player sees:

| What | Now |
|---|---|
| Sky | Moon with dark seas, two drifting sheets of cloud with silver edges, twinkling stars |
| Sea of cloud | Real heaps with depth, instead of flat sheets; from the tower the streets below with moving cars |
| Garden | Blossom trees, ferns, ivy and herbs that move in the wind (the trees also stand on the plaza of Dead Drop); slate with moss and a walk of planks |
| Air plants | Three kinds instead of one: fans on top, a sheet-metal duct, a chiller |
| Barge | Bales that swell between their wires, pressed from layers of rubbish |
| Gunship | Engine nozzles of overlapping steel leaves, burnt blue at the end, with the flame holder inside |
| Neighbour roofs | Walls, felt, puddles, lit skylights, ducts and a hatch, instead of a bare slab |
| Last roof | Towers with steps and crowns behind the line; the train has a rounded roof and people in its windows |

Far blocks are drawn from a coarse copy, and only the carriages near the player are complete.

## Approaches
1. **Everything you stand on is at one height, and the world moves round you (chosen).** The lift and barge stand still; the city sinks or slides past, as the outside of the train does today. Cloud hides the change from one place to the next. Walking, pathfinding, cover and enemies work almost as they are, and wet mirrors work because they need one flat height. The price: all roofs are level, and height comes from scenery and from the jumps.
2. **Real heights and moving floors.** Free to build anything, but it means rewriting walking and pathfinding, which both finished missions depend on.
3. **Reuse the roofs of the Dead Drop city.** Cheapest on paper. Those buildings are made to be seen from the street, have roofs at many heights, and the map is already near the drawing limit.

## What must change in the game
Checked against the code and by simulation.

| Part | Change |
|---|---|
| Pathfinding (`Nav.ts`) | It treats the air between roofs as walkable, so guards would walk off. Places without a floor must count as closed. |
| Player and falling (`Game.ts`, `Player.ts`) | Remember the last safe spot; the fall, the drone and the 20 health. |
| Pads (`boost.ts`, `pads.ts`) | The big pad: aim, landing ring, steering, 60 degree rule. Today's two kinds stay exactly as they are. |
| Sway (`TrainShake.ts`) | A second, small module for the barge that gives the same kind of result, so player and camera need no change. |
| Drones (`Enemy.ts`) | Wrecks must fall into the gaps, not lie on air. |
| Air traffic (`flyers.ts`) | Take its routes from the map; today they are fixed for the city. |
| Status line (`Hud.ts`) | Show barge turns as well as train surfaces. |
| Choosing the map (`Game.ts`, `MissionRunner.ts`, `Menu.ts`) | A third map, with its own label in the mission list. |
| Dead Drop | Its last line, and Skyline as the next mission. |
| Test bot (`bot.ts`) | Learn to use big pads, or it cannot test the mission. |
| New | `maps/skyline.ts`, `missions/skyline.ts`, `entities/gunship.ts` |

The save keeps its shape. Somebody in the middle of Northbound carries on as before.

## How we know it is good
- Tests first for: gaps closed to pathfinding, the big pad from any allowed run-up at 30, 60 and 144 frames a second, the fall and return, barge timing, gunship phases.
- The bot finishes the mission with 0 to 2 deaths on average over at least 10 runs, and nobody leaves the map in thousands of minutes of random play.
- Dead Drop and Northbound still play as before.
- No more than 300 draw calls and 1.5 million triangles in the busiest view.
- The owner judges what a bot cannot: whether the jumps feel good.

## Left to the builder
Exact layout of cover, number of tanks and vents, which adverts play, sounds within the existing style, and small changes to enemy numbers to reach the difficulty target.
