/**
 * Shared real-time synchronization bus between animated 3D construction workers,
 * the floating Micro-Step Player HUD, and progressive bit-by-bit building elements
 * across all 16 house steps (56 micro-phases).
 *
 * Stored in a lightweight mutable object so 60 FPS `useFrame` loops read exact
 * build progress with zero React re-renders!
 */
export interface LiveBuildProgress {
  /** Normalized progress 0..1 across ALL micro-phases of the active step */
  stepProgress: number;
  /** Whether the step micro-sequence is currently playing forward */
  playing: boolean;
  /** Playback speed multiplier (0.5x, 1x, 2x) */
  speed: number;
  /** Total duration in seconds for one full step micro-sequence at 1x speed */
  stepDurationSec: number;
  /** Monotonic step clock */
  stepElapsed: number;
  /** Number of pieces installed by the lead worker */
  installedCount: number;
  /** Fractional progress (0..1) of the piece currently being installed */
  activePieceProgress: number;
  /** World [x, y, z] of the piece the lead worker is currently working on */
  activeTargetPos: [number, number, number] | null;
  /** Latest piece completion counter for floating Sims "+1" popups */
  completedPulse: number;
}

export const STEP_DURATION_SECONDS: Record<number, number> = {
  1: 890,
  2: 1700,
  3: 575,
  4: 368,
  5: 2490,
  6: 1520,
  7: 575,
  8: 310,
  9: 2150,
  10: 2180,
  11: 1210,
  12: 1120,
  13: 357,
  14: 1585,
  15: 1980,
  16: 1860,
};

export function getStepDurationSec(stepId: number): number {
  return STEP_DURATION_SECONDS[stepId] ?? 900;
}

export const liveBuildSync: LiveBuildProgress = {
  stepProgress: 0,
  playing: true,
  speed: 1,
  stepDurationSec: STEP_DURATION_SECONDS[1],
  stepElapsed: 0,
  installedCount: 0,
  activePieceProgress: 0,
  activeTargetPos: null,
  completedPulse: 0,
};

export function resetLiveBuildSync(startProgress = 0, stepId?: number) {
  liveBuildSync.stepProgress = startProgress;
  liveBuildSync.playing = true;
  if (typeof stepId === 'number') {
    liveBuildSync.stepDurationSec = getStepDurationSec(stepId);
  }
  liveBuildSync.stepElapsed = 0;
  liveBuildSync.installedCount = 0;
  liveBuildSync.activePieceProgress = 0;
  liveBuildSync.activeTargetPos = null;
  liveBuildSync.completedPulse = 0;
}
