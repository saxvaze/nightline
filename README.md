# Nightline

A first-person shooter that runs in the browser. You are a courier carrying stolen data out of a rain-soaked cyberpunk city, then north on the last night train through snowy mountains, down into the forest, up a ridge with a sniper rifle, out onto the enemy's own testing range, and home over a storm barrier while the sea tries to take it.

**Play:** https://nightline-ecru.vercel.app (computer with keyboard and mouse, or a phone or tablet held sideways)

| | |
|---|---|
| ![A wet city street at night, lit by neon signs, with a noodle bar on the right](docs/screenshots/city.jpg) | ![A rooftop garden with pink trees under the moon, a guard between glass walls](docs/screenshots/rooftops.jpg) |
| ![Two guards in the aisle of a passenger carriage, snowy trees outside](docs/screenshots/train.jpg) | ![A frozen lake below black mountains and green northern lights](docs/screenshots/mountain.jpg) |
| ![A guard with a torch in a snowy forest at night](docs/screenshots/forest.jpg) | ![An explosion on a concrete testing range, seen over a machine gun](docs/screenshots/range.jpg) |
| ![A sniper rifle over a mossy log, a lit timber yard far below in a green forest](docs/screenshots/cedar.jpg) | ![Guards and three blue glasses on a cliff, seen through a rifle scope](docs/screenshots/scope.jpg) |
| ![A wave breaking over the wall of a storm barrier in the rain](docs/screenshots/barrier.jpg) | ![Paracetamol, the fixer, with a coffee on a wet street](docs/screenshots/paracetamol.jpg) |

## The story
District 9 loses power at midnight. Paracetamol, a fixer, has data that proves the Orison Group is switching off a district that still has people in it. You take the data and leave on the Nightline, the last train north. Orison comes after you.

Later, with the screens and the power out of its hands, Orison turns to the sea. A typhoon is in the bay, the flood gates are open, and the only way home runs over the barrier.

## Missions
| # | Mission | Where | What makes it different |
|---|---|---|---|
| 1 | Dead Drop | City streets | Wet ground that mirrors the lights, and fights along an avenue full of cover |
| 2 | Skyline | Rooftops | Big pads throw you across the gaps, a barge leans when it turns, and a gunship waits at the helipad |
| 3 | Northbound | The train | Snow, bridges and tunnels each shake the train differently and disturb your aim |
| 4 | Whiteout | The mountain | Gusts of snow blind everybody for a few seconds. Guards lose you, but you can still see their visors |
| 5 | Treeline | The forest and the power station | Fog and trunks hide everybody, so enemies go by ear. Creep, or be heard. Some of them only carry a knife, and they are fast |
| 6 | Longshot | The cedar wood | A sniper mission: only the pistol and a sniper rifle, few enemies, and all of them far away, on towers and up a cliff. Thunder hides your shot: see the lightning, count to three, fire. Wind moves through the grass and the trees. Paracetamol watches through their cameras and tells you what to do |
| 7 | Proving Ground | The enemy's testing range | You hold a platform in the middle through ten rounds. A machine gun that never runs dry, a launcher that flattens a whole group, and up to twelve doors they come out of |
| 8 | Breakwater | The storm barrier | The sea fights too. A siren sounds, and seconds later a wave crosses the deck. In the open it knocks you over, and it washes guards away. Two weapons are found only here, and you will need them when the boats land |

Every mission can be started from the menu. Each objective is a checkpoint and saves by itself, in your browser.

## Controls
### Computer
| Key | Action |
|---|---|
| W A S D or arrows | Move |
| Mouse | Look |
| Left click | Fire |
| Right click | Aim |
| Shift | Sprint |
| C | Crouch, and brace on the train or in wind |
| Space or V | Jump |
| R | Reload |
| E or F | Use |
| Q | Med stim |
| 1 2 3 4 or wheel | Change weapon |
| Wheel, looking through the scope | Zoom from 4x to 8x |
| Shift, looking through the scope | Hold your breath, so the picture goes still |
| Esc | Pause |

**On a trackpad**, aiming and firing at once is hard. Tick **Use spacebar for shooting** in the settings: hold two fingers to aim and fire with the spacebar. V then jumps.

Now and then, a long headshot is shown from outside in slow motion. Space or Enter ends it early.

### Phone and tablet
The controls appear by themselves. Hold the phone sideways.

| Thumb | Action |
|---|---|
| Left, anywhere on the left side | Drag to walk. All the way up to run |
| Left, up to the arrows and let go | Keep running |
| Right, anywhere on the right side | Swipe to look |
| Fire | Hold. The same thumb keeps aiming |
| Aim, Crouch | Tap on, tap off |
| Jump, Reload, Med stim | Tap |
| Bottom row | Change weapon |

**Pink pads** on the ground throw you the way you are running. Use them to get out of trouble.

#### Full screen

**Android (Chrome):** the game fills the screen by itself from your first tap in a menu.

**iPhone (Chrome or Safari):** as far as we know, no browser there lets a normal web page hide the address bar. Start the game from the home screen instead:

1. Tap **Share**. In Chrome it is in the address bar.
2. Choose **Add to Home Screen**.
3. Start Nightline from its new icon. It opens without an address bar.

**Full screen** in the title menu shows the same steps.

## Weapons
| Weapon | Type | Colour of its shots | Good for |
|---|---|---|---|
| Kestrel 9 | Pistol | Cyan | Careful shots. It never runs out of ammunition |
| Wasp | SMG | Violet | Most fights |
| Bulwark 12 | Shotgun | Mint | Close range |
| Meridian | Rifle | Yellow-green | Far away. Its sight brings things closer, and the clear magazine shows what is left |

Some missions have weapons of their own:

| Weapon | Where | Colour of its shots | Good for |
|---|---|---|---|
| Raijin | Longshot | Violet-white | One enormous shot at a time, through a scope, as far as you can see. It is heavy, and useless without aiming |
| Cicada | Proving Ground | Electric blue | A machine gun that never runs dry. Its barrels need a moment to spin up |
| Bonsho | Proving Ground | White | A launcher for whole groups. It is heavy, and you cannot run with it |
| Undertow | Breakwater | Deep blue | One hard shot at a time, which goes on into whoever stands behind |
| Monsoon | Breakwater | White | A belt-fed machine gun for big crowds. Crouch to hold it steady |

Enemy fire is always red or orange, so you can tell who is shooting. The last shots of a magazine ring, higher with every round, so you hear that it is running out.

## Settings
Mouse or look speed, field of view, volume, music, picture quality (Automatic, Low, Medium, High), inverted mouse, the spacebar for shooting and easier fights. **Headshot animation** is the short slow-motion scene after a long headshot: untick it and the game never stops for one. **Shake** turns down the movement of the camera from running, the train and the wind. Use it if the game makes you feel sick. Phones and tablets also have button size, aim help and a mode that fires by itself.

## Graphics
Everything you see is generated in code: models, textures and signs. Nothing is downloaded during play. The only outside assets are the Chakra Petch font, and the sound, which was made with ElevenLabs: the voice of Paracetamol, every gun, hit, footstep, door, machine and storm, and the music. If a recording does not arrive, a sound made in code takes its place.

- Lamps and the moon cast shadows, corners are darkened, and metal and glass mirror the place around them.
- Wet streets and roofs reflect the city.
- Wood has grain, knots, pores and worn paint, in six kinds: pine, weathered grey, oak, walnut, mahogany and painted boards. The seats of the train are woven cotton, and no two boards are the same.
- Windows, bottles, lamps, screens and ice crack and break when shot. Other surfaces keep marks that fit what they are made of.
- Enemies keep the marks of your shots too, and a badly hit drone smokes and drags a rotor. Armour, cloth, glass and metal each sound different when hit.
- The sky over the city is full of traffic. You hear it pass, and it sparks and swerves when you shoot at it.
- The sea at the barrier is one moving surface, and the wave you see is the wave that hits you.
- Hands grip the gun they hold, and work the magazine during a reload.
- When the computer cannot keep up, the picture gets slightly less sharp for a while instead of stuttering.
- Phones get a lighter build of the same places: about a third of the triangles and less than half of the memory.

## Run it yourself
You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:5190.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the game for development |
| `npm test` | Tests the rules: saving, collision, pathfinding, damage, missions and more |
| `npm run typecheck` | Checks the types |
| `npm run build` | Checks the types and builds the finished game into `dist/` |
| `npm run preview` | Serves the finished build at http://localhost:5191 |

## How it is built
[TypeScript](https://www.typescriptlang.org), [three.js](https://threejs.org) and [Vite](https://vite.dev). No game engine and no server.

| Folder | Holds |
|---|---|
| `src/core` | Menus, the running game, saving, input, sound and drawing |
| `src/world` | Reusable parts: collision, pathfinding, materials, buildings, cars, weather, damage |
| `src/maps` | The eight places |
| `src/sounds` | The recorded sounds and the music, with how long and how loud each is |
| `src/voice` | The spoken lines |
| `src/missions` | One file per mission |
| `src/entities` | The player, enemies, weapons and effects |
| `src/ui` | Menus and the display during play |
| `src/dev` | A bot that plays the game, and a still camera. Not part of the finished build |
| `tests` | Tests for the rules |
| `docs` | Design documents |

In development, the browser console has a bot that plays with the same inputs as a player:

```js
bot(400, { immortal: true })   // can this mission be finished?
await campaign.many('skyline', 10)   // how often does it die?
```

More about the design:

- Places: [the game and its story](docs/superpowers/specs/2026-12-25-nightline-design.md), [Skyline](docs/superpowers/specs/2026-12-26-skyline-design.md), [Treeline](docs/superpowers/specs/2026-12-26-treeline-design.md), [Longshot](docs/superpowers/specs/2026-12-31-longshot-design.md), [Proving Ground](docs/superpowers/specs/2026-12-27-proving-ground-design.md), [Breakwater](docs/superpowers/specs/2026-12-29-breakwater-design.md)
- Scenes: [the great shot](docs/superpowers/specs/2026-12-26-great-shot-design.md), [the death scene](docs/superpowers/specs/2026-12-26-death-scene-design.md)
- Technique: [the graphics](docs/superpowers/specs/2026-12-26-art-upgrade-design.md), [phones](docs/superpowers/specs/2026-12-26-mobile-design.md)

Rules for working on the code are in [CLAUDE.md](CLAUDE.md).
