# Nightline

A first-person shooter that runs in the browser. You are a courier carrying stolen data out of a rain-soaked cyberpunk city, north on the last night train through snowy mountains, down into the forest that feeds the city its power, up a ridge in a summer storm with a sniper rifle, and home over the storm barrier while the sea tries to take it.

Design and story: `docs/superpowers/specs/2026-12-25-nightline-design.md`. Read it before adding a mission. Phones and tablets: `docs/superpowers/specs/2026-12-26-mobile-design.md`. The death scene: `docs/superpowers/specs/2026-12-26-death-scene-design.md`. The great shot: `docs/superpowers/specs/2026-12-26-great-shot-design.md`. The forest and the fall: `docs/superpowers/specs/2026-12-26-treeline-design.md`. The two heavy weapons, in no mission now: `docs/superpowers/specs/2026-12-27-heavy-weapons-design.md`. The storm barrier: `docs/superpowers/specs/2026-12-29-breakwater-design.md`. The sniper mission: `docs/superpowers/specs/2026-12-31-longshot-design.md`.

## Commands
```bash
npm run dev        # http://localhost:5190
npm test           # rules: saving, collision, boost pads, big pads and falling, barge, gunship, pathfinding, train route, storm, searching guards, mountain edges, mission steps, gestures and lips, the hands, elbows and face of Paracetamol, touch controls, device, death scene, great shot, the fall, the valley, what enemies hear, what reaches the player's ear, the light of all lamps, the lamp shader, the glow, loose things, the same game at every frame rate, the order of the story, the heavy round, the heavy weapons, how people walk and turn, how joints bend when somebody falls, things on roofs, the automatic quality, how sharp a phone's picture is, the sea, its waves, the storm barrier and its rush, the med stim, marks on enemies and hurt drones, hits on air traffic and how it is heard, the last rounds by ear, the soft edge of smoke, highlights on brushed metal, the grain of wood, spoken lines and the lips that follow them, recorded reload sounds in time with the hands, recorded shots, jumps and last rounds that fit the guns and pads, the sound of the death and of a great shot, recorded drones, finds, stims, blizzard and sea in time with the game, guns made ready when they come out, hills, the scope, thunder and marksmen, the space bar, wind, bent trunks, grass and the train's windows, silent mode on an iPhone
npm run typecheck
npm run build      # typecheck + production build in dist/
```

**Live at https://nightline-ecru.vercel.app** (Vercel project `nightline`, team `night-line`). Publish only when the user asks, after the tests pass:
```bash
vercel deploy --prod --scope night-line
```
This uploads the folder as it is and builds it there. `.vercelignore` lists what stays out. Saves live in each browser, separately for the live site and `localhost`.

## What the game must always be
1. **Atmosphere first.** Every view should look good as a still picture: a light source, something reflecting it, and depth behind it.
2. **Gunfights are the core.** Every mission needs cover, more than one line of attack, and a reason to move.
3. **Places change how you play.** The train's shaking disturbs aim and footing; it is not decoration. New maps need their own rule like this.
4. **Progress is never lost.** Every objective is a checkpoint and saves by itself.
5. **Comfort is a setting.** Any new camera motion must be scaled by `settings.shake`. At 0% the train and running must not move the camera at all; only a quarter of the walking bob is left.

## Art style
- Stylised but believable: true proportions, true materials, rich light. Not photorealistic, never toy-like. Nothing the player stands next to is a plain box in one colour.
- **Everything seen is generated in code**: models, textures, signs. No downloaded assets. The only outside assets are the Chakra Petch font, and the sound, made with ElevenLabs at the owner's request: voices, every sound, the music. The sounds made in code stay as stand-ins for a recording that did not arrive.
- Always night. Light comes from things you can see: signs, screens, lamps, windows, muzzle flashes.

| Place | Main colours | Rule |
|---|---|---|
| City | near-black blue, magenta, cyan, amber | Wet ground everywhere. Screens on most tall buildings. |
| Rooftops | deep indigo, teal haze, magenta and cyan cloud below | Everything walked on is at y 0 with a drop round it. One huge light per roof: work lamps, billboard, violet garden, helipad. |
| Train inside | dark green, brick red, warm lamp yellow | The one warm place. Lamps fail in tunnels. |
| Train outside | cold blue snow, green aurora | Wind, no warm light except from the train. |
| Mountain | cold blue snow, black rock, green aurora | Warm light only from the train, the hut, the station and the lamps on the path. In a gust everything goes pale. |
| Forest | deep pine green, blue-grey fog, rust; sodium amber and blue-white arcs at the power station | Fog between the trunks and moonlight through the crowns. Army wrecks are dark olive under snow, so they read by outline. The hall is lit red until its breakers are closed. |
| Cedar wood | green-black, moss, wet bark, a trodden path between banks of real grass and ferns; violet-white lightning; sodium amber where Orison works | No snow, no neon, no drones. Warm yellow only at the train. The flash lights everything softly, and never more than twice in a second. |
| Storm barrier | black-green sea, white foam, wet grey concrete, cold white lighthouse; sodium amber in the hall | No neon. The warm windows of District 9 across the water are the only friendly light. Orison's boats are white, so they are seen coming. |
| Orison (the enemy) | clean white and blue; red when hostile | Their adverts look polite. |

- **Cars:** mix futuristic wedges with 1990s Japanese-style coupes, sedans and hatches. Original shapes only: no real badges, brands or model names, in the world or in text.
- **Signs:** invented shops and companies, in English and Japanese. Check that Japanese text is correct and short.
- **Interface:** a railway departure board. Amber on black, plain rows, yellow for whatever needs attention, red only for danger. In play, keep the middle of the screen empty.
- **Glow:** use `hdr(color, k)` with `k` above 1. If words on a sign cannot be read, it is too bright.

- **Shots are light.** Each gun has one energy colour (`WEAPONS.tracer`) for its flash, beam, hits and wall marks: cyan pistol, violet SMG, mint shotgun, yellow-green rifle, electric blue Cicada, white Bonsho, deep sea blue Undertow, white Monsoon, violet-white Raijin. Enemy fire is always red or orange, so the player can tell at a glance who is shooting.
- **Running is felt.** A sprint lands on each foot, rolls from side to side and swings the gun (`src/entities/gait.ts`). It fades while aiming, and firing brings the gun back up at once: it is there for the feeling, never to spoil a shot.
- **Hits read as electronics, not blood:** hexagons light up on armour, current runs over the body, and gear shorts out when somebody falls.
- **An effect must not hide the target.** The flash shrinks when aiming, and the SMG's stays dim because it repeats 14 times a second.
- **Shots sound like energy, with weight:** a falling `zap` over a low thump. Your guns are high and clean, enemy guns low and rough, so the ear can tell them apart as the colours do. All shots are recordings now (the player's in `src/sounds/shots.ts`, the enemies' in `things.ts`); what is made in code stands in when a recording did not arrive. In code the rifle alone does not fall: a dry crack, steel ringing on a level note, and its bolt. Keep that ring off 2349 and 3520 Hz, the ping of a head hit. Sounds that repeat a lot (shots, misses, hits) stay short and vary slightly.
- **The last quarter of a magazine is heard** (`LAST` and `runningOut` in `src/core/Audio.ts`), from the moment the counter turns red: a hollow ring over the shot, higher with every round, and the bolt staying open on the last. The shot under it never changes. Belts and rockets have none. Keep the ring over before the next shot and off the ping of a head hit.
- **Every place has its own echo** (`SPACES` in `src/core/Space.ts`), chosen in `Game.ambience` and built while the map loads. A new map needs its entry in `SPACES_OF` and `spaceAt`. The rifle keeps its own echo in the open: it was approved together with it.
- **Walls dull a sound, the head shades what is behind, far shots come late.** All of it is decided once, in `Sound.out`. What the player must react to (knife, charge, shell) passes `wall: 0` and never `big`, so nothing hides or delays it.
- **A new objective makes no sound**, and neither does the start of a mission: three bell notes used to ring there, and the owner had them removed. The HUD line and Paracetamol say it.
- **Loose things knock with `sound.impact(kind, at, strength)`**: `tin`, `glass`, `card`, `steel`, `plastic`, strength 0 to 1. `metal`, `wood`, `plastic` and the other surfaces without a strength are a shot landing.
- **Big pads cross gaps.** Same pink, with arrowheads for the way they throw and a ring where they land. A big pad and its ring are always both visible from the run-up.
- **Boost pads are pink** (`PAD_COLOR`), and nothing else the player can use is. Rings of light rise from them, so they are found at a glance in a fight.
- **Cars, cover and people** are sculpted: rounded sections, bevelled edges, seams, bolts, cloth folds. A plain box is fine for a wall, never for something the player stands next to.
- **Buildings:** no flat walls beside the player. Every front has relief (frames, ledges, balconies, pipes) and real-looking rooms behind the glass. What a shop holds follows its sign.
- **The sky is busy:** taxis, buses, haulers, racers, police, delivery drones, one airship. People see them from below, so detail goes on the belly. Red lamps in front stay reserved for enemy drones.
- **People:** guards come in three looks, so a group never reads as copies. Every enemy keeps a glowing visor or eyepiece (red for guards, amber for the heavy), so they can be found in the dark.

- **Anybody the player talks to must look alive:** breathing, blinking, eyes that find the player, lips that follow the words, a gesture for each line. They stand under a lamp, so they are found from across the street.

## Writing
Short, dry, spoken lines. One idea per line. People say what they need and nothing about how they feel. Buttons and objectives are plain instructions: "Clear the dining car", not "Eliminate all hostiles".

## Code map
| Folder | Holds |
|---|---|
| `src/core` | `App` (menus and flow), `Game` (one mission being played), `Save`, `Input`, `Audio` (makes every sound), `Space.ts` (walls, distance and the echo of each place, as numbers), `View` (renderer and effects, and preparing everything before a mission starts), `Occlusion` (dark corners), `Glow.ts` (the glow round bright things), `SoftEdge.ts` (smoke that fades where it meets something), `lampReach.ts` (our changes to the light shader of three.js), `Pace` (less sharp when frames come late), `tuning.ts` (the quality chosen for the player), `device.ts` (phone or computer), `touch.ts` (rules of the stick and the swipe) |
| `src/world` | Reusable parts: collision, pathfinding, batching, textures, signs, screens, sculpting, building fronts (`buildings.ts`, `facadeMaterial.ts`), cars, air traffic (`flyers.ts`; what happens when it is shot at and how it is heard: `airborne.ts`), cover (`props.ts`, `roofProps.ts`), falling (`falling.ts`), lights (`LightPool.ts` for the nearest lamps, `LampField.ts` for the soft light of all of them), wet ground, weather, the kiosk on the plaza (`plazaKiosk.ts`), what the city has built (`cityWorks.ts`: highway legs, kerbs, street lamps, the station hall), the glass panels used with E (`touchPanel.ts`), hills people walk on (`Land.ts`), small things that react to shots and feet (`loose.ts` for how they move, `looseThings.ts` for the kinds and where they are drawn), movement that is the same at every frame rate (`motion.ts`), the shine on brushed metal (`brushed.ts`), wood and woven cloth (`timber.ts`), things that stand in snow (`alpine.ts`), plants on cards (`foliage.ts`), the wind over a wood (`wind.ts`), grass and ferns made of real blades (`grass.ts`), the cedars (`cedarTree.ts`), army wrecks (`army.ts`), the power station (`powerStation.ts`), tools for big steel things (`forge.ts`), bumps of snow and rock seen from close by (`relief.ts`), the train from outside, with a lit cabin behind real windows (`nightline.ts`), the sea with its deck wave and spray (`Sea.ts`), the lighter build for phones (`detail.ts`) |
| `src/maps` | `city.ts`, `train.ts`, what moves outside the train, and `trainSnow.ts` (powder on the flatcar, nose of the engine); `skyline.ts` (roofs, lift, barge, train), `skylineStarts.ts` (its start and restarts, and what hides them from the guards), `stage.ts` (a place that slides as one), `highSky.ts`, `bargeRide.ts` (the flight as a table); `mountain.ts` (layout), `mountainScenery.ts` (sky, valley, ground, snow), `mountainShape.ts` (heights and edges), `storm.ts` (the gusts); `valley.ts` (layout), `valleyScenery.ts` (ground, cliff, trees, stream, fog), `valleyShape.ts` (heights, edges, paths, where trees stand); `breakwater.ts` (layout, gates, boats), `breakwaterScenery.ts` (sky, town, lighthouse, gates, crane, boats), `breakwaterShape.ts` (decks, walls, cover and boats as numbers), `tide.ts` (when a wave comes and what keeps it off); `cedar.ts` (layout), `cedarScenery.ts` (ground, rocks, towers, relay, train halt), `cedarShape.ts` (hills, paths, hides, trees as numbers), `thunder.ts` (when it flashes and rolls) |
| `src/missions` | One file per mission, plus `MissionRunner` and `rush.ts` (the three landings of the barrier as a table, and who leaves a boat in which order) |
| `src/entities` | Player, enemies, how people look (`figures.ts`), Paracetamol, the contact (`mako.ts`; gestures and lips in `acting.ts`, arms in `makoArms.ts`, clothes in `makoCoat.ts`, face and hair in `makoHead.ts`, bare hands in `hands.ts`), drones, weapons, effects, how a guard searches (`hunt.ts`), the marks shots leave on people (`wounds.ts`), the death scene (`lastLook.ts`), the long headshot seen from outside (`greatShot.ts`), the fall and waking up (`plunge.ts`), what enemies hear (`hearing.ts`), how people start, stop and turn (`stride.ts`), how far joints go when a body falls (`joints.ts`), the knife runner (`chase.ts`, `runnerLook.ts`), torches (`torch.ts`), the Meridian rifle (`meridian.ts`), the two heavy weapons no mission uses now (`cicada.ts`, `bonsho.ts`; the round is in `rocket.ts`), the two guns of the barrier (`undertow.ts`, `monsoon.ts`), the sniper rifle (`raijin.ts`), what is seen through it (`scope.ts`), the enemies on towers (`marksman.ts`), the med stim (`inject.ts`), the gunship (`gunship.ts` flies and draws it, `gunshipMind.ts` decides), help with aiming by thumb (`aimHelp.ts`) |
| `src/sounds` | The recorded sounds as small MP3s: `reload.ts` (one for each movement, with its loudness and the moment of the loudest click), `shots.ts` (shots, jumps, last rounds), `ready.ts` (a gun made ready when it comes out, and how far its bolt is back meanwhile), `scenes.ts` (the death, the great shot), `world.ts` (drones, finds, the med stim, the blizzard, the sea), `things.ts` (everything else: enemies, hits, glass, feet, doors, machines, traffic, music) |
| `src/voice` | The spoken lines: one small MP3 each, and `lines.ts` with their text, the time of every word and how they were directed |
| `src/ui` | HUD, menus, touch controls (`TouchPad.ts`), CSS |
| `src/dev` | Test bot and still camera (`look`). Never imported in a production build |

### Rules that are easy to break
- **Shadows are automatic.** `shadowed()` marks every opaque lit mesh. The best lamp near the player casts them (`LightPool`, one spot light that takes over most of that lamp's light), and so does the moon where a map calls `lights.castMoon(light, metres)`. Set `mesh.userData.noShadow = true` on small dressing, far scenery and anything moved in a vertex shader. Shadow maps are drawn once a frame by `View`, never by the puddle mirror.
- **Corners are darkened on screen** (`src/core/Occlusion.ts`), so parts must really touch: a gap of a few millimetres shows.
- **Never use `MeshPhysicalMaterial` clear coat.** It lights every pixel twice and doubled the frame time. Paint, carbon and ice get their coat inside `modelMaterial`.
- **Each entry of `SURF` needs its own roughness**, at least 0.01 from the others: the shader recognises a surface by it.
- **Brushed metal smears a highlight across its scratches** (`src/world/brushed.ts`), on `steel` and `alu` within 1.8 m of the eye, on computers only: in practice the gun in the hand. The scratches run along the z of the model, so build long parts along z. It changes the light shader of three.js for the one model material: after an update of three.js run `tests/brushed.test.ts`. Compare with `BRUSH.value = 0`. Wider than now and the guns look like dull plastic.
- **Wood is `timber(kind, finish)` and cloth to sit on is `woven(weave)`** (`src/world/timber.ts`): pine, grey, oak, walnut, mahogany or painted; raw, oil or varnish; plain, herringbone, diamond, stripe or wool. Use the named ones (`OLD_WOOD`, `PAINTED`, `OAK`, `WALNUT`, `MAHOGANY`, `PLANED`, ...). `SURF.wood` is sawn pine, for crates. The colour of the part is the shade. Choose by age and use: what stands in the weather is grey, what hands touch is oiled, what is dear is varnished.
- **The grain runs along the longest side of a part.** Pass `grain` where that is wrong (a square panel, a short thick block). Build planks one by one: each gets its own figure from its place.
- **The second number of `surf` is packed for wood** (kind, finish, own number, way of the grain). Never change it by hand, and turn a finished shape with `turned`, not with `applyMatrix4`, or the grain stays behind.
- **Panels of the carriage go through `Assembly.panel`**, in the wood of that car (`kind` in the palette). Carpets are `tufted`. The torn paint and dark rings were toned down on purpose: strong contrast looks like zebra stripes from across a room.
- **Compare wood and cloth with `WOOD.value = 0`.** It costs up to 0.5 ms a frame where wood fills the picture. Lines fade by the size of a pixel, or they flicker while walking.
- **Edge wear on steel and armour comes from rounded edges** (`bevelBox`, `profile`, `tube`). A sharp edge gets none.
- **Hits go through `damage.shot`** (`src/world/damage.ts`), and things that break are listed in `map.breakables`. A map that does not return the list has nothing that breaks. A pane needs its own box, separate from the wall.
- **`probe` on a map** takes a picture of the finished place, once, for metal and glass to mirror.
- **A step may name its own `map`** (`Objective.map`). `MissionRunner` saves, calls `onTravel`, and `App.travel` builds a new `Game` there while the screen is black. Steps before it ran on another map, so their `leave()` must not touch this one.
- **`leave()` must finish the world on its own** (doors open, barriers down). Continue calls it for every earlier objective without calling `enter()`.
- **Build static shapes through `Batcher`**, using the shared `materials`. One mesh per object would mean thousands of draw calls.
- **Detailed shapes go through `Sculpt`** (`src/world/sculpt.ts`) and the one material `mats.model`. Each part picks a surface from `SURF`, so a whole car or limb is one draw call. Do not add a material per surface.
- **`Sculpt` positions are centres; `Batcher` positions are undersides.**
- **Solid boxes must match what is drawn.** Change the shape of cover and its `world.add` together. A box lower than 0.45 m gets stepped onto.
- **Guns:** cut frames and stocks with `profile()` from a side view, points as [z, y]. The player sees the left side, top and back, so put detail there. Keep `muzzle` and `sight` true to the model, keep stocks low so they do not block the view when aiming, and leave the magazine and slide as separate parts.
- **Reloads are tables** in `src/entities/reload.ts`: poses of gun, left hand, magazine and slide by share of the reload, with the sounds in the same table (`tests/reloadSound.test.ts` checks that each click falls when its part goes home). Change the time in `WEAPONS`, the movement in the table. Start and end at rest; `tests/handling.test.ts` checks both.
- **Reload sounds are recordings** (`src/sounds/reload.ts`), except on the Bonsho, whose sound is made in code. A sound starts before its loudest click (`hit`), so after changing a movement or a reload time move its start as well. The Undertow plays the Meridian's clips slower (`slow` in `WEAPONS`). Keep a click 5 dB or more above rain and sea, and no louder than a shot. When a recording is missing, the old sound made in code plays.
- **A gun is made ready when it comes out** (`READY` in `src/sounds/ready.ts`), each with its own recording: slide, bolt or pump once back and home (`rack`), home with the loudest click (`hit`). It costs the player no time: the first shot or the next gun ends the sound, so never make drawing slower for it. With an empty magazine the reload follows at once and there is no such sound. The two heavy weapons are heard but show no movement. Keep it as loud as the bolt of a reload.
- **Shots are recordings, two or three takes of each gun** (`src/sounds/shots.ts`), never the same twice running. A take must have died away by 12 dB or more when the next shot of an automatic gun lands, or a burst blurs: cut it, do not only turn it down. They are dry, because `Space.ts` adds the echo; the valley and the swells of the sea are still made in code, and so is the bell of the Bonsho.
- **The Cicada is still one loop**, laid from its recorded shots (`rounds` in `Audio.ts`) and made again when they arrive.
- **The sound of a jump lasts as long as the flight** (`PADS`), so change it with `BOOST`. `land` ends it early.
- **The ring of the last rounds is one struck tube**, tuned to the `note` of each gun by its speed. Its loudness was approved by the owner: keep it.
- **The bullet of a great shot is loudest at its end**, so it is started to end when it lands (`flight`). The death has air but no voice: nobody says who the courier is.
- **Measure a sound in an `OfflineAudioContext` from half a second in** (`suspend`): the first moments fall into the mixer's own fade-in and read 10 dB too quiet.
- **Ordering a sound from ElevenLabs:** say what kind of gun it is, its character, and how long the movement takes in the game, and set `duration_seconds` to match. Without the time a click came back three seconds long.
- **Never name a person in the order for a sound that is not a voice.** "Enemy soldier goes down" gave the kill sound a garbled voice, although the order said "no voice". Describe the thing ("a power pack shorts out") and look at a spectrogram: bands that bend in separate syllables are speech.
- **The sounds of the world are a table** (`src/sounds/world.ts`): how long and how loud each is. Weather is loaded only on its own map (`worldFor`), and what is missing is replaced by the sound made in code. Loudness belongs in `gain`, never in the call.
- **Everything else recorded is in `src/sounds/things.ts`** and played with `Sound.thing(o, name)`, which picks another take each time and returns null when there is none. `on` names the maps that load it: a scene that starts on one map and ends on the next needs both (the fall out of the train is heard on the mountain). `gun` loads a sound with the weapon it belongs to, on any map. Each `gain` was set by measuring the recording against the sound made in code, to within about 2 dB; measure again after cutting a new one.
- **The ping of a head hit is a recorded bell tuned to 2349 Hz** (`ping`). Nothing else may ring there.
- **Backgrounds** (`bed`) play a recording where the map has one (`BEDS`) and filtered noise where it has none. A recording has its own colour, so its filter is opened further.
- **The music is two loops of the same 16 bars** (`SCORE`, 104 beats a minute, D minor): calm and fight start together, and `heat` fades one into the other. A new piece needs the same bars, tempo and key, and is checked against the beat before it is cut. It fades by itself when nobody calls `update`.
- **A loop has its first half second once more at its end** (`LAP`), because an MP3 has no exact beginning. Cut a new one the same way, or it clicks each time round.
- **At most three drones are heard flying** (`BUZZ`), called every frame with all of them (`Sound.drones`). One drone stays under the shot of a guard, or the hum hides who is shooting. A drone that is `hurt` stutters.
- **The gust and the wave are as long as their warnings**: `storm-rise` is loudest after `GUST_AT` (`STORM.warn`), `wave-rise` lasts `ROAR` and the wave breaks at its end. Change one and recut the other; `tests/worldSound.test.ts` checks both.
- **`Sound.quiet` must stop everything that goes on by itself** (`coming`, `buzz`, `skies`, `band`), or a storm is still heard in the menu.
- **A med stim is a table too** (`WAY` in `src/entities/inject.ts`), 0.7 s long: both hands take the gun down out of the picture, come up without it, press the injector into the left forearm, go down again and bring the gun back. The gun is never seen while the hands work. Nobody can shoot, aim, reload or change guns meanwhile, and the health comes when the needle is in. It works for every gun by itself. Look at it with `look.hands(id, { stim: 0.55 })`.
- **The left hand is its own group** (`WeaponModel.hand`) and the screen on the gun (`counter`) shows the real rounds left. Keep both out of the sight line: check with `look.hands(id, { aim: 1 })`.
- **Call `bake()` once per object** after adding its parts, so corners and seams are darkened. Things nobody gets close to use `s.plain = true` for sharp boxes with a quarter of the triangles.
- **Cloth folds are tables of `Fold`** read by `drape` in `foeParts.ts` (the sleeve: `drag` in `hands.ts`; Paracetamol's coat: `pull` in `makoCoat.ts`), hanging pleats are `pipes`. What is strapped over cloth lists its heights in `tight`, or the folds come through the strap.
- **Two `SURF` values must not meet inside one triangle.** The values between them belong to other surfaces and show as specks.
- **Armour is made with `plate()`**, a piece of the body's own curve standing off it. Do not put boxes on limbs.
- **`makeMaterials({ wet, rim })` sets the weather** for every model: raindrops and soaked cloth in the city, none on the train.
- **Facade textures are 8 bays by 16 floors** (`BAY` 2.5 m, `FLOOR` 3.2 m). Shift them by whole bays and floors only, or windows will not match their frames. Shops are 4 m wide. Room shaders need walls square to the world.
- **Hang screens and signs first.** They add themselves to `keep`, and `dressFront` then leaves room for them. Window frames and balconies go in the `small` batch, which puddles do not reflect and which is hidden beyond 75 m.
- **`Batcher.build(metres)` cuts a map into blocks**, so what is behind the player is not drawn.
- **Air lanes must keep clear of walls.** The paths in `flyers.ts` pass between or above the buildings in `city.ts`; the skyline leaves the lane over the highway open.
- **An enemy is one skinned mesh on named bones** (`Body` in `src/entities/figures.ts`). `Body.pose` moves the bones by name. The hit boxes are in `Enemy.ts`, so keep the head between 1.5 and 1.84 m.
- **Paracetamol (called `mako` in the code) acts from tables** in `src/entities/acting.ts`: hand positions, head and face by share of a gesture. Start and end at rest; `tests/acting.test.ts` checks this and the lips. Give a line its gesture with `act` in `g.say(...)`. Place them with `g.meet(x, z, yaw)`; `hide` and `rise` handle a fight.
- **The hands of Paracetamol stay out of the coat, and the elbows stay human.** `reach` in `makoArms.ts` pushes hand and sleeve out of an outline of the coat (`CHEST`, `SKIRT`). `tests/mako.test.ts` measures the drawn hands and sleeves against it in every gesture, from every gesture into every other, hiding and running. Change the coat and the outline together.
- **A gesture that is broken off blends into the next** over half a second (`OVER` in `mako.ts`, `mix` in `acting.ts`). Without it the arm jumped.
- **The face of Paracetamol casts no shadow** (`noShadow`): on a surface this small the shadow map left smudges. The highlight in the eye must stay under a closed lid.
- **Faces blend between shapes** (`makoHead.ts`); clothes and hands move on bones. A shape may move points but never add or remove any, whatever the expression.
- **A lamp with `matters`** stays a real light from further away. Only for somebody the player must find: it takes the place of another lamp.
- **Drones** (`src/entities/drone.ts`) are two meshes: the body and one `InstancedMesh` of four rotors, in that order. Red lamps face forward and white ones back, so the player can tell which way one is looking. A wreck's lamps go out (`goDark`), so a lit drone is always a live one.
- **Boost pads** (`src/world/boost.ts` for the rules, `pads.ts` for the look) are the way out when the player is taking damage. `leap` is for open places, `dash` for under a train roof. They throw the player the way they are running. Enemies hit a flying player a quarter as often, and the player's own aim is not made worse. Creeping, aiming or crouching across does nothing. Add them in a map with `pads.add(kind, x, z)` before `props.into(...)`.
- **A pad needs a way past it** and stands near a fight, never on an objective's spawn. A leap must peak under 3.2 m, or the player can get onto ledges and carriage roofs. Close off any new open place next to a roof, as at both ends of the flatcar.
- **A body must never be pushed through a wall.** `CollisionWorld.move` refuses corrections larger than the body, and treats a crate with too little room above it as a wall. Keep both: without them, jumping on a crate threw the player out of the train.
- **What the player stands on is never a wall** (`cramped` in `Collision.ts`). Whoever stood up beside something that hangs at head height used to sink through the floor. On the barrier anybody who still ends up in the sea is put back.
- **Guns are accurate on purpose.** An aimed burst must stay on a guard at 20 m without the player correcting it. The gun may jump on screen, but the aim springs back. The train's shaking is what spoils aim, not the gun.
- **Movement must not depend on the frame rate.** Move with `glide` and `rise` from `src/world/motion.ts`, never `speed * dt` after a `damp`. Times between shots are whole sixtieths of a second. `tests/frameRate.test.ts` compares 30 to 240 frames a second with 60.
- **Loose things stop nobody.** They are never in the collision world, in paths or in the way of a shot or a look. Put them down with `loose.put` after everything solid is there, before any stage moves, and not on pads, in doors or where a mission starts. Give `rise` where the drawn floor lies above the solid one (snow, planks), or flat things sink.
- **A new kind of loose thing** needs `mid`, `rings` or `points`, and `core` true to its model, with nothing below the floor it is made on; the test checks that. The map calls `loose.see(eye)`: only what is near is drawn, so do not switch these meshes yourself.
- **Shots leave marks on people** (`src/entities/wounds.ts`), eight on each body, drawn by the material `mats.foe`. They are stored on the body at rest, so they follow the plate or sleeve they are on, also in a fall. They travel as extra bones at the end of the skeleton: a new bone goes into `NAMES`, before them. Lamps, eyes and faces take no marks.
- **What a hit sounds like comes from the surface** (`matterOf` in `wounds.ts`): plate, cloth, glass or metal, from the roughness in the model. Keep all four within 5 dB of a hit without one; the ping of a head hit stays on top.
- **A drone below two thirds of its health is `hurt`**: soot, one front rotor dragging, thin smoke, sparks. Its eye stays lit until it is down. Soot turns down the shine (`surf` y and w), never the first number, which names the surface.
- **Air traffic can be shot at but never falls** (`src/world/airborne.ts`): sparks, a rock out of its lane on a spring with limits, smoke after three shots. The limits keep it clear of the walls: do not raise them without looking at the lanes. It never counts as a hit. A map returns its `flyers`, or shots pass through and nothing is heard.
- **At most three engines are heard overhead** (`Sound.traffic`), quieter while somebody fights. They fade by themselves when nobody calls. Keep them under the rain.
- **A spoken line is found by its text** (`src/voice/lines.ts`). Change the text in a mission and it needs a new recording, or it is only read. Paracetamol speaks all of his lines, in every mission; the test names any that has no recording. The conductor is only read.
- **Paracetamol's voice is "Rai" from ElevenLabs** (`Cx1u6YPIa1SPiAbYj3gJ`, model `eleven_v4`): a dry, tired young man. Keep that voice for all lines, directed with tags that are noted in the table. Several lines can be spoken in one take with `[long pause]` between them and cut apart. Even out the loudness as in the others (-20 LUFS, a shout -18), or quiet words drown in the rain.
- **A voice comes from the mouth within 14 m and from the radio beyond that** (`Sound.speak`, called every frame). Nobody calling means silence, so a pause stops it and it goes on at the same word. Rain and music step back meanwhile. Recordings are fetched while the mission loads (`mission` in the table), never in play. A mission does not end before he has finished.
- **New effects go through the pools in `Effects.ts`** (`beams`, `glyphs`, particles). Each pool is one draw call however many shapes are alive. Do not add a mesh per shot, or more flash lights than the three there are.
- **Never keep geometry in `userData`.** `clone()` copies it through JSON and breaks it. Use a `WeakMap`.
- **In the valley enemies go by ear** (`src/entities/hearing.ts`): a map with `muffle` has it, the others do not. A shot there wakes only who hears it. The board on the HUD must always say what the ears would.
- **Trunks people walk between come from `trunks()`** in `valleyShape.ts`, with their crown above 4 m. Lower branches would hide the player from the picture but not from the enemies.
- **The ground of the valley is painted once** from the boxes and trees (`paintGround` in `valleyScenery.ts`): red is mud, green is trodden snow, blue is concrete. Paths are the lines in `valleyShape.ts`; change them there and mud, trees and undergrowth follow.
- **The fall and the waking are plain functions of time** at the top of `src/entities/plunge.ts`. While `Game.scene` is set nobody can be hurt, and the mission and the player wait.
- **Lamps go through `LightPool`.** Only the nearest few are real lights. Do not add `PointLight`s to a map.
- **Every lamp also lights its surroundings softly** through `LampField`: a coarse grid of the light of all lamps, straight and thrown back once, which walls stop. It is filled while the map loads and follows lamps that are switched. On at Medium and High on computers only. A lamp that is a real light is left out of it, so nothing is lit twice.
- **A lamp near snow or a pale wall burns a white hole into it.** Less than 1 m away keep `power` near 10, and lift the light off the bead with `drop`.
- **Our changes to the shaders of three.js are in `lampReach.ts`.** After an update of three.js run `tests/lampReach.test.ts`: if they no longer fit, the game looks right but runs far slower.
- **Brightness has three limits, and light must never hide what stands beside it**: what goes into the glow (`CEILING` in `src/core/Glow.ts`), what a surface mirrors (`MIRROR_MOST`) and how strongly lamps light it (`LIT_MOST`, both in `lampReach.ts`). Without them a machine seen from the side, a lamp in a tent or a flash near a wall turned half the screen white. Do not raise them to make one thing brighter.
- **The glow is as wide on every screen** (`glowShares`). The blurs of three.js count pixels, so on a phone the same glow used to cover four times as much of the picture.
- **No hardware edge smoothing (MSAA).** It lit every pixel of every edge four times and cost more than everything else together. The picture is drawn into the target of `WorldPass`, edges are smoothed after the tone mapping (`SMAAPass`), and a sharper picture comes from `ratio` in the table of qualities at the top of `View.ts`.
- **Effects read the depth of `WorldPass`.** Never draw the scene a second time to get it.
- **Smoke fades where it meets something** (`src/core/SoftEdge.ts`), on computers only. The depth cannot be read while the picture is still drawn into it, so it is copied once, just before the smoke, and only in frames that have any (0.2 ms). Another effect that wants it takes `...SOFT` and `softly(metres)`, and must be drawn after the smoke. The copy belongs to the view: `free` must not dispose it.
- **A sheet of signs can be full.** The console says so. Give new pictures a sheet of their own: `new SignAtlas(width, height)`.
- **After changing solid boxes during play, call `nav.rebuild()`**, or enemies walk into walls.
- **Leave at least 1 m between solid objects** where people should pass. Pathfinding treats narrower gaps as closed.
- **Invisible edge walls need `{ bulletproof: false }`**, or bullet marks hang in the air.
- **The train never moves; the outside does.** Train sections are multiples of 80 m (`CHUNK`). The player walks towards -z.
- **On the roofs the player never moves with anything; the world does.** Each place is a `Stage` (`src/maps/stage.ts`). Add its boxes, lamps, pads and ground through the stage, or they stay behind when it slides. Only solid stages count for `world.ground`, so call `refresh()` when that changes.
- **`world.ground` lists what can be stood on.** With it set, paths keep 0.6 m from every edge and a fall of 9 m brings the player back for 20 health, never below 15 (`src/world/falling.ts`). Two pieces that touch need a third laid over the seam, or the seam counts as an edge. Maps without edges leave it null.
- **A gap is 13 m and the far roof at least 16 m wide**, or a big pad misses it. Use `sure: true` for a narrow target (barge, train): it lands exactly on `to`. `tests/skyline.test.ts` tries every run-up.
- **`reach` and `theirAim` on a map** say how far enemies shoot and how well. Open maps need them, or guards duel across gaps nobody can close.
- **The barge is a table** (`TURNS` in `src/maps/bargeRide.ts`). A turn is announced 3 s ahead by horn and board, and crouching must always be enough to stay on.
- **The gunship can be hurt properly only while it turns away** and its engines glow amber. Keep cover on every side of the helipad.
- **The storm is a table** (`STORM` in `src/maps/storm.ts`): timing, how far guards see, wind and thickness of the air. The player's view and the guards' view must change together; `tests/storm.test.ts` checks that. Weather in the picture comes from `storm.strength` only.
- **The mountain is flat where people walk** (y 0, between `edgesAt(z)`). The climb is told by the valley sinking (`climb`), the slopes and the height signs. Change an edge in `mountainShape.ts` and the walls, ground and stakes follow.
- **Moon shadows are painted** by `paintGround` from the solid boxes, once, when the map is built. Anything solid gets one by itself; something that moves gets none.
- **A lamp on the mountain is a `bulb`** in a group (`halt`, `fire`, `hut`, `route`, `station`), so a mission can switch it. It adds the light, the bead and the glow that carries through a gust.
- **Clear ground needs something to hide behind before a gust ends.** Guards see 46 m again at once, so keep cover no more than 12 m apart.
- **The death scene goes on behind its menu.** `Game.last` is set when the player dies, `over` only when the menu comes (`MENU_AT`). From then on `Game.update` runs the world and the scene, but no HUD, no mission and no player. Its timing and camera are plain functions at the top of `lastLook.ts`.
- **Nothing may hide the body.** Whatever is over 2.15 m above it is cut away, through the camera's near plane. After changing a roof, an awning or a start point, look at it with `look.death()`.
- **The great shot is "Headshot animation" in the settings** (`showShots`). Off means no scene at all, only the ordinary hit.
- **A great shot stays under 3 s** (`DONE` in `greatShot.ts`): it interrupts a fight. While `Game.feat` is set, the player and the mission stand still and nobody can be hurt except the target.
- **The hit waits for the bullet.** Everything it does is in `land`, called once at `LAND`. The target gets no time until then, or the bullet would miss the head.
- **`GreatShot.place` may find nothing.** Then there is no scene. Never show one from inside a wall.
- **New things that appear in a fight go into `Game.ready`**, which is drawn once while loading. Preparing a new shader in play costs a quarter of a second.
- **`Fall` takes the ground under each joint** as an optional function. Its speed is per second, so slow motion works; keep it that way.
- **A falling body is points and rods, and `joints.ts` keeps it human**: shoulder, elbow, hip and knee are judged from their own upper arm or thigh, never from the chest alone. A correction must go through `keepMomentum`, or the body spins by itself. The arms are light and drop first (`dropArm`).
- **A falling body leaves the place it stood on**, up to 6 m when a blast throws it. `Body.round` is the ball the camera goes by, and `Fall` takes it along. Whatever else moves a body away from its `root` must do the same, or it vanishes at the edge of the picture.
- **Every fall moves in whole steps** (`STEP`), also in slow motion. With tiny steps each correction hits many times too hard and arms fly up.
- **A point pressed into a wall has no ground** (`shut` in `Fall`): a ray from inside a wall finds its top, and the body used to climb onto the train.
- **Yaw 0 faces -z.** Units are metres and seconds.
- **No game keys on Ctrl, Cmd or Alt.** Ctrl+W closes the tab in most browsers.
- **`screenMaterial()` is shared by all maps.** Never dispose it.
- **Changing the shape of the save:** raise `version`, convert old saves, and add a test. A save that cannot be read is ignored, never a crash.

- **The rifle's reticle is worked out from the view direction**, not painted on the glass, and stays in `Game.ready`. Yellow-green looks twice as bright as violet: keep its flash and screen dim.
- **The launcher's reticle shows where the shot goes** (`uWay`, from `Player.wander`), not where the model points. While the Cicada is aimed, nothing but its thin mast may stand less than 4 degrees below the sight: it was made for shooting down from a platform.
- **A runner never fires and never pushes.** It raises its knife 0.4 s before it strikes: that moment must always be visible and long enough to step aside. At most two strike at once.
- **The runner's numbers are in `CHASE`** (`src/entities/chase.ts`). After changing them measure again: standing still it always cuts, walking nearly always, strafing about one time in three, stepping aside as the knife rises almost never. Its hit boxes follow the head bone.
- **`runnerLook.ts` and `figures.ts` import each other.** Use the other's constants only inside functions.
- **Army wrecks (`army.ts`) and the power station (`powerStation.ts`) bring their own `solidsOf`, lamps and anchor points.** Place them through `obj()` in `valley.ts`, in quarter turns only. Look at one with `look.night(name, from, to, { boxes: true })`.
- **A tube must face outwards.** Trunks once faced inwards and the moon lit them from behind, which only showed where nothing cast a shadow: on phones.
- **Trees carry their far version in the same shape** (`thinFar` in `forest.ts`): the far triangles follow the near ones, and shadows always use them.
- **`scene.userData.coarse`** draws heavy blocks from a coarse copy beyond that many metres, on computers too. Every map asks for it. `app.view.blocks.pairs` must not be empty there: once it was, and nothing in the picture showed it. It also stops casting shadows from models beyond 26 m, because the moon's are painted.
- **Nothing slow in the first seconds of play.** What needs preparing (masks of windows, first use of an effect) belongs in a constructor or in `Game.ready`.
- **Everything is drawn once behind the loading screen.** `Game.prepare` fills the light grid, builds all shaders (`View.prepare`), draws one of each kind of object into a tiny picture (`View.warm`), then takes the picture for `probe`. A new kind of enemy or thing that only appears later goes into `cast()` in `Game.ts`, or the game stops for up to 2 s when it first appears. Check that `renderer.info.programs.length` does not grow in play.
- **What is made only for the loading screen must be freed with the mission** (`extras` in `Game.ts`). It is no longer in the scene by then, so `disposeMap` does not find it. `renderer.info.memory` must be the same whenever a mission is loaded again.
- **`app.instant` skips that preparation.** The bot sets it. Do not judge smoothness from a bot run that has just started.
- **`SURF` roughness 0.64, 0.73, 0.2, 0.18, 0.61, 0.85 and 0.835 are taken** by `wreck`, `poured`, `porcelain`, `eye`, `face`, all wood and all woven cloth. The second number of `wreck` is its rust.
- **A hole in a long plate made with `profile` can close.** Build two halves.
- **Shadows of plain things must not look at pictures.** three.js shares one shadow material and leaves the picture of the last leaf or fence on it, so a new shader was built in mid-play. `solid` in `LightPool.ts` clears it; keep it when a mesh gets its own `onBeforeShadow`.
- **The heavy weapons are in `HEAVY_ORDER`, not in `WEAPON_ORDER`**. No mission uses them now; the owner wants them kept, so do not delete them, their sounds or their tests. To use them, give a map a list with them in `GUNS` (`Game.ts`) and put them in its `kit`: models, sounds and the first round in flight are then prepared by themselves. `Player` takes the list of guns as its third argument; a save with other guns falls back to the kit of the mission (`Game`).
- **`weight`, `spin`, `sway`, `shove`, `belt` and `rocket` in `WEAPONS`** make a gun heavy. Without them nothing changes. `tests/heavy.test.ts` holds what they should feel like.
- **A map people climb on gives `NavGrid` its `floor(x, z)`.** Cells more than 0.5 m apart in height are not neighbours, and the side of whatever people stand on is a wall. Ask for the way to somebody by their place on that floor, never by the nearest free cell.
- **An enemy counts as stuck by how far it got, not by how fast it wants to go** (`walkOn` in `Enemy.ts`). Others push it off its way, and it would run into a wall for ever.
- **Drones that come off a boat get a `lead`**: they fly there first, low. At their usual height they stay hanging behind the hull.
- **A mission that was taken out goes into `GONE`** (`Save.ts`) with the one that follows it, so an old save goes on there instead of offering nothing. `tests/story.test.ts` holds the order of the story. Proving Ground was removed on 2026-12-31 because holding a platform through rounds did not fit the game; `9139c57` is the last commit that has it.
- **Ice under floodlights stays dull** (roughness from 0.5). Any smoother and every lamp burns a white hole into the ground.
- **Light is the same at every quality.** With shadows off the moon keeps one still, coarse shadow (`holdStill` in `LightPool.ts`), or it shines through roofs and into the train. Do not switch that off to save time: it is drawn once.
- **What moves sets `userData.moves = true`**, so it stays out of the still moon shadow. Everything else is in it.
- **How many lamps are real lights depends on the quality** (`LAMPS`), and the quality chooses itself (`settings.auto`, `tuning.ts`) until the player picks one in the menu.
- **What the player works with E is a `TouchPanel`** (`src/world/touchPanel.ts`): glass that lights up, a ring that fills, green when done. Its case comes from `panelCase`. Pass it as `panel` to `g.interact`; anything without glass gives `spot`, the exact point the hand reaches for. Without either the hand points at the air. Finish the glass in `leave()` too.
- **People do not change speed or direction at once** (`stride.ts`). They lean into a start, brake before the end of the way, turn into a run and step back when hit. After changing it measure the deaths again: it changes how often they stand still to shoot.
- **Snow on a rock is a sheet that dips into the stone at its edge** (`alpine.ts`). Where it would end in the open it must sink, or it stands off as torn triangles.
- **How round a thing is depends on its size.** `rod`, `ball`, `limb`, `bar` and `spun` ask `sides(r, seg)` for enough sides that no corner shows, cloth asks `rounder` in `foeParts.ts`. Both do nothing on phones. Give `seg` as the least, not as the most.
- **Drifts are ground, not models.** `drift` and `bank` hand a `swell` to `Sculpt.lay`; where a map sets `s.drifts` (the valley and the mountain) they are drawn with the material of the floor (`heapMeshes`), so no edge shows. Its radii are half widths and it reaches 1.3 times as far. Nothing solid stands behind it: keep drifts higher than 0.2 m 2.5 m away from every spawn, or whoever dies there lies under the snow.
- **`r()` in `city.ts` decides the whole street.** One call more or less and every building, sign and car changes. A new part takes its variation from its own place, or from its own `seeded`.
- **Rain stops where `Weather` is told `dry`**: boxes with a roof height. A new roof in the rain needs its entry.
- **The platform behind the station hall is seen through glass only** and is hidden while the player is south of the highway.
- **Lamp light on the moving things outside the train is painted** into the third surface number (`surf.z`, at most 0.49) by `piece` in `trainParts.ts`: they pass too fast for real lamps.
- **The powder on the flatcar is not hit by shots** (its `raycast` is off), so marks land on the planks.
- **On the roofs blossom, ferns, ivy and herbs are cards** (`Foliage` in `src/world/foliage.ts`; plants in the cedar wood are shapes, see `grass.ts`) with one shared picture and one material that is never disposed. They cast no shadow (`noCast`): the core inside a crown does. Thick leaves stay with `leaves`. A map that has any calls `breathe(time)`.
- **The sea of cloud is one volume walked in steps** (`CloudSea` in `highSky.ts`), 14 on computers and 8 on phones: more steps cost time on every pixel of sky. A neighbour's roof below y -15 drowns in it.
- **An air plant has three looks in one box** (`ventKind`). Only `fans` gets blades from the map. `tests/roofProps.test.ts` holds all three, and the bales, to their solid box.
- **`pipe` holds itself to a wall at z 0.** Anywhere else pass `brackets: 0` and draw the clamps yourself.
- **Only carriages near the player have people and seats** (`cars` and `carsFar` in `skyline.ts`): 18 full ones cost half a million triangles.
- **What a stage hides while it is far overhead is in its group `high`**, because `Blocks` switches the meshes inside by distance.
- **Rocks are `crag` on both snow maps.** The mountain passes `split`: broken blocks grown together, for rocks that serve as cover. They must fill their solid box, or shots stop in the air beside them.
- **Ice does not mirror the general picture of the surroundings** (`indirectSpecular` in `groundMaterial`): it lay on the lake as patches of orange and rainbow.
- **A power of a cosine needs `Math.max(0, …)`.** Just past a quarter turn it is a hair below zero, the point becomes NaN and half the shape is missing. The console says "Computed min/max have NaN values".
- **People have a coarser body for far away** (`far` in `figures.ts`). `Enemy.seenFrom` swaps it by the distance to the camera, not to the player: the great shot films far targets from close by. Do not change one body without the other; both come from the same function.
- **`DETAIL.reach` brings the coarser versions nearer** at Medium and Low, for trees, machines and people. New things with a far version must multiply their distance by it.
- **Corners are darkened from the middle of real depth pixels** (`at` in `Occlusion.ts`). Without that snap a dark band lies across every flat floor on ordinary screens.
- **After the picture for `probe` the lamps go back to the player** (`lights.jump` in `Game.prepare`), or the mission starts half a second in the dark.
- **Bot runs are noisy.** Dead Drop gave 3.9 deaths a run in ten runs and 2.2 in thirty-four, with nothing changed. Compare with a copy of the last commit on another port in the same minutes.
- **The wave is one number**, `tide.front`: how far east it has come. The sea, the sheet on the deck, the spray, the bodies and the sound all read it, so none can disagree. `tide.hold` freezes it for a picture. Call a wave with `tide.call()`: the siren follows from the phase, whoever started it.
- **A wave always gives 4 s of warning and can always be escaped**: a refuge (`refuges` in `breakwaterShape.ts`) must be within a sprint of every wet place. It takes 20 health, never below 15. `tests/tide.test.ts` and `tests/breakwater.test.ts` hold both.
- **The waves must not win the fight.** They take 6 to 14 of the 111 enemies of the mission. Count again after changing the tide or how guards run for shelter (`takeCover` in `Enemy.ts`).
- **A map with `water` splashes** where shots go below that height, and draws no marks there.
- **The guns of the barrier are in `SEA_ORDER`** and exist only there; its bag starts with the pistol alone. The Monsoon's box is `mag`, its cover opens through `cover`, and what is left in the box shows on the belt.
- **The rush is a table** (`LANDINGS` in `src/missions/rush.ts`), with `RUSH.most` alive at once: 24, 12 on phones. `theirAim` in `breakwater.ts` sets how much it hurts, and it is very sensitive: 0.72 gave the bot 0.25 deaths a run, 0.8 gave 1.0.
- **`Climate.frost` and `Sculpt.bare`** keep snow and frost off things that were made for the snow maps when the barrier uses them.
- **Thunder hides a shot** (`THUNDER` in `src/maps/thunder.ts`): flash, 3 s, then it rolls for 3.6 s, and a shot fired then wakes nobody. Board, ears, light and sound all read the one phase. `hold` freezes the flash for a picture.
- **The cedar wood has hills** (`CollisionWorld.land`, a grid of heights that people walk on and that stops shots and looks). Its edge is `fence`. Anything put on the ground asks `land.at(x, z)`. The death scene, blasts and loose things still think locally flat: keep starts and fights on gentle ground.
- **There is one wind** (`src/world/wind.ts`): `gust(x, z, t)` here and `gustAt` in the shaders are the same formula, and it travels. Grass, ferns, needles, trunks and the far trees all read it, so a gust is seen coming. Anything new that moves in the wind uses it too, never a sine of its own. `ON.value = 0` stops it for a comparison.
- **A shape that `rustle` moves needs the number `flex` at each point**: 0 at the stem, 1 at the end of a needle.
- **Grass and ferns are shapes, never pictures on cards** (`src/world/grass.ts`), in this wood and in any new place where the player walks through plants. Blades are dark at the root, thin at the tip, and make way for the player's feet. Blocks of 11 m swap to a coarse tuft beyond 5 m, and far tufts sink into the ground one after another instead of vanishing.
- **Swapped shapes are freed together** (`together` in `grass.ts`). The one that is not drawn is not in the scene, so `disposeMap` does not find it.
- **No straight trunk beside the player.** The cedars (`TRUNKS`, `axisOf` in `cedarTree.ts`) bend, taper, have ridges and roots. At body height the stem stays within 14 cm of its foot, or people run into air. The first `HIGH` kinds stand beside the path, with their crown out of the way.
- **The ground has three sizes of unevenness**: hills, the sunken path with its banks (`trodden`), and bumps of a few centimetres that are only drawn (`tinyAt`, below 7.5 cm). People walk on the first two. It must stay level at hides, on the platform and where somebody starts.
- **The train has real windows** (`nightline.ts`): openings in the side, a cabin behind them, glass as a mesh of its own. `bayOf(car, i)` says who sits there, what lies in the rack and how far the blind is down, different for every window. The cabin is lit in its vertices, so it needs no real lamps. Five maps use this train: look at all of them after a change (city station, mountain, valley, cedar, breakwater).
- **Nothing may stand in the line from a hide to its targets** (`views` in `cedarShape.ts`); `tests/longshot.test.ts` checks trees and hills.
- **Targets appear when the player reaches the hide meant for them**, or everything is shot from the first one.
- **A marksman always shows itself first** (`MARKSMAN`): a red line and a tone for 1.7 s, 34 damage, then it ducks. Never two lines at once. Guards further off than `reach` do not shoot, they run for cover (`cower`).
- **Through the scope everything is near**: whatever swaps to a coarse version by distance must multiply its distance by `DETAIL.zoom` as well.
- **A step that needs one gun can never be stuck without rounds**: call `g.spare(gun, x, z)` in its `update`. The pistol does nothing at 100 m.
- **`g.news` instead of `g.say` for what just happened.** It drops lines that still wait, so nobody is warned about a man who is down.
- **One NaN pixel in the picture for `probe` turns every surface facing up black.** It came from a shape without normals (`computeVertexNormals` after building one by hand). Find it by drawing the scene into a float target and hiding one child after another.
- **Something breakable needs its matrix at once** (`updateMatrixWorld`) if it never moves, or it is judged at the origin until it is first drawn.
- **`spaceFires` makes the space bar shoot**, for trackpads. Jump keeps V. Ask `actionOf`, never the key itself. `Input` reads the saved setting at every press: a copy of it was only filled in when somebody opened the settings.
- **Vehicles are obstacles.** Nothing in this game is driven by the player.

### Phones and tablets
- **`HANDHELD` is about the device, `input.touch` about the player.** The first decides how the world is built, the second which controls are on. An iPad with a mouse has the first and not the second.
- **The desktop must not change.** Anything lighter goes behind `DETAIL.lite`, set once in `main.ts` before the first map.
- **`simplify` works on one part at a time** and never on what glows, or visors and sight dots vanish. A shape that blends needs `exact = true`.
- **A phone draws fewer points than its screen has, but always shows the real number** (`FINE` and `fineness` in `src/core/tuning.ts`). The last step, `GRADE` with `CRISP`, works at the size of the screen and sharpens on the way. Never let the browser stretch a smaller canvas: that is what looked blurred. Judge it in the iPhone simulator with `xcrun simctl io booted screenshot`, cut out at full size; Chrome with a phone's size has fewer points.
- **Solid boxes are the same everywhere.** Never derive one from a mesh that may have been simplified.
- **A mesh with `userData.dull` material is on layer `FLAT`**: seen by the camera, not by puddles. A new camera that should see everything must enable it.
- **Small dressing that ends at a distance sets `userData.until`.** Do not switch `visible` yourself: `Blocks` does.
- **Never wait for full screen or for the turning lock.** Some browsers never answer.
- **An iPhone in silent mode mutes the game** unless `aloud()` in `Audio.ts` has set the audio session to `playback` before the `AudioContext` is made. The simulator has no silent mode, so only a real iPhone shows whether it works.
- **Never trust `resize` alone.** iPhones send it before the new size is known, so `View.render` compares the size every frame. Ask `pageSize()`, not `innerHeight`: started from the home screen, an iPhone reports a page that is a status bar too low.
- **Buttons sit in the corners the thumbs reach**, sized with `--k`, inside the safe area. New HUD text must fit between them at 667 x 375.
- **Long hot loops belong in small functions of their own.** Safari never optimised the one in `Sculpt.bake` while it was written inside a big function.

## Adding a mission
1. Write its story and steps in the design document.
2. Create `src/missions/<name>.ts` returning a `MissionDef`: `id`, `title`, `map`, `brief`, `next`, and `objectives`. Copy the shape of `deadDrop.ts`.
3. Give each objective a `spawn` that is safe to restart from, with cover and no enemy in sight.
4. Start enemies with `g.once(name, ...)` and group them, so `done` can ask `g.alive(group) === 0`.
5. Set `kit` to what the player would normally carry by then. It is used when starting from the mission list. Every mission is open from the start, so the kit must be enough to finish it.
6. Add it to `MISSIONS` in `src/missions/index.ts`, in story order, and set `next` on the mission before it.
7. Play it with the bot, then by hand.

## Adding a map
1. Create `src/maps/<name>.ts` returning a `GameMap` (see `GameMap.ts`).
2. Add its name to `MissionDef['map']`, and build it in `Game.ts`.
3. Give it its own colours, its own weather or motion, and its own rule that changes a fight.
4. Check `unreachable(app.game, spots)` in the browser console.

## Limits
- About 300 draw calls, 1.5 million triangles and 10 real lights in the busiest view. Distant traffic uses `far: true`. The city (up to 2.4 on the avenue) and the valley (up to 2.4 in the woods, 3.3 at the power station, shadows included) are over it and still run as fast; do not add to them without taking something away.
- On a phone: about 240 draw calls, 0.8 million triangles and 6 real lights.
- 60 frames a second on a laptop at High. Low quality must still show reflections.
- Nothing may download during play.

## Testing
- Rules without graphics (`Save`, `Collision`, `Nav`, `trainRoute`, `MissionRunner`) get a failing test first.
- In development the console has `app` and `bot`. The bot plays using the same inputs as a player:
  ```js
  bot(400, { immortal: true })           // can this mission be finished?
  bot(500)                               // is it fair? stops when it dies
  bot(200, { until: 'flatcar' })         // jump ahead to an objective
  ```
- Difficulty target: the bot finishes each mission with 0 to 2 deaths on average. Results vary a lot, so judge by at least 10 runs, never by 3.
- `campaign` plays whole missions over and over, going back to the last checkpoint after each death:
  ```js
  await campaign.many('skyline', 10)     // deaths, falls and time of each run; also in window.runs
  await campaign.start('skyline')        // straight into a mission, without the title card
  await campaign.start('breakwater', { missionId: 'breakwater', checkpoint: 3, health: 100, stims: 2, weapon: 'pistol', ammo: { pistol: { mag: 12, reserve: 0 } } })  // from its fourth step
  ```
- Pictures taken by script: wait until `app.busy` is false, or they come out black, and call `app.step(1 / 60)` before each, because a tab in the background draws almost no frames.
- `look` in the same console is a still camera for checking the art:
  ```js
  look.show('people', 2.7)               // cars, guns, people, props, flyers, drone, or one car or gun
  look.at([0, 1.7, 54], [-3, 5, 20])     // from, to, in the current mission; look.off() ends it
  look.hands('smg', { reload: 0.4 })     // also aim, sprint, stride, stim
  look.mako({ act: 'wave', share: 0.4 }) // Paracetamol in the city; also text, t, from, y, fov
  app.game.mountain.storm.hold = 1       // freeze the storm: 1 gust, 0 clear, null lets it go
  look.death(3)                          // the death scene, 3 s in and frozen; also at, yaw, from, menu
  look.shot(0.7)                         // a great shot, 0.7 s in and frozen; also from, to, weapon, text
  look.sheet([() => ..., () => ...], 2)  // several of these on one page
  ```
- `?device=phone` in the address gives the phone version on a computer, and `?device=computer` the other. Look at both after changing a model or a map. Check Safari too, in the iPhone simulator: it behaves and performs differently from Chrome.
- Test at `http://[::1]:5190`. It is the same game with its own save, so the owner's progress at `localhost` stays untouched.
- Frame times depend on what else the computer is doing and on battery level. Compare with and without a change in the same run, never with an earlier number.
- After changing movement, collision or pads, let the player run, jump, duck and dash at random through every map for some thousands of simulated minutes, calling `player.update` directly, and check that nobody leaves the map.
- `player.update` called directly needs a real `ShakeFrame` (`STILL`) as its last argument. With a number the player stands still, and the test proves nothing.
- In a gust the bot only shoots at what is within 11 m, because it does not look at the picture.
- The bot has no eyes. Look at every changed place yourself, in the browser.
- Sound can be measured without playing it: give `Sound` an `OfflineAudioContext` and compare loudness, brightness and clipping with the old version. Keep a new sound within a few dB of the one it replaces.
- The bot cannot judge mouse feel or sound. Ask the owner about those.
