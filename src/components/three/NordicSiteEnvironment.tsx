import React, { Suspense, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

// Shared module-level GPU geometries & materials for Nordic site environment
// (Replaces ~96 duplicate inline materials & ~80 duplicate BufferGeometries!)
const ENV_GEOMS = {
  spruceTrunk: new THREE.CylinderGeometry(0.1, 0.16, 2.0, 8),
  spruceCone1: new THREE.ConeGeometry(1.35, 2.0, 9),
  spruceCone2: new THREE.ConeGeometry(1.08, 1.8, 9),
  spruceCone3: new THREE.ConeGeometry(0.78, 1.5, 9),
  spruceCone4: new THREE.ConeGeometry(0.45, 1.1, 9),
  birchTrunk: new THREE.CylinderGeometry(0.065, 0.105, 3.3, 8),
  birchBand: new THREE.CylinderGeometry(0.088, 0.092, 0.09, 8),
  birchCrown1: new THREE.DodecahedronGeometry(1.05, 1),
  birchCrown2: new THREE.DodecahedronGeometry(0.74, 1),
  boulder: new THREE.DodecahedronGeometry(1, 1),
  cloudPuffLg: new THREE.DodecahedronGeometry(2.2, 1),
  cloudPuffSm: new THREE.DodecahedronGeometry(1.55, 1),
  stakePost: new THREE.CylinderGeometry(0.025, 0.025, 0.9, 8),
  stakeBand: new THREE.CylinderGeometry(0.027, 0.027, 0.14, 8),
  curbBlock: new THREE.BoxGeometry(0.14, 0.14, 0.92),
  shrub: new THREE.DodecahedronGeometry(0.55, 1),
};

function makeSiteRand(seedInit: number): () => number {
  let s = seedInit;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeSiteCanvasTex(
  size: number,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  draw(ctx, size, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

const SITE_TEX = {
  grass: makeSiteCanvasTex(512, 16, 16, true, (ctx, w, h) => {
    const rand = makeSiteRand(3907);
    ctx.fillStyle = '#4e6b47';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 80; i++) {
      const g = Math.floor(84 + rand() * 38);
      ctx.fillStyle = `rgba(${Math.floor(g * 0.72)},${g},${Math.floor(g * 0.58)},0.22)`;
      ctx.beginPath();
      ctx.arc(rand() * w, rand() * h, 18 + rand() * 48, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 5200; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const g = Math.floor(82 + rand() * 56);
      ctx.strokeStyle = `rgb(${Math.floor(g * 0.72)},${g},${Math.floor(g * 0.58)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 4, y - 3 - rand() * 5);
      ctx.stroke();
    }
  }),
  gravel: makeSiteCanvasTex(512, 10, 10, true, (ctx, w, h) => {
    const rand = makeSiteRand(5113);
    ctx.fillStyle = '#858b94';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 5800; i++) {
      const v = Math.floor(96 + rand() * 72);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.beginPath();
      ctx.ellipse(rand() * w, rand() * h, 1.8 + rand() * 4.2, 1.4 + rand() * 3.2, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }),
  gravelBump: makeSiteCanvasTex(256, 10, 10, false, (ctx, w, h) => {
    const rand = makeSiteRand(5113);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 3200; i++) {
      const v = Math.floor(60 + rand() * 135);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 2.5, 2 + rand() * 2.5);
    }
  }),
  granite: makeSiteCanvasTex(256, 3, 3, true, (ctx, w, h) => {
    const rand = makeSiteRand(8123);
    ctx.fillStyle = '#6f7784';
    ctx.fillRect(0, 0, w, h);
    // Authentic speckled Norwegian granite (quartz, feldspar, mica flecks)
    for (let i = 0; i < 3800; i++) {
      const pick = i % 3;
      const v = pick === 0 ? Math.floor(155 + rand() * 55) : pick === 1 ? Math.floor(62 + rand() * 40) : Math.floor(105 + rand() * 35);
      ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
      ctx.fillRect(rand() * w, rand() * h, 1.8 + rand() * 2.5, 1.8 + rand() * 2.5);
    }
  }),
  bark: makeSiteCanvasTex(256, 2, 3, true, (ctx, w, h) => {
    const rand = makeSiteRand(2399);
    ctx.fillStyle = '#4a3525';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = Math.floor(46 + rand() * 46);
      ctx.fillStyle = `rgb(${r},${Math.floor(r * 0.72)},${Math.floor(r * 0.5)})`;
      ctx.fillRect(x, y, 2 + rand() * 4, 14 + rand() * 34);
    }
  }),
};

const ENV_MATS = {
  grass: new THREE.MeshStandardMaterial({ map: SITE_TEX.grass, bumpMap: SITE_TEX.gravelBump, bumpScale: 0.015, roughness: 0.94 }),
  bark: new THREE.MeshStandardMaterial({ map: SITE_TEX.bark, bumpMap: SITE_TEX.gravelBump, bumpScale: 0.02, roughness: 0.95 }),
  pine1: new THREE.MeshStandardMaterial({ color: '#254233', roughness: 0.9 }),
  pine2: new THREE.MeshStandardMaterial({ color: '#2d4f3d', roughness: 0.88 }),
  pine3: new THREE.MeshStandardMaterial({ color: '#345c47', roughness: 0.86 }),
  pine4: new THREE.MeshStandardMaterial({ color: '#3d6b53', roughness: 0.85 }),
  birchBark: new THREE.MeshStandardMaterial({ color: '#e7e5e4', bumpMap: SITE_TEX.gravelBump, bumpScale: 0.01, roughness: 0.85 }),
  birchBand: new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.9 }),
  birchLeaf1: new THREE.MeshStandardMaterial({ color: '#5c8a47', roughness: 0.88 }),
  birchLeaf2: new THREE.MeshStandardMaterial({ color: '#689952', roughness: 0.88 }),
  birchLeaf3: new THREE.MeshStandardMaterial({ color: '#4f7a3c', roughness: 0.88 }),
  granite: new THREE.MeshStandardMaterial({ map: SITE_TEX.granite, bumpMap: SITE_TEX.gravelBump, bumpScale: 0.028, roughness: 0.9, metalness: 0.06 }),
  curbGranite: new THREE.MeshStandardMaterial({ map: SITE_TEX.granite, color: '#cbd5e1', bumpMap: SITE_TEX.gravelBump, bumpScale: 0.018, roughness: 0.86, metalness: 0.08 }),
  gravelPad: new THREE.MeshStandardMaterial({ map: SITE_TEX.gravel, bumpMap: SITE_TEX.gravelBump, bumpScale: 0.028, roughness: 0.95 }),
  driveway: new THREE.MeshStandardMaterial({ map: SITE_TEX.gravel, color: '#d6dce4', bumpMap: SITE_TEX.gravelBump, bumpScale: 0.024, roughness: 0.94 }),
  stakeOrange: new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.5 }),
  stakeWhite: new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 }),
  hill: new THREE.MeshStandardMaterial({ color: '#6b8577', roughness: 0.98 }),
  cloud: new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.95, transparent: true, opacity: 0.82 }),
};

const NordicSpruceFallback: React.FC<{ position: [number, number, number]; scale?: number }> = ({
  position,
  scale = 1,
}) => (
  <group position={position} scale={[scale, scale, scale]}>
    <mesh position={[0, 1.0, 0]} geometry={ENV_GEOMS.spruceTrunk} material={ENV_MATS.bark} castShadow />
    <mesh position={[0, 2.2, 0]} geometry={ENV_GEOMS.spruceCone1} material={ENV_MATS.pine1} castShadow receiveShadow />
    <mesh position={[0, 3.3, 0]} geometry={ENV_GEOMS.spruceCone2} material={ENV_MATS.pine2} castShadow />
    <mesh position={[0, 4.3, 0]} geometry={ENV_GEOMS.spruceCone3} material={ENV_MATS.pine3} castShadow />
    <mesh position={[0, 5.15, 0]} geometry={ENV_GEOMS.spruceCone4} material={ENV_MATS.pine4} castShadow />
  </group>
);

const NordicBirchFallback: React.FC<{ position: [number, number, number]; scale?: number }> = ({
  position,
  scale = 1,
}) => (
  <group position={position} scale={[scale, scale, scale]}>
    <mesh position={[0, 1.65, 0]} geometry={ENV_GEOMS.birchTrunk} material={ENV_MATS.birchBark} castShadow />
    {[0.6, 1.3, 2.1, 2.7].map((by, i) => (
      <mesh key={i} position={[0, by, 0]} geometry={ENV_GEOMS.birchBand} material={ENV_MATS.birchBand} />
    ))}
    <mesh position={[0, 3.55, 0]} geometry={ENV_GEOMS.birchCrown1} material={ENV_MATS.birchLeaf1} castShadow />
    <mesh position={[0.55, 3.15, 0.35]} geometry={ENV_GEOMS.birchCrown2} material={ENV_MATS.birchLeaf2} castShadow />
    <mesh position={[-0.5, 3.25, -0.3]} geometry={ENV_GEOMS.birchCrown2} material={ENV_MATS.birchLeaf3} castShadow />
  </group>
);

const BlenderTreeMesh: React.FC<{
  url: string;
  position: [number, number, number];
  scale?: number;
  rotY?: number;
}> = ({ url, position, scale = 1, rotY = 0 }) => {
  const { scene } = useGLTF(url);
  const cloned = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    return c;
  }, [scene]);

  return (
    <group position={position} rotation={[0, rotY, 0]} scale={[scale, scale, scale]}>
      <primitive object={cloned} />
    </group>
  );
};

useGLTF.preload('/models/nordic_spruce.glb');
useGLTF.preload('/models/nordic_birch.glb');

const NordicSpruceTree: React.FC<{ position: [number, number, number]; scale?: number; rotY?: number }> = ({
  position,
  scale = 1,
  rotY = 0,
}) => (
  <Suspense fallback={<NordicSpruceFallback position={position} scale={scale} />}>
    <BlenderTreeMesh url="/models/nordic_spruce.glb" position={position} scale={scale} rotY={rotY} />
  </Suspense>
);

const NordicBirchTree: React.FC<{ position: [number, number, number]; scale?: number; rotY?: number }> = ({
  position,
  scale = 1,
  rotY = 0,
}) => (
  <Suspense fallback={<NordicBirchFallback position={position} scale={scale} />}>
    <BlenderTreeMesh url="/models/nordic_birch.glb" position={position} scale={scale} rotY={rotY} />
  </Suspense>
);

const GraniteBoulder: React.FC<{
  position: [number, number, number];
  scale: [number, number, number];
  rotY?: number;
}> = ({ position, scale, rotY = 0 }) => (
  <mesh
    position={position}
    scale={scale}
    rotation={[0.1, rotY, -0.05]}
    geometry={ENV_GEOMS.boulder}
    material={ENV_MATS.granite}
    castShadow
    receiveShadow
  />
);

const NordicClouds: React.FC = () => {
  const grpRef = useRef<THREE.Group | null>(null);
  const clouds = useMemo(
    () => [
      { pos: [-18, 17, -24] as [number, number, number], s: 1.5 },
      { pos: [14, 19, -28] as [number, number, number], s: 1.8 },
      { pos: [26, 16, -10] as [number, number, number], s: 1.3 },
      { pos: [-24, 18, 8] as [number, number, number], s: 1.4 },
    ],
    []
  );

  useFrame((_, rawDelta) => {
    if (grpRef.current) {
      grpRef.current.rotation.y += Math.min(rawDelta, 0.05) * 0.008;
    }
  });

  return (
    <group ref={grpRef} name="nordic-sky-clouds">
      {clouds.map((c, idx) => (
        <group key={idx} position={c.pos} scale={[c.s, c.s * 0.55, c.s]}>
          <mesh geometry={ENV_GEOMS.cloudPuffLg} material={ENV_MATS.cloud} />
          <mesh position={[1.8, -0.25, 0.3]} geometry={ENV_GEOMS.cloudPuffSm} material={ENV_MATS.cloud} />
          <mesh position={[-1.7, -0.3, -0.2]} geometry={ENV_GEOMS.cloudPuffSm} material={ENV_MATS.cloud} />
        </group>
      ))}
    </group>
  );
};

export const NordicSiteEnvironment: React.FC<{ daylight: boolean }> = React.memo(({ daylight }) => {
  const trees = useMemo(
    () =>
      [
        { pos: [-11.5, -0.82, -9.5], s: 1.15 },
        { pos: [-8.2, -0.82, -11.2], s: 0.92 },
        { pos: [-13.2, -0.82, -4.5], s: 1.05 },
        { pos: [-12.0, -0.82, 2.5], s: 0.88 },
        { pos: [-10.8, -0.82, 9.2], s: 1.1 },
        { pos: [11.2, -0.82, -10.0], s: 1.2 },
        { pos: [13.0, -0.82, -5.2], s: 0.95 },
        { pos: [12.4, -0.82, 4.0], s: 1.02 },
        { pos: [9.5, -0.82, -12.4], s: 0.85 },
        { pos: [2.5, -0.82, -13.0], s: 1.08 },
        { pos: [-3.2, -0.82, -12.6], s: 0.96 },
      ] as { pos: [number, number, number]; s: number }[],
    []
  );

  if (!daylight) return null;

  return (
    <group name="nordic-building-lot">
      {/* Lush Nordic Meadow Ground Plane surrounding the excavated plot (pooled textured material!) */}
      <mesh position={[0, -0.92, 0]} rotation={[-Math.PI / 2, 0, 0]} material={ENV_MATS.grass} receiveShadow>
        <circleGeometry args={[52, 48]} />
      </mesh>

      {/* Compacted Crushed-Gravel Construction Pad & Driveway + Granite Edge Curbs (Kantstein) */}
      <mesh position={[0, -0.89, 1.2]} rotation={[-Math.PI / 2, 0, 0]} material={ENV_MATS.gravelPad} receiveShadow>
        <planeGeometry args={[15.5, 14.5]} />
      </mesh>
      <mesh position={[-1.2, -0.885, 12.5]} rotation={[-Math.PI / 2, 0, 0]} material={ENV_MATS.driveway} receiveShadow>
        <planeGeometry args={[4.2, 11.0]} />
      </mesh>
      {/* Segmented Granite Driveway Edge Curb Blocks (Granitt kantstein med stein-skjøter) */}
      {[-3.35, 0.95].map((cx, sideIdx) =>
        Array.from({ length: 10 }, (_, bi) => (
          <mesh
            key={`curb-${sideIdx}-${bi}`}
            position={[cx, -0.83, 8.6 + bi * 0.96]}
            geometry={ENV_GEOMS.curbBlock}
            material={ENV_MATS.curbGranite}
            castShadow
            receiveShadow
          />
        ))
      )}

      {/* Orange/White Construction Site Boundary Stakes (Tomtegrense) */}
      {[
        [-7.4, -5.8],
        [7.4, -5.8],
        [-7.4, 8.1],
        [7.4, 8.1],
      ].map(([sx, sz], idx) => (
        <group key={idx} position={[sx, -0.5, sz]}>
          <mesh geometry={ENV_GEOMS.stakePost} material={ENV_MATS.stakeOrange} castShadow />
          <mesh position={[0, 0.35, 0]} geometry={ENV_GEOMS.stakeBand} material={ENV_MATS.stakeWhite} />
        </group>
      ))}

      {/* Perimeter Blender-sculpted Nordic Spruce & Silver Birch Trees + Granite Bedrock Outcrops */}
      {trees.map((tr, idx) => (
        <NordicSpruceTree key={idx} position={tr.pos} scale={tr.s} rotY={idx * 1.37} />
      ))}
      <NordicBirchTree position={[-9.8, -0.85, 5.4]} scale={1.08} rotY={0.4} />
      <NordicBirchTree position={[10.4, -0.85, 7.6]} scale={0.96} rotY={2.1} />
      <NordicBirchTree position={[12.8, -0.85, -4.8]} scale={1.12} rotY={4.2} />
      <GraniteBoulder position={[-9.6, -0.78, -2.4]} scale={[1.4, 0.65, 1.1]} rotY={0.4} />
      <GraniteBoulder position={[9.4, -0.82, 5.4]} scale={[1.1, 0.48, 0.9]} rotY={1.2} />
      <GraniteBoulder position={[7.8, -0.82, -8.2]} scale={[1.8, 0.72, 1.2]} rotY={2.1} />

      {/* Low Nordic Juniper & Bilberry Groundcover Shrubs (Einer & lyngbusker) nestled around boulders & trees */}
      {[
        { pos: [-8.4, -0.78, -1.8] as [number, number, number], s: [1.1, 0.52, 0.95] as [number, number, number], mat: ENV_MATS.pine2 },
        { pos: [-10.4, -0.78, 4.4] as [number, number, number], s: [0.95, 0.48, 1.05] as [number, number, number], mat: ENV_MATS.birchLeaf3 },
        { pos: [8.8, -0.78, 4.5] as [number, number, number], s: [1.2, 0.5, 0.9] as [number, number, number], mat: ENV_MATS.pine3 },
        { pos: [9.8, -0.78, 6.6] as [number, number, number], s: [0.9, 0.45, 0.95] as [number, number, number], mat: ENV_MATS.birchLeaf1 },
        { pos: [6.8, -0.78, -7.6] as [number, number, number], s: [1.15, 0.55, 1.0] as [number, number, number], mat: ENV_MATS.pine2 },
        { pos: [-8.6, -0.78, 8.6] as [number, number, number], s: [1.05, 0.46, 0.9] as [number, number, number], mat: ENV_MATS.pine4 },
      ].map((sh, si) => (
        <mesh
          key={`shrub-${si}`}
          position={sh.pos}
          scale={sh.s}
          geometry={ENV_GEOMS.shrub}
          material={sh.mat}
          castShadow
          receiveShadow
        />
      ))}

      {/* Distant Rolling Norwegian Forested Hills (Åskam) along Horizon */}
      <group name="distant-nordic-hills">
        {[
          { pos: [-26, -1.2, -34], scale: [18, 5.5, 10] },
          { pos: [2, -1.2, -38], scale: [24, 7.2, 12] },
          { pos: [30, -1.2, -32], scale: [20, 6.0, 11] },
          { pos: [-38, -1.2, -4], scale: [12, 5.0, 22] },
          { pos: [38, -1.2, -6], scale: [12, 5.4, 22] },
        ].map((h, i) => (
          <mesh
            key={`hill-${i}`}
            position={h.pos as [number, number, number]}
            scale={h.scale as [number, number, number]}
            geometry={ENV_GEOMS.boulder}
            material={ENV_MATS.hill}
          />
        ))}
      </group>

      {/* Soft Drifting Scandinavian Clouds */}
      <NordicClouds />
    </group>
  );
});
