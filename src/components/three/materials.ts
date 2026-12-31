import * as THREE from 'three';
import { disposeGhostMaterial } from './ghostMaterials';
import {
  applyWorldProceduralNoise,
  clamp01,
  createProceduralColorTexture,
  createProceduralNormalTexture,
  createProceduralRoughnessTexture,
  periodicFbm2D,
  periodicPerlin2D,
  periodicRidgedFbm2D,
  periodicWarpedFbm2D,
  periodicWorley2D,
  smoothstep,
} from './proceduralNoise';
import { SSS_PRESETS, applySubsurfaceScattering } from './subsurfaceScattering';
import { VERTEX_WIND_PRESETS, applyVertexWind } from './vertexWind';

const photoLoader = new THREE.TextureLoader();
const photoTextureCache = new Map<string, THREE.Texture>();

function loadTiledPhotoTexture(url: string, repeatX: number, repeatY: number): THREE.Texture {
  const key = `srgb|${url}|${repeatX}|${repeatY}`;
  const cached = photoTextureCache.get(key);
  if (cached) return cached;

  const tex = photoLoader.load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  photoTextureCache.set(key, tex);
  return tex;
}

/**
 * Loads a pre-baked OpenGL tangent-space RGB normal map (`*_normal.png`) in linear `NoColorSpace`!
 */
function loadTiledNormalTexture(url: string, repeatX: number, repeatY: number): THREE.Texture {
  const key = `norm|${url}|${repeatX}|${repeatY}`;
  const cached = photoTextureCache.get(key);
  if (cached) return cached;

  const tex = photoLoader.load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  photoTextureCache.set(key, tex);
  return tex;
}

/**
 * Converts a 2D procedural grayscale heightfield canvas into a seamless OpenGL tangent-space
 * RGB `DataTexture` normal map (`THREE.TangentSpaceNormalMap`, linear `NoColorSpace`) using a
 * periodic wrap-around 3×3 Scharr gradient filter (zero tile-edge seams, crisp trilinear mipmaps!).
 */
export function createNormalTextureFromHeightCanvas(
  width: number,
  height: number,
  drawHeight: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
  strength = 2.4
): THREE.DataTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  drawHeight(ctx, width, height);

  const src = ctx.getImageData(0, 0, width, height).data;
  const hField = new Float32Array(width * height);
  for (let i = 0, p = 0; i < hField.length; i++, p += 4) {
    hField[i] = (0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2]) / 255;
  }

  const out = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const ym = (y - 1 + height) % height;
    const yp = (y + 1) % height;
    const dstRow = height - 1 - y;
    for (let x = 0; x < width; x++) {
      const xm = (x - 1 + width) % width;
      const xp = (x + 1) % width;

      const hUL = hField[ym * width + xm];
      const hU = hField[ym * width + x];
      const hUR = hField[ym * width + xp];
      const hL = hField[y * width + xm];
      const hR = hField[y * width + xp];
      const hDL = hField[yp * width + xm];
      const hD = hField[yp * width + x];
      const hDR = hField[yp * width + xp];

      const gx = (3 * hUR + 10 * hR + 3 * hDR - (3 * hUL + 10 * hL + 3 * hDL)) / 32;
      const gyDown = (3 * hDL + 10 * hD + 3 * hDR - (3 * hUL + 10 * hU + 3 * hUR)) / 32;

      let nx = -gx * strength * 4.0;
      let ny = gyDown * strength * 4.0;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const outIdx = (dstRow * width + x) * 4;
      out[outIdx] = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
      out[outIdx + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
      out[outIdx + 2] = Math.max(128, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
      out[outIdx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(out, width, height, THREE.RGBAFormat);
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

function createCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Excavated Norwegian Soil & Moraine Earth — synthesized with seamless Domain-Warped fBm
 * organic humus clods + Cellular Worley stone pebbles + moisture roughness map!
 */
function makeSoilMaps() {
  const sampleSoilField = (u: number, v: number) => {
    const clod = periodicWarpedFbm2D(u, v, 5, 5, 4, 0.1, 7721);
    const fine = periodicFbm2D(u, v, 20, 20, 3, 7753);
    const pebble = periodicWorley2D(u, v, 14, 14, 7793, 0.9);
    const isStone = pebble.cellId > 0.84 && pebble.f1 < 0.34;
    const stoneDome = isStone ? smoothstep(0.34, 0.08, pebble.f1) : 0;
    return { clod, fine, stoneDome };
  };

  const color = createProceduralColorTexture(256, 5, 5, (u, v) => {
    const { clod, fine, stoneDome } = sampleSoilField(u, v);
    const earth = 66 + clod * 20 + fine * 10;
    let r = earth * 1.06;
    let g = earth * 0.83;
    let b = earth * 0.65;
    if (stoneDome > 0.01) {
      const st = 124 + fine * 18;
      r = r * (1 - stoneDome) + st * stoneDome;
      g = g * (1 - stoneDome) + (st - 3) * stoneDome;
      b = b * (1 - stoneDome) + (st - 7) * stoneDome;
    }
    return [r, g, b];
  });

  const normal = createProceduralNormalTexture(256, 5, 5, 3.3, (u, v) => {
    const { clod, fine, stoneDome } = sampleSoilField(u, v);
    return clamp01(0.5 + clod * 0.26 + fine * 0.14 + stoneDome * 0.32);
  });

  const rough = createProceduralRoughnessTexture(128, 5, 5, (u, v) => {
    const moisture = periodicWarpedFbm2D(u, v, 4, 4, 3, 0.08, 7817);
    return clamp01(0.88 + moisture * 0.1);
  });

  return { color, normal, rough };
}

/**
 * Needle-punched non-woven Geotextile Separation Membrane (Fiberduk kl. 2/3) —
 * anisotropic multi-octave fBm spunbond polypropylene fiber web.
 */
function makeGeotextileTexture() {
  return createProceduralColorTexture(256, 6, 6, (u, v) => {
    const webA = periodicFbm2D(u, v, 24, 8, 4, 3119);
    const webB = periodicFbm2D(u, v, 8, 24, 4, 3163);
    const mottle = periodicWarpedFbm2D(u, v, 5, 5, 3, 0.07, 3191);
    const tone = 208 + (webA + webB) * 11 + mottle * 9;
    return [tone - 3, tone + 2, tone + 8];
  });
}

/**
 * Authentic Expanded Polystyrene Ground Insulation (EPS S80/S150 Markisolasjon) —
 * true Cellular Worley (Voronoi F1 & F2-F1 cell borders) closed-cell polystyrene beads
 * + staggered 600×1200 mm board joints!
 */
function makeEpsFoamMaps() {
  const boardSeam = (u: number, v: number) => {
    const row = v < 0.5 ? 0 : 1;
    const uShift = (u + row * 0.5) % 1;
    const dEdgeV = Math.min(v, Math.abs(v - 0.5), 1 - v);
    const dEdgeU = Math.min(uShift, 1 - uShift);
    const seamDist = Math.min(dEdgeU, dEdgeV * 1.3);
    return 1 - smoothstep(0.0, 0.014, seamDist);
  };

  const color = createProceduralColorTexture(256, 5, 5, (u, v) => {
    const cell = periodicWorley2D(u, v, 26, 26, 6021, 0.88);
    const micro = periodicFbm2D(u, v, 32, 32, 2, 6047);
    const beadWall = 1 - smoothstep(0.0, 0.14, cell.edge);
    const seam = boardSeam(u, v);
    const base = 241 + (cell.cellId - 0.5) * 11 + micro * 4 - beadWall * 18 - seam * 52;
    return [base - 2, base + 1, Math.min(255, base + 5)];
  });

  const normal = createProceduralNormalTexture(256, 5, 5, 2.5, (u, v) => {
    const cell = periodicWorley2D(u, v, 26, 26, 6021, 0.88);
    const pillow = smoothstep(0.0, 0.18, cell.edge) * (1 - cell.f1 * 0.32);
    const seam = boardSeam(u, v);
    return clamp01(0.55 + pillow * 0.32 - seam * 0.45);
  });

  return { color, normal };
}

/**
 * Brushed Fiber-Cement Ringmur L-element & Chimney Cladding —
 * multi-octave Perlin fBm mineral aggregate + subtle troweled ridges + 1200 mm vertical element joints!
 */
function makeRingmurMaps() {
  const jointMask = (u: number) => {
    const local = (u * 4) % 1;
    const d = Math.min(local, 1 - local);
    return 1 - smoothstep(0.0, 0.018, d);
  };

  const color = createProceduralColorTexture(256, 4, 1, (u, v) => {
    const fbm = periodicWarpedFbm2D(u, v, 6, 6, 4, 0.06, 5517);
    const grain = periodicFbm2D(u, v, 28, 28, 3, 5563);
    const ridge = periodicRidgedFbm2D(u, v, 10, 4, 3, 5591);
    const joint = jointMask(u);
    const lum = 112 + fbm * 15 + grain * 9 + (ridge - 0.5) * 8 - joint * 38;
    return [lum - 2, lum + 3, lum + 9];
  });

  const normal = createProceduralNormalTexture(256, 4, 1, 2.6, (u, v) => {
    const fbm = periodicFbm2D(u, v, 10, 10, 4, 5517);
    const pores = periodicFbm2D(u, v, 36, 36, 2, 5563);
    const joint = jointMask(u);
    return clamp01(0.55 + fbm * 0.22 + pores * 0.14 - joint * 0.44);
  });

  const rough = createProceduralRoughnessTexture(128, 4, 1, (u, v) => {
    const fbm = periodicWarpedFbm2D(u, v, 6, 6, 3, 0.06, 5623);
    return clamp01(0.82 + fbm * 0.11);
  });

  return { color, normal, rough };
}

/**
 * Hot-Dip Galvanized Steel (Varmforsinket bjelkesko, spikerplater & beslag) —
 * true Cellular Voronoi `cellId` crystalline zinc spangle facets + fine brushed crystal micro-relief!
 */
function makeGalvanizedSpangleMaps() {
  const sampleSpangle = (u: number, v: number) => {
    const c1 = periodicWorley2D(u, v, 12, 12, 8831, 0.92);
    const c2 = periodicWorley2D(u, v, 24, 24, 8867, 0.85);
    const brush = periodicFbm2D(u, v, 32, 8, 3, 8893);
    const crystal = c1.cellId * 0.72 + c2.cellId * 0.28;
    const boundary = 1 - smoothstep(0.0, 0.08, c1.edge);
    return { crystal, brush, boundary };
  };

  const color = createProceduralColorTexture(256, 3, 3, (u, v) => {
    const { crystal, brush } = sampleSpangle(u, v);
    const shade = 186 + (crystal - 0.5) * 56 + brush * 10;
    return [shade - 2, shade + 2, Math.min(255, shade + 8)];
  });

  const rough = createProceduralRoughnessTexture(256, 3, 3, (u, v) => {
    const { crystal, brush } = sampleSpangle(u, v);
    return clamp01(0.24 + crystal * 0.3 + brush * 0.05);
  });

  const normal = createProceduralNormalTexture(256, 3, 3, 1.5, (u, v) => {
    const { crystal, brush, boundary } = sampleSpangle(u, v);
    return clamp01(0.5 + (crystal - 0.5) * 0.22 + brush * 0.12 - boundary * 0.14);
  });

  return { color, rough, normal };
}

/**
 * Troweled B30 Concrete Slab PBR Roughness Map — domain-warped fBm power-trowel sheen variation!
 */
function makeConcreteRoughnessTexture() {
  return createProceduralRoughnessTexture(256, 4, 4, (u, v) => {
    const trowel = periodicWarpedFbm2D(u, v, 5, 5, 4, 0.12, 9013);
    const pores = periodicFbm2D(u, v, 24, 24, 3, 9049);
    return clamp01(0.78 + trowel * 0.14 + pores * 0.06);
  });
}

function makeSpiroDuctNormal() {
  return createNormalTextureFromHeightCanvas(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#909090';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f0f0f0';
      ctx.lineWidth = 5;
      for (let i = -h; i < w + h; i += 32) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + h * 0.55, h);
        ctx.stroke();
      }
      ctx.strokeStyle = '#282828';
      ctx.lineWidth = 2;
      for (let i = -h; i < w + h; i += 32) {
        ctx.beginPath();
        ctx.moveTo(i + 3, 0);
        ctx.lineTo(i + h * 0.55 + 3, h);
        ctx.stroke();
      }
    },
    2,
    4,
    3.0
  );
}

function makeRebarNormal() {
  return createNormalTextureFromHeightCanvas(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#585858';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f2f2f2';
      ctx.lineWidth = 4;
      for (let y = 0; y < h; y += 14) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y + 6);
        ctx.stroke();
      }
    },
    1,
    12,
    3.4
  );
}

/**
 * GU-X Exterior Gypsum Wind Barrier — multi-octave fBm fiberglass mat + 1200 mm board joints & cc 600 stud guides.
 */
function makeWindBarrierTexture() {
  return createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      const data = img.data;
      for (let y = 0; y < h; y++) {
        const v = y / h;
        for (let x = 0; x < w; x++) {
          const u = x / w;
          const mat = periodicWarpedFbm2D(u, v, 8, 8, 4, 0.07, 3347);
          const fiber = periodicFbm2D(u, v, 32, 32, 2, 3389);
          const base = 104 + mat * 12 + fiber * 7;
          const idx = (y * w + x) * 4;
          data[idx] = Math.max(0, Math.min(255, Math.round(base)));
          data[idx + 1] = Math.max(0, Math.min(255, Math.round(base + 11)));
          data[idx + 2] = Math.max(0, Math.min(255, Math.round(base + 24)));
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);

      // Subtle 1200 mm board joints & fastener reference lines
      ctx.strokeStyle = 'rgba(226,232,240,0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();

      ctx.setLineDash([8, 10]);
      ctx.strokeStyle = 'rgba(241,245,249,0.22)';
      ctx.lineWidth = 1.5;
      for (const lx of [w * 0.25, w * 0.75]) {
        ctx.beginPath();
        ctx.moveTo(lx, 0);
        ctx.lineTo(lx, h);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    },
    3,
    2,
    true
  );
}

/**
 * Breathable Roof Underlayment (Diffusjonsåpent undertak) — fBm fabric crease variation + ripstop grid + overlap line.
 */
function makeUnderlaymentTexture() {
  return createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      const data = img.data;
      for (let y = 0; y < h; y++) {
        const v = y / h;
        for (let x = 0; x < w; x++) {
          const u = x / w;
          const crease = periodicRidgedFbm2D(u, v, 5, 5, 3, 4421);
          const fbm = periodicFbm2D(u, v, 16, 16, 3, 4457);
          const lum = 46 + (crease - 0.5) * 14 + fbm * 6;
          const idx = (y * w + x) * 4;
          data[idx] = Math.max(0, Math.min(255, Math.round(lum)));
          data[idx + 1] = Math.max(0, Math.min(255, Math.round(lum + 12)));
          data[idx + 2] = Math.max(0, Math.min(255, Math.round(lum + 28)));
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);

      ctx.strokeStyle = 'rgba(148,163,184,0.16)';
      ctx.lineWidth = 1;
      for (let p = 0; p < w; p += 16) {
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, h);
        ctx.moveTo(0, p);
        ctx.lineTo(w, p);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(248,250,252,0.42)';
      ctx.setLineDash([12, 8]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.16);
      ctx.lineTo(w, h * 0.16);
      ctx.stroke();
      ctx.setLineDash([]);
    },
    4,
    3,
    true
  );
}

/**
 * Fine Orange-Peel Paint Roller / Smøremembran / Drywall Stipple Normal Map —
 * seamless multi-octave periodic Perlin micro-relief!
 */
function makeFineRollerNormal(repeatX = 4, repeatY = 4) {
  return createProceduralNormalTexture(256, repeatX, repeatY, 1.9, (u, v) => {
    const wave = periodicWarpedFbm2D(u, v, 6, 6, 3, 0.08, 9941);
    const stipple = periodicFbm2D(u, v, 32, 32, 3, 9973);
    return clamp01(0.5 + wave * 0.18 + stipple * 0.28);
  });
}

function makeWovenFabricMaps(baseHex: string, threadHex: string, repeat = 6) {
  const baseCol = new THREE.Color(baseHex);
  const threadCol = new THREE.Color(threadHex);
  const br = baseCol.r * 255;
  const bg = baseCol.g * 255;
  const bb = baseCol.b * 255;
  const tr = threadCol.r * 255;
  const tg = threadCol.g * 255;
  const tb = threadCol.b * 255;

  const color = createProceduralColorTexture(256, repeat, repeat, (u, v) => {
    const warp = Math.sin(u * Math.PI * 64);
    const weft = Math.sin(v * Math.PI * 64);
    const weave = 0.5 + 0.5 * warp * weft;
    const nap = periodicWarpedFbm2D(u, v, 6, 6, 4, 0.07, 4813);
    const mixAmt = clamp01(0.12 + weave * 0.18 + nap * 0.1);
    const shade = 1 + nap * 0.08;
    return [
      (br * (1 - mixAmt) + tr * mixAmt) * shade,
      (bg * (1 - mixAmt) + tg * mixAmt) * shade,
      (bb * (1 - mixAmt) + tb * mixAmt) * shade,
    ];
  });

  const normal = createProceduralNormalTexture(128, repeat, repeat, 2.3, (u, v) => {
    const warp = Math.sin(u * Math.PI * 48);
    const weft = Math.sin(v * Math.PI * 48);
    const fbm = periodicFbm2D(u, v, 12, 12, 3, 4831);
    return clamp01(0.5 + 0.26 * warp * weft + fbm * 0.14);
  });

  return { color, normal };
}

/**
 * Backfill Lawn Turf Maps — Domain-Warped fBm moss/clover/grass patchiness + fine blade relief!
 */
function makeBackfillGrassMaps() {
  const color = createProceduralColorTexture(256, 4, 4, (u, v) => {
    const patch = periodicWarpedFbm2D(u, v, 4, 4, 4, 0.12, 2909);
    const blades = periodicFbm2D(u, v, 28, 36, 3, 2953);
    const g = 104 + patch * 20 + blades * 16;
    const warm = periodicPerlin2D(u, v, 6, 6, 2971) * 7;
    return [g * 0.72 + warm, g, g * 0.56 - warm * 0.4];
  });

  const normal = createProceduralNormalTexture(256, 4, 4, 2.5, (u, v) => {
    const tuft = periodicWarpedFbm2D(u, v, 8, 8, 3, 0.09, 2909);
    const blades = periodicFbm2D(u, v, 32, 44, 3, 2953);
    return clamp01(0.5 + tuft * 0.22 + blades * 0.28);
  });

  return { color, normal };
}

/**
 * Bathroom Porcelain Tile Roughness Map — exact 2×2 grout grid synced with `/textures/preferred/bathtile.jpg`
 * enriched with subtle multi-octave Perlin porcelain glaze micro-sheen variation!
 */
function makeTileRoughnessTexture() {
  return createProceduralRoughnessTexture(256, 2, 2, (u, v) => {
    const gx = (u * 4) % 1;
    const gy = (v * 4) % 1;
    const dEdge = Math.min(gx, 1 - gx, gy, 1 - gy);
    const grout = 1 - smoothstep(0.0, 0.035, dEdge);
    const glazeNoise = periodicWarpedFbm2D(u, v, 6, 6, 3, 0.06, 6619);
    const tileFace = 0.24 + glazeNoise * 0.05;
    return clamp01(tileFace * (1 - grout) + 0.86 * grout);
  });
}

/**
 * Scandinavian 3-Strip Oak Parquet Roughness Map — satin oiled plank sheen + anisotropic oak pore noise!
 */
function makeParquetRoughnessTexture() {
  return createProceduralRoughnessTexture(256, 4, 4, (u, v) => {
    const row = Math.floor(v * 8);
    const rowV = (v * 8) % 1;
    const bevel = 1 - smoothstep(0.0, 0.05, Math.min(rowV, 1 - rowV));
    const grainNoise = periodicFbm2D(u, v, 8, 32, 3, 7127 + row * 17);
    const plankBase = 0.34 + (row % 3) * 0.035 + grainNoise * 0.055;
    return clamp01(plankBase * (1 - bevel) + 0.82 * bevel);
  });
}

export interface HouseMaterialBank {
  soil: THREE.MeshStandardMaterial;
  geotextile: THREE.MeshStandardMaterial;
  gravel: THREE.MeshStandardMaterial;
  drainPipe: THREE.MeshStandardMaterial;
  epsFoam: THREE.MeshStandardMaterial;
  ringmurFront: THREE.MeshStandardMaterial;
  radonMembrane: THREE.MeshStandardMaterial;
  radonPipe: THREE.MeshStandardMaterial;
  rebar: THREE.MeshStandardMaterial;
  pexRed: THREE.MeshStandardMaterial;
  pexBlue: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  concreteTranslucent: THREE.MeshStandardMaterial;
  svillMembran: THREE.MeshStandardMaterial;
  impregnatedWood: THREE.MeshStandardMaterial;
  spruceWood: THREE.MeshStandardMaterial;
  trussWood: THREE.MeshStandardMaterial;
  subfloorWood: THREE.MeshStandardMaterial;
  steelBeam: THREE.MeshStandardMaterial;
  galvanizedSteel: THREE.MeshStandardMaterial;
  boltSteel: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  underlayment: THREE.MeshStandardMaterial;
  roofTile: THREE.MeshStandardMaterial;
  roofMetal: THREE.MeshStandardMaterial;
  windBarrier: THREE.MeshStandardMaterial;
  tapeGreen: THREE.MeshStandardMaterial;
  cladding: THREE.MeshStandardMaterial;
  trimWhite: THREE.MeshStandardMaterial;
  windowFrame: THREE.MeshStandardMaterial;
  windowGlass: THREE.MeshPhysicalMaterial;
  mirrorGlass: THREE.MeshStandardMaterial;
  doorWood: THREE.MeshStandardMaterial;
  insulation: THREE.MeshStandardMaterial;
  vaporBarrier: THREE.MeshStandardMaterial;
  spiroDuct: THREE.MeshStandardMaterial;
  ventSupply: THREE.MeshStandardMaterial;
  ventExhaust: THREE.MeshStandardMaterial;
  electricConduit: THREE.MeshStandardMaterial;
  wetroomBoard: THREE.MeshStandardMaterial;
  wetroomMembrane: THREE.MeshStandardMaterial;
  wetroomTile: THREE.MeshStandardMaterial;
  drywall: THREE.MeshStandardMaterial;
  parquet: THREE.MeshStandardMaterial;
  chimney: THREE.MeshStandardMaterial;
  stoveIron: THREE.MeshStandardMaterial;
  fireGlow: THREE.MeshStandardMaterial;
  oakStair: THREE.MeshStandardMaterial;
  sofaFabric: THREE.MeshStandardMaterial;
  rugFabric: THREE.MeshStandardMaterial;
  plantLeaf: THREE.MeshStandardMaterial;
  warmLed: THREE.MeshStandardMaterial;
  warmLightWash: THREE.MeshBasicMaterial;
  cyanLed: THREE.MeshStandardMaterial;
  redLed: THREE.MeshStandardMaterial;
  greenLed: THREE.MeshStandardMaterial;
  tek17Circle: THREE.MeshStandardMaterial;
  tek17CircleRing: THREE.MeshBasicMaterial;
  blowerDoorRed: THREE.MeshStandardMaterial;
  backfillGravel: THREE.MeshStandardMaterial;
  backfillGrass: THREE.MeshStandardMaterial;
  all: THREE.Material[];
}

interface SharedProceduralTextures {
  parquetRough: THREE.DataTexture;
  soilMaps: { color: THREE.DataTexture; normal: THREE.DataTexture; rough: THREE.DataTexture };
  geotextileTex: THREE.DataTexture;
  backfillGrassMaps: { color: THREE.DataTexture; normal: THREE.DataTexture };
  epsMaps: { color: THREE.DataTexture; normal: THREE.DataTexture };
  ringmurMaps: { color: THREE.DataTexture; normal: THREE.DataTexture; rough: THREE.DataTexture };
  galvMaps: { color: THREE.DataTexture; rough: THREE.DataTexture; normal: THREE.DataTexture };
  concreteRough: THREE.DataTexture;
  spiroNormal: THREE.DataTexture;
  rebarNormal: THREE.DataTexture;
  windBarrierTex: THREE.CanvasTexture;
  underlaymentTex: THREE.CanvasTexture;
  rollerNormal: THREE.DataTexture;
  sofaMaps: { color: THREE.DataTexture; normal: THREE.DataTexture };
  rugMaps: { color: THREE.DataTexture; normal: THREE.DataTexture };
  tileRough: THREE.DataTexture;
}

let cachedProceduralTextures: SharedProceduralTextures | null = null;
const sharedProceduralSet = new Set<THREE.Texture>();

function getSharedProceduralTextures(): SharedProceduralTextures {
  if (cachedProceduralTextures) return cachedProceduralTextures;
  const pack: SharedProceduralTextures = {
    parquetRough: makeParquetRoughnessTexture(),
    soilMaps: makeSoilMaps(),
    geotextileTex: makeGeotextileTexture(),
    backfillGrassMaps: makeBackfillGrassMaps(),
    epsMaps: makeEpsFoamMaps(),
    ringmurMaps: makeRingmurMaps(),
    galvMaps: makeGalvanizedSpangleMaps(),
    concreteRough: makeConcreteRoughnessTexture(),
    spiroNormal: makeSpiroDuctNormal(),
    rebarNormal: makeRebarNormal(),
    windBarrierTex: makeWindBarrierTexture(),
    underlaymentTex: makeUnderlaymentTexture(),
    rollerNormal: makeFineRollerNormal(4, 4),
    sofaMaps: makeWovenFabricMaps('#64748b', '#94a3b8', 6),
    rugMaps: makeWovenFabricMaps('#cbd5e1', '#94a3b8', 8),
    tileRough: makeTileRoughnessTexture(),
  };
  const register = (v: unknown) => {
    if (v instanceof THREE.Texture) sharedProceduralSet.add(v);
    else if (v && typeof v === 'object') Object.values(v).forEach(register);
  };
  Object.values(pack).forEach(register);
  cachedProceduralTextures = pack;
  return pack;
}

export function createHouseMaterials(): HouseMaterialBank {
  const {
    parquetRough,
    soilMaps,
    geotextileTex,
    backfillGrassMaps,
    epsMaps,
    ringmurMaps,
    galvMaps,
    concreteRough,
    spiroNormal,
    rebarNormal,
    windBarrierTex,
    underlaymentTex,
    rollerNormal,
    sofaMaps,
    rugMaps,
    tileRough,
  } = getSharedProceduralTextures();

  // Judge-selected diffuse PBR photo maps + pixel-aligned OpenGL tangent-space RGB normal maps!
  const impTex = loadTiledPhotoTexture('/textures/preferred/impregnated_wood.jpg', 3, 1);
  const impNormal = loadTiledNormalTexture('/textures/preferred/impregnated_wood_normal.png', 3, 1);

  const sprucePhotoTex = loadTiledPhotoTexture('/textures/preferred/spruce_wood.jpg', 1, 3);
  const sprucePhotoNormal = loadTiledNormalTexture('/textures/preferred/spruce_wood_normal.png', 1, 3);

  const oakPhotoTex = loadTiledPhotoTexture('/textures/preferred/oak_parquet.jpg', 2, 2);
  const oakPhotoNormal = loadTiledNormalTexture('/textures/preferred/oak_parquet_normal.png', 2, 2);

  const subfloorPhotoTex = loadTiledPhotoTexture('/textures/preferred/subfloor_osb.jpg', 3, 3);
  const subfloorPhotoNormal = loadTiledNormalTexture('/textures/preferred/subfloor_osb_normal.png', 3, 3);

  const gravelPhotoTex = loadTiledPhotoTexture('/textures/preferred/gravel_pukk.jpg', 6, 6);
  const gravelPhotoNormal = loadTiledNormalTexture('/textures/preferred/gravel_pukk_normal.png', 6, 6);

  const backfillGravelPhotoTex = loadTiledPhotoTexture('/textures/preferred/gravel_pukk.jpg', 5, 5);
  const backfillGravelPhotoNormal = loadTiledNormalTexture('/textures/preferred/gravel_pukk_normal.png', 5, 5);

  const radonPhotoTex = loadTiledPhotoTexture('/textures/preferred/radon_membrane.jpg', 3, 3);
  const radonPhotoNormal = loadTiledNormalTexture('/textures/preferred/radon_membrane_normal.png', 3, 3);

  const mineralWoolPhotoTex = loadTiledPhotoTexture('/textures/preferred/mineral_wool.jpg', 3, 3);
  const mineralWoolPhotoNormal = loadTiledNormalTexture('/textures/preferred/mineral_wool_normal.png', 3, 3);

  const concreteTex = loadTiledPhotoTexture('/textures/preferred/concrete.jpg', 4, 4);
  const concreteNormal = loadTiledNormalTexture('/textures/preferred/concrete_normal.png', 4, 4);

  // ExtrudeGeometry uses world-meter UVs (~9.6m x 4.2m), so 0.52 repeat/m gives crisp ~15 cm Norwegian vertical boards!
  const claddingColor = loadTiledPhotoTexture('/textures/preferred/cladding.jpg', 0.52, 0.52);
  const claddingNormal = loadTiledNormalTexture('/textures/preferred/cladding_normal.png', 0.52, 0.52);

  const roofColor = loadTiledPhotoTexture('/textures/preferred/rooftile.jpg', 5, 4);
  const roofNormal = loadTiledNormalTexture('/textures/preferred/rooftile_normal.png', 5, 4);

  const tileColor = loadTiledPhotoTexture('/textures/preferred/bathtile.jpg', 2, 2);
  const tileNormal = loadTiledNormalTexture('/textures/preferred/bathtile_normal.png', 2, 2);

  const nScale = (s: number) => new THREE.Vector2(s, s);

  const bank: Omit<HouseMaterialBank, 'all'> = {
    soil: applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        map: soilMaps.color,
        normalMap: soilMaps.normal,
        normalScale: nScale(1.15),
        roughnessMap: soilMaps.rough,
        roughness: 0.98,
      }),
      { scale: 0.72, albedoAmp: 0.16, roughnessAmp: 0.08, microBumpAmp: 0.08, seed: 3.1 }
    ),
    geotextile: applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({
          map: geotextileTex,
          normalMap: rollerNormal,
          normalScale: nScale(0.42),
          roughness: 0.92,
          side: THREE.DoubleSide,
        }),
        { scale: 1.4, albedoAmp: 0.07, roughnessAmp: 0.06, microBumpAmp: 0.04, seed: 7.4 }
      ),
      { ...SSS_PRESETS.polymerMembrane, scatterColor: '#e2e8f0' }
    ),
    gravel: applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        map: gravelPhotoTex,
        normalMap: gravelPhotoNormal,
        normalScale: nScale(1.35),
        roughness: 0.94,
      }),
      { scale: 0.85, albedoAmp: 0.14, roughnessAmp: 0.08, microBumpAmp: 0.08, seed: 11.9 }
    ),
    drainPipe: new THREE.MeshStandardMaterial({
      color: '#1e293b',
      normalMap: rebarNormal,
      normalScale: nScale(0.65),
      roughness: 0.48,
      metalness: 0.08,
    }),
    epsFoam: applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({
          map: epsMaps.color,
          normalMap: epsMaps.normal,
          normalScale: nScale(0.82),
          roughness: 0.88,
        }),
        { scale: 1.35, albedoAmp: 0.05, roughnessAmp: 0.07, microBumpAmp: 0.045, seed: 15.2 }
      ),
      SSS_PRESETS.epsFoam
    ),
    ringmurFront: applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        map: ringmurMaps.color,
        normalMap: ringmurMaps.normal,
        normalScale: nScale(0.9),
        roughnessMap: ringmurMaps.rough,
        roughness: 0.88,
      }),
      { scale: 1.1, albedoAmp: 0.09, roughnessAmp: 0.1, microBumpAmp: 0.05, seed: 19.8 }
    ),
    radonMembrane: applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({
          map: radonPhotoTex,
          normalMap: radonPhotoNormal,
          normalScale: nScale(0.72),
          roughness: 0.48,
          metalness: 0.05,
          transparent: true,
          opacity: 0.97,
          side: THREE.DoubleSide,
        }),
        { scale: 1.15, albedoAmp: 0.07, roughnessAmp: 0.12, microBumpAmp: 0.035, seed: 23.5 }
      ),
      { ...SSS_PRESETS.polymerMembrane, scatterColor: '#64748b', translucency: 0.42 }
    ),
    radonPipe: applySubsurfaceScattering(
      new THREE.MeshStandardMaterial({
        color: '#f97316',
        normalMap: rollerNormal,
        normalScale: nScale(0.18),
        roughness: 0.42,
      }),
      { ...SSS_PRESETS.hdpePlastic, scatterColor: '#fb923c' }
    ),
    rebar: applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        color: '#475569',
        normalMap: rebarNormal,
        normalScale: nScale(1.15),
        metalness: 0.85,
        roughness: 0.34,
        envMapIntensity: 1.4,
      }),
      { scale: 2.2, albedoAmp: 0.08, roughnessAmp: 0.12, microBumpAmp: 0.03, seed: 27.1 }
    ),
    pexRed: applySubsurfaceScattering(
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.28, metalness: 0.05 }),
      SSS_PRESETS.pexPipe
    ),
    pexBlue: applySubsurfaceScattering(
      new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.28, metalness: 0.05 }),
      { ...SSS_PRESETS.pexPipe, scatterColor: '#60a5fa' }
    ),
    concrete: applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        map: concreteTex,
        normalMap: concreteNormal,
        normalScale: nScale(0.94),
        roughnessMap: concreteRough,
        roughness: 0.88,
      }),
      { scale: 0.68, albedoAmp: 0.12, roughnessAmp: 0.14, microBumpAmp: 0.06, seed: 31.7 }
    ),
    concreteTranslucent: applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        map: concreteTex,
        normalMap: concreteNormal,
        normalScale: nScale(0.78),
        roughnessMap: concreteRough,
        roughness: 0.88,
        transparent: true,
        opacity: 0.76,
      }),
      { scale: 0.68, albedoAmp: 0.1, roughnessAmp: 0.12, microBumpAmp: 0.04, seed: 31.7 }
    ),
    svillMembran: applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        color: '#1e242d',
        normalMap: rollerNormal,
        normalScale: nScale(0.45),
        roughness: 0.72,
      }),
      { scale: 2.4, albedoAmp: 0.05, roughnessAmp: 0.09, microBumpAmp: 0.04, seed: 35.4 }
    ),
    impregnatedWood: applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({
          map: impTex,
          normalMap: impNormal,
          normalScale: nScale(0.88),
          roughness: 0.78,
        }),
        {
          scale: 1.5,
          albedoAmp: 0.11,
          roughnessAmp: 0.09,
          microBumpAmp: 0.05,
          anisotropy: [0.8, 2.6, 0.8],
          seed: 39.2,
        }
      ),
      { ...SSS_PRESETS.softwoodTimber, scatterColor: '#65a30d', strength: 0.22, translucency: 0.14 }
    ),
    spruceWood: applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({
          map: sprucePhotoTex,
          normalMap: sprucePhotoNormal,
          normalScale: nScale(0.82),
          roughness: 0.74,
        }),
        {
          scale: 1.65,
          albedoAmp: 0.11,
          roughnessAmp: 0.09,
          microBumpAmp: 0.048,
          anisotropy: [2.6, 0.65, 2.6],
          seed: 43.8,
        }
      ),
      SSS_PRESETS.softwoodTimber
    ),
    trussWood: applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({
          map: sprucePhotoTex,
          normalMap: sprucePhotoNormal,
          normalScale: nScale(0.74),
          color: '#f5dcb8',
          roughness: 0.72,
        }),
        {
          scale: 1.55,
          albedoAmp: 0.1,
          roughnessAmp: 0.08,
          microBumpAmp: 0.045,
          anisotropy: [1.8, 0.85, 2.2],
          seed: 47.6,
        }
      ),
      SSS_PRESETS.softwoodTimber
    ),
    subfloorWood: applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        map: subfloorPhotoTex,
        normalMap: subfloorPhotoNormal,
        normalScale: nScale(0.88),
        roughness: 0.8,
      }),
      { scale: 0.95, albedoAmp: 0.1, roughnessAmp: 0.09, microBumpAmp: 0.055, seed: 51.3 }
    ),
    steelBeam: applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        color: '#991b1b',
        normalMap: rollerNormal,
        normalScale: nScale(0.32),
        metalness: 0.62,
        roughness: 0.36,
        envMapIntensity: 1.3,
      }),
      { scale: 1.8, albedoAmp: 0.06, roughnessAmp: 0.1, microBumpAmp: 0.025, seed: 55.9 }
    ),
    galvanizedSteel: applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        map: galvMaps.color,
        normalMap: galvMaps.normal,
        normalScale: nScale(0.48),
        roughnessMap: galvMaps.rough,
        metalness: 0.86,
        roughness: 0.58,
        envMapIntensity: 1.55,
      }),
      { scale: 2.8, albedoAmp: 0.07, roughnessAmp: 0.11, microBumpAmp: 0.03, seed: 59.1 }
    ),
    boltSteel: new THREE.MeshStandardMaterial({ color: '#eef2f6', metalness: 0.94, roughness: 0.16, envMapIntensity: 1.7 }),
    brass: new THREE.MeshStandardMaterial({ color: '#d4a63a', metalness: 0.9, roughness: 0.22, envMapIntensity: 1.65 }),
    underlayment: applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({
          map: underlaymentTex,
          normalMap: rollerNormal,
          normalScale: nScale(0.5),
          roughness: 0.74,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
        }),
        { scale: 1.2, albedoAmp: 0.07, roughnessAmp: 0.09, microBumpAmp: 0.035, seed: 63.4 }
      ),
      { ...SSS_PRESETS.polymerMembrane, scatterColor: '#64748b', translucency: 0.45 }
    ),
    roofTile: applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        map: roofColor,
        normalMap: roofNormal,
        normalScale: nScale(1.38),
        roughness: 0.56,
        metalness: 0.06,
      }),
      { scale: 1.1, albedoAmp: 0.1, roughnessAmp: 0.11, microBumpAmp: 0.045, seed: 67.8 }
    ),
    roofMetal: applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        color: '#1e242b',
        metalness: 0.78,
        roughness: 0.28,
        envMapIntensity: 1.4,
      }),
      { scale: 1.6, albedoAmp: 0.05, roughnessAmp: 0.08, microBumpAmp: 0.02, seed: 71.2 }
    ),
    windBarrier: applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        map: windBarrierTex,
        normalMap: rollerNormal,
        normalScale: nScale(0.42),
        roughness: 0.86,
      }),
      { scale: 0.9, albedoAmp: 0.07, roughnessAmp: 0.08, microBumpAmp: 0.04, seed: 75.6 }
    ),
    tapeGreen: applySubsurfaceScattering(
      new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.35 }),
      { ...SSS_PRESETS.polymerMembrane, scatterColor: '#4ade80', translucency: 0.55 }
    ),
    cladding: applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({
          map: claddingColor,
          normalMap: claddingNormal,
          normalScale: nScale(1.12),
          roughness: 0.72,
        }),
        {
          scale: 1.35,
          albedoAmp: 0.1,
          roughnessAmp: 0.09,
          microBumpAmp: 0.045,
          anisotropy: [3.2, 0.55, 3.2],
          seed: 79.3,
        }
      ),
      SSS_PRESETS.softwoodTimber
    ),
    trimWhite: applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        normalMap: rollerNormal,
        normalScale: nScale(0.22),
        roughness: 0.52,
      }),
      { scale: 1.8, albedoAmp: 0.035, roughnessAmp: 0.07, microBumpAmp: 0.025, seed: 83.7 }
    ),
    windowFrame: new THREE.MeshStandardMaterial({ color: '#1e2530', roughness: 0.32, metalness: 0.45, envMapIntensity: 1.2 }),
    windowGlass: new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.34,
      roughness: 0.06,
      metalness: 0.12,
      reflectivity: 0.95,
      envMapIntensity: 1.8,
    }),
    mirrorGlass: new THREE.MeshStandardMaterial({
      color: '#e8eff7',
      metalness: 0.55,
      roughness: 0.08,
      emissive: '#dbeafe',
      emissiveIntensity: 0.14,
      envMapIntensity: 1.8,
    }),
    doorWood: applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        color: '#283546',
        normalMap: sprucePhotoNormal,
        normalScale: nScale(0.35),
        roughness: 0.44,
      }),
      { scale: 2.0, albedoAmp: 0.05, roughnessAmp: 0.07, microBumpAmp: 0.03, anisotropy: [2.4, 0.6, 2.4], seed: 87.1 }
    ),
    insulation: applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({
          map: mineralWoolPhotoTex,
          normalMap: mineralWoolPhotoNormal,
          normalScale: nScale(1.08),
          roughness: 0.95,
        }),
        { scale: 1.45, albedoAmp: 0.11, roughnessAmp: 0.06, microBumpAmp: 0.07, seed: 91.5 }
      ),
      SSS_PRESETS.mineralWool
    ),
    vaporBarrier: applySubsurfaceScattering(
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.36,
        roughness: 0.18,
        side: THREE.DoubleSide,
      }),
      { ...SSS_PRESETS.polymerMembrane, scatterColor: '#7dd3fc', translucency: 0.78 }
    ),
    spiroDuct: applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        map: galvMaps.color,
        normalMap: spiroNormal,
        normalScale: nScale(1.05),
        metalness: 0.88,
        roughness: 0.24,
        envMapIntensity: 1.55,
      }),
      { scale: 2.4, albedoAmp: 0.06, roughnessAmp: 0.09, microBumpAmp: 0.02, seed: 95.2 }
    ),
    ventSupply: new THREE.MeshStandardMaterial({
      color: '#0ea5e9',
      normalMap: spiroNormal,
      normalScale: nScale(0.72),
      metalness: 0.55,
      roughness: 0.3,
      envMapIntensity: 1.2,
    }),
    ventExhaust: new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      normalMap: spiroNormal,
      normalScale: nScale(0.72),
      metalness: 0.55,
      roughness: 0.3,
      envMapIntensity: 1.2,
    }),
    electricConduit: applySubsurfaceScattering(
      new THREE.MeshStandardMaterial({
        color: '#a855f7',
        normalMap: rebarNormal,
        normalScale: nScale(0.6),
        roughness: 0.42,
      }),
      { ...SSS_PRESETS.hdpePlastic, scatterColor: '#c084fc' }
    ),
    wetroomBoard: applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        color: '#86a889',
        normalMap: rollerNormal,
        normalScale: nScale(0.42),
        roughness: 0.88,
      }),
      { scale: 1.3, albedoAmp: 0.06, roughnessAmp: 0.08, microBumpAmp: 0.04, seed: 99.4 }
    ),
    wetroomMembrane: applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({
          color: '#0284c7',
          normalMap: rollerNormal,
          normalScale: nScale(0.55),
          roughness: 0.3,
          metalness: 0.06,
          envMapIntensity: 1.2,
          side: THREE.DoubleSide,
        }),
        { scale: 1.7, albedoAmp: 0.06, roughnessAmp: 0.11, microBumpAmp: 0.045, seed: 103.8 }
      ),
      { ...SSS_PRESETS.polymerMembrane, scatterColor: '#38bdf8', translucency: 0.48 }
    ),
    wetroomTile: applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({
          map: tileColor,
          normalMap: tileNormal,
          normalScale: nScale(0.95),
          roughnessMap: tileRough,
          roughness: 0.88,
          metalness: 0.06,
          envMapIntensity: 1.35,
        }),
        { scale: 1.5, albedoAmp: 0.055, roughnessAmp: 0.07, microBumpAmp: 0.025, seed: 107.3 }
      ),
      SSS_PRESETS.porcelainGlaze
    ),
    drywall: applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        color: '#f1f5f9',
        normalMap: rollerNormal,
        normalScale: nScale(0.28),
        roughness: 0.88,
      }),
      { scale: 1.15, albedoAmp: 0.04, roughnessAmp: 0.08, microBumpAmp: 0.035, seed: 111.6 }
    ),
    parquet: applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({
          map: oakPhotoTex,
          normalMap: oakPhotoNormal,
          normalScale: nScale(0.78),
          roughnessMap: parquetRough,
          roughness: 0.86,
          envMapIntensity: 1.2,
        }),
        {
          scale: 1.4,
          albedoAmp: 0.09,
          roughnessAmp: 0.08,
          microBumpAmp: 0.035,
          anisotropy: [0.85, 1.5, 2.2],
          seed: 115.9,
        }
      ),
      SSS_PRESETS.softwoodTimber
    ),
    chimney: applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        map: ringmurMaps.color,
        color: '#6b7788',
        normalMap: ringmurMaps.normal,
        normalScale: nScale(0.95),
        roughnessMap: ringmurMaps.rough,
        roughness: 0.9,
      }),
      { scale: 1.5, albedoAmp: 0.1, roughnessAmp: 0.09, microBumpAmp: 0.055, seed: 119.2 }
    ),
    stoveIron: applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        color: '#181c22',
        normalMap: rollerNormal,
        normalScale: nScale(0.45),
        metalness: 0.74,
        roughness: 0.4,
        envMapIntensity: 1.3,
      }),
      { scale: 3.0, albedoAmp: 0.05, roughnessAmp: 0.1, microBumpAmp: 0.045, seed: 123.4 }
    ),
    fireGlow: new THREE.MeshStandardMaterial({
      color: '#ffedd5',
      emissive: '#ff6b1a',
      emissiveIntensity: 4.0,
    }),
    oakStair: applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({
          map: oakPhotoTex,
          normalMap: oakPhotoNormal,
          normalScale: nScale(0.65),
          roughness: 0.44,
        }),
        { scale: 1.8, albedoAmp: 0.08, roughnessAmp: 0.07, microBumpAmp: 0.03, seed: 127.8 }
      ),
      SSS_PRESETS.softwoodTimber
    ),
    sofaFabric: applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({
          map: sofaMaps.color,
          normalMap: sofaMaps.normal,
          normalScale: nScale(0.75),
          roughness: 0.92,
        }),
        { scale: 1.9, albedoAmp: 0.08, roughnessAmp: 0.06, microBumpAmp: 0.05, seed: 131.5 }
      ),
      { ...SSS_PRESETS.wovenTextile, scatterColor: '#94a3b8' }
    ),
    rugFabric: applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({
          map: rugMaps.color,
          normalMap: rugMaps.normal,
          normalScale: nScale(0.92),
          roughness: 0.96,
        }),
        { scale: 1.7, albedoAmp: 0.08, roughnessAmp: 0.06, microBumpAmp: 0.06, seed: 135.1 }
      ),
      SSS_PRESETS.wovenTextile
    ),
    plantLeaf: applyVertexWind(
      applySubsurfaceScattering(
        applyWorldProceduralNoise(
          new THREE.MeshStandardMaterial({
            color: '#3f704d',
            normalMap: rollerNormal,
            normalScale: nScale(0.55),
            roughness: 0.82,
          }),
          { scale: 3.5, albedoAmp: 0.12, roughnessAmp: 0.09, microBumpAmp: 0.04, seed: 139.7 }
        ),
        SSS_PRESETS.deciduousLeaves
      ),
      VERTEX_WIND_PRESETS.terracePlanter
    ),
    warmLed: new THREE.MeshStandardMaterial({
      color: '#fffbeb',
      emissive: '#fbbf24',
      emissiveIntensity: 3.8,
    }),
    warmLightWash: new THREE.MeshBasicMaterial({
      color: '#fde68a',
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    cyanLed: new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      emissive: '#0ea5e9',
      emissiveIntensity: 3.5,
    }),
    redLed: new THREE.MeshStandardMaterial({
      color: '#fee2e2',
      emissive: '#ef4444',
      emissiveIntensity: 3.8,
    }),
    greenLed: new THREE.MeshStandardMaterial({
      color: '#d1fae5',
      emissive: '#10b981',
      emissiveIntensity: 3.4,
    }),
    tek17Circle: new THREE.MeshStandardMaterial({
      color: '#10b981',
      transparent: true,
      opacity: 0.45,
      roughness: 0.3,
      side: THREE.DoubleSide,
    }),
    tek17CircleRing: new THREE.MeshBasicMaterial({
      color: '#34d399',
      side: THREE.DoubleSide,
    }),
    blowerDoorRed: applyVertexWind(
      applySubsurfaceScattering(
        applyWorldProceduralNoise(
          new THREE.MeshStandardMaterial({
            color: '#dc2626',
            normalMap: sofaMaps.normal,
            normalScale: nScale(0.55),
            roughness: 0.58,
          }),
          { scale: 2.2, albedoAmp: 0.07, roughnessAmp: 0.08, microBumpAmp: 0.04, seed: 143.2 }
        ),
        { ...SSS_PRESETS.wovenTextile, scatterColor: '#f87171', translucency: 0.52, thinPass: 0.24 }
      ),
      VERTEX_WIND_PRESETS.blowerDoorShroud
    ),
    backfillGravel: applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        map: backfillGravelPhotoTex,
        color: '#cbd5e1',
        normalMap: backfillGravelPhotoNormal,
        normalScale: nScale(1.18),
        roughness: 0.94,
      }),
      { scale: 0.9, albedoAmp: 0.13, roughnessAmp: 0.08, microBumpAmp: 0.075, seed: 147.6 }
    ),
    backfillGrass: applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({
          map: backfillGrassMaps.color,
          normalMap: backfillGrassMaps.normal,
          normalScale: nScale(0.82),
          roughness: 0.95,
        }),
        { scale: 0.75, albedoAmp: 0.16, roughnessAmp: 0.08, microBumpAmp: 0.065, seed: 151.9 }
      ),
      SSS_PRESETS.turfGrass
    ),
  };

  return {
    ...bank,
    all: Object.values(bank),
  };
}

/**
 * Cleanly disposes all Three.js materials AND procedural textures owned by a material bank
 * without disposing shared cached photo/normal textures in `photoTextureCache`.
 */
export function disposeHouseMaterials(bank: HouseMaterialBank): void {
  const cachedTextures = new Set<THREE.Texture>(photoTextureCache.values());
  const disposedTex = new Set<THREE.Texture>();

  for (const mat of bank.all) {
    const std = mat as THREE.MeshStandardMaterial;
    for (const tex of [std.map, std.normalMap, std.bumpMap, std.roughnessMap]) {
      if (tex && !cachedTextures.has(tex) && !sharedProceduralSet.has(tex) && !disposedTex.has(tex)) {
        tex.dispose();
        disposedTex.add(tex);
      }
    }
    disposeGhostMaterial(mat);
    mat.dispose();
  }
}
