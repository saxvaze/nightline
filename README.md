# Nightline

A first-person shooter that runs in the browser. You are a courier carrying stolen data out of a rain-soaked cyberpunk city, then north on the last night train through snowy mountains, down into the forest, and out onto the enemy's own testing range.

**Play:** https://nightline-ecru.vercel.app (computer with keyboard and mouse, or a phone or tablet held sideways)

| | |
|---|---|
| ![A wet city street at night, lit by neon signs](docs/screenshots/city.jpg) | ![A rooftop garden with violet trees under the moon](docs/screenshots/rooftops.jpg) |
| ![Inside a warm passenger carriage, snow outside](docs/screenshots/train.jpg) | ![A frozen lake below black mountains](docs/screenshots/mountain.jpg) |
| ![A concrete testing range under floodlights, seen over a machine gun](docs/screenshots/range.jpg) | |

## The story
District 9 loses power at midnight. Paracetamol, a fixer, has data that proves the Orison Group is switching off a district that still has people in it. You take the data and leave on the Nightline, the last train north. Orison comes after you.

## Missions
| # | Mission | Where | What makes it different |
|---|---|---|---|
| 1 | Dead Drop | City streets | Wet ground that mirrors the lights, and fights along an avenue full of cover |
| 2 | Skyline | Rooftops | Big pads throw you across the gaps, a barge leans when it turns, and a gunship waits at the helipad |
| 3 | Northbound | The train | Snow, bridges and tunnels each shake the train differently and disturb your aim |
| 4 | Whiteout | The mountain | Gusts of snow blind everybody for a few seconds. Guards lose you, but you can still see their visors |
| 5 | Treeline | The forest and the power station | Fog and trunks hide everybody, so enemies go by ear. Creep, or be heard. Some of them only carry a knife, and they are fast |
| 6 | Proving Ground | The enemy's testing range | You hold a platform in the middle through ten rounds. A machine gun that never runs dry, a launcher that flattens a whole group, and up to twelve doors they come out of |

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
| Space | Jump |
| R | Reload |
| E or F | Use |
| Q | Med stim |
| 1 2 3 4 or wheel | Change weapon |
| Esc | Pause |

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

Enemy fire is always red or orange, so you can tell who is shooting.

## Settings
Mouse or look speed, field of view, volume, music, picture quality (Low, Medium, High), inverted mouse and easier fights. **Show great shots** switches off the short slow-motion scene after a long headshot. **Shake** turns down the movement of the camera from running, the train and the wind. Use it if the game makes you feel sick. Phones and tablets also have button size, aim help and a mode that fires by itself.

## Graphics
Everything you see and hear is generated in code: models, textures, signs, sounds and music. Nothing is downloaded during play. The only outside asset is the Chakra Petch font.

- Lamps and the moon cast shadows, corners are darkened, and metal and glass mirror the place around them.
- Wet streets and roofs reflect the city.
- Windows, bottles, lamps, screens and ice crack and break when shot. Other surfaces keep marks that fit what they are made of.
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
| `src/maps` | The four places |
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

More about the design: [the game](docs/superpowers/specs/2026-12-25-nightline-design.md), [Skyline](docs/superpowers/specs/2026-12-26-skyline-design.md) , [the graphics](docs/superpowers/specs/2026-12-26-art-upgrade-design.md) and [phones](docs/superpowers/specs/2026-12-26-mobile-design.md). Rules for working on the code are in [CLAUDE.md](CLAUDE.md).
