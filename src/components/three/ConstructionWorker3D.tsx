import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import {
  TRADE_STYLES,
  WorkerAction,
  WorkerAssignment,
} from '../../data/workerAssignments';
import {
  CustomWorkerManifest,
  GlbWorkerModel,
  loadCustomWorkerManifest,
  resolveCustomModelUrl,
} from './GlbWorkerModel';
import { liveBuildSync } from './constructionSync';

/**
 * High-detail handheld 3D tool attached to the worker's right wrist (with spinning drill chuck!)
 */
const HandheldTool: React.FC<{ action: WorkerAction; activeSpin?: boolean }> = ({
  action,
  activeSpin = false,
}) => {
  const bitRef = useRef<THREE.Mesh | null>(null);
  useFrame((_, dt) => {
    if (bitRef.current && activeSpin) {
      bitRef.current.rotation.y += dt * 32;
    }
  });

  switch (action) {
    case 'drill':
      return (
        <group position={[0, -0.02, 0.09]} rotation={[0.15, 0, 0]}>
          <mesh position={[0, 0.04, 0.03]} castShadow>
            <boxGeometry args={[0.055, 0.068, 0.16]} />
            <meshStandardMaterial color="#facc15" roughness={0.32} metalness={0.12} />
          </mesh>
          <mesh position={[0, 0.04, -0.04]}>
            <boxGeometry args={[0.058, 0.072, 0.03]} />
            <meshStandardMaterial color="#0f172a" roughness={0.6} />
          </mesh>
          <mesh position={[0, -0.04, 0]}>
            <boxGeometry args={[0.04, 0.11, 0.044]} />
            <meshStandardMaterial color="#1e293b" roughness={0.6} />
          </mesh>
          <mesh position={[0, -0.1, 0.015]}>
            <boxGeometry args={[0.068, 0.044, 0.098]} />
            <meshStandardMaterial color="#0f172a" roughness={0.48} />
          </mesh>
          <mesh ref={bitRef} position={[0, 0.04, 0.15]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.011, 0.014, 0.11, 6]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.18} />
          </mesh>
        </group>
      );
    case 'hammer':
      return (
        <group position={[0, 0.02, 0.11]} rotation={[0.28, 0, 0]}>
          <mesh position={[0, 0.1, 0]}>
            <cylinderGeometry args={[0.014, 0.016, 0.34, 8]} />
            <meshStandardMaterial color="#b45309" roughness={0.72} />
          </mesh>
          <mesh position={[0, -0.02, 0]}>
            <cylinderGeometry args={[0.018, 0.018, 0.13, 8]} />
            <meshStandardMaterial color="#1e293b" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.26, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.022, 0.022, 0.14, 10]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
          </mesh>
        </group>
      );
    case 'pipe':
      return (
        <group position={[0, 0, 0.11]} rotation={[0.28, 0, 0]}>
          <mesh position={[0, 0.04, 0.08]} rotation={[Math.PI / 2, 0, 0]}>
            <boxGeometry args={[0.028, 0.34, 0.04]} />
            <meshStandardMaterial color="#dc2626" metalness={0.45} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.05, 0.25]}>
            <boxGeometry args={[0.038, 0.095, 0.062]} />
            <meshStandardMaterial color="#d1d5db" metalness={0.9} roughness={0.22} />
          </mesh>
        </group>
      );
    case 'trowel':
      return (
        <group position={[0, -0.02, 0.13]}>
          <mesh position={[0, 0.03, 0]}>
            <cylinderGeometry args={[0.015, 0.015, 0.12, 8]} />
            <meshStandardMaterial color="#1e293b" />
          </mesh>
          <mesh position={[0, -0.01, 0.1]}>
            <boxGeometry args={[0.135, 0.008, 0.24]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.18} />
          </mesh>
        </group>
      );
    case 'roller':
      return (
        <group position={[0, -0.05, 0.2]} rotation={[0.52, 0, 0]}>
          <mesh position={[0, 0, 0.22]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 0.65, 8]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0, 0.56]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.04, 0.04, 0.23, 14]} />
            <meshStandardMaterial color="#0284c7" roughness={0.55} />
          </mesh>
        </group>
      );
    case 'measure':
      return (
        <group position={[0, 0, 0.11]} rotation={[-0.35, 0, 0]}>
          <mesh>
            <boxGeometry args={[0.092, 0.155, 0.036]} />
            <meshStandardMaterial color="#eab308" roughness={0.38} />
          </mesh>
          <mesh position={[0, 0.03, 0.02]}>
            <boxGeometry args={[0.07, 0.054, 0.006]} />
            <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={0.85} />
          </mesh>
        </group>
      );
    case 'pour':
      return (
        <group position={[0, -0.04, 0.18]} rotation={[0.65, 0, 0]}>
          <mesh>
            <cylinderGeometry args={[0.11, 0.085, 0.22, 16]} />
            <meshStandardMaterial color="#0284c7" roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.18, 0.07]} rotation={[0.4, 0, 0]}>
            <cylinderGeometry args={[0.022, 0.014, 0.24, 10]} />
            <meshPhysicalMaterial color="#38bdf8" transparent opacity={0.78} roughness={0.08} />
          </mesh>
        </group>
      );
    default:
      return (
        <group position={[0, 0.02, 0.13]} rotation={[-0.5, 0, 0]}>
          <mesh>
            <boxGeometry args={[0.18, 0.24, 0.018]} />
            <meshStandardMaterial color="#1e293b" roughness={0.35} />
          </mesh>
          <mesh position={[0, 0, 0.012]}>
            <boxGeometry args={[0.15, 0.2, 0.005]} />
            <meshStandardMaterial color="#bae6fd" emissive="#38bdf8" emissiveIntensity={0.65} />
          </mesh>
        </group>
      );
  }
};

/**
 * Multi-Particle 3D Physics Burst (metal sparks, sawdust chips, membrane/water splashes!)
 */
const WorkParticles3D: React.FC<{ action: WorkerAction; active: boolean; kneeling: boolean }> = ({
  action,
  active,
  kneeling,
}) => {
  const COUNT = 12;
  const instRef = useRef<THREE.InstancedMesh | null>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(
    () =>
      Array.from({ length: COUNT }, (_, i) => ({
        vx: (((i * 37) % 100) / 100 - 0.5) * 0.85,
        vy: 0.45 + (((i * 53) % 100) / 100) * 0.75,
        vz: 0.2 + (((i * 71) % 100) / 100) * 0.65,
        phase: (i / COUNT) * 0.8,
      })),
    []
  );

  const color =
    action === 'drill'
      ? '#fde047'
      : action === 'hammer'
      ? '#e6b87c'
      : action === 'roller' || action === 'pour'
      ? '#38bdf8'
      : '#cbd5e1';

  const shouldEmit =
    active &&
    (action === 'drill' ||
      action === 'hammer' ||
      action === 'trowel' ||
      action === 'roller' ||
      action === 'pour');

  useFrame((state) => {
    const inst = instRef.current;
    if (!inst) return;
    const tBase = state.clock.elapsedTime;
    const originY = kneeling ? 0.32 : 0.94;

    for (let i = 0; i < COUNT; i++) {
      if (!shouldEmit) {
        dummy.scale.set(0, 0, 0);
      } else {
        const s = seeds[i];
        const age = (tBase * 1.45 + s.phase) % 0.8;
        const px = 0.14 + s.vx * age;
        const py = originY + s.vy * age - 1.9 * age * age;
        const pz = 0.42 + s.vz * age;
        const fade = Math.max(0, 1 - age / 0.8);
        dummy.position.set(px, Math.max(0.03, py), pz);
        dummy.scale.setScalar(0.018 * fade);
        dummy.rotation.set(age * 6, age * 8, 0);
      }
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={instRef} args={[undefined, undefined, COUNT]}>
      <dodecahedronGeometry args={[1, 0]} />
      <meshBasicMaterial color={color} transparent opacity={0.85} />
    </instancedMesh>
  );
};

interface WorkerProps {
  assignment: WorkerAssignment;
  showBubbles: boolean;
  indexOffset?: number;
}

const FEMALE_NAMES = new Set(['Maja', 'Ingrid', 'Kari']);

export const ConstructionWorker3D: React.FC<WorkerProps> = ({
  assignment,
  showBubbles,
  indexOffset = 0,
}) => {
  const style = TRADE_STYLES[assignment.trade];
  const scale = assignment.scale ?? 1.0;
  const isFemale = FEMALE_NAMES.has(assignment.name);

  const [manifest, setManifest] = useState<CustomWorkerManifest>({});
  useEffect(() => {
    loadCustomWorkerManifest().then(setManifest);
  }, []);
  const customGlbUrl = resolveCustomModelUrl(manifest, assignment.trade);

  // 2-Segment Articulated Joint Refs
  const rootRef = useRef<THREE.Group | null>(null);
  const pelvisRef = useRef<THREE.Group | null>(null);
  const torsoRef = useRef<THREE.Group | null>(null);
  const headRef = useRef<THREE.Group | null>(null);
  const leftShoulderRef = useRef<THREE.Group | null>(null);
  const leftElbowRef = useRef<THREE.Group | null>(null);
  const rightShoulderRef = useRef<THREE.Group | null>(null);
  const rightElbowRef = useRef<THREE.Group | null>(null);
  const leftHipRef = useRef<THREE.Group | null>(null);
  const leftKneeRef = useRef<THREE.Group | null>(null);
  const rightHipRef = useRef<THREE.Group | null>(null);
  const rightKneeRef = useRef<THREE.Group | null>(null);
  const plumbobRef = useRef<THREE.Mesh | null>(null);

  const wpState = useRef({
    wpIdx: 0,
    completedCount: 0,
    phase: 'work' as 'work' | 'walk',
    timer: indexOffset * 0.9,
    pos: new THREE.Vector3(...(assignment.waypoints[0] ?? [0, 0, 0])),
    yaw: 0,
    lastProgressUi: 0,
    popTimer: 0,
  });

  const [hudState, setHudState] = useState({
    taskIdx: 0,
    pct: 15,
    walking: false,
    popText: '' as string,
  });

  const prevKeyRef = useRef(assignment.id);
  if (prevKeyRef.current !== assignment.id) {
    prevKeyRef.current = assignment.id;
    const start = assignment.waypoints[0] ?? [0, 0, 0];
    wpState.current = {
      wpIdx: 0,
      completedCount: 0,
      phase: 'work',
      timer: indexOffset * 0.5,
      pos: new THREE.Vector3(...start),
      yaw: 0,
      lastProgressUi: 0,
      popTimer: 0,
    };
    if (assignment.isLead) {
      liveBuildSync.installedCount = 0;
      liveBuildSync.activePieceProgress = 0;
    }
  }

  const workDuration = 2.6; // snappy, realistic Sims pacing per piece!
  const walkSpeed = 1.45;

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.06);
    const t = state.clock.elapsedTime + indexOffset * 1.7;
    const st = wpState.current;
    const wps = assignment.waypoints;
    if (!rootRef.current || wps.length === 0) return;

    const currentWp = wps[st.wpIdx % wps.length];
    const nextWpIdx = (st.wpIdx + 1) % wps.length;
    const nextWp = wps[nextWpIdx];

    if (st.popTimer > 0) {
      st.popTimer -= dt;
      if (st.popTimer <= 0) {
        setHudState((prev) => ({ ...prev, popText: '' }));
      }
    }

    if (st.phase === 'work') {
      st.timer += dt;
      st.pos.set(currentWp[0], currentWp[1], currentWp[2]);

      // Face exact workpiece target
      const lookTarget = assignment.lookAt ?? [currentWp[0], currentWp[1], currentWp[2] + 0.5];
      const dx = lookTarget[0] - st.pos.x;
      const dz = lookTarget[2] - st.pos.z;
      if (Math.hypot(dx, dz) > 0.05) {
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - st.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        st.yaw += diff * Math.min(1, dt * 8);
      }

      const frac = Math.min(1, st.timer / workDuration);
      if (assignment.isLead) {
        liveBuildSync.stepElapsed += dt;
        liveBuildSync.installedCount = st.completedCount;
        liveBuildSync.activePieceProgress = frac;
        liveBuildSync.activeTargetPos = currentWp;
      }

      const pct = Math.round(frac * 100);
      if (Math.abs(pct - st.lastProgressUi) >= 8) {
        st.lastProgressUi = pct;
        setHudState((prev) => ({
          ...prev,
          taskIdx: st.wpIdx % Math.max(1, assignment.tasks.length),
          pct,
          walking: false,
        }));
      }

      if (st.timer >= workDuration) {
        st.timer = 0;
        st.completedCount += 1;
        st.popTimer = 1.25;

        const doneBadge =
          assignment.action === 'drill'
            ? '+1 Festet ✓'
            : assignment.action === 'hammer'
            ? '+1 Montert ✓'
            : assignment.action === 'trowel'
            ? '+1 Lagt ✓'
            : assignment.action === 'roller'
            ? '+1 Strøk ✓'
            : '+1 Kontrollert ✓';

        if (assignment.isLead) {
          liveBuildSync.installedCount = st.completedCount;
          liveBuildSync.activePieceProgress = 0;
          liveBuildSync.completedPulse += 1;
        }

        if (wps.length > 1) {
          st.phase = 'walk';
          setHudState((prev) => ({ ...prev, walking: true, pct: 0, popText: doneBadge }));
        } else {
          st.wpIdx = (st.wpIdx + 1) % Math.max(1, assignment.tasks.length);
          setHudState({ taskIdx: st.wpIdx, pct: 0, walking: false, popText: doneBadge });
        }
      }
    } else {
      const goal = new THREE.Vector3(nextWp[0], nextWp[1], nextWp[2]);
      const delta = goal.clone().sub(st.pos);
      const dist = delta.length();
      if (assignment.isLead) {
        liveBuildSync.stepElapsed += dt;
        liveBuildSync.activePieceProgress = 0;
      }
      if (dist < 0.06) {
        st.pos.copy(goal);
        st.wpIdx = nextWpIdx;
        st.phase = 'work';
        st.timer = 0;
        st.lastProgressUi = 0;
        setHudState((prev) => ({
          ...prev,
          taskIdx: st.wpIdx % Math.max(1, assignment.tasks.length),
          pct: 0,
          walking: false,
        }));
      } else {
        delta.normalize();
        st.pos.addScaledVector(delta, Math.min(dist, walkSpeed * dt));
        const walkYaw = Math.atan2(delta.x, delta.z);
        let diff = walkYaw - st.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        st.yaw += diff * Math.min(1, dt * 10);
      }
    }

    rootRef.current.position.copy(st.pos);
    rootRef.current.rotation.y = st.yaw;

    const isWalking = st.phase === 'walk';
    const isKneeling = !isWalking && assignment.pose === 'kneel';

    if (pelvisRef.current) {
      const targetY = isKneeling
        ? 0.48
        : 0.84 + (isWalking ? Math.abs(Math.sin(t * 8.5)) * 0.04 : Math.sin(t * 2.2) * 0.008);
      pelvisRef.current.position.y = THREE.MathUtils.lerp(pelvisRef.current.position.y, targetY, dt * 10);
    }

    if (torsoRef.current) {
      const targetLean = isKneeling ? 0.34 : isWalking ? 0.08 : 0.12;
      torsoRef.current.rotation.x = THREE.MathUtils.lerp(torsoRef.current.rotation.x, targetLean, dt * 9);
      torsoRef.current.rotation.y = isWalking
        ? Math.sin(t * 8.5) * 0.08
        : assignment.action === 'trowel' || assignment.action === 'roller'
        ? Math.sin(t * 4.2) * 0.15
        : 0;
    }

    if (headRef.current) {
      headRef.current.rotation.x = isKneeling ? 0.22 : 0.08 + Math.sin(t * 1.8) * 0.05;
      headRef.current.rotation.y = isWalking ? 0 : Math.sin(t * 1.4) * 0.16;
    }

    if (leftHipRef.current && leftKneeRef.current && rightHipRef.current && rightKneeRef.current) {
      if (isWalking) {
        const s = Math.sin(t * 8.5);
        leftHipRef.current.rotation.x = s * 0.52;
        leftKneeRef.current.rotation.x = Math.max(0, -s) * 0.78 + 0.08;
        rightHipRef.current.rotation.x = -s * 0.52;
        rightKneeRef.current.rotation.x = Math.max(0, s) * 0.78 + 0.08;
      } else if (isKneeling) {
        leftHipRef.current.rotation.x = THREE.MathUtils.lerp(leftHipRef.current.rotation.x, -1.42, dt * 10);
        leftKneeRef.current.rotation.x = THREE.MathUtils.lerp(leftKneeRef.current.rotation.x, 1.48, dt * 10);
        rightHipRef.current.rotation.x = THREE.MathUtils.lerp(rightHipRef.current.rotation.x, 0.12, dt * 10);
        rightKneeRef.current.rotation.x = THREE.MathUtils.lerp(rightKneeRef.current.rotation.x, 1.52, dt * 10);
      } else {
        leftHipRef.current.rotation.x = THREE.MathUtils.lerp(leftHipRef.current.rotation.x, -0.04, dt * 8);
        leftKneeRef.current.rotation.x = THREE.MathUtils.lerp(leftKneeRef.current.rotation.x, 0.06, dt * 8);
        rightHipRef.current.rotation.x = THREE.MathUtils.lerp(rightHipRef.current.rotation.x, 0.04, dt * 8);
        rightKneeRef.current.rotation.x = THREE.MathUtils.lerp(rightKneeRef.current.rotation.x, 0.06, dt * 8);
      }
    }

    if (
      leftShoulderRef.current &&
      leftElbowRef.current &&
      rightShoulderRef.current &&
      rightElbowRef.current
    ) {
      if (isWalking) {
        const swing = Math.sin(t * 8.5) * 0.42;
        leftShoulderRef.current.rotation.x = -swing;
        leftElbowRef.current.rotation.x = -0.35;
        rightShoulderRef.current.rotation.x = swing;
        rightShoulderRef.current.rotation.z = -0.08;
        rightElbowRef.current.rotation.x = -0.35;
      } else if (assignment.action === 'hammer') {
        rightShoulderRef.current.rotation.x = -0.9 + Math.sin(t * 9.5) * 0.45;
        rightElbowRef.current.rotation.x = -0.75 + Math.sin(t * 9.5 - 0.3) * 0.55;
        leftShoulderRef.current.rotation.x = -0.55;
        leftElbowRef.current.rotation.x = -0.65;
      } else if (assignment.action === 'drill') {
        rightShoulderRef.current.rotation.x = -0.72 + Math.sin(t * 24) * 0.03;
        rightElbowRef.current.rotation.x = -0.68 + Math.sin(t * 24) * 0.04;
        leftShoulderRef.current.rotation.x = -0.65;
        leftElbowRef.current.rotation.x = -0.75;
      } else if (assignment.action === 'trowel' || assignment.action === 'roller') {
        rightShoulderRef.current.rotation.x = -0.65 + Math.sin(t * 4.5) * 0.28;
        rightShoulderRef.current.rotation.z = -0.1 + Math.cos(t * 4.5) * 0.25;
        rightElbowRef.current.rotation.x = -0.55 - Math.sin(t * 4.5) * 0.22;
        leftShoulderRef.current.rotation.x = -0.4;
        leftElbowRef.current.rotation.x = -0.55;
      } else if (assignment.action === 'pipe') {
        rightShoulderRef.current.rotation.x = -0.75 + Math.sin(t * 6) * 0.24;
        rightElbowRef.current.rotation.x = -0.7 + Math.sin(t * 6) * 0.25;
        leftShoulderRef.current.rotation.x = -0.68;
        leftElbowRef.current.rotation.x = -0.65;
      } else {
        rightShoulderRef.current.rotation.x = -0.58 + Math.sin(t * 2.4) * 0.06;
        rightElbowRef.current.rotation.x = -0.82;
        leftShoulderRef.current.rotation.x = -0.52;
        leftElbowRef.current.rotation.x = -0.75;
      }
    }

    if (plumbobRef.current) {
      plumbobRef.current.rotation.y = t * 2.1;
      plumbobRef.current.position.y = (isKneeling ? 1.56 : 1.98) + Math.sin(t * 3.4) * 0.055;
    }
  });

  const skinColor = useMemo(() => {
    const tones = ['#f1c29b', '#e6b28a', '#d9a077', '#f5cba7'];
    return tones[(assignment.name.charCodeAt(0) + indexOffset) % tones.length];
  }, [assignment.name, indexOffset]);

  const hairColor = useMemo(() => {
    const colors = ['#4a3222', '#261b14', '#8c6239', '#6e4b2a'];
    return colors[(assignment.name.charCodeAt(0) * 3) % colors.length];
  }, [assignment.name]);

  const proceduralBody = (
    <group ref={pelvisRef} position={[0, 0.84, 0]}>
      <mesh position={[0, 0, 0]} castShadow>
        <boxGeometry args={[0.35, 0.12, 0.21]} />
        <meshStandardMaterial color={style.pantsColor} roughness={0.78} />
      </mesh>
      <mesh position={[0, 0.05, 0]}>
        <boxGeometry args={[0.38, 0.06, 0.23]} />
        <meshStandardMaterial color="#3b2618" roughness={0.75} />
      </mesh>
      <mesh position={[-0.21, 0.0, 0.04]}>
        <boxGeometry args={[0.072, 0.13, 0.11]} />
        <meshStandardMaterial color="#4a3020" roughness={0.82} />
      </mesh>
      <mesh position={[0.21, 0.0, 0.04]}>
        <boxGeometry args={[0.072, 0.13, 0.11]} />
        <meshStandardMaterial color="#4a3020" roughness={0.82} />
      </mesh>

      <group ref={torsoRef} position={[0, 0.06, 0]}>
        <mesh position={[0, 0.24, 0]} castShadow>
          <boxGeometry args={[0.36, 0.46, 0.21]} />
          <meshStandardMaterial color={style.jacketColor} roughness={0.62} />
        </mesh>
        <mesh position={[0, 0.24, 0.108]}>
          <boxGeometry args={[0.022, 0.45, 0.008]} />
          <meshStandardMaterial color="#0f172a" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.13, 0]}>
          <boxGeometry args={[0.372, 0.036, 0.222]} />
          <meshStandardMaterial color="#e2e8f0" emissive="#94a3b8" emissiveIntensity={0.4} roughness={0.22} metalness={0.3} />
        </mesh>
        <mesh position={[0, 0.24, 0]}>
          <boxGeometry args={[0.372, 0.034, 0.222]} />
          <meshStandardMaterial color="#e2e8f0" emissive="#94a3b8" emissiveIntensity={0.4} roughness={0.22} metalness={0.3} />
        </mesh>

        <group ref={headRef} position={[0, 0.51, 0]}>
          <mesh position={[0, -0.02, 0]}>
            <cylinderGeometry args={[0.052, 0.06, 0.08, 12]} />
            <meshStandardMaterial color={skinColor} roughness={0.68} />
          </mesh>
          <mesh position={[0, 0.1, 0]} castShadow>
            <sphereGeometry args={[0.122, 18, 18]} />
            <meshStandardMaterial color={skinColor} roughness={0.65} />
          </mesh>
          <mesh position={[0, 0.092, 0.122]}>
            <sphereGeometry args={[0.018, 8, 8]} />
            <meshStandardMaterial color={skinColor} roughness={0.65} />
          </mesh>
          <mesh position={[-0.04, 0.112, 0.11]}>
            <sphereGeometry args={[0.014, 8, 8]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
          <mesh position={[0.04, 0.112, 0.11]}>
            <sphereGeometry args={[0.014, 8, 8]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
          <mesh position={[0, 0.112, 0.118]}>
            <boxGeometry args={[0.165, 0.044, 0.025]} />
            <meshPhysicalMaterial color="#bae6fd" transparent opacity={0.45} roughness={0.08} metalness={0.1} />
          </mesh>
          {isFemale ? (
            <mesh position={[0, 0.06, -0.125]} rotation={[0.4, 0, 0]}>
              <capsuleGeometry args={[0.042, 0.12, 6, 10]} />
              <meshStandardMaterial color={hairColor} roughness={0.8} />
            </mesh>
          ) : (
            <mesh position={[0, 0.04, 0.075]}>
              <sphereGeometry args={[0.072, 10, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.45]} />
              <meshStandardMaterial color={hairColor} roughness={0.85} />
            </mesh>
          )}
          <mesh position={[-0.132, 0.095, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.044, 0.044, 0.036, 14]} />
            <meshStandardMaterial color="#18181b" roughness={0.45} />
          </mesh>
          <mesh position={[-0.148, 0.095, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.036, 0.036, 0.012, 14]} />
            <meshStandardMaterial color="#f97316" roughness={0.35} />
          </mesh>
          <mesh position={[0.132, 0.095, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.044, 0.044, 0.036, 14]} />
            <meshStandardMaterial color="#18181b" roughness={0.45} />
          </mesh>
          <mesh position={[0.148, 0.095, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.036, 0.036, 0.012, 14]} />
            <meshStandardMaterial color="#f97316" roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.15, 0]} castShadow>
            <sphereGeometry args={[0.142, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
            <meshStandardMaterial color={style.helmetColor} roughness={0.26} metalness={0.1} />
          </mesh>
          <mesh position={[0, 0.146, 0.042]}>
            <cylinderGeometry args={[0.156, 0.156, 0.018, 18]} />
            <meshStandardMaterial color={style.helmetColor} roughness={0.28} />
          </mesh>
        </group>

        <group ref={leftShoulderRef} position={[-0.23, 0.4, 0]}>
          <mesh position={[0, -0.11, 0]} castShadow>
            <capsuleGeometry args={[0.052, 0.16, 6, 10]} />
            <meshStandardMaterial color={style.jacketColor} roughness={0.62} />
          </mesh>
          <group ref={leftElbowRef} position={[0, -0.22, 0]}>
            <mesh position={[0, -0.1, 0]} castShadow>
              <capsuleGeometry args={[0.046, 0.15, 6, 10]} />
              <meshStandardMaterial color={style.jacketColor} roughness={0.62} />
            </mesh>
            <mesh position={[0, -0.22, 0.02]}>
              <sphereGeometry args={[0.048, 10, 10]} />
              <meshStandardMaterial color="#1e293b" roughness={0.8} />
            </mesh>
          </group>
        </group>

        <group ref={rightShoulderRef} position={[0.23, 0.4, 0]}>
          <mesh position={[0, -0.11, 0]} castShadow>
            <capsuleGeometry args={[0.052, 0.16, 6, 10]} />
            <meshStandardMaterial color={style.jacketColor} roughness={0.62} />
          </mesh>
          <group ref={rightElbowRef} position={[0, -0.22, 0]}>
            <mesh position={[0, -0.1, 0]} castShadow>
              <capsuleGeometry args={[0.046, 0.15, 6, 10]} />
              <meshStandardMaterial color={style.jacketColor} roughness={0.62} />
            </mesh>
            <mesh position={[0, -0.22, 0.02]}>
              <sphereGeometry args={[0.048, 10, 10]} />
              <meshStandardMaterial color="#1e293b" roughness={0.8} />
            </mesh>
            <group position={[0, -0.23, 0.03]}>
              <HandheldTool action={assignment.action} activeSpin={!hudState.walking} />
            </group>
          </group>
        </group>
      </group>

      <group ref={leftHipRef} position={[-0.1, -0.05, 0]}>
        <mesh position={[0, -0.18, 0]} castShadow>
          <capsuleGeometry args={[0.068, 0.28, 6, 10]} />
          <meshStandardMaterial color={style.pantsColor} roughness={0.8} />
        </mesh>
        <group ref={leftKneeRef} position={[0, -0.37, 0]}>
          <mesh position={[0, -0.01, 0.058]}>
            <boxGeometry args={[0.095, 0.125, 0.03]} />
            <meshStandardMaterial color="#0f172a" roughness={0.9} />
          </mesh>
          <mesh position={[0, -0.18, 0]} castShadow>
            <capsuleGeometry args={[0.06, 0.27, 6, 10]} />
            <meshStandardMaterial color={style.pantsColor} roughness={0.8} />
          </mesh>
          <mesh position={[0, -0.37, 0.045]} castShadow>
            <boxGeometry args={[0.11, 0.095, 0.22]} />
            <meshStandardMaterial color="#111827" roughness={0.85} />
          </mesh>
        </group>
      </group>

      <group ref={rightHipRef} position={[0.1, -0.05, 0]}>
        <mesh position={[0, -0.18, 0]} castShadow>
          <capsuleGeometry args={[0.068, 0.28, 6, 10]} />
          <meshStandardMaterial color={style.pantsColor} roughness={0.8} />
        </mesh>
        <group ref={rightKneeRef} position={[0, -0.37, 0]}>
          <mesh position={[0, -0.01, 0.058]}>
            <boxGeometry args={[0.095, 0.125, 0.03]} />
            <meshStandardMaterial color="#0f172a" roughness={0.9} />
          </mesh>
          <mesh position={[0, -0.18, 0]} castShadow>
            <capsuleGeometry args={[0.06, 0.27, 6, 10]} />
            <meshStandardMaterial color={style.pantsColor} roughness={0.8} />
          </mesh>
          <mesh position={[0, -0.37, 0.045]} castShadow>
            <boxGeometry args={[0.11, 0.095, 0.22]} />
            <meshStandardMaterial color="#111827" roughness={0.85} />
          </mesh>
        </group>
      </group>
    </group>
  );

  return (
    <group ref={rootRef} scale={[scale, scale, scale]} name={`worker-${assignment.id}`}>
      {customGlbUrl ? (
        <GlbWorkerModel
          url={customGlbUrl}
          isWalking={hudState.walking}
          isKneeling={!hudState.walking && assignment.pose === 'kneel'}
          fallback={proceduralBody}
        />
      ) : (
        proceduralBody
      )}

      {/* Multi-Particle 3D Physics Work Sparks / Sawdust / Droplets */}
      <WorkParticles3D
        action={assignment.action}
        active={!hudState.walking}
        kneeling={assignment.pose === 'kneel'}
      />

      {/* Iconic Spinning Translucent Sims Plumbob above the Lead Worker! */}
      {assignment.isLead && (
        <mesh ref={plumbobRef} position={[0, 1.98, 0]} scale={[0.11, 0.22, 0.11]}>
          <octahedronGeometry args={[1, 0]} />
          <meshPhysicalMaterial
            color="#22c55e"
            emissive="#16a34a"
            emissiveIntensity={0.9}
            roughness={0.1}
            metalness={0.12}
            transparent
            opacity={0.9}
          />
        </mesh>
      )}

      {/* Sims-Style Floating "+1 ✓" Completion Pop Badge */}
      {showBubbles && hudState.popText && (
        <Html position={[0, 2.65, 0]} center zIndexRange={[26, 0]}>
          <div className="pointer-events-none animate-bounce whitespace-nowrap rounded-full border border-emerald-400 bg-emerald-500 px-2 py-0.5 font-mono text-[10px] font-extrabold text-slate-950 shadow-lg">
            {hudState.popText}
          </div>
        </Html>
      )}

      {/* Sims-Style Floating Activity & Live Progress Bubble */}
      {showBubbles && (
        <Html position={[0, assignment.isLead ? 2.34 : 2.02, 0]} center zIndexRange={[22, 0]}>
          <div className="pointer-events-none flex min-w-[165px] max-w-[225px] flex-col gap-1 rounded-xl border border-slate-600/80 bg-slate-950/92 px-2.5 py-1.5 shadow-xl backdrop-blur">
            <div className="flex items-center justify-between gap-2">
              <span className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${style.badgeBg}`}>
                {style.label}
              </span>
              <span className="font-mono text-[10px] font-bold text-slate-300">
                {assignment.name}
              </span>
            </div>
            <div className="truncate text-[10px] font-medium text-slate-100">
              {hudState.walking
                ? 'Går til neste punkt...'
                : assignment.tasks[hudState.taskIdx] ?? assignment.tasks[0]}
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{
                  width: `${hudState.walking ? 100 : Math.max(8, hudState.pct)}%`,
                  backgroundColor: hudState.walking ? '#38bdf8' : style.accentColor,
                }}
              />
            </div>
          </div>
        </Html>
      )}
    </group>
  );
};
