# Nightline

A first-person shooter that runs in the browser. You are a courier carrying stolen data out of a rain-soaked cyberpunk city, then north on the last night train through snowy mountains.

**Play:** https://nightline-ecru.vercel.app (desktop browser, keyboard and mouse)

| | |
|---|---|
| ![A wet city street at night, lit by neon signs](docs/screenshots/city.jpg) | ![A rooftop garden with violet trees under the moon](docs/screenshots/rooftops.jpg) |
| ![Inside a warm passenger carriage, snow outside](docs/screenshots/train.jpg) | ![A frozen lake below black mountains](docs/screenshots/mountain.jpg) |

## The story
District 9 loses power at midnight. Paracetamol, a fixer, has data that proves the Orison Group is switching off a district that still has people in it. You take the data and leave on the Nightline, the last train north. Orison comes after you.

## Missions
| # | Mission | Where | What makes it different |
|---|---|---|---|
| 1 | Dead Drop | City streets | Wet ground that mirrors the lights, and fights along an avenue full of cover |
| 2 | Skyline | Rooftops | Big pads throw you across the gaps, a barge leans when it turns, and a gunship waits at the helipad |
| 3 | Northbound | The train | Snow, bridges and tunnels each shake the train differently and disturb your aim |
| 4 | Whiteout | The mountain | Gusts of snow blind everybody for a few seconds. Guards lose you, but you can still see their visors |

Every mission can be started from the menu. Each objective is a checkpoint and saves by itself, in your browser.

## Controls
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
| 1 2 3 or wheel | Change weapon |
| Esc | Pause |

**Pink pads** on the ground throw you the way you are running. Use them to get out of trouble.

## Weapons
| Weapon | Type | Colour of its shots | Good for |
|---|---|---|---|
| Kestrel 9 | Pistol | Cyan | Careful shots. It never runs out of ammunition |
| Wasp | SMG | Violet | Most fights |
| Bulwark 12 | Shotgun | Mint | Close range |

Enemy fire is always red or orange, so you can tell who is shooting.

## Settings
Mouse speed, field of view, volume, music, picture quality (Low, Medium, High), inverted mouse and easier fights. **Shake** turns down the movement of the camera from running, the train and the wind. Use it if the game makes you feel sick.

## Graphics
Everything you see and hear is generated in code: models, textures, signs, sounds and music. Nothing is downloaded during play. The only outside asset is the Chakra Petch font.

- Lamps and the moon cast shadows, corners are darkened, and metal and glass mirror the place around them.
- Wet streets and roofs reflect the city.
- Windows, bottles, lamps, screens and ice crack and break when shot. Other surfaces keep marks that fit what they are made of.
- Hands grip the gun they hold, and work the magazine during a reload.
- When the computer cannot keep up, the picture gets slightly less sharp for a while instead of stuttering.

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

More about the design: [the game](docs/superpowers/specs/2026-12-25-nightline-design.md), [Skyline](docs/superpowers/specs/2026-12-26-skyline-design.md) and [the graphics](docs/superpowers/specs/2026-12-26-art-upgrade-design.md). Rules for working on the code are in [CLAUDE.md](CLAUDE.md).
