import React, { useMemo } from 'react';
import * as THREE from 'three';

/**
 * Stylized-realistic Norwegian Spruce Tree (Grantre) with layered conical foliage tiers.
 */
const NordicSpruceTree: React.FC<{ position: [number, number, number]; scale?: number }> = ({
  position,
  scale = 1,
}) => (
  <group position={position} scale={[scale, scale, scale]}>
    {/* Bark trunk */}
    <mesh position={[0, 1.0, 0]} castShadow>
      <cylinderGeometry args={[0.1, 0.16, 2.0, 8]} />
      <meshStandardMaterial color="#4a3525" roughness={0.95} />
    </mesh>
    {/* 4 layered dark Nordic pine foliage cones */}
    <mesh position={[0, 2.2, 0]} castShadow receiveShadow>
      <coneGeometry args={[1.35, 2.0, 9]} />
      <meshStandardMaterial color="#254233" roughness={0.9} />
    </mesh>
    <mesh position={[0, 3.3, 0]} castShadow>
      <coneGeometry args={[1.08, 1.8, 9]} />
      <meshStandardMaterial color="#2d4f3d" roughness={0.88} />
    </mesh>
    <mesh position={[0, 4.3, 0]} castShadow>
      <coneGeometry args={[0.78, 1.5, 9]} />
      <meshStandardMaterial color="#345c47" roughness={0.86} />
    </mesh>
    <mesh position={[0, 5.15, 0]} castShadow>
      <coneGeometry args={[0.45, 1.1, 9]} />
      <meshStandardMaterial color="#3d6b53" roughness={0.85} />
    </mesh>
  </group>
);

export const NordicSiteEnvironment: React.FC<{ daylight: boolean }> = ({ daylight }) => {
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

  // Subtle Nordic grass canvas texture generated once
  const grassTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#4e6b47';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2400; i++) {
      const x = (i * 71) % 256;
      const y = (i * 139) % 256;
      const g = 92 + ((i * 23) % 38);
      ctx.fillStyle = `rgb(${Math.floor(g * 0.72)},${g},${Math.floor(g * 0.62)})`;
      ctx.fillRect(x, y, 2, 3);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(16, 16);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);

  if (!daylight) return null;

  return (
    <group name="nordic-building-lot">
      {/* Lush Nordic Meadow Ground Plane surrounding the excavated plot */}
      <mesh position={[0, -0.92, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[52, 48]} />
        <meshStandardMaterial map={grassTex} roughness={0.94} />
      </mesh>

      {/* Compacted Crushed-Gravel Construction Pad & Driveway leading to +Z entrance */}
      <mesh position={[0, -0.89, 1.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[15.5, 14.5]} />
        <meshStandardMaterial color="#878d96" roughness={0.95} />
      </mesh>
      <mesh position={[-1.2, -0.885, 12.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[4.2, 11.0]} />
        <meshStandardMaterial color="#8f959e" roughness={0.95} />
      </mesh>

      {/* Orange/White Construction Site Boundary Stakes (Salingsbukker / Tomtegrense) */}
      {[
        [-7.4, -5.8],
        [7.4, -5.8],
        [-7.4, 8.1],
        [7.4, 8.1],
      ].map(([sx, sz], idx) => (
        <group key={idx} position={[sx, -0.5, sz]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.025, 0.025, 0.9, 8]} />
            <meshStandardMaterial color="#f97316" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.35, 0]}>
            <cylinderGeometry args={[0.027, 0.027, 0.14, 8]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.4} />
          </mesh>
        </group>
      ))}

      {/* Perimeter Nordic Spruce Trees */}
      {trees.map((tr, idx) => (
        <NordicSpruceTree key={idx} position={tr.pos} scale={tr.s} />
      ))}
    </group>
  );
};
