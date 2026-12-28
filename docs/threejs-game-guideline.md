# Guideline for AI agents: a good-looking three.js game in the browser

Read this before you write code for a new three.js game, and again before you call its graphics finished. It tells you which 32 techniques make a real-time picture look real, in what order to build them, how to build each one in three.js, and how to prove that each one works.

Checked against **three.js 0.188** (December 2026). The code blocks were run on both the WebGPU and the WebGL 2 backend. Names in three.js change often: before you import something, look for it in `node_modules/three`.

**Which rules win:** the user's request, then the project's own `CLAUDE.md` or `AGENTS.md`, then this file. If a project says "no downloaded assets" or "always night", that decides how you do a technique below, or whether you do it at all.

---

## 1. Rules that matter most

1. **The game comes first.** Get one playable minute with plain shapes: move, act, win or lose, restart. Graphics on top of a game that is not fun are wasted.
2. **Shape, then material, then light, then effects.** Bloom does not make a box look good.
3. **Every technique has a switch.** Build it so that it can be turned off while the game runs. This is how you prove that it does something, find what costs time, and make a lower quality level.
4. **Prove it with two pictures.** Take a screenshot with the switch off and one with it on, from the same camera. If you cannot see the difference, fix it or remove it.
5. **Give numbers, not adjectives.** "A dense forest" means nothing. "Three tree models, one `InstancedMesh` each per 40 m block, 20,000 trees, under 60 draw calls" can be built and checked.
6. **Choose; do not collect.** Section 4 says which techniques a scene needs. A desert has no Gerstner waves.
7. **An effect must never hide what the player has to see**: enemies, edges, the way forward, the interface.
8. **Look at the picture yourself.** A build without errors is not proof. Open the game, move the camera, take screenshots.

## 2. Decide before the first line of code

Take the answer from the request or the project. Otherwise choose, and tell the user in one line each. Ask only if a wrong guess would waste the work.

| Decision | Default |
|---|---|
| Look | One sentence naming the place, the time of day, the weather and three main colours |
| Camera | First person, chase or top-down. It decides where detail is worth making |
| Target | 60 frames a second on an average laptop at medium quality; 30 or more on a phone |
| Assets | Generated in code unless the user supplies or allows files. Check the licence of every file |
| Renderer | See below |
| Units | 1 unit = 1 metre, seconds, y up |

### Renderer

| | `WebGPURenderer` with TSL | `WebGLRenderer` with GLSL |
|---|---|---|
| Use it for | **A new game that wants most of this list** | An existing WebGL game, or a small and simple one |
| Browsers without WebGPU | Falls back to WebGL 2 by itself | Not needed |
| Custom shaders | TSL nodes only. `ShaderMaterial` is rejected; do not count on `onBeforeCompile` | `ShaderMaterial`, `onBeforeCompile` |
| Effects chain | `RenderPipeline` | `EffectComposer` |
| Ready in the addons | AO, god rays, motion blur, TRAA, SSR, bloom, LUT, depth of field | Bloom, LUT, SMAA, FXAA, depth of field. **No AO, SSR, god rays or motion blur: you write them** |

Do not mix the two, and do not move an existing game from one to the other unless the user asks.

## 3. Build order

Finish a stage, look at it, then go on. The numbers are those in section 5.

| Stage | Build | Techniques |
|---|---|---|
| 0 | Game loop, input, collision, one playable minute, the switches | – |
| 1 | Shapes and scale: silhouettes, bevels, terrain | 1, 5 |
| 2 | Surfaces | 3, 4, 6, 22 |
| 3 | Light: sky, sun, shadows, tone mapping | 9, 10, 19, 21 |
| 4 | Filling the world | 7, 8, 18 |
| 5 | Life and movement | 2, 11, 12, 14, 29 |
| 6 | Water and weather, if the game has them | 15, 23, 25, 26, 27, 28, 30, 31 |
| 7 | Finish | 13, 16, 17, 20, 24, 32 |
| 8 | Speed, quality levels, phones, warming up | section 8 |

Tone mapping (21) comes early on purpose. Every colour and lamp you tune without it has to be tuned again.

## 4. Which techniques a scene needs

**Always:** 3, 4, 5, 6, 8, 9, 10, 19, 21, 22, 32. For anything large, also 1 and 7.

| Scene | Add |
|---|---|
| Snow, sand, mud | 2 (tracks), 11 (spray), 13 (snow) |
| Forest, grass | 7, 13 (leaves), 17, 24 |
| Night city, tunnel, interior | 15 (wet floor), 17, 18, 20 |
| Lake, river, pool | 15, 23, 24, 25 |
| Open sea | 24, 25, 26, 27, 28 |
| Storm | 11 (rain), 29, 30, 31 |
| Vehicles and speed | 2, 11, 16 |
| People and creatures | 13 (skin), 14, 29 |
| Things that break | 11, 12 |

---

## 5. The 32 techniques

Each has the reason it exists, how to build it, what goes wrong, and how to check it. *TSL* means `WebGPURenderer`; *GLSL* means `WebGLRenderer`.

### Ground and shapes

**1. Procedural noise** – nature never repeats itself.
- Build: add 3 to 5 octaves of noise. Use it for terrain height, colour, roughness and where things stand. TSL: `mx_fractal_noise_float`, `mx_worley_noise_float`. On the CPU: `SimplexNoise` with a seeded random function. Bend the input of one noise with another for ridges and flow.
- Avoid: `Math.random()` for anything that must be the same after a reload; one octave (it looks like blobs); many octaves per pixel every frame. Bake them into a texture instead.
- Check: no visible repeat from the highest camera position.

**2. Trail renderers** – things leave marks: tyres, feet, blades, bullets.
- Build: a ribbon from a ring buffer of points, one draw call per kind of trail, fading by age. For marks on the ground, draw stamps into a texture that follows the player and use it for height, normal and roughness.
- Avoid: a new mesh for every point; ribbons that join up after a jump (start a new strip); flat marks that flicker against the ground (use `polygonOffset`).
- Check: drive in a circle, jump, stop. No stretched triangles, and memory stays level.

**3. Normal map** – small relief without extra triangles.
- Build: `normalMap` and `normalScale`. Generate it from the same height that made the colour, so that light and dirt agree. Leave its `colorSpace` as `NoColorSpace`.
- Avoid: marking it as sRGB; using it for large shapes, because the outline stays flat. Ruts deeper than about 3 cm need real geometry. If bumps look like dents, flip the sign of `normalScale.y`.
- Check: move a lamp across the surface. The relief must follow.

**4. PBR materials** (physically based rendering) – metal looks like metal and glass like glass.
- Build: `MeshStandardMaterial`. `metalness` is 0 or 1, with values between only where dirt meets metal. Keep base colours away from pure black and pure white. Use `MeshPhysicalMaterial` only where its extra feature is visible: clear coat, transmission, sheen.
- Avoid: metal without an environment map (it turns black); `transmission` on many objects, since it draws the scene again; light and shadow painted into the colour texture.
- Check: put a metal, a rubber and a glass ball side by side. Anybody can tell which is which.

**5. Mesh detail** – the difference between a car and a toy.
- Build: rounded edges, panel gaps, thickness, bolts, a true outline. Spend triangles where the camera gets close and on the outline. Merge the parts that share a material. Give repeated or distant things an `LOD`.
- Avoid: sharp 90° edges, which catch no light; detail nobody gets near; plain boxes beside the player.
- Check: fill the shape with black. The outline alone must say what it is.

**6. Roughness map** – every surface knows where it is smooth and where it is dull.
- Build: `roughnessMap` uses the **green** channel, `metalnessMap` the **blue** one and `aoMap` the **red** one, so one texture carries all three. Wet: darker colour and lower roughness. Worn: smoother on edges that hands touch.
- Avoid: one roughness for a whole object; values under 0.05 with small bright lamps, which makes the picture sparkle.
- Check: look along the surface towards a light. The reflection must break up.

**22. Texture mapping** – gravel, rock and wood instead of one flat colour.
- Build: set `colorSpace = SRGBColorSpace` on colour textures only. Use mipmaps, `anisotropy` 4 to 8 and the same number of texels per metre everywhere. Project from three sides (triplanar) on cliffs. Hide the repeat with large, slow noise over the tiles. Compress large files to KTX2.
- Avoid: stretched textures on slopes; tiles you can count from above; 4K textures on small props.
- Check: stand on it, then look at it from 100 m.

### Many things, and what touches what

**7. GPU instancing** – a whole forest for a few draw calls.
- Build: at least three different models, one `InstancedMesh` for each. Vary turn, size and tint per copy. Cut the world into blocks, because an `InstancedMesh` is shown or hidden **as a whole**. Far copies use a simple model or a flat picture. `BatchedMesh` suits different shapes that share one material.
- Avoid: one mesh for the whole map; forgetting `instanceMatrix.needsUpdate` or `computeBoundingSphere()` after moving copies; uploading thousands of matrices each frame.
- Check: ten times as many copies must not mean ten times as many draw calls.

**8. Ambient occlusion** – light hardly reaches corners, so things stand *on* the ground.
- Build in TSL: `ao()` at half resolution, given to the scene through `builtinAOContext`, so that it darkens only indirect light (section 6). In GLSL: your own pass, or baked into vertex colours or `aoMap`.
- Avoid: multiplying the finished picture, which also dirties sunlit areas; a radius so large that everything has a black outline.
- Check: show the AO alone. It is white, with soft dark contacts. Nothing floats.

**12. Voronoi fracture** – ice breaks into uneven pieces, not into two halves.
- Build: scatter 10 to 30 seed points, closer together near the hit. A piece is the part of the shape nearest to its seed: cut the shape with the plane halfway to every other seed. Give the cut faces an inner material. Cut while loading, keep the pieces hidden, and swap them in on the hit. Push them away from the point of impact and remove them after a few seconds.
- Avoid: cutting during play; hollow pieces. `ConvexObjectBreaker` cuts with planes through the point of impact: it is *not* Voronoi and needs a convex shape.
- Check: the pieces fill the original shape exactly, and the frame of the hit is not slow.

### Light

**9. HDRI sky** – the picture you see is also the light that falls on everything.
- Build: load `.hdr` with `HDRLoader`, set `mapping = EquirectangularReflectionMapping`, and use it for both `scene.background` and `scene.environment`. **Without files:** draw a sky (`SkyMesh` in TSL, `Sky` in GLSL, or your own) and turn it into light with `PMREMGenerator.fromScene`. Point the sun lamp where the sun is in the picture.
- Avoid: a sky that lights nothing; shadows that point the wrong way; a very bright sun in the sky *and* a sun lamp, which counts the sun twice.
- Check: a chrome ball mirrors the sky. Turn the sky and the light on the ground changes.

**10. Soft shadows** – the further away the thing that casts it, the softer its shadow.
- Build: `PCFShadowMap` with `shadow.radius`. Fit the shadow camera tightly round the view. In large worlds use cascades: `CSMShadowNode` (TSL) or `CSM` (GLSL). Tune `normalBias` first, then `bias`. three.js softens all edges by the same amount. Real softening with distance (PCSS) is a filter of your own, set on `shadow.filterNode` in TSL. Use it for the sun only.
- Avoid: `PCFSoftShadowMap` (removed); more than two lamps that cast shadows; shadows from tiny props.
- Check: no stripes on lit faces, no gap between a foot and its shadow, no shimmer while the camera moves.

**19. Light falloff** – a lamp is strong nearby and weak far away.
- Build: keep `decay = 2`. Set `distance` to where the light no longer matters, to save time. Choose the intensity after tone mapping is on. For dozens of lamps use `ClusteredLighting` (TSL), or a pool that moves a few real lamps to the nearest places (GLSL).
- Avoid: `decay = 0`; adding or removing lamps during play in WebGL, which rebuilds shaders. Set the intensity to 0 instead.
- Check: walk away from a lamp on a dark road. The light fades smoothly, with no edge.

**18. Emissive maps** – the lamps, screens and windows that glow by themselves.
- Build: `emissiveMap` (sRGB) with `emissiveIntensity` above 1, so that bloom picks it up. A glowing surface does **not** light its surroundings: add a lamp beside it, or paint its light onto the ground.
- Avoid: signs too bright to read; everything glowing.
- Check: turn off every other light. Only what should glow is visible.

**17. Volumetric light** – you see the beam because dust or snow hangs in the air.
- Build: sun, moon or a point lamp in TSL: `godrays()` with `bilateralBlur` and `depthAwareBlend` (section 6). It needs a light that casts shadows, and **spot lights are not supported**. For headlights and torches use a cone that fades at its edges and where it meets a surface, or march through a `VolumeNodeMaterial`.
- Avoid: beams in clear air; fog so thick that it hides enemies; banding (add noise, then blur).
- Check: something passing through the beam cuts a dark gap in it.

**13. Subsurface scattering** – wax, snow, skin and leaves glow from inside when lit from behind.
- Build in TSL: `MeshSSSNodeMaterial` with a `thicknessColorNode`. In GLSL: add a small term for light that comes through from behind, stronger where the shape is thin.
- Avoid: confusing it with `SSSNode.js`, which is screen-space **shadows**; using it on stone or metal.
- Check: put the light behind the object. Thin parts glow warm and thick parts stay dark.

**24. Fresnel** – every surface mirrors more when you look along it.
- Build: standard materials already do this, so do not add it twice. Write it yourself for water, glass, shields and grass: `F = F0 + (1 - F0) * (1 - dot(N, V))^5`, with F0 = 0.02 for water and 0.04 for most other things.
- Avoid: a coloured rim on everything; `pow` of a negative number, which gives NaN. Bloom then spreads one bad pixel over the whole screen, so clamp first.
- Check: water is clear when you look down and a mirror near the horizon.

### Movement

**11. Particles** – snow, sparks and dust, each on its own path.
- Build: one draw call per kind, from a fixed pool. Move them on the GPU when there are thousands. Give each its own speed, size, turn and lifetime. Fade them where they meet a surface (`softParticles` in TSL). Snow and dust take on the colour of the light around them.
- Avoid: creating objects during play; large see-through sprites close to the camera, which are the most common cause of a slow frame; glow on things that do not glow.
- Check: the heaviest burst, right in front of the camera, stays within the frame time.

**14. Inverse kinematics** – you say where the hand goes, and the elbow finds its place.
- Build: for arms and legs, the two-bone formula in section 7. For tails and chains use `CCDIKSolver` or FABRIK. Run it **after** the animation and blend it in and out. Feet: cast a ray down, place the foot, then lower the hips.
- Avoid: targets further away than the limb is long; elbows that flip over (use a pole point); reaching the target in one frame.
- Check: turn the wheel all the way and walk up stairs. No joint bends backwards.

**16. Motion blur** – the speed is the same, but now you feel it.
- Build in TSL: `motionBlur()` with `velocity`. Convert it first: velocity runs from -1 to 1 with y up, the picture from 0 to 1 with y down, so multiply by `vec2(0.5, -0.5)`. Then multiply by the share of the frame during which the shutter is open, 0.3 to 0.5. In GLSL: rebuild the movement from depth and the last camera matrix.
- Avoid: `AfterimagePass` as motion blur (it only leaves ghosts); strong blur when the player turns the view. Whatever your own `positionNode` moves smears even when it stands still, unless you also set `positionPrevious` (see `sea.js` in section 7). **It must be a setting that can be turned off**, because it makes some people sick.
- Check: the road streaks while the car, which moves with the camera, stays sharp.

**29. Cloth simulation** – flags, capes and curtains.
- Build: a grid of points held together by distances (Verlet), 3 to 8 passes per step, in **fixed** steps of 1/60 s. Pin some points. The wind changes with time and place, and pushes along the normal. Recalculate the normals. For distant flags a sine wave in the vertex shader is enough.
- Avoid: steps that depend on the frame rate, which make it explode; the same wind for every flag.
- Check: it still hangs calmly after ten minutes and after the browser tab was hidden.

### Water, sky and weather

**15. Planar reflection** – a lake mirrors mountains because the world is drawn a second time, upside down.
- Build: `reflector()` (TSL) or `Reflector` (GLSL) at a quarter to half resolution. Leave small things out of it. Bend the lookup with the normals of the water. Mix it in by Fresnel (24).
- Avoid: more than one mirror in view; mirrors on rough ground, where the environment map or SSR is enough; drawing the mirror when it is not on screen.
- Check: the reflection touches the object exactly at the waterline.

**23. Water caustics** – every small wave is a lens that throws a net of light on the bottom.
- Build: nothing ready-made in three.js. Project a moving pattern onto everything under water, along the direction of the sun. Take the darker of two layers that move differently. Fade it with depth, and leave it out where the bottom is in shadow.
- Avoid: caustics above the water, in shadow or at night; a pattern stuck to the object instead of the world.
- Check: it moves over a stone and the riverbed as one continuous net.

**25. Depth absorption** – sand shows through at the shore, and further out the water turns blue and dark.
- Build: measure how far the view travels through the water: depth behind the surface minus depth of the surface. Then `light = exp(-absorb * metres)` for each colour, with red going first. Start with `absorb = vec3(0.45, 0.09, 0.06)` and tune.
- Avoid: one opacity for all water; using height instead of the distance along the view.
- Check: walk in from the beach. Red things lose their colour first.

**26. Gerstner waves** – sharp crests and wide troughs, which sine waves do not have.
- Build: 3 to 6 waves with different directions and lengths, speed `sqrt(9.81 * k)`. Take the normal from the formula (section 7), and add fine ripples with a normal map.
- Avoid: a total steepness above 1, where the surface loops through itself; all waves in one direction; a grid too coarse for the shortest wave (at least 8 points per wave).
- Check: watch one place for a minute. No visible repeat and no loops at the crests.

**27. Buoyancy** – the road or boat follows the same waves you see.
- Build: use **one** table of waves for the GPU and the CPU. Read the height at 4 or more points of the hull. Push up by how deep each point is, with damping. A Gerstner wave also moves points sideways, so find the height with a few corrections (`heightAt` in section 7).
- Avoid: a second, slightly different formula on the CPU; setting the height directly, which looks glued on.
- Check: put a small ball at `heightAt` on a moving sea. It never sinks in or floats above.

**28. Jacobian foam** – foam appears exactly where a wave folds over.
- Build: the Jacobian from section 7 says how much the surface is squeezed. Below about 0.7 there is foam. Multiply it by a foam texture. For foam that stays behind the crest, keep it in a texture that fades over 2 to 4 seconds.
- Avoid: foam by height alone; smooth white blobs without a texture; shiny foam (its roughness is about 0.8).
- Check: foam is born at the crest and stays behind when the wave moves on.

**30. Raymarched clouds** – heavy clouds with real depth.
- Build: march through a layer with 32 to 64 steps, plus 4 to 6 towards the sun. Bake the noise into a tiling 3D texture once. Draw at a quarter to half resolution, shift the start of each ray with noise, and smooth over time. TSL has `RaymarchingBox`. If the player never comes near them, the clouds built into `SkyMesh` and `Sky` cost far less.
- Avoid: full resolution; noise calculated at every step; clouds that ignore the colour of the sun.
- Check: the side near the sun is bright and the underside dark. Measure the time on the weakest target.

**31. Fractal lightning** – a branching bolt that lights the clouds from inside.
- Build: take a line, move its middle sideways, and repeat 5 to 7 times with half the distance. Branch at some points, thinner and shorter. It lives 0.1 to 0.3 s and flickers a little. For a moment, light the clouds and the ground too. The thunder comes `distance / 343` seconds later.
- Avoid: **more than three flashes in one second**, which can cause seizures; offer a setting for reduced flashes. Also avoid a bolt without any light on the world.
- Check: freeze it. It looks like a river from above, not like a zigzag.

### The finished picture

**21. ACES tone mapping** – squeezes strong light the way film does, so that the end of the tunnel is not a white hole.
- Build: `renderer.toneMapping = ACESFilmicToneMapping`, then set `toneMappingExposure`. Do it **once**, after bloom. Keep the picture in `HalfFloatType` until then. ACES makes bright colours paler and shifts their hue. If the game depends on pure colours, compare `AgXToneMapping` and `NeutralToneMapping`.
- Avoid: tone mapping twice; brightening dark scenes with more lamps instead of exposure.
- Check: look from a dark room to a bright window. Both have detail.

**20. Bloom** – a screen cannot be brighter than white, so a ring of light tells the eye that a lamp is bright.
- Build: `bloom()` (TSL) or `UnrealBloomPass` (GLSL), before tone mapping. Set the threshold at 1 or above, so that only real light sources glow, and keep the strength low (0.2 to 0.5).
- Avoid: a bright sky inside the glow, which washes out the whole picture (raise the threshold or lower the sky); a glow that hides an enemy beside a lamp.
- Check: switch it off. The picture must still be good, only less bright.

**32. Color grade** – one mood for all colours, as in a film.
- Build: a LUT after tone mapping: `lut3D()` (TSL) or `LUTPass` (GLSL). One per place, blended over a second or two when the place changes. A few lines for contrast, tint of the shadows and saturation work too.
- Avoid: grading to hide bad lighting; a tint that makes enemies and background the same colour; crushed blacks.
- Check: put a small picture of every place side by side. Each has its own mood and all belong to one game.

---

## 6. Order of a frame

The order is not a matter of taste. Bloom needs light values above 1, and a LUT needs finished colours from 0 to 1.

`shadows → depth, normals, velocity → scene with AO → light shafts → motion blur → bloom → tone mapping and sRGB → LUT → edge smoothing → interface (HTML)`

For smooth edges use `traa()` before bloom in TSL (turn MSAA off), or `smaa()` / `SMAAPass` at the end.

```js
// pipeline.js – for WebGPURenderer. Every effect has a switch from 0 to 1.
import * as THREE from 'three/webgpu';
import { pass, mrt, normalView, velocity, screenUV, builtinAOContext, convertToTexture, renderOutput, texture3D, uniform, mix, float, vec2 } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { godrays } from 'three/addons/tsl/display/GodraysNode.js';
import { bilateralBlur } from 'three/addons/tsl/display/BilateralBlurNode.js';
import { depthAwareBlend } from 'three/addons/tsl/display/depthAwareBlend.js';
import { motionBlur } from 'three/addons/tsl/display/MotionBlur.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { lut3D } from 'three/addons/tsl/display/Lut3DNode.js';

/** `sun` must cast shadows. `lut` is a Data3DTexture with `lutSize` steps a side. */
export function makePipeline(renderer, scene, camera, sun, lut, lutSize) {
  const on = { ao: uniform(1), shafts: uniform(1), blur: uniform(1), bloom: uniform(1), grade: uniform(1) };
  const shutter = uniform(0.4);
  const pipeline = new THREE.RenderPipeline(renderer);
  pipeline.outputColorTransform = false; // renderOutput() below does it, before the LUT

  const before = pass(scene, camera);
  before.transparent = false;
  before.setMRT(mrt({ output: normalView, velocity }));
  const depth = before.getTextureNode('depth');

  const dark = ao(depth, before.getTextureNode(), camera);
  dark.resolutionScale = 0.5;
  const world = pass(scene, camera);
  world.contextNode = builtinAOContext(mix(float(1), dark.getTextureNode().sample(screenUV).r, on.ao));
  const picture = world.getTextureNode();

  const rays = godrays(depth, camera, sun);
  rays.density.value = 0.25;
  rays.maxDensity.value = 0.35;
  const soft = bilateralBlur(rays.getTextureNode()).getTextureNode();
  let c = mix(picture, depthAwareBlend(picture, soft, depth, camera, { blendColor: sun.color }), on.shafts);

  const moved = before.getTextureNode('velocity').xy.mul(vec2(0.5, -0.5)); // from -1..1 to picture coordinates
  c = motionBlur(convertToTexture(c), moved.mul(shutter).mul(on.blur), 8);
  c = c.add(bloom(c, 0.25, 0.4, 1.6).mul(on.bloom));
  pipeline.outputNode = lut3D(renderOutput(c), texture3D(lut), lutSize, on.grade);
  return { pipeline, on, shutter }; // call pipeline.render() instead of renderer.render()
}
```

A switch at 0 hides an effect but still pays for it. For a lower quality level, build the pipeline without that effect.

## 7. Formulas that must be exact

These three are often written almost right. Copy them.

```js
// waves.js – one table for the picture (26), the foam (28) and what floats (27).
import { uniform, vec3, float, sin, cos, normalize, cross } from 'three/tsl';

const SEA = [ // direction, metres from crest to crest, height above the middle, steepness; all steepness together under 1
  { dir: [1, 0.2], length: 18, height: 0.5, steep: 0.18 },
  { dir: [0.7, 0.7], length: 9, height: 0.22, steep: 0.17 },
  { dir: [0.2, 1], length: 4.5, height: 0.09, steep: 0.13 },
].map((w) => {
  const l = Math.hypot(...w.dir), k = (2 * Math.PI) / w.length;
  return { dx: w.dir[0] / l, dz: w.dir[1] / l, k, high: w.height, side: w.steep / k, steep: w.steep, speed: Math.sqrt(9.81 * k) };
});

/** Where the point that rests at x, z is after t seconds. */
export function waveAt(x, z, t) {
  let px = x, py = 0, pz = z;
  for (const w of SEA) {
    const f = w.k * (w.dx * x + w.dz * z) - w.speed * t;
    px += w.side * w.dx * Math.cos(f); py += w.high * Math.sin(f); pz += w.side * w.dz * Math.cos(f);
  }
  return [px, py, pz];
}

/** Height of the water at a place in the world. Waves also move sideways, so look for the point that ended up here. */
export function heightAt(x, z, t) {
  let gx = x, gz = z;
  for (let i = 0; i < 4; i++) { const p = waveAt(gx, gz, t); gx += x - p[0]; gz += z - p[2]; }
  return waveAt(gx, gz, t)[1];
}

export const seaTime = uniform(0), seaTimeBefore = uniform(0); // the same t as above, in this frame and in the last one

/** The same waves on the GPU. `squeeze` is the Jacobian: 1 is calm, below 0.7 the surface folds and foams. */
export function waveNodes(p, time = seaTime) {
  let at = p, xx = float(1), zz = float(1), xz = float(0), sx = float(0), sz = float(0);
  for (const w of SEA) {
    const f = p.x.mul(w.dx).add(p.z.mul(w.dz)).mul(w.k).sub(time.mul(w.speed)), c = cos(f), s = sin(f);
    at = at.add(vec3(c.mul(w.side * w.dx), s.mul(w.high), c.mul(w.side * w.dz)));
    xx = xx.sub(s.mul(w.steep * w.dx * w.dx)); zz = zz.sub(s.mul(w.steep * w.dz * w.dz)); xz = xz.sub(s.mul(w.steep * w.dx * w.dz));
    sx = sx.add(c.mul(w.k * w.high * w.dx)); sz = sz.add(c.mul(w.k * w.high * w.dz));
  }
  return { position: at, normal: normalize(cross(vec3(xz, sz, zz), vec3(xx, sx, xz))), squeeze: xx.mul(zz).sub(xz.mul(xz)) };
}
```

Use on a flat grid whose vertices lie in x and z, with a node material:

```js
// sea.js
import { Fn, positionLocal, positionPrevious, varying, transformNormalToView, smoothstep, mix, color, float } from 'three/tsl';
import { seaTimeBefore, waveNodes } from './waves.js';

export function dressSea(material) {
  const w = waveNodes(positionLocal), squeeze = varying(w.squeeze), normal = varying(w.normal);
  const foam = smoothstep(0.62, 0.8, squeeze).oneMinus(); // multiply by a foam texture
  material.positionNode = Fn(() => {
    positionPrevious.assign(waveNodes(positionPrevious, seaTimeBefore).position); // for motion blur and TRAA
    return w.position;
  })();
  material.normalNode = transformNormalToView(normal).normalize();
  material.colorNode = mix(color(0x0b3a4a), color(0xf2f6f8), foam);
  material.roughnessNode = mix(float(0.12), float(0.8), foam);
}
```

```js
// limb.js – where the elbow or knee goes (14). `pole` is a point the joint should bend towards.
import { MathUtils, Vector3 } from 'three';

export function middleJoint(root, target, upper, lower, pole) {
  const way = new Vector3().subVectors(target, root);
  const far = MathUtils.clamp(way.length(), Math.abs(upper - lower) + 1e-4, upper + lower - 1e-4);
  way.normalize();
  const along = (upper * upper - lower * lower + far * far) / (2 * far);
  const out = Math.sqrt(Math.max(0, upper * upper - along * along));
  const side = new Vector3().subVectors(pole, root);
  side.addScaledVector(way, -side.dot(way)).normalize();
  return new Vector3().copy(root).addScaledVector(way, along).addScaledVector(side, out);
}
```

If the target is out of reach, the hand stops at the end of the arm: place it at `root + way * far`, not at the target. Reuse the vectors if you call this for many limbs a frame.

## 8. Speed

Starting limits for the busiest view. Measure on the real target and write down every exception.

| | Laptop | Phone |
|---|---|---|
| Draw calls, shadows included | 300 | 150 |
| Triangles, shadows included | 1.5 million | 0.5 million |
| Lamps that cast shadows | 2 | 1 |
| Shadow map | 2048 | 1024 |
| Pixel ratio, at most | 1.5 to 2 | 1.5, with a limit on total pixels |
| Extra full-screen effects | 5 | 2 |

- **`renderer.info` is reset for every pass.** With an effects chain it shows only the last one: in the test scene for this file it said 505 triangles while about 96,000 were drawn each frame. To count a whole frame, set `info.autoReset = false` and call `info.reset()` once a frame.
- **Find the cause before you fix it.** Halve the resolution. If it gets much faster, pixels are the problem: effects, see-through layers, resolution. If not, look at draw calls and scripts.
- **Warm up behind the loading screen.** The first use of a material builds its shader and stops the game. Call `await renderer.compileAsync(scene, camera)`, then draw one frame with one of everything in view, also of what appears later.
- **Offer low, medium and high.** Lower in this order: resolution, clouds and shafts, reflections, AO, shadow size, number of copies. The colours and brightness must stay the same at every level.
- **Move by time, not by frame.** Fixed steps for physics, and a limit on the time that passes in one frame. Play at 30 and at 144 frames a second and compare.
- **Create nothing during play.** Reuse vectors, particles, sounds and lamps. Call `dispose()` on geometry, materials, textures and render targets when a level ends.

## 9. What the 32 leave out

A game with all 32 can still look or feel wrong. Also plan for these:

| Add | Why |
|---|---|
| **Smooth edges** (TRAA, SMAA) | Shimmering edges ruin every other effect. The largest gap in the list |
| **Fog with height and distance** | Depth and scale for almost nothing, and it hides where the world ends |
| **Levels of detail and culling** | What makes instancing affordable |
| **Decals** | Dirt, cracks, bullet marks and paint break up repeated surfaces |
| **Wetness** | Darker and smoother after rain. A cheap way to a rich picture |
| **Screen-space reflections** | For wet or polished floors where one flat mirror is not enough |
| **Bounced light** (`LightProbeGrid`, baked light) | Keeps rooms from looking dead in the shade |
| **Depth of field** | For cutscenes and menus. Rarely during play |
| **Camera feel** | Shake, recoil and field of view that follow what happens, all with a setting |
| **Sound** | Half of the feeling of weight. Echo by place, small variations, nothing repeated exactly |
| **Comfort settings** | Off switches for shake, motion blur and flashes |

## 10. Names that are out of date

You may remember the left column. In 0.188 it is gone or about to go.

| Do not write | Write |
|---|---|
| `PCFSoftShadowMap` | `PCFShadowMap` with `shadow.radius` |
| `RGBELoader` | `HDRLoader` |
| `THREE.Clock` | `THREE.Timer`: call `update()` once a frame |
| `PostProcessing` (TSL) | `RenderPipeline` |
| `renderAsync()` | `await renderer.init()` once, then `render()` |
| `LightProbe` | `LightProbeGrid` or `scene.environment` |
| `GTAOPass`, `SSAOPass`, `SAOPass`, `SSRPass` | No longer in the addons. TSL has `ao()` and `SSRNode`; in GLSL write your own |
| `outputEncoding`, `sRGBEncoding` | `outputColorSpace`, `SRGBColorSpace` |

## 11. Before you say it is finished

- [ ] The game can be played from start to end, and restarted, without errors in the console.
- [ ] Every technique you used has a switch and two screenshots that show the difference.
- [ ] You looked at the main view, the darkest place, the brightest place and the busiest fight.
- [ ] The player, the enemies and the way forward can be found at a glance in all four.
- [ ] The whole frame was measured in the busiest view: draw calls, triangles, milliseconds.
- [ ] The first shot, the first explosion and the first enemy do not make the game stop.
- [ ] Low quality and a phone screen were looked at, and the WebGL 2 fallback if you use WebGPU (`forceWebGL: true`).
- [ ] Shake, blur and flashes can be turned off.
- [ ] You told the user what you left out, what is slow and what you did not test.

## 12. How to ask for one technique

A keyword alone gives an average result. Name the technique, the place, a number and the check:

> Add **[technique]** to **[place or object]**: **[how, with numbers]**. Put it behind the switch `[name]`. It must stay within **[limit]**. Show me the same view with it off and on.

Example: "Add **Voronoi fracture** to the icicles under the bridge: 20 pieces each, smaller near the hit, cut while loading. Put it behind the switch `fracture`. The frame of the hit must stay under 16 ms. Show me the same view with it off and on."

### The keywords, spelled correctly

Agents and search engines find more with the exact term.

1 Procedural noise · 2 Trail renderers · 3 Normal map · 4 **PBR** materials · 5 **Mesh** detail · 6 Roughness map · 7 GPU instancing · 8 Ambient occlusion · 9 HDRI sky · 10 Soft shadows · 11 **Particles** · 12 Voronoi fracture · 13 Subsurface **scattering** · 14 Inverse kinematics · 15 Planar reflection · 16 Motion blur · 17 Volumetric light · 18 **Emissive** maps · 19 Light falloff · 20 Bloom · 21 **ACES** tone mapping · 22 Texture mapping · 23 Water caustics · 24 Fresnel · 25 Depth absorption · 26 **Gerstner** waves · 27 Buoyancy · 28 Jacobian foam · 29 Cloth simulation · 30 Raymarched clouds · 31 Fractal lightning · 32 Color grade

---

*The 32 keywords and the idea of one switch for each come from a video by [AI Pulse Georgia](https://www.instagram.com/p/DhfMJMhqkOa/). The build notes, numbers, warnings and code were written for this file.*
