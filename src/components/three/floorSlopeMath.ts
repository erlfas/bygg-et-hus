export const DRAIN_X = -0.65;
export const DRAIN_Z = -0.65;

/**
 * Exact mathematical floor elevation profile h(x, z) in meters:
 * - Inside 80 cm shower radius: 1:50 slope (20 mm/m -> +16 mm at 80 cm)
 * - Outside 80 cm: 1:100 slope (10 mm/m -> +28–32 mm at walls & door threshold!)
 * - Optional `simulateDefect`: adds a realistic screed hollow (motfall) at (0.25, 0.20)
 *   where water droplets physically pool instead of reaching the drain!
 */
export function getFloorSlopeY(
  x: number,
  z: number,
  visualScale: number,
  simulateDefect: boolean
): number {
  const r = Math.hypot(x - DRAIN_X, z - DRAIN_Z);
  let realH = 0;
  if (r <= 0.8) {
    realH = r * 0.02; // 1:50 slope
  } else {
    realH = 0.016 + (r - 0.8) * 0.01; // 1:100 slope
  }

  if (simulateDefect) {
    const dPool = Math.hypot(x - 0.25, z - 0.2);
    // Gaussian depression creating real motfall / puddle trap!
    realH -= 0.019 * Math.exp(-(dPool * dPool) / (2 * 0.26 * 0.26));
  }

  return realH * visualScale;
}
