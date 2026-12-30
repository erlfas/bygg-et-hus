import * as THREE from 'three';
import { disposeGhostMaterial } from './ghostMaterials';

const photoLoader = new THREE.TextureLoader();
const photoTextureCache = new Map<string, THREE.Texture>();

function loadTiledPhotoTexture(url: string, repeatX: number, repeatY: number): THREE.Texture {
  const key = `${url}|${repeatX}|${repeatY}`;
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

function createSeededRand(initialSeed: number): () => number {
  let seed = initialSeed;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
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

function makeWoodTexture(baseHex: string, grainHex: string, repeatX = 2, repeatY = 2) {
  return createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = createSeededRand(4211);
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);
      // Soft longitudinal heartwood tone variation
      for (let b = 0; b < 14; b++) {
        const y = (b / 14) * h;
        ctx.fillStyle = b % 2 === 0 ? '#ffffff' : grainHex;
        ctx.globalAlpha = 0.045;
        ctx.fillRect(0, y, w, h / 14);
      }
      // Fine realistic Nordic spruce/oak annual growth rings
      ctx.strokeStyle = grainHex;
      for (let i = 0; i < 110; i++) {
        const y = (i / 110) * h;
        ctx.globalAlpha = 0.14 + (i % 4) * 0.045;
        ctx.lineWidth = 0.9 + (i % 3) * 0.85;
        const amp1 = (rand() - 0.5) * 9;
        const amp2 = (rand() - 0.5) * 9;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.33, y + amp1, w * 0.66, y + amp2, w, y);
        ctx.stroke();
      }
      // Realistic subtle wood knots with dark core + concentric halo
      const knots = [
        [w * 0.28, h * 0.36, 18, 7],
        [w * 0.74, h * 0.72, 13, 5],
      ];
      for (const [kx, ky, rx, ry] of knots) {
        ctx.globalAlpha = 0.14;
        ctx.fillStyle = grainHex;
        ctx.beginPath();
        ctx.ellipse(kx, ky, rx * 1.5, ry * 1.5, 0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.28;
        ctx.beginPath();
        ctx.ellipse(kx, ky, rx, ry, 0.08, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
    repeatX,
    repeatY,
    true
  );
}

function makeWoodBump(repeatX = 2, repeatY = 2) {
  return createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = createSeededRand(4211);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 120; i++) {
        const y = (i / 120) * h;
        ctx.strokeStyle = i % 2 === 0 ? '#aeaeae' : '#525252';
        ctx.lineWidth = 1.4;
        const amp1 = (rand() - 0.5) * 8;
        const amp2 = (rand() - 0.5) * 8;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.33, y + amp1, w * 0.66, y + amp2, w, y);
        ctx.stroke();
      }
    },
    repeatX,
    repeatY,
    false
  );
}

function makeConcreteBump() {
  return createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = createSeededRand(9013);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 9500; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const v = Math.floor(62 + rand() * 130);
        const s = 1 + rand() * 2.4;
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, s, s);
      }
    },
    4,
    4,
    false
  );
}

function makeSoilTexture() {
  return createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = createSeededRand(7721);
      ctx.fillStyle = '#47392e';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 6500; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const rx = 1.5 + rand() * 5.5;
        const ry = 1.2 + rand() * 4.2;
        const r = Math.floor(54 + rand() * 48);
        const g = Math.floor(r * 0.8);
        const b = Math.floor(r * 0.63);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      // Small pale mineral pebbles scattered in excavated soil
      for (let i = 0; i < 420; i++) {
        const s = Math.floor(110 + rand() * 55);
        ctx.fillStyle = `rgb(${s},${s - 4},${s - 10})`;
        ctx.beginPath();
        ctx.ellipse(rand() * w, rand() * h, 1.5 + rand() * 2.8, 1.2 + rand() * 2, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    5,
    5,
    true
  );
}

function makeGeotextileTexture() {
  return createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = createSeededRand(3119);
      ctx.fillStyle = '#cfd7e0';
      ctx.fillRect(0, 0, w, h);
      // Non-woven needle-punched fiberduk micro-fibers
      for (let i = 0; i < 2400; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const ang = rand() * Math.PI * 2;
        const len = 5 + rand() * 14;
        const v = Math.floor(185 + rand() * 45);
        ctx.strokeStyle = `rgba(${v},${v + 3},${v + 8},0.45)`;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
        ctx.stroke();
      }
    },
    6,
    6,
    true
  );
}

function makeGravelTexture(baseShade = '#565c68', minTone = 66, spread = 78, repeat = 7) {
  return createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = baseShade;
      ctx.fillRect(0, 0, w, h);
      const rand = createSeededRand(1337);
      for (let i = 0; i < 5200; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const rx = 2.2 + rand() * 6.0;
        const ry = 1.8 + rand() * 4.5;
        const rot = rand() * Math.PI;
        const shade = Math.floor(minTone + rand() * spread);
        ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    repeat,
    repeat,
    true
  );
}

function makeEpsFoamMaps() {
  const color = createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = createSeededRand(6021);
      ctx.fillStyle = '#f2f5f9';
      ctx.fillRect(0, 0, w, h);
      // Authentic expanded polystyrene bead cells
      for (let i = 0; i < 2800; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const rad = 2.8 + rand() * 4.6;
        const v = Math.floor(228 + rand() * 24);
        ctx.fillStyle = `rgb(${v},${v + 2},${Math.min(255, v + 5)})`;
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(180,192,208,0.45)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
      // Subtle staggered EPS 600×1200 mm board joints
      ctx.strokeStyle = 'rgba(148,163,184,0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, w - 2, h / 2 - 2);
      ctx.strokeRect(1, h / 2 + 1, w - 2, h / 2 - 2);
    },
    5,
    5,
    true
  );
  const bump = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = createSeededRand(6021);
      ctx.fillStyle = '#a0a0a0';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1600; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const rad = 1.8 + rand() * 3.0;
        ctx.fillStyle = '#dcdcdc';
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#606060';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
    },
    5,
    5,
    false
  );
  return { color, bump };
}

function makeRingmurTexture() {
  return createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = createSeededRand(5517);
      ctx.fillStyle = '#6f7885';
      ctx.fillRect(0, 0, w, h);
      // Brushed fiber-cement L-element plinth aggregate
      for (let i = 0; i < 6000; i++) {
        const v = Math.floor(92 + rand() * 44);
        ctx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
        ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 2, 2 + rand() * 2);
      }
      // Vertical 1200 mm L-element joint seams
      ctx.strokeStyle = 'rgba(30,41,59,0.35)';
      ctx.lineWidth = 2;
      for (let x = 0; x < w; x += 128) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
    },
    4,
    1,
    true
  );
}

function makeGalvanizedSpangleMaps() {
  const color = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = createSeededRand(8831);
      ctx.fillStyle = '#cfd7df';
      ctx.fillRect(0, 0, w, h);
      // Hot-dip galvanized crystalline zinc spangles
      for (let i = 0; i < 320; i++) {
        const cx = rand() * w;
        const cy = rand() * h;
        const r = 6 + rand() * 14;
        const shade = Math.floor(178 + rand() * 62);
        ctx.fillStyle = `rgba(${shade},${shade + 4},${Math.min(255, shade + 9)},0.65)`;
        ctx.beginPath();
        const sides = 5 + Math.floor(rand() * 3);
        for (let s = 0; s < sides; s++) {
          const ang = (s / sides) * Math.PI * 2 + rand() * 0.4;
          const px = cx + Math.cos(ang) * r;
          const py = cy + Math.sin(ang) * r;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
    },
    3,
    3,
    true
  );
  const rough = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = createSeededRand(8831);
      ctx.fillStyle = '#484848';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 320; i++) {
        const cx = rand() * w;
        const cy = rand() * h;
        const r = 6 + rand() * 14;
        const v = Math.floor(38 + rand() * 78);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    3,
    3,
    false
  );
  return { color, rough };
}

function makeSpiroDuctBump() {
  return createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#909090';
      ctx.fillRect(0, 0, w, h);
      // Authentic diagonal lock-seam spiral ribs on galvanized Spiro ventilation ducts
      ctx.strokeStyle = '#e8e8e8';
      ctx.lineWidth = 5;
      for (let i = -h; i < w + h; i += 32) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + h * 0.55, h);
        ctx.stroke();
      }
      ctx.strokeStyle = '#303030';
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
    false
  );
}

function makeRebarBump() {
  return createCanvasTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#606060';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ececec';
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
    false
  );
}

function makeWindBarrierTexture() {
  return createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = createSeededRand(3347);
      ctx.fillStyle = '#687688';
      ctx.fillRect(0, 0, w, h);
      // GU-X gypsum wind-barrier fiberglass mat texture
      for (let i = 0; i < 3500; i++) {
        const v = Math.floor(94 + rand() * 28);
        ctx.fillStyle = `rgb(${v},${v + 9},${v + 20})`;
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
      // Subtle 1200 mm board joints & fastener reference lines
      ctx.strokeStyle = 'rgba(226,232,240,0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
      // Dashed stud center-guide lines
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

function makeUnderlaymentTexture() {
  return createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#313d4f';
      ctx.fillRect(0, 0, w, h);
      // Woven breathable roof underlayment grid + printed overlap line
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

function makeFineRollerBump(repeatX = 4, repeatY = 4) {
  return createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = createSeededRand(9941);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4200; i++) {
        const v = Math.floor(108 + rand() * 44);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.beginPath();
        ctx.arc(rand() * w, rand() * h, 1 + rand() * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    repeatX,
    repeatY,
    false
  );
}

function makeWovenFabricMaps(baseHex: string, threadHex: string, repeat = 6) {
  const color = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = createSeededRand(4813);
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);
      const step = 6;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const alt = ((x / step) + (y / step)) % 2 === 0;
          ctx.fillStyle = threadHex;
          ctx.globalAlpha = alt ? 0.18 + rand() * 0.08 : 0.06 + rand() * 0.06;
          ctx.fillRect(x, y, step - 1, step - 1);
        }
      }
      ctx.globalAlpha = 1;
    },
    repeat,
    repeat,
    true
  );
  const bump = createCanvasTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#707070';
      ctx.fillRect(0, 0, w, h);
      const step = 4;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const alt = ((x / step) + (y / step)) % 2 === 0;
          ctx.fillStyle = alt ? '#c8c8c8' : '#585858';
          ctx.fillRect(x, y, step - 1, step - 1);
        }
      }
    },
    repeat,
    repeat,
    false
  );
  return { color, bump };
}

function makeBackfillGrassTexture() {
  return createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = createSeededRand(2909);
      ctx.fillStyle = '#4e6b47';
      ctx.fillRect(0, 0, w, h);
      // Soft meadow tonal patches
      for (let i = 0; i < 65; i++) {
        const g = Math.floor(88 + rand() * 34);
        ctx.fillStyle = `rgba(${Math.floor(g * 0.72)},${g},${Math.floor(g * 0.6)},0.22)`;
        ctx.beginPath();
        ctx.arc(rand() * w, rand() * h, 18 + rand() * 44, 0, Math.PI * 2);
        ctx.fill();
      }
      // Natural crisp grass blade strokes
      for (let i = 0; i < 4200; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const g = Math.floor(86 + rand() * 52);
        ctx.strokeStyle = `rgb(${Math.floor(g * 0.72)},${g},${Math.floor(g * 0.58)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rand() - 0.5) * 4, y - 3 - rand() * 5);
        ctx.stroke();
      }
    },
    4,
    4,
    true
  );
}

function makeInsulationTexture() {
  return createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = createSeededRand(6143);
      ctx.fillStyle = '#e5be43';
      ctx.fillRect(0, 0, w, h);
      // Dense overlapping mineral wool / Rockwool fibers
      for (let i = 0; i < 1600; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const ang = (rand() - 0.5) * 1.1;
        const len = 14 + rand() * 34;
        ctx.strokeStyle = i % 3 === 0 ? '#f0cf62' : i % 3 === 1 ? '#c79b24' : '#b88a1c';
        ctx.globalAlpha = 0.34;
        ctx.lineWidth = 1.2 + rand() * 1.4;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
    3,
    3,
    true
  );
}

function makeCladdingBump(repeatX = 0.52, repeatY = 0.52) {
  return createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#d8d8d8';
      ctx.fillRect(0, 0, w, h);
      const planks = 6;
      const pw = w / planks;
      for (let i = 0; i < planks; i++) {
        const x = i * pw;
        ctx.fillStyle = '#242424';
        ctx.fillRect(x + pw - 4, 0, 4, h);
      }
    },
    repeatX,
    repeatY,
    false
  );
}

function makeRoofTileBump() {
  return createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      const cols = 8;
      const rows = 8;
      const cw = w / cols;
      const rh = h / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const grad = ctx.createLinearGradient(c * cw, 0, (c + 1) * cw, 0);
          grad.addColorStop(0, '#303030');
          grad.addColorStop(0.5, '#f0f0f0');
          grad.addColorStop(1, '#303030');
          ctx.fillStyle = grad;
          ctx.fillRect(c * cw, r * rh, cw, rh - 3);
          ctx.fillStyle = '#101010';
          ctx.fillRect(c * cw, (r + 1) * rh - 3, cw, 3);
        }
      }
    },
    5,
    4,
    false
  );
}

function makeTileFloorMaps() {
  // Exact 2×2 repeat synced 1:1 with /textures/bathtile.jpg so grout bump & roughness align with real tile joints!
  const bump = createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#e8e8e8';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#1e1e1e';
      ctx.lineWidth = 6;
      const step = 128;
      for (let x = 0; x <= w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y <= h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    },
    2,
    2,
    false
  );
  const rough = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      // Glossy satin porcelain tile face (dark = low roughness ~0.24) + matte cement grout lines (bright = ~0.85)
      ctx.fillStyle = '#3e3e3e';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#dadada';
      ctx.lineWidth = 4;
      const step = 64;
      for (let x = 0; x <= w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y <= h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    },
    2,
    2,
    false
  );
  return { bump, rough };
}

/**
 * Scandinavian 3-strip Oak Parquet (3-stavs eikeparkett) — 512×512 with staggered joints, bump & satin roughnessMap!
 */
function makeParquetMaps() {
  const shades = ['#c89b62', '#bc8e55', '#d1a66e', '#b5864c', '#c5965c', '#cca066'];
  const color = createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const strips = 8;
      const sh = h / strips;
      for (let r = 0; r < strips; r++) {
        const offset = (r * 146) % 256;
        const segW = 256;
        for (let sx = -offset; sx < w; sx += segW) {
          const idx = (r * 3 + Math.abs(Math.floor(sx / segW))) % shades.length;
          ctx.fillStyle = shades[idx];
          ctx.fillRect(sx, r * sh, segW, sh);
          // Fine oak grain lines
          ctx.strokeStyle = '#8b5e2b';
          ctx.globalAlpha = 0.17;
          ctx.lineWidth = 1.2;
          for (let g = 6; g < sh - 4; g += 7) {
            ctx.beginPath();
            ctx.moveTo(sx, r * sh + g);
            ctx.bezierCurveTo(
              sx + segW * 0.35,
              r * sh + g + ((r + g) % 3) - 1,
              sx + segW * 0.7,
              r * sh + g - ((r + g) % 3) + 1,
              sx + segW,
              r * sh + g
            );
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
          // End joint seam
          ctx.fillStyle = '#7c5328';
          ctx.fillRect(sx, r * sh, 2, sh);
        }
        // Longitudinal micro-bevel seam
        ctx.fillStyle = '#7c5328';
        ctx.fillRect(0, (r + 1) * sh - 2, w, 2);
      }
    },
    4,
    4,
    true
  );
  const bump = createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#dadada';
      ctx.fillRect(0, 0, w, h);
      const strips = 8;
      const sh = h / strips;
      ctx.fillStyle = '#383838';
      for (let r = 0; r < strips; r++) {
        const offset = (r * 146) % 256;
        for (let sx = -offset; sx < w; sx += 256) {
          ctx.fillRect(sx, r * sh, 3, sh);
        }
        ctx.fillRect(0, (r + 1) * sh - 3, w, 3);
      }
    },
    4,
    4,
    false
  );
  const rough = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      // Satin oiled oak planks (~0.36) with matte micro-bevel seams (~0.82)
      const strips = 8;
      const sh = h / strips;
      for (let r = 0; r < strips; r++) {
        const base = 86 + (r % 3) * 10;
        ctx.fillStyle = `rgb(${base},${base},${base})`;
        ctx.fillRect(0, r * sh, w, sh);
        ctx.fillStyle = '#d4d4d4';
        ctx.fillRect(0, (r + 1) * sh - 2, w, 2);
      }
    },
    4,
    4,
    false
  );
  return { color, bump, rough };
}

/**
 * 22 mm P6 Moisture-Resistant Chipboard Subfloor (Gulvspon) — 512×512 PRNG wood chips + crisp tongue-and-groove joints!
 */
function makeSubfloorTexture() {
  return createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = createSeededRand(7451);
      ctx.fillStyle = '#c2a373';
      ctx.fillRect(0, 0, w, h);
      // Compressed random wood-chip flecks (zero periodic grid striping!)
      for (let i = 0; i < 6200; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const pick = i % 4;
        ctx.fillStyle = pick === 0 ? '#ae8c59' : pick === 1 ? '#d2b687' : pick === 2 ? '#9f7d4c' : '#c9aa79';
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rand() * Math.PI);
        ctx.fillRect(-3, -1.2, 5 + rand() * 4, 2 + rand() * 1.5);
        ctx.restore();
      }
      // Tongue-and-groove board seam grid (600×2400 mm feel)
      ctx.strokeStyle = '#84683e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 256);
      ctx.lineTo(w, 256);
      ctx.moveTo(128, 0);
      ctx.lineTo(128, 256);
      ctx.moveTo(384, 256);
      ctx.lineTo(384, h);
      ctx.stroke();
    },
    3,
    3,
    true
  );
}

/**
 * Authentic Norwegian 0,40 mm LDPE/HDPE Radon Geomembrane (e.g. Isola Radonmembran / Protan) —
 * dark slate-anthracite matte-satin polyethylene with subtle embossed anti-slip diamond grain,
 * natural unrolled foil creases, and factory-printed overlap guide lines (NEVER bright sky-blue!).
 */
function makeRadonMembraneMaps() {
  const color = createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = createSeededRand(9147);
      // Base authentic dark slate-charcoal polyethylene (Isola / Protan geomembrane tone)
      ctx.fillStyle = '#3d4550';
      ctx.fillRect(0, 0, w, h);

      // Subtle mottled tonal variation across the polyethylene sheet
      for (let i = 0; i < 420; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const rx = 14 + rand() * 44;
        const ry = 8 + rand() * 26;
        const v = Math.floor(54 + rand() * 24);
        ctx.fillStyle = `rgba(${v},${v + 5},${v + 11},0.16)`;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }

      // Fine embossed anti-slip polyethylene micro-grid
      ctx.strokeStyle = 'rgba(255,255,255,0.035)';
      ctx.lineWidth = 1;
      for (let i = 0; i < w; i += 8) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(w, i);
        ctx.stroke();
      }

      // Realistic unrolled-foil soft creases & light-catching folds
      for (let i = 0; i < 28; i++) {
        const x0 = rand() * w;
        const y0 = rand() * h;
        const len = 70 + rand() * 160;
        const ang = (rand() - 0.5) * 0.55;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(130,145,165,0.13)' : 'rgba(20,24,30,0.18)';
        ctx.lineWidth = 1.6 + rand() * 2.4;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(
          x0 + Math.cos(ang) * len * 0.5,
          y0 + Math.sin(ang) * len * 0.5 + (rand() - 0.5) * 18,
          x0 + Math.cos(ang) * len,
          y0 + Math.sin(ang) * len
        );
        ctx.stroke();
      }

      // Factory-printed subtle light-grey overlap guide & 100 mm grid ticks along roll
      ctx.strokeStyle = 'rgba(203,213,225,0.22)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(28, 0);
      ctx.lineTo(28, h);
      ctx.moveTo(w - 28, 0);
      ctx.lineTo(w - 28, h);
      ctx.stroke();
      ctx.setLineDash([]);
    },
    3,
    3,
    true
  );

  const bump = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = createSeededRand(9147);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      // Embossed anti-slip stipple + soft sheet creases
      for (let i = 0; i < 1800; i++) {
        const v = Math.floor(110 + rand() * 36);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
      for (let i = 0; i < 24; i++) {
        const x0 = rand() * w;
        const y0 = rand() * h;
        const len = 45 + rand() * 95;
        const ang = (rand() - 0.5) * 0.6;
        ctx.strokeStyle = i % 2 === 0 ? '#a8a8a8' : '#585858';
        ctx.lineWidth = 2.0 + rand() * 2.5;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
        ctx.stroke();
      }
    },
    3,
    3,
    false
  );

  return { color, bump };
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
  spruceTex: THREE.CanvasTexture;
  spruceBump: THREE.CanvasTexture;
  oakTex: THREE.CanvasTexture;
  parquetMaps: { color: THREE.CanvasTexture; bump: THREE.CanvasTexture; rough: THREE.CanvasTexture };
  subfloorTex: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  soilTex: THREE.CanvasTexture;
  geotextileTex: THREE.CanvasTexture;
  gravelTex: THREE.CanvasTexture;
  backfillGravelTex: THREE.CanvasTexture;
  backfillGrassTex: THREE.CanvasTexture;
  epsMaps: { color: THREE.CanvasTexture; bump: THREE.CanvasTexture };
  radonMaps: { color: THREE.CanvasTexture; bump: THREE.CanvasTexture };
  ringmurTex: THREE.CanvasTexture;
  galvMaps: { color: THREE.CanvasTexture; rough: THREE.CanvasTexture };
  spiroBump: THREE.CanvasTexture;
  rebarBump: THREE.CanvasTexture;
  windBarrierTex: THREE.CanvasTexture;
  underlaymentTex: THREE.CanvasTexture;
  rollerBump: THREE.CanvasTexture;
  sofaMaps: { color: THREE.CanvasTexture; bump: THREE.CanvasTexture };
  rugMaps: { color: THREE.CanvasTexture; bump: THREE.CanvasTexture };
  insulTex: THREE.CanvasTexture;
  claddingBump: THREE.CanvasTexture;
  roofBump: THREE.CanvasTexture;
  tileFloorMaps: { bump: THREE.CanvasTexture; rough: THREE.CanvasTexture };
}

let cachedProceduralTextures: SharedProceduralTextures | null = null;
const sharedProceduralSet = new Set<THREE.Texture>();

function getSharedProceduralTextures(): SharedProceduralTextures {
  if (cachedProceduralTextures) return cachedProceduralTextures;
  const pack: SharedProceduralTextures = {
    spruceTex: makeWoodTexture('#d8a665', '#9c6b31', 1, 3),
    spruceBump: makeWoodBump(1, 3),
    oakTex: makeWoodTexture('#c29156', '#8a5d29', 2, 2),
    parquetMaps: makeParquetMaps(),
    subfloorTex: makeSubfloorTexture(),
    concreteBump: makeConcreteBump(),
    soilTex: makeSoilTexture(),
    geotextileTex: makeGeotextileTexture(),
    gravelTex: makeGravelTexture('#565c68', 66, 78, 7),
    backfillGravelTex: makeGravelTexture('#858c96', 102, 64, 6),
    backfillGrassTex: makeBackfillGrassTexture(),
    epsMaps: makeEpsFoamMaps(),
    radonMaps: makeRadonMembraneMaps(),
    ringmurTex: makeRingmurTexture(),
    galvMaps: makeGalvanizedSpangleMaps(),
    spiroBump: makeSpiroDuctBump(),
    rebarBump: makeRebarBump(),
    windBarrierTex: makeWindBarrierTexture(),
    underlaymentTex: makeUnderlaymentTexture(),
    rollerBump: makeFineRollerBump(4, 4),
    sofaMaps: makeWovenFabricMaps('#64748b', '#94a3b8', 6),
    rugMaps: makeWovenFabricMaps('#cbd5e1', '#94a3b8', 8),
    insulTex: makeInsulationTexture(),
    claddingBump: makeCladdingBump(0.52, 0.52),
    roofBump: makeRoofTileBump(),
    tileFloorMaps: makeTileFloorMaps(),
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
    spruceBump,
    parquetMaps,
    concreteBump,
    soilTex,
    geotextileTex,
    backfillGrassTex,
    epsMaps,
    radonMaps,
    ringmurTex,
    galvMaps,
    spiroBump,
    rebarBump,
    windBarrierTex,
    underlaymentTex,
    rollerBump,
    sofaMaps,
    rugMaps,
    claddingBump,
    roofBump,
    tileFloorMaps,
  } = getSharedProceduralTextures();
  const impTex = loadTiledPhotoTexture('/textures/preferred/impregnated_wood.jpg', 3, 1);
  const sprucePhotoTex = loadTiledPhotoTexture('/textures/preferred/spruce_wood.jpg', 1, 3);
  const oakPhotoTex = loadTiledPhotoTexture('/textures/preferred/oak_parquet.jpg', 2, 2);
  const subfloorPhotoTex = loadTiledPhotoTexture('/textures/preferred/subfloor_osb.jpg', 3, 3);
  const gravelPhotoTex = loadTiledPhotoTexture('/textures/preferred/gravel_pukk.jpg', 6, 6);
  const backfillGravelPhotoTex = loadTiledPhotoTexture('/textures/preferred/gravel_pukk.jpg', 5, 5);
  const radonPhotoTex = loadTiledPhotoTexture('/textures/preferred/radon_membrane.jpg', 3, 3);
  const mineralWoolPhotoTex = loadTiledPhotoTexture('/textures/preferred/mineral_wool.jpg', 3, 3);
  const concreteTex = loadTiledPhotoTexture('/textures/preferred/concrete.jpg', 4, 4);
  const claddingMaps = {
    // ExtrudeGeometry uses world-meter UVs (~9.6m x 4.2m), so 0.52 repeat/m gives crisp ~15 cm Norwegian vertical boards!
    color: loadTiledPhotoTexture('/textures/preferred/cladding.jpg', 0.52, 0.52),
    bump: claddingBump,
  };
  const roofMaps = {
    color: loadTiledPhotoTexture('/textures/preferred/rooftile.jpg', 5, 4),
    bump: roofBump,
  };
  const tileMaps = {
    color: loadTiledPhotoTexture('/textures/preferred/bathtile.jpg', 2, 2),
    ...tileFloorMaps,
  };

  const bank: Omit<HouseMaterialBank, 'all'> = {
    soil: new THREE.MeshStandardMaterial({ map: soilTex, bumpMap: concreteBump, bumpScale: 0.022, roughness: 0.96 }),
    geotextile: new THREE.MeshStandardMaterial({ map: geotextileTex, bumpMap: rollerBump, bumpScale: 0.006, roughness: 0.92, side: THREE.DoubleSide }),
    gravel: new THREE.MeshStandardMaterial({ map: gravelPhotoTex, bumpMap: concreteBump, bumpScale: 0.032, roughness: 0.94 }),
    drainPipe: new THREE.MeshStandardMaterial({ color: '#1e293b', bumpMap: rebarBump, bumpScale: 0.008, roughness: 0.48, metalness: 0.08 }),
    epsFoam: new THREE.MeshStandardMaterial({ map: epsMaps.color, bumpMap: epsMaps.bump, bumpScale: 0.014, roughness: 0.88 }),
    ringmurFront: new THREE.MeshStandardMaterial({ map: ringmurTex, bumpMap: concreteBump, bumpScale: 0.015, roughness: 0.84 }),
    radonMembrane: new THREE.MeshStandardMaterial({
      map: radonPhotoTex,
      bumpMap: radonMaps.bump,
      bumpScale: 0.012,
      roughness: 0.48,
      metalness: 0.05,
      transparent: true,
      opacity: 0.97,
      side: THREE.DoubleSide,
    }),
    radonPipe: new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.42 }),
    rebar: new THREE.MeshStandardMaterial({ color: '#475569', bumpMap: rebarBump, bumpScale: 0.016, metalness: 0.85, roughness: 0.34, envMapIntensity: 1.4 }),
    pexRed: new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.28, metalness: 0.05 }),
    pexBlue: new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.28, metalness: 0.05 }),
    concrete: new THREE.MeshStandardMaterial({ map: concreteTex, bumpMap: concreteBump, bumpScale: 0.02, roughness: 0.84 }),
    concreteTranslucent: new THREE.MeshStandardMaterial({
      map: concreteTex,
      bumpMap: concreteBump,
      bumpScale: 0.016,
      roughness: 0.84,
      transparent: true,
      opacity: 0.76,
    }),
    svillMembran: new THREE.MeshStandardMaterial({ color: '#1e242d', bumpMap: rollerBump, bumpScale: 0.006, roughness: 0.72 }),
    impregnatedWood: new THREE.MeshStandardMaterial({ map: impTex, bumpMap: spruceBump, bumpScale: 0.014, roughness: 0.78 }),
    spruceWood: new THREE.MeshStandardMaterial({ map: sprucePhotoTex, bumpMap: spruceBump, bumpScale: 0.014, roughness: 0.74 }),
    trussWood: new THREE.MeshStandardMaterial({ map: sprucePhotoTex, bumpMap: spruceBump, bumpScale: 0.012, color: '#f5dcb8', roughness: 0.72 }),
    subfloorWood: new THREE.MeshStandardMaterial({ map: subfloorPhotoTex, bumpMap: concreteBump, bumpScale: 0.012, roughness: 0.8 }),
    steelBeam: new THREE.MeshStandardMaterial({ color: '#991b1b', bumpMap: rollerBump, bumpScale: 0.006, metalness: 0.62, roughness: 0.36, envMapIntensity: 1.3 }),
    galvanizedSteel: new THREE.MeshStandardMaterial({
      map: galvMaps.color,
      roughnessMap: galvMaps.rough,
      metalness: 0.86,
      roughness: 0.42,
      envMapIntensity: 1.55,
    }),
    boltSteel: new THREE.MeshStandardMaterial({ color: '#eef2f6', metalness: 0.94, roughness: 0.16, envMapIntensity: 1.7 }),
    brass: new THREE.MeshStandardMaterial({ color: '#d4a63a', metalness: 0.9, roughness: 0.22, envMapIntensity: 1.65 }),
    underlayment: new THREE.MeshStandardMaterial({
      map: underlaymentTex,
      bumpMap: rollerBump,
      bumpScale: 0.008,
      roughness: 0.74,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    }),
    roofTile: new THREE.MeshStandardMaterial({
      map: roofMaps.color,
      bumpMap: roofMaps.bump,
      bumpScale: 0.038,
      roughness: 0.56,
      metalness: 0.06,
    }),
    roofMetal: new THREE.MeshStandardMaterial({ color: '#1e242b', metalness: 0.78, roughness: 0.28, envMapIntensity: 1.4 }),
    windBarrier: new THREE.MeshStandardMaterial({ map: windBarrierTex, bumpMap: rollerBump, bumpScale: 0.006, roughness: 0.86 }),
    tapeGreen: new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.35 }),
    cladding: new THREE.MeshStandardMaterial({
      map: claddingMaps.color,
      bumpMap: claddingMaps.bump,
      bumpScale: 0.025,
      roughness: 0.72,
    }),
    trimWhite: new THREE.MeshStandardMaterial({ color: '#f8fafc', bumpMap: rollerBump, bumpScale: 0.003, roughness: 0.52 }),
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
    doorWood: new THREE.MeshStandardMaterial({ color: '#283546', bumpMap: spruceBump, bumpScale: 0.005, roughness: 0.44 }),
    insulation: new THREE.MeshStandardMaterial({ map: mineralWoolPhotoTex, bumpMap: concreteBump, bumpScale: 0.018, roughness: 0.95 }),
    vaporBarrier: new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.36,
      roughness: 0.18,
      side: THREE.DoubleSide,
    }),
    spiroDuct: new THREE.MeshStandardMaterial({
      map: galvMaps.color,
      bumpMap: spiroBump,
      bumpScale: 0.018,
      metalness: 0.88,
      roughness: 0.24,
      envMapIntensity: 1.55,
    }),
    ventSupply: new THREE.MeshStandardMaterial({ color: '#0ea5e9', bumpMap: spiroBump, bumpScale: 0.012, metalness: 0.55, roughness: 0.3, envMapIntensity: 1.2 }),
    ventExhaust: new THREE.MeshStandardMaterial({ color: '#f59e0b', bumpMap: spiroBump, bumpScale: 0.012, metalness: 0.55, roughness: 0.3, envMapIntensity: 1.2 }),
    electricConduit: new THREE.MeshStandardMaterial({ color: '#a855f7', bumpMap: rebarBump, bumpScale: 0.008, roughness: 0.42 }),
    wetroomBoard: new THREE.MeshStandardMaterial({ color: '#86a889', bumpMap: rollerBump, bumpScale: 0.006, roughness: 0.88 }),
    wetroomMembrane: new THREE.MeshStandardMaterial({
      color: '#0284c7',
      bumpMap: rollerBump,
      bumpScale: 0.009,
      roughness: 0.3,
      metalness: 0.06,
      envMapIntensity: 1.2,
      side: THREE.DoubleSide,
    }),
    wetroomTile: new THREE.MeshStandardMaterial({
      map: tileMaps.color,
      bumpMap: tileMaps.bump,
      roughnessMap: tileMaps.rough,
      bumpScale: 0.02,
      roughness: 0.88,
      metalness: 0.06,
      envMapIntensity: 1.35,
    }),
    drywall: new THREE.MeshStandardMaterial({ color: '#f1f5f9', bumpMap: rollerBump, bumpScale: 0.004, roughness: 0.88 }),
    parquet: new THREE.MeshStandardMaterial({
      map: oakPhotoTex,
      bumpMap: parquetMaps.bump,
      roughnessMap: parquetMaps.rough,
      bumpScale: 0.014,
      roughness: 0.86,
      envMapIntensity: 1.2,
    }),
    chimney: new THREE.MeshStandardMaterial({ map: ringmurTex, color: '#6b7788', bumpMap: concreteBump, bumpScale: 0.018, roughness: 0.88 }),
    stoveIron: new THREE.MeshStandardMaterial({ color: '#181c22', bumpMap: concreteBump, bumpScale: 0.007, metalness: 0.74, roughness: 0.4, envMapIntensity: 1.3 }),
    fireGlow: new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 1.7 }),
    oakStair: new THREE.MeshStandardMaterial({ map: oakPhotoTex, bumpMap: spruceBump, bumpScale: 0.01, roughness: 0.44 }),
    sofaFabric: new THREE.MeshStandardMaterial({ map: sofaMaps.color, bumpMap: sofaMaps.bump, bumpScale: 0.01, roughness: 0.92 }),
    rugFabric: new THREE.MeshStandardMaterial({ map: rugMaps.color, bumpMap: rugMaps.bump, bumpScale: 0.014, roughness: 0.96 }),
    plantLeaf: new THREE.MeshStandardMaterial({ color: '#3f704d', bumpMap: rollerBump, bumpScale: 0.01, roughness: 0.82 }),
    warmLed: new THREE.MeshStandardMaterial({
      color: '#fef9c3',
      emissive: '#fbbf24',
      emissiveIntensity: 2.2,
      toneMapped: false,
    }),
    warmLightWash: new THREE.MeshBasicMaterial({
      color: '#fde68a',
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    cyanLed: new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 2.0,
      toneMapped: false,
    }),
    redLed: new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 2.4,
      toneMapped: false,
    }),
    greenLed: new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#10b981',
      emissiveIntensity: 1.6,
      toneMapped: false,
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
    blowerDoorRed: new THREE.MeshStandardMaterial({ color: '#dc2626', bumpMap: sofaMaps.bump, bumpScale: 0.008, roughness: 0.58 }),
    backfillGravel: new THREE.MeshStandardMaterial({ map: backfillGravelPhotoTex, color: '#cbd5e1', bumpMap: concreteBump, bumpScale: 0.025, roughness: 0.94 }),
    backfillGrass: new THREE.MeshStandardMaterial({ map: backfillGrassTex, bumpMap: rollerBump, bumpScale: 0.012, roughness: 0.95 }),
  };

  return {
    ...bank,
    all: Object.values(bank),
  };
}

/**
 * Cleanly disposes all Three.js materials AND procedural CanvasTextures owned by a material bank
 * without disposing shared cached photo textures in `photoTextureCache`.
 */
export function disposeHouseMaterials(bank: HouseMaterialBank): void {
  const cachedTextures = new Set<THREE.Texture>(photoTextureCache.values());
  const disposedTex = new Set<THREE.Texture>();

  for (const mat of bank.all) {
    const std = mat as THREE.MeshStandardMaterial;
    for (const tex of [std.map, std.bumpMap, std.roughnessMap]) {
      if (tex && !cachedTextures.has(tex) && !sharedProceduralSet.has(tex) && !disposedTex.has(tex)) {
        tex.dispose();
        disposedTex.add(tex);
      }
    }
    disposeGhostMaterial(mat);
    mat.dispose();
  }
}
