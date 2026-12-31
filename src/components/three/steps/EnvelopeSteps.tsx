import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HouseMaterialBank } from '../materials';
import { LayerVisibility } from '../../../types/tek17';
import { StepGroup } from '../StepGroup';
import { BuildPieceSequence, WorkerBuiltElement } from '../BuildSequencePrimitives';
import { liveBuildSync } from '../constructionSync';
import {
  STEP9_COUNTER_BATTENS,
  STEP9_MONELEKTER,
  STEP9_TAKLEKTER,
  STEP10_HORIZ_SPIKERLEKTER,
  STEP10_VERTICAL_SLOYFER,
  type FacadeWallId,
} from '../../../data/tracks/envelopeWoodTracks';

// Shared module-level GPU geometries for repeated roof/facade battens, gutter hooks, ladder rungs & window hardware
const SHARED_ENVELOPE_GEOMS = {
  gutterHook: new THREE.BoxGeometry(0.022, 0.09, 0.13),
  gutterSection: new THREE.CylinderGeometry(0.065, 0.065, 3.57, 12, 1, false, 0, Math.PI),
  gutterJoint: new THREE.CylinderGeometry(0.068, 0.068, 0.055, 12, 1, false, 0, Math.PI),
  ladderRung: new THREE.BoxGeometry(0.42, 0.022, 0.025),
  singleRoofTile: new THREE.BoxGeometry(0.514, 0.036, 0.395),
  ridgeCapTile: new THREE.CylinderGeometry(0.168, 0.174, 0.42, 12, 1, false, -Math.PI / 2, Math.PI),
  snowBracket: new THREE.BoxGeometry(0.025, 0.22, 0.06),
  downspoutClamp: new THREE.BoxGeometry(0.105, 0.032, 0.095),
  winShim: new THREE.BoxGeometry(0.075, 0.016, 0.12),
  winFrameScrew: new THREE.CylinderGeometry(0.008, 0.008, 0.09, 8),
  winHinge: new THREE.CylinderGeometry(0.007, 0.007, 0.068, 8),
  winHandle: new THREE.BoxGeometry(0.018, 0.095, 0.024),
  sillEndUpstand: new THREE.BoxGeometry(0.012, 0.036, 0.172),
  doorEndUpstand: new THREE.BoxGeometry(0.012, 0.032, 0.095),
  gableVentLouver: new THREE.BoxGeometry(0.014, 0.016, 0.2),
  wbSeamTapeFront: new THREE.BoxGeometry(0.06, 4.1, 0.004),
  wbSeamTapeSide: new THREE.BoxGeometry(0.004, 4.1, 0.06),
  lektemalBar: new THREE.BoxGeometry(0.044, 0.028, 0.41),
  lektemalCleat: new THREE.BoxGeometry(0.056, 0.042, 0.036),
  unitBox: new THREE.BoxGeometry(1, 1, 1),
  gableBoardCap: (() => {
    const s = new THREE.Shape();
    s.moveTo(-0.5, 0);
    s.lineTo(0.5, 0);
    s.lineTo(0.5, 1);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
    g.translate(0, 0, -0.5);
    return g;
  })(),
};
const LADDER_RUNG_INDICES = Array.from({ length: 12 }, (_, i) => i);

const ROOF_TILE_COLS = 20;

const UNDERLAYMENT_ROLL_MATS = {
  fabric: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85, metalness: 0.05 }),
  core: new THREE.MeshStandardMaterial({ color: '#8b6843', roughness: 0.9 }),
};

/**
 * Unrolls the 3 overlapping courses of breathable roof underlayment (diffusjonsåpent undertak)
 * smoothly from left (-roofLengthX/2) to right (+roofLengthX/2), eaves to ridge, on both slopes
 * with a shrinking, rotating 3D membrane roll at the leading edge — zero instant full-length drops!
 */
const RealisticRoofUnderlaymentUnroll: React.FC<{
  rafterLen: number;
  roofLengthX: number;
  pitchRad: number;
  ridgeY: number;
  start: number;
  end: number;
  active: boolean;
  material: THREE.Material;
}> = ({ rafterLen, roofLengthX, pitchRad, ridgeY, start, end, active, material }) => {
  const courses = useMemo(
    () => [
      { dStart: 3.34, dEnd: rafterLen, nOff: 0.109 },
      { dStart: 1.54, dEnd: 3.46, nOff: 0.111 },
      { dStart: 0, dEnd: 1.66, nOff: 0.113 },
    ],
    [rafterLen]
  );

  const stripRefs = useRef<(THREE.Mesh | null)[]>([]);
  const rollRefs = useRef<(THREE.Group | null)[]>([]);
  const wasActiveRef = useRef(true);
  const lastProgressRef = useRef(-1);

  useFrame(() => {
    if (!active) {
      if (wasActiveRef.current) {
        stripRefs.current.forEach((m) => {
          if (!m) return;
          m.visible = true;
          m.scale.x = 1;
          m.position.x = 0;
        });
        rollRefs.current.forEach((r) => {
          if (r) r.visible = false;
        });
        wasActiveRef.current = false;
        lastProgressRef.current = -1;
      }
      return;
    }

    wasActiveRef.current = true;
    const p = liveBuildSync.stepProgress;
    if (p === lastProgressRef.current) return;
    lastProgressRef.current = p;

    const uGlobal = THREE.MathUtils.clamp((p - start) / Math.max(0.001, end - start), 0, 1);
    const numCourses = courses.length;

    ([1, -1] as const).forEach((side, sideIdx) => {
      let activeCourseIdx = -1;
      let activeCourseU = 0;

      courses.forEach((course, ci) => {
        const mesh = stripRefs.current[sideIdx * numCourses + ci];
        if (!mesh) return;
        const cStart = ci / numCourses;
        const cEnd = (ci + 1) / numCourses;
        const u = THREE.MathUtils.clamp((uGlobal - cStart) / (cEnd - cStart), 0, 1);
        if (u <= 0.001) {
          mesh.visible = false;
        } else {
          mesh.visible = true;
          mesh.scale.x = u;
          // Anchor left edge at -roofLengthX / 2 so it unrolls cleanly left -> right
          mesh.position.x = -roofLengthX / 2 + (roofLengthX * u) / 2;
        }
        if (u > 0.001 && u < 0.999) {
          activeCourseIdx = ci;
          activeCourseU = u;
        }
      });

      const roll = rollRefs.current[sideIdx];
      if (!roll) return;
      if (activeCourseIdx >= 0) {
        const course = courses[activeCourseIdx];
        const cLen = course.dEnd - course.dStart;
        const midD = (course.dStart + course.dEnd) / 2;
        const radius = 0.045 + (1 - activeCourseU) * 0.075;
        const nOff = course.nOff + radius + 0.006;
        const leadX = -roofLengthX / 2 + roofLengthX * activeCourseU;
        const rz = side * (midD * Math.cos(pitchRad) + Math.sin(pitchRad) * nOff);
        const ry = ridgeY - midD * Math.sin(pitchRad) + Math.cos(pitchRad) * nOff;
        roll.visible = true;
        roll.position.set(leadX, ry, rz);
        roll.rotation.set(side * pitchRad, 0, -activeCourseU * Math.PI * 10);
        // Scale roll radius as fabric unwinds, keep length along slope = cLen
        roll.scale.set(radius / 0.12, radius / 0.12, cLen);
      } else {
        roll.visible = false;
      }
    });
  });

  return (
    <group name="roof-underlayment-unroll">
      {([1, -1] as const).map((side, sideIdx) => (
        <group key={`ut-side-${side}`}>
          {courses.map((course, ci) => {
            const cLen = course.dEnd - course.dStart;
            const midD = (course.dStart + course.dEnd) / 2;
            const cz = side * (midD * Math.cos(pitchRad) + Math.sin(pitchRad) * course.nOff);
            const cy = ridgeY - midD * Math.sin(pitchRad) + Math.cos(pitchRad) * course.nOff;
            return (
              <mesh
                key={`ut-${side}-${ci}`}
                ref={(el) => {
                  stripRefs.current[sideIdx * courses.length + ci] = el;
                }}
                position={[0, cy, cz]}
                rotation={[side * pitchRad, 0, 0]}
                material={material}
                visible={!active}
                receiveShadow
              >
                <boxGeometry args={[roofLengthX, 0.008, cLen]} />
              </mesh>
            );
          })}
          {/* Rotating 3D membrane roll cylinder (axis along Z = slope width) */}
          <group
            ref={(el) => {
              rollRefs.current[sideIdx] = el;
            }}
            visible={false}
          >
            <mesh rotation={[Math.PI / 2, 0, 0]} material={UNDERLAYMENT_ROLL_MATS.fabric} castShadow>
              <cylinderGeometry args={[0.12, 0.12, 1, 14]} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]} material={UNDERLAYMENT_ROLL_MATS.core}>
              <cylinderGeometry args={[0.036, 0.036, 1.03, 10]} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
};

interface WallOpening2D {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}

interface SubRect2D {
  cx: number;
  cy: number;
  w: number;
  h: number;
}

/**
 * Splits a single 1200 mm GU-X wind-barrier panel [px1, px2] x [py1, py2] into clean solid sub-rectangles
 * around any intersecting window/door openings (zero CSG/earcut artifacts!).
 */
function slicePanelAroundOpenings(
  px1: number,
  px2: number,
  py1: number,
  py2: number,
  openings: WallOpening2D[]
): SubRect2D[] {
  const xs = [px1, px2];
  for (const op of openings) {
    if (op.x2 <= px1 + 0.002 || op.x1 >= px2 - 0.002 || op.y2 <= py1 + 0.002 || op.y1 >= py2 - 0.002) continue;
    if (op.x1 > px1 + 0.002 && op.x1 < px2 - 0.002) xs.push(op.x1);
    if (op.x2 > px1 + 0.002 && op.x2 < px2 - 0.002) xs.push(op.x2);
  }
  xs.sort((a, b) => a - b);
  const uniqXs: number[] = [];
  for (const x of xs) {
    if (uniqXs.length === 0 || x - uniqXs[uniqXs.length - 1] > 0.004) uniqXs.push(x);
  }

  const out: SubRect2D[] = [];
  for (let i = 0; i < uniqXs.length - 1; i++) {
    const xa = uniqXs[i];
    const xb = uniqXs[i + 1];
    const midX = (xa + xb) / 2;
    let ySpans: [number, number][] = [[py1, py2]];
    for (const op of openings) {
      if (midX <= op.x1 || midX >= op.x2) continue;
      const next: [number, number][] = [];
      for (const [ya, yb] of ySpans) {
        if (op.y2 <= ya + 0.002 || op.y1 >= yb - 0.002) {
          next.push([ya, yb]);
        } else {
          if (op.y1 > ya + 0.004) next.push([ya, op.y1]);
          if (op.y2 < yb - 0.004) next.push([op.y2, yb]);
        }
      }
      ySpans = next;
    }
    for (const [ya, yb] of ySpans) {
      if (xb - xa > 0.005 && yb - ya > 0.005) {
        out.push({ cx: (xa + xb) / 2, cy: (ya + yb) / 2, w: xb - xa, h: yb - ya });
      }
    }
  }
  return out;
}

/**
 * Builds a sloped upper-gable GU-X panel for [z1, z2] from yBottom = 2.54 up to roof line 6.84 - |z|*tan(34°),
 * cleanly avoiding the 2nd-floor escape window opening (z ∈ [-0.56, 0.56], y ∈ [3.48, 4.70]).
 */
function buildGableUpperPanelGeoms(z1: number, z2: number, pitchRad: number): THREE.ExtrudeGeometry[] {
  const yBot = 2.54;
  const roofAt = (z: number) => 6.84 - Math.abs(z) * Math.tan(pitchRad);
  const makeTrap = (za: number, zb: number, ya: number, yTopOverride?: number) => {
    const s = new THREE.Shape();
    const ta = yTopOverride ?? roofAt(za);
    const tb = yTopOverride ?? roofAt(zb);
    s.moveTo(za, ya);
    s.lineTo(zb, ya);
    if (za < 0 && zb > 0 && yTopOverride === undefined) {
      s.lineTo(zb, tb);
      s.lineTo(0, roofAt(0));
      s.lineTo(za, ta);
    } else {
      s.lineTo(zb, tb);
      s.lineTo(za, ta);
    }
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false });
  };

  // Split around escape window z ∈ [-0.56, +0.56], y ∈ [3.48, 4.70]
  const zs = [z1, z2];
  if (-0.56 > z1 + 0.005 && -0.56 < z2 - 0.005) zs.push(-0.56);
  if (0.56 > z1 + 0.005 && 0.56 < z2 - 0.005) zs.push(0.56);
  zs.sort((a, b) => a - b);

  const geoms: THREE.ExtrudeGeometry[] = [];
  for (let i = 0; i < zs.length - 1; i++) {
    const za = zs[i];
    const zb = zs[i + 1];
    if (zb - za < 0.01) continue;
    const mid = (za + zb) / 2;
    if (mid > -0.56 && mid < 0.56) {
      geoms.push(makeTrap(za, zb, yBot, 3.48));
      geoms.push(makeTrap(za, zb, 4.7));
    } else {
      geoms.push(makeTrap(za, zb, yBot));
    }
  }
  return geoms;
}

/**
 * Single-draw-call InstancedMesh laying 600 individual Norwegian concrete roof tiles (15 courses × 20 cols × 2 slopes)
 * strictly ONE-BY-ONE from right-to-left, eaves-to-ridge, with realistic hooking tilt as Lars (South) & Eirik (North) place each tile!
 */
const TileByTileRoof: React.FC<{
  battenOffsets: number[];
  roofLengthX: number;
  pitchRad: number;
  ridgeY: number;
  start: number;
  end: number;
  active: boolean;
  material: THREE.Material;
}> = ({ battenOffsets, roofLengthX, pitchRad, ridgeY, start, end, active, material }) => {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const wasActiveRef = useRef(true);
  const lastProgressRef = useRef(-1);

  const rows = battenOffsets.length;
  const perSide = rows * ROOF_TILE_COLS;
  const totalInstances = perSide * 2;
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colStep = roofLengthX / ROOF_TILE_COLS;
  const startX = roofLengthX / 2 - colStep / 2;

  const writeAllSeated = () => {
    const inst = meshRef.current;
    if (!inst) return;
    let id = 0;
    for (let sIdx = 0; sIdx < 2; sIdx++) {
      const side = sIdx === 0 ? 1 : -1;
      for (let r = 0; r < rows; r++) {
        const dist = battenOffsets[r];
        const z = side * (dist * Math.cos(pitchRad) + Math.sin(pitchRad) * 0.218);
        const y = ridgeY - dist * Math.sin(pitchRad) + Math.cos(pitchRad) * 0.218;
        for (let c = 0; c < ROOF_TILE_COLS; c++) {
          const x = startX - c * colStep;
          dummy.position.set(x, y, z);
          dummy.rotation.set(side * (pitchRad - 0.055), 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          inst.setMatrixAt(id++, dummy.matrix);
        }
      }
    }
    inst.instanceMatrix.needsUpdate = true;
  };

  useEffect(() => {
    writeAllSeated();
  }, [battenOffsets, roofLengthX, pitchRad, ridgeY]);

  useFrame(() => {
    const inst = meshRef.current;
    if (!inst) return;

    if (!active) {
      if (wasActiveRef.current) {
        writeAllSeated();
        wasActiveRef.current = false;
        lastProgressRef.current = -1;
      }
      return;
    }

    wasActiveRef.current = true;
    const p = liveBuildSync.stepProgress;
    if (p === lastProgressRef.current) return;
    lastProgressRef.current = p;

    const uGlobal = THREE.MathUtils.clamp((p - start) / Math.max(0.001, end - start), 0, 1);
    const exactTile = uGlobal * perSide;
    const activeIdx = Math.floor(exactTile);
    const activeFrac = exactTile - activeIdx;
    const ease = 1 - Math.pow(1 - activeFrac, 3);

    let id = 0;
    for (let sIdx = 0; sIdx < 2; sIdx++) {
      const side = sIdx === 0 ? 1 : -1;
      const nY = Math.cos(pitchRad);
      const nZ = side * Math.sin(pitchRad);
      for (let r = 0; r < rows; r++) {
        const dist = battenOffsets[r];
        const baseZ = side * (dist * Math.cos(pitchRad) + Math.sin(pitchRad) * 0.218);
        const baseY = ridgeY - dist * Math.sin(pitchRad) + Math.cos(pitchRad) * 0.218;
        for (let c = 0; c < ROOF_TILE_COLS; c++) {
          const tileOrd = r * ROOF_TILE_COLS + c;
          if (tileOrd < activeIdx || uGlobal >= 1) {
            const x = startX - c * colStep;
            dummy.position.set(x, baseY, baseZ);
            dummy.rotation.set(side * (pitchRad - 0.055), 0, 0);
            dummy.scale.set(1, 1, 1);
          } else if (tileOrd === activeIdx && p > start) {
            // Active tile being hooked over the 36×48 batten by the roofer!
            const x = startX - c * colStep;
            const lift = (1 - ease) * 0.24;
            const hookTilt = (1 - ease) * 0.22 * side;
            dummy.position.set(x, baseY + nY * lift, baseZ + nZ * lift);
            dummy.rotation.set(side * (pitchRad - 0.055) - hookTilt, 0, 0);
            dummy.scale.set(1, 1, 1);
          } else {
            dummy.position.set(0, -50, 0);
            dummy.scale.set(0, 0, 0);
          }
          dummy.updateMatrix();
          inst.setMatrixAt(id++, dummy.matrix);
        }
      }
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[SHARED_ENVELOPE_GEOMS.singleRoofTile, material, totalInstances]}
      castShadow
      receiveShadow
      frustumCulled={false}
    />
  );
};

interface CladdingBodyPiece {
  boardIndex: number;
  cx: number;
  cy: number;
  w: number;
  h: number;
}

interface CladdingCapPiece {
  boardIndex: number;
  cx: number;
  yBase: number;
  w: number;
  h: number;
  dir: 1 | -1;
}

/**
 * Single-draw-call InstancedMesh (plus 1 draw call for 34° beveled gable top caps) nailing
 * vertical 19×148 mm Norwegian cladding boards (Byggforsk 542.101) strictly BOARD-BY-BOARD,
 * cleanly trimmed around all window/door openings and miter-cut to the 34° gable roofline.
 */
const BoardByBoardCladding: React.FC<{
  axis: 'x' | 'z';
  planePos: number;
  normalSign: 1 | -1;
  span: number;
  yMin: number;
  yMax: number;
  gablePeakY?: number;
  pitchRad?: number;
  openings: WallOpening2D[];
  cc?: number;
  boardWidth?: number;
  boardThickness?: number;
  start: number;
  end: number;
  active: boolean;
  material: THREE.Material;
}> = ({
  axis,
  planePos,
  normalSign,
  span,
  yMin,
  yMax,
  gablePeakY,
  pitchRad = (34 * Math.PI) / 180,
  openings,
  cc = 0.16,
  boardWidth = 0.152,
  boardThickness = 0.022,
  start,
  end,
  active,
  material,
}) => {
  const bodyRef = useRef<THREE.InstancedMesh | null>(null);
  const capRef = useRef<THREE.InstancedMesh | null>(null);
  const wasActiveRef = useRef(true);
  const lastProgressRef = useRef(-1);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const { bodies, caps, totalBoards } = useMemo(() => {
    const count = Math.max(1, Math.round(span / cc));
    const stepU = span / count;
    const gap = Math.max(0.004, stepU - boardWidth);
    const startU = -span / 2;
    const tanPitch = Math.tan(pitchRad);
    const roofAt = (u: number) => (gablePeakY !== undefined ? gablePeakY - Math.abs(u) * tanPitch : yMax);

    const bodyList: CladdingBodyPiece[] = [];
    const capList: CladdingCapPiece[] = [];

    for (let i = 0; i < count; i++) {
      const u1 = startU + i * stepU + gap / 2;
      const u2 = startU + (i + 1) * stepU - gap / 2;
      if (u2 - u1 <= 0.004) continue;

      if (gablePeakY === undefined) {
        const rects = slicePanelAroundOpenings(u1, u2, yMin, yMax, openings);
        for (const r of rects) {
          bodyList.push({ boardIndex: i, cx: r.cx, cy: r.cy, w: r.w, h: r.h });
        }
      } else {
        // Split peak board straddling u = 0 so both 34° gable slopes miter cleanly at the ridge
        const strips: [number, number][] = u1 < -0.002 && u2 > 0.002 ? [[u1, 0], [0, u2]] : [[u1, u2]];
        for (const [ua, ub] of strips) {
          const sw = ub - ua;
          if (sw <= 0.004) continue;
          const ra = roofAt(ua);
          const rb = roofAt(ub);
          const yLow = Math.min(ra, rb);
          const yHigh = Math.max(ra, rb);
          if (yLow > yMin + 0.005) {
            const rects = slicePanelAroundOpenings(ua, ub, yMin, yLow, openings);
            for (const r of rects) {
              bodyList.push({ boardIndex: i, cx: r.cx, cy: r.cy, w: r.w, h: r.h });
            }
          }
          const capH = yHigh - yLow;
          if (capH > 0.003) {
            capList.push({
              boardIndex: i,
              cx: (ua + ub) / 2,
              yBase: yLow,
              w: sw,
              h: capH,
              dir: rb >= ra ? 1 : -1,
            });
          }
        }
      }
    }

    return { bodies: bodyList, caps: capList, totalBoards: count };
  }, [span, cc, boardWidth, yMin, yMax, gablePeakY, pitchRad, openings]);

  const setBodyMatrix = (inst: THREE.InstancedMesh, idx: number, b: CladdingBodyPiece, flyOut: number, flyY: number) => {
    dummy.rotation.set(0, 0, 0);
    if (axis === 'z') {
      dummy.position.set(b.cx, b.cy + flyY, planePos + normalSign * flyOut);
      dummy.scale.set(b.w, b.h, boardThickness);
    } else {
      dummy.position.set(planePos + normalSign * flyOut, b.cy + flyY, b.cx);
      dummy.scale.set(boardThickness, b.h, b.w);
    }
    dummy.updateMatrix();
    inst.setMatrixAt(idx, dummy.matrix);
  };

  const setCapMatrix = (inst: THREE.InstancedMesh, idx: number, c: CladdingCapPiece, flyOut: number, flyY: number) => {
    if (axis === 'x') {
      dummy.position.set(planePos + normalSign * flyOut, c.yBase + flyY, c.cx);
      dummy.rotation.set(0, c.dir > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
      dummy.scale.set(c.w, c.h, boardThickness);
    } else {
      dummy.position.set(c.cx, c.yBase + flyY, planePos + normalSign * flyOut);
      dummy.rotation.set(0, c.dir > 0 ? 0 : Math.PI, 0);
      dummy.scale.set(c.w, c.h, boardThickness);
    }
    dummy.updateMatrix();
    inst.setMatrixAt(idx, dummy.matrix);
  };

  const writeAllSeated = () => {
    const bInst = bodyRef.current;
    if (bInst) {
      for (let i = 0; i < bodies.length; i++) {
        setBodyMatrix(bInst, i, bodies[i], 0, 0);
      }
      bInst.instanceMatrix.needsUpdate = true;
    }
    const cInst = capRef.current;
    if (cInst) {
      for (let i = 0; i < caps.length; i++) {
        setCapMatrix(cInst, i, caps[i], 0, 0);
      }
      cInst.instanceMatrix.needsUpdate = true;
    }
  };

  useEffect(() => {
    writeAllSeated();
  }, [bodies, caps, axis, planePos, normalSign, boardThickness]);

  useFrame(() => {
    const bInst = bodyRef.current;
    const cInst = capRef.current;
    if (!bInst) return;

    if (!active) {
      if (wasActiveRef.current) {
        writeAllSeated();
        wasActiveRef.current = false;
        lastProgressRef.current = -1;
      }
      return;
    }

    wasActiveRef.current = true;
    const p = liveBuildSync.stepProgress;
    if (p === lastProgressRef.current) return;
    lastProgressRef.current = p;

    const uGlobal = THREE.MathUtils.clamp((p - start) / Math.max(0.001, end - start), 0, 1);
    const exactBoard = uGlobal * totalBoards;
    const activeIdx = Math.floor(exactBoard);
    const activeFrac = exactBoard - activeIdx;
    const ease = 1 - Math.pow(1 - activeFrac, 3);

    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (b.boardIndex < activeIdx || uGlobal >= 1) {
        setBodyMatrix(bInst, i, b, 0, 0);
      } else if (b.boardIndex === activeIdx && p > start) {
        setBodyMatrix(bInst, i, b, (1 - ease) * 0.16, (1 - ease) * 0.04);
      } else {
        dummy.position.set(0, -50, 0);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        bInst.setMatrixAt(i, dummy.matrix);
      }
    }
    bInst.instanceMatrix.needsUpdate = true;

    if (cInst) {
      for (let i = 0; i < caps.length; i++) {
        const c = caps[i];
        if (c.boardIndex < activeIdx || uGlobal >= 1) {
          setCapMatrix(cInst, i, c, 0, 0);
        } else if (c.boardIndex === activeIdx && p > start) {
          setCapMatrix(cInst, i, c, (1 - ease) * 0.16, (1 - ease) * 0.04);
        } else {
          dummy.position.set(0, -50, 0);
          dummy.scale.set(0, 0, 0);
          dummy.updateMatrix();
          cInst.setMatrixAt(i, dummy.matrix);
        }
      }
      cInst.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      <instancedMesh
        ref={bodyRef}
        args={[SHARED_ENVELOPE_GEOMS.unitBox, material, Math.max(1, bodies.length)]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
      {caps.length > 0 && (
        <instancedMesh
          ref={capRef}
          args={[SHARED_ENVELOPE_GEOMS.gableBoardCap, material, caps.length]}
          castShadow
          receiveShadow
          frustumCulled={false}
        />
      )}
    </group>
  );
};

interface Props {
  step: number;
  mats: HouseMaterialBank;
  layers: LayerVisibility;
  highlightNewOnly: boolean;
  workersEnabled?: boolean;
}

// Pooled materials for temporary window & roof mounting tools (yellow spirit level, wood wedges & 355 mm lektemål jig)
const WIN_MOUNT_MATS = {
  levelYellow: new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35, metalness: 0.25 }),
  levelVial: new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.2, metalness: 0.1 }),
  wedgeWood: new THREE.MeshStandardMaterial({ color: '#e5b878', roughness: 0.8 }),
};

/**
 * Single-draw-call InstancedMesh nailing all 68 individual 36×48 mm counter-battens (sløyfer):
 * 17 W-trusses × 2 lengths per 5.18 m rafter (lower 2.58 m + upper 2.58 m) × 2 slopes (South = Lars, North = Eirik).
 */
const HandNailedCounterBattens: React.FC<{
  pitchRad: number;
  ridgeY: number;
  start: number;
  end: number;
  active: boolean;
  material: THREE.Material;
}> = ({ pitchRad, ridgeY, start, end, active, material }) => {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const wasActiveRef = useRef(true);
  const lastProgressRef = useRef(-1);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const totalInstances = STEP9_COUNTER_BATTENS.length;
  const perSlope = 34;

  const setPieceMatrix = (inst: THREE.InstancedMesh, idx: number, lift: number) => {
    const p = STEP9_COUNTER_BATTENS[idx];
    const nY = Math.cos(pitchRad);
    const nZ = p.side * Math.sin(pitchRad);
    const baseZ = p.side * (p.midD * Math.cos(pitchRad) + Math.sin(pitchRad) * 0.135);
    const baseY = ridgeY - p.midD * Math.sin(pitchRad) + Math.cos(pitchRad) * 0.135;
    dummy.position.set(p.rx, baseY + nY * lift, baseZ + nZ * lift);
    dummy.rotation.set(p.side * pitchRad, 0, 0);
    dummy.scale.set(0.048, 0.036, p.len);
    dummy.updateMatrix();
    inst.setMatrixAt(idx, dummy.matrix);
  };

  const writeAllSeated = () => {
    const inst = meshRef.current;
    if (!inst) return;
    for (let i = 0; i < totalInstances; i++) {
      setPieceMatrix(inst, i, 0);
    }
    inst.instanceMatrix.needsUpdate = true;
  };

  useEffect(() => {
    writeAllSeated();
  }, [pitchRad, ridgeY]);

  useFrame(() => {
    const inst = meshRef.current;
    if (!inst) return;

    if (!active) {
      if (wasActiveRef.current) {
        writeAllSeated();
        wasActiveRef.current = false;
        lastProgressRef.current = -1;
      }
      return;
    }

    wasActiveRef.current = true;
    const prog = liveBuildSync.stepProgress;
    if (prog === lastProgressRef.current) return;
    lastProgressRef.current = prog;

    const uGlobal = THREE.MathUtils.clamp((prog - start) / Math.max(0.001, end - start), 0, 1);
    const exactPiece = uGlobal * perSlope;
    const activeIdx = Math.floor(exactPiece);
    const frac = exactPiece - activeIdx;

    for (let i = 0; i < totalInstances; i++) {
      const p = STEP9_COUNTER_BATTENS[i];
      if (p.ord < activeIdx || uGlobal >= 1) {
        setPieceMatrix(inst, i, 0);
      } else if (p.ord === activeIdx && prog > start && frac >= 0.34) {
        const k = THREE.MathUtils.clamp((frac - 0.34) / 0.3, 0, 1);
        const ease = 1 - Math.pow(1 - k, 3);
        setPieceMatrix(inst, i, (1 - ease) * 0.14);
      } else {
        dummy.position.set(0, -50, 0);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[SHARED_ENVELOPE_GEOMS.unitBox, material, totalInstances]}
      castShadow
      receiveShadow
      frustumCulled={false}
    />
  );
};

/**
 * Single-draw-call InstancedMesh nailing all 90 individual staggered 36×48 mm horizontal taklekter
 * (15 courses × 3 boards spliced in forbandt over cc 600 W-trusses × 2 slopes, Byggforsk 544.101)
 * + 3 × 3.53 m 48×55 mm mønelekt boards, WITH two visible wooden 355 mm lektemål spacing jigs per slope!
 */
const HandNailedRoofBattens: React.FC<{
  pitchRad: number;
  ridgeY: number;
  battenStart: number;
  battenEnd: number;
  ridgeStart: number;
  ridgeEnd: number;
  active: boolean;
  material: THREE.Material;
}> = ({ pitchRad, ridgeY, battenStart, battenEnd, ridgeStart, ridgeEnd, active, material }) => {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const southJigARef = useRef<THREE.Group | null>(null);
  const southJigBRef = useRef<THREE.Group | null>(null);
  const northJigARef = useRef<THREE.Group | null>(null);
  const northJigBRef = useRef<THREE.Group | null>(null);
  const wasActiveRef = useRef(true);
  const lastProgressRef = useRef(-1);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const southBoards = useMemo(() => STEP9_TAKLEKTER.filter((b) => b.side === 1), []);
  const northBoards = useMemo(() => STEP9_TAKLEKTER.filter((b) => b.side === -1), []);
  const battenCount = STEP9_TAKLEKTER.length; // 90
  const totalInstances = battenCount + STEP9_MONELEKTER.length; // 93
  const perSlope = 45;

  const setTaklektMatrix = (inst: THREE.InstancedMesh, idx: number, lift: number) => {
    const b = STEP9_TAKLEKTER[idx];
    const nY = Math.cos(pitchRad);
    const nZ = b.side * Math.sin(pitchRad);
    const baseZ = b.side * (b.dist * Math.cos(pitchRad) + Math.sin(pitchRad) * 0.17);
    const baseY = ridgeY - b.dist * Math.sin(pitchRad) + Math.cos(pitchRad) * 0.17;
    dummy.position.set(b.cx, baseY + nY * lift, baseZ + nZ * lift);
    dummy.rotation.set(b.side * pitchRad, 0, 0);
    dummy.scale.set(b.len, 0.036, 0.048);
    dummy.updateMatrix();
    inst.setMatrixAt(idx, dummy.matrix);
  };

  const setMonelektMatrix = (inst: THREE.InstancedMesh, mIdx: number, lift: number) => {
    const m = STEP9_MONELEKTER[mIdx];
    dummy.position.set(m.cx, ridgeY + 0.18 + lift, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(m.len, 0.048, 0.055);
    dummy.updateMatrix();
    inst.setMatrixAt(battenCount + mIdx, dummy.matrix);
  };

  const hideAllJigs = () => {
    if (southJigARef.current) southJigARef.current.visible = false;
    if (southJigBRef.current) southJigBRef.current.visible = false;
    if (northJigARef.current) northJigARef.current.visible = false;
    if (northJigBRef.current) northJigBRef.current.visible = false;
  };

  const writeAllSeated = () => {
    const inst = meshRef.current;
    if (!inst) return;
    for (let i = 0; i < battenCount; i++) {
      setTaklektMatrix(inst, i, 0);
    }
    for (let m = 0; m < STEP9_MONELEKTER.length; m++) {
      setMonelektMatrix(inst, m, 0);
    }
    inst.instanceMatrix.needsUpdate = true;
    hideAllJigs();
  };

  useEffect(() => {
    writeAllSeated();
  }, [pitchRad, ridgeY]);

  useFrame(() => {
    const inst = meshRef.current;
    if (!inst) return;

    if (!active) {
      if (wasActiveRef.current) {
        writeAllSeated();
        wasActiveRef.current = false;
        lastProgressRef.current = -1;
      }
      return;
    }

    wasActiveRef.current = true;
    const prog = liveBuildSync.stepProgress;
    if (prog === lastProgressRef.current) return;
    lastProgressRef.current = prog;

    const uBattens = THREE.MathUtils.clamp((prog - battenStart) / Math.max(0.001, battenEnd - battenStart), 0, 1);
    const exactBatten = uBattens * perSlope;
    const activeBattenIdx = Math.floor(exactBatten);
    const battenFrac = exactBatten - activeBattenIdx;

    for (let i = 0; i < battenCount; i++) {
      const b = STEP9_TAKLEKTER[i];
      if (b.ord < activeBattenIdx || uBattens >= 1) {
        setTaklektMatrix(inst, i, 0);
      } else if (b.ord === activeBattenIdx && prog > battenStart && battenFrac >= 0.3) {
        const k = THREE.MathUtils.clamp((battenFrac - 0.3) / 0.34, 0, 1);
        const ease = 1 - Math.pow(1 - k, 3);
        setTaklektMatrix(inst, i, (1 - ease) * 0.14);
      } else {
        dummy.position.set(0, -50, 0);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
    }

    // Position the two wooden 355 mm lektemål spacing jigs right ahead of the active taklekt on each slope!
    const showJigs = prog > battenStart && uBattens < 1;
    if (showJigs) {
      const idxClamped = Math.min(perSlope - 1, Math.max(0, activeBattenIdx));
      const placeSlopeJigs = (
        board: (typeof southBoards)[number],
        side: 1 | -1,
        refA: React.MutableRefObject<THREE.Group | null>,
        refB: React.MutableRefObject<THREE.Group | null>
      ) => {
        const midGaugeD = board.dist + 0.1775;
        const jz = side * (midGaugeD * Math.cos(pitchRad) + Math.sin(pitchRad) * 0.184);
        const jy = ridgeY - midGaugeD * Math.sin(pitchRad) + Math.cos(pitchRad) * 0.184;
        const spread = Math.min(1.1, board.len * 0.3);
        if (refA.current) {
          refA.current.visible = true;
          refA.current.position.set(board.cx - spread, jy, jz);
          refA.current.rotation.set(side * pitchRad, 0, 0);
        }
        if (refB.current) {
          refB.current.visible = true;
          refB.current.position.set(board.cx + spread, jy, jz);
          refB.current.rotation.set(side * pitchRad, 0, 0);
        }
      };
      placeSlopeJigs(southBoards[idxClamped], 1, southJigARef, southJigBRef);
      placeSlopeJigs(northBoards[idxClamped], -1, northJigARef, northJigBRef);
    } else {
      hideAllJigs();
    }

    // 3 × 3.53 m Mønelekt boards along ridge (0.385..0.40)
    const uRidge = THREE.MathUtils.clamp((prog - ridgeStart) / Math.max(0.001, ridgeEnd - ridgeStart), 0, 1);
    const exactRidge = uRidge * STEP9_MONELEKTER.length;
    const activeRidgeIdx = Math.floor(exactRidge);
    const ridgeFrac = exactRidge - activeRidgeIdx;

    for (let m = 0; m < STEP9_MONELEKTER.length; m++) {
      if (m < activeRidgeIdx || uRidge >= 1) {
        setMonelektMatrix(inst, m, 0);
      } else if (m === activeRidgeIdx && prog > ridgeStart && ridgeFrac >= 0.3) {
        const k = THREE.MathUtils.clamp((ridgeFrac - 0.3) / 0.34, 0, 1);
        const ease = 1 - Math.pow(1 - k, 3);
        setMonelektMatrix(inst, m, (1 - ease) * 0.14);
      } else {
        dummy.position.set(0, -50, 0);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(battenCount + m, dummy.matrix);
      }
    }

    inst.instanceMatrix.needsUpdate = true;
  });

  const renderJig = (ref: React.MutableRefObject<THREE.Group | null>, key: string) => (
    <group key={key} ref={ref} visible={false}>
      <mesh geometry={SHARED_ENVELOPE_GEOMS.lektemalBar} material={WIN_MOUNT_MATS.wedgeWood} castShadow />
      <mesh position={[0, -0.012, -0.178]} geometry={SHARED_ENVELOPE_GEOMS.lektemalCleat} material={WIN_MOUNT_MATS.wedgeWood} />
      <mesh position={[0, -0.012, 0.178]} geometry={SHARED_ENVELOPE_GEOMS.lektemalCleat} material={WIN_MOUNT_MATS.wedgeWood} />
    </group>
  );

  return (
    <group name="hand-nailed-roof-battens">
      <instancedMesh
        ref={meshRef}
        args={[SHARED_ENVELOPE_GEOMS.unitBox, material, totalInstances]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
      {renderJig(southJigARef, 'lektemal-s-a')}
      {renderJig(southJigBRef, 'lektemal-s-b')}
      {renderJig(northJigARef, 'lektemal-n-a')}
      {renderJig(northJigBRef, 'lektemal-n-b')}
    </group>
  );
};

/**
 * Single-draw-call InstancedMesh nailing all 122 individual 23×48 mm wall battens in Step 10:
 *  - 52 vertical sløyfer split into 1. etg (2.44 m) + 2. etg (1.69 m) across 4 independent walls (0.56..0.64)
 *  - 70 horizontal spikerlekter split into realistic ≤ 3.84 m boards across 4 independent walls (0.64..0.71)
 */
const HandNailedWallBattens: React.FC<{
  active: boolean;
  material: THREE.Material;
}> = ({ active, material }) => {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const wasActiveRef = useRef(true);
  const lastProgressRef = useRef(-1);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const items = useMemo(() => {
    const walls: FacadeWallId[] = ['front', 'east', 'back', 'west'];
    const list: {
      x: number;
      y: number;
      z: number;
      sx: number;
      sy: number;
      sz: number;
      nx: number;
      nz: number;
      start: number;
      end: number;
      ord: number;
      total: number;
    }[] = [];

    for (const w of walls) {
      const nx = w === 'east' ? 1 : w === 'west' ? -1 : 0;
      const nz = w === 'front' ? 1 : w === 'back' ? -1 : 0;
      const vList = STEP10_VERTICAL_SLOYFER[w];
      for (const b of vList) {
        list.push({
          ...b,
          nx,
          nz,
          start: 0.56,
          end: 0.64,
          ord: b.ord,
          total: vList.length,
        });
      }
      const hList = STEP10_HORIZ_SPIKERLEKTER[w];
      const hEnd = w === 'front' || w === 'back' ? 0.708 : 0.71;
      for (const b of hList) {
        list.push({
          ...b,
          nx,
          nz,
          start: 0.64,
          end: hEnd,
          ord: b.ord,
          total: hList.length,
        });
      }
    }
    return list;
  }, []);

  const writeAllSeated = () => {
    const inst = meshRef.current;
    if (!inst) return;
    dummy.rotation.set(0, 0, 0);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      dummy.position.set(it.x, it.y, it.z);
      dummy.scale.set(it.sx, it.sy, it.sz);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  };

  useEffect(() => {
    writeAllSeated();
  }, [items]);

  useFrame(() => {
    const inst = meshRef.current;
    if (!inst) return;

    if (!active) {
      if (wasActiveRef.current) {
        writeAllSeated();
        wasActiveRef.current = false;
        lastProgressRef.current = -1;
      }
      return;
    }

    wasActiveRef.current = true;
    const prog = liveBuildSync.stepProgress;
    if (prog === lastProgressRef.current) return;
    lastProgressRef.current = prog;

    dummy.rotation.set(0, 0, 0);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const u = THREE.MathUtils.clamp((prog - it.start) / Math.max(0.001, it.end - it.start), 0, 1);
      const exact = u * it.total;
      const activeIdx = Math.floor(exact);
      const frac = exact - activeIdx;

      if (it.ord < activeIdx || u >= 1) {
        dummy.position.set(it.x, it.y, it.z);
        dummy.scale.set(it.sx, it.sy, it.sz);
      } else if (it.ord === activeIdx && prog > it.start && frac >= 0.34) {
        const k = THREE.MathUtils.clamp((frac - 0.34) / 0.28, 0, 1);
        const ease = 1 - Math.pow(1 - k, 3);
        const lift = (1 - ease) * 0.13;
        dummy.position.set(it.x + it.nx * lift, it.y + (1 - ease) * 0.04, it.z + it.nz * lift);
        dummy.scale.set(it.sx, it.sy, it.sz);
      } else {
        dummy.position.set(0, -50, 0);
        dummy.scale.set(0, 0, 0);
      }
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[SHARED_ENVELOPE_GEOMS.unitBox, material, items.length]}
      castShadow
      receiveShadow
      frustumCulled={false}
    />
  );
};

const Tek17Window: React.FC<{
  position: [number, number, number];
  rotationY?: number;
  width: number;
  height: number;
  mats: HouseMaterialBank;
  animWindow: boolean;
  frameStart: number;
  frameEnd: number;
  sealStart: number;
  sealEnd: number;
  trimStart: number;
  trimEnd: number;
}> = ({
  position,
  rotationY = 0,
  width,
  height,
  mats,
  animWindow,
  frameStart,
  frameEnd,
  sealStart,
  sealEnd,
  trimStart,
  trimEnd,
}) => {
  const frameT = 0.064;
  const sashT = 0.034;
  const depth = 0.14;
  const shimOffsetX = Math.max(0.16, width / 2 - 0.14);
  const screwY = Math.max(0.2, height / 2 - 0.22);

  const frameSpan = Math.max(0.01, frameEnd - frameStart);
  const tShimsEnd = frameStart + frameSpan * 0.16;
  const tScrewsStart = frameStart + frameSpan * 0.62;
  const tScrewsEnd = frameStart + frameSpan * 0.92;
  const sealSpan = Math.max(0.01, sealEnd - sealStart);
  const tSealWoolEnd = sealStart + sealSpan * 0.34;
  const tSealWindEnd = sealStart + sealSpan * 0.67;

  // Refs for realistic 6-stage Byggforsk 523.701 window insertion choreography:
  //   0.00..0.16: 2 bæreklosser + spirit level on sill
  //   0.16..0.34: bottom-first tilt-in insertion (15° outward tilt -> upright flush in opening)
  //   0.34..0.48: temporary wooden alignment wedges tapped into upper corners
  //   0.48..0.62: yellow spirit level plumbing left & right jambs + fine micro-plumb
  //   0.62..0.92: 4x 7,5×112 karmskruer driven screw-by-screw
  //   0.92..1.00: temporary side wedges removed so frame never binds!
  const windowBodyRef = useRef<THREE.Group | null>(null);
  const wedgesRef = useRef<THREE.Group | null>(null);
  const levelHorizRef = useRef<THREE.Group | null>(null);
  const levelVertRef = useRef<THREE.Group | null>(null);
  const wasActiveRef = useRef(true);

  useFrame(() => {
    const body = windowBodyRef.current;
    const wedges = wedgesRef.current;
    const lvlH = levelHorizRef.current;
    const lvlV = levelVertRef.current;
    if (!body) return;

    if (!animWindow) {
      if (wasActiveRef.current) {
        body.visible = true;
        body.position.set(0, 0, 0);
        body.rotation.set(0, 0, 0);
        if (wedges) wedges.visible = false;
        if (lvlH) lvlH.visible = false;
        if (lvlV) lvlV.visible = false;
        wasActiveRef.current = false;
      }
      return;
    }

    wasActiveRef.current = true;
    const p = liveBuildSync.stepProgress;
    const u = (p - frameStart) / frameSpan;

    // 1. Horizontal spirit level on shims (u ∈ [0.06, 0.16])
    if (lvlH) {
      lvlH.visible = u >= 0.06 && u < 0.16;
    }

    // 2. Window body bottom-first tilt-in (u ∈ [0.16, 0.34]) + micro-plumb (u ∈ [0.48, 0.62])
    if (u < 0.16) {
      body.visible = false;
    } else if (u < 0.34) {
      body.visible = true;
      const k = THREE.MathUtils.clamp((u - 0.16) / 0.18, 0, 1);
      const ease = 1 - Math.pow(1 - k, 3);
      // First half (0..0.55): bring window in from outside onto the 2 shims tilted 15° outward
      // Second half (0.55..1.0): pivot upright smoothly around bottom sill into the rough opening!
      const approach = THREE.MathUtils.clamp(k / 0.55, 0, 1);
      const tiltIn = THREE.MathUtils.clamp((k - 0.45) / 0.55, 0, 1);
      const tiltEase = 1 - Math.pow(1 - tiltIn, 3);
      const tiltAngle = (1 - tiltEase) * 0.26; // +15° outward tilt -> 0° upright
      const zOff = (1 - approach) * 0.48 + Math.sin(tiltAngle) * (height * 0.48);
      const yOff = (1 - ease) * 0.06;
      body.position.set(0, yOff, zOff);
      body.rotation.set(tiltAngle, 0, 0.018 * (1 - tiltEase));
    } else if (u < 0.62) {
      body.visible = true;
      // Subtle micro-plumbing adjustment while spirit level checks jambs!
      const plumbK = THREE.MathUtils.clamp((u - 0.48) / 0.14, 0, 1);
      const microErr = (1 - plumbK) * 0.014;
      body.position.set(0, 0, 0);
      body.rotation.set(0, 0, microErr);
    } else {
      body.visible = true;
      body.position.set(0, 0, 0);
      body.rotation.set(0, 0, 0);
    }

    // 3. Temporary wooden alignment wedges in upper corners (tapped in at u ∈ [0.34, 0.48], removed at u >= 0.92!)
    if (wedges) {
      const showWedges = u >= 0.34 && u < 0.95;
      wedges.visible = showWedges;
      if (showWedges) {
        const tapIn = THREE.MathUtils.clamp((u - 0.34) / 0.12, 0, 1);
        const pullOut = u > 0.9 ? THREE.MathUtils.clamp((u - 0.9) / 0.05, 0, 1) : 0;
        wedges.position.z = (1 - tapIn) * 0.08 + pullOut * 0.1;
      }
    }

    // 4. Vertical yellow spirit level held against left jamb (0.48..0.55) then right jamb (0.55..0.62)
    if (lvlV) {
      const showLvlV = u >= 0.48 && u < 0.62;
      lvlV.visible = showLvlV;
      if (showLvlV) {
        const onRight = u >= 0.55;
        lvlV.position.x = onRight ? width / 2 - frameT - 0.02 : -width / 2 + frameT + 0.02;
      }
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* 11.1A Load-Bearing Support Shims (Bæreklosser, 2 stk) seated on lower rough sill BEFORE frame drops! */}
      {[-shimOffsetX, shimOffsetX].map((sx, si) => (
        <BuildPieceSequence
          key={`shim-${si}`}
          start={frameStart}
          end={tShimsEnd}
          index={si}
          total={2}
          active={animWindow}
          dropY={0.04}
        >
          <mesh position={[sx, -height / 2 - 0.008, 0]} geometry={SHARED_ENVELOPE_GEOMS.winShim} material={mats.windowFrame} />
        </BuildPieceSequence>
      ))}

      {/* Temporary Horizontal Spirit Level (Vater) checking the 2 bearing shims before lifting window */}
      <group ref={levelHorizRef} position={[0, -height / 2 + 0.022, 0.02]} visible={false}>
        <mesh material={WIN_MOUNT_MATS.levelYellow}>
          <boxGeometry args={[Math.min(0.85, width * 0.72), 0.048, 0.024]} />
        </mesh>
        <mesh position={[0, 0.025, 0]} material={WIN_MOUNT_MATS.levelVial}>
          <boxGeometry args={[0.045, 0.008, 0.026]} />
        </mesh>
      </group>

      {/* Temporary Wooden Alignment Wedges (Kiler) tapped into upper corners during plumbing, then removed after screws! */}
      <group ref={wedgesRef} visible={false}>
        {[-1, 1].map((side, wi) => (
          <mesh
            key={`wedge-${wi}`}
            position={[side * (width / 2 + 0.009), height / 2 - 0.14, 0.04]}
            rotation={[0, 0, side * 0.08]}
            material={WIN_MOUNT_MATS.wedgeWood}
          >
            <boxGeometry args={[0.016, 0.045, 0.11]} />
          </mesh>
        ))}
      </group>

      {/* Temporary Vertical Spirit Level (Vater) plumbing left & right jambs before karmskruer! */}
      <group ref={levelVertRef} position={[-width / 2 + frameT + 0.02, 0, 0.085]} visible={false}>
        <mesh material={WIN_MOUNT_MATS.levelYellow}>
          <boxGeometry args={[0.048, Math.min(0.85, height * 0.68), 0.024]} />
        </mesh>
        <mesh position={[0, 0.12, 0.013]} material={WIN_MOUNT_MATS.levelVial}>
          <boxGeometry args={[0.036, 0.02, 0.006]} />
        </mesh>
      </group>

      {/* 11.1B Outer Frame (Karm) + Recessed Opening Sash (Ramme) + Hinges + 3-Pane Glass + Handle (Animated Bottom-First Tilt-In!) */}
      <group ref={windowBodyRef}>
        <mesh position={[0, height / 2 - frameT / 2, 0]} material={mats.windowFrame} castShadow>
          <boxGeometry args={[width, frameT, depth]} />
        </mesh>
        {/* Integrated aluminum upper frame trickle vent (spalteventil) */}
        <mesh position={[0, height / 2 - frameT / 2, depth / 2 + 0.008]} material={mats.galvanizedSteel}>
          <boxGeometry args={[Math.min(0.42, width * 0.45), 0.018, 0.016]} />
        </mesh>
        <mesh position={[0, -height / 2 + frameT / 2, 0]} material={mats.windowFrame} castShadow>
          <boxGeometry args={[width, frameT, depth]} />
        </mesh>
        <mesh position={[-width / 2 + frameT / 2, 0, 0]} material={mats.windowFrame} castShadow>
          <boxGeometry args={[frameT, height, depth]} />
        </mesh>
        <mesh position={[width / 2 - frameT / 2, 0, 0]} material={mats.windowFrame} castShadow>
          <boxGeometry args={[frameT, height, depth]} />
        </mesh>
        {/* Inner beveled sash profile (Vindusramme) giving realistic 2-step Norwegian NorDan/Natre frame depth */}
        <mesh position={[0, height / 2 - frameT - sashT / 2, -0.01]} material={mats.windowFrame}>
          <boxGeometry args={[width - frameT * 2, sashT, 0.088]} />
        </mesh>
        <mesh position={[0, -height / 2 + frameT + sashT / 2, -0.01]} material={mats.windowFrame}>
          <boxGeometry args={[width - frameT * 2, sashT, 0.088]} />
        </mesh>
        <mesh position={[-width / 2 + frameT + sashT / 2, 0, -0.01]} material={mats.windowFrame}>
          <boxGeometry args={[sashT, height - frameT * 2, 0.088]} />
        </mesh>
        <mesh position={[width / 2 - frameT - sashT / 2, 0, -0.01]} material={mats.windowFrame}>
          <boxGeometry args={[sashT, height - frameT * 2, 0.088]} />
        </mesh>
        {/* Brushed steel exterior/interior sash hinges on left jamb */}
        {[-screwY * 0.85, screwY * 0.85].map((hy, hi) => (
          <mesh
            key={`wh-${hi}`}
            position={[-width / 2 + frameT + 0.008, hy, -0.056]}
            geometry={SHARED_ENVELOPE_GEOMS.winHinge}
            material={mats.boltSteel}
          />
        ))}
        {width >= 1.2 && (
          <mesh position={[0, 0, 0]} material={mats.windowFrame}>
            <boxGeometry args={[0.045, height - frameT * 2, depth * 0.85]} />
          </mesh>
        )}
        {/* 3-pane low-E argon glass unit (U ≤ 0,80 W/m²K) */}
        <mesh position={[0, 0, 0]} material={mats.windowGlass}>
          <boxGeometry args={[width - (frameT + sashT) * 2, height - (frameT + sashT) * 2, 0.044]} />
        </mesh>
        {/* Metallic Interior Window Latch/Handle (Vrider) */}
        <mesh
          position={[width >= 1.2 ? -0.05 : width / 2 - frameT - sashT * 0.5, -0.06, -0.065]}
          geometry={SHARED_ENVELOPE_GEOMS.winHandle}
          material={mats.boltSteel}
        />
        {/* TEK17 § 12-17 Child-Safety Window Catch / Limiter (Barnesikring m/to-håndsutløsning) on 2nd-floor windows with sill < 0,80 m */}
        {position[1] > 3.0 && (
          <mesh position={[0, -height / 2 + frameT + 0.022, -0.062]} material={mats.boltSteel}>
            <boxGeometry args={[0.072, 0.024, 0.022]} />
          </mesh>
        )}
      </group>

      {/* 11.1C 4 Adjustable 7,5×112 mm Frame Screws (Karmskruer m/hylse) driven SCREW-BY-SCREW with spinning rotation AFTER plumbing! */}
      {[
        [-1, -screwY],
        [-1, screwY],
        [1, -screwY],
        [1, screwY],
      ].map(([sx, sy], si) => (
        <BuildPieceSequence
          key={`ks-${si}`}
          start={tScrewsStart}
          end={tScrewsEnd}
          index={si}
          total={4}
          active={animWindow}
          dropY={0.03}
          spinY
          pivot={[sx * (width / 2 - 0.01), sy, -0.01]}
        >
          <mesh
            position={[sx * (width / 2 - 0.01), sy, -0.01]}
            rotation={[0, 0, Math.PI / 2]}
            geometry={SHARED_ENVELOPE_GEOMS.winFrameScrew}
            material={mats.boltSteel}
          />
        </BuildPieceSequence>
      ))}

      {/* 11.2 3-Stage Perimeter Seal (Byggforsk 523.701): (a) Yellow Mineral Wool -> (b) Green Exterior Wind Tape -> (c) Blue Interior Vapor Tape! */}
      {/* (a) 4 sides of yellow mineral wool insulation packed into 15 mm perimeter joint (Dytteull) */}
      <BuildPieceSequence start={sealStart} end={tSealWoolEnd} index={0} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[0, height / 2 + 0.008, 0]} material={mats.insulation}>
          <boxGeometry args={[width + 0.028, 0.016, 0.11]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={sealStart} end={tSealWoolEnd} index={1} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[0, -height / 2 - 0.008, 0]} material={mats.insulation}>
          <boxGeometry args={[width + 0.028, 0.016, 0.11]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={sealStart} end={tSealWoolEnd} index={2} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[-width / 2 - 0.008, 0, 0]} material={mats.insulation}>
          <boxGeometry args={[0.016, height + 0.02, 0.11]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={sealStart} end={tSealWoolEnd} index={3} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[width / 2 + 0.008, 0, 0]} material={mats.insulation}>
          <boxGeometry args={[0.016, height + 0.02, 0.11]} />
        </mesh>
      </BuildPieceSequence>

      {/* (b) Exterior green wind-barrier tape sealing all 4 sides of frame to GU-X wind barrier (incl. bottom sill-pan tape, Byggforsk 523.701!) */}
      <BuildPieceSequence start={tSealWoolEnd} end={tSealWindEnd} index={0} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[0, -height / 2 - 0.018, 0.072]} material={mats.tapeGreen}>
          <boxGeometry args={[width + 0.07, 0.042, 0.004]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={tSealWoolEnd} end={tSealWindEnd} index={1} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[-width / 2 - 0.018, 0, 0.072]} material={mats.tapeGreen}>
          <boxGeometry args={[0.042, height + 0.05, 0.004]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={tSealWoolEnd} end={tSealWindEnd} index={2} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[width / 2 + 0.018, 0, 0.072]} material={mats.tapeGreen}>
          <boxGeometry args={[0.042, height + 0.05, 0.004]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={tSealWoolEnd} end={tSealWindEnd} index={3} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[0, height / 2 + 0.018, 0.072]} material={mats.tapeGreen}>
          <boxGeometry args={[width + 0.07, 0.042, 0.004]} />
        </mesh>
      </BuildPieceSequence>

      {/* (c) Interior blue vapor-barrier tape sealing all 4 sides on warm side of frame (incl. critical top header, Byggforsk 523.701!) */}
      <BuildPieceSequence start={tSealWindEnd} end={sealEnd} index={0} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[0, -height / 2 - 0.016, -0.072]} material={mats.radonMembrane}>
          <boxGeometry args={[width + 0.06, 0.036, 0.004]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={tSealWindEnd} end={sealEnd} index={1} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[-width / 2 - 0.016, 0, -0.072]} material={mats.radonMembrane}>
          <boxGeometry args={[0.036, height + 0.04, 0.004]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={tSealWindEnd} end={sealEnd} index={2} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[width / 2 + 0.016, 0, -0.072]} material={mats.radonMembrane}>
          <boxGeometry args={[0.036, height + 0.04, 0.004]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={tSealWindEnd} end={sealEnd} index={3} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[0, height / 2 + 0.016, -0.072]} material={mats.radonMembrane}>
          <boxGeometry args={[width + 0.06, 0.036, 0.004]} />
        </mesh>
      </BuildPieceSequence>

      {/* 11.4 Installed STRICTLY AFTER 3-stage seal: 5 sequential trim & flashing pieces! */}
      {/* (a) 15° Sloped Aluminum Sill Flashing (Vannbrettbeslag) with front drip lip & left/right end upstands */}
      <BuildPieceSequence start={trimStart} end={trimEnd} index={0} total={5} active={animWindow} dropY={0.05}>
        <group position={[0, -height / 2 - 0.018, 0.115]}>
          <mesh rotation={[0.26, 0, 0]} material={mats.roofMetal} castShadow>
            <boxGeometry args={[width + 0.18, 0.014, 0.172]} />
          </mesh>
          {/* Front vertical drip lip (dryppnese) shedding rainwater clear of cladding */}
          <mesh position={[0, -0.034, 0.082]} material={mats.roofMetal}>
            <boxGeometry args={[width + 0.18, 0.028, 0.012]} />
          </mesh>
          {/* Left & Right End Upstands (Endeoppbrett) blocking wind-driven rain behind trim casings */}
          <mesh
            position={[-(width + 0.168) / 2, 0.018, 0]}
            rotation={[0.26, 0, 0]}
            geometry={SHARED_ENVELOPE_GEOMS.sillEndUpstand}
            material={mats.roofMetal}
          />
          <mesh
            position={[(width + 0.168) / 2, 0.018, 0]}
            rotation={[0.26, 0, 0]}
            geometry={SHARED_ENVELOPE_GEOMS.sillEndUpstand}
            material={mats.roofMetal}
          />
        </group>
      </BuildPieceSequence>
      {/* (b) Left Exterior White Casing */}
      <BuildPieceSequence start={trimStart} end={trimEnd} index={1} total={5} active={animWindow} dropY={0.05}>
        <mesh position={[-width / 2 - 0.048, 0.008, 0.098]} material={mats.trimWhite} castShadow>
          <boxGeometry args={[0.095, height, 0.028]} />
        </mesh>
      </BuildPieceSequence>
      {/* (c) Right Exterior White Casing */}
      <BuildPieceSequence start={trimStart} end={trimEnd} index={2} total={5} active={animWindow} dropY={0.05}>
        <mesh position={[width / 2 + 0.048, 0.008, 0.098]} material={mats.trimWhite} castShadow>
          <boxGeometry args={[0.095, height, 0.028]} />
        </mesh>
      </BuildPieceSequence>
      {/* (d) Top Exterior White Casing + Dark Aluminum Head Drip Flashing (Overbeslag / Z-beslag) */}
      <BuildPieceSequence start={trimStart} end={trimEnd} index={3} total={5} active={animWindow} dropY={0.05}>
        <mesh position={[0, height / 2 + 0.048, 0.098]} material={mats.trimWhite} castShadow>
          <boxGeometry args={[width + 0.2, 0.095, 0.028]} />
        </mesh>
        <mesh position={[0, height / 2 + 0.102, 0.112]} rotation={[0.2, 0, 0]} material={mats.roofMetal} castShadow>
          <boxGeometry args={[width + 0.22, 0.012, 0.098]} />
        </mesh>
      </BuildPieceSequence>
      {/* (e) Interior White Window Sill Ledge (Innvendig vindusbrett / utforing) */}
      <BuildPieceSequence start={trimStart} end={trimEnd} index={4} total={5} active={animWindow} dropY={0.04}>
        <mesh position={[0, -height / 2 + 0.01, -0.09]} material={mats.trimWhite}>
          <boxGeometry args={[width + 0.06, 0.024, 0.14]} />
        </mesh>
      </BuildPieceSequence>
    </group>
  );
};

/**
 * Structured Byggforsk 523.721 Main Entrance Door installation sequence (0.64..0.80):
 *  1) EPDM moisture barrier + 2 bearing shims under HC threshold (≤ 25 mm)
 *  2) Door frame tilts in with yellow spirit level & upper wooden alignment wedges
 *  3) 6× 7,5×112 karmskruer (spinY, 3 hinge-side + 3 lock-side)
 *  4) 4-sided perimeter seal incl. elastic bottom joint under threshold + alu sill flashing w/ end upstands
 *  5) Door leaf hung on 3 security hinges and swung smoothly shut + exterior trim casings & head flashing
 */
const Tek17EntranceDoor: React.FC<{
  position: [number, number, number];
  step: number;
  mats: HouseMaterialBank;
  animDoor: boolean;
  workersEnabled?: boolean;
  start: number;
  end: number;
  trimStart: number;
  trimEnd: number;
}> = ({ position, step, mats, animDoor, workersEnabled = false, start, end, trimStart, trimEnd }) => {
  const span = Math.max(0.01, end - start);
  const t = (u: number) => start + span * u;

  const frameBodyRef = useRef<THREE.Group | null>(null);
  const wedgesRef = useRef<THREE.Group | null>(null);
  const levelHorizRef = useRef<THREE.Group | null>(null);
  const levelVertRef = useRef<THREE.Group | null>(null);
  const doorLeafPivotRef = useRef<THREE.Group | null>(null);
  const wasActiveRef = useRef(true);

  useFrame(() => {
    const frameBody = frameBodyRef.current;
    const wedges = wedgesRef.current;
    const lvlH = levelHorizRef.current;
    const lvlV = levelVertRef.current;
    const leafPivot = doorLeafPivotRef.current;
    if (!frameBody) return;

    if (!animDoor) {
      if (wasActiveRef.current) {
        frameBody.visible = true;
        frameBody.position.set(0, 0, 0);
        frameBody.rotation.set(0, 0, 0);
        if (wedges) wedges.visible = false;
        if (lvlH) lvlH.visible = false;
        if (lvlV) lvlV.visible = false;
        wasActiveRef.current = false;
      }
      if (leafPivot) {
        leafPivot.visible = true;
        leafPivot.position.set(0.452, 0, 0.036);
        // Prop entrance door open (~72°) while trades carry materials indoors from the outdoor yard (Steps 12–15)!
        const propOpen = workersEnabled && step >= 12 && step <= 15 && liveBuildSync.stepProgress < 0.992;
        const targetRotY = propOpen ? 1.26 : 0;
        leafPivot.rotation.y = THREE.MathUtils.lerp(leafPivot.rotation.y, targetRotY, 0.14);
      }
      return;
    }

    wasActiveRef.current = true;
    const p = liveBuildSync.stepProgress;
    const u = (p - start) / span;

    // 1. Horizontal spirit level checking the 2 bearing shims on EPDM barrier (u ∈ [0.07, 0.15])
    if (lvlH) {
      lvlH.visible = u >= 0.07 && u < 0.15;
    }

    // 2. Door frame + HC threshold bottom-first tilt-in (u ∈ [0.15, 0.25]) + micro-plumb (u ∈ [0.28, 0.35])
    if (u < 0.15) {
      frameBody.visible = false;
    } else if (u < 0.25) {
      frameBody.visible = true;
      const k = THREE.MathUtils.clamp((u - 0.15) / 0.1, 0, 1);
      const ease = 1 - Math.pow(1 - k, 3);
      const approach = THREE.MathUtils.clamp(k / 0.55, 0, 1);
      const tiltIn = THREE.MathUtils.clamp((k - 0.45) / 0.55, 0, 1);
      const tiltEase = 1 - Math.pow(1 - tiltIn, 3);
      const tiltAngle = (1 - tiltEase) * 0.24; // +14° outward tilt -> 0° upright
      const zOff = (1 - approach) * 0.46 + Math.sin(tiltAngle) * 0.95;
      const yOff = (1 - ease) * 0.05;
      frameBody.position.set(0, yOff, zOff);
      frameBody.rotation.set(tiltAngle, 0, 0.015 * (1 - tiltEase));
    } else if (u < 0.35) {
      frameBody.visible = true;
      const plumbK = THREE.MathUtils.clamp((u - 0.28) / 0.07, 0, 1);
      frameBody.position.set(0, 0, 0);
      frameBody.rotation.set(0, 0, (1 - plumbK) * 0.012);
    } else {
      frameBody.visible = true;
      frameBody.position.set(0, 0, 0);
      frameBody.rotation.set(0, 0, 0);
    }

    // Upper wooden alignment wedges tapped in (u ∈ [0.24, 0.30]) and removed after 6× karmskruer (u >= 0.51)
    if (wedges) {
      const showWedges = u >= 0.24 && u < 0.54;
      wedges.visible = showWedges;
      if (showWedges) {
        const tapIn = THREE.MathUtils.clamp((u - 0.24) / 0.06, 0, 1);
        const pullOut = u > 0.51 ? THREE.MathUtils.clamp((u - 0.51) / 0.03, 0, 1) : 0;
        wedges.position.z = (1 - tapIn) * 0.08 + pullOut * 0.1;
      }
    }

    // Vertical yellow spirit level plumbing hinge jamb (0.28..0.315) & lock jamb (0.315..0.35)
    if (lvlV) {
      const showLvlV = u >= 0.28 && u < 0.35;
      lvlV.visible = showLvlV;
      if (showLvlV) {
        lvlV.position.x = u < 0.315 ? 0.43 : -0.43;
      }
    }

    // 5. Door leaf hung on 3 security hinges (u ∈ [0.76, 0.85]) and swung smoothly shut (u ∈ [0.85, 0.99])
    if (leafPivot) {
      if (u < 0.76) {
        leafPivot.visible = false;
      } else if (u < 0.85) {
        leafPivot.visible = true;
        const dropK = THREE.MathUtils.clamp((u - 0.76) / 0.09, 0, 1);
        const dropEase = 1 - Math.pow(1 - dropK, 3);
        leafPivot.position.set(0.452, (1 - dropEase) * 0.09, 0.036);
        leafPivot.rotation.set(0, 1.15, 0); // Open ~66° outward while seating onto 3 hinge pins
      } else if (u < 0.99) {
        leafPivot.visible = true;
        const closeK = THREE.MathUtils.clamp((u - 0.85) / 0.14, 0, 1);
        const closeEase = closeK < 0.5 ? 4 * closeK * closeK * closeK : 1 - Math.pow(-2 * closeK + 2, 3) / 2;
        leafPivot.position.set(0.452, 0, 0.036);
        leafPivot.rotation.set(0, (1 - closeEase) * 1.15, 0);
      } else {
        leafPivot.visible = true;
        leafPivot.position.set(0.452, 0, 0.036);
        leafPivot.rotation.set(0, 0, 0);
      }
    }
  });

  return (
    <group position={position}>
      {/* (1) EPDM Moisture Barrier (Fuktsperre) + 2 Load-Bearing Shims (Bæreklosser) under HC threshold ≤ 25 mm */}
      <BuildPieceSequence start={t(0.0)} end={t(0.06)} index={0} total={1} active={animDoor} dropY={0.04}>
        <mesh position={[0, -1.046, 0.01]} material={mats.svillMembran}>
          <boxGeometry args={[1.04, 0.006, 0.22]} />
        </mesh>
      </BuildPieceSequence>
      {[-0.38, 0.38].map((sx, si) => (
        <BuildPieceSequence key={`dshim-${si}`} start={t(0.04)} end={t(0.11)} index={si} total={2} active={animDoor} dropY={0.04}>
          <mesh position={[sx, -1.036, 0.01]} geometry={SHARED_ENVELOPE_GEOMS.winShim} material={mats.windowFrame} />
        </BuildPieceSequence>
      ))}

      {/* Temporary Horizontal Spirit Level (Vater) on bæreklosser */}
      <group ref={levelHorizRef} position={[0, -1.005, 0.03]} visible={false}>
        <mesh material={WIN_MOUNT_MATS.levelYellow}>
          <boxGeometry args={[0.82, 0.048, 0.024]} />
        </mesh>
        <mesh position={[0, 0.025, 0]} material={WIN_MOUNT_MATS.levelVial}>
          <boxGeometry args={[0.045, 0.008, 0.026]} />
        </mesh>
      </group>

      {/* Temporary Upper Wooden Alignment Wedges (Øvre trekiler) */}
      <group ref={wedgesRef} visible={false}>
        {[-1, 1].map((side, wi) => (
          <mesh
            key={`dwedge-${wi}`}
            position={[side * 0.512, 0.88, 0.04]}
            rotation={[0, 0, side * 0.08]}
            material={WIN_MOUNT_MATS.wedgeWood}
          >
            <boxGeometry args={[0.016, 0.045, 0.11]} />
          </mesh>
        ))}
      </group>

      {/* Temporary Vertical Yellow Spirit Level (Vater) plumbing hinge & lock jambs */}
      <group ref={levelVertRef} position={[0.43, 0, 0.085]} visible={false}>
        <mesh material={WIN_MOUNT_MATS.levelYellow}>
          <boxGeometry args={[0.048, 1.15, 0.024]} />
        </mesh>
        <mesh position={[0, 0.16, 0.013]} material={WIN_MOUNT_MATS.levelVial}>
          <boxGeometry args={[0.036, 0.02, 0.006]} />
        </mesh>
      </group>

      {/* (2) Door Frame (Dørkarm) + HC Threshold (≤ 25 mm) tilted smoothly into opening */}
      <group ref={frameBodyRef}>
        <mesh position={[-0.48, 0, 0]} material={mats.windowFrame} castShadow>
          <boxGeometry args={[0.055, 2.09, 0.14]} />
        </mesh>
        <mesh position={[0.48, 0, 0]} material={mats.windowFrame} castShadow>
          <boxGeometry args={[0.055, 2.09, 0.14]} />
        </mesh>
        <mesh position={[0, 1.02, 0]} material={mats.windowFrame} castShadow>
          <boxGeometry args={[1.0, 0.055, 0.14]} />
        </mesh>
        {/* HC Threshold (≤ 25 mm) */}
        <mesh position={[0, -1.022, 0.02]} material={mats.galvanizedSteel}>
          <boxGeometry args={[1.0, 0.024, 0.18]} />
        </mesh>
        {/* 3 Frame-side hinge pins on right jamb */}
        {[-0.72, 0.0, 0.72].map((hy, hi) => (
          <mesh key={`dfh-${hi}`} position={[0.452, hy, 0.036]} material={mats.boltSteel}>
            <cylinderGeometry args={[0.011, 0.011, 0.095, 8]} />
          </mesh>
        ))}
      </group>

      {/* (3) 6× 7,5×112 Karmskruer (spinY, 3 on hinge side + 3 on lock side) */}
      {[
        [1, -0.74],
        [1, 0.0],
        [1, 0.74],
        [-1, -0.74],
        [-1, 0.0],
        [-1, 0.74],
      ].map(([sx, sy], si) => (
        <BuildPieceSequence
          key={`dks-${si}`}
          start={t(0.35)}
          end={t(0.51)}
          index={si}
          total={6}
          active={animDoor}
          dropY={0.03}
          spinY
          pivot={[sx * 0.49, sy, -0.01]}
        >
          <mesh
            position={[sx * 0.49, sy, -0.01]}
            rotation={[0, 0, Math.PI / 2]}
            geometry={SHARED_ENVELOPE_GEOMS.winFrameScrew}
            material={mats.boltSteel}
          />
        </BuildPieceSequence>
      ))}

      {/* (4) 4-Sided Perimeter Seal (Byggforsk 523.721): Dytteull + Elastisk bunnfuge -> Wind Tape -> Vapor Tape -> Alu Terskelbeslag m/endeoppbrett */}
      {/* (4a) Mineral wool on top/sides + elastic sealant joint under threshold */}
      <BuildPieceSequence start={t(0.51)} end={t(0.59)} index={0} total={4} active={animDoor} dropY={0.02}>
        <mesh position={[0, -1.038, 0.03]} material={mats.svillMembran}>
          <boxGeometry args={[1.0, 0.014, 0.14]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={t(0.51)} end={t(0.59)} index={1} total={4} active={animDoor} dropY={0.02}>
        <mesh position={[-0.515, 0, 0]} material={mats.insulation}>
          <boxGeometry args={[0.018, 2.1, 0.11]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={t(0.51)} end={t(0.59)} index={2} total={4} active={animDoor} dropY={0.02}>
        <mesh position={[0.515, 0, 0]} material={mats.insulation}>
          <boxGeometry args={[0.018, 2.1, 0.11]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={t(0.51)} end={t(0.59)} index={3} total={4} active={animDoor} dropY={0.02}>
        <mesh position={[0, 1.055, 0]} material={mats.insulation}>
          <boxGeometry args={[1.03, 0.018, 0.11]} />
        </mesh>
      </BuildPieceSequence>

      {/* (4b) 4-sided Exterior Green Wind-Barrier Tape */}
      <BuildPieceSequence start={t(0.59)} end={t(0.65)} index={0} total={4} active={animDoor} dropY={0.02}>
        <mesh position={[0, -1.04, 0.074]} material={mats.tapeGreen}>
          <boxGeometry args={[1.08, 0.036, 0.004]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={t(0.59)} end={t(0.65)} index={1} total={4} active={animDoor} dropY={0.02}>
        <mesh position={[-0.515, 0, 0.072]} material={mats.tapeGreen}>
          <boxGeometry args={[0.04, 2.12, 0.004]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={t(0.59)} end={t(0.65)} index={2} total={4} active={animDoor} dropY={0.02}>
        <mesh position={[0.515, 0, 0.072]} material={mats.tapeGreen}>
          <boxGeometry args={[0.04, 2.12, 0.004]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={t(0.59)} end={t(0.65)} index={3} total={4} active={animDoor} dropY={0.02}>
        <mesh position={[0, 1.06, 0.072]} material={mats.tapeGreen}>
          <boxGeometry args={[1.08, 0.04, 0.004]} />
        </mesh>
      </BuildPieceSequence>

      {/* (4c) 4-sided Interior Blue Vapor-Barrier Tape */}
      <BuildPieceSequence start={t(0.65)} end={t(0.7)} index={0} total={4} active={animDoor} dropY={0.02}>
        <mesh position={[0, -1.04, -0.072]} material={mats.radonMembrane}>
          <boxGeometry args={[1.08, 0.034, 0.004]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={t(0.65)} end={t(0.7)} index={1} total={4} active={animDoor} dropY={0.02}>
        <mesh position={[-0.515, 0, -0.072]} material={mats.radonMembrane}>
          <boxGeometry args={[0.038, 2.12, 0.004]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={t(0.65)} end={t(0.7)} index={2} total={4} active={animDoor} dropY={0.02}>
        <mesh position={[0.515, 0, -0.072]} material={mats.radonMembrane}>
          <boxGeometry args={[0.038, 2.12, 0.004]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={t(0.65)} end={t(0.7)} index={3} total={4} active={animDoor} dropY={0.02}>
        <mesh position={[0, 1.055, -0.072]} material={mats.radonMembrane}>
          <boxGeometry args={[1.08, 0.038, 0.004]} />
        </mesh>
      </BuildPieceSequence>

      {/* (4d) 15° Sloped Aluminum Door Sill Flashing (Terskelbeslag) with Drip Lip & End Upstands (Endeoppbrett) */}
      <BuildPieceSequence start={t(0.7)} end={t(0.74)} index={0} total={1} active={animDoor} dropY={0.04}>
        <group position={[0, -1.042, 0.132]}>
          <mesh rotation={[0.22, 0, 0]} material={mats.roofMetal} castShadow>
            <boxGeometry args={[1.12, 0.012, 0.095]} />
          </mesh>
          <mesh position={[0, -0.02, 0.046]} material={mats.roofMetal}>
            <boxGeometry args={[1.12, 0.022, 0.01]} />
          </mesh>
          <mesh
            position={[-0.554, 0.016, 0]}
            rotation={[0.22, 0, 0]}
            geometry={SHARED_ENVELOPE_GEOMS.doorEndUpstand}
            material={mats.roofMetal}
          />
          <mesh
            position={[0.554, 0.016, 0]}
            rotation={[0.22, 0, 0]}
            geometry={SHARED_ENVELOPE_GEOMS.doorEndUpstand}
            material={mats.roofMetal}
          />
        </group>
      </BuildPieceSequence>

      {/* (5) Door Leaf hung on 3 Security Hinges & Swung Smoothly Shut (hidden in Step 16 for Blower-Door test) */}
      {step < 16 && (
        <group ref={doorLeafPivotRef} position={[0.452, 0, 0.036]}>
          <group position={[-0.452, 0, -0.036]}>
            <mesh position={[0, 0, 0]} material={mats.doorWood} castShadow>
              <boxGeometry args={[0.91, 2.02, 0.068]} />
            </mesh>
            {/* Raised panel trims */}
            <mesh position={[-0.18, -0.45, 0.038]} material={mats.windowFrame}>
              <boxGeometry args={[0.38, 0.72, 0.012]} />
            </mesh>
            <mesh position={[0.18, 0.25, 0]} material={mats.windowGlass}>
              <boxGeometry args={[0.18, 1.1, 0.072]} />
            </mesh>
            {/* Brushed steel handle, lock rosette & Norwegian digital keypad smart-lock (Kodelås) */}
            <mesh position={[-0.35, -0.05, 0.06]} material={mats.boltSteel}>
              <boxGeometry args={[0.13, 0.025, 0.04]} />
            </mesh>
            <mesh position={[-0.39, -0.14, 0.042]} rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
              <cylinderGeometry args={[0.022, 0.022, 0.016, 12]} />
            </mesh>
            <group position={[-0.38, 0.09, 0.044]}>
              <mesh material={mats.stoveIron}>
                <boxGeometry args={[0.052, 0.14, 0.018]} />
              </mesh>
              <mesh position={[0, 0.04, 0.011]} material={mats.cyanLed}>
                <boxGeometry args={[0.028, 0.012, 0.004]} />
              </mesh>
            </group>
          </group>
        </group>
      )}

      {/* Exterior Door Trim Casings (Omramming) + Head Drip Flashing (Overbeslag) + Doorbell Button nailed board-by-board in [trimStart..trimEnd]! */}
      <BuildPieceSequence start={trimStart} end={trimEnd} index={0} total={4} active={animDoor} dropY={0.05}>
        <mesh position={[-0.545, 0.02, 0.094]} material={mats.trimWhite} castShadow>
          <boxGeometry args={[0.095, 2.16, 0.028]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={trimStart} end={trimEnd} index={1} total={4} active={animDoor} dropY={0.05}>
        <mesh position={[0.545, 0.02, 0.094]} material={mats.trimWhite} castShadow>
          <boxGeometry args={[0.095, 2.16, 0.028]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={trimStart} end={trimEnd} index={2} total={4} active={animDoor} dropY={0.05}>
        <mesh position={[0, 1.115, 0.094]} material={mats.trimWhite} castShadow>
          <boxGeometry args={[1.185, 0.095, 0.028]} />
        </mesh>
        {/* Dark Aluminum Door Head Drip Flashing (Overbeslag over ytterdør, TEK17 § 13-9) */}
        <mesh position={[0, 1.17, 0.11]} rotation={[0.2, 0, 0]} material={mats.roofMetal}>
          <boxGeometry args={[1.22, 0.014, 0.095]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={trimStart} end={trimEnd} index={3} total={4} active={animDoor} dropY={0.04}>
        <mesh position={[-0.65, 0.15, 0.105]} material={mats.roofMetal}>
          <boxGeometry args={[0.032, 0.068, 0.022]} />
        </mesh>
      </BuildPieceSequence>
    </group>
  );
};

export const EnvelopeSteps: React.FC<Props> = ({
  step,
  mats,
  layers,
  highlightNewOnly,
  workersEnabled = false,
}) => {
  const halfSpan = 3.9;
  const overhangZ = 0.58;
  const totalRun = halfSpan + overhangZ;
  const pitchRad = (34 * Math.PI) / 180;
  const ridgeRise = halfSpan * Math.tan(pitchRad);
  const eavesY = 4.22;
  const ridgeY = eavesY + ridgeRise;
  const rafterLen = totalRun / Math.cos(pitchRad);
  const roofLengthX = 10.6;

  const getSlopePos = (side: 1 | -1, normalOffset: number): [number, number, number] => {
    const midZ = side * (totalRun / 2);
    const midY = ridgeY - (totalRun / 2) * Math.tan(pitchRad);
    const ny = Math.cos(pitchRad) * normalOffset;
    const nz = side * Math.sin(pitchRad) * normalOffset;
    return [0, midY + ny, midZ + nz];
  };

  const wallGeoms = useMemo(() => {
    // Individual 1200 mm GU-X wind-barrier plates (Byggforsk 523.255) & board-by-board cladding openings in Step 10!
    const frontOpenings: WallOpening2D[] = [
      { x1: -1.7, x2: -0.7, y1: 0.02, y2: 2.1 },
      { x1: 0.9, x2: 2.3, y1: 0.85, y2: 2.1 },
      { x1: 2.7, x2: 4.1, y1: 0.85, y2: 2.1 },
    ];
    const backOpenings: WallOpening2D[] = [
      { x1: 1.2, x2: 2.8, y1: 1.0, y2: 2.1 },
      { x1: -3.5, x2: -2.7, y1: 1.3, y2: 2.1 },
    ];
    const eastOpenings1: WallOpening2D[] = [{ x1: -0.8, x2: 0.8, y1: 0.85, y2: 2.1 }];
    const eastCladOpenings: WallOpening2D[] = [
      { x1: -0.8, x2: 0.8, y1: 0.85, y2: 2.1 },
      { x1: -0.56, x2: 0.56, y1: 3.48, y2: 4.7 },
    ];
    const westCladOpenings: WallOpening2D[] = [{ x1: -0.56, x2: 0.56, y1: 3.48, y2: 4.7 }];

    const makeWallPanels = (span: number, count: number, y1: number, y2: number, openings: WallOpening2D[]) => {
      const stepW = span / count;
      const start = -span / 2;
      return Array.from({ length: count }, (_, i) =>
        slicePanelAroundOpenings(start + i * stepW + 0.003, start + (i + 1) * stepW - 0.003, y1, y2, openings)
      );
    };

    const gableUpperPanels = Array.from({ length: 6 }, (_, i) => {
      const stepZ = 7.84 / 6;
      const z1 = -3.92 + i * stepZ + 0.003;
      const z2 = -3.92 + (i + 1) * stepZ - 0.003;
      return buildGableUpperPanelGeoms(z1, z2, pitchRad);
    });

    return {
      frontOpenings,
      backOpenings,
      eastCladOpenings,
      westCladOpenings,
      frontWB1: makeWallPanels(9.64, 8, 0.02, 2.54, frontOpenings),
      frontWB2: makeWallPanels(9.64, 8, 2.54, 4.22, frontOpenings),
      backWB1: makeWallPanels(9.64, 8, 0.02, 2.54, backOpenings),
      backWB2: makeWallPanels(9.64, 8, 2.54, 4.22, backOpenings),
      eastWB1: makeWallPanels(7.84, 6, 0.02, 2.54, eastOpenings1),
      westWB1: makeWallPanels(7.84, 6, 0.02, 2.54, []),
      gableWB2: gableUpperPanels,
    };
  }, [pitchRad]);

  useEffect(() => {
    return () => {
      wallGeoms.gableWB2.forEach((arr) => arr.forEach((g) => g.dispose()));
    };
  }, [wallGeoms]);

  // 15 Horizontal roof battens & overlapping concrete tile courses ordered from eaves UP to ridge (exact cc 355 mm Norwegian gauge!)
  const battenOffsets = useMemo(() => {
    const arr: number[] = [];
    const count = 15;
    const startD = rafterLen - 0.21;
    const endD = 0.21;
    for (let i = 0; i < count; i++) {
      arr.push(startD - (i / (count - 1)) * (startD - endD));
    }
    return arr;
  }, [rafterLen]);

  // 26 segmented concrete ridge cap tiles (mønepanner cc 410 mm) overlapping along the 10.6 m ridge
  const ridgeCapXs = useMemo(() => {
    const arr: number[] = [];
    const count = 26;
    for (let i = 0; i < count; i++) {
      arr.push(-5.12 + (i / (count - 1)) * 10.24);
    }
    return arr;
  }, []);

  const eavesTipY = ridgeY - totalRun * Math.tan(pitchRad);

  const anim9 = workersEnabled && step === 9;
  const anim10 = workersEnabled && step === 10;
  const anim11 = workersEnabled && step === 11;

  const windowSpecs = useMemo<
    {
      pos: [number, number, number];
      rotY?: number;
      w: number;
      h: number;
      frameStart: number;
      frameEnd: number;
      sealStart: number;
      sealEnd: number;
      trimStart: number;
      trimEnd: number;
    }[]
  >(
    () => [
      { pos: [1.6, 1.475, 3.88], w: 1.4, h: 1.25, frameStart: 0.0, frameEnd: 0.147, sealStart: 0.44, sealEnd: 0.507, trimStart: 0.8, trimEnd: 0.867 },
      { pos: [3.4, 1.475, 3.88], w: 1.4, h: 1.25, frameStart: 0.147, frameEnd: 0.293, sealStart: 0.507, sealEnd: 0.573, trimStart: 0.867, trimEnd: 0.934 },
      { pos: [4.78, 1.475, 0], rotY: Math.PI / 2, w: 1.6, h: 1.25, frameStart: 0.293, frameEnd: 0.44, sealStart: 0.573, sealEnd: 0.64, trimStart: 0.934, trimEnd: 1.0 },
      { pos: [4.78, 4.09, 0], rotY: Math.PI / 2, w: 1.12, h: 1.22, frameStart: 0.0, frameEnd: 0.22, sealStart: 0.62, sealEnd: 0.8, trimStart: 0.8, trimEnd: 0.9 },
      { pos: [2.0, 1.55, -3.88], rotY: Math.PI, w: 1.6, h: 1.1, frameStart: 0.0, frameEnd: 0.22, sealStart: 0.54, sealEnd: 0.64, trimStart: 0.867, trimEnd: 0.934 },
      { pos: [-3.1, 1.7, -3.88], rotY: Math.PI, w: 0.8, h: 0.8, frameStart: 0.22, frameEnd: 0.44, sealStart: 0.44, sealEnd: 0.54, trimStart: 0.8, trimEnd: 0.867 },
      { pos: [-4.78, 4.09, 0], rotY: -Math.PI / 2, w: 1.12, h: 1.22, frameStart: 0.22, frameEnd: 0.44, sealStart: 0.44, sealEnd: 0.62, trimStart: 0.9, trimEnd: 1.0 },
    ],
    []
  );

  return (
    <group name="envelope-phase">
      {/* ================================================================= */}
      {/* STEG 9: Undertak -> Sløyfer & Lekter -> Takstein -> Snøfangere    */}
      {/* ================================================================= */}
      {step >= 9 && layers.roof && (
        <StepGroup stepId={9} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-9-roofing">
            {/* 9.1 Diffusjonsåpent forenklet undertak unrolled smoothly strip-by-strip (0.00..0.08) + 4 green seam tapes unrolled along X (0.08..0.10) */}
            <RealisticRoofUnderlaymentUnroll
              rafterLen={rafterLen}
              roofLengthX={roofLengthX}
              pitchRad={pitchRad}
              ridgeY={ridgeY}
              start={0.0}
              end={0.08}
              active={anim9}
              material={mats.underlayment}
            />
            {([1, -1] as const).map((side) =>
              [3.4, 1.6].map((td, ti) => {
                const tz = side * (td * Math.cos(pitchRad) + Math.sin(pitchRad) * 0.116);
                const ty = ridgeY - td * Math.sin(pitchRad) + Math.cos(pitchRad) * 0.116;
                const tStart = 0.08 + ti * 0.01;
                const tEnd = tStart + 0.01;
                return (
                  <WorkerBuiltElement
                    key={`utape-${side}-${ti}`}
                    start={tStart}
                    end={tEnd}
                    active={anim9}
                    unrollAxis="x"
                    origin={[-roofLengthX / 2, ty, tz]}
                  >
                    <mesh position={[0, ty, tz]} rotation={[side * pitchRad, 0, 0]} material={mats.tapeGreen}>
                      <boxGeometry args={[roofLengthX, 0.004, 0.055]} />
                    </mesh>
                  </WorkerBuiltElement>
                );
              })
            )}

            {/* 9.2A 68 Individual 36×48 mm Sløyfer (17 rafters × lower 2.58 m + upper 2.58 m × 2 slopes) hand-nailed rafter-by-rafter (0.10..0.17) */}
            <HandNailedCounterBattens
              pitchRad={pitchRad}
              ridgeY={ridgeY}
              start={0.1}
              end={0.17}
              active={anim9}
              material={mats.spruceWood}
            />

            {/* 9.2B Spalteventilert Takfotkasse, Forkantbord, Takfotbeslag & Fuglebånd split into 3 × ~3.54 m carpentry sections per slope (0.17..0.23 — ZERO 10.6 m monolith!) */}
            {([1, -1] as const).map((side) =>
              [-3.54, 0, 3.54].map((sx, si) => {
                const fasciaX = si === 0 ? -3.547 : si === 1 ? 0 : 3.547;
                return (
                  <group key={`eaves-sec-${side}-${si}`}>
                    {/* Layer 0 (index 0..2): Inner soffit board (3.538 m) + insect mesh strip */}
                    <BuildPieceSequence start={0.17} end={0.23} index={0 * 3 + si} total={12} active={anim9} dropY={0.06}>
                      <mesh position={[sx, eavesTipY - 0.15, side * (halfSpan + 0.15)]} material={mats.trimWhite} receiveShadow>
                        <boxGeometry args={[3.538, 0.028, 0.28]} />
                      </mesh>
                      <mesh position={[sx, eavesTipY - 0.146, side * (halfSpan + 0.32)]} material={mats.windowFrame}>
                        <boxGeometry args={[3.532, 0.012, 0.045]} />
                      </mesh>
                    </BuildPieceSequence>
                    {/* Layer 1 (index 3..5): Outer soffit board (3.538 m, forming 25 mm ventilated air gap) */}
                    <BuildPieceSequence start={0.17} end={0.23} index={1 * 3 + si} total={12} active={anim9} dropY={0.06}>
                      <mesh position={[sx, eavesTipY - 0.15, side * (halfSpan + 0.48)]} material={mats.trimWhite} receiveShadow>
                        <boxGeometry args={[3.538, 0.028, 0.26]} />
                      </mesh>
                    </BuildPieceSequence>
                    {/* Layer 2 (index 6..8): Painted white fascia board / forkantbord (3.544 m) */}
                    <BuildPieceSequence start={0.17} end={0.23} index={2 * 3 + si} total={12} active={anim9} dropY={0.07}>
                      <mesh position={[fasciaX, eavesTipY - 0.01, side * (totalRun + 0.03)]} material={mats.trimWhite} castShadow>
                        <boxGeometry args={[3.544, 0.3, 0.03]} />
                      </mesh>
                    </BuildPieceSequence>
                    {/* Layer 3 (index 9..11): Metal eaves drip flashing (takfotbeslag) + ventilated bird comb (fuglebånd) */}
                    <BuildPieceSequence start={0.17} end={0.23} index={3 * 3 + si} total={12} active={anim9} dropY={0.06}>
                      <mesh position={[fasciaX, eavesTipY + 0.115, side * (totalRun + 0.055)]} rotation={[side * 0.58, 0, 0]} material={mats.roofMetal}>
                        <boxGeometry args={[3.544, 0.022, 0.16]} />
                      </mesh>
                      <mesh position={[sx, eavesTipY + 0.165, side * (totalRun - 0.02)]} rotation={[side * pitchRad, 0, 0]} material={mats.windowFrame}>
                        <boxGeometry args={[3.532, 0.042, 0.018]} />
                      </mesh>
                    </BuildPieceSequence>
                  </group>
                );
              })
            )}

            {/* 9.2C Rain Gutter Hooks (9 per slope), 3-Section Gutters (3 × 3.57 m) & Hoppers mounted BEFORE taklekter/takstein (0.23..0.26, Byggforsk 544.106) */}
            {([1, -1] as const).map((side) => {
              const gutterOrderXs = side === 1 ? [-3.57, 0, 3.57] : [3.57, 0, -3.57];
              const hopperX = side === 1 ? 4.92 : -4.92;
              return (
                <group key={`gutter-sys-${side}`}>
                  {[-4.8, -3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6, 4.8].map((hx, hi) => (
                    <BuildPieceSequence
                      key={`gh-${side}-${hx}`}
                      start={0.23}
                      end={0.26}
                      index={hi}
                      total={13}
                      active={anim9}
                      dropY={0.05}
                    >
                      <mesh
                        position={[hx, eavesTipY + 0.03, side * (totalRun + 0.095)]}
                        geometry={SHARED_ENVELOPE_GEOMS.gutterHook}
                        material={mats.roofMetal}
                      />
                    </BuildPieceSequence>
                  ))}
                  {gutterOrderXs.map((gx, gi) => (
                    <BuildPieceSequence
                      key={`gut-${side}-${gx}`}
                      start={0.23}
                      end={0.26}
                      index={9 + gi}
                      total={13}
                      active={anim9}
                      dropY={0.07}
                    >
                      <group>
                        <mesh
                          position={[gx, eavesTipY + 0.02, side * (totalRun + 0.1)]}
                          rotation={[0, 0, Math.PI / 2]}
                          geometry={SHARED_ENVELOPE_GEOMS.gutterSection}
                          material={mats.roofMetal}
                          castShadow
                        />
                        {gx < -1 && (
                          <mesh position={[-roofLengthX / 2 - 0.05, eavesTipY + 0.02, side * (totalRun + 0.1)]} material={mats.roofMetal}>
                            <boxGeometry args={[0.015, 0.075, 0.13]} />
                          </mesh>
                        )}
                        {gx > 1 && (
                          <mesh position={[roofLengthX / 2 + 0.05, eavesTipY + 0.02, side * (totalRun + 0.1)]} material={mats.roofMetal}>
                            <boxGeometry args={[0.015, 0.075, 0.13]} />
                          </mesh>
                        )}
                        {gx === 0 &&
                          [-1.785, 1.785].map((jx, ji) => (
                            <mesh
                              key={`gj-${side}-${ji}`}
                              position={[jx, eavesTipY + 0.02, side * (totalRun + 0.1)]}
                              rotation={[0, 0, Math.PI / 2]}
                              geometry={SHARED_ENVELOPE_GEOMS.gutterJoint}
                              material={mats.roofMetal}
                            />
                          ))}
                      </group>
                    </BuildPieceSequence>
                  ))}
                  <BuildPieceSequence start={0.23} end={0.26} index={12} total={13} active={anim9} dropY={0.06}>
                    <mesh position={[hopperX, eavesTipY - 0.03, side * (totalRun + 0.1)]} material={mats.roofMetal}>
                      <cylinderGeometry args={[0.065, 0.044, 0.14, 12]} />
                    </mesh>
                  </BuildPieceSequence>
                </group>
              );
            })}

            {/* 9.2D 90 Individual Staggered 36×48 Taklekter (0.26..0.385) + Wooden 355 mm Lektemål Jig + 3 × 3.53 m Mønelekter (0.385..0.40) */}
            <HandNailedRoofBattens
              pitchRad={pitchRad}
              ridgeY={ridgeY}
              battenStart={0.26}
              battenEnd={0.385}
              ridgeStart={0.385}
              ridgeEnd={0.4}
              active={anim9}
              material={mats.spruceWood}
            />

            {/* 9.3A Individual Concrete Roof Tiles laid ONE-BY-ONE (right-to-left, eaves-to-ridge) directly by Lars (South) & Eirik (North) (0.40..0.78)! */}
            <TileByTileRoof
              battenOffsets={battenOffsets}
              roofLengthX={roofLengthX}
              pitchRad={pitchRad}
              ridgeY={ridgeY}
              start={0.4}
              end={0.78}
              active={anim9}
              material={mats.roofTile}
            />

            {/* 9.3B Ridge Roll (0.78..0.795) + 26 Ridge Cap Tiles (0.795..0.83) + 2 Apex Caps, 3 Roof Vent Cowls & Chimney Flashing (0.82..0.84) */}
            <WorkerBuiltElement start={0.78} end={0.795} active={anim9} unrollAxis="x" origin={[-roofLengthX / 2 - 0.01, ridgeY + 0.215, 0]}>
              <mesh position={[0, ridgeY + 0.215, 0]} material={mats.roofMetal}>
                <boxGeometry args={[roofLengthX + 0.02, 0.03, 0.28]} />
              </mesh>
            </WorkerBuiltElement>
            {ridgeCapXs.map((rx, ri) => (
              <BuildPieceSequence
                key={`rcap-${ri}`}
                start={0.795}
                end={0.83}
                index={ri}
                total={ridgeCapXs.length}
                active={anim9}
                dropY={0.06}
              >
                <mesh
                  position={[rx, ridgeY + 0.175 + (ri % 2) * 0.005, 0]}
                  rotation={[0, 0, Math.PI / 2]}
                  geometry={SHARED_ENVELOPE_GEOMS.ridgeCapTile}
                  material={mats.roofTile}
                  castShadow
                />
              </BuildPieceSequence>
            ))}
            {[-roofLengthX / 2, roofLengthX / 2].map((ax, ai) => (
              <BuildPieceSequence key={`apex-${ai}`} start={0.825} end={0.84} index={ai} total={2} active={anim9} dropY={0.06}>
                <mesh position={[ax, ridgeY + 0.24, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.11, 0.24, 0.36]} />
                </mesh>
              </BuildPieceSequence>
            ))}
            <BuildPieceSequence start={0.82} end={0.84} index={0} total={4} active={anim9} dropY={0.08}>
              <group position={[-1.1, ridgeY - 1.65 * Math.tan(pitchRad) + 0.16, -1.65]}>
                <mesh rotation={[-pitchRad, 0, 0]} material={mats.roofMetal}>
                  <boxGeometry args={[0.42, 0.025, 0.48]} />
                </mesh>
                <mesh position={[0, 0.34, 0]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.11, 0.125, 0.62, 14]} />
                </mesh>
                <mesh position={[0, 0.68, 0]} material={mats.roofMetal} castShadow>
                  <coneGeometry args={[0.22, 0.16, 14]} />
                </mesh>
                <mesh position={[0, 0.34, 0.36]} rotation={[-pitchRad, 0, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.38, 0.18, 0.035]} />
                </mesh>
              </group>
            </BuildPieceSequence>
            {/* Insulated Ø110 Radon Exhaust Roof Stack & Rain Cowl (Radonhatt + snøbryter, Byggforsk 520.706 / TEK17 § 13-5) aligned directly over Step 2 radon riser at X = -0.85, Z = -3.15! */}
            <BuildPieceSequence start={0.82} end={0.84} index={1} total={4} active={anim9} dropY={0.08}>
              <group name="radon-roof-cowl" position={[-0.85, ridgeY - 3.15 * Math.tan(pitchRad) + 0.18, -3.15]}>
                <mesh rotation={[-pitchRad, 0, 0]} material={mats.roofMetal}>
                  <boxGeometry args={[0.36, 0.025, 0.42]} />
                </mesh>
                <mesh position={[0, 0.28, 0]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.075, 0.085, 0.52, 14]} />
                </mesh>
                <mesh position={[0, 0.56, 0]} material={mats.roofMetal} castShadow>
                  <coneGeometry args={[0.16, 0.12, 14]} />
                </mesh>
                {/* Uphill snow-guard hood protecting radon roof stack from sliding North-slope snow */}
                <mesh position={[0, 0.24, 0.32]} rotation={[-pitchRad, 0, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.32, 0.15, 0.03]} />
                </mesh>
              </group>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.82} end={0.84} index={2} total={4} active={anim9} dropY={0.08}>
              <group position={[-2.9, ridgeY - 2.55 * Math.tan(pitchRad) + 0.22, 2.55]}>
                <mesh rotation={[pitchRad, 0, 0]} material={mats.roofMetal}>
                  <boxGeometry args={[0.38, 0.025, 0.44]} />
                </mesh>
                <mesh position={[0, 0.34, 0]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.085, 0.095, 0.6, 14]} />
                </mesh>
                <mesh position={[0, 0.66, 0]} material={mats.roofMetal} castShadow>
                  <coneGeometry args={[0.18, 0.13, 14]} />
                </mesh>
                {/* Uphill V-shaped steel snow splitter (Snøbryter) protecting South roof soil-stack vent hood from sliding snow (Byggforsk 544.103!) */}
                <mesh position={[-0.12, 0.34, -0.36]} rotation={[pitchRad, 0.52, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.28, 0.16, 0.028]} />
                </mesh>
                <mesh position={[0.12, 0.34, -0.36]} rotation={[pitchRad, -0.52, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.28, 0.16, 0.028]} />
                </mesh>
              </group>
            </BuildPieceSequence>
            {/* Dark-Grey Metal Chimney Roof Flashing (Pipebeslag: takgjennomføringskrage + skjørt) + Uphill V-Shaped Snow Splitter (Byggforsk 544.103 / 552.135) */}
            <BuildPieceSequence start={0.82} end={0.84} index={3} total={4} active={anim9} dropY={0.08}>
              <group name="chimney-flashing" position={[1.2, ridgeY - 0.6 * Math.tan(pitchRad) + 0.21, -0.6]}>
                {/* Sloped Roof Flashing Apron / Skjørt sealing over North-slope concrete tiles */}
                <mesh rotation={[-pitchRad, 0, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.78, 0.026, 0.9]} />
                </mesh>
                {/* 4-Sided Vertical Chimney Flashing Collar (Takgjennomføringskrage) + Top Counter-Flashing Rim */}
                <mesh position={[0, 0.2, 0.26]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.56, 0.36, 0.026]} />
                </mesh>
                <mesh position={[0, 0.2, -0.26]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.56, 0.36, 0.026]} />
                </mesh>
                <mesh position={[-0.267, 0.2, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.026, 0.36, 0.54]} />
                </mesh>
                <mesh position={[0.267, 0.2, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.026, 0.36, 0.54]} />
                </mesh>
                <mesh position={[0, 0.385, 0.27]} material={mats.roofMetal}>
                  <boxGeometry args={[0.58, 0.026, 0.036]} />
                </mesh>
                <mesh position={[0, 0.385, -0.27]} material={mats.roofMetal}>
                  <boxGeometry args={[0.58, 0.026, 0.036]} />
                </mesh>
                <mesh position={[-0.272, 0.385, 0]} material={mats.roofMetal}>
                  <boxGeometry args={[0.036, 0.026, 0.56]} />
                </mesh>
                <mesh position={[0.272, 0.385, 0]} material={mats.roofMetal}>
                  <boxGeometry args={[0.036, 0.026, 0.56]} />
                </mesh>
              </group>
              <group name="chimney-snow-splitter" position={[1.2, ridgeY - 0.24 * Math.tan(pitchRad) + 0.24, -0.24]}>
                <mesh position={[-0.16, 0.06, 0]} rotation={[-pitchRad, -0.52, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.38, 0.19, 0.03]} />
                </mesh>
                <mesh position={[0.16, 0.06, 0]} rotation={[-pitchRad, 0.52, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.38, 0.19, 0.03]} />
                </mesh>
              </group>
            </BuildPieceSequence>

            {/* 9.3C Gable Overhang Soffit (Underkledning), Inner Vindski, Outer Dekkbord & Vindskibeslag split into 2 × ~2.76 m lengths per rake = 16 hand-nailed pieces on West (Lars) + 16 on East (Eirik) in parallel (0.84..0.92)! */}
            {[-roofLengthX / 2, roofLengthX / 2].map((vx) => {
              const gSign = Math.sign(vx);
              const layersSpec = [
                { key: 'soffit', x: vx - gSign * 0.23, nOff: -0.132, w: 0.48, h: 0.024, len: rafterLen + 0.08, mat: mats.trimWhite, cast: false },
                { key: 'inner', x: vx, nOff: 0.085, w: 0.042, h: 0.38, len: rafterLen + 0.12, mat: mats.trimWhite, cast: true },
                { key: 'outer', x: vx + gSign * 0.032, nOff: 0.145, w: 0.032, h: 0.26, len: rafterLen + 0.13, mat: mats.trimWhite, cast: true },
                { key: 'cap', x: vx + gSign * 0.015, nOff: 0.275, w: 0.105, h: 0.026, len: rafterLen + 0.15, mat: mats.roofMetal, cast: true },
              ];
              return (
                <group key={`gable-barge-${vx}`}>
                  {([1, -1] as const).map((side, si) =>
                    layersSpec.map((ls, li) =>
                      ([0, 1] as const).map((half) => {
                        const dCenter = rafterLen / 2 + (half === 0 ? ls.len / 4 : -ls.len / 4);
                        const cy = ridgeY - dCenter * Math.sin(pitchRad) + Math.cos(pitchRad) * ls.nOff;
                        const cz = side * (dCenter * Math.cos(pitchRad) + Math.sin(pitchRad) * ls.nOff);
                        const halfLen = ls.len / 2 - 0.002;
                        const seqIndex = si * 8 + li * 2 + half;
                        return (
                          <BuildPieceSequence
                            key={`vpiece-${vx}-${side}-${ls.key}-${half}`}
                            start={0.84}
                            end={0.92}
                            index={seqIndex}
                            total={16}
                            active={anim9}
                            dropY={0.07}
                          >
                            <mesh
                              position={[ls.x, cy, cz]}
                              rotation={[side * pitchRad, 0, 0]}
                              material={ls.mat}
                              castShadow={ls.cast}
                              receiveShadow={!ls.cast}
                            >
                              <boxGeometry args={[ls.w, ls.h, halfLen]} />
                            </mesh>
                          </BuildPieceSequence>
                        );
                      })
                    )
                  )}
                </group>
              );
            })}

            {/* 9.4 Snow Guards: South + North in parallel (0.92..0.96) & Roof Ladder: 2 rails + 12 rungs + sweep platform (0.96..1.00) */}
            <group name="snow-guards">
              {[-3.9, -2.7, -1.5, -0.3, 0.9, 2.1, 3.3].map((bx, bi) => (
                <BuildPieceSequence key={`sgb-${bx}`} start={0.92} end={0.946} index={bi} total={7} active={anim9} dropY={0.06}>
                  <mesh
                    position={[bx, eavesTipY + 0.62, totalRun - 0.56]}
                    rotation={[pitchRad, 0, 0]}
                    geometry={SHARED_ENVELOPE_GEOMS.snowBracket}
                    material={mats.roofMetal}
                  />
                </BuildPieceSequence>
              ))}
              {[0.25, 0.34].map((hOff, idx) => (
                <BuildPieceSequence key={`sg-${idx}`} start={0.946} end={0.96} index={idx} total={2} active={anim9} dropY={0.06}>
                  <mesh
                    position={[-0.25, eavesTipY + hOff + 0.38, totalRun - 0.55]}
                    rotation={[0, 0, Math.PI / 2]}
                    material={mats.roofMetal}
                    castShadow
                  >
                    <cylinderGeometry args={[0.018, 0.018, 7.9, 8]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              {/* North-Slope Snow Guard protecting Exterior NEK 399 Utility Cabinet & Rear Walkway (Byggforsk 544.103 / TEK17 § 10-3) */}
              {[-1.2, 0.2, 1.6, 3.0].map((bx, idx) => (
                <BuildPieceSequence key={`sgbn-${bx}`} start={0.92} end={0.946} index={idx} total={4} active={anim9} dropY={0.06}>
                  <mesh
                    position={[bx, eavesTipY + 0.62, -(totalRun - 0.56)]}
                    rotation={[-pitchRad, 0, 0]}
                    geometry={SHARED_ENVELOPE_GEOMS.snowBracket}
                    material={mats.roofMetal}
                  />
                </BuildPieceSequence>
              ))}
              {[0.25, 0.34].map((hOff, idx) => (
                <BuildPieceSequence key={`sgn-${idx}`} start={0.946} end={0.96} index={idx} total={2} active={anim9} dropY={0.06}>
                  <mesh
                    position={[0.9, eavesTipY + hOff + 0.38, -(totalRun - 0.55)]}
                    rotation={[0, 0, Math.PI / 2]}
                    material={mats.roofMetal}
                    castShadow
                  >
                    <cylinderGeometry args={[0.018, 0.018, 4.6, 8]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
            </group>
            <group name="roof-ladder" position={[1.85, 0, 0]}>
              {[-0.2, 0.2].map((lx, ri) => {
                const p = getSlopePos(1, 0.28);
                return (
                  <BuildPieceSequence key={`rl-${lx}`} start={0.96} end={0.968} index={ri} total={2} active={anim9} dropY={0.08}>
                    <mesh position={[lx, p[1], p[2]]} rotation={[pitchRad, 0, 0]} material={mats.roofMetal}>
                      <boxGeometry args={[0.028, 0.04, rafterLen - 0.5]} />
                    </mesh>
                  </BuildPieceSequence>
                );
              })}
              {LADDER_RUNG_INDICES.map((idx) => {
                const d = 0.6 + idx * 0.36;
                const z = d * Math.cos(pitchRad) + Math.sin(pitchRad) * 0.28;
                const y = ridgeY - d * Math.sin(pitchRad) + Math.cos(pitchRad) * 0.28;
                return (
                  <BuildPieceSequence
                    key={`rung-${idx}`}
                    start={0.968}
                    end={0.99}
                    index={idx}
                    total={LADDER_RUNG_INDICES.length}
                    active={anim9}
                    dropY={0.05}
                  >
                    <mesh position={[0, y, z]} geometry={SHARED_ENVELOPE_GEOMS.ladderRung} material={mats.roofMetal} />
                  </BuildPieceSequence>
                );
              })}
              <BuildPieceSequence start={0.99} end={1.0} index={0} total={1} active={anim9} dropY={0.08}>
                <group position={[-0.35, ridgeY - 0.52 * Math.sin(pitchRad) + 0.32, 0.52 * Math.cos(pitchRad) + 0.24]}>
                  <mesh material={mats.roofMetal} castShadow>
                    <boxGeometry args={[1.15, 0.032, 0.32]} />
                  </mesh>
                  <mesh position={[-0.42, -0.1, -0.05]} material={mats.roofMetal}>
                    <boxGeometry args={[0.04, 0.2, 0.24]} />
                  </mesh>
                  <mesh position={[0.42, -0.1, -0.05]} material={mats.roofMetal}>
                    <boxGeometry args={[0.04, 0.2, 0.24]} />
                  </mesh>
                  {/* Mandatory Sweep Platform Safety Handrail & Fall-Arrest Anchor Rail on Downhill Side (Byggforsk 544.103 / Arbeidstilsynet!) */}
                  {[-0.52, 0.52].map((px, pi) => (
                    <mesh key={`fbrp-${pi}`} position={[px, 0.48, 0.14]} material={mats.roofMetal} castShadow>
                      <cylinderGeometry args={[0.016, 0.016, 0.96, 8]} />
                    </mesh>
                  ))}
                  <mesh position={[0, 0.95, 0.14]} rotation={[0, 0, Math.PI / 2]} material={mats.roofMetal} castShadow>
                    <cylinderGeometry args={[0.018, 0.018, 1.08, 8]} />
                  </mesh>
                  <mesh position={[0, 0.5, 0.14]} rotation={[0, 0, Math.PI / 2]} material={mats.roofMetal}>
                    <cylinderGeometry args={[0.014, 0.014, 1.08, 8]} />
                  </mesh>
                </group>
                {/* Galvanized Roof-Ladder Ridge Anchor Bracket (Mønebøyle) & Twin Red EN 795 Fall-Arrest Anchor Loops near Ridge (Byggforsk 544.103 / Arbeidstilsynet!) */}
                <mesh position={[0, ridgeY + 0.25, 0.05]} material={mats.galvanizedSteel} castShadow>
                  <boxGeometry args={[0.44, 0.05, 0.36]} />
                </mesh>
                {[-3.4, 2.6].map((ax, ai) => (
                  <group key={`en795-${ai}`} position={[ax - 1.85, ridgeY + 0.24, 0.16]}>
                    <mesh material={mats.blowerDoorRed} castShadow>
                      <torusGeometry args={[0.055, 0.014, 8, 16]} />
                    </mesh>
                    <mesh position={[0, -0.05, 0]} material={mats.galvanizedSteel}>
                      <boxGeometry args={[0.09, 0.03, 0.09]} />
                    </mesh>
                  </group>
                ))}
              </BuildPieceSequence>
            </group>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 10: Vindsperre (plate for plate!) -> Tape -> Musebånd -> Lekter -> Kledning */}
      {/* ================================================================= */}
      {step >= 10 && layers.membranes && (
        <StepGroup stepId={10} currentStep={step} highlightNewOnly={highlightNewOnly}>
          {/* 10.1 Individual 1200 mm 9 mm GU-X Wind-Barrier Plates installed PLATE-BY-PLATE:
              1st floor (0.00..0.22) -> 2nd floor & gables (0.22..0.36) -> Green acrylic seam/floor-junction/window tapes (0.36..0.46)! */}
          <group name="step-10-wind-barrier">
            {/* FRONT 1. etg (8 plates, 0.00..0.22) & 2. etg (8 plates, 0.22..0.36) */}
            {wallGeoms.frontWB1.map((rects, idx) => (
              <BuildPieceSequence key={`wb-f1-${idx}`} start={0.0} end={0.22} index={idx} total={8} active={anim10} dropY={0.08}>
                {rects.map((r, ri) => (
                  <mesh key={`f1r-${ri}`} position={[r.cx, r.cy, 3.908]} material={mats.windBarrier} castShadow receiveShadow>
                    <boxGeometry args={[r.w, r.h, 0.012]} />
                  </mesh>
                ))}
              </BuildPieceSequence>
            ))}
            {wallGeoms.frontWB2.map((rects, idx) => (
              <BuildPieceSequence key={`wb-f2-${idx}`} start={0.22} end={0.36} index={idx} total={8} active={anim10} dropY={0.08}>
                {rects.map((r, ri) => (
                  <mesh key={`f2r-${ri}`} position={[r.cx, r.cy, 3.908]} material={mats.windBarrier} castShadow receiveShadow>
                    <boxGeometry args={[r.w, r.h, 0.012]} />
                  </mesh>
                ))}
              </BuildPieceSequence>
            ))}
            {/* Horizontal floor-junction wind-barrier tape (Y = 2.54, Byggforsk 522.351!) + vertical cc 1200 seam tapes */}
            <BuildPieceSequence start={0.36} end={0.46} index={0} total={14} active={anim10} dropY={0.03}>
              <mesh position={[0, 2.54, 3.918]} material={mats.tapeGreen}>
                <boxGeometry args={[9.64, 0.06, 0.004]} />
              </mesh>
            </BuildPieceSequence>
            {[-3.6, -2.4, 0.0, 2.4, 4.35].map((x, idx) => (
              <BuildPieceSequence key={`tape-f-${x}`} start={0.36} end={0.46} index={1 + idx} total={14} active={anim10} dropY={0.04}>
                <mesh position={[x, 2.1, 3.918]} geometry={SHARED_ENVELOPE_GEOMS.wbSeamTapeFront} material={mats.tapeGreen} />
              </BuildPieceSequence>
            ))}
            {[
              { pos: [1.6, 1.475, 3.919] as [number, number, number], w: 1.4, h: 1.25 },
              { pos: [3.4, 1.475, 3.919] as [number, number, number], w: 1.4, h: 1.25 },
            ].map((wt, wi) => (
              <group key={`wtape-f-${wi}`} position={wt.pos}>
                <BuildPieceSequence start={0.36} end={0.46} index={6 + wi * 4 + 0} total={14} active={anim10} dropY={0.03}>
                  <mesh position={[0, -wt.h / 2 - 0.028, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[wt.w + 0.12, 0.06, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.36} end={0.46} index={6 + wi * 4 + 1} total={14} active={anim10} dropY={0.03}>
                  <mesh position={[-wt.w / 2 - 0.028, 0, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[0.06, wt.h + 0.08, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.36} end={0.46} index={6 + wi * 4 + 2} total={14} active={anim10} dropY={0.03}>
                  <mesh position={[wt.w / 2 + 0.028, 0, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[0.06, wt.h + 0.08, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.36} end={0.46} index={6 + wi * 4 + 3} total={14} active={anim10} dropY={0.03}>
                  <mesh position={[0, wt.h / 2 + 0.028, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[wt.w + 0.12, 0.06, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
              </group>
            ))}

            {/* EAST GABLE 1. etg (6 plates, 0.00..0.22) & 2. etg + gable triangle (6 plates, 0.22..0.36) */}
            {wallGeoms.eastWB1.map((rects, idx) => (
              <BuildPieceSequence key={`wb-e1-${idx}`} start={0.0} end={0.22} index={idx} total={6} active={anim10} dropY={0.08}>
                {rects.map((r, ri) => (
                  <mesh key={`e1r-${ri}`} position={[4.808, r.cy, r.cx]} material={mats.windBarrier} castShadow receiveShadow>
                    <boxGeometry args={[0.012, r.h, r.w]} />
                  </mesh>
                ))}
              </BuildPieceSequence>
            ))}
            {wallGeoms.gableWB2.map((geoms, idx) => (
              <BuildPieceSequence key={`wb-e2-${idx}`} start={0.22} end={0.36} index={idx} total={6} active={anim10} dropY={0.08}>
                {geoms.map((g, gi) => (
                  <mesh key={`e2g-${gi}`} position={[4.802, 0.02, 0]} rotation={[0, -Math.PI / 2, 0]} geometry={g} material={mats.windBarrier} castShadow />
                ))}
              </BuildPieceSequence>
            ))}
            {/* Horizontal floor-junction + vertical cc 1200 mm GU-X Acrylic Seam Tape on East Wall */}
            <BuildPieceSequence start={0.36} end={0.46} index={0} total={13} active={anim10} dropY={0.03}>
              <mesh position={[4.817, 2.54, 0]} material={mats.tapeGreen}>
                <boxGeometry args={[0.004, 0.06, 7.84]} />
              </mesh>
            </BuildPieceSequence>
            {[-2.4, -1.2, 1.2, 2.4].map((tz, idx) => (
              <BuildPieceSequence key={`tape-e-${tz}`} start={0.36} end={0.46} index={1 + idx} total={13} active={anim10} dropY={0.04}>
                <mesh position={[4.817, 2.1, tz]} geometry={SHARED_ENVELOPE_GEOMS.wbSeamTapeSide} material={mats.tapeGreen} />
              </BuildPieceSequence>
            ))}
            {[
              { pos: [4.819, 1.475, 0] as [number, number, number], w: 1.6, h: 1.25 },
              { pos: [4.819, 4.09, 0] as [number, number, number], w: 1.12, h: 1.22 },
            ].map((wt, wi) => (
              <group key={`wtape-e-${wi}`} position={wt.pos} rotation={[0, Math.PI / 2, 0]}>
                <BuildPieceSequence start={0.36} end={0.46} index={5 + wi * 4 + 0} total={13} active={anim10} dropY={0.03}>
                  <mesh position={[0, -wt.h / 2 - 0.028, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[wt.w + 0.12, 0.06, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.36} end={0.46} index={5 + wi * 4 + 1} total={13} active={anim10} dropY={0.03}>
                  <mesh position={[-wt.w / 2 - 0.028, 0, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[0.06, wt.h + 0.08, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.36} end={0.46} index={5 + wi * 4 + 2} total={13} active={anim10} dropY={0.03}>
                  <mesh position={[wt.w / 2 + 0.028, 0, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[0.06, wt.h + 0.08, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.36} end={0.46} index={5 + wi * 4 + 3} total={13} active={anim10} dropY={0.03}>
                  <mesh position={[0, wt.h / 2 + 0.028, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[wt.w + 0.12, 0.06, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
              </group>
            ))}

            {/* BACK / NORTH 1. etg (8 plates, 0.00..0.22) & 2. etg (8 plates, 0.22..0.36) */}
            {wallGeoms.backWB1.map((rects, idx) => (
              <BuildPieceSequence key={`wb-b1-${idx}`} start={0.0} end={0.22} index={idx} total={8} active={anim10} dropY={0.08}>
                {rects.map((r, ri) => (
                  <mesh key={`b1r-${ri}`} position={[r.cx, r.cy, -3.908]} material={mats.windBarrier} castShadow receiveShadow>
                    <boxGeometry args={[r.w, r.h, 0.012]} />
                  </mesh>
                ))}
              </BuildPieceSequence>
            ))}
            {wallGeoms.backWB2.map((rects, idx) => (
              <BuildPieceSequence key={`wb-b2-${idx}`} start={0.22} end={0.36} index={idx} total={8} active={anim10} dropY={0.08}>
                {rects.map((r, ri) => (
                  <mesh key={`b2r-${ri}`} position={[r.cx, r.cy, -3.908]} material={mats.windBarrier} castShadow receiveShadow>
                    <boxGeometry args={[r.w, r.h, 0.012]} />
                  </mesh>
                ))}
              </BuildPieceSequence>
            ))}
            <BuildPieceSequence start={0.36} end={0.46} index={0} total={14} active={anim10} dropY={0.03}>
              <mesh position={[0, 2.54, -3.918]} material={mats.tapeGreen}>
                <boxGeometry args={[9.64, 0.06, 0.004]} />
              </mesh>
            </BuildPieceSequence>
            {[-3.9, -1.8, -0.6, 0.6, 3.6].map((tx, idx) => (
              <BuildPieceSequence key={`tape-b-${tx}`} start={0.36} end={0.46} index={1 + idx} total={14} active={anim10} dropY={0.04}>
                <mesh position={[tx, 2.1, -3.918]} geometry={SHARED_ENVELOPE_GEOMS.wbSeamTapeFront} material={mats.tapeGreen} />
              </BuildPieceSequence>
            ))}
            {[
              { pos: [2.0, 1.55, -3.919] as [number, number, number], w: 1.6, h: 1.1 },
              { pos: [-3.1, 1.7, -3.919] as [number, number, number], w: 0.8, h: 0.8 },
            ].map((wt, wi) => (
              <group key={`wtape-b-${wi}`} position={wt.pos} rotation={[0, Math.PI, 0]}>
                <BuildPieceSequence start={0.36} end={0.46} index={6 + wi * 4 + 0} total={14} active={anim10} dropY={0.03}>
                  <mesh position={[0, -wt.h / 2 - 0.028, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[wt.w + 0.12, 0.06, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.36} end={0.46} index={6 + wi * 4 + 1} total={14} active={anim10} dropY={0.03}>
                  <mesh position={[-wt.w / 2 - 0.028, 0, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[0.06, wt.h + 0.08, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.36} end={0.46} index={6 + wi * 4 + 2} total={14} active={anim10} dropY={0.03}>
                  <mesh position={[wt.w / 2 + 0.028, 0, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[0.06, wt.h + 0.08, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.36} end={0.46} index={6 + wi * 4 + 3} total={14} active={anim10} dropY={0.03}>
                  <mesh position={[0, wt.h / 2 + 0.028, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[wt.w + 0.12, 0.06, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
              </group>
            ))}

            {/* WEST GABLE 1. etg (6 plates, 0.00..0.22) & 2. etg + gable triangle (6 plates, 0.22..0.36) */}
            {wallGeoms.westWB1.map((rects, idx) => (
              <BuildPieceSequence key={`wb-w1-${idx}`} start={0.0} end={0.22} index={idx} total={6} active={anim10} dropY={0.08}>
                {rects.map((r, ri) => (
                  <mesh key={`w1r-${ri}`} position={[-4.82, r.cy, r.cx]} material={mats.windBarrier} castShadow receiveShadow>
                    <boxGeometry args={[0.012, r.h, r.w]} />
                  </mesh>
                ))}
              </BuildPieceSequence>
            ))}
            {wallGeoms.gableWB2.map((geoms, idx) => (
              <BuildPieceSequence key={`wb-w2-${idx}`} start={0.22} end={0.36} index={idx} total={6} active={anim10} dropY={0.08}>
                {geoms.map((g, gi) => (
                  <mesh key={`w2g-${gi}`} position={[-4.814, 0.02, 0]} rotation={[0, -Math.PI / 2, 0]} geometry={g} material={mats.windBarrier} castShadow />
                ))}
              </BuildPieceSequence>
            ))}
            <BuildPieceSequence start={0.36} end={0.46} index={0} total={9} active={anim10} dropY={0.03}>
              <mesh position={[-4.829, 2.54, 0]} material={mats.tapeGreen}>
                <boxGeometry args={[0.004, 0.06, 7.84]} />
              </mesh>
            </BuildPieceSequence>
            {[-2.4, -1.2, 1.2, 2.4].map((tz, idx) => (
              <BuildPieceSequence key={`tape-w-${tz}`} start={0.36} end={0.46} index={1 + idx} total={9} active={anim10} dropY={0.04}>
                <mesh position={[-4.829, 2.1, tz]} geometry={SHARED_ENVELOPE_GEOMS.wbSeamTapeSide} material={mats.tapeGreen} />
              </BuildPieceSequence>
            ))}
            <group position={[-4.829, 4.09, 0]} rotation={[0, -Math.PI / 2, 0]}>
              <BuildPieceSequence start={0.36} end={0.46} index={5} total={9} active={anim10} dropY={0.03}>
                <mesh position={[0, -1.22 / 2 - 0.028, 0]} material={mats.tapeGreen}>
                  <boxGeometry args={[1.12 + 0.12, 0.06, 0.005]} />
                </mesh>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.36} end={0.46} index={6} total={9} active={anim10} dropY={0.03}>
                <mesh position={[-1.12 / 2 - 0.028, 0, 0]} material={mats.tapeGreen}>
                  <boxGeometry args={[0.06, 1.22 + 0.08, 0.005]} />
                </mesh>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.36} end={0.46} index={7} total={9} active={anim10} dropY={0.03}>
                <mesh position={[1.12 / 2 + 0.028, 0, 0]} material={mats.tapeGreen}>
                  <boxGeometry args={[0.06, 1.22 + 0.08, 0.005]} />
                </mesh>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.36} end={0.46} index={8} total={9} active={anim10} dropY={0.03}>
                <mesh position={[0, 1.22 / 2 + 0.028, 0]} material={mats.tapeGreen}>
                  <boxGeometry args={[1.12 + 0.12, 0.06, 0.005]} />
                </mesh>
              </BuildPieceSequence>
            </group>
            {/* 4 Continuous Corner Wind-Barrier Acrylic Seal Tapes (Hjørnetape på vindsperre, Byggforsk 523.255 / TEK17 § 14-3!) */}
            {(
              [
                [4.815, 2.12, 3.915],
                [-4.815, 2.12, 3.915],
                [4.815, 2.12, -3.915],
                [-4.815, 2.12, -3.915],
              ] as [number, number, number][]
            ).map((pos, ci) => (
              <BuildPieceSequence key={`wb-ctape-${ci}`} start={0.38} end={0.46} index={ci} total={4} active={anim10} dropY={0.04}>
                <mesh position={pos} material={mats.tapeGreen}>
                  <boxGeometry args={[0.065, 4.18, 0.065]} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {/* 4 Sloped Gable-to-Underlayment Wind-Barrier Seal Tapes along East & West 34° Gable Rakes (Byggforsk 523.255 / 525.106!) */}
            {([4.818, -4.828] as const).map((gx, gi) =>
              ([1, -1] as const).map((side, si) => (
                <BuildPieceSequence key={`wb-gtape-${gi}-${si}`} start={0.4} end={0.46} index={gi * 2 + si} total={4} active={anim10} dropY={0.03}>
                  <mesh
                    position={[gx, 5.51, side * 1.96]}
                    rotation={[side * pitchRad, 0, 0]}
                    material={mats.tapeGreen}
                  >
                    <boxGeometry args={[0.006, 0.065, 4.68]} />
                  </mesh>
                </BuildPieceSequence>
              ))
            )}
          </group>
        </StepGroup>
      )}

      {/* 10.2 Perforated Steel Mouse Guard (Musebånd) screwed 1:1 on all 4 facades (0.46..0.56) */}
      {step >= 10 && layers.fasteners && (
        <StepGroup stepId={10} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-10-museband">
            <WorkerBuiltElement start={0.46} end={0.51} active={anim10} unrollAxis="x" origin={[-4.86, 0.04, 3.93]}>
              <mesh position={[-2.43, 0.04, 3.93]} material={mats.galvanizedSteel}>
                <boxGeometry args={[4.86, 0.05, 0.032]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.51} end={0.56} active={anim10} unrollAxis="x" origin={[0, 0.04, 3.93]}>
              <mesh position={[2.43, 0.04, 3.93]} material={mats.galvanizedSteel}>
                <boxGeometry args={[4.86, 0.05, 0.032]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.46} end={0.56} active={anim10} unrollAxis="x" origin={[4.86, 0.04, -3.93]}>
              <mesh position={[0, 0.04, -3.93]} material={mats.galvanizedSteel}>
                <boxGeometry args={[9.72, 0.05, 0.032]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.46} end={0.56} active={anim10} unrollAxis="z" origin={[4.83, 0.04, 3.93]}>
              <mesh position={[4.83, 0.04, 0]} material={mats.galvanizedSteel}>
                <boxGeometry args={[0.032, 0.05, 7.86]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.46} end={0.56} active={anim10} unrollAxis="z" origin={[-4.83, 0.04, 3.93]}>
              <mesh position={[-4.83, 0.04, 0]} material={mats.galvanizedSteel}>
                <boxGeometry args={[0.032, 0.05, 7.86]} />
              </mesh>
            </WorkerBuiltElement>
          </group>
        </StepGroup>
      )}

      {/* 10.3 Luftespalte Battens (0.56..0.72) -> 10.4 Stående Kledning & Hjørnekasser (0.72..1.00) */}
      {step >= 10 && layers.envelope && (
        <StepGroup stepId={10} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-10-cladding">
            {/* 10.3A 52 Individual Vertical 23×48 Sløyfer (1. etg 2.44 m + 2. etg 1.69 m, 0.56..0.64) +
                10.3B 70 Individual Horizontal 23×48 Spikerlekter ≤ 3.84 m (0.64..0.71) across 4 independent walls! */}
            <HandNailedWallBattens active={anim10} material={mats.spruceWood} />

            {/* 10.4A Base Drip Flashing (Sokkelbeslag) split into realistic ≤ 3.99 m sections per wall (0.708..0.72) */}
            <group name="sokkelbeslag">
              {[-3.26, 0, 3.26].map((sx, si) => (
                <BuildPieceSequence key={`sok-f-${si}`} start={0.708} end={0.72} index={si} total={3} active={anim10} dropY={0.04}>
                  <mesh position={[sx, 0.01, 3.975]} rotation={[0.25, 0, 0]} material={mats.roofMetal}>
                    <boxGeometry args={[3.256, 0.012, 0.065]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              {[-1.995, 1.995].map((sz, si) => (
                <BuildPieceSequence key={`sok-e-${si}`} start={0.71} end={0.72} index={si} total={2} active={anim10} dropY={0.04}>
                  <mesh position={[4.875, 0.01, sz]} rotation={[0, 0, -0.25]} material={mats.roofMetal}>
                    <boxGeometry args={[0.065, 0.012, 3.986]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              {[-3.26, 0, 3.26].map((sx, si) => (
                <BuildPieceSequence key={`sok-b-${si}`} start={0.708} end={0.72} index={si} total={3} active={anim10} dropY={0.04}>
                  <mesh position={[sx, 0.01, -3.975]} rotation={[-0.25, 0, 0]} material={mats.roofMetal}>
                    <boxGeometry args={[3.256, 0.012, 0.065]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              {[-1.995, 1.995].map((sz, si) => (
                <BuildPieceSequence key={`sok-w-${si}`} start={0.71} end={0.72} index={si} total={2} active={anim10} dropY={0.04}>
                  <mesh position={[-4.875, 0.01, sz]} rotation={[0, 0, 0.25]} material={mats.roofMetal}>
                    <boxGeometry args={[0.065, 0.012, 3.986]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
            </group>

            {/* 10.4B Vertical 19×148 mm Cladding nailed BOARD-BY-BOARD across all 4 walls (0.72..0.92, Byggforsk 542.101) */}
            <BoardByBoardCladding
              axis="z"
              planePos={3.954}
              normalSign={1}
              span={9.64}
              yMin={0.02}
              yMax={4.24}
              openings={wallGeoms.frontOpenings}
              start={0.72}
              end={0.92}
              active={anim10}
              material={mats.cladding}
            />
            <BoardByBoardCladding
              axis="x"
              planePos={4.854}
              normalSign={1}
              span={7.84}
              yMin={0.02}
              yMax={4.24}
              gablePeakY={6.86}
              pitchRad={pitchRad}
              openings={wallGeoms.eastCladOpenings}
              start={0.72}
              end={0.92}
              active={anim10}
              material={mats.cladding}
            />
            <BoardByBoardCladding
              axis="z"
              planePos={-3.954}
              normalSign={-1}
              span={9.64}
              yMin={0.02}
              yMax={4.24}
              openings={wallGeoms.backOpenings}
              start={0.72}
              end={0.92}
              active={anim10}
              material={mats.cladding}
            />
            <BoardByBoardCladding
              axis="x"
              planePos={-4.872}
              normalSign={-1}
              span={7.84}
              yMin={0.02}
              yMax={4.24}
              gablePeakY={6.86}
              pitchRad={pitchRad}
              openings={wallGeoms.westCladOpenings}
              start={0.72}
              end={0.92}
              active={anim10}
              material={mats.cladding}
            />

            {/* 10.4C Real 2-Board L-Shaped 19×148 Hjørnekasser (split 1. etg 2.48 m + 2. etg 1.76 m = 16 individual white corner boards!),
                Split ≤ 3.91 m Gable Vannbord + Flashings, Gable Vents & Downspouts synced 1:1 to all 4 carpenters (0.92..1.00)! */}

            {/* EIRIK (worker 0, 0.92..1.00, total=4): SW Corner (2. etg S -> 2. etg W -> 1. etg S -> 1. etg W) */}
            <BuildPieceSequence start={0.92} end={1.0} index={0} total={4} active={anim10} dropY={0.06}>
              <mesh position={[-4.832, 3.362, 3.977]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.148, 1.756, 0.022]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={1.0} index={1} total={4} active={anim10} dropY={0.06}>
              <mesh position={[-4.895, 3.362, 3.892]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.022, 1.756, 0.148]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={1.0} index={2} total={4} active={anim10} dropY={0.07}>
              <mesh position={[-4.832, 1.24, 3.977]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.148, 2.48, 0.022]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={1.0} index={3} total={4} active={anim10} dropY={0.07}>
              <mesh position={[-4.895, 1.24, 3.892]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.022, 2.48, 0.148]} />
              </mesh>
            </BuildPieceSequence>

            {/* LARS (worker 1, 0.92..1.00, total=11): East split vannbord (2 × 3.91 m wood + 2 metal flashings) + East gable vent + SE 4-board corner + SE downspout */}
            <BuildPieceSequence start={0.92} end={1.0} index={0} total={11} active={anim10} dropY={0.06}>
              <mesh position={[4.885, 2.82, -1.956]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.045, 0.095, 3.908]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={1.0} index={1} total={11} active={anim10} dropY={0.06}>
              <mesh position={[4.885, 2.82, 1.956]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.045, 0.095, 3.908]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={1.0} index={2} total={11} active={anim10} dropY={0.05}>
              <mesh position={[4.902, 2.875, -1.961]} rotation={[0, 0, -0.26]} material={mats.roofMetal}>
                <boxGeometry args={[0.068, 0.012, 3.918]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={1.0} index={3} total={11} active={anim10} dropY={0.05}>
              <mesh position={[4.902, 2.875, 1.961]} rotation={[0, 0, -0.26]} material={mats.roofMetal}>
                <boxGeometry args={[0.068, 0.012, 3.918]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={1.0} index={4} total={11} active={anim10} dropY={0.06}>
              <group position={[4.88, 5.95, 0]}>
                <mesh material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.036, 0.26, 0.26]} />
                </mesh>
                {[-0.075, -0.025, 0.025, 0.075].map((ly, li) => (
                  <mesh key={`gvl-e-${li}`} position={[0.018, ly, 0]} rotation={[0, 0, 0.38]} geometry={SHARED_ENVELOPE_GEOMS.gableVentLouver} material={mats.windowFrame} />
                ))}
              </group>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={1.0} index={5} total={11} active={anim10} dropY={0.06}>
              <mesh position={[4.877, 3.362, 3.892]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.022, 1.756, 0.148]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={1.0} index={6} total={11} active={anim10} dropY={0.06}>
              <mesh position={[4.814, 3.362, 3.977]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.148, 1.756, 0.022]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={1.0} index={7} total={11} active={anim10} dropY={0.07}>
              <mesh position={[4.877, 1.24, 3.892]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.022, 2.48, 0.148]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={1.0} index={8} total={11} active={anim10} dropY={0.07}>
              <mesh position={[4.814, 1.24, 3.977]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.148, 2.48, 0.022]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={1.0} index={9} total={11} active={anim10} dropY={0.05}>
              <group>
                {[0.7, 2.0, 3.3].map((cy) => (
                  <mesh key={`cl-f-${cy}`} position={[4.92, cy, 4.02 - 0.03]} geometry={SHARED_ENVELOPE_GEOMS.downspoutClamp} material={mats.roofMetal} />
                ))}
              </group>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={1.0} index={10} total={11} active={anim10} dropY={0.08}>
              <group>
                <mesh position={[4.92, eavesTipY - 0.18, 4.02 + 0.28]} rotation={[0.85, 0, 0]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.044, 0.044, 0.72, 10]} />
                </mesh>
                <mesh position={[4.92, 1.72, 4.02]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.044, 0.044, 3.96, 10]} />
                </mesh>
                <mesh position={[4.92, -0.24, 4.02 + 0.1]} rotation={[-0.9, 0, 0]} material={mats.roofMetal}>
                  <cylinderGeometry args={[0.044, 0.046, 0.26, 10]} />
                </mesh>
                <mesh position={[4.92, 0.28, 4.045]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.11, 0.18, 0.11]} />
                </mesh>
                <group name="se-splash-channel" position={[4.92, -0.35, 4.56]} rotation={[0.06, 0, 0]}>
                  <mesh material={mats.concrete} receiveShadow>
                    <boxGeometry args={[0.26, 0.045, 1.08]} />
                  </mesh>
                  <mesh position={[-0.11, 0.032, 0]} material={mats.concrete}>
                    <boxGeometry args={[0.04, 0.045, 1.08]} />
                  </mesh>
                  <mesh position={[0.11, 0.032, 0]} material={mats.concrete}>
                    <boxGeometry args={[0.04, 0.045, 1.08]} />
                  </mesh>
                </group>
              </group>
            </BuildPieceSequence>

            {/* HENRIK (worker 2): NE 4-board corner (0.92..0.975, total=4) -> NW downspout clamps, pipe & splash channel (0.975..1.00, total=2, strictly AFTER NW corner!) */}
            <BuildPieceSequence start={0.92} end={0.975} index={0} total={4} active={anim10} dropY={0.06}>
              <mesh position={[4.814, 3.362, -3.977]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.148, 1.756, 0.022]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={0.975} index={1} total={4} active={anim10} dropY={0.06}>
              <mesh position={[4.877, 3.362, -3.892]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.022, 1.756, 0.148]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={0.975} index={2} total={4} active={anim10} dropY={0.07}>
              <mesh position={[4.814, 1.24, -3.977]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.148, 2.48, 0.022]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={0.975} index={3} total={4} active={anim10} dropY={0.07}>
              <mesh position={[4.877, 1.24, -3.892]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.022, 2.48, 0.148]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.975} end={1.0} index={0} total={2} active={anim10} dropY={0.05}>
              <group>
                {[0.7, 2.0, 3.3].map((cy) => (
                  <mesh key={`cl-b-${cy}`} position={[-4.92, cy, -4.02 + 0.03]} geometry={SHARED_ENVELOPE_GEOMS.downspoutClamp} material={mats.roofMetal} />
                ))}
              </group>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.975} end={1.0} index={1} total={2} active={anim10} dropY={0.08}>
              <group>
                <mesh position={[-4.92, eavesTipY - 0.18, -4.02 - 0.28]} rotation={[-0.85, 0, 0]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.044, 0.044, 0.72, 10]} />
                </mesh>
                <mesh position={[-4.92, 1.72, -4.02]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.044, 0.044, 3.96, 10]} />
                </mesh>
                <mesh position={[-4.92, -0.24, -4.02 - 0.1]} rotation={[0.9, 0, 0]} material={mats.roofMetal}>
                  <cylinderGeometry args={[0.044, 0.046, 0.26, 10]} />
                </mesh>
                <mesh position={[-4.92, 0.28, -4.045]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.11, 0.18, 0.11]} />
                </mesh>
                <group name="nw-splash-channel" position={[-4.92, -0.35, -4.56]} rotation={[-0.06, 0, 0]}>
                  <mesh material={mats.concrete} receiveShadow>
                    <boxGeometry args={[0.26, 0.045, 1.08]} />
                  </mesh>
                  <mesh position={[-0.11, 0.032, 0]} material={mats.concrete}>
                    <boxGeometry args={[0.04, 0.045, 1.08]} />
                  </mesh>
                  <mesh position={[0.11, 0.032, 0]} material={mats.concrete}>
                    <boxGeometry args={[0.04, 0.045, 1.08]} />
                  </mesh>
                </group>
              </group>
            </BuildPieceSequence>

            {/* OSKAR (worker 3, 0.92..0.975, total=9): West split vannbord (2 × 3.91 m wood + 2 metal flashings) + West gable vent + NW 4-board corner */}
            <BuildPieceSequence start={0.92} end={0.975} index={0} total={9} active={anim10} dropY={0.06}>
              <mesh position={[-4.885, 2.82, 1.956]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.045, 0.095, 3.908]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={0.975} index={1} total={9} active={anim10} dropY={0.06}>
              <mesh position={[-4.885, 2.82, -1.956]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.045, 0.095, 3.908]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={0.975} index={2} total={9} active={anim10} dropY={0.05}>
              <mesh position={[-4.902, 2.875, 1.961]} rotation={[0, 0, 0.26]} material={mats.roofMetal}>
                <boxGeometry args={[0.068, 0.012, 3.918]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={0.975} index={3} total={9} active={anim10} dropY={0.05}>
              <mesh position={[-4.902, 2.875, -1.961]} rotation={[0, 0, 0.26]} material={mats.roofMetal}>
                <boxGeometry args={[0.068, 0.012, 3.918]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={0.975} index={4} total={9} active={anim10} dropY={0.06}>
              <group position={[-4.88, 5.95, 0]}>
                <mesh material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.036, 0.26, 0.26]} />
                </mesh>
                {[-0.075, -0.025, 0.025, 0.075].map((ly, li) => (
                  <mesh key={`gvl-w-${li}`} position={[-0.018, ly, 0]} rotation={[0, 0, -0.38]} geometry={SHARED_ENVELOPE_GEOMS.gableVentLouver} material={mats.windowFrame} />
                ))}
              </group>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={0.975} index={5} total={9} active={anim10} dropY={0.06}>
              <mesh position={[-4.895, 3.362, -3.892]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.022, 1.756, 0.148]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={0.975} index={6} total={9} active={anim10} dropY={0.06}>
              <mesh position={[-4.832, 3.362, -3.977]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.148, 1.756, 0.022]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={0.975} index={7} total={9} active={anim10} dropY={0.07}>
              <mesh position={[-4.895, 1.24, -3.892]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.022, 2.48, 0.148]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.92} end={0.975} index={8} total={9} active={anim10} dropY={0.07}>
              <mesh position={[-4.832, 1.24, -3.977]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.148, 2.48, 0.022]} />
              </mesh>
            </BuildPieceSequence>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 11: Vinduer (1:1 per arbeider!) -> Ytterdør -> Beslag        */}
      {/* ================================================================= */}
      {step >= 11 && layers.envelope && (
        <StepGroup stepId={11} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-11-windows-doors">
            {windowSpecs.map((w, idx) => (
              <Tek17Window
                key={`win-${idx}`}
                position={w.pos}
                rotationY={w.rotY}
                width={w.w}
                height={w.h}
                mats={mats}
                animWindow={anim11}
                frameStart={w.frameStart}
                frameEnd={w.frameEnd}
                sealStart={w.sealStart}
                sealEnd={w.sealEnd}
                trimStart={w.trimStart}
                trimEnd={w.trimEnd}
              />
            ))}

            {/* 11.3 Main Entrance Door (Byggforsk 523.721, HC threshold ≤ 25 mm) -> frame/seal/leaf (0.64..0.80) + board-by-board exterior casings & overbeslag (0.934..1.00) */}
            <Tek17EntranceDoor
              position={[-1.2, 1.06, 3.89]}
              step={step}
              mats={mats}
              animDoor={anim11}
              workersEnabled={workersEnabled}
              start={0.64}
              end={0.8}
              trimStart={0.934}
              trimEnd={1.0}
            />
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 13+: Utvendige LED-fasadelamper (kun montert/tent når elektro finnes!) */}
      {/* ================================================================= */}
      {step >= 13 && layers.envelope && (
        <StepGroup stepId={13} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-13-facade-lamps">
            {/* Entrance Wall Sconce Lamp (Utelampe) with warm up/down LED glow & wall-wash cone */}
            <BuildPieceSequence start={0.84} end={0.96} index={0} total={3} active={workersEnabled && step === 13} dropY={0.05}>
              <group position={[-1.95, 1.78, 4.015]}>
                <mesh material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.095, 0.22, 0.1]} />
                </mesh>
                <mesh position={[0, 0, 0.052]} material={mats.warmLed}>
                  <boxGeometry args={[0.072, 0.14, 0.012]} />
                </mesh>
                <mesh position={[0, -0.112, 0]} material={mats.warmLed}>
                  <boxGeometry args={[0.076, 0.016, 0.08]} />
                </mesh>
                <mesh position={[0, -0.34, -0.02]} material={mats.warmLightWash}>
                  <coneGeometry args={[0.22, 0.44, 16, 1, true]} />
                </mesh>
              </group>
            </BuildPieceSequence>
            {/* Twin Matching Modern Up/Down Facade Wall Sconce Lamps flanking Front Living Room Windows */}
            {[0.45, 4.48].map((lx, li) => (
              <BuildPieceSequence
                key={`fsconce-${li}`}
                start={0.84}
                end={0.96}
                index={1 + li}
                total={3}
                active={workersEnabled && step === 13}
                dropY={0.05}
              >
                <group position={[lx, 1.84, 4.015]}>
                  <mesh material={mats.roofMetal} castShadow>
                    <boxGeometry args={[0.088, 0.2, 0.095]} />
                  </mesh>
                  <mesh position={[0, 0.102, 0]} material={mats.warmLed}>
                    <boxGeometry args={[0.07, 0.014, 0.072]} />
                  </mesh>
                  <mesh position={[0, -0.102, 0]} material={mats.warmLed}>
                    <boxGeometry args={[0.07, 0.014, 0.072]} />
                  </mesh>
                  <mesh position={[0, -0.32, -0.02]} material={mats.warmLightWash}>
                    <coneGeometry args={[0.2, 0.42, 16, 1, true]} />
                  </mesh>
                  <mesh position={[0, 0.32, -0.02]} rotation={[Math.PI, 0, 0]} material={mats.warmLightWash}>
                    <coneGeometry args={[0.2, 0.42, 16, 1, true]} />
                  </mesh>
                </group>
              </BuildPieceSequence>
            ))}
          </group>
        </StepGroup>
      )}
    </group>
  );
};
