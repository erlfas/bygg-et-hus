import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { liveBuildSync } from './constructionSync';
import { getInstantaneousStepRateSec } from './stepPacingEngine';

type RevealStyle = 'drop' | 'rise' | 'scaleY' | 'scaleX' | 'scaleZ' | 'pop';

interface BuildPhaseWindowProps {
  /** Normalized start 0..1 within the active step's micro-sequence */
  start: number;
  /** Normalized end 0..1 within the active step's micro-sequence */
  end: number;
  /** Only animate when true (i.e. workersEnabled && currentStep === thisStepId) */
  active: boolean;
  style?: RevealStyle;
  distance?: number;
  /** Optional local pivot so scaleX/scaleY/scaleZ unrolls from the true geometry origin instead of world (0,0,0) */
  origin?: [number, number, number];
  children: React.ReactNode;
}

/**
 * Reveals an entire construction sub-layer strictly within its true physical build window [start..end].
 * Guarantees NO element ever appears before its prerequisite support layer is built!
 */
export const BuildPhaseWindow: React.FC<BuildPhaseWindowProps> = ({
  start,
  end,
  active,
  style = 'drop',
  distance = 0.35,
  origin,
  children,
}) => {
  const ref = useRef<THREE.Group | null>(null);
  const wasActiveRef = useRef(true);
  const lastProgressRef = useRef(-1);
  const ox = origin ? origin[0] : 0;
  const oy = origin ? origin[1] : 0;
  const oz = origin ? origin[2] : 0;

  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    if (!active) {
      if (wasActiveRef.current) {
        g.visible = true;
        g.position.set(ox, oy, oz);
        g.scale.set(1, 1, 1);
        wasActiveRef.current = false;
        lastProgressRef.current = -1;
      }
      return;
    }

    wasActiveRef.current = true;
    const p = liveBuildSync.stepProgress;
    if (p === lastProgressRef.current) return;
    lastProgressRef.current = p;

    if (p <= start) {
      g.visible = false;
      return;
    }

    g.visible = true;
    const rawT = Math.min(1, (p - start) / Math.max(0.001, end - start));
    const ease = 1 - Math.pow(1 - rawT, 3);

    g.position.set(ox, oy, oz);
    g.scale.set(1, 1, 1);

    if (style === 'drop') {
      g.position.y = oy + (1 - ease) * distance;
    } else if (style === 'rise') {
      g.position.y = oy - (1 - ease) * distance;
    } else if (style === 'scaleY') {
      g.scale.y = Math.max(0.01, ease);
    } else if (style === 'scaleX') {
      g.scale.x = Math.max(0.01, ease);
    } else if (style === 'scaleZ') {
      g.scale.z = Math.max(0.01, ease);
    } else if (style === 'pop') {
      const s = Math.max(0.01, ease);
      g.scale.set(s, s, s);
    }
  });

  if (origin) {
    return (
      <group ref={ref} position={[ox, oy, oz]}>
        <group position={[-ox, -oy, -oz]}>{children}</group>
      </group>
    );
  }

  return <group ref={ref}>{children}</group>;
};

interface BuildPieceSequenceProps {
  /** Window [start..end] within the active step during which all N pieces install sequentially */
  start: number;
  end: number;
  index: number;
  total: number;
  active: boolean;
  dropY?: number;
  spinY?: boolean;
  /** Optional local pivot so spinY spins in-place around the piece's own axis rather than orbiting (0,0,0)! */
  pivot?: [number, number, number];
  children: React.ReactNode;
}

/**
 * Installs individual repeating pieces (bolts, studs, joists, W-trusses, roof battens, stair treads, balusters)
 * strictly one-by-one inside their physical build window [start..end]!
 */
export const BuildPieceSequence: React.FC<BuildPieceSequenceProps> = ({
  start,
  end,
  index,
  total,
  active,
  dropY = 0.12,
  spinY = false,
  pivot,
  children,
}) => {
  const ref = useRef<THREE.Group | null>(null);
  const wasActiveRef = useRef(true);
  const lastProgressRef = useRef(-1);
  const px = pivot ? pivot[0] : 0;
  const py = pivot ? pivot[1] : 0;
  const pz = pivot ? pivot[2] : 0;

  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    if (!active) {
      if (wasActiveRef.current) {
        g.visible = true;
        g.position.set(px, py, pz);
        g.rotation.y = 0;
        wasActiveRef.current = false;
        lastProgressRef.current = -1;
      }
      return;
    }

    wasActiveRef.current = true;
    const p = liveBuildSync.stepProgress;
    if (p === lastProgressRef.current) return;
    lastProgressRef.current = p;

    const span = Math.max(0.01, end - start);
    const pieceStep = span / Math.max(1, total);
    const pStart = start + index * pieceStep;

    // Synchronize placement with worker's 5-beat pickup -> shoulder-carry -> put-down choreography:
    // 0..44% of slice: worker walks to stack, hoists material onto shoulder & carries it to seg.standPos (piece HIDDEN)
    // 44..53%: worker unshoulders & lowers material in both hands down to seg.workPos (piece STILL HIDDEN until hands arrive!)
    // 53..60%: seamless handoff & final settle into exact slot -> 60..100%: piece 100% solid while worker nails/screws!
    const arriveAt = pStart + pieceStep * 0.44;
    const handoffAt = arriveAt + pieceStep * 0.09;
    const lockDur = Math.max(pieceStep * 0.07, 0.0012);

    if (p <= handoffAt) {
      g.visible = false;
      return;
    }

    g.visible = true;
    const rawT = Math.min(1, (p - handoffAt) / lockDur);
    const ease = 1 - Math.pow(1 - rawT, 3);
    g.position.set(px, py + (1 - ease) * Math.min(dropY, 0.045), pz);
    if (spinY) {
      g.rotation.y = (1 - ease) * Math.PI * 4;
    }
  });

  if (pivot) {
    return (
      <group ref={ref} position={[px, py, pz]}>
        <group position={[-px, -py, -pz]}>{children}</group>
      </group>
    );
  }

  return <group ref={ref}>{children}</group>;
};

export interface WorkerBuiltElementProps {
  /** Exact [start..end] of the worker choreography segment that builds this element */
  start: number;
  end: number;
  active: boolean;
  /** Subtle physical hand-placement offset (meters) while worker seats piece during Beat 2 (44..60%) */
  seatOffset?: [number, number, number];
  /** Optional local scale unroll axis (e.g. for membranes, tapes, pipes) */
  unrollAxis?: 'x' | 'y' | 'z';
  origin?: [number, number, number];
  children: React.ReactNode;
}

/**
 * 1:1 Worker-Locked Element Placement (4-Beat Material-Fetch Rhythm):
 * - 0..44% of [start..end]: HIDDEN (worker walks to material stack & carries the piece onto the build area!)
 * - 44..60% of [start..end]: Worker seats the piece cleanly into place right in front of their hands!
 * - 60..100% of [start..end]: 100% solid & locked while worker nails, drills, tapes, or rolls directly on it!
 * Eliminates elements magically sliding from the sky without a worker present!
 */
export const WorkerBuiltElement: React.FC<WorkerBuiltElementProps> = ({
  start,
  end,
  active,
  seatOffset = [0, 0.09, 0],
  unrollAxis,
  origin,
  children,
}) => {
  const ref = useRef<THREE.Group | null>(null);
  const wasActiveRef = useRef(true);
  const lastProgressRef = useRef(-1);
  const ox = origin ? origin[0] : 0;
  const oy = origin ? origin[1] : 0;
  const oz = origin ? origin[2] : 0;

  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    if (!active) {
      if (wasActiveRef.current) {
        g.visible = true;
        g.position.set(ox, oy, oz);
        g.scale.set(1, 1, 1);
        wasActiveRef.current = false;
        lastProgressRef.current = -1;
      }
      return;
    }

    wasActiveRef.current = true;
    const p = liveBuildSync.stepProgress;
    if (p === lastProgressRef.current) return;
    lastProgressRef.current = p;

    const span = Math.max(0.002, end - start);
    const arriveAt = start + span * 0.44;
    const handoffAt = unrollAxis ? arriveAt + span * 0.07 : arriveAt + span * 0.09;
    const seatDur = Math.max(span * (unrollAxis ? 0.13 : 0.07), 0.0012);

    if (p <= handoffAt) {
      g.visible = false;
      return;
    }

    g.visible = true;
    const rawT = Math.min(1, (p - handoffAt) / seatDur);
    const ease = 1 - Math.pow(1 - rawT, 3);
    g.scale.set(1, 1, 1);

    if (unrollAxis) {
      g.position.set(ox, oy, oz);
      const s = Math.max(0.01, ease);
      if (unrollAxis === 'x') g.scale.x = s;
      else if (unrollAxis === 'y') g.scale.y = s;
      else g.scale.z = s;
    } else {
      g.position.set(
        ox + (1 - ease) * seatOffset[0] * 0.45,
        oy + (1 - ease) * Math.min(seatOffset[1], 0.045),
        oz + (1 - ease) * seatOffset[2] * 0.45
      );
    }
  });

  if (origin) {
    return (
      <group ref={ref} position={[ox, oy, oz]}>
        <group position={[-ox, -oy, -oz]}>{children}</group>
      </group>
    );
  }

  return <group ref={ref}>{children}</group>;
};

/**
 * Lightweight 60 FPS driver placed inside SceneCanvas that advances `liveBuildSync.stepProgress`
 * smoothly from 0 -> 1 whenever House Mode + Workers Mode + Playing are active.
 */
export const BuildSequenceClock: React.FC<{
  step?: number;
  enabled: boolean;
  onSyncHud?: (progress: number) => void;
}> = ({ step = 1, enabled, onSyncHud }) => {
  const lastUiRef = useRef(-1);

  useFrame((_, rawDelta) => {
    if (!enabled) return;
    const dt = Math.max(0, Math.min(rawDelta, 0.06));
    const liveRateSec = getInstantaneousStepRateSec(step, liveBuildSync.stepProgress);
    liveBuildSync.stepDurationSec = liveRateSec;
    if (liveBuildSync.playing && liveBuildSync.stepProgress < 1) {
      liveBuildSync.stepProgress = Math.min(
        1,
        liveBuildSync.stepProgress + (dt * liveBuildSync.speed) / liveRateSec
      );
    }
    if (onSyncHud) {
      const rounded = Math.round(liveBuildSync.stepProgress * 500);
      if (rounded !== lastUiRef.current) {
        lastUiRef.current = rounded;
        onSyncHud(liveBuildSync.stepProgress);
      }
    }
  });

  return null;
};
