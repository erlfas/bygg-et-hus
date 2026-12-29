import * as THREE from 'three';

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
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function makeWoodTexture(baseHex: string, grainHex: string, repeatX = 2, repeatY = 2) {
  return createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = grainHex;
      ctx.globalAlpha = 0.26;
      for (let i = 0; i < 56; i++) {
        const y = (i / 56) * h;
        ctx.lineWidth = 1 + (i % 3);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.33, y + Math.sin(i) * 4.5, w * 0.66, y - Math.cos(i) * 4.5, w, y);
        ctx.stroke();
      }
      // Subtle wood knots
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = grainHex;
      ctx.beginPath();
      ctx.ellipse(w * 0.35, h * 0.42, 12, 5, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    },
    repeatX,
    repeatY,
    true
  );
}

function makeWoodBump(repeatX = 2, repeatY = 2) {
  return createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 64; i++) {
        const y = (i / 64) * h;
        ctx.strokeStyle = i % 2 === 0 ? '#a8a8a8' : '#585858';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.33, y + Math.sin(i) * 4, w * 0.66, y - Math.cos(i) * 4, w, y);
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
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2800; i++) {
        const x = (i * 89) % w;
        const y = (i * 151) % h;
        const v = 70 + ((i * 41) % 120);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 2, 2);
      }
    },
    4,
    4,
    false
  );
}

function makeGravelTexture() {
  return createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#565c68';
      ctx.fillRect(0, 0, w, h);
      // Deterministic sin-hash PRNG (eliminates periodic horizontal banding!)
      let seed = 1337;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < 1600; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const rx = 2 + rand() * 4.5;
        const ry = 1.6 + rand() * 3.5;
        const rot = rand() * Math.PI;
        const shade = Math.floor(66 + rand() * 78);
        ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    7,
    7,
    true
  );
}

function makeInsulationTexture() {
  return createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#e5be43';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#caa02b';
      ctx.globalAlpha = 0.38;
      for (let i = 0; i < 190; i++) {
        const x = (i * 41) % w;
        const y = (i * 67) % h;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 22, y + ((i % 7) - 3) * 4);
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

function makeTileFloorBump() {
  return createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#e8e8e8';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#202020';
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
    3,
    3,
    false
  );
}

/**
 * Scandinavian 3-strip Oak Parquet (3-stavs eikeparkett) with staggered joints & micro-bevel bump!
 */
function makeParquetMaps() {
  const shades = ['#c89b62', '#bc8e55', '#d1a66e', '#b5864c', '#c5965c', '#cca066'];
  const color = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const strips = 8;
      const sh = h / strips;
      for (let r = 0; r < strips; r++) {
        const offset = ((r * 73) % 128);
        const segW = 128;
        for (let sx = -offset; sx < w; sx += segW) {
          const idx = (r * 3 + Math.abs(Math.floor(sx / segW))) % shades.length;
          ctx.fillStyle = shades[idx];
          ctx.fillRect(sx, r * sh, segW, sh);
          // Fine oak grain lines
          ctx.strokeStyle = '#8b5e2b';
          ctx.globalAlpha = 0.16;
          ctx.lineWidth = 1;
          for (let g = 4; g < sh - 2; g += 5) {
            ctx.beginPath();
            ctx.moveTo(sx, r * sh + g);
            ctx.lineTo(sx + segW, r * sh + g + ((r + g) % 3) - 1);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
          // End joint seam
          ctx.fillStyle = '#7c5328';
          ctx.fillRect(sx, r * sh, 1.5, sh);
        }
        // Longitudinal micro-bevel seam
        ctx.fillStyle = '#7c5328';
        ctx.fillRect(0, (r + 1) * sh - 1.5, w, 1.5);
      }
    },
    4,
    4,
    true
  );
  const bump = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#d8d8d8';
      ctx.fillRect(0, 0, w, h);
      const strips = 8;
      const sh = h / strips;
      ctx.fillStyle = '#404040';
      for (let r = 0; r < strips; r++) {
        const offset = (r * 73) % 128;
        for (let sx = -offset; sx < w; sx += 128) {
          ctx.fillRect(sx, r * sh, 2, sh);
        }
        ctx.fillRect(0, (r + 1) * sh - 2, w, 2);
      }
    },
    4,
    4,
    false
  );
  return { color, bump };
}

/**
 * 22 mm P6 Moisture-Resistant Chipboard Subfloor (Gulvspon) with subtle staggered board seams
 */
function makeSubfloorTexture() {
  return createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#c2a373';
      ctx.fillRect(0, 0, w, h);
      // Fine compressed wood-chip flecks
      for (let i = 0; i < 1600; i++) {
        const x = (i * 67) % w;
        const y = (i * 113) % h;
        const shade = (i % 3 === 0) ? '#b08f5d' : (i % 3 === 1) ? '#d0b484' : '#a48352';
        ctx.fillStyle = shade;
        ctx.fillRect(x, y, 3, 2);
      }
      // Tongue-and-groove board seam grid (600×2400 mm feel)
      ctx.strokeStyle = '#8b6f45';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 128);
      ctx.lineTo(w, 128);
      ctx.moveTo(64, 0);
      ctx.lineTo(64, 128);
      ctx.moveTo(192, 128);
      ctx.lineTo(192, h);
      ctx.stroke();
    },
    3,
    3,
    true
  );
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
  blowerDoorRed: THREE.MeshStandardMaterial;
  backfillGravel: THREE.MeshStandardMaterial;
  backfillGrass: THREE.MeshStandardMaterial;
  all: THREE.Material[];
}

export function createHouseMaterials(): HouseMaterialBank {
  const spruceTex = makeWoodTexture('#d8a665', '#9c6b31', 1, 3);
  const spruceBump = makeWoodBump(1, 3);
  const impTex = loadTiledPhotoTexture('/textures/impregnated_wood.jpg', 3, 1);
  const oakTex = makeWoodTexture('#c29156', '#8a5d29', 2, 2);
  const parquetMaps = makeParquetMaps();
  const subfloorTex = makeSubfloorTexture();
  const concreteTex = loadTiledPhotoTexture('/textures/concrete.jpg', 4, 4);
  const concreteBump = makeConcreteBump();
  const gravelTex = makeGravelTexture();
  const insulTex = makeInsulationTexture();
  const claddingMaps = {
    // ExtrudeGeometry uses world-meter UVs (~9.6m x 4.2m), so 0.52 repeat/m gives crisp ~15 cm Norwegian vertical boards!
    color: loadTiledPhotoTexture('/textures/cladding.jpg', 0.52, 0.52),
    bump: makeCladdingBump(0.52, 0.52),
  };
  const roofMaps = {
    color: loadTiledPhotoTexture('/textures/rooftile.jpg', 5, 4),
    bump: makeRoofTileBump(),
  };
  const tileMaps = {
    color: loadTiledPhotoTexture('/textures/bathtile.jpg', 2, 2),
    bump: makeTileFloorBump(),
  };

  const bank: Omit<HouseMaterialBank, 'all'> = {
    soil: new THREE.MeshStandardMaterial({ color: '#4c3f34', roughness: 0.96, bumpMap: concreteBump, bumpScale: 0.015 }),
    geotextile: new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.9, side: THREE.DoubleSide }),
    gravel: new THREE.MeshStandardMaterial({ map: gravelTex, bumpMap: concreteBump, bumpScale: 0.03, roughness: 0.94 }),
    drainPipe: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.52, metalness: 0.08 }),
    epsFoam: new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.85 }),
    ringmurFront: new THREE.MeshStandardMaterial({ color: '#64748b', bumpMap: concreteBump, bumpScale: 0.01, roughness: 0.82 }),
    radonMembrane: new THREE.MeshStandardMaterial({
      color: '#0ea5e9',
      roughness: 0.25,
      metalness: 0.08,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
    }),
    radonPipe: new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.42 }),
    rebar: new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.85, roughness: 0.32, envMapIntensity: 1.4 }),
    pexRed: new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.28, metalness: 0.05 }),
    pexBlue: new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.28, metalness: 0.05 }),
    concrete: new THREE.MeshStandardMaterial({ map: concreteTex, bumpMap: concreteBump, bumpScale: 0.018, roughness: 0.84 }),
    svillMembran: new THREE.MeshStandardMaterial({ color: '#1e242d', roughness: 0.72 }),
    impregnatedWood: new THREE.MeshStandardMaterial({ map: impTex, bumpMap: spruceBump, bumpScale: 0.012, roughness: 0.8 }),
    spruceWood: new THREE.MeshStandardMaterial({ map: spruceTex, bumpMap: spruceBump, bumpScale: 0.012, roughness: 0.76 }),
    trussWood: new THREE.MeshStandardMaterial({ map: spruceTex, bumpMap: spruceBump, bumpScale: 0.01, color: '#e8bc7d', roughness: 0.74 }),
    subfloorWood: new THREE.MeshStandardMaterial({ map: subfloorTex, bumpMap: concreteBump, bumpScale: 0.008, roughness: 0.8 }),
    steelBeam: new THREE.MeshStandardMaterial({ color: '#991b1b', metalness: 0.62, roughness: 0.36, envMapIntensity: 1.3 }),
    galvanizedSteel: new THREE.MeshStandardMaterial({ color: '#d1d8e0', metalness: 0.88, roughness: 0.24, envMapIntensity: 1.5 }),
    boltSteel: new THREE.MeshStandardMaterial({ color: '#eef2f6', metalness: 0.94, roughness: 0.16, envMapIntensity: 1.7 }),
    brass: new THREE.MeshStandardMaterial({ color: '#d4a63a', metalness: 0.9, roughness: 0.22, envMapIntensity: 1.65 }),
    underlayment: new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.7,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    }),
    roofTile: new THREE.MeshStandardMaterial({
      map: roofMaps.color,
      bumpMap: roofMaps.bump,
      bumpScale: 0.035,
      roughness: 0.56,
      metalness: 0.06,
    }),
    roofMetal: new THREE.MeshStandardMaterial({ color: '#1e242b', metalness: 0.78, roughness: 0.28, envMapIntensity: 1.4 }),
    windBarrier: new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.82 }),
    tapeGreen: new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.35 }),
    cladding: new THREE.MeshStandardMaterial({
      map: claddingMaps.color,
      bumpMap: claddingMaps.bump,
      bumpScale: 0.022,
      roughness: 0.72,
    }),
    trimWhite: new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 }),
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
    doorWood: new THREE.MeshStandardMaterial({ color: '#283546', roughness: 0.46 }),
    insulation: new THREE.MeshStandardMaterial({ map: insulTex, bumpMap: concreteBump, bumpScale: 0.015, roughness: 0.95 }),
    vaporBarrier: new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.36,
      roughness: 0.18,
      side: THREE.DoubleSide,
    }),
    spiroDuct: new THREE.MeshStandardMaterial({ color: '#d1d8e0', metalness: 0.88, roughness: 0.22, envMapIntensity: 1.5 }),
    ventSupply: new THREE.MeshStandardMaterial({ color: '#0ea5e9', metalness: 0.55, roughness: 0.3, envMapIntensity: 1.2 }),
    ventExhaust: new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.55, roughness: 0.3, envMapIntensity: 1.2 }),
    electricConduit: new THREE.MeshStandardMaterial({ color: '#a855f7', roughness: 0.42 }),
    wetroomMembrane: new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.28, metalness: 0.06, envMapIntensity: 1.2, side: THREE.DoubleSide }),
    wetroomTile: new THREE.MeshStandardMaterial({
      map: tileMaps.color,
      bumpMap: tileMaps.bump,
      bumpScale: 0.018,
      roughness: 0.24,
      metalness: 0.06,
      envMapIntensity: 1.35,
    }),
    drywall: new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.88 }),
    parquet: new THREE.MeshStandardMaterial({
      map: parquetMaps.color,
      bumpMap: parquetMaps.bump,
      bumpScale: 0.012,
      roughness: 0.38,
      envMapIntensity: 1.15,
    }),
    chimney: new THREE.MeshStandardMaterial({ color: '#475569', bumpMap: concreteBump, bumpScale: 0.015, roughness: 0.85 }),
    stoveIron: new THREE.MeshStandardMaterial({ color: '#181c22', metalness: 0.72, roughness: 0.38, envMapIntensity: 1.3 }),
    fireGlow: new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 1.7 }),
    oakStair: new THREE.MeshStandardMaterial({ map: oakTex, bumpMap: spruceBump, bumpScale: 0.008, roughness: 0.46 }),
    sofaFabric: new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.92 }),
    rugFabric: new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.96 }),
    plantLeaf: new THREE.MeshStandardMaterial({ color: '#3f704d', roughness: 0.85 }),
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
    blowerDoorRed: new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.55 }),
    backfillGravel: new THREE.MeshStandardMaterial({ color: '#878d96', roughness: 0.94 }),
    backfillGrass: new THREE.MeshStandardMaterial({ color: '#58744e', roughness: 0.95 }),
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
    if (std.map && !cachedTextures.has(std.map) && !disposedTex.has(std.map)) {
      std.map.dispose();
      disposedTex.add(std.map);
    }
    if (std.bumpMap && !cachedTextures.has(std.bumpMap) && !disposedTex.has(std.bumpMap)) {
      std.bumpMap.dispose();
      disposedTex.add(std.bumpMap);
    }
    mat.dispose();
  }
}
