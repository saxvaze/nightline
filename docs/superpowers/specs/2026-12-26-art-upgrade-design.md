# Art upgrade: design

**Why:** the owner finds the hands, guns, enemies and cars "like an old game" and the train "childish", and wants shots to break windows and damage things.

**Asked for:** better hands, enemies, weapons and cars; windows that break and damage on other objects; a better train; the other maps improved wherever they look poor. Design decisions were left to the developer.

## What was wrong
The models had plenty of detail, but nothing in the game cast a shadow, corners were as bright as open walls, and car paint had no clear coat over it. Under light like that everything looks like a toy. So the light came first and the models second.

## Approaches considered
1. **Keep generating everything in code, and give it modern lighting (chosen).** Keeps the project's one firm rule, no downloads and no licences.
2. Buy or download finished models: faster for cars and people, but breaks that rule, and the pieces would not match each other.
3. Move to another engine: throws away four working missions.

## Decisions
| Part | Decision |
|---|---|
| Light | One lamp near the player and the moon cast shadows. Corners are darkened from the depth of the picture. Metal and glass can mirror the real street. |
| Surfaces | New surface types on the one shared material, so a rich model is still one draw call. |
| Paint | A clear coat of our own. The one in three.js repeats all lighting for every model and doubled the frame time. |
| Speed | When frames keep coming late the picture gets a little less sharp, in four steps, and recovers later. |
| Damage | Shots find the drawn surface, not only the invisible box. Boxes still decide what stops a bullet, so fights stay as fair as they were. |
| Look | Stylised but believable: true proportions, true materials, few glowing parts. |

## Not part of this
New missions, changes to weapon numbers or enemy decisions, walls that can be destroyed as cover.

## Working notes: hands and guns
- Hand poses come from `grasp()` in `src/entities/hands.ts`: fingers close until they touch the gun. The solids given to it must match the gun's real shape.
- Two kinds of surface must never share vertices, or the border between them speckles.
- Reload tables also carry `fingers`. Start and end on `hold`.
- Markings on a gun go through `Print`, one sheet per gun.
- Build a notched outline from convex pieces: `profile()` fills the notch.
- A gun with hands is 56,000 to 70,000 triangles in 8 meshes; one lying on the ground is under 4,000.

## Working notes: damage
- Every hit on a wall or object goes through `damage.shot`. It finds the drawn surface and picks the mark, the bits that fly off and the sound.
- Things that break are listed in `map.breakables` (`src/world/breakables.ts`). A map must return it, or nothing on that map breaks.
- A pane needs its own `box`, separate from the wall, so a broken one lets shots and people through.
- Signs do not break: they share one picture.

## Working notes: people
- Each enemy is one skinned mesh on named bones (`Body` in `figures.ts`). Move people through the bones, never by the order of children.
- The head stays between 1.5 and 1.84 m, because the hit boxes in `Enemy.ts` did not change.
- Enemy shots still start at chest height (`muzzle`), as before. Only the flash and the beam start at the drawn gun (`barrel`). Moving the shot itself made fights harder.

## Working notes: places
- Cars near the player use `carMaterials`. The detailed car is only for the player's own view; puddles and shadows get the plain one.
- Rock goes through `rockMaterial`, ice through `iceMaterial`, snow banks through `SnowBed`.
- Each window pane on the mountain is a draw call, so panes are hidden beyond 38 m.
- On the roofs, `Stage.far` and `Stage.fine` cast no shadows. `Stage.many` is for parts that turn or break.
- A map with more than one picture for reflections lists them in `surroundings`, so they are freed with the map.
- In shaders, never call `pow()` with a value that can go below 0: it gives black spots on some graphics cards.
