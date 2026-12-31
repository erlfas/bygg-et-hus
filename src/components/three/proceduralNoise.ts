import * as THREE from 'three';

/**
 * 12 uniformly distributed 2D unit gradient vectors for periodic Perlin noise.
 */
const GRAD2: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [0.8660254, 0.5],
  [0.5, 0.8660254],
  [0, 1],
  [-0.5, 0.8660254],
  [-0.8660254, 0.5],
  [-1, 0],
  [-0.8660254, -0.5],
  [-0.5, -0.8660254],
  [0, -1],
  [0.5, -0.8660254],
  [0.8660254, -0.5],
];

/**
 * 12 classic Perlin 3D cube-edge gradient vectors.
 */
const GRAD3: ReadonlyArray<readonly [number, number, number]> = [
  [1, 1, 0],
  [-1, 1, 0],
  [1, -1, 0],
  [-1, -1, 0],
  [1, 0, 1],
  [-1, 0, 1],
  [1, 0, -1],
  [-1, 0, -1],
  [0, 1, 1],
  [0, -1, 1],
  [0, 1, -1],
  [0, -1, -1],
];

function quinticFade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic 32-bit integer avalanche hash for 2D lattice coordinates + seed.
 */
export function hash2i(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix | 0, 0x27d4eb2d) ^ Math.imul(iy | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Deterministic 32-bit integer avalanche hash for 3D lattice coordinates + seed.
 */
export function hash3i(ix: number, iy: number, iz: number, seed: number): number {
  let h =
    Math.imul(ix | 0, 0x27d4eb2d) ^
    Math.imul(iy | 0, 0x165667b1) ^
    Math.imul(iz | 0, 0x85ebca77) ^
    Math.imul(seed | 0, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Seamless toroidal (tile-periodic on u,v in [0,1]) 2D C2-smooth gradient Perlin noise in [-1, 1].
 * Guaranteed bit-exact periodic: f(0, v) === f(1, v) and f(u, 0) === f(u, 1).
 */
export function periodicPerlin2D(
  u: number,
  v: number,
  periodX: number,
  periodY: number,
  seed = 1337
): number {
  const px = Math.max(1, Math.round(periodX));
  const py = Math.max(1, Math.round(periodY));

  const x = u * px;
  const y = v * py;
  const ix0 = Math.floor(x);
  const iy0 = Math.floor(y);
  const fx = x - ix0;
  const fy = y - iy0;

  const wx0 = ((ix0 % px) + px) % px;
  const wx1 = (wx0 + 1) % px;
  const wy0 = ((iy0 % py) + py) % py;
  const wy1 = (wy0 + 1) % py;

  const g00 = GRAD2[hash2i(wx0, wy0, seed) % 12];
  const g10 = GRAD2[hash2i(wx1, wy0, seed) % 12];
  const g01 = GRAD2[hash2i(wx0, wy1, seed) % 12];
  const g11 = GRAD2[hash2i(wx1, wy1, seed) % 12];

  const n00 = g00[0] * fx + g00[1] * fy;
  const n10 = g10[0] * (fx - 1) + g10[1] * fy;
  const n01 = g01[0] * fx + g01[1] * (fy - 1);
  const n11 = g11[0] * (fx - 1) + g11[1] * (fy - 1);

  const sx = quinticFade(fx);
  const sy = quinticFade(fy);

  // Scale factor 1.4142 normalizes 2D Perlin amplitude cleanly into [-1, 1]
  return Math.max(-1, Math.min(1, lerp(lerp(n00, n10, sx), lerp(n01, n11, sx), sy) * 1.4142));
}

/**
 * Seamless tile-periodic multi-octave 2D Fractional Brownian Motion (fBm) in [-1, 1].
 * Uses integer octave period multiples so every octave wraps seamlessly across UV tile borders.
 */
export function periodicFbm2D(
  u: number,
  v: number,
  basePeriodX: number,
  basePeriodY: number,
  octaves = 4,
  seed = 1337,
  lacunarity = 2,
  gain = 0.5
): number {
  let sum = 0;
  let amp = 1;
  let ampSum = 0;
  let freqMult = 1;
  const bpx = Math.max(1, Math.round(basePeriodX));
  const bpy = Math.max(1, Math.round(basePeriodY));
  const stepMult = Math.max(2, Math.round(lacunarity));

  for (let o = 0; o < octaves; o++) {
    sum += amp * periodicPerlin2D(u, v, bpx * freqMult, bpy * freqMult, seed + o * 7919);
    ampSum += amp;
    amp *= gain;
    freqMult *= stepMult;
  }
  return ampSum > 0 ? sum / ampSum : 0;
}

/**
 * Seamless tile-periodic Ridged Multifractal 2D noise in [0, 1] — ideal for granite veins,
 * bark fissures, concrete trowel ridges, and polyethylene foil creases.
 */
export function periodicRidgedFbm2D(
  u: number,
  v: number,
  basePeriodX: number,
  basePeriodY: number,
  octaves = 4,
  seed = 2741,
  gain = 0.52
): number {
  let sum = 0;
  let amp = 1;
  let ampSum = 0;
  let weight = 1;
  let freqMult = 1;
  const bpx = Math.max(1, Math.round(basePeriodX));
  const bpy = Math.max(1, Math.round(basePeriodY));

  for (let o = 0; o < octaves; o++) {
    let signal = 1 - Math.abs(periodicPerlin2D(u, v, bpx * freqMult, bpy * freqMult, seed + o * 6151));
    signal *= signal;
    signal *= weight;
    weight = clamp01(signal * 1.85);
    sum += signal * amp;
    ampSum += amp;
    amp *= gain;
    freqMult *= 2;
  }
  return ampSum > 0 ? clamp01(sum / ampSum) : 0;
}

/**
 * Seamless tile-periodic Domain-Warped 2D fBm in [-1, 1]: evaluates fBm(p + warpAmp * fBm(p)).
 * Because the warp vector itself is periodic on [0,1]^2, the warped field remains 100% seamless!
 */
export function periodicWarpedFbm2D(
  u: number,
  v: number,
  basePeriodX: number,
  basePeriodY: number,
  octaves = 4,
  warpAmp = 0.08,
  seed = 4099
): number {
  const wx = periodicFbm2D(u, v, basePeriodX, basePeriodY, 3, seed + 101);
  const wy = periodicFbm2D(u, v, basePeriodX, basePeriodY, 3, seed + 211);
  return periodicFbm2D(u + warpAmp * wx, v + warpAmp * wy, basePeriodX, basePeriodY, octaves, seed + 307);
}

export interface Worley2DSample {
  /** Distance to nearest feature point, normalized to [0, 1]. */
  f1: number;
  /** Distance to second-nearest feature point, normalized to [0, 1]. */
  f2: number;
  /** Voronoi cell border distance (f2 - f1) in [0, 1] — ~0 right on cell boundaries! */
  edge: number;
  /** Deterministic random ID in [0, 1) unique to the winning Voronoi cell (ideal for zinc spangle crystals & stone grains). */
  cellId: number;
}

/**
 * Seamless toroidal 2D Cellular / Worley (Voronoi) noise on [0, 1]^2.
 * Models closed-cell EPS polystyrene beads, hot-dip galvanized zinc spangle crystals, and crushed gravel aggregate.
 */
export function periodicWorley2D(
  u: number,
  v: number,
  cellsX: number,
  cellsY: number,
  seed = 5179,
  jitter = 0.85
): Worley2DSample {
  const cx = Math.max(1, Math.round(cellsX));
  const cy = Math.max(1, Math.round(cellsY));
  const x = u * cx;
  const y = v * cy;
  const ix = Math.floor(x);
  const iy = Math.floor(y);

  let d1 = 1e9;
  let d2 = 1e9;
  let winHash = 0;

  for (let dy = -1; dy <= 1; dy++) {
    const ncy = (((iy + dy) % cy) + cy) % cy;
    for (let dx = -1; dx <= 1; dx++) {
      const ncx = (((ix + dx) % cx) + cx) % cx;
      const h = hash2i(ncx, ncy, seed);
      const jx = 0.5 + (((h & 0xffff) / 65535) - 0.5) * jitter;
      const jy = 0.5 + ((((h >>> 16) & 0xffff) / 65535) - 0.5) * jitter;

      const px = ix + dx + jx;
      const py = iy + dy + jy;
      const distSq = (px - x) * (px - x) + (py - y) * (py - y);

      if (distSq < d1) {
        d2 = d1;
        d1 = distSq;
        winHash = h;
      } else if (distSq < d2) {
        d2 = distSq;
      }
    }
  }

  const f1 = Math.min(1, Math.sqrt(d1));
  const f2 = Math.min(1, Math.sqrt(d2));
  return {
    f1,
    f2,
    edge: clamp01(f2 - f1),
    cellId: (winHash >>> 8) / 16777216,
  };
}

/**
 * Continuous 3D C2-smooth gradient Perlin noise in [-1, 1] for 3D terrain, boulder, hill & cloud sculpting.
 */
export function perlin3D(x: number, y: number, z: number, seed = 7919): number {
  const ix0 = Math.floor(x);
  const iy0 = Math.floor(y);
  const iz0 = Math.floor(z);
  const fx = x - ix0;
  const fy = y - iy0;
  const fz = z - iz0;

  const sx = quinticFade(fx);
  const sy = quinticFade(fy);
  const sz = quinticFade(fz);

  const dotGrad = (ix: number, iy: number, iz: number, dx: number, dy: number, dz: number) => {
    const g = GRAD3[hash3i(ix, iy, iz, seed) % 12];
    return g[0] * dx + g[1] * dy + g[2] * dz;
  };

  const n000 = dotGrad(ix0, iy0, iz0, fx, fy, fz);
  const n100 = dotGrad(ix0 + 1, iy0, iz0, fx - 1, fy, fz);
  const n010 = dotGrad(ix0, iy0 + 1, iz0, fx, fy - 1, fz);
  const n110 = dotGrad(ix0 + 1, iy0 + 1, iz0, fx - 1, fy - 1, fz);
  const n001 = dotGrad(ix0, iy0, iz0 + 1, fx, fy, fz - 1);
  const n101 = dotGrad(ix0 + 1, iy0, iz0 + 1, fx - 1, fy, fz - 1);
  const n011 = dotGrad(ix0, iy0 + 1, iz0 + 1, fx, fy - 1, fz - 1);
  const n111 = dotGrad(ix0 + 1, iy0 + 1, iz0 + 1, fx - 1, fy - 1, fz - 1);

  const nx00 = lerp(n000, n100, sx);
  const nx10 = lerp(n010, n110, sx);
  const nx01 = lerp(n001, n101, sx);
  const nx11 = lerp(n011, n111, sx);

  const nxy0 = lerp(nx00, nx10, sy);
  const nxy1 = lerp(nx01, nx11, sy);

  return Math.max(-1, Math.min(1, lerp(nxy0, nxy1, sz) * 1.1547));
}

/**
 * Multi-octave 3D Fractional Brownian Motion (fBm) in [-1, 1].
 */
export function fbm3D(
  x: number,
  y: number,
  z: number,
  octaves = 4,
  seed = 7919,
  lacunarity = 2.03,
  gain = 0.5
): number {
  let sum = 0;
  let amp = 1;
  let ampSum = 0;
  let freq = 1;

  for (let o = 0; o < octaves; o++) {
    sum += amp * perlin3D(x * freq, y * freq, z * freq, seed + o * 4999);
    ampSum += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return ampSum > 0 ? sum / ampSum : 0;
}

/**
 * Exact coordinates & brimming water elevation of the natural Scandinavian garden/forest pond
 * nestled in the West meadow outside the gravel construction pad.
 */
export const NORDIC_POND_CENTER_X = -10.65;
export const NORDIC_POND_CENTER_Z = 1.55;
export const NORDIC_POND_RX = 1.85;
export const NORDIC_POND_RZ = 2.66;
export const NORDIC_POND_WATER_Y = -0.886;

/**
 * Computes normalized organic scalloped radial coordinate for the exterior pond:
 * - `0.0` at pond center `(-10.65, 1.55)`
 * - `1.0` along the organic scalloped water shoreline
 * - `> 1.0` outside the shoreline on the grassy pond bank
 */
export function getNordicPondMetric(wx: number, wz: number): number {
  const dx = (wx - NORDIC_POND_CENTER_X) / NORDIC_POND_RX;
  const dz = (wz - NORDIC_POND_CENTER_Z) / NORDIC_POND_RZ;
  const rRaw = Math.hypot(dx, dz);
  if (rRaw < 1e-6) return 0;
  const theta = Math.atan2(dz, dx);
  const contour =
    1.0 +
    0.085 * Math.sin(3 * theta + 0.65) +
    0.055 * Math.cos(2 * theta - 1.05) +
    0.032 * Math.sin(5 * theta + 2.1);
  return rRaw / contour;
}

/**
 * Computes deterministic 3D fBm terrain elevation offset (in meters) for the outer Nordic meadow
 * while guaranteeing an exact 0.000 m flat grading envelope across the entire excavated building lot,
 * material depots, crane/pump pads, and driveway corridor — plus carving a 360°-leveled 40 cm deep
 * pond basin in the West meadow!
 */
export function getNordicTerrainDeltaY(wx: number, wz: number): number {
  // Flat grading envelope 1: Building pad, boundary stakes, material yards & heavy vehicles
  const padDist = Math.max(Math.abs(wx) - 9.2, Math.abs(wz - 1.1) - 8.4);
  // Flat grading envelope 2: Driveway & granite curb corridor
  const driveDist = Math.max(Math.abs(wx + 1.2) - 3.2, Math.abs(wz - 12.5) - 6.2);
  const outsideDist = Math.max(0, Math.min(padDist, driveDist));

  let baseDeltaY = 0;
  if (outsideDist > 0) {
    const blend = smoothstep(0.0, 4.4, outsideDist);
    const rolling = fbm3D(wx * 0.072, 0.35, wz * 0.072, 4, 317) * 0.68;
    const ridge = Math.max(0, fbm3D(wx * 0.031 + 11.4, 1.1, wz * 0.031 - 7.8, 3, 419)) * 1.15;
    baseDeltaY = blend * (rolling + ridge);
  }

  // Carve full-volume 1.05 m deep U-shaped pond bowl + leveled 360° shoreline bank berm (+4.2 cm above brimming water)
  const pm = getNordicPondMetric(wx, wz);
  if (pm < 1.38) {
    let pondDeltaY: number;
    if (pm <= 1.0) {
      // Deep U-bowl from -1.016 m (world Y = -1.936 m => 1.05 m water depth beneath -0.886 m waterline!) up to +0.034 m at pm = 1.0
      const tIn = smoothstep(0.0, 1.0, pm);
      const uBowl = Math.pow(tIn, 1.65);
      pondDeltaY = -1.016 * (1 - uBowl) + 0.034 * uBowl;
    } else if (pm <= 1.14) {
      // Gentle dry shoreline bank rising from waterline (+0.034) up to +0.076 m (world Y = -0.844 m)
      const tRim = smoothstep(1.0, 1.14, pm);
      pondDeltaY = 0.034 * (1 - tRim) + 0.076 * tRim;
    } else {
      const tOut = smoothstep(1.14, 1.38, pm);
      return 0.076 * (1 - tOut) + baseDeltaY * tOut;
    }
    return pondDeltaY;
  }

  return baseDeltaY;
}

/**
 * Creates a subdivided `THREE.IcosahedronGeometry` displaced radially by 3D Perlin fBm & strata ridges,
 * with freshly recomputed smooth vertex normals — used for craggy granite boulders, hills, and clouds!
 */
export function createSculptedNoiseSphereGeometry(
  radius: number,
  detail: number,
  options: {
    freq?: number;
    amp?: number;
    ridgeAmp?: number;
    anisotropy?: [number, number, number];
    seed?: number;
    flattenBottom?: number;
  } = {}
): THREE.IcosahedronGeometry {
  const {
    freq = 1.6,
    amp = 0.22,
    ridgeAmp = 0.08,
    anisotropy = [1, 1, 1],
    seed = 5107,
    flattenBottom = 0,
  } = options;

  const geom = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geom.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const len = Math.hypot(vx, vy, vz) || 1;
    const nx = vx / len;
    const ny = vy / len;
    const nz = vz / len;

    const sx = nx * anisotropy[0] * freq;
    const sy = ny * anisotropy[1] * freq;
    const sz = nz * anisotropy[2] * freq;

    const fbm = fbm3D(sx, sy, sz, 4, seed);
    const ridge = 1 - Math.abs(perlin3D(sx * 1.85 + 7.3, sy * 1.85, sz * 1.85 - 4.1, seed + 97));
    const disp = 1 + fbm * amp + (ridge - 0.5) * ridgeAmp;

    let ox = vx * disp;
    let oy = vy * disp;
    let oz = vz * disp;
    if (flattenBottom > 0 && oy < -radius * flattenBottom) {
      oy = -radius * flattenBottom + (oy + radius * flattenBottom) * 0.25;
    }
    pos.setXYZ(i, ox, oy, oz);
  }

  geom.computeVertexNormals();
  return geom;
}

/**
 * Synthesizes a seamless sRGB `THREE.DataTexture` albedo map directly from a procedural noise callback
 * `sampleRgb(u, v) -> [r, g, b]` (channels in [0..255]) — works identically in WebGL and Node.js!
 */
export function createProceduralColorTexture(
  size: number,
  repeatX: number,
  repeatY: number,
  sampleRgb: (u: number, v: number) => [number, number, number]
): THREE.DataTexture {
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    // Row 0 in DataTexture (flipY=false) corresponds to v=0 (bottom), matching Three.js UV convention
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const [r, g, b] = sampleRgb(u, v);
      const idx = (y * size + x) * 4;
      out[idx] = r < 0 ? 0 : r > 255 ? 255 : Math.round(r);
      out[idx + 1] = g < 0 ? 0 : g > 255 ? 255 : Math.round(g);
      out[idx + 2] = b < 0 ? 0 : b > 255 ? 255 : Math.round(b);
      out[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(out, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Synthesizes a seamless linear (`THREE.NoColorSpace`) `THREE.DataTexture` PBR roughness map
 * from `sampleRough(u, v)` returning roughness in [0, 1].
 */
export function createProceduralRoughnessTexture(
  size: number,
  repeatX: number,
  repeatY: number,
  sampleRough: (u: number, v: number) => number
): THREE.DataTexture {
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const byteVal = Math.round(clamp01(sampleRough(u, v)) * 255);
      const idx = (y * size + x) * 4;
      out[idx] = byteVal;
      out[idx + 1] = byteVal; // Three.js roughnessMap reads .g channel
      out[idx + 2] = byteVal;
      out[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(out, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Synthesizes a seamless OpenGL tangent-space RGB `THREE.DataTexture` normal map (`NoColorSpace`)
 * directly from a periodic heightfield `sampleHeight(u, v) -> [0, 1]` via a wrap-around 3x3 Scharr filter.
 */
export function createProceduralNormalTexture(
  size: number,
  repeatX: number,
  repeatY: number,
  strength: number,
  sampleHeight: (u: number, v: number) => number
): THREE.DataTexture {
  const hField = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      hField[y * size + x] = sampleHeight(u, v);
    }
  }

  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    // Here y increases upward with v in [0, 1)!
    const yd = (y - 1 + size) % size;
    const yu = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xl = (x - 1 + size) % size;
      const xr = (x + 1) % size;

      const hUL = hField[yu * size + xl];
      const hU = hField[yu * size + x];
      const hUR = hField[yu * size + xr];
      const hL = hField[y * size + xl];
      const hR = hField[y * size + xr];
      const hDL = hField[yd * size + xl];
      const hD = hField[yd * size + x];
      const hDR = hField[yd * size + xr];

      // 3x3 Scharr derivative along +U (right) and +V (up)
      const dHdU = (3 * hUR + 10 * hR + 3 * hDR - (3 * hUL + 10 * hL + 3 * hDL)) / 32;
      const dHdV = (3 * hUL + 10 * hU + 3 * hUR - (3 * hDL + 10 * hD + 3 * hDR)) / 32;

      let nx = -dHdU * strength * 4.0;
      let ny = -dHdV * strength * 4.0;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      out[idx] = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
      out[idx + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
      out[idx + 2] = Math.max(128, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
      out[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(out, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export interface WorldProceduralNoiseOptions {
  /** Base world-space spatial frequency (cycles per meter). Default: 1.2 */
  scale?: number;
  /** Macro world-space 3D fBm albedo anti-tiling modulation strength (0..0.35). Default: 0.08 */
  albedoAmp?: number;
  /** World-space PBR micro-roughness variation strength (0..0.35). Default: 0.08 */
  roughnessAmp?: number;
  /** Close-up Nyquist-filtered world-space 3D micro-normal relief amplitude (0..0.25). Default: 0.04 */
  microBumpAmp?: number;
  /** Directional frequency stretch [x, y, z], e.g. [3.0, 0.7, 3.0] for vertical timber grain. Default: [1, 1, 1] */
  anisotropy?: [number, number, number];
  /** Deterministic spatial phase offset so different material layers never correlate. Default: 0 */
  seed?: number;
}

const PROC_WORLD_NOISE_CACHE_KEY = 'tek17-world-proc-noise-v1';

const GLSL_WORLD_NOISE_PARS = /* glsl */ `
varying vec3 vTek17WorldPos;
uniform float uTek17NoiseScale;
uniform float uTek17AlbedoAmp;
uniform float uTek17RoughAmp;
uniform float uTek17MicroBumpAmp;
uniform vec3 uTek17NoiseAniso;
uniform float uTek17NoiseSeed;

float tek17Pn_hash31( vec3 p ) {
  p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) );
  p += dot( p, p.yxz + 33.33 );
  return fract( ( p.x + p.y ) * p.z );
}

float tek17Pn_noise3( vec3 x ) {
  vec3 i = floor( x );
  vec3 f = fract( x );
  vec3 u = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );

  float n000 = tek17Pn_hash31( i + vec3( 0.0, 0.0, 0.0 ) );
  float n100 = tek17Pn_hash31( i + vec3( 1.0, 0.0, 0.0 ) );
  float n010 = tek17Pn_hash31( i + vec3( 0.0, 1.0, 0.0 ) );
  float n110 = tek17Pn_hash31( i + vec3( 1.0, 1.0, 0.0 ) );
  float n001 = tek17Pn_hash31( i + vec3( 0.0, 0.0, 1.0 ) );
  float n101 = tek17Pn_hash31( i + vec3( 1.0, 0.0, 1.0 ) );
  float n011 = tek17Pn_hash31( i + vec3( 0.0, 1.0, 1.0 ) );
  float n111 = tek17Pn_hash31( i + vec3( 1.0, 1.0, 1.0 ) );

  float nx00 = mix( n000, n100, u.x );
  float nx10 = mix( n010, n110, u.x );
  float nx01 = mix( n001, n101, u.x );
  float nx11 = mix( n011, n111, u.x );
  float nxy0 = mix( nx00, nx10, u.y );
  float nxy1 = mix( nx01, nx11, u.y );
  return mix( nxy0, nxy1, u.z ) * 2.0 - 1.0;
}

float tek17Pn_fbm3( vec3 p ) {
  float sum = 0.0;
  float amp = 0.54;
  // Orthogonal inter-octave rotation eliminates axial grid alignment across 3D surfaces
  const mat3 rot = mat3(
     0.00,  0.80,  0.60,
    -0.80,  0.36, -0.48,
    -0.60, -0.48,  0.64
  );
  for ( int i = 0; i < 3; i ++ ) {
    sum += amp * tek17Pn_noise3( p );
    p = rot * p * 2.03 + vec3( 17.1, 31.7, 11.3 );
    amp *= 0.5;
  }
  return clamp( sum * 1.15, -1.0, 1.0 );
}
`;

/**
 * Patches a Three.js `ShaderLib.standard` shader object in-place with world-space 3D procedural fBm
 * anti-tiling albedo variation, micro-roughness modulation, and Nyquist-filtered screen-space micro-bump!
 * Exported separately so unit tests can inspect compiled GLSL output directly in Node.js.
 */
export function patchStandardShaderWithProceduralNoise(
  shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string },
  uniforms: {
    uTek17NoiseScale: THREE.IUniform<number>;
    uTek17AlbedoAmp: THREE.IUniform<number>;
    uTek17RoughAmp: THREE.IUniform<number>;
    uTek17MicroBumpAmp: THREE.IUniform<number>;
    uTek17NoiseAniso: THREE.IUniform<THREE.Vector3>;
    uTek17NoiseSeed: THREE.IUniform<number>;
  }
): void {
  Object.assign(shader.uniforms, uniforms);

  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>\nvarying vec3 vTek17WorldPos;`
    )
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
vec4 tek17Wp = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  tek17Wp = batchingMatrix * tek17Wp;
#endif
#ifdef USE_INSTANCING
  tek17Wp = instanceMatrix * tek17Wp;
#endif
tek17Wp = modelMatrix * tek17Wp;
vTek17WorldPos = tek17Wp.xyz;`
    );

  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>\n${GLSL_WORLD_NOISE_PARS}`
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
vec3 tek17Np = vTek17WorldPos * uTek17NoiseAniso * uTek17NoiseScale + vec3( uTek17NoiseSeed );
float tek17MacroN = tek17Pn_fbm3( tek17Np );
float tek17MesoN = tek17Pn_noise3( tek17Np * 3.17 + vec3( 11.3, 7.1, 19.7 ) );
if ( uTek17AlbedoAmp > 0.0001 ) {
  float tek17Tone = clamp( 1.0 + tek17MacroN * uTek17AlbedoAmp, 0.72, 1.28 );
  vec3 tek17WarmShift = vec3(
    1.0 + tek17MacroN * uTek17AlbedoAmp * 0.16,
    1.0,
    1.0 - tek17MacroN * uTek17AlbedoAmp * 0.16
  );
  diffuseColor.rgb *= tek17Tone * tek17WarmShift;
}`
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
if ( uTek17RoughAmp > 0.0001 ) {
  float tek17RoughDelta = ( 0.65 * tek17MacroN + 0.35 * tek17MesoN ) * uTek17RoughAmp;
  roughnessFactor = clamp( roughnessFactor + tek17RoughDelta, 0.05, 1.0 );
}`
    )
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
if ( uTek17MicroBumpAmp > 0.0001 ) {
  vec3 tek17Mp = tek17Np * 7.5 + vec3( 23.4, 41.9, 13.7 );
  vec3 tek17DpDx = dFdx( tek17Mp );
  vec3 tek17DpDy = dFdy( tek17Mp );
  float tek17Fw = max( length( tek17DpDx ), length( tek17DpDy ) );
  float tek17Fade = 1.0 - smoothstep( 0.24, 0.78, tek17Fw );
  if ( tek17Fade > 0.005 ) {
    float tek17H0 = tek17Pn_noise3( tek17Mp );
    float tek17Dhx = ( tek17Pn_noise3( tek17Mp + tek17DpDx ) - tek17H0 ) * uTek17MicroBumpAmp * tek17Fade;
    float tek17Dhy = ( tek17Pn_noise3( tek17Mp + tek17DpDy ) - tek17H0 ) * uTek17MicroBumpAmp * tek17Fade;
    vec3 tek17DxPos = dFdx( -vViewPosition );
    vec3 tek17DyPos = dFdy( -vViewPosition );
    float tek17Lx = length( tek17DxPos );
    float tek17Ly = length( tek17DyPos );
    if ( tek17Lx > 1e-6 && tek17Ly > 1e-6 ) {
      vec3 tek17SigX = tek17DxPos / tek17Lx;
      vec3 tek17SigY = tek17DyPos / tek17Ly;
      vec3 tek17R1 = cross( tek17SigY, normal );
      vec3 tek17R2 = cross( normal, tek17SigX );
      float tek17Det = dot( tek17SigX, tek17R1 ) * faceDirection;
      vec3 tek17Grad = sign( tek17Det ) * ( tek17Dhx * tek17R1 + tek17Dhy * tek17R2 );
      normal = normalize( max( abs( tek17Det ), 1e-5 ) * normal - tek17Grad );
    }
  }
}`
    );
}

/**
 * Attaches real-time GPU world-space 3D procedural fBm noise (anti-tiling albedo variation,
 * organic PBR roughness variation, and Nyquist-band-limited close-up micro-grain relief)
 * to a `THREE.MeshStandardMaterial`, sharing a single cached WebGL shader program across materials!
 */
export function applyWorldProceduralNoise<T extends THREE.MeshStandardMaterial>(
  material: T,
  options: WorldProceduralNoiseOptions = {}
): T {
  const {
    scale = 1.2,
    albedoAmp = 0.08,
    roughnessAmp = 0.08,
    microBumpAmp = 0.04,
    anisotropy = [1, 1, 1],
    seed = 0,
  } = options;

  const uniforms = {
    uTek17NoiseScale: { value: scale },
    uTek17AlbedoAmp: { value: albedoAmp },
    uTek17RoughAmp: { value: roughnessAmp },
    uTek17MicroBumpAmp: { value: microBumpAmp },
    uTek17NoiseAniso: { value: new THREE.Vector3(anisotropy[0], anisotropy[1], anisotropy[2]) },
    uTek17NoiseSeed: { value: seed },
  };

  if (material.userData?.proceduralNoise) {
    return material;
  }

  material.userData.proceduralNoise = {
    scale,
    albedoAmp,
    roughnessAmp,
    microBumpAmp,
    anisotropy,
    seed,
  };

  const defaultCacheKey = THREE.Material.prototype.customProgramCacheKey;
  const prevCacheKey =
    material.customProgramCacheKey && material.customProgramCacheKey !== defaultCacheKey
      ? material.customProgramCacheKey.bind(material)
      : null;

  const defaultOnBeforeCompile = THREE.Material.prototype.onBeforeCompile;
  const prevOnBeforeCompile =
    material.onBeforeCompile && material.onBeforeCompile !== defaultOnBeforeCompile
      ? material.onBeforeCompile.bind(material)
      : null;

  material.customProgramCacheKey = () => {
    const base = prevCacheKey ? prevCacheKey() : '';
    return base ? `${base}|${PROC_WORLD_NOISE_CACHE_KEY}` : PROC_WORLD_NOISE_CACHE_KEY;
  };
  material.onBeforeCompile = (shader, renderer) => {
    if (prevOnBeforeCompile) {
      prevOnBeforeCompile(shader, renderer);
    }
    patchStandardShaderWithProceduralNoise(shader, uniforms);
  };
  material.needsUpdate = true;
  return material;
}
