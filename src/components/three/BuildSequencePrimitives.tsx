import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { liveBuildSync } from './constructionSync';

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
  children,
}) => {
  const ref = useRef<THREE.Group | null>(null);

  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    if (!active) {
      g.visible = true;
      g.position.set(0, 0, 0);
      g.scale.set(1, 1, 1);
      return;
    }

    const p = liveBuildSync.stepProgress;
    if (p <= start) {
      g.visible = false;
      return;
    }

    g.visible = true;
    const rawT = Math.min(1, (p - start) / Math.max(0.001, end - start));
    const ease = 1 - Math.pow(1 - rawT, 3);

    g.position.set(0, 0, 0);
    g.scale.set(1, 1, 1);

    if (style === 'drop') {
      g.position.y = (1 - ease) * distance;
    } else if (style === 'rise') {
      g.position.y = -(1 - ease) * distance;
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
  dropY = 0.45,
  spinY = false,
  children,
}) => {
  const ref = useRef<THREE.Group | null>(null);

  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    if (!active) {
      g.visible = true;
      g.position.set(0, 0, 0);
      g.rotation.y = 0;
      return;
    }

    const p = liveBuildSync.stepProgress;
    const span = Math.max(0.01, end - start);
    const pieceStep = span / Math.max(1, total);
    const pStart = start + index * pieceStep;
    // Slight overlap so neighboring pieces flow smoothly without stuttering
    const pDur = Math.max(pieceStep * 1.35, 0.025);

    if (p <= pStart) {
      g.visible = false;
      return;
    }

    g.visible = true;
    const rawT = Math.min(1, (p - pStart) / pDur);
    const ease = 1 - Math.pow(1 - rawT, 3);
    g.position.y = (1 - ease) * dropY;
    if (spinY) {
      g.rotation.y = (1 - ease) * Math.PI * 4;
    }
  });

  return <group ref={ref}>{children}</group>;
};

/**
 * Lightweight 60 FPS driver placed inside SceneCanvas that advances `liveBuildSync.stepProgress`
 * smoothly from 0 -> 1 whenever House Mode + Workers Mode + Playing are active.
 */
export const BuildSequenceClock: React.FC<{
  enabled: boolean;
  onSyncHud?: (progress: number) => void;
}> = ({ enabled, onSyncHud }) => {
  const lastUiRef = useRef(-1);

  useFrame((_, rawDelta) => {
    if (!enabled) return;
    const dt = Math.max(0, Math.min(rawDelta, 0.06));
    if (liveBuildSync.playing && liveBuildSync.stepProgress < 1) {
      liveBuildSync.stepProgress = Math.min(
        1,
        liveBuildSync.stepProgress + dt / liveBuildSync.stepDurationSec
      );
    }
    if (onSyncHud) {
      const rounded = Math.round(liveBuildSync.stepProgress * 100);
      if (rounded !== lastUiRef.current) {
        lastUiRef.current = rounded;
        onSyncHud(liveBuildSync.stepProgress);
      }
    }
  });

  return null;
};
