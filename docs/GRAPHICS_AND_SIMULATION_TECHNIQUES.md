# Real-Time 3D Graphics, Shader & Simulation Techniques

This document provides an engineering reference for all real-time computer graphics, physically based rendering (PBR), GPU shader, post-processing, and biomechanical simulation techniques implemented in **TEK17 Husguide 3D**.

---

## Table of Contents

1. [End-to-End Frame Pipeline & Composable Shader Architecture](#1-end-to-end-frame-pipeline--composable-shader-architecture)
2. [4096×4096 Soft Shadow Mapping & Wind-Synced Depth Shaders](#2-40964096-soft-shadow-mapping--wind-synced-depth-shaders)
3. [OpenGL Tangent-Space Normal Mapping](#3-opengl-tangent-space-normal-mapping)
4. [2D & 3D Procedural Noise Engine](#4-2d--3d-procedural-noise-engine)
5. [Panoramic Atmospheric Sky, Rayleigh/Mie Scattering & Volumetric Clouds](#5-panoramic-atmospheric-sky-rayleighmie-scattering--volumetric-clouds)
6. [Subsurface Scattering (SSS)](#6-subsurface-scattering-sss)
7. [GPU-Instanced 3D Botanical Grass (75,000 Blades in 2 Draw Calls)](#7-gpu-instanced-3d-botanical-grass-75000-blades-in-2-draw-calls)
8. [Coherent Multi-Scale GPU Vertex Wind](#8-coherent-multi-scale-gpu-vertex-wind)
9. [Gerstner Water Waves, Snell-Refracted Caustics & Planar Reflections](#9-gerstner-water-waves-snell-refracted-caustics--planar-reflections)
10. [Single-Draw-Call GPU Particle Insect System](#10-single-draw-call-gpu-particle-insect-system)
11. [16-Bit HalfFloat Linear HDR + 4× MSAA Soft-Knee Emissive Bloom](#11-16-bit-halffloat-linear-hdr--4-msaa-soft-knee-emissive-bloom)
12. [Linear HDR Thin-Lens Vogel-Disk Bokeh Depth of Field](#12-linear-hdr-thin-lens-vogel-disk-bokeh-depth-of-field)
13. [Biomechanical Worker Choreography, Collision Avoidance & Terrain Walking](#13-biomechanical-worker-choreography-collision-avoidance--terrain-walking)
14. [Deterministic CPU/GPU Mirror Verification Suite](#14-deterministic-cpugpu-mirror-verification-suite)
15. [Critical Architectural Invariants & "Do-Not-Break" Maintenance Guardrails](#15-critical-architectural-invariants--do-not-break-maintenance-guardrails)

---

## 1. End-to-End Frame Pipeline & Composable Shader Architecture

### Frame Execution Pipeline

Every frame executes in linear high-dynamic-range (`16-bit HalfFloat`, `LinearSRGBColorSpace`) from geometry deformation through post-processing, applying `ACESFilmicToneMapping` and `sRGB` gamma transfer **once** in the final `OutputPass`:

```mermaid
flowchart TD
  A["Priority 0: Global Clocks & Camera\nVertexWindClockDriver · CameraRig · KeyboardWalkNavigation"] --> B["Offscreen 512x512 HalfFloat Planar Pond Reflection Pass\nMirrored Virtual Camera + Lengyel Oblique Near-Plane Clip (y = -0.922 m)"]
  B --> C["4096x4096 PCFSoftShadowMap Pass\nDirectional Sun [-13.5, 14.5, 10.5] + Wind-Synced MeshDepthMaterials"]
  C --> D["Priority 1: MsaaSceneWithDepthCapturePass\n4x WebGL2 MSAA HalfFloat HDR Color + Hardware-Resolved 32-bit Float DepthTexture"]
  D --> E["Single-Sample HalfFloat 2D Post-Processing Ping-Pong"]
  E --> F["UnrealBloomPass + Custom Soft-Knee Max-Channel HDR Filter\nThreshold = 1.48 · Knee = 0.34 · 5 Progressive Gaussian Mip Octaves"]
  F --> G["DepthOfFieldBokehPass\n24-Tap Golden-Angle Vogel Disk in Linear HDR + Smart Pond/Orbit Autofocus"]
  G --> H["OutputPass\nACESFilmicToneMapping (Exposure = 1.04) + sRGB Transfer to Canvas"]
```

### Non-Destructive Composable `MeshStandardMaterial` Shader Patching

Standard Three.js PBR materials (`MeshStandardMaterial` / `ShaderLib.standard`) are upgraded via chainable `onBeforeCompile` decorators that preserve any previously attached hook and append a deterministic token to `customProgramCacheKey()` so `WebGLPrograms` caches each unique shader permutation cleanly without program thrashing:

| Decorator | Module | Program Cache Key Token | Injected GLSL Stage Hooks |
|---|---|---|---|
| `applyWorldProceduralNoise` | `src/components/three/proceduralNoise.ts` | `tek17-world-proc-noise-v1` | `#include <project_vertex>`, `#include <color_fragment>`, `#include <roughnessmap_fragment>`, `#include <normal_fragment_maps>` |
| `applySubsurfaceScattering` | `src/components/three/subsurfaceScattering.ts` | `tek17-sss-v1` | `#include <lights_physical_pars_fragment>` (`#define RE_Direct` & `#define RE_IndirectDiffuse`) |
| `applyVertexWind` | `src/components/three/vertexWind.ts` | `tek17-vertex-wind-v1` | `#include <beginnormal_vertex>`, `#include <begin_vertex>`, plus synced `MeshDepthMaterial` |
| `applyPondUnderwaterCaustics` | `src/components/three/NordicGardenPond3D.tsx` | `tek17-pond-caustics-v1` | `#include <project_vertex>`, `#include <color_fragment>`, `#include <roughnessmap_fragment>`, `#include <lights_physical_pars_fragment>` |

For example, a Norwegian spruce tree needle material composes **three** decorators simultaneously (`tek17-world-proc-noise-v1|tek17-sss-v1|tek17-vertex-wind-v1`) while keeping full PBR direct/indirect lighting, normal maps, IBL environment reflections, fog, and 4K shadow receiving intact.

---

## 2. 4096×4096 Soft Shadow Mapping & Wind-Synced Depth Shaders

**Implementation:** `src/components/three/SceneCanvas.tsx`, `src/components/three/StepGroup.tsx`, `src/components/three/vertexWind.ts`

- **Cross-Angled Nordic Sunlight:** Primary directional sunlight originates from `NORDIC_SUN_POSITION = [-13.5, 14.5, 10.5]` (`intensity = 2.85`, warm solar tint `#fff5e4`), balanced against a cool sky hemisphere fill (`#c7e0f7` sky / `#4a5d43` ground) and procedural sky IBL (`<Environment frames={1} resolution={256}>`) so shadowed architectural cavities remain readable without washing out shadow contrast.
- **High-Resolution `PCFSoftShadowMap`:** Uses a `4096 × 4096` shadow map covering an orthographic frustum of `[-16.5, +16.5] m` with calibrated `shadow-bias = -0.00018`, `shadow-normalBias = 0.014`, and `shadow-radius = 2.2` to eliminate shadow acne on thin `23×48 mm` battens and `0.40 mm` membranes while avoiding Peter-Panning on `M12` anchor washers.
- **Automatic Shadow Traversal (`ShadowGroup`):** Dynamically sets `castShadow` and `receiveShadow` on procedurally revealed construction meshes while skipping translucent ghost/overlay helpers (`opacity < 0.85` or `depthWrite === false`).
- **Live Moving Wind Shadows (`getVertexWindDepthMaterial`):** When a mesh is deformed in the vertex shader by wind, Three.js's default shadow pass would otherwise render static undeformed shadows. `getVertexWindDepthMaterial()` builds and WeakMap-caches a matching `MeshDepthMaterial({ depthPacking: RGBADepthPacking })` patched with the exact same `tek17EvalWindOffset(...)` vertex displacement and `SHARED_WIND_UNIFORMS` references, so swaying spruce branches, birch canopies, cattail reeds, surveyor ribbons, HMS windsocks, and scaffolding banners cast **live swaying 4K shadows** across the house and ground.

---

## 3. OpenGL Tangent-Space Normal Mapping

**Implementation:** `scripts/blender/generate_normal_maps.py`, `src/components/three/materials.ts`, `src/components/three/proceduralNoise.ts`, `public/textures/preferred/*_normal.png`

Every primary construction and landscape material uses linear OpenGL tangent-space normal maps (`+X` right, `+Y` up, `+Z` outward, `THREE.NoColorSpace`) to capture fine surface micro-relief (planed spruce tracheids, OSB wood strands, concrete trowel pores, hot-dip galvanized zinc spangles, corrugated spiro ducts, ribbed kamstål rebar, and crushed `16–22 mm` pukk aggregate) without adding triangle tessellation:

1. **Offline Photo-Aligned Normal Baking (`scripts/blender/generate_normal_maps.py`):**
   - Generates 11 pixel-aligned `*_normal.png` tangent-space normal maps paired 1:1 with the curated photo albedo textures in `public/textures/preferred/` (`cladding`, `concrete`, `gravel_pukk`, `impregnated_wood`, `mineral_wool`, `oak_parquet`, `radon_membrane`, `rooftile`, `spruce_wood`, `subfloor_osb`, `bathtile`).
2. **Runtime Seamless Periodic 3×3 Scharr Filter (`createProceduralNormalTexture` & `createNormalTextureFromHeightCanvas`):**
   - Evaluates a tile-periodic heightfield $h(u, v) \in [0, 1]$ on an $N \times N$ grid using modulo wrap-around indexing ($x \pm 1 \bmod N$, $y \pm 1 \bmod N$) so tile borders have **bit-exact zero gradient seams**.
   - Computes horizontal and vertical surface derivatives via the rotational-symmetry-optimized **3×3 Scharr operator**:
     $$G_x = \frac{3 h_{UR} + 10 h_R + 3 h_{DR} - (3 h_{UL} + 10 h_L + 3 h_{DL})}{32}$$
     $$G_y = \frac{3 h_{DL} + 10 h_D + 3 h_{DR} - (3 h_{UL} + 10 h_U + 3 h_{UR})}{32}$$
   - Constructs unit tangent-space normals $\mathbf{n} = \text{normalize}(-s G_x,\; s G_y,\; 1)$ encoded into linear RGBA `DataTexture`s with trilinear mipmaps and `8×` anisotropic filtering.

---

## 4. 2D & 3D Procedural Noise Engine

**Implementation:** `src/components/three/proceduralNoise.ts`

To eliminate visible texture tiling, synthesize resolution-independent material maps (`DataTexture`), sculpt 3D rock/terrain geometry, and inject non-repeating world-space surface variation on the GPU, the project includes a self-contained deterministic noise library:

1. **Integer Lattice Hashing (`hash2i`, `hash3i`):**
   - Bit-exact 32-bit Murmur3-inspired integer avalanche hashes (`Math.imul`) ensuring identical output across Windows/macOS/Linux browsers and Node.js test runners.
2. **Bit-Exact Tile-Periodic 2D Noise Families (`u, v in [0, 1]`):**
   - `periodicPerlin2D(u, v, periodX, periodY, seed)`: Quintic $C^2$-continuous (`6t^5 - 15t^4 + 10t^3`) gradient noise wrapping lattice coordinates modulo `(periodX, periodY)`, guaranteeing $f(0, v) \equiv f(1, v)$ and $f(u, 0) \equiv f(u, 1)$.
   - `periodicFbm2D`: Lacunarity-2 octave-doubling fractional Brownian motion (`period * 2^o` preserves exact integer periodicity across all octaves).
   - `periodicRidgedFbm2D`: Sharp ridge-inverted (`1 - |n|`) multi-fractal noise for granite fractures, bark furrows, and fabric creases.
   - `periodicWarpedFbm2D`: Domain-warped fBm $f(\mathbf{p} + A \cdot \mathbf{q}(\mathbf{p}))$ for organic soil clods, moss patches, and trowel swirls.
   - `periodicWorley2D`: Tile-periodic cellular Voronoi F1/F2 feature-point evaluator returning `{ f1, f2, edge: f2 - f1, cellId }`, powering closed-cell EPS foam beads, crystalline galvanized zinc spangles, granite mineral grains, and crushed gravel facets.
3. **3D Terrain Grading & Rock Sculpting (`perlin3D`, `fbm3D`):**
   - `getNordicTerrainDeltaY(wx, wz)`: Keeps the excavated building lot (`|x| <= 9.2`, `|z - 1.1| <= 8.4`) and driveway (`|x + 1.2| <= 3.2`, `|z - 12.5| <= 6.2`) at an exact `0.000 m` flat engineering grade, blends smoothly over `4.4 m` into rolling 3D fBm moraine hills, and carves a 360°-leveled `40 cm`-deep scalloped pond basin (`NORDIC_POND_WATER_Y = -0.922 m`) surrounded by a `+3.2 cm` dry bank berm.
   - `createSculptedNoiseSphereGeometry`: Displaces subdivided icosahedra radially by 3D Perlin fBm + ridge strata with optional bottom flattening and recomputed smooth vertex normals for granite boulders and hills.
4. **World-Space 3D GPU Shader Patching (`applyWorldProceduralNoise`):**
   - Injects a compact 3-octave 3D value-noise fBm evaluator (`tek17_fbm3`) into `ShaderLib.standard` fragment shaders keyed to world-space position `vTek17WorldPos * anisotropy * scale`.
   - Perturbs diffuse albedo, PBR `roughnessFactor`, and fragment normal via screen-space partial derivatives (`dFdx(vTek17WorldPos)`, `dFdy(vTek17WorldPos)`), breaking up macro repetition across long concrete walls, timber facades, and lawn planes.

---

## 5. Panoramic Atmospheric Sky, Rayleigh/Mie Scattering & Volumetric Clouds

**Implementation:** `src/components/three/NordicAtmosphericSky.tsx`, `src/components/three/SceneCanvas.tsx`

- **Infinite Camera-Centered Sky Dome:** A `SphereGeometry(1, 64, 40)` scaled to `[140, 140, 140]` (`THREE.BackSide`, `depthWrite: false`, `fog: false`) tracks `camera.position` each frame so the horizon and sun azimuth stay parallax-free regardless of where the user walks.
- **Rayleigh & Mie Atmospheric Scattering:**
  - Models optical air-mass thickness $m(\theta) = \frac{1}{\text{elev} + 0.12 + 0.35 e^{-3.5\,\text{elev}}}$ from deep high-latitude cobalt zenith (`[0.014, 0.078, 0.325]` linear) down to pale Nordic horizon mist (`#cfe2f2`), matching the scene's linear distance fog (`32–76 m`) seamlessly at `elev = 0`.
  - Adds a dual-exponent forward-scattered **solar Mie aureole** ($\mu^{5} + \mu^{42}$) and a **limb-darkened HDR solar disc** ($\sqrt{1 - r^2}$, peak linear HDR radiance `> 14.0`) locked 1:1 to `NORDIC_SUN_POSITION`.
- **Two-Altitude Procedural Cloudscape:**
  - **High-Altitude Cirrus (`8–10 km` shell):** Anisotropic domain-warped fBm ice-crystal wisps tinted by solar scatter.
  - **Volumetric-Shaded Cumulus (`1.8 km` shell):** Spherical-shell projection (`projectToCloudShell`) of a 5-octave domain-warped billow density field. Evaluates a **3-tap directional Beer-Lambert raymarch** toward `uSunDir` inside the fragment shader to compute self-shadowing (`transmittance = exp(-shadowAccum * 1.15)`), dark flat cloud bases, bright sunlit tops, and forward-scattered silver linings (`pow(max(mu, 0), 6)`).
- **Nordic Blue-Hour Twilight & Starfield Mode (`uDaylight = 0`):** Transitions to a high-latitude dusk afterglow with a 3D cell-hashed pinpoint starfield (`210^3` directional cells) with subtle atmospheric scintillation.
- **Synced IBL Environment Map:** `NordicEnvironmentSkyBake` renders the exact same procedural sky shader into `@react-three/drei`'s `<Environment resolution={256} frames={1}>` cubemap so metallic steel beams, galvanized hangers, triple-glazed windows, and porcelain tiles reflect authentic sky colors.

---

## 6. Subsurface Scattering (SSS)

**Implementation:** `src/components/three/subsurfaceScattering.ts`

Thin, fibrous, waxy, and organic materials in Norwegian construction and nature (human skin on workers, spruce needles, silver birch leaves, meadow grass, closed-cell EPS S80/S150 markisolasjon, Glava/Rockwool mineral wool batts, `0.20 mm` PE vapor barriers, `0.40 mm` HDPE radon membranes, PEX heating pipes, and planed softwood) scatter light internally rather than obeying hard Lambertian `max(N·L, 0)` cutoffs.

`applySubsurfaceScattering()` overrides `RE_Direct` and `RE_IndirectDiffuse` inside Three.js's physical lighting chunk with three physical mechanisms:

1. **Energy-Normalized Wrapped Diffuse & Terminator Bleed:**
   $$NdotL_{\text{wrap}} = \text{clamp}\!\left(\frac{\mathbf{N}\cdot\mathbf{L} + w}{1 + w},\; 0,\; 1\right), \qquad \text{norm} = \frac{1}{1 + 0.5 w}$$
   Injects colored lateral dermal/foam/chlorophyll subsurface bleed (`uTek17SssColor * band * strength`) right across the `N·L = 0` shadow terminator where standard Lambertian shading drops abruptly to black.
2. **Distorted Forward-Scattered Backlit Phase Lobe:**
   $$\mathbf{H}_{\text{back}} = \text{normalize}(\mathbf{L} + \mathbf{N} \cdot d), \qquad I_{\text{trans}} = \text{clamp}(-\mathbf{V}\cdot\mathbf{H}_{\text{back}},\; 0,\; 1)^{p} \cdot k_{\text{trans}}$$
   Simulates sunlight transmitting *through* backlit leaves, workers' ears, thin HDPE/PE membranes, and EPS board edges toward the camera.
3. **Unshadowed Thin-Silhouette Rim Transmission (`thinPass`) & Multi-Scattered Sky Fill (`ambientScatter`):**
   Adds grazing rim translucency $(1 - |\mathbf{N}\cdot\mathbf{V}|)^2$ on backlit thin silhouettes (`dot(-V, L)`) alongside sky-dome indirect subsurface fill. Twelve calibrated optical presets (`SSS_PRESETS`) cover every translucent material class in the scene.

---

## 7. GPU-Instanced 3D Botanical Grass (75,000 Blades in 2 Draw Calls)

**Implementation:** `src/components/three/InstancedGrass3D.tsx`

Rather than flat alpha-card billboards, exterior turf is rendered as **75,000 true 3D curved geometric blades** in just **2 WebGL draw calls** (`60,000` wild Nordic meadow blades around the plot + `15,000` manicured garden lawn blades on Step 16 backfill):

- **9-Vertex / 7-Triangle Curved Midrib Blade Geometry (`createCurvedGrassBladeGeometry`):**
  - Parameterized along normalized height $t \in [0, 1]$ with botanical width taper $w(t) = 1 - 0.88\,t^{1.45}$, parabolic forward arch $z(t) = 0.24\,t^2$, and a V-shaped central midrib crease (`zFold`) with tilted side normals (`nx = ±0.42`) so each narrow blade catches directional 3D sun glints from any 360° viewing angle.
- **Single-Pass `THREE.InstancedMesh` Hardware Instancing (`aBladeParams` `vec4`):**
  - Renders all `60,000` meadow blades in one `THREE.InstancedMesh` and all `15,000` garden lawn blades in a second `THREE.InstancedMesh`, storing `(hueShift, bendAmp, windPhase, lushness)` in a single `InstancedBufferAttribute` alongside the `4×4` column-major `instanceMatrix` buffer (seeded deterministically via `Mulberry32` into natural multi-blade clumps).
- **Strict Geometric Exclusion Zones:**
  - `isExcludedFromNordicMeadowGrass` and `isExcludedFromHouseBackfillLawn` guarantee zero grass blades sprout inside the crushed-gravel pad, driveway, granite curbs, open pond water (`pm < 1.035`), granite boulders, tree trunks, `500 mm` capillary house drip-gravel strip, east timber terrace, entrance ramp, or stairs.
- **GPU Vertex & Fragment Botanical Shading:**
  - **Arc-Length-Preserving Cantilever Bend:** Travelling wind gusts bend blades quadratically ($t^2$) along `uTek17WindDir` while depressing `transformed.y` by $-0.42 \frac{\Delta x^2 + \Delta z^2}{h}$ so flexed blades never stretch unnaturally.
  - **Backface-Safe Upward Normal Blending:** Blends `DoubleSide` blade normals toward transformed `vGrassUpView` ($38\%$ at base $\to 72\%$ at tip) to prevent dark flipped-normal artifacts when viewing downwind vs. upwind, paired with `SSS_PRESETS.turfGrass`, root-sheath ambient occlusion, and waxy cuticle roughness variation.

---

## 8. Coherent Multi-Scale GPU Vertex Wind

**Implementation:** `src/components/three/vertexWind.ts`

All flexible outdoor assets share a single global wind state (`SHARED_WIND_UNIFORMS`: `uTek17WindTime`, `uTek17WindDir = normalize(0.84, 0.54)`, `uTek17WindGustAmp`) updated once per frame in `SceneCanvas.tsx`. A coherent 2D travelling gust envelope (`tek17WindGustEnvelope`) sweeps across world coordinates `(wx, wz)` so grass, trees, pond ripples, reeds, ribbons, and insects react in physical phase as each gust passes:

1. **Hierarchical `'tree'` Mode (14 Blender Spruce & Silver Birch Trees + Pond Cattail Reeds):**
   - Combines quadratic cantilever trunk sway ($h_{\text{norm}}^2$) along `wDir`, secondary cross-wind branch bobbing ($h_{\text{norm}}^{1.35}$), and 3D radial leaf/needle micro-flutter.
   - **Trunk-to-Foliage Lock:** `spruceTrunk` and `spruceNeedles` (and `birchTrunk` / `birchLeaves`) share identical `refSize`, `pinOffset`, `swayAmp`, `branchAmp`, and `speed` (`flutterAmp = 0` on bark), guaranteeing foliage never detaches from branches during gusts.
2. **Ground `'shrub'` Mode with Automatic Indoor Shelter Mask (`shelterIndoors`):**
   - Pinned at ground roots (`pinOffset`) with smooth vertical shear; when `shelterIndoors: true` (`terracePlanter`), a world-space house-envelope SDF smoothly attenuates wind to `0.000` inside `(|wx| < 4.72, |wz| < 3.62)` so indoor living-room plants remain still while outdoor terrace planters sway in the breeze.
3. **Trailing `'ribbon'` Mode (Surveyor Stake `Merkebånd` & 3D Conical HMS `Vindpølse` Windsock):**
   - Pinned `0.000 m` at the stake/ring attachment (`x = 0`) with quadratic Whip-Tail amplitude growth along $+X$ driven by downstream-propagating travelling sine waves (`ph - xNorm * 4.4`).
4. **4-Edge-Tied `'banner'` Mode (HMS Facade Scaffolding Banner & Step 16 Blower Door Shroud):**
   - Pinned at the four corner ties (`cornerPin`) so winds billow the fabric belly outward along local $Z$ with travelling surface ripples.

---

## 9. Gerstner Water Waves, Snell-Refracted Caustics & Planar Reflections

**Implementation:** `src/components/three/NordicGardenPond3D.tsx`, `src/components/three/NordicSiteEnvironment.tsx`

The West meadow garden pond (`Skogsdam`, centered at `x = -10.65 m, z = 1.55 m`, $R_x = 1.85\text{ m}, R_z = 2.66\text{ m}$, brimming water plane $y = -0.886\text{ m}$ over a full-volume `1.05 m` deep U-shaped sandy pebble bowl down to $y = -1.936\text{ m}$ with 15 multi-depth submerged river stones) combines an adaptive `21.8 cm` meadow mesh cutout (seamlessly overlapped by the `pm = 1.34` grassy pond bank) with three coupled real-time water rendering techniques:

### A. Wind-Coupled Small Trochoidal Gerstner Waves & Travelling "Cat's-Paw" Wind Ripples
- Sums 6 directional gravity-capillary Gerstner wavelets ($\lambda \in [0.108, 0.58]\text{ m}$, $A \in [1.8, 9.0]\text{ mm}$, fanned $\pm 32^\circ$ around `uTek17WindDir`) across a dense `44 × 88` upward-wound (`+Y` CCW) polar water surface mesh in the vertex shader plus 3 fine wind-gust-boosted capillary micro-wavelets ($\lambda \in [4.1, 8.2]\text{ cm}$), travelling downwind **"cat's-paw"** gust patches (`catPawPatch`), micro-capillary wind streaks (`streakRipple`), and silver-blue wind-crest highlights (`windCrestSheen`) per-pixel in the fragment shader:
  $$\mathbf{P}(x, z, t) = \begin{pmatrix} x \\ y_0 \\ z \end{pmatrix} + \sum_{i=1}^{N} \begin{pmatrix} Q_i A_i d_{i,x} \cos\phi_i \\ A_i \sin\phi_i \\ Q_i A_i d_{i,z} \cos\phi_i \end{pmatrix}, \qquad \phi_i = k_i (\mathbf{d}_i \cdot \mathbf{x}) - \omega_i t$$
- Uses exact gravity-capillary dispersion $\omega_i = \sqrt{g k_i + \frac{\sigma}{\rho} k_i^3}$ ($g = 9.81\text{ m/s}^2$, $\sigma/\rho = 7.4 \times 10^{-5}\text{ m}^3/\text{s}^2$), wind-fetch amplification across the pond, shoreline shoaling damping ($1 - \text{smoothstep}(0.68, 1.0, pm)$), and loop-free Jacobian steepness ($\sum Q_i k_i A_i \approx 0.20 < 1$).
- Computes exact analytical surface normals from the partial-derivative tangent vectors $\mathbf{N} = \text{normalize}(\partial_z \mathbf{P} \times \partial_x \mathbf{P})$.

### B. 4K-Shadow-Masked Snell-Refracted Chromatic Underwater Caustics
- Applied exclusively to the sandy/pebbly underwater basin (`POND_MATS.basin`, strictly gated inside $pm < 0.90$ and depth $> 3.5\text{ cm}$ so dry/shoreline stones never receive artificial water blotches).
- Projects each 3D floor point $\mathbf{p}$ upward along the Snell-refracted solar ray ($\eta = \frac{n_{\text{air}}}{n_{\text{water}}} = 0.75$) to its water-entry coordinate $\mathbf{s}_{xz}$, modulates focal gain by Gerstner wave-crest convex curvature ($k_i^2 A_i \sin\phi_i$) and wind gusts, and evaluates dual rotated wind-advected Voronoi cellular cusp-ridge networks (`exp(-edge * 7.2)`) at three slightly offset refracted wavelengths (`-disp`, `0`, `+disp`) for subtle **RGB water-prism chromatic dispersion**.
- Hooks directly into `RE_Direct_Tek17PondCaustics` multiplied by `directLight.color`, so **4096×4096 tree and boulder shadows automatically mask underwater caustics**.

### C. Radiative-Transfer Partial Transparency & Real-Time Planar Mirror Reflections with Oblique Near-Plane Clipping
- **Mirrored Virtual Camera (`computePlanarReflectionMatrices`):** Reflects the main `PerspectiveCamera` position, look-at target, and `up` vector across the horizontal plane $y = -0.886\text{ m}$ (`det(matrixWorld) = +1`, preserving `gl.CCW` front-face triangle winding) and temporarily centers `nordic-atmospheric-sky-dome` onto `virtualCamera.position` for zero-parallax cloud reflections.
- **Eric Lengyel's Oblique View-Frustum Near-Plane Clipping:** Transforms the world water plane $\mathbf{n} = (0, 1, 0), y = -0.886\text{ m}$ into `virtualCamera` view space and replaces the third row (`elements[2, 6, 10, 14]`) of `virtualCamera.projectionMatrix` so the hardware near clip plane (`z_ndc = -1`) coincides exactly with the water surface—hardware-clipping 100% of submerged stones and the underwater pond bed out of the reflection.
- **Sapphire-Cerulean Radiative-Transfer Transparency + Un-Dimmed Planar Reflections:** Renders offscreen into a `512 × 512` `HalfFloatType` target (`gl.shadowMap.autoUpdate = false`), samples world-space Gerstner-normal-perturbed coordinates $\mathbf{M}_{\text{refl}} \cdot (x + N_x \delta,\; y_{\text{water}},\; z + N_z \delta,\; 1)^T$, applies red-selective Beer-Lambert blue depth absorption ($\exp(-d \cdot (0.96, 0.38, 0.11))$) to the sandy pond bed alongside a clear sapphire-cerulean in-water scattering gradient (`shallowBlue -> deepSapphire`), and decomposes standard alpha blending via $1 - \alpha \approx (1 - F_{\text{eff}}) e^{-0.46\,d}$ so **55%–82% of the illuminated `1.05 m` sandy bottom, caustics, and 15 submerged stones shine clearly through the blue water** while **100% of the blue-harmonized Fresnel planar mirror reflection, wind-crest glints, and GGX solar sparkles** ride vividly on the rippled surface.

---

## 10. Single-Draw-Call GPU Particle Insect System

**Implementation:** `src/components/three/GpuInsects3D.tsx`

Animates **640 outdoor Nordic insects** in **1 `THREE.Points` GPU draw call** with **zero per-frame CPU particle loops**:

- **4 Ecological Species & Habitat Buffers (`generateGpuInsectSwarmData`):**
  - **Species `0` (`300` Pond Midges & Mayflies):** Swirling vertical dancing columns clustered around the swaying cattail reed beds and pond rim, with a `22%` bioluminescent firefly/glow-swarmer sub-population (`Sankthansorm / lysbiller`).
  - **Species `1` (`32` Pond Dragonflies & Damselflies):** Skimming `5–35 cm` above open pond water (and visible in the pond's planar mirror reflection!) using stepped **hover-and-dart** waypoint interpolation:
    $$\tau_{\text{dart}} = \text{smoothstep}(0.66,\; 0.96,\; \text{fract}(0.52\,\tau))$$
    which alternates stationary hovering tremors with rapid point-to-point darts.
  - **Species `2` (`190` Meadow Pollinators — Hoverflies & Bumblebees):** Foraging loops `28–90 cm` above the 3D meadow grass outside the house construction exclusion envelope.
  - **Species `3` (`118` Canopy Swarmers):** Sunbeam-backlit swarms beside the silver birch and spruce crowns.
- **Analytic GPU Velocity Alignment & `gl_PointCoord` Anatomical SDFs:**
  - The vertex shader evaluates `evalInsectWorldPos` at both $t$ and $t + 0.018\text{ s}$, projecting both to NDC to derive the exact 2D screen-space flight heading `vHeading2D`.
  - The fragment shader rotates `gl_PointCoord` by `vHeading2D` into the insect's local body frame and evaluates anti-aliased 2D capsule SDFs (`sdSegment2D`) for segmented iridescent teal dragonfly abdomens + 4 sweeping gossamer wings, striped amber/black bumblebee bodies + blurred wing fans, and Mie forward-scattered golden sunlit wings (`pow(max(dot(viewDir, -sunDir), 0), 3.2)`).
  - `onBeforeRender` dynamically scales `uPixelScale` from the active render target height (`getRenderTarget()?.height ?? drawingBufferHeight`) so `gl_PointSize` renders at exact physical proportions in both the main retina canvas and the `512 × 512` pond reflection pass.

---

## 11. 16-Bit HalfFloat Linear HDR + 4× MSAA Soft-Knee Emissive Bloom

**Implementation:** `src/components/three/EmissiveBloomPostProcessing.tsx`

- **Isolated 4× WebGL2 MSAA Scene Target (`MsaaSceneWithDepthCapturePass`):**
  - Renders the 3D scene into a dedicated `4× MSAA` `HalfFloatType` `WebGLRenderTarget` (`LinearSRGBColorSpace`), hardware-resolves both color and depth once per frame, and copies the linear HDR color into single-sample `HalfFloatType` `EffectComposer` ping-pong targets (`samples: 0`) so full-screen 2D blur passes run at peak memory bandwidth without triggering `gl.invalidateFramebuffer` artifacts on multisampled buffers.
- **Jiminez Max-Channel Soft-Knee HDR Excess Extraction (`createSoftKneeHighPassMaterial`):**
  - Replaces Three.js's stock Rec.709 `luminance()` step filter (which severely under-weights deep red `0.2126` and blue `0.0722` LEDs and flickers on hard thresholds) with a color-neutral max-channel quadratic soft-knee curve:
    $$b = \max(R, G, B), \qquad s = \frac{\text{clamp}(b - T + K,\; 0,\; 2K)^2}{4K}, \qquad \mathbf{C}_{\text{bloom}} = \min(\mathbf{C},\; C_{\max}) \cdot \frac{\max(s,\; b - T)}{\max(b,\; \epsilon)}$$
  - With $T = 1.48$, $K = 0.34$ ($T - K = 1.14$), and $C_{\max} = 18.0$:
    - Sunlit matte white EPS insulation boards, white house trim, and white cumulus clouds ($b \approx 0.95\text{–}1.12 < 1.14$) extract **exact `0.000` bloom** (zero milky scene washout).
    - Calibrated HDR emissive light sources—warm `2700K` pond bollard lanterns (`4.4`, plus their planar reflections in the pond), bioluminescent fireflies & sunlit wing glints (`2.8–4.2`), `50W` site LED tripod worklights (`4.2`), green rotary cross-lasers (`3.8`), `400V Byggestrømskap` indicators, wood-stove hearth embers (`4.0`), and house/bathroom luminaires (`3.4–3.8`)—bloom smoothly across 5 progressive separable Gaussian mip levels.

---

## 12. Linear HDR Thin-Lens Vogel-Disk Bokeh Depth of Field

**Implementation:** `src/components/three/DepthOfFieldPass.ts`

- **Zero-Extra-Render Hardware `DepthTexture`:**
  - Attaches a 32-bit floating-point `THREE.DepthTexture` (`THREE.FloatType`, `NearestFilter`, `resolveDepthBuffer = true`) directly to the primary `4× MSAA` `HalfFloatType` scene FBO. Because hardware `gl.blitFramebuffer(..., COLOR_BUFFER_BIT | DEPTH_BUFFER_BIT, NEAREST)` resolves depth during the main render pass, every vertex-wind-displaced grass blade, swaying tree branch, and worker has 100% pixel-accurate depth in **zero extra scene draw calls** (avoiding `scene.overrideMaterial` ghosting).
- **Thin-Lens Signed Circle of Confusion & 5-Tap Center-Reticle Surface Focus Lock (`dofEvalSignedCocAtFocus`):**
  - Linearizes hardware window depth $z_{\text{frag}} \in [0, 1]$ to view-space meters $z \in [z_{\text{near}}, z_{\text{far}}]$, locks focal distance onto a 5-tap center-viewport depth probe (`reticleDepth`) so zooming or arrow-key walking never blurs the inspected subject when `OrbitControls.target` floats in mid-air, and evaluates a subtle $f/5.6$ architectural thin-lens defocus curve (`aperture = 0.0126`, `maxBlurUv = 0.0028` $\approx 3.0\text{ px}$ max radius at `1080p`) with a wide hyperfocal deadband $\Delta_{\text{dead}}$:
    $$D_{\text{raw}}(z) = \frac{A \cdot (z - z_{\text{focus}})}{z \cdot (0.45 + 0.24\,z_{\text{focus}})}$$
  - Keeps the entire `10–34 m` building site & perimeter trees at **exact `0.000 px` blur** during overview steps and keeps mid-range worker/pond inspections (`5–13.5 m`) razor-sharp, applying only a subtle optical softening to distant background ridges and extreme macro close-ups.
- **Pre-Tonemap 24-Tap Golden-Angle Vogel Disk & Foreground Non-Bleed Rejection:**
  - Samples 24 uniformly distributed circular aperture taps $\mathbf{u}_k = \sqrt{\frac{k + 0.5}{24}} (\cos(k\varphi),\; \sin(k\varphi))$ ($\varphi = 2.39996323\text{ rad}$) in **linear HDR before `OutputPass`**, expanding out-of-focus lanterns, fireflies, and wave sparkles into luminous circular bokeh discs.
  - Rejects sharp closer foreground samples (`fgAllowed = smoothstep(reqNorm - 0.16, reqNorm + 0.12, abs(tapCoc))`) whenever `tapDepth < centerDepth`, eliminating foreground halo bleeding onto blurred backgrounds.
- **Smart Pond- & Orbit-Aware Follow-Focus (`computeSmartAutofocusDistance`):**
  - Smoothly racks focus (`7.5 s^-1` exponential damping) toward `OrbitControls.target`, automatically biasing focus onto the garden pond water (`~5.2 m`) when the viewer stands near the pond bank looking across the water.

---

## 13. Biomechanical Worker Choreography, Shoulder-Carry Kinematics, Collision Avoidance & Terrain Walking

**Implementation:** `src/components/three/carryBiomechanics.ts`, `src/components/three/GlbWorkerModel.tsx`, `src/components/three/ConstructionWorker3D.tsx`, `src/components/three/stepPacingEngine.ts`, `src/components/three/workerNavigation.ts`, `src/data/materialDepots.ts`, `src/components/three/keyboardWalkNavigation.ts`

1. **Zero-Shortcut 5-Beat Material Cycle, Closed-Chain Pickup Squat & Right-Shoulder Carry (`carryBiomechanics.ts`):**
   - Every construction element across all 16 TEK17 steps (28 L-elements, 44 EPS boards, rebar bars/mesh, PEX loops, timber studs, joists, joist hangers, roof tiles, wind-barrier sheets, windows, insulation batts, gypsum boards, bathroom tiles) is physically fetched by a rigged Blender GLB worker (`public/models/worker_rigged.glb`, 8 skeletal animation clips with world-$+X$-aligned sagittal bone rolls) from an organized outdoor material depot (`SiteMaterialYard`).
   - At the depot, the worker turns to face the stack (`resolveDepotStackTargetPos`), executes a closed-chain knee squat + hip hinge keeping both S3 boots planted flat at $Y = 0$, grasps the material with both gloved hands at stack height, lifts it through chest level, hoists elongated items (`beam`, `timber`, `cladding`, `batten`, `rebar`, `pipe`, `parquet`, `membrane`) onto the right shoulder with the right gloved hand wrapped around the load, carries it at mass-calibrated walking speed, and unshoulders/lowers (or tilts vertical for wall studs) smoothly into `seg.workPos` before fastening.
   - Once on task (`carry === 'none'`), `evaluateCraftWorkKinematics()` aims the rigged worker's spine, chest, head, and arms directly onto `seg.workPos` across floor, wall, and overhead (`reach`) elevations while driving vigorous trade-specific skeletal motions (`roller`, `trowel`, `drill`, `hammer`, `pipe`, `measure`, `inspect`, `pour`), paired with multi-stop preparation, workshop joinery, and room-by-room inspection tracks so no crew member ever stands idle waiting for another trade.
2. **Load-Dependent Human Walking Speed & Carry Biomechanics:**
   - `stepPacingEngine.ts` paces all trips at realistic human walking speeds (`0.95–1.48 m/s`) scaled by load mass class (`heavy`, `medium`, `light`, `empty`), driving distinct two-handed heavy lumbar lean, shoulder timber carry, and light tool carry skeletal animations.
3. **Doorway-Routed Wall Impenetrability & Coupled Multi-Worker Collision Avoidance:**
   - `workerNavigation.ts` routes all indoor/outdoor transitions strictly through active doorways and temporary site ramps (never through walls or closed envelopes) and resolves dynamic worker-to-worker separation forces coupled with wall segment constraints so workers never overlap each other or tunnel into walls—even in 4-worker doorway bottlenecks.
4. **Terrain-Following Keyboard Arrow-Key Scenery Walking (`keyboardWalkNavigation.ts`):**
   - `ArrowUp` / `ArrowDown` walk forward and backward along the camera's horizontal gaze vector (`4.4 m/s`, or `8.2 m/s` jog with `Shift`), tracking rolling outer-meadow terrain elevation (`getNordicWalkSurfaceY`) while enforcing safe eye-height clearance above ground and pond water; `ArrowLeft` / `ArrowRight` smoothly rotate yaw in place around the viewer's eye position while remaining 100% synchronized with `OrbitControls`.
5. **Bingham-Plastic Viscous B30 Concrete Pour, Outward Slump Creep & 3-Stage Pump-Boom IK (`src/components/three/concretePourPhysics.ts`, `src/components/three/steps/FoundationSteps.tsx`, `src/components/three/SiteProps3D.tsx`):**
   - During Step 3 (`0.78 .. 1.00`), an `81 × 65` (`5,265`-vertex) deformable 3D concrete heightfield simulates `72` Lagrangian viscous parcels deposited along a 4-bay serpentine pump-hose trajectory across the `9.58 m × 7.68 m` foundation basin (including the `-0.35 m` perimeter `kantbjelke` trenches and `-0.25 m` center `vot` footing).
   - Each poured parcel's slump radius $R(\Delta u) = R_0 + R_{\text{creep}}(1 - e^{-\Delta u / \tau_{\text{visc}}})^{0.74}$ expands slowly outward over time with 1st-order mirror-image damming against the 4 `L-element` ringmur walls and a rounded Bingham yield-stress snout (`flytekant`) that progressively engulfs the `35 mm` rebar chairs, `K131` steel mesh, and red `Ø16` PEX floor-heating loops while dynamic per-vertex wetness (`aConcreteWetness`) transitions from glistening dark wet cement slurry (`roughness ≈ 0.22`) to laser-leveled `Y = 0.000 m` steel-troweled B30 concrete.
   - Analytical 3-link Z-boom inverse kinematics (`PumpBoomTurret`, `BoomArm_0..2`, `DeliveryPipe_0..2`, angled coaxial `PouringHose`) actively sweeps the boom around in figure-8 & cross-bay spreading arcs while shooting a scrolling, pulsating 16-ring 3D parabolic concrete jet, 28 flying concrete globs/splash droplets, and aerated cement-slurry impact rings onto the rising pour mound, keeping all workers strictly outside the ringmur.
6. **ElevenLabs Nordic Ambient Soundtrack & Dual-Deck Equal-Power Crossfade Loop (`scripts/generate_elevenlabs_music.mjs`, `public/audio/nordic_ambient_bg.mp3`, `src/audio/backgroundMusicEngine.ts`, `src/components/ui/BackgroundMusicControl.tsx`):**
   - Synthesizes a 90-second instrumental Scandinavian acoustic & architectural ambient background composition via the ElevenLabs Music API (`POST /v1/music`, `force_instrumental: true`, `mp3_44100_128`) without exposing API credentials to the client bundle.
   - Plays infinitely and gaplessly using two preloaded `<audio>` decks crossfaded over the final `2.8 s` with an equal-power cosine/sine gain law ($\cos^2(\frac{\pi}{2}u) + \sin^2(\frac{\pi}{2}u) = 1$), smooth `1.2 s` fade-in / `0.35 s` fade-out, automatic first-gesture browser autoplay unlock, top-bar `Musikk` toggle + volume popover, and keyboard shortcut `B`.

---

## 14. Deterministic CPU/GPU Mirror Verification Suite

**Implementation:** `scripts/run-tests.mjs`, `tests/*.test.ts`

All **19 test suites (75 automated tests)** compile via `esbuild` and execute under Node's built-in test runner (`npm test`) in `< 6 seconds`:

| Test Suite | Verified Invariants |
|---|---|
| `tests/proceduralNoise.test.ts` | Bit-exact `[0..1]` periodic tile continuity across all 2D noise families, unit Scharr normal maps, `0.000 m` flat building-pad grading, GLSL world-noise patching |
| `tests/nordicSky.test.ts` | Sky dome material state (`BackSide`, `fog=false`, `depthWrite=false`), unit sun vector alignment, Rayleigh/Mie/Beer-Lambert cumulus & ACES shader chunks |
| `tests/subsurfaceScattering.test.ts` | Optical bounds across all 12 SSS presets, `RE_Direct_Tek17SSS` / `RE_IndirectDiffuse_Tek17SSS` injection, order-independent composition with `applyWorldProceduralNoise` |
| `tests/instancedGrass.test.ts` | 9-vertex / 7-triangle curved midrib blade geometry, terrain root seating & 100% hardscape/pond exclusion across 75,000 instances, combined wind + SSS shader compilation |
| `tests/vertexWind.test.ts` | 1:1 trunk-to-foliage sway lock on spruce/birch, indoor house-envelope shelter mask, global wind clock sync, triple-shader composition & synced 4K shadow `MeshDepthMaterial` |
| `tests/nordicPondGerstner.test.ts` | 360°-leveled `1.05 m` U-bowl pond basin, `+Y` CCW front-face polar triangle winding on water & basin meshes, sapphire-blue radiative-transfer partial transparency, loop-free wind-coupled small Gerstner waves & travelling cat's-paw wind ripples, radial caustic confinement (`pm < 0.90`), unobstructed meadow pond cutout, planar reflection virtual camera mirroring & Lengyel oblique underwater clipping |
| `tests/gpuInsects.test.ts` | 640 single-draw-call GPU particles across 4 habitats, strict house/water/terrain clearance across time & gusts, dragonfly hover-and-dart burst kinematics, velocity-aligned `gl_PointCoord` wingbeat shaders |
| `tests/emissiveBloom.test.ts` | Exact `[0, 0, 0]` bloom on sunlit diffuse white surfaces, color-balanced max-channel extraction across red/green/cyan/2700K amber HDR emissives, monotonic $C^1$ soft knee & firefly clamp |
| `tests/depthOfField.test.ts` | Perspective `DepthTexture` linearization accuracy (`< 1e-5 m`), thin-lens CoC across overview/pond/macro scales, pond-aware smart autofocus, 24-tap Vogel-disk foreground non-bleed shader |
| `tests/keyboardWalkNavigation.test.ts` | Horizontal gaze walking (`ArrowUp`/`ArrowDown`), in-place yaw turning (`ArrowLeft`/`ArrowRight`), `Shift` sprint, hill terrain tracking & world boundary clamping |
| `tests/shoulderCarryBiomechanics.test.ts` | Three-phase stack pickup squat -> right-shoulder hoist & gloved-hand grip -> floor/upright-stud put-down trajectories, hard-hat clearance, and 3D target-aimed skeletal craft kinematics across all 8 `WorkerAction` modes |
| `tests/concretePourSimulation.test.ts` | Bingham-plastic viscous B30 concrete outward slump creep, monotonic `0% -> 100%` basin & trench filling to `Y = 0.000 m`, 1:1 pump-hose nozzle-to-mound coupling, active boom-spreading & parabolic 3D jet arc, chained wetness PBR shader hook & exterior worker safety |
| `tests/backgroundMusic.test.ts` | ElevenLabs MP3 header & manifest integrity, zero-leaked-secret scan, equal-power (`cos² + sin² = 1`) dual-deck loop crossfade math, master fade envelope & preference persistence |
| `tests/choreographyAndDepots.test.ts` | 1:1 zero-shortcut build tracks across all 16 steps, real 3D depot fetching, physical carry biomechanics ordering, and global anti-idle worker activity & doorway-clearance bounds |
| `tests/walkingSpeedAndPacing.test.ts` | Realistic human walking speed bounds (`<= 1.65 m/s`) across every trip in all 16 steps |
| `tests/wallAndWorkerCollisions.test.ts` | End-to-end simulation of all 16 steps (`> 325,000` frames in `--deep-collisions`) verifying zero wall penetrations, zero wall tunnelings, and zero worker-to-worker overlaps |
| `tests/assetsAndSourceInvariants.test.ts` | Binary `.glb` rig/animation/IK/botanical-material integrity across all 5 `.glb` models, 100% disk presence of all diffuse & `*_normal.png` textures, anti-regression source guards |
| `tests/tek17StandardsAndData.test.ts` | TEK17 § 14-2 / § 14-3 energy & U-value calculators, BVN 1:50 / 1:100 wetroom slope & defect physics, contiguous micro-phase timelines |
| `tests/pipelineIntegrationGuards.test.ts` | Static GLSL brace/parenthesis/include/duplicate-uniform validation across all 18 shaders, HDR post-processing pass order, scene-tree mount guards, stone-caustic exclusion & living-documentation drift checks |

---

## 15. Critical Architectural Invariants & "Do-Not-Break" Maintenance Guardrails

Every subsystem above is protected by automated unit, GLSL, and integration guards (`npm test`). When extending or refactoring the 3D engine, preserve these core architectural invariants:

1. **Preserve Previous `onBeforeCompile` & `customProgramCacheKey` Hooks:**
   - Never assign `material.onBeforeCompile = ...` directly on a material that may already carry `applyWorldProceduralNoise`, `applySubsurfaceScattering`, `applyVertexWind`, or `applyPondUnderwaterCaustics`. Always chain the previous `onBeforeCompile` callback and append a unique pipe-delimited token to `customProgramCacheKey()`.
2. **Keep 4× MSAA Scene Capture Isolated from 2D Post-Processing Ping-Pong Buffers:**
   - In `src/components/three/EmissiveBloomPostProcessing.tsx`, `MsaaSceneWithDepthCapturePass` renders the 3D scene once into a dedicated `4× MSAA` `HalfFloatType` FBO with `resolveDepthBuffer = true` and `THREE.DepthTexture(..., THREE.FloatType)`, then copies linear HDR color into single-sample (`samples: 0`) `EffectComposer` buffers. Never draw post-processing passes back onto the multisampled scene FBO (which would re-trigger `gl.invalidateFramebuffer` or overwrite `depthTexture`).
3. **Maintain Strict Linear-HDR Post-Processing Order (`Capture -> Bloom -> DoF -> OutputPass`):**
   - Both `UnrealBloomPass` (with `createSoftKneeHighPassMaterial`) and `DepthOfFieldBokehPass` **must execute in linear HDR before `OutputPass`**, and intermediate post-processing shaders must **never** include `<tonemapping_fragment>` or `<colorspace_fragment>` (which `OutputPass` applies once at the end).
   - Keep `bloom.threshold - bloom.knee >= 1.14` (`1.48 - 0.34 = 1.14`) so sunlit diffuse white EPS insulation boards, white cladding trim, and white cumulus clouds never wash out with unwanted bloom.
4. **Never Remove the Meadow Pond Cutout, Flip Polar Pond Mesh Winding, or Re-Apply Caustics to 3D Stones:**
   - `createNordicMeadowGeometry()` in `src/components/three/NordicSiteEnvironment.tsx` must maintain its `8×8` local subdivision cutout (`minPm >= 1.055`) around `(NORDIC_POND_CENTER_X, NORDIC_POND_CENTER_Z)` so coarse meadow triangles never bridge over the water surface (`y = -0.886 m`), and both `createPondWaterSurfaceGeometry()` and `createPondBasinGeometry()` must retain upward `+Y` counter-clockwise quad winding `(a, b, d)` / `(a, d, c)` so `THREE.FrontSide` never backface-culls the water or basin.
   - `applyPondUnderwaterCaustics` must only be applied to the sandy pond basin (`POND_MATS.basin`, confined to `pm < 0.90` and depth `> 3.5 cm`)—**never** to `POND_MATS.shoreCobble` or `POND_MATS.submergedStone`.
5. **Maintain 1:1 Trunk-to-Foliage Wind Lock & GLB Material Names:**
   - When regenerating `public/models/nordic_spruce.glb` or `public/models/nordic_birch.glb` via `scripts/blender/generate_assets.py`, preserve material substrings `SpruceNeedle`, `Bark`, `BirchLeaf`, and `BirchBarkWhite` (targeted by `upgradeGlbBotanicalMaterial()`), and keep `refSize`, `swayAmp`, `branchAmp`, and `speed` identical between trunk and foliage presets in `src/components/three/vertexWind.ts`.
6. **Keep Bare Arrow Keys Reserved for 3D Scenery Walking in House Mode:**
   - In `src/App.tsx` and `src/components/three/SceneCanvas.tsx`, bare `ArrowUp` / `ArrowDown` / `ArrowLeft` / `ArrowRight` drive `stepKeyboardWalkCamera()` in House Mode (`maxPolarAngle = Math.PI * 0.82` so ground-level viewers can look up at roofs and trees); step switching uses `Alt + ArrowLeft/ArrowRight` or `[` / `]`.
7. **Keep Tests & Documentation Synchronized Before Every Build:**
   - `tests/pipelineIntegrationGuards.test.ts` automatically verifies that every file path cited in this document exists on disk and every `tests/*.test.ts` suite is listed in Section 14. Always run:
     ```bash
     npm test
     npm run typecheck
     npm run build
     ```
