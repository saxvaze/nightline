# Breakwater: the last mission

**Status:** idea, place in the story, weapons and rush approved by the owner in chat on 2026-12-29 ("Build it").

## What the owner asked for
A new map, better than the ones there are, with the place in the story left open. Two new weapons that belong to it: a rifle with a deep sound at the start, and a machine gun that is worth picking up because a big rush of enemies follows.

## Story
Orison has lost the screens (Whiteout) and the power (Treeline). What is left is the sea. A typhoon is in the bay, and Orison opens the flood gates: District 9 will drown, and the news will call it weather. The line home runs over the storm barrier. The Nightline stops on it, with water over the rails.

**Place in the story: last.** It follows Proving Ground ("A train is coming for you") and would follow Treeline as well ("Next stop, home"), so Proving Ground can stay or go without touching it.

## The rule of this place: the sea fights too
- About every 30 seconds a siren sounds, and 4 seconds later a wave crosses the barrier from the west (-x) to the east.
- **Safe:** feet higher than the water, a solid wall on the sea side close by, or a roof.
- **Not safe:** knocked over and pushed east, 20 health, never below 15. It never kills the player.
- **Guards** caught in the open are swept away for good. About half of them run for shelter when the siren sounds. A heavy only staggers. Drones do not care.
- A closed gate stops the waves behind it.

## Approaches considered
1. **A barrier with a painted sea and a flooding trick on the deck.** Cheap, but the sea is the point.
2. **One real sea, drawn in a shader, and one sheet of water for the deck (chosen).** Waves are moved on the graphics card. The wave that fights is a single number, how far it has come, and everything (sea, sheet, spray, bodies, sound) reads that number.
3. **Simulated water.** Looks best in a tech demo; too slow for phones and unpredictable in a fight.

## The place (map `breakwater`)
North is -z, the open sea is west (-x), the bay and District 9 are east (+x). People walk at y 0; the water lies 5 m below.

| z | Place | Rule there |
|---|---|---|
| 16 to -20 | The halt. The train on the east side, the guard post with the rifle | First wave, explained |
| -20 to -92 | Road deck, 18 m wide | Long view for the rifle, sea wall only 1.1 m |
| -92 to -128 | Machine hall of gate 1 | Dry. The motors start here |
| -128 to -186 | Low walkway under the raised gate, 13 m wide | Waves cross all of it, piers every 11 m. The gate comes down meanwhile |
| -186 to -262 | Boat yard, 40 m wide, with a stranded patrol boat | The machine gun, then the rush |
| -262 to -306 | The last gate | Closed by hand |

**Colours:** black-green sea, white foam, cold white lighthouse, sodium amber inside the hall, and the warm windows of District 9 across the water. No neon. Red stays with the enemy.

## Weapons
Both exist only here. The bag is lost when the wave hits the train, so the player starts with the pistol alone.

| | Undertow (`undertow`) | Monsoon (`monsoon`) |
|---|---|---|
| What | Heavy rifle, one shot at a time | Belt-fed machine gun |
| Colour | deep sea blue `#2b6bff` | white `#eaf2ff` |
| Harm | 96: a normal guard falls to one hit on the body, and the shot goes on into the one behind | 30 a hit, 12 a second |
| Rounds | 8 | 150 |
| Reload | 1.9 s | 4 s |
| Weakness | slow between shots | heavy to carry (0.74), wide spread unless crouched |
| Voice | a deep boom that rolls away over the water | a heavy, steady hammering |

They must stay different from the Meridian (fast and exact) and the Cicada (never runs dry, never reloads).

## Steps
| # | Step | What happens |
|---|---|---|
| 1 | Find a weapon in the guard post | The Undertow in its rack |
| 2 | Get to the machine hall | 9 guards on the road deck, the first wave |
| 3 | Clear the machine hall | 6 guards, a heavy |
| 4 | Start the gate motors | 30 s, both doors |
| 5 | Cross the low walkway | 5 guards, 3 drones, a wave every 17 s, the gate sinking on the left |
| 6 | Get to the patrol boat | 5 guards; the Monsoon on its deck |
| 7 | Hold the yard | Three landing boats, 60 enemies in under two minutes, at most 24 at once (12 on phones) |
| 8 | Get to the last gate | The rest of them |
| 9 | Close the gate by hand | Three turns of the wheel, then it falls as the biggest wave arrives |
| 10 | Look at the lights | The water stops. District 9 is still lit |

## Must not happen
- A wave that comes without warning, or that the player cannot get away from.
- A wave that wins the fight alone, so that hiding is the best plan.
- The sea costing so much that phones suffer: they get a coarser sea with fewer waves.
- A change to the other maps' weapons, light or enemies.

## Limits
As everywhere: 300 draw calls, 1.5 million triangles, 60 frames a second on a laptop; 240 and 0.8 million on a phone. The bot finishes with 0 to 2 deaths on average over at least 10 runs.
