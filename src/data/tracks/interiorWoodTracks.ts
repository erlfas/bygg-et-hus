import type {
  CarriedMaterialType,
  DynamicWorkerPose,
  PieceChoreographySegment,
} from '../workerBuildTracks';
import type { WorkerAction } from '../workerAssignments';

interface ChoreographyItem {
  standPos: [number, number, number];
  workPos: [number, number, number];
  action: WorkerAction;
  pose: DynamicWorkerPose;
  carry: CarriedMaterialType;
  label: string;
  doneBadge?: string;
}

/**
 * Generates evenly spaced 1:1 piece choreography segments across [start..end].
 */
function buildSeries(
  start: number,
  end: number,
  items: ChoreographyItem[]
): PieceChoreographySegment[] {
  const n = Math.max(1, items.length);
  const span = (end - start) / n;
  return items.map((it, i) => ({
    ...it,
    start: start + i * span,
    end: start + (i + 1) * span,
  }));
}

// ============================================================================
// Shared deterministic coordinate tables matching SystemsAndInteriorSteps.tsx
// ============================================================================

// Step 12: 2nd-floor ceiling 48×48 battens (East = Henrik X>=0, West = Oskar X<0)
const ATTIC_EAST_XS = [4.2, 3.6, 3.0, 2.4, 1.8, 1.2, 0.6, 0.0];
const ATTIC_WEST_XS = [-0.6, -1.2, -1.8, -2.4, -3.0, -3.6, -4.2];

// Step 15: Exact TEK17 § 12-14 staircase treads & balusters
const STAIR_STEPS = Array.from({ length: 15 }, (_, i) => ({
  i,
  x: Number((-0.05 - i * 0.255).toFixed(3)),
  y: Number((0.186 + i * 0.186).toFixed(3)),
}));

const STAIR_BALUSTERS = Array.from({ length: 34 }, (_, i) => {
  const frac = i / 33;
  return {
    i,
    x: Number((-0.05 - frac * 3.57).toFixed(3)),
    yBase: Number((0.186 + frac * 2.604).toFixed(3)),
  };
});

// Step 16: East terrace decking boards, joists, balusters & 22 split birch logs
const TERRACE_DECK_BOARDS = Array.from({ length: 20 }, (_, i) =>
  Number((-1.1875 + i * 0.125).toFixed(4))
);
const TERRACE_JOIST_ZS = Array.from({ length: 9 }, (_, i) =>
  Number((-2.4 + i * 0.6).toFixed(2))
);

const BIRCH_LOGS: { row: number; col: number; y: number; z: number }[] = [];
for (let row = 0; row < 4; row++) {
  const count = 6 - (row % 2);
  for (let col = 0; col < count; col++) {
    BIRCH_LOGS.push({
      row,
      col,
      y: Number((0.16 + row * 0.145).toFixed(3)),
      z: Number(((col - (count - 1) / 2) * 0.22).toFixed(3)),
    });
  }
}

// ============================================================================
// STEP 12 — 4 Carpenters:
//   0 = Lars   (tomrer,  1. etg East / North)
//   1 = Eirik  (snekker, 1. etg West / Front)
//   2 = Henrik (tomrer,  2. etg East / Cold-Loft Catwalk)
//   3 = Oskar  (snekker, 2. etg West)
// ============================================================================
function buildStep12Track(workerIdx: number): PieceChoreographySegment[] {
  if (workerIdx === 0) {
    // LARS: 1. etg East/North wool (0.00..0.48) -> PE vapor barrier (0.48..0.66) ->
    // 4 klemlister East+North (0.66..0.74) -> 13 individual 48×48 battens (0.74..0.94) -> 50 mm cross-wool (0.94..1.00)
    const larsBattens: ChoreographyItem[] = [
      // y = 0.6 (5 battens incl. East under-window & 2 split North sticks)
      { standPos: [3.95, 0.0, 2.25], workPos: [4.52, 0.6, 2.25], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 48×48 påforing øst S (y=0,6 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [3.95, 0.0, 0.0], workPos: [4.52, 0.6, 0.0], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 48×48 påforing under østvindu (1,56 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [3.95, 0.0, -2.25], workPos: [4.52, 0.6, -2.25], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 48×48 påforing øst N (y=0,6 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [2.85, 0.0, -3.08], workPos: [2.85, 0.6, -3.62], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 48×48 påforing nord Ø (3,20 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [-0.35, 0.0, -3.08], workPos: [-0.35, 0.6, -3.62], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 48×48 påforing nord midt (3,20 m)', doneBadge: '+1 Påforing ✓' },
      // y = 1.2 (4 battens, split cleanly around Kitchen Window X ∈ [1.20..2.80]!)
      { standPos: [3.95, 0.0, 2.25], workPos: [4.52, 1.2, 2.25], action: 'drill', pose: 'stand', carry: 'batten', label: 'Skrur 48×48 påforing øst S (y=1,2 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [3.95, 0.0, -2.25], workPos: [4.52, 1.2, -2.25], action: 'drill', pose: 'stand', carry: 'batten', label: 'Skrur 48×48 påforing øst N (y=1,2 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [3.64, 0.0, -3.08], workPos: [3.635, 1.2, -3.62], action: 'drill', pose: 'stand', carry: 'batten', label: 'Skrur 48×48 nord Ø for kjøkkenvindu (1,63 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [-0.38, 0.0, -3.08], workPos: [-0.385, 1.2, -3.62], action: 'drill', pose: 'stand', carry: 'batten', label: 'Skrur 48×48 nord V for kjøkkenvindu (3,13 m)', doneBadge: '+1 Påforing ✓' },
      // y = 1.8 (4 battens, split cleanly around Kitchen Window X ∈ [1.20..2.80]!)
      { standPos: [3.95, 0.0, 2.25], workPos: [4.52, 1.8, 2.25], action: 'drill', pose: 'reach', carry: 'batten', label: 'Skrur 48×48 påforing øst S (y=1,8 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [3.95, 0.0, -2.25], workPos: [4.52, 1.8, -2.25], action: 'drill', pose: 'reach', carry: 'batten', label: 'Skrur 48×48 påforing øst N (y=1,8 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [3.64, 0.0, -3.08], workPos: [3.635, 1.8, -3.62], action: 'drill', pose: 'reach', carry: 'batten', label: 'Skrur 48×48 øvre nord Ø for kjøkkenvindu', doneBadge: '+1 Påforing ✓' },
      { standPos: [-0.38, 0.0, -3.08], workPos: [-0.385, 1.8, -3.62], action: 'drill', pose: 'reach', carry: 'batten', label: 'Skrur 48×48 øvre nord V for kjøkkenvindu', doneBadge: '+1 Påforing ✓' },
    ];

    return [
      ...buildSeries(0.0, 0.48, [
        { standPos: [4.05, 0.0, 3.0], workPos: [4.66, 0.65, 3.0], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Presser nedre 565×1200 ullmatte øst #1' },
        { standPos: [4.05, 0.0, 2.1], workPos: [4.66, 1.85, 2.1], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Presser øvre 565×1200 ullmatte øst #2', doneBadge: '+1 Ullmatte ✓' },
        { standPos: [4.05, 0.0, -1.5], workPos: [4.66, 0.65, -1.5], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Presser nedre 200 mm ullmatte øst-nord' },
        { standPos: [4.05, 0.0, -2.7], workPos: [4.66, 1.85, -2.7], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Presser øvre 200 mm ullmatte øst-nord', doneBadge: '+1 Ullmatte ✓' },
        { standPos: [0.25, 0.0, 3.15], workPos: [0.25, 1.25, 3.76], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Tilpasser 200 mm ullmatte front cc 600', doneBadge: '+1 Ullmatte ✓' },
        { standPos: [2.5, 0.0, 3.15], workPos: [2.5, 1.25, 3.76], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Presser ullmatte mellom stuevinduene' },
        { standPos: [0.0, 0.0, -3.15], workPos: [0.0, 0.65, -3.76], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Presser nedre ullmatte nordvegg cc 600' },
        { standPos: [3.2, 0.0, -3.15], workPos: [3.2, 1.85, -3.76], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Presser øvre ullmatte & lydull i bjelkelag', doneBadge: '+1 Ullmatte ✓' },
      ]),
      ...buildSeries(0.48, 0.66, [
        { standPos: [4.0, 0.0, 2.2], workPos: [4.56, 1.35, 2.2], action: 'trowel', pose: 'stand', carry: 'membrane', label: 'Stifter & teiper 0,15 mm PE-dampsperre øst S', doneBadge: '+1 Dampsperre ✓' },
        { standPos: [4.0, 0.0, -2.0], workPos: [4.56, 1.35, -2.0], action: 'trowel', pose: 'stand', carry: 'membrane', label: 'Ruller PE-dampsperre øst N & randbjelke' },
        { standPos: [1.2, 0.0, -3.1], workPos: [1.28, 1.25, -3.65], action: 'trowel', pose: 'stand', carry: 'membrane', label: 'Teiper PE-dampsperre & rørmansjetter nord', doneBadge: '+1 Mansjetter ✓' },
      ]),
      // 4 individual 23×48 Klemlister (≤ 3.61 m, North trimmed to X ∈ [-1.95..4.52] clear of bathroom!)
      ...buildSeries(0.66, 0.74, [
        { standPos: [4.0, 0.0, 1.8], workPos: [4.545, 0.04, 1.805], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer 23×48 klemlist øst S (3,61 m)', doneBadge: '+1 Klemlist ✓' },
        { standPos: [4.0, 0.0, -1.8], workPos: [4.545, 0.04, -1.805], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer 23×48 klemlist øst N (3,61 m)', doneBadge: '+1 Klemlist ✓' },
        { standPos: [2.9, 0.0, -3.1], workPos: [2.9025, 0.04, -3.645], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer 23×48 klemlist nord Ø (3,24 m)', doneBadge: '+1 Klemlist ✓' },
        { standPos: [-0.33, 0.0, -3.1], workPos: [-0.3325, 0.04, -3.645], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer 23×48 klemlist nord midt (klart av bad!)', doneBadge: '+1 Klemlist ✓' },
      ]),
      ...buildSeries(0.74, 0.94, larsBattens),
      ...buildSeries(0.94, 1.0, [
        { standPos: [3.95, 0.0, -2.2], workPos: [4.525, 1.2, -2.25], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Legger 50 mm kryssull i påforing øst', doneBadge: '+1 Kryssull ✓' },
        { standPos: [0.4, 0.0, -3.08], workPos: [0.4, 0.9, -3.625], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Legger 50 mm kryssull rundt kjøkkenvindu', doneBadge: '+1 Kryssull ✓' },
      ]),
    ];
  }

  if (workerIdx === 1) {
    // EIRIK: 1. etg West/Front wool (0.00..0.48) -> PE vapor barrier (0.48..0.66) ->
    // 4 klemlister West+Front (0.66..0.74) -> 14 individual 48×48 battens (0.74..0.94) -> 50 mm cross-wool (0.94..1.00)
    // Wait: let's check Eirik's klemlister count so total across Lars (4) + Eirik (4) = 8 sticks ≤ 3.65 m!
    // Wait: West dry wall Z ∈ [-1.14..3.62] is 4.76 m -> split into 2 sticks of 2.38 m; Front-West is 2.82 m (1 stick); Front-East 5.22 m split into 2 sticks of 2.61 m -> 5 sticks for Eirik (9 total, ALL ≤ 3.61 m!). Let's check: 5 sticks for Eirik matches SystemsAndInteriorSteps total={5} 1:1!
    const eirikBattens: ChoreographyItem[] = [
      // y = 0.6 (4 battens, Front 5.15 m split into 2 sticks ≤ 2.6 m!)
      { standPos: [-3.95, 0.0, 1.25], workPos: [-4.52, 0.6, 1.25], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 48×48 påforing vest (y=0,6 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [-3.12, 0.0, 3.08], workPos: [-3.12, 0.6, 3.62], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 48×48 påforing front V (2,72 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [0.63, 0.0, 3.08], workPos: [0.6325, 0.6, 3.62], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 48×48 påforing front midt (2,58 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [3.21, 0.0, 3.08], workPos: [3.2075, 0.6, 3.62], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 48×48 påforing front SØ (2,58 m)', doneBadge: '+1 Påforing ✓' },
      // y = 1.2 (5 battens)
      { standPos: [-3.95, 0.0, 1.25], workPos: [-4.52, 1.2, 1.25], action: 'drill', pose: 'stand', carry: 'batten', label: 'Skrur 48×48 påforing vest (y=1,2 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [-3.12, 0.0, 3.08], workPos: [-3.12, 1.2, 3.62], action: 'drill', pose: 'stand', carry: 'batten', label: 'Skrur 48×48 påforing front V (y=1,2 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [0.08, 0.0, 3.08], workPos: [0.08, 1.2, 3.62], action: 'drill', pose: 'stand', carry: 'batten', label: 'Skrur 48×48 mellom dør & stuevindu #1', doneBadge: '+1 Påforing ✓' },
      { standPos: [2.5, 0.0, 3.08], workPos: [2.5, 1.2, 3.62], action: 'drill', pose: 'stand', carry: 'batten', label: 'Skrur 48×48 blindstender-påforing (y=1,2 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [4.1, 0.0, 3.08], workPos: [4.34, 1.2, 3.62], action: 'drill', pose: 'stand', carry: 'batten', label: 'Skrur 48×48 hjørnepåforing SØ (y=1,2 m)', doneBadge: '+1 Påforing ✓' },
      // y = 1.8 (5 battens)
      { standPos: [-3.95, 0.0, 1.25], workPos: [-4.52, 1.8, 1.25], action: 'drill', pose: 'reach', carry: 'batten', label: 'Skrur 48×48 påforing vest (y=1,8 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [-3.12, 0.0, 3.08], workPos: [-3.12, 1.8, 3.62], action: 'drill', pose: 'reach', carry: 'batten', label: 'Skrur 48×48 påforing front V (y=1,8 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [0.08, 0.0, 3.08], workPos: [0.08, 1.8, 3.62], action: 'drill', pose: 'reach', carry: 'batten', label: 'Skrur 48×48 øvre front midt (y=1,8 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [2.5, 0.0, 3.08], workPos: [2.5, 1.8, 3.62], action: 'drill', pose: 'reach', carry: 'batten', label: 'Skrur 48×48 øvre mellom stuevinduer', doneBadge: '+1 Påforing ✓' },
      { standPos: [4.1, 0.0, 3.08], workPos: [4.34, 1.8, 3.62], action: 'drill', pose: 'reach', carry: 'batten', label: 'Skrur 48×48 øvre hjørne SØ (y=1,8 m)', doneBadge: '+1 Påforing ✓' },
    ];

    return [
      ...buildSeries(0.0, 0.48, [
        { standPos: [-4.0, 0.0, 3.0], workPos: [-4.66, 0.65, 3.0], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Presser nedre 565×1200 ullmatte vest #1' },
        { standPos: [-4.0, 0.0, 2.1], workPos: [-4.66, 1.85, 2.1], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Presser øvre 565×1200 ullmatte vest #2', doneBadge: '+1 Ullmatte ✓' },
        { standPos: [-4.0, 0.0, 0.9], workPos: [-4.66, 0.65, 0.9], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Presser nedre ullmatte vest #3 (cc 600)' },
        { standPos: [-4.0, 0.0, -0.3], workPos: [-4.66, 1.85, -0.3], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Presser øvre ullmatte vest #4', doneBadge: '+1 Ullmatte ✓' },
        { standPos: [-3.8, 0.0, 3.15], workPos: [-3.8, 0.65, 3.76], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Presser nedre ullmatte sør-vest front' },
        { standPos: [-2.6, 0.0, 3.15], workPos: [-2.6, 1.85, 3.76], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Presser øvre ullmatte sør-vest (kuldebrofri)', doneBadge: '+1 Ullmatte ✓' },
      ]),
      ...buildSeries(0.48, 0.66, [
        { standPos: [-3.95, 0.0, 1.2], workPos: [-4.56, 1.35, 1.2], action: 'trowel', pose: 'stand', carry: 'membrane', label: 'Stifter PE-dampsperre vest (sløyfes i bad!)', doneBadge: '+1 Dampsperre ✓' },
        { standPos: [-2.8, 0.0, 3.1], workPos: [-2.8, 1.25, 3.65], action: 'trowel', pose: 'stand', carry: 'membrane', label: 'Teiper PE-dampsperre & mansjetter front/vest', doneBadge: '+1 Teipet ✓' },
      ]),
      // 5 individual 23×48 Klemlister (all ≤ 2.82 m ≤ 3.65 m!)
      ...buildSeries(0.66, 0.74, [
        { standPos: [-4.0, 0.0, 0.05], workPos: [-4.545, 0.04, 0.005], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer 23×48 klemlist vest N (2,43 m)', doneBadge: '+1 Klemlist ✓' },
        { standPos: [-4.0, 0.0, 2.4], workPos: [-4.545, 0.04, 2.435], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer 23×48 klemlist vest S (2,43 m)', doneBadge: '+1 Klemlist ✓' },
        { standPos: [-3.12, 0.0, 3.1], workPos: [-3.12, 0.04, 3.642], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer 23×48 klemlist front SV (2,82 m)', doneBadge: '+1 Klemlist ✓' },
        { standPos: [0.62, 0.0, 3.1], workPos: [0.615, 0.04, 3.642], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer 23×48 klemlist front midt (2,61 m)', doneBadge: '+1 Klemlist ✓' },
        { standPos: [3.22, 0.0, 3.1], workPos: [3.225, 0.04, 3.642], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer 23×48 klemlist front SØ (2,61 m)', doneBadge: '+1 Klemlist ✓' },
      ]),
      ...buildSeries(0.74, 0.94, eirikBattens),
      ...buildSeries(0.94, 1.0, [
        { standPos: [-3.95, 0.0, 1.2], workPos: [-4.525, 0.9, 1.25], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Legger 50 mm kryssull i påforing vest', doneBadge: '+1 Kryssull ✓' },
        { standPos: [-2.8, 0.0, 3.08], workPos: [-3.12, 0.9, 3.625], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Legger 50 mm kryssull i påforing front', doneBadge: '+1 Kryssull ✓' },
      ]),
    ];
  }

  if (workerIdx === 2) {
    // HENRIK: 2. etg East wool (0.00..0.42) -> 5-piece Cold-Loft Catwalk on Y=3.58 trestle (0.42..0.48) ->
    // 2. etg East PE vapor barrier (0.48..0.74) -> 17 East ceiling/knee/gable 48×48 battens (0.74..0.94) -> finish check (0.94..1.00)
    const henrikCeilingBattens: ChoreographyItem[] = ATTIC_EAST_XS.map((bx, idx) => ({
      standPos: [bx, 3.58, -0.6] as [number, number, number],
      workPos: [bx, 5.392, 0.0] as [number, number, number],
      action: 'drill' as WorkerAction,
      pose: 'reach' as DynamicWorkerPose,
      carry: 'batten' as CarriedMaterialType,
      label: `Skrur 48×48 himlingslekt 2. etg Ø #${idx + 1}/8`,
      doneBadge: '+1 Himlingslekt ✓',
    }));

    const henrikWallBattens: ChoreographyItem[] = [
      { standPos: [2.25, 2.8, -3.02], workPos: [2.25, 3.15, -3.605], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 48×48 knevegglekt NØ nedre (4,50 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [2.25, 2.8, -3.02], workPos: [2.25, 3.75, -3.605], action: 'drill', pose: 'stand', carry: 'batten', label: 'Skrur 48×48 knevegglekt NØ øvre (4,50 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [2.25, 2.8, 3.02], workPos: [2.25, 3.15, 3.605], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 48×48 knevegglekt SØ nedre (4,50 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [2.25, 2.8, 3.02], workPos: [2.25, 3.75, 3.605], action: 'drill', pose: 'stand', carry: 'batten', label: 'Skrur 48×48 knevegglekt SØ øvre (4,50 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [4.0, 2.8, -1.75], workPos: [4.544, 3.15, -1.775], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 48×48 østgavl nedre N (3,55 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [4.0, 2.8, 1.75], workPos: [4.544, 3.15, 1.775], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 48×48 østgavl nedre S (3,55 m)', doneBadge: '+1 Påforing ✓' },
      { standPos: [4.0, 2.8, -2.1], workPos: [4.544, 3.85, -2.1], action: 'drill', pose: 'stand', carry: 'batten', label: 'Skrur 48×48 østgavl midt N for vindu', doneBadge: '+1 Påforing ✓' },
      { standPos: [4.0, 2.8, 2.1], workPos: [4.544, 3.85, 2.1], action: 'drill', pose: 'stand', carry: 'batten', label: 'Skrur 48×48 østgavl midt S for vindu', doneBadge: '+1 Påforing ✓' },
      { standPos: [4.0, 3.58, 0.0], workPos: [4.544, 4.92, 0.0], action: 'drill', pose: 'reach', carry: 'batten', label: 'Skrur 48×48 østgavl topp over rømningsvindu', doneBadge: '+1 Påforing ✓' },
    ];

    return [
      ...buildSeries(0.0, 0.42, [
        { standPos: [2.4, 2.8, -2.85], workPos: [2.4, 5.04, -2.88], action: 'hammer', pose: 'reach', carry: 'board', label: 'Monterer stiv vindavleder ved takfot nord', doneBadge: '+1 Vindavleder ✓' },
        { standPos: [3.2, 2.8, -2.95], workPos: [3.2, 3.5, -3.74], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Presser 200 mm ullmatter knevegg NØ' },
        { standPos: [4.0, 2.8, -1.2], workPos: [4.66, 3.9, -1.2], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Isolerer 2. etg østgavl rundt rømningsvindu', doneBadge: '+1 Østgavl ull ✓' },
        { standPos: [2.6, 2.8, 2.95], workPos: [2.6, 3.5, 3.74], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Presser 200 mm ullmatter knevegg SØ' },
        { standPos: [2.2, 2.8, -2.35], workPos: [2.2, 4.9, -2.79], action: 'trowel', pose: 'reach', carry: 'insulation', label: 'Presser 250 mm ull i 34° skråtak NØ', doneBadge: '+1 Skråtak ✓' },
        { standPos: [1.5, 3.58, -0.8], workPos: [1.5, 5.65, 0.0], action: 'trowel', pose: 'reach', carry: 'insulation', label: 'Legger 350 mm krysslagt loftull øst', doneBadge: '+1 350 mm Loft ✓' },
      ]),
      // 0.42..0.48: 5-piece Cold-Loft Timber Catwalk (2 × 48×48 cross-bearers + 3 spruce catwalk planks) on Y = 3.58 trestle!
      ...buildSeries(0.42, 0.48, [
        { standPos: [-0.85, 3.58, -0.85], workPos: [-0.85, 5.78, -0.35], action: 'drill', pose: 'reach', carry: 'batten', label: 'Skrur 48×48 strølekt #1 for gangbro på kaldloft', doneBadge: '+1 Strølekt ✓' },
        { standPos: [0.95, 3.58, -0.85], workPos: [0.95, 5.78, -0.35], action: 'drill', pose: 'reach', carry: 'batten', label: 'Skrur 48×48 strølekt #2 over 350 mm loftull', doneBadge: '+1 Strølekt ✓' },
        { standPos: [0.05, 3.58, -0.75], workPos: [0.05, 5.818, -0.18], action: 'drill', pose: 'reach', carry: 'board', label: 'Skrur gran gangbrobord #1/3 på kaldloft', doneBadge: '+1 Gangbrobord ✓' },
        { standPos: [0.05, 3.58, -0.85], workPos: [0.05, 5.818, -0.35], action: 'drill', pose: 'reach', carry: 'board', label: 'Skrur gran gangbrobord #2/3 på kaldloft', doneBadge: '+1 Gangbrobord ✓' },
        { standPos: [0.05, 3.58, -0.95], workPos: [0.05, 5.818, -0.52], action: 'drill', pose: 'reach', carry: 'board', label: 'Skrur gran gangbrobord #3/3 (Byggforsk 525.106)', doneBadge: '+1 Gangbro ✓' },
      ]),
      ...buildSeries(0.48, 0.74, [
        { standPos: [1.8, 3.58, -0.6], workPos: [1.8, 5.42, 0.0], action: 'trowel', pose: 'reach', carry: 'membrane', label: 'Stifter 0,15 mm PE-dampsperre i 2. etg himling Ø' },
        { standPos: [2.4, 2.8, -2.5], workPos: [2.4, 4.78, -2.72], action: 'trowel', pose: 'reach', carry: 'membrane', label: 'Teiper dampsperre i skråtak & østgavl', doneBadge: '+1 Dampsperre Ø ✓' },
      ]),
      ...buildSeries(0.74, 0.94, [...henrikCeilingBattens, ...henrikWallBattens]),
      ...buildSeries(0.94, 1.0, [
        { standPos: [1.8, 2.8, -2.6], workPos: [2.25, 3.45, -3.6], action: 'measure', pose: 'stand', carry: 'none', label: 'Kontrollerer ubrutt PE-dampsperre bak 48×48 sjikt', doneBadge: '+1 Tett 2.etg ✓' },
      ]),
    ];
  }

  // OSKAR (workerIdx === 3): 2. etg West wool (0.00..0.48) -> 2. etg West PE vapor barrier (0.48..0.74) ->
  // 16 West ceiling/knee/gable 48×48 battens (0.74..0.94) -> finish check (0.94..1.00)
  // STRICT 2ND-FLOOR SAFETY: ALL standPos keep Z <= -0.65 or Z >= 2.95 or X <= -3.95 — 100% outside stairwell [-3.65..-1.15, 0.38..2.44]!
  const oskarCeilingBattens: ChoreographyItem[] = ATTIC_WEST_XS.map((bx, idx) => ({
    standPos: [bx, 3.58, -0.95] as [number, number, number],
    workPos: [bx, 5.392, 0.0] as [number, number, number],
    action: 'drill' as WorkerAction,
    pose: 'reach' as DynamicWorkerPose,
    carry: 'batten' as CarriedMaterialType,
    label: `Skrur 48×48 himlingslekt 2. etg V #${idx + 1}/7`,
    doneBadge: '+1 Himlingslekt ✓',
  }));

  const oskarWallBattens: ChoreographyItem[] = [
    { standPos: [-2.25, 2.8, -3.02], workPos: [-2.25, 3.15, -3.605], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 48×48 knevegglekt NV nedre (4,50 m)', doneBadge: '+1 Påforing ✓' },
    { standPos: [-2.25, 2.8, -3.02], workPos: [-2.25, 3.75, -3.605], action: 'drill', pose: 'stand', carry: 'batten', label: 'Skrur 48×48 knevegglekt NV øvre (4,50 m)', doneBadge: '+1 Påforing ✓' },
    { standPos: [-2.25, 2.8, 3.02], workPos: [-2.25, 3.15, 3.605], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 48×48 knevegglekt SV nedre (4,50 m)', doneBadge: '+1 Påforing ✓' },
    { standPos: [-2.25, 2.8, 3.02], workPos: [-2.25, 3.75, 3.605], action: 'drill', pose: 'stand', carry: 'batten', label: 'Skrur 48×48 knevegglekt SV øvre (4,50 m)', doneBadge: '+1 Påforing ✓' },
    { standPos: [-4.02, 2.8, -1.75], workPos: [-4.544, 3.15, -1.775], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 48×48 vestgavl nedre N (3,55 m)', doneBadge: '+1 Påforing ✓' },
    { standPos: [-4.02, 2.8, 1.75], workPos: [-4.544, 3.15, 1.775], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 48×48 vestgavl nedre S (3,55 m)', doneBadge: '+1 Påforing ✓' },
    { standPos: [-4.02, 2.8, -2.1], workPos: [-4.544, 3.85, -2.1], action: 'drill', pose: 'stand', carry: 'batten', label: 'Skrur 48×48 vestgavl midt N for vindu', doneBadge: '+1 Påforing ✓' },
    { standPos: [-4.02, 2.8, 2.75], workPos: [-4.544, 3.85, 2.1], action: 'drill', pose: 'stand', carry: 'batten', label: 'Skrur 48×48 vestgavl midt S for vindu', doneBadge: '+1 Påforing ✓' },
    { standPos: [-4.02, 3.58, -0.65], workPos: [-4.544, 4.92, 0.0], action: 'drill', pose: 'reach', carry: 'batten', label: 'Skrur 48×48 vestgavl topp over rømningsvindu', doneBadge: '+1 Påforing ✓' },
  ];

  return [
    ...buildSeries(0.0, 0.48, [
      { standPos: [-2.2, 2.8, 2.95], workPos: [-2.2, 5.04, 2.88], action: 'hammer', pose: 'reach', carry: 'board', label: 'Monterer stiv vindavleder ved takfot sør', doneBadge: '+1 Vindavleder ✓' },
      { standPos: [-2.2, 2.8, -2.95], workPos: [-2.2, 3.5, -3.74], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Presser 200 mm ullmatter knevegg NV' },
      { standPos: [-4.02, 2.8, -1.2], workPos: [-4.66, 3.9, -1.2], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Isolerer 2. etg vestgavl rundt rømningsvindu', doneBadge: '+1 Vestgavl ull ✓' },
      { standPos: [-2.2, 2.8, 2.98], workPos: [-2.2, 3.5, 3.74], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Presser 200 mm ullmatter knevegg SV' },
      { standPos: [-2.2, 2.8, -2.35], workPos: [-2.2, 4.9, -2.79], action: 'trowel', pose: 'reach', carry: 'insulation', label: 'Presser 250 mm ull i 34° skråtak NV', doneBadge: '+1 Skråtak V ✓' },
      { standPos: [-2.0, 3.58, -1.1], workPos: [-2.0, 5.65, -0.2], action: 'trowel', pose: 'reach', carry: 'insulation', label: 'Legger 350 mm krysslagt loftull vest', doneBadge: '+1 350 mm Loft V ✓' },
    ]),
    ...buildSeries(0.48, 0.74, [
      { standPos: [-2.0, 3.58, -1.1], workPos: [-2.0, 5.42, -0.2], action: 'trowel', pose: 'reach', carry: 'membrane', label: 'Stifter 0,15 mm PE-dampsperre i 2. etg himling V' },
      { standPos: [-4.02, 2.8, -1.5], workPos: [-4.56, 3.85, -1.5], action: 'trowel', pose: 'stand', carry: 'membrane', label: 'Teiper dampsperre i vestgavl & knevegger', doneBadge: '+1 Dampsperre V ✓' },
    ]),
    ...buildSeries(0.74, 0.94, [...oskarCeilingBattens, ...oskarWallBattens]),
    ...buildSeries(0.94, 1.0, [
      { standPos: [-2.4, 2.8, -2.6], workPos: [-2.25, 3.45, -3.6], action: 'measure', pose: 'stand', carry: 'none', label: 'Sjekker klemte dampsperreskjøter vest 2. etg', doneBadge: '+1 Kontrollsjekk ✓' },
    ]),
  ];
}

// ============================================================================
// STEP 14 — 3 Workers:
//   0 = Ingrid (flislegger)
//   1 = Håkon  (rorlegger)
//   2 = Lars   (tomrer — 9× 15mm kryssfiner + 9× 12,5mm våtromsgips + HC eiketerskel + eikeservant)
// ============================================================================
function buildStep14Track(workerIdx: number): PieceChoreographySegment[] {
  if (workerIdx === 0) {
    // INGRID (flislegger):
    // 0.00..0.12: 16 active material-fetch & BVN wetroom prep tasks in East staging workshop (100% clear of bathroom doorway while Lars screws 18 wall sheets!)
    // 0.12..0.22: 5 kneeling screed & 25 mm waterproof threshold curb stops (1:50 shower / 1:100 floor)
    // 0.22..0.34: 5 clamping-ring slukmansjett, corner-band & 7-pipe-collar sealing stops
    // 0.34..0.48: 6 2-coat liquid membrane rolling stops across floor, curb & all 4 walls
    // 0.48..0.66: 13 wall-course, window-reveal, 60×60 floor-tile, envelope-cut & stainless grate stops
    // 0.66..0.76: 6 individual perimeter silicone corner-bead stops (matching 6 3D beads 1:1!)
    // 0.76..0.88: 4 active basin & backlit-LED-mirror fetch/prep stops in East workshop while Lars & Håkon mount vanity & WC
    // 0.88..1.00: 2 bathroom installation stops mounting porcelain basin & backlit LED mirror
    const ingridPrepStops: ChoreographyItem[] = [
      { standPos: [1.35, 0.02, -1.65], workPos: [1.35, 0.06, -2.15], action: 'roller', pose: 'kneel', carry: 'membrane', label: 'Bærer inn våtromsprimer & klargjør blandestasjon', doneBadge: '+1 Primer ✓' },
      { standPos: [1.95, 0.02, -1.65], workPos: [1.95, 0.32, -2.15], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Bærer inn slukmansjett & merker senteråpning', doneBadge: '+1 Slukmansjett ✓' },
      { standPos: [2.55, 0.02, -1.65], workPos: [2.55, 0.32, -2.15], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Kapper inner- og ytterhjørnebånd til våtsone (BVN 34.010)', doneBadge: '+4 Hjørnebånd ✓' },
      { standPos: [3.15, 0.02, -1.65], workPos: [3.15, 0.32, -2.15], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Klargjør alle 7 rørmansjetter for dusj, servant & WC', doneBadge: '+7 Mansjetter ✓' },
      { standPos: [1.45, 0.02, -0.45], workPos: [1.45, 0.25, -0.95], action: 'drill', pose: 'stand', carry: 'membrane', label: 'Bærer inn smøremembran spann #1 & visper homogen masse' },
      { standPos: [2.15, 0.02, -0.45], workPos: [2.15, 0.25, -0.95], action: 'roller', pose: 'kneel', carry: 'membrane', label: 'Bærer inn smøremembran spann #2 (krav ≥ 1,5 kg/m²)', doneBadge: '+2 Membranspann ✓' },
      { standPos: [2.85, 0.02, -0.45], workPos: [2.85, 0.18, -0.95], action: 'trowel', pose: 'kneel', carry: 'tile', label: 'Bærer inn 60×60 porselensflis pakke #1 til mellomlager', doneBadge: '+1 Flispakke ✓' },
      { standPos: [3.45, 0.02, -0.45], workPos: [3.45, 0.18, -0.95], action: 'trowel', pose: 'kneel', carry: 'tile', label: 'Bærer inn 60×60 porselensflis pakke #2 & sjekker kaliber', doneBadge: '+1 Flispakke ✓' },
      { standPos: [1.65, 0.02, 0.85], workPos: [1.65, 0.18, 0.35], action: 'trowel', pose: 'kneel', carry: 'tile', label: 'Bærer inn 60×60 gulvflis pakke #3 & sorterer brenning', doneBadge: '+1 Gulvflis ✓' },
      { standPos: [2.35, 0.02, 0.85], workPos: [2.35, 0.18, 0.35], action: 'trowel', pose: 'kneel', carry: 'tile', label: 'Bærer inn 60×60 gulvflis pakke #4 & merker kuvertsnitt', doneBadge: '+1 Gulvflis ✓' },
      { standPos: [3.05, 0.02, 0.85], workPos: [3.05, 0.24, 0.35], action: 'measure', pose: 'kneel', carry: 'tile', label: 'Risser & kapper kuvertfliser til 1:50 dusjsone på fliskutter', doneBadge: '+4 Kuvertfliser ✓' },
      { standPos: [1.45, 0.02, 1.85], workPos: [1.45, 0.22, 1.35], action: 'trowel', pose: 'kneel', carry: 'bolt', label: 'Bærer inn syrefast klemring, slukrist & 8 mm tannsparkel', doneBadge: '+1 Sluksett ✓' },
      { standPos: [2.25, 0.02, 1.85], workPos: [2.25, 0.22, 1.35], action: 'trowel', pose: 'kneel', carry: 'screw', label: 'Bærer inn 3 mm fliskryss, nivåklips & våtromssilikon' },
      { standPos: [1.35, 0.02, -1.65], workPos: [1.35, 0.34, -2.15], action: 'drill', pose: 'stand', carry: 'membrane', label: 'Visper fiberarmert fallsparkel til riktig konsistens', doneBadge: '+1 Fallmasse ✓' },
      { standPos: [1.95, 0.02, -1.65], workPos: [1.95, 0.28, -2.15], action: 'measure', pose: 'kneel', carry: 'bolt', label: 'Kalibrerer krysslaser for 1:50 dusjfall & 25 mm oppkant' },
      { standPos: [-1.48, 0.02, -0.58], workPos: [-1.95, 0.08, -0.95], action: 'measure', pose: 'kneel', carry: 'none', label: 'Kontrollerer flukt og høyde ved baderomsterskel før støp' },
    ];

    return [
      ...buildSeries(0.0, 0.12, ingridPrepStops),
      ...buildSeries(0.12, 0.22, [
        { standPos: [-3.55, 0.02, -2.85], workPos: [-3.75, 0.03, -2.95], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Legger & trekker 1:50 lokal dusjfallstøp mot klemringssluk' },
        { standPos: [-3.95, 0.02, -2.1], workPos: [-4.32, 0.03, -2.35], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Avretter 1:100 gulvfall langs vestvegg med rettholt' },
        { standPos: [-2.5, 0.02, -2.85], workPos: [-2.3, 0.03, -3.2], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Avretter 1:100 fall fra servantsone inn mot sluk' },
        { standPos: [-2.5, 0.02, -1.95], workPos: [-2.35, 0.03, -1.6], action: 'measure', pose: 'kneel', carry: 'none', label: 'Kontrollerer 1:50 / 1:100 fall med digitalt vater' },
        { standPos: [-2.6, 0.02, -1.62], workPos: [-2.6, 0.03, -1.22], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Bygger ≥ 25 mm vanntett oppkant ved dørterskel (§ 13-15)', doneBadge: '+1 Fall 1:50 ✓' },
      ]),
      ...buildSeries(0.22, 0.34, [
        { standPos: [-3.52, 0.03, -2.85], workPos: [-3.75, 0.04, -2.95], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Bakter butyl-slukmansjett & skrur syrefast klemring', doneBadge: '+1 Slukmansjett ✓' },
        { standPos: [-3.9, 0.03, -2.95], workPos: [-4.46, 0.08, -3.54], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Forsegler armerte hjørnebånd langs vest- og nordvegg' },
        { standPos: [-2.48, 0.03, -2.15], workPos: [-2.07, 0.08, -2.42], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Forsegler hjørnebånd langs østvegg & 25 mm terskeloppkant', doneBadge: '+1 Hjørnebånd ✓' },
        { standPos: [-2.52, 0.03, -2.95], workPos: [-2.5, 0.56, -3.55], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Montering av rørmansjetter rundt dusj- og servantuttak' },
        { standPos: [-3.72, 0.03, -1.65], workPos: [-4.23, 0.31, -1.62], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Forsegler rørmansjetter rundt WC-avløp & spylerør', doneBadge: '+7 Mansjetter ✓' },
      ]),
      ...buildSeries(0.34, 0.48, [
        { standPos: [-3.55, 0.04, -2.75], workPos: [-3.75, 0.04, -3.1], action: 'roller', pose: 'kneel', carry: 'membrane', label: 'Ruller 1. strøk smøremembran i dusjsone & rundt sluk' },
        { standPos: [-2.6, 0.04, -1.75], workPos: [-2.6, 0.04, -1.24], action: 'roller', pose: 'kneel', carry: 'none', label: 'Ruller 2. krysslagte strøk smøremembran på gulv & oppkant', doneBadge: '+1 Gulvmembran ✓' },
        { standPos: [-3.88, 0.04, -2.45], workPos: [-4.47, 1.24, -2.45], action: 'roller', pose: 'stand', carry: 'membrane', label: 'Ruller 2 strøk våtromsmembran på vestvegg (≥1,5 kg/m²)' },
        { standPos: [-3.45, 0.04, -2.95], workPos: [-3.45, 1.35, -3.56], action: 'roller', pose: 'stand', carry: 'none', label: 'Ruller smøremembran på nordvegg & rundt baderomsvindu' },
        { standPos: [-2.48, 0.04, -2.45], workPos: [-2.07, 1.24, -2.45], action: 'roller', pose: 'stand', carry: 'membrane', label: 'Ruller smøremembran på østvegg i full høyde' },
        { standPos: [-3.72, 0.04, -1.75], workPos: [-3.76, 1.24, -1.27], action: 'roller', pose: 'stand', carry: 'none', label: 'Forsegler sørvegg & WC-sisternekasse + våtfilmsmåling', doneBadge: '+1 Membran OK ✓' },
      ]),
      ...buildSeries(0.48, 0.66, [
        { standPos: [-3.85, 0.06, -2.7], workPos: [-4.46, 0.34, -2.42], action: 'trowel', pose: 'kneel', carry: 'tile', label: 'Trekker flislim & setter 60×60 veggflis skift #1/4', doneBadge: '+1 Flisskift ✓' },
        { standPos: [-2.52, 0.06, -2.4], workPos: [-2.07, 0.945, -2.42], action: 'trowel', pose: 'stand', carry: 'tile', label: 'Setter 60×60 veggflis skift #2/4 på vest- og østvegg', doneBadge: '+1 Flisskift ✓' },
        { standPos: [-3.85, 0.06, -2.1], workPos: [-4.46, 1.55, -2.42], action: 'trowel', pose: 'stand', carry: 'tile', label: 'Setter 60×60 veggflis skift #3/4 i vater', doneBadge: '+1 Flisskift ✓' },
        { standPos: [-2.52, 0.06, -2.1], workPos: [-2.07, 2.155, -2.42], action: 'trowel', pose: 'reach', carry: 'tile', label: 'Setter øvre 60×60 veggflis skift #4/4 mot himling', doneBadge: '+1 Veggflis Ø/V ✓' },
        { standPos: [-3.45, 0.06, -2.95], workPos: [-3.1, 1.5, -3.55], action: 'trowel', pose: 'stand', carry: 'tile', label: 'Flislegger nordvegg & gjærer flislister i vindussmyg' },
        { standPos: [-3.72, 0.06, -1.75], workPos: [-4.21, 0.61, -1.62], action: 'trowel', pose: 'kneel', carry: 'tile', label: 'Flislegger sørvegg & innebygd WC-sisternekasse m/stålhjørne', doneBadge: '+4 Vegger flislagt ✓' },
        { standPos: [-3.85, 0.06, -2.9], workPos: [-4.18, 0.05, -3.28], action: 'trowel', pose: 'kneel', carry: 'tile', label: 'Legger 60×60 gulvflis rad 1 i dusjsone NV', doneBadge: '+4 Gulvfliser ✓' },
        { standPos: [-2.5, 0.06, -2.9], workPos: [-2.38, 0.05, -3.28], action: 'trowel', pose: 'kneel', carry: 'tile', label: 'Legger 60×60 gulvflis rad 1–2 NØ ved servantsone' },
        { standPos: [-3.55, 0.06, -2.65], workPos: [-3.75, 0.048, -2.95], action: 'trowel', pose: 'kneel', carry: 'tile', label: 'Legger kuvertkuttede 60×60 dusjfliser m/fall 1:50 til sluk', doneBadge: '+1 Kuvertfall ✓' },
        { standPos: [-3.85, 0.06, -2.0], workPos: [-4.18, 0.05, -2.08], action: 'trowel', pose: 'kneel', carry: 'tile', label: 'Legger 60×60 gulvflis midtfelt vest foran WC', doneBadge: '+4 Gulvfliser ✓' },
        { standPos: [-2.55, 0.06, -2.0], workPos: [-2.38, 0.05, -2.08], action: 'trowel', pose: 'kneel', carry: 'tile', label: 'Legger 60×60 gulvflis midtfelt øst & dørparti' },
        { standPos: [-2.6, 0.06, -1.68], workPos: [-2.98, 0.05, -1.48], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Fuger baderomsgulv & vegger med vannavvisende epoksyfuge' },
        { standPos: [-3.52, 0.06, -2.8], workPos: [-3.75, 0.06, -2.95], action: 'trowel', pose: 'kneel', carry: 'bolt', label: 'Tilpasser & legger børstet rustfri slukrist i flukt', doneBadge: '+1 Slukrist ✓' },
      ]),
      ...buildSeries(0.66, 0.76, [
        { standPos: [-3.9, 0.06, -2.95], workPos: [-4.448, 1.24, -3.528], action: 'trowel', pose: 'stand', carry: 'screw', label: 'Legger elastisk våtromssilikon i stående NV-hjørne #1/6' },
        { standPos: [-2.5, 0.06, -2.95], workPos: [-2.082, 1.24, -3.528], action: 'trowel', pose: 'stand', carry: 'none', label: 'Glatter våtromssilikon i stående NØ-hjørne #2/6' },
        { standPos: [-3.48, 0.06, -2.95], workPos: [-3.28, 0.064, -3.528], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Fuger gulv/vegg-overgang nordvegg m/silikon #3/6' },
        { standPos: [-3.9, 0.06, -2.25], workPos: [-4.448, 0.064, -2.42], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Fuger gulv/vegg-overgang vestvegg m/silikon #4/6' },
        { standPos: [-2.5, 0.06, -2.25], workPos: [-2.082, 0.064, -2.42], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Fuger gulv/vegg-overgang østvegg m/silikon #5/6' },
        { standPos: [-3.65, 0.06, -1.75], workPos: [-3.76, 0.064, -1.28], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Fuger gulv/vegg-overgang sørvegg m/soppdrepende silikon #6/6', doneBadge: '+6 Silikonfuger ✓' },
      ]),
      ...buildSeries(0.76, 0.88, [
        { standPos: [1.55, 0.02, -0.85], workPos: [1.55, 0.36, -1.35], action: 'trowel', pose: 'kneel', carry: 'board', label: 'Bærer inn porselensservant & monterer bunnventilpakning', doneBadge: '+1 Servant klargjort ✓' },
        { standPos: [1.55, 0.02, -0.85], workPos: [1.55, 0.42, -1.35], action: 'measure', pose: 'kneel', carry: 'none', label: 'Kontrollerer planhet & påfører sanitærsilikon på anleggskant' },
        { standPos: [2.35, 0.02, -0.85], workPos: [2.35, 0.45, -1.35], action: 'drill', pose: 'kneel', carry: 'board', label: 'Bærer inn bakbelyst IP44 LED-speil & fester opphengsbrakett', doneBadge: '+1 LED-speil klargjort ✓' },
        { standPos: [2.35, 0.02, -0.85], workPos: [2.35, 0.48, -1.35], action: 'measure', pose: 'stand', carry: 'none', label: 'Tester 2700K LED-driver & duggfri speilvarme før montering' },
      ]),
      ...buildSeries(0.88, 1.0, [
        { standPos: [-2.5, 0.06, -2.58], workPos: [-2.5, 0.98, -3.29], action: 'trowel', pose: 'stand', carry: 'board', label: 'Setter & silikonerer porselensservant på eikeskapet', doneBadge: '+1 Servant ✓' },
        { standPos: [-2.5, 0.06, -2.58], workPos: [-2.5, 1.57, -3.51], action: 'drill', pose: 'reach', carry: 'board', label: 'Henger opp & kobler bakbelyst IP44 LED-speil over servant', doneBadge: '+1 LED-speil ✓' },
      ]),
    ];
  }

  if (workerIdx === 1) {
    // HÅKON (rorlegger):
    // Continuous active VVS work in Teknisk rom & East assembly bench (0.00..0.76), then wall-hung WC (0.76..0.88) & shower/glass/mixer (0.88..1.00)!
    const hakonEarlyVvs: ChoreographyItem[] = [
      { standPos: [-1.45, 0.02, -2.5], workPos: [-2.05, 1.3, -2.5], action: 'pipe', pose: 'stand', carry: 'pipe', label: 'Bærer inn rørdeler & stenger kursene til bad i fordelerskap' },
      { standPos: [-1.45, 0.02, -2.85], workPos: [-2.02, 1.12, -3.15], action: 'pipe', pose: 'stand', carry: 'bolt', label: 'Kontrollerer CC 150 mm feste på dusj-veggbokser fra bakside', doneBadge: '+2 Veggbokser ✓' },
      { standPos: [-1.45, 0.02, -2.65], workPos: [-2.02, 0.56, -2.95], action: 'pipe', pose: 'kneel', carry: 'bolt', label: 'Låser servant-veggbokser & avløpsbend i stenderverk', doneBadge: '+3 Utstikk ✓' },
      { standPos: [-1.45, 0.02, -1.85], workPos: [-2.02, 0.44, -1.62], action: 'measure', pose: 'kneel', carry: 'none', label: 'Kontrollerer M12 bærestag & 320 mm høyde på WC-sisterne' },
      { standPos: [-1.45, 0.02, -2.5], workPos: [-2.05, 1.44, -2.5], action: 'pipe', pose: 'stand', carry: 'pipe', label: 'Kobler trykkprøvingspumpe på varmtvannskurs i fordelerskap' },
      { standPos: [-1.45, 0.02, -2.5], workPos: [-2.05, 1.26, -2.5], action: 'pipe', pose: 'stand', carry: 'none', label: 'Trykktester rør-i-rør kurser ved 10 bar (TEK17 § 15-5)', doneBadge: '10 bar VVS OK ✓' },
      { standPos: [-1.45, 0.02, -2.5], workPos: [-2.05, 0.68, -2.26], action: 'measure', pose: 'kneel', carry: 'bolt', label: 'Tester Waterguard magnetventil & lekkasjesensor på gulv', doneBadge: '+1 Waterguard ✓' },
      { standPos: [-1.45, 0.02, -2.7], workPos: [-1.66, 0.8, -3.22], action: 'pipe', pose: 'stand', carry: 'pipe', label: 'Justering av sikkerhetsventil (9 bar) på 200 L bereder' },
      { standPos: [-1.45, 0.02, -2.5], workPos: [-1.96, 0.12, -2.72], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Tester fritt avløp fra fordelerskap-overløp til sluk' },
      { standPos: [-0.75, 0.02, -2.65], workPos: [-1.1, 1.85, -3.15], action: 'measure', pose: 'reach', carry: 'none', label: 'Kontrollerer avtrekkskanal Ø125 til våtrom før gipsing' },
      { standPos: [-1.35, 0.02, -1.75], workPos: [-2.02, 0.9, -2.1], action: 'pipe', pose: 'stand', carry: 'bolt', label: 'Monterer varerørsmuffer og tetteskiver i fordelerskap' },
      { standPos: [-1.45, 0.02, -2.5], workPos: [-2.05, 1.3, -2.5], action: 'inspect', pose: 'stand', carry: 'none', label: 'Signerer trykkprøvingsprotokoll for skjult VVS-anlegg', doneBadge: '+1 VVS-protokoll ✓' },
    ];

    return [
      ...buildSeries(0.0, 0.22, hakonEarlyVvs),
      ...buildSeries(0.22, 0.48, [
        { standPos: [0.45, 0.02, -1.85], workPos: [0.45, 0.35, -2.35], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Bærer inn krom vannlås, bunnventil & fleksislanger', doneBadge: '+1 Avløpssett ✓' },
        { standPos: [0.45, 0.02, -1.85], workPos: [0.45, 0.42, -2.35], action: 'pipe', pose: 'kneel', carry: 'bolt', label: 'Monterer eksenterkoblinger & rosetter til termostatbatteri' },
        { standPos: [-1.45, 0.02, -2.5], workPos: [-2.05, 1.3, -2.5], action: 'measure', pose: 'stand', carry: 'none', label: 'Kontrollerer manometer på rør-i-rør mens membran herder' },
        { standPos: [0.45, 0.02, -1.85], workPos: [0.45, 0.45, -2.35], action: 'pipe', pose: 'stand', carry: 'pipe', label: 'Bærer inn takdusj-stigerør & monterer veggfester', doneBadge: '+1 Takdusj klargjort ✓' },
      ]),
      ...buildSeries(0.48, 0.76, [
        { standPos: [0.45, 0.02, -1.85], workPos: [0.45, 0.38, -2.35], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Bærer inn spylerørsstuss & Ø110 mansjett for vegghengt WC' },
        { standPos: [0.45, 0.02, -1.85], workPos: [0.45, 0.38, -2.35], action: 'measure', pose: 'kneel', carry: 'none', label: 'Måler og kapper spylerør & avløpsstuss på millimeteren', doneBadge: '+2 WC-stusser ✓' },
        { standPos: [0.45, 0.02, -0.85], workPos: [0.45, 0.35, -1.35], action: 'drill', pose: 'kneel', carry: 'bolt', label: 'Bærer inn lydisoleringsplate, M12 muttere & spyleknapp-ramme' },
        { standPos: [0.45, 0.02, -0.85], workPos: [0.45, 0.4, -1.35], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Bærer inn elektrisk/vannbåren håndklevarmer & veggbraketter', doneBadge: '+1 Håndklevarmer ✓' },
        { standPos: [-0.85, 0.02, -1.55], workPos: [-1.25, 0.4, -1.95], action: 'drill', pose: 'kneel', carry: 'bolt', label: 'Klargjør U-profil i børstet stål & støttestag for dusjvegg' },
        { standPos: [-1.45, 0.02, -2.5], workPos: [-2.05, 1.3, -2.5], action: 'pipe', pose: 'stand', carry: 'none', label: 'Klargjør kursmerking i rør-i-rør fordelerskap før armatur' },
      ]),
      ...buildSeries(0.76, 0.88, [
        { standPos: [-3.65, 0.06, -1.72], workPos: [-4.02, 0.44, -1.62], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Bolter vegghengt WC-skål m/lydplate i 15 mm kryssfiner', doneBadge: '+1 Vegghengt WC ✓' },
        { standPos: [-3.65, 0.06, -1.72], workPos: [-4.205, 1.04, -1.62], action: 'drill', pose: 'stand', carry: 'bolt', label: 'Klikker inn to-trinns spyleknapp (3/6 L) & tester spyling', doneBadge: '+1 Spyleknapp ✓' },
      ]),
      ...buildSeries(0.88, 1.0, [
        { standPos: [-3.65, 0.06, -2.75], workPos: [-3.75, 1.12, -3.49], action: 'pipe', pose: 'stand', carry: 'pipe', label: 'Monterer termostatisk takdusj & tetter rosetter mot flis', doneBadge: '+1 Takdusj ✓' },
        { standPos: [-2.62, 0.06, -2.55], workPos: [-3.05, 1.06, -3.05], action: 'drill', pose: 'stand', carry: 'board', label: 'Skrur 8 mm herdet dusjglassvegg & tverrstag', doneBadge: '+1 Dusjvegg ✓' },
        { standPos: [-3.75, 0.06, -2.18], workPos: [-4.41, 1.38, -2.18], action: 'pipe', pose: 'stand', carry: 'bolt', label: 'Monterer håndklevarmer, ettgreps servantbatteri & vannlås', doneBadge: '+1 Armatur OK ✓' },
      ]),
    ];
  }

  // LARS (workerIdx === 2, tomrer):
  //   0.00..0.06: 9 individual 15 mm konstruksjonskryssfiner backing sheets (carry: 'board', action: 'drill')
  //   0.06..0.12: 9 individual 12,5 mm våtromsgips sheets (carry: 'gypsum', action: 'drill')
  //   0.12..0.66: 10 active oak joinery & vanity cabinet fabrication stops in South-East living room (zero idle standing!)
  //   0.66..0.69: Solid oak HC bathroom threshold kneeling in hallway [-2.6, 0.02, -0.68]
  //   0.69..0.76: 2 active hardwax-oiling & wall-rail prep stops
  //   0.76..0.82: Screws floating oak vanity carcass into 15 mm plywood backing
  //   0.82..0.88: Mounts & aligns lower + upper solid oak drawer fronts (2 pieces)
  //   0.88..1.00: 3 active final soft-close, door-jamb & ≤25 mm HC-threshold verification stops
  const bathWallStops: { stand: [number, number, number]; work: [number, number, number]; pose: DynamicWorkerPose; name: string }[] = [
    { stand: [-3.92, 0.02, -3.0], work: [-4.51, 1.24, -3.005], pose: 'stand', name: 'vest N' },
    { stand: [-3.92, 0.02, -1.85], work: [-4.51, 1.24, -1.835], pose: 'stand', name: 'vest S' },
    { stand: [-3.85, 0.02, -2.95], work: [-3.89, 1.24, -3.6], pose: 'stand', name: 'nord V (rundt vindu)' },
    { stand: [-2.7, 0.02, -2.95], work: [-2.67, 1.24, -3.6], pose: 'stand', name: 'nord Ø (rundt vindu)' },
    { stand: [-2.62, 0.02, -3.0], work: [-2.04, 1.24, -3.005], pose: 'stand', name: 'øst N' },
    { stand: [-2.62, 0.02, -1.85], work: [-2.04, 1.24, -1.835], pose: 'stand', name: 'øst S' },
    { stand: [-3.85, 0.02, -1.82], work: [-3.895, 1.24, -1.24], pose: 'stand', name: 'sør V' },
    { stand: [-2.6, 0.02, -1.82], work: [-2.6, 1.85, -1.24], pose: 'reach', name: 'sør dørkarm' },
    { stand: [-3.75, 0.02, -1.62], work: [-4.36, 0.6, -1.62], pose: 'kneel', name: 'WC-sisternekasse' },
  ];

  const larsJoineryWorkshopStops: ChoreographyItem[] = [
    { standPos: [1.35, 0.02, 2.35], workPos: [1.85, 0.45, 2.35], action: 'measure', pose: 'kneel', carry: 'board', label: 'Bærer inn massivt eikeemne til trinnfri HC-terskel (≤25 mm)', doneBadge: '+1 Eikeemne ✓' },
    { standPos: [1.35, 0.02, 2.35], workPos: [1.85, 0.45, 2.35], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Faser skråkant (≤25 mm) og oljer HC-eiketerskel på begge sider' },
    { standPos: [2.45, 0.02, 2.35], workPos: [2.95, 0.5, 2.35], action: 'drill', pose: 'kneel', carry: 'board', label: 'Bærer inn eikesider til 78 cm vegghengt servantskap', doneBadge: '+2 Skapsider ✓' },
    { standPos: [2.45, 0.02, 2.35], workPos: [2.95, 0.52, 2.35], action: 'drill', pose: 'kneel', carry: 'board', label: 'Bærer inn bunn- og bakstykke & skrur eikeskrog i vinkel', doneBadge: '+1 Eikeskrog ✓' },
    { standPos: [2.45, 0.02, 2.35], workPos: [2.95, 0.55, 2.35], action: 'drill', pose: 'stand', carry: 'none', label: 'Sager utsparing for vannlås & rør-i-rør i servantskap-rygg' },
    { standPos: [3.35, 0.02, 2.35], workPos: [3.85, 0.48, 2.35], action: 'drill', pose: 'kneel', carry: 'screw', label: 'Bærer inn dempede uttrekksskinner & skrur dem i skapsidene', doneBadge: '+4 Skuffeskinner ✓' },
    { standPos: [3.35, 0.02, 1.45], workPos: [3.85, 0.46, 1.45], action: 'drill', pose: 'kneel', carry: 'board', label: 'Bærer inn og monterer nedre heltre eik skuffekasse #1/2', doneBadge: '+1 Skuffekasse ✓' },
    { standPos: [3.35, 0.02, 1.45], workPos: [3.85, 0.52, 1.45], action: 'drill', pose: 'kneel', carry: 'board', label: 'Bærer inn og monterer øvre U-utspart eik skuffekasse #2/2', doneBadge: '+1 Skuffekasse ✓' },
    { standPos: [2.45, 0.02, 1.45], workPos: [2.95, 0.48, 1.45], action: 'drill', pose: 'kneel', carry: 'bolt', label: 'Bærer inn børstede stålgrep & forborer eik skuffefronter', doneBadge: '+2 Stålgrep ✓' },
    { standPos: [1.55, 0.02, 1.45], workPos: [2.05, 0.48, 1.45], action: 'roller', pose: 'kneel', carry: 'none', label: 'Behandler alle eikeflater med vannavvisende hardvoksolje' },
  ];

  return [
    ...buildSeries(
      0.0,
      0.06,
      bathWallStops.map((s, i) => ({
        standPos: s.stand,
        workPos: s.work,
        action: 'drill' as WorkerAction,
        pose: s.pose,
        carry: 'board' as CarriedMaterialType,
        label: `Skrur 15 mm konstruksjonskryssfiner #${i + 1}/9 (${s.name})`,
        doneBadge: '+1 Kryssfiner 15mm ✓',
      }))
    ),
    ...buildSeries(
      0.06,
      0.12,
      bathWallStops.map((s, i) => ({
        standPos: s.stand,
        workPos: s.work,
        action: 'drill' as WorkerAction,
        pose: s.pose,
        carry: 'gypsum' as CarriedMaterialType,
        label: `Skrur 12,5 mm grønn våtromsplate #${i + 1}/9 (${s.name})`,
        doneBadge: '+1 Våtromsplate ✓',
      }))
    ),
    ...buildSeries(0.12, 0.66, larsJoineryWorkshopStops),
    ...buildSeries(0.66, 0.69, [
      { standPos: [-2.6, 0.02, -0.68], workPos: [-2.6, 0.042, -1.2], action: 'drill', pose: 'kneel', carry: 'board', label: 'Skrur massiv HC-eiketerskel over membranoppkant', doneBadge: '+1 Eiketerskel ✓' },
    ]),
    ...buildSeries(0.69, 0.76, [
      { standPos: [1.55, 0.02, 1.45], workPos: [2.05, 0.52, 1.45], action: 'drill', pose: 'kneel', carry: 'bolt', label: 'Fester kraftige bærebeslag i servantskap-skroget', doneBadge: '+2 Opphengsbeslag ✓' },
      { standPos: [2.45, 0.02, 1.45], workPos: [2.95, 0.52, 1.45], action: 'measure', pose: 'stand', carry: 'none', label: 'Kontrollerer diagonalmål på eik servantskap før innløfting' },
    ]),
    ...buildSeries(0.76, 0.82, [
      { standPos: [-2.5, 0.06, -2.62], workPos: [-2.5, 0.72, -3.29], action: 'drill', pose: 'stand', carry: 'board', label: 'Skrur vegghengt eik servantskap-skrog i 15 mm kryssfiner', doneBadge: '+1 Servantskap ✓' },
    ]),
    ...buildSeries(0.82, 0.88, [
      { standPos: [-2.5, 0.06, -2.62], workPos: [-2.5, 0.6, -3.08], action: 'drill', pose: 'kneel', carry: 'board', label: 'Monterer nedre massiv eik skuffefront #1/2', doneBadge: '+1 Eikeskuff ✓' },
      { standPos: [-2.5, 0.06, -2.62], workPos: [-2.5, 0.84, -3.08], action: 'drill', pose: 'stand', carry: 'board', label: 'Monterer øvre massiv eik skuffefront #2/2', doneBadge: '+1 Eikeskuff ✓' },
    ]),
    ...buildSeries(0.88, 1.0, [
      { standPos: [-2.1, 0.02, -0.55], workPos: [-2.6, 0.05, -1.2], action: 'measure', pose: 'kneel', carry: 'none', label: 'Kontrollerer HC-terskelhøyde 23 mm ≤ 25 mm (§ 12-13)', doneBadge: '+1 HC OK ✓' },
      { standPos: [-2.1, 0.02, -0.55], workPos: [-2.22, 1.15, -1.2], action: 'measure', pose: 'stand', carry: 'none', label: 'Sjekker lodd og fri bredde ≥ 800 mm i M9 døråpning (§ 12-6)' },
      { standPos: [-1.55, 0.02, -0.55], workPos: [-2.05, 0.72, -1.2], action: 'inspect', pose: 'stand', carry: 'none', label: 'Sluttkontrollerer eikeinnredning og fugeklaring mot bad' },
    ]),
  ];
}

// ============================================================================
// STEP 15 — 4 Workers:
//   0 = Eirik  (snekker, 1. etg East / Parquet-E / Window Trims / Kitchen / Stair-S)
//   1 = Ingrid (flislegger, Brannmur / 10-seg Elementpipe / Vedovn & Gnistplate)
//   2 = Henrik (snekker, 2. etg 48×98 Partition / Parquet-2 / Doors & Trims / Built-ins & Attic Hatch)
//   3 = Lars   (tomrer,  1. etg West / Parquet-W / Doors & Fixed Fotlister / Oak Furniture / Stair-N)
// ============================================================================
function buildStep15Track(workerIdx: number): PieceChoreographySegment[] {
  if (workerIdx === 0) {
    // EIRIK:
    // 0.00..0.14: 1st-floor East drywall, ceiling panels, R30 East column & LED spots
    // 0.14..0.16: 1st-floor East ullpapp underlayment
    // 0.16..0.28: 14 kneeling parquet stops across East dry floor (X = 4.2 -> 0.3)
    // 0.28..0.42: 14 post-parquet window utforinger/gerikter + split ≤ 4.5m East baseboards + column collar
    // 0.42..0.56: 10-piece Scandinavian kitchen (Tall tower + 5×0.67m carcasses + 40mm oak counter + upper + sink + hood)
    // 0.56..0.60: South oak stair stringer (Z = 1.9)
    // 0.60..0.735: All 15 solid oak stair treads (exact [s.x, s.y, 1.4]!) + 0.735..0.74 level check
    // 0.74..0.86: All 34 South stair balusters (Z = 1.9)
    // 0.86..0.89: 3 oak newels (South bottom + SW/SE gallery)
    // 0.89..0.91: South oak gallery bottom shoe rail
    // 0.91..0.97: 31 gallery balusters (22 South + 9 East)
    // 0.97..1.00: 2 solid oak top handrails (South gallery + South 4.52m sloped stair handrail)

    const eirikParquetStops: ChoreographyItem[] = [
      { standPos: [4.1, 0.02, -2.6], workPos: [4.25, 0.018, -2.2], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker 195×1800 eikeparkett rad 1 NØ', doneBadge: '+1 Parkettrad ✓' },
      { standPos: [4.1, 0.02, 1.6], workPos: [4.25, 0.018, 2.1], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker 195×1800 eikeparkett rad 1 SØ' },
      { standPos: [3.55, 0.02, 2.2], workPos: [3.7, 0.018, 1.7], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker 14 mm eikeparkett i 1/3 forband #2', doneBadge: '+1 Parkettrad ✓' },
      { standPos: [3.55, 0.02, -2.1], workPos: [3.7, 0.018, -2.5], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Slår sammen klikk-fals øst kjøkkensone' },
      { standPos: [3.0, 0.02, -2.1], workPos: [3.15, 0.018, -1.7], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker 195×1800 eikeparkett spisesone', doneBadge: '+1 Parkettrad ✓' },
      { standPos: [3.0, 0.02, 1.8], workPos: [3.15, 0.018, 2.3], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker 195×1800 eikeparkett stue SØ' },
      { standPos: [2.45, 0.02, 2.0], workPos: [2.6, 0.018, 1.5], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker eikeparkett midtfelt stue', doneBadge: '+1 Parkettrad ✓' },
      { standPos: [2.45, 0.02, -1.9], workPos: [2.6, 0.018, -2.4], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker eikeparkett foran kjøkkenbenk' },
      { standPos: [1.9, 0.02, -2.2], workPos: [2.05, 0.018, -1.8], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Tilpasser eikeparkett ≥100 mm fra pipe', doneBadge: '+1 Brannklaring ✓' },
      { standPos: [1.9, 0.02, 1.6], workPos: [2.05, 0.018, 2.1], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker eikeparkett stue midt' },
      { standPos: [1.2, 0.02, 1.8], workPos: [1.35, 0.018, 1.3], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker eikeparkett sør for ildsted', doneBadge: '+1 Parkettrad ✓' },
      { standPos: [1.2, 0.02, -2.2], workPos: [1.35, 0.018, -2.6], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker eikeparkett nord for brannmur' },
      { standPos: [0.45, 0.02, -1.8], workPos: [0.6, 0.018, -1.4], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Tilpasser eikeparkett mot brannmur & søyle', doneBadge: '+1 Parkettrad ✓' },
      { standPos: [0.35, 0.02, 1.8], workPos: [0.45, 0.018, 2.3], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Fullfører eikeparkett østhalvdel 1. etg', doneBadge: '+1 Østgulv ✓' },
    ];

    const eirikTrimPieces: ChoreographyItem[] = [
      { standPos: [3.95, 0.02, 0.0], workPos: [4.6, 1.475, 0.0], action: 'drill', pose: 'stand', carry: 'board', label: 'Skrur hvite utforinger i østvindu (4 sider)', doneBadge: '+1 Utforing ✓' },
      { standPos: [3.95, 0.02, 0.0], workPos: [4.468, 1.475, 0.0], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Gjærer & stifter gerikter rundt østvindu', doneBadge: '+1 Gerikter ✓' },
      { standPos: [2.0, 0.02, -3.02], workPos: [2.0, 1.55, -3.7], action: 'drill', pose: 'stand', carry: 'board', label: 'Skrur utforinger i kjøkkenvindu', doneBadge: '+1 Utforing ✓' },
      { standPos: [2.0, 0.02, -3.02], workPos: [2.0, 1.55, -3.568], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Stifter gerikter rundt kjøkkenvindu', doneBadge: '+1 Gerikter ✓' },
      { standPos: [1.6, 0.02, 3.02], workPos: [1.6, 1.475, 3.7], action: 'drill', pose: 'stand', carry: 'board', label: 'Skrur utforinger i stuevindu #1', doneBadge: '+1 Utforing ✓' },
      { standPos: [1.6, 0.02, 3.02], workPos: [1.6, 1.475, 3.568], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Stifter gerikter rundt stuevindu #1', doneBadge: '+1 Gerikter ✓' },
      { standPos: [3.4, 0.02, 3.02], workPos: [3.4, 1.475, 3.7], action: 'drill', pose: 'stand', carry: 'board', label: 'Skrur utforinger i stuevindu #2', doneBadge: '+1 Utforing ✓' },
      { standPos: [3.4, 0.02, 3.02], workPos: [3.4, 1.475, 3.568], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Stifter gerikter rundt stuevindu #2', doneBadge: '+1 Gerikter ✓' },
      { standPos: [2.25, 0.02, -3.02], workPos: [2.25, 0.055, -3.568], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlist nordvegg kjøkken (4,40 m)', doneBadge: '+1 Fotlist ✓' },
      { standPos: [3.95, 0.02, -1.79], workPos: [4.468, 0.055, -1.79], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlist østvegg N (3,58 m)', doneBadge: '+1 Fotlist ✓' },
      { standPos: [3.95, 0.02, 1.79], workPos: [4.468, 0.055, 1.79], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlist østvegg S (3,58 m)', doneBadge: '+1 Fotlist ✓' },
      { standPos: [0.62, 0.02, 3.02], workPos: [0.625, 0.055, 3.562], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlist front Ø #1 (2,59 m)', doneBadge: '+1 Fotlist ✓' },
      { standPos: [3.22, 0.02, 3.02], workPos: [3.215, 0.055, 3.562], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlist front Ø #2 (2,59 m)', doneBadge: '+1 Fotlist ✓' },
      { standPos: [4.05, 0.02, 0.0], workPos: [4.62, 0.055, 0.0], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Gjærer fotlist-krage rundt R30 stålsøyle øst', doneBadge: '+1 Søylelist ✓' },
    ];

    const eirikKitchenPieces: ChoreographyItem[] = [
      { standPos: [0.55, 0.02, -2.42], workPos: [0.53, 1.15, -3.28], action: 'drill', pose: 'stand', carry: 'board', label: 'Skrur kjøkken høyskap m/kjøl & stekeovn', doneBadge: '+1 Høyskap ✓' },
      { standPos: [1.31, 0.02, -2.42], workPos: [1.31, 0.44, -3.28], action: 'drill', pose: 'kneel', carry: 'board', label: 'Skrur underskap-skrog #1/5 (67 cm, X=1,31)', doneBadge: '+1 Skrog #1 ✓' },
      { standPos: [1.98, 0.02, -2.42], workPos: [1.98, 0.44, -3.28], action: 'drill', pose: 'kneel', carry: 'board', label: 'Skrur vaskeskap-skrog #2/5 (67 cm, X=1,98)', doneBadge: '+1 Skrog #2 ✓' },
      { standPos: [2.65, 0.02, -2.42], workPos: [2.65, 0.44, -3.28], action: 'drill', pose: 'kneel', carry: 'board', label: 'Skrur underskap-skrog #3/5 m/lekkasjebakke', doneBadge: '+1 Skrog #3 ✓' },
      { standPos: [3.32, 0.02, -2.42], workPos: [3.32, 0.44, -3.28], action: 'drill', pose: 'kneel', carry: 'board', label: 'Skrur komfyrskap-skrog #4/5 (67 cm, X=3,32)', doneBadge: '+1 Skrog #4 ✓' },
      { standPos: [3.99, 0.02, -2.42], workPos: [3.99, 0.44, -3.28], action: 'drill', pose: 'kneel', carry: 'board', label: 'Skrur skuffeskap-skrog #5/5 (67 cm, X=3,99)', doneBadge: '+1 Skrog #5 ✓' },
      { standPos: [2.65, 0.02, -2.42], workPos: [2.65, 0.89, -3.27], action: 'drill', pose: 'stand', carry: 'board', label: 'Legger & skrur 40 mm heltre eik benkeplate', doneBadge: '+1 Eikebenk ✓' },
      { standPos: [3.95, 0.02, -2.42], workPos: [4.03, 1.92, -3.38], action: 'drill', pose: 'reach', carry: 'board', label: 'Henger opp overskap & varm LED benkelist', doneBadge: '+1 Overskap ✓' },
      { standPos: [2.05, 0.02, -2.42], workPos: [2.0, 1.05, -3.35], action: 'drill', pose: 'stand', carry: 'board', label: 'Monterer sprutflis, underlimt vask & Waterguard', doneBadge: '+1 Vask ✓' },
      { standPos: [3.4, 0.02, -2.42], workPos: [3.37, 1.65, -3.32], action: 'drill', pose: 'reach', carry: 'board', label: 'Monterer induksjonstopp, ventilator & komfyrvakt', doneBadge: '+1 Kjøkken ✓' },
    ];

    const eirikTreads: ChoreographyItem[] = STAIR_STEPS.map((s) => ({
      standPos:
        s.i >= 12
          ? ([-3.95, 2.81, 1.85] as [number, number, number])
          : ([s.x, s.i >= 6 ? 0.78 : 0.02, 2.38] as [number, number, number]),
      workPos: [s.x, s.y, 1.4] as [number, number, number],
      action: 'drill' as WorkerAction,
      pose:
        s.i <= 2 || s.i >= 12
          ? ('kneel' as DynamicWorkerPose)
          : s.i >= 9
          ? ('reach' as DynamicWorkerPose)
          : ('stand' as DynamicWorkerPose),
      carry: 'tread' as CarriedMaterialType,
      label: `Skrur massivt eik trappetrinn #${s.i + 1}/15`,
      doneBadge: `+1 Trinn #${s.i + 1} ✓`,
    }));

    const eirikSouthStairBalusters: ChoreographyItem[] = STAIR_BALUSTERS.map((b) => ({
      standPos:
        b.i >= 26
          ? ([-3.95, 2.81, 2.15] as [number, number, number])
          : ([b.x, b.i >= 13 ? 0.78 : 0.02, 2.38] as [number, number, number]),
      workPos: [b.x, Number((b.yBase + 0.45).toFixed(3)), 1.9] as [number, number, number],
      action: 'drill' as WorkerAction,
      pose: b.i >= 19 && b.i < 26 ? ('reach' as DynamicWorkerPose) : ('stand' as DynamicWorkerPose),
      carry: 'batten' as CarriedMaterialType,
      label: `Skrur trappespile sør #${b.i + 1}/34 (≤100 mm)`,
    }));

    const eirikGalleryBalusters: ChoreographyItem[] = [
      ...Array.from({ length: 22 }, (_, i) => {
        const bx = Number((-3.52 + i * 0.108).toFixed(3));
        return {
          standPos: [bx, 2.81, 2.88] as [number, number, number],
          workPos: [bx, 3.3, 2.4] as [number, number, number],
          action: 'drill' as WorkerAction,
          pose: 'stand' as DynamicWorkerPose,
          carry: 'batten' as CarriedMaterialType,
          label: `Skrur gallerispile sør #${i + 1}/22`,
        };
      }),
      ...Array.from({ length: 9 }, (_, k) => {
        const zIdx = 10 + k;
        const bz = Number((0.49 + zIdx * 0.103).toFixed(3));
        return {
          standPos: [-0.68, 2.81, bz] as [number, number, number],
          workPos: [-1.2, 3.3, bz] as [number, number, number],
          action: 'drill' as WorkerAction,
          pose: 'stand' as DynamicWorkerPose,
          carry: 'batten' as CarriedMaterialType,
          label: `Skrur gallerispile øst #${k + 11}/19`,
        };
      }),
    ];

    return [
      ...buildSeries(0.0, 0.14, [
        { standPos: [3.0, 0.02, 0.0], workPos: [3.01, 2.52, 0.0], action: 'drill', pose: 'reach', carry: 'gypsum', label: 'Skrur 12,5 mm himlingsgips øst (klart av pipe)', doneBadge: '+1 Himling ✓' },
        { standPos: [3.95, 0.02, 2.2], workPos: [4.484, 1.27, 2.22], action: 'drill', pose: 'stand', carry: 'gypsum', label: 'Skrur vegggips øst S & R30 søyleinnkassing', doneBadge: '+1 Vegggips ✓' },
        { standPos: [3.95, 0.02, -2.2], workPos: [4.484, 1.27, -2.22], action: 'drill', pose: 'stand', carry: 'gypsum', label: 'Skrur vegggips øst N & nordvegg rundt vindu', doneBadge: '+1 Vegggips ✓' },
        { standPos: [2.8, 0.02, 1.5], workPos: [3.4, 2.5, 1.75], action: 'drill', pose: 'reach', carry: 'screw', label: 'Monterer LED-downlights & ELKO-rammer øst', doneBadge: '+1 Downlights ✓' },
      ]),
      ...buildSeries(0.14, 0.16, [
        { standPos: [2.4, 0.02, 0.4], workPos: [2.24, 0.01, 0.0], action: 'roller', pose: 'kneel', carry: 'membrane', label: 'Ruller ut trinnlyds-ullpapp på tørt stuegulv', doneBadge: '+1 Ullpapp ✓' },
      ]),
      ...buildSeries(0.16, 0.28, eirikParquetStops),
      ...buildSeries(0.28, 0.42, eirikTrimPieces),
      ...buildSeries(0.42, 0.56, eirikKitchenPieces),
      ...buildSeries(0.56, 0.6, [
        { standPos: [-1.4, 0.02, 2.38], workPos: [-1.835, 1.44, 1.9], action: 'drill', pose: 'stand', carry: 'beam', label: 'Bolter søndre heltre eik trappevange (Z=1,90)', doneBadge: '+1 Sørvange ✓' },
      ]),
      ...buildSeries(0.6, 0.735, eirikTreads),
      ...buildSeries(0.735, 0.74, [
        { standPos: [-3.95, 2.81, 1.85], workPos: [-3.62, 2.79, 1.4], action: 'measure', pose: 'kneel', carry: 'none', label: 'Kontrollerer trinnstigning 186 mm i vater', doneBadge: '+15 Eiketrinn ✓' },
      ]),
      ...buildSeries(0.74, 0.86, eirikSouthStairBalusters),
      ...buildSeries(0.86, 0.89, [
        { standPos: [0.45, 0.02, 2.25], workPos: [0.06, 0.56, 1.9], action: 'drill', pose: 'stand', carry: 'timber', label: 'Bolter eik bunnmegler sør (Z=1,90)', doneBadge: '+1 Megler ✓' },
        { standPos: [-3.6, 2.81, 2.88], workPos: [-3.6, 3.31, 2.4], action: 'drill', pose: 'stand', carry: 'timber', label: 'Bolter eik gallerimegler SV (2. etg)', doneBadge: '+1 Megler ✓' },
        { standPos: [-0.72, 2.81, 2.4], workPos: [-1.2, 3.31, 2.4], action: 'drill', pose: 'stand', carry: 'timber', label: 'Bolter eik gallerimegler SØ (2. etg)', doneBadge: '+1 Megler ✓' },
      ]),
      ...buildSeries(0.89, 0.91, [
        { standPos: [-2.4, 2.81, 2.88], workPos: [-2.4, 2.82, 2.4], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur eik bunnskinne/skolist galleri sør', doneBadge: '+1 Skolist ✓' },
      ]),
      ...buildSeries(0.91, 0.97, eirikGalleryBalusters),
      ...buildSeries(0.97, 1.0, [
        { standPos: [-2.4, 2.81, 2.88], workPos: [-2.4, 3.78, 2.4], action: 'drill', pose: 'stand', carry: 'beam', label: 'Skrur massiv eik håndløper på galleri sør', doneBadge: '+1 Håndløper ✓' },
        { standPos: [-1.4, 0.02, 2.38], workPos: [-1.835, 2.38, 1.9], action: 'drill', pose: 'reach', carry: 'beam', label: 'Skrur 4,52 m skrå eik håndløper sør (sist!)', doneBadge: '+1 Trapp ferdig ✓' },
      ]),
    ];
  }

  if (workerIdx === 1) {
    // INGRID (flislegger/murer):
    // 0.00..0.28: 10 course-by-course A1 100 mm firebrick brannmur & lime-plastering stops
    // 0.28..0.48: 10 individual elementpipe chimney modules (#1/10..#10/10)
    // 0.48..0.54: 3 hearth plate (gnistplate ≥ 300 mm), wood-stove & flue-collar stops
    // 0.54..1.00: 24 active masonry fine-rendering, soot-hatch sealing, kitchen splashback tiling & Teknisk rom wet-zone grouting stops (100% East/North clear of West stairwell!)
    const brannmurStops: ChoreographyItem[] = [
      { standPos: [1.35, 0.02, -1.62], workPos: [0.92, 0.22, -0.85], action: 'trowel', pose: 'kneel', carry: 'block', label: 'Murer 100 mm A1 brannmursblokk skift #1/8 nord (§ 11-8)', doneBadge: '+1 Skift #1 ✓' },
      { standPos: [1.35, 0.02, 0.44], workPos: [0.92, 0.22, -0.35], action: 'trowel', pose: 'kneel', carry: 'block', label: 'Murer 100 mm A1 brannmursblokk skift #2/8 sør', doneBadge: '+1 Skift #2 ✓' },
      { standPos: [0.42, 0.02, -0.85], workPos: [0.92, 0.62, -0.85], action: 'trowel', pose: 'kneel', carry: 'block', label: 'Murer 100 mm brannmur skift #3/8 i forband', doneBadge: '+1 Skift #3 ✓' },
      { standPos: [0.42, 0.02, -0.35], workPos: [0.92, 0.88, -0.35], action: 'trowel', pose: 'stand', carry: 'block', label: 'Murer 100 mm brannmur skift #4/8 i lodd', doneBadge: '+1 Skift #4 ✓' },
      { standPos: [1.35, 0.02, -1.62], workPos: [0.92, 1.18, -0.85], action: 'trowel', pose: 'stand', carry: 'block', label: 'Murer 100 mm brannmur skift #5/8 m/armeringsnett', doneBadge: '+1 Skift #5 ✓' },
      { standPos: [1.35, 0.02, 0.44], workPos: [0.92, 1.48, -0.35], action: 'trowel', pose: 'stand', carry: 'block', label: 'Murer 100 mm brannmur skift #6/8 sør', doneBadge: '+1 Skift #6 ✓' },
      { standPos: [0.42, 0.02, -0.85], workPos: [0.92, 1.85, -0.85], action: 'trowel', pose: 'reach', carry: 'block', label: 'Murer 100 mm brannmur skift #7/8 mot himling', doneBadge: '+1 Skift #7 ✓' },
      { standPos: [0.42, 0.02, -0.35], workPos: [0.92, 2.22, -0.35], action: 'trowel', pose: 'reach', carry: 'block', label: 'Fullfører 100 mm A1 brannmur skift #8/8 opp til bjelkelag', doneBadge: '+8 Skift ✓' },
      { standPos: [2.22, 0.02, -0.85], workPos: [0.96, 1.15, -0.75], action: 'trowel', pose: 'stand', carry: 'none', label: 'Grovpusser østside av A1 brannmur med fiberpuss' },
      { standPos: [0.42, 0.02, -0.6], workPos: [0.88, 1.15, -0.6], action: 'roller', pose: 'stand', carry: 'none', label: ' Kostpusser & hvitter brannmur på begge sider (§ 11-8)', doneBadge: '+1 Brannmur ✓' },
    ];

    const chimneyModuleStops: ChoreographyItem[] = Array.from({ length: 10 }, (_, m) => ({
      standPos: (m % 2 === 0 ? [1.38, 0.02, -1.62] : [2.22, 0.02, -0.85]) as [number, number, number],
      workPos: [1.2, Number((0.28 + m * 0.24).toFixed(2)), -0.6] as [number, number, number],
      action: 'trowel' as WorkerAction,
      pose: m < 2 ? ('kneel' as DynamicWorkerPose) : m >= 6 ? ('reach' as DynamicWorkerPose) : ('stand' as DynamicWorkerPose),
      carry: 'block' as CarriedMaterialType,
      label: `Murer modul-elementpipe seksjon #${m + 1}/10 m/keramisk innerforing`,
      doneBadge: `+1 Pipemodul #${m + 1} ✓`,
    }));

    const ingridPostStoveCraftStops: ChoreographyItem[] = [
      // Fine-finishing chimney, soot-hatch & hearth (6 stops)
      { standPos: [1.35, 0.02, -1.62], workPos: [1.2, 0.35, -0.85], action: 'trowel', pose: 'kneel', carry: 'bolt', label: 'Monterer og tetter brannsikker feieluke på elementpipe', doneBadge: '+1 Feieluke ✓' },
      { standPos: [2.22, 0.02, -0.35], workPos: [1.65, 0.03, -0.35], action: 'trowel', pose: 'kneel', carry: 'screw', label: 'Legger varmebestandig silikonfuge rundt gnistplate (≥300 mm)', doneBadge: '+1 Gnistfuge ✓' },
      { standPos: [1.35, 0.02, 0.44], workPos: [1.2, 1.35, -0.38], action: 'trowel', pose: 'stand', carry: 'none', label: 'Finpusser søndre pipevange med hvit slemmemørtel' },
      { standPos: [1.35, 0.02, -1.62], workPos: [1.2, 1.35, -0.82], action: 'trowel', pose: 'stand', carry: 'none', label: 'Finpusser nordre pipevange & kontrollerer 100 mm brannklaring' },
      { standPos: [2.22, 0.02, -0.6], workPos: [1.55, 1.65, -0.6], action: 'trowel', pose: 'reach', carry: 'none', label: 'Forsegler røykrørsrosett med ildfast steinull & mørtel', doneBadge: '+1 Røykrør tett ✓' },
      { standPos: [1.35, 0.02, 0.44], workPos: [1.2, 2.42, -0.5], action: 'measure', pose: 'reach', carry: 'bolt', label: 'Monterer brannkrage ved himlingsgjennomføring 1. etg', doneBadge: '+1 Brannkrage ✓' },
      // Kitchen splashback tiling, grouting & silicone over Lars/Eirik's finished 40 mm oak kitchen counter (12 stops, strictly > 0.56!)
      { standPos: [1.35, 0.02, -2.45], workPos: [1.35, 1.12, -3.36], action: 'trowel', pose: 'stand', carry: 'tile', label: 'Setter keramisk sprutflis over kjøkkenbenk felt #1/4 (V)', doneBadge: '+1 Sprutflis ✓' },
      { standPos: [2.0, 0.02, -2.45], workPos: [2.0, 1.12, -3.36], action: 'trowel', pose: 'stand', carry: 'tile', label: 'Setter keramisk sprutflis bak underlimt kjøkkenvask #2/4', doneBadge: '+1 Sprutflis ✓' },
      { standPos: [2.68, 0.02, -2.45], workPos: [2.68, 1.12, -3.36], action: 'trowel', pose: 'stand', carry: 'tile', label: 'Setter keramisk sprutflis over arbeidsbenk #3/4', doneBadge: '+1 Sprutflis ✓' },
      { standPos: [3.38, 0.02, -2.45], workPos: [3.38, 1.12, -3.36], action: 'trowel', pose: 'stand', carry: 'tile', label: 'Setter varmebestandig sprutflis bak induksjonstopp #4/4', doneBadge: '+4 Kjøkkenflis ✓' },
      { standPos: [1.65, 0.02, -2.45], workPos: [1.65, 1.12, -3.36], action: 'trowel', pose: 'stand', carry: 'none', label: 'Fuger kjøkken-sprutflis venstre halvdel med finfuge' },
      { standPos: [3.05, 0.02, -2.45], workPos: [3.05, 1.12, -3.36], action: 'trowel', pose: 'stand', carry: 'none', label: 'Fuger kjøkken-sprutflis høyre halvdel & vasker flisflate' },
      { standPos: [2.0, 0.02, -2.45], workPos: [2.0, 0.92, -3.28], action: 'trowel', pose: 'stand', carry: 'screw', label: 'Legger sanitærsilikon mellom 40 mm eikebenk og sprutflis (V)' },
      { standPos: [3.35, 0.02, -2.45], workPos: [3.35, 0.92, -3.28], action: 'trowel', pose: 'stand', carry: 'none', label: 'Glatter silikonfuge langs eikebenk (H) & rundt vask', doneBadge: '+1 Benkefuge ✓' },
      // Teknisk rom wet-zone tile grouting & final fireplace/chimney verification (6 stops)
      { standPos: [-1.05, 0.02, -2.85], workPos: [-1.45, 0.04, -3.1], action: 'trowel', pose: 'kneel', carry: 'tile', label: 'Legger sokkelflis rundt sluk & bereder i teknisk rom', doneBadge: '+1 Sokkelflis ✓' },
      { standPos: [-1.05, 0.02, -2.85], workPos: [-1.05, 0.03, -2.95], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Fuger våtsonegulv & 25 mm terskeloppkant i teknisk rom' },
      { standPos: [-1.05, 0.02, -1.72], workPos: [-1.05, 0.05, -2.22], action: 'trowel', pose: 'kneel', carry: 'screw', label: 'Forsegler overgang mot eik våtromsterskel i teknisk rom', doneBadge: '+1 Våtsone OK ✓' },
      { standPos: [2.22, 0.02, -0.6], workPos: [1.62, 0.55, -0.6], action: 'measure', pose: 'kneel', carry: 'none', label: 'Kontrollerer trekk, spjeld & frisklufttilførsel i støpejernsovn' },
      { standPos: [0.42, 0.02, -0.6], workPos: [0.92, 0.95, -0.6], action: 'measure', pose: 'stand', carry: 'none', label: 'Måler ≥ 300 mm avstand fra ovn til brennbart treverk (§ 11-8)' },
      { standPos: [1.35, 0.02, -1.62], workPos: [1.2, 0.65, -0.82], action: 'inspect', pose: 'stand', carry: 'none', label: 'Ferdigmelder ildsted & elementpipe for feierkontroll', doneBadge: '+1 Ildsted OK ✓' },
    ];

    return [
      ...buildSeries(0.0, 0.28, brannmurStops),
      ...buildSeries(0.28, 0.48, chimneyModuleStops),
      ...buildSeries(0.48, 0.54, [
        { standPos: [2.22, 0.02, -0.6], workPos: [1.65, 0.03, -0.52], action: 'trowel', pose: 'kneel', carry: 'board', label: 'Legger herdet gnistplate (≥300 mm foran ovn, § 11-8)', doneBadge: '+1 Gnistplate ✓' },
        { standPos: [2.22, 0.02, -0.6], workPos: [1.62, 0.55, -0.6], action: 'pipe', pose: 'stand', carry: 'bolt', label: 'Plasserer rentbrennende støpejernsovn & kobler friskluftrør', doneBadge: '+1 Vedovn ✓' },
        { standPos: [2.22, 0.02, -0.6], workPos: [1.45, 1.45, -0.6], action: 'pipe', pose: 'stand', carry: 'bolt', label: 'Kobler isolert røykrør inn i elementpipens stuss', doneBadge: '+1 Røykrør ✓' },
      ]),
      ...buildSeries(0.54, 1.0, ingridPostStoveCraftStops),
    ];
  }

  if (workerIdx === 2) {
    // HENRIK (snekker, 2. etg):
    // 0.00..0.06: 10-piece 48×98 wood stud framing of 2nd-floor partition wall at X = 0.452
    // 0.06..0.14: 2nd-floor ceiling/knee/gable/partition drywall sheets + 5 LED spots
    // 0.14..0.16: 2nd-floor ullpapp underlayment
    // 0.16..0.28: 15 kneeling parquet stops across Bedroom -> Loftstue/Gallery (100% clear of stairwell!)
    // 0.28..0.42: 16 post-parquet 2nd-floor bedroom door, escape-window utforinger & gerikter, and split ≤4.5m baseboards
    // 0.42..0.68: 9-piece bedroom wardrobe (carcass + L door + R door), oak bed, headboard, 2 nightstands, oak desk & chair
    // 0.68..0.86: 7-piece 3 knee-wall kottdører, oak bookcase, sofa, round oak table & hallway oak credenza
    // 0.86..0.98: 6-piece Insulated Attic Hatch (4 spruce collar boards + 3-section oak ladder + insulated hatch lid) on Y=3.58 trestle!
    // 0.98..1.00: Final EPDM hatch seal check
    // STRICT 2ND-FLOOR SAFETY: ZERO standPos inside stairwell X∈[-3.65..-1.15], Z∈[0.38..2.44]!

    const partitionFraming: ChoreographyItem[] = [
      { standPos: [0.98, 2.81, -1.6], workPos: [0.452, 2.834, -1.615], action: 'hammer', pose: 'kneel', carry: 'beam', label: 'Spikrer 48×98 bunnsvill skillevegg 2. etg', doneBadge: '+1 Bunnsvill ✓' },
      { standPos: [0.98, 2.81, -3.2], workPos: [0.452, 3.52, -3.5], action: 'hammer', pose: 'stand', carry: 'timber', label: 'Spikrer 48×98 stender #1/6 (cc 600, Z=-3,50)', doneBadge: '+1 Stender ✓' },
      { standPos: [0.98, 2.81, -2.85], workPos: [0.452, 3.74, -2.85], action: 'hammer', pose: 'stand', carry: 'timber', label: 'Spikrer 48×98 stender #2/6 (cc 600, Z=-2,85)', doneBadge: '+1 Stender ✓' },
      { standPos: [0.98, 2.81, -2.2], workPos: [0.452, 3.96, -2.2], action: 'hammer', pose: 'stand', carry: 'timber', label: 'Spikrer 48×98 stender #3/6 (cc 600, Z=-2,20)', doneBadge: '+1 Stender ✓' },
      { standPos: [0.98, 2.81, -1.55], workPos: [0.452, 4.084, -1.55], action: 'hammer', pose: 'stand', carry: 'timber', label: 'Spikrer 48×98 stender #4/6 (cc 600, Z=-1,55)', doneBadge: '+1 Stender ✓' },
      { standPos: [1.75, 2.81, -0.9], workPos: [0.452, 4.084, -0.9], action: 'hammer', pose: 'stand', carry: 'timber', label: 'Spikrer 48×98 stender #5/6 (cc 600, Z=-0,90)', doneBadge: '+1 Stender ✓' },
      { standPos: [0.98, 2.81, 0.3], workPos: [0.452, 4.084, 0.326], action: 'hammer', pose: 'stand', carry: 'timber', label: 'Spikrer 48×98 nordre karmstender #6/6 (Z=0,33)', doneBadge: '+1 Karmstender ✓' },
      { standPos: [0.98, 2.81, 1.3], workPos: [0.452, 4.084, 1.3], action: 'hammer', pose: 'stand', carry: 'timber', label: 'Spikrer 48×98 søndre karmstender (Z=1,30)', doneBadge: '+1 Karmstender ✓' },
      { standPos: [0.98, 3.58, 0.82], workPos: [0.452, 4.92, 0.815], action: 'hammer', pose: 'reach', carry: 'beam', label: 'Spikrer 48×98 døroverdekning over soveromsdør', doneBadge: '+1 Overdekning ✓' },
      { standPos: [0.98, 3.58, -1.2], workPos: [0.452, 5.335, -0.25], action: 'hammer', pose: 'reach', carry: 'beam', label: 'Spikrer 48×98 skrå & flat toppsvill mot sperrer', doneBadge: '+1 Toppsvill ✓' },
    ];

    const henrikParquetStops: ChoreographyItem[] = [
      { standPos: [4.0, 2.81, -2.4], workPos: [4.2, 2.815, -2.0], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker 195×1800 eikeparkett soverom rad 1 NØ', doneBadge: '+1 Parkettrad ✓' },
      { standPos: [4.0, 2.81, 1.8], workPos: [4.2, 2.815, 2.2], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker 195×1800 eikeparkett soverom SØ' },
      { standPos: [3.2, 2.81, 2.0], workPos: [3.4, 2.815, 1.5], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker eikeparkett i 1/3 forband soverom', doneBadge: '+1 Parkettrad ✓' },
      { standPos: [3.2, 2.81, -2.2], workPos: [3.4, 2.815, -2.6], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker eikeparkett under sengesone' },
      { standPos: [2.3, 2.81, -2.0], workPos: [2.5, 2.815, -1.6], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker eikeparkett midt på hovedsoverom', doneBadge: '+1 Parkettrad ✓' },
      { standPos: [2.3, 2.81, 1.8], workPos: [2.5, 2.815, 2.2], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker eikeparkett foran kontorsone' },
      { standPos: [1.3, 2.81, 1.6], workPos: [1.4, 2.815, 1.2], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Kapper parkett ≥100 mm klart av elementpipe', doneBadge: '+1 Brannklaring ✓' },
      { standPos: [1.0, 2.81, -2.2], workPos: [0.85, 2.815, -1.8], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker parkett mot skillevegg (soveromsside)' },
      { standPos: [0.05, 2.81, 1.2], workPos: [0.2, 2.815, 0.85], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker parkett gjennom døråpning & galleri Ø', doneBadge: '+1 Soveromsgulv ✓' },
      { standPos: [-0.25, 2.81, -1.6], workPos: [-0.1, 2.815, -2.1], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker parkett foran sjaktskap & gang 2. etg' },
      { standPos: [-1.6, 2.81, -1.2], workPos: [-1.5, 2.815, -1.8], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker 195×1800 eikeparkett loftstue N', doneBadge: '+1 Parkettrad ✓' },
      { standPos: [-2.4, 2.81, 3.05], workPos: [-2.4, 2.815, 2.85], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker eikeparkett sør-galleri ved trappehull' },
      { standPos: [-2.8, 2.81, -1.4], workPos: [-2.9, 2.815, -1.9], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker eikeparkett midt i loftstue', doneBadge: '+1 Parkettrad ✓' },
      { standPos: [-4.05, 2.81, -1.8], workPos: [-4.25, 2.815, -2.2], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker eikeparkett langs vestgavl NV' },
      { standPos: [-4.05, 2.81, 1.5], workPos: [-4.25, 2.815, 1.8], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Fullfører 14 mm eikeparkett ved trapperepos V', doneBadge: '+1 Parkett 2.etg ✓' },
    ];

    const henrikTrims: ChoreographyItem[] = [
      { standPos: [0.0, 2.81, 0.82], workPos: [0.452, 3.86, 0.82], action: 'drill', pose: 'stand', carry: 'board', label: 'Setter & lodder hvit dørkarm i skillevegg (8×21)', doneBadge: '+1 Dørkarm ✓' },
      { standPos: [0.0, 2.81, 0.82], workPos: [0.452, 2.826, 0.82], action: 'drill', pose: 'kneel', carry: 'board', label: 'Skrur eik dørterskel mellom loftstue & soverom', doneBadge: '+1 Eiketerskel ✓' },
      { standPos: [1.05, 2.81, 0.82], workPos: [0.82, 3.84, 0.55], action: 'drill', pose: 'stand', carry: 'board', label: 'Henger opp soveromsdørblad m/vridere', doneBadge: '+1 Soveromsdør ✓' },
      { standPos: [0.0, 2.81, 0.82], workPos: [0.4, 3.86, 0.82], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Stifter gerikter på begge sider av soveromsdør', doneBadge: '+1 Gerikter ✓' },
      { standPos: [3.95, 2.81, 0.0], workPos: [4.62, 4.09, 0.0], action: 'drill', pose: 'stand', carry: 'board', label: 'Skrur utforinger i rømningsvindu øst 2. etg', doneBadge: '+1 Utforing ✓' },
      { standPos: [3.95, 2.81, 0.0], workPos: [4.495, 4.09, 0.0], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Stifter gerikter rundt rømningsvindu øst', doneBadge: '+1 Gerikter ✓' },
      { standPos: [-4.02, 2.81, -0.35], workPos: [-4.62, 4.09, 0.0], action: 'drill', pose: 'stand', carry: 'board', label: 'Skrur utforinger i rømningsvindu vest 2. etg', doneBadge: '+1 Utforing ✓' },
      { standPos: [-4.02, 2.81, -0.35], workPos: [-4.495, 4.09, 0.0], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Stifter gerikter rundt rømningsvindu vest', doneBadge: '+1 Gerikter ✓' },
      { standPos: [2.25, 2.81, -3.0], workPos: [2.25, 2.852, -3.55], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlist knevegg NØ (4,50 m)', doneBadge: '+1 Fotlist ✓' },
      { standPos: [-2.25, 2.81, -3.0], workPos: [-2.25, 2.852, -3.55], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlist knevegg NV (4,50 m)', doneBadge: '+1 Fotlist ✓' },
      { standPos: [2.25, 2.81, 3.0], workPos: [2.25, 2.852, 3.55], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlist knevegg SØ (4,50 m)', doneBadge: '+1 Fotlist ✓' },
      { standPos: [-2.25, 2.81, 3.02], workPos: [-2.25, 2.852, 3.55], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlist knevegg SV (4,50 m)', doneBadge: '+1 Fotlist ✓' },
      { standPos: [0.98, 2.81, -1.64], workPos: [0.508, 2.852, -1.64], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlist skillevegg østside (3,96 m)', doneBadge: '+1 Fotlist ✓' },
      { standPos: [-0.15, 2.81, -1.64], workPos: [0.398, 2.852, -1.64], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlist skillevegg vestside (3,96 m)', doneBadge: '+1 Fotlist ✓' },
      { standPos: [3.95, 2.81, 0.0], workPos: [4.49, 2.852, 0.0], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlister & 800W panelovn østgavl', doneBadge: '+1 Fotlist ✓' },
      { standPos: [-4.02, 2.81, -0.4], workPos: [-4.49, 2.852, 0.0], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlister & 800W panelovn vestgavl', doneBadge: '+1 Fotlist ✓' },
    ];

    return [
      ...buildSeries(0.0, 0.06, partitionFraming),
      ...buildSeries(0.06, 0.14, [
        { standPos: [1.8, 2.81, -2.6], workPos: [1.8, 4.72, -2.76], action: 'drill', pose: 'reach', carry: 'gypsum', label: 'Skrur 34° skrågips, knevegg- & himlingsgips 2. etg', doneBadge: '+1 Skrågips ✓' },
        { standPos: [3.9, 2.81, -0.5], workPos: [4.525, 3.8, -0.5], action: 'drill', pose: 'stand', carry: 'gypsum', label: 'Skrur gavlgips øst & vest rundt rømningsvinduer', doneBadge: '+1 Gavlgips ✓' },
        { standPos: [0.98, 2.81, -1.6], workPos: [0.5, 3.9, -1.6], action: 'drill', pose: 'stand', carry: 'gypsum', label: 'Kler 48×98 skillevegg med gips på begge sider', doneBadge: '+1 Vegggips ✓' },
        { standPos: [-0.25, 3.58, -0.6], workPos: [-0.25, 5.34, -0.6], action: 'drill', pose: 'reach', carry: 'screw', label: 'Monterer 5 innfelte LED-downlights i 2. etg', doneBadge: '+5 LED-spots ✓' },
      ]),
      ...buildSeries(0.14, 0.16, [
        { standPos: [1.8, 2.81, -1.2], workPos: [1.8, 2.805, -1.8], action: 'roller', pose: 'kneel', carry: 'membrane', label: 'Ruller ut trinnlyds-ullpapp i hele 2. etg', doneBadge: '+1 Ullpapp 2.etg ✓' },
      ]),
      ...buildSeries(0.16, 0.28, henrikParquetStops),
      ...buildSeries(0.28, 0.42, henrikTrims),
      // 0.42..0.68: 9-piece Bedroom Wardrobe, Bed, Nightstands & Home-Office Desk
      ...buildSeries(0.42, 0.68, [
        { standPos: [3.48, 2.81, -1.62], workPos: [4.22, 3.74, -1.62], action: 'drill', pose: 'stand', carry: 'board', label: 'Bygger garderobeskap-skrog mot østvegg', doneBadge: '+1 Skapskrog ✓' },
        { standPos: [3.48, 2.81, -1.92], workPos: [3.97, 3.74, -1.94], action: 'drill', pose: 'stand', carry: 'board', label: 'Henger opp venstre garderobedør m/hengsler', doneBadge: '+1 Skapdør V ✓' },
        { standPos: [3.48, 2.81, -1.32], workPos: [3.97, 3.74, -1.3], action: 'drill', pose: 'stand', carry: 'board', label: 'Henger opp høyre garderobedør & stålhåndtak', doneBadge: '+1 Garderobe ✓' },
        { standPos: [2.58, 2.81, -0.35], workPos: [2.58, 2.98, -1.62], action: 'drill', pose: 'kneel', carry: 'board', label: 'Skrur heltre eik sengeramme på ullteppe', doneBadge: '+1 Sengeramme ✓' },
        { standPos: [2.58, 2.81, -1.95], workPos: [2.58, 3.38, -2.6], action: 'drill', pose: 'stand', carry: 'board', label: 'Fester heltre eik sengegavl & veggbilde', doneBadge: '+1 Sengegavl ✓' },
        { standPos: [1.62, 2.81, -1.85], workPos: [1.48, 3.08, -2.36], action: 'drill', pose: 'kneel', carry: 'board', label: 'Monterer venstre eik nattbord & sengetøy', doneBadge: '+1 Nattbord V ✓' },
        { standPos: [3.45, 2.81, -1.85], workPos: [3.68, 3.08, -2.36], action: 'drill', pose: 'kneel', carry: 'board', label: 'Monterer høyre eik nattbord & nattlampe', doneBadge: '+1 Nattbord H ✓' },
        { standPos: [3.15, 2.81, 0.95], workPos: [3.85, 3.54, 0.95], action: 'drill', pose: 'stand', carry: 'board', label: 'Skrur heltre eik skrivebord ved østvindu', doneBadge: '+1 Skrivebord ✓' },
        { standPos: [2.95, 2.81, 0.95], workPos: [3.4, 3.26, 0.95], action: 'drill', pose: 'kneel', carry: 'board', label: 'Setter opp kontorstol & arbeidsplass', doneBadge: '+1 Hjemmekontor ✓' },
      ]),
      // 0.68..0.86: 7-piece 3 Knee-Wall Kottdører, Bookcase, Sofa, Round Oak Table & Hallway Oak Credenza
      ...buildSeries(0.68, 0.86, [
        { standPos: [-2.91, 2.81, -2.95], workPos: [-2.91, 3.4, -3.545], action: 'drill', pose: 'kneel', carry: 'board', label: 'Henger opp tre-kottdør #1/3 i knevegg NV', doneBadge: '+1 Kottdør #1 ✓' },
        { standPos: [-2.35, 2.81, -2.95], workPos: [-2.35, 3.4, -3.545], action: 'drill', pose: 'kneel', carry: 'board', label: 'Henger opp tre-kottdør #2/3 i knevegg NV', doneBadge: '+1 Kottdør #2 ✓' },
        { standPos: [-1.79, 2.81, -2.95], workPos: [-1.79, 3.4, -3.545], action: 'drill', pose: 'kneel', carry: 'board', label: 'Henger opp tre-kottdør #3/3 i knevegg NV', doneBadge: '+1 Kottdør #3 ✓' },
        { standPos: [-3.35, 2.81, -2.75], workPos: [-3.83, 3.3, -3.33], action: 'drill', pose: 'kneel', carry: 'board', label: 'Skrur lav eik bokhylle under knevegg', doneBadge: '+1 Bokhylle ✓' },
        { standPos: [-2.65, 2.81, -1.65], workPos: [-3.47, 3.1, -1.65], action: 'drill', pose: 'stand', carry: 'board', label: 'Plasserer ullteppe & 2-seters loftstuesofa', doneBadge: '+1 Loftsofa ✓' },
        { standPos: [-2.05, 2.81, -1.65], workPos: [-2.6, 3.26, -1.65], action: 'drill', pose: 'kneel', carry: 'board', label: 'Skrur rundt eik loungebord & bordlampe', doneBadge: '+1 Eikebord ✓' },
        { standPos: [-0.35, 2.81, -1.65], workPos: [0.2, 3.16, -1.65], action: 'drill', pose: 'kneel', carry: 'board', label: 'Monterer eik skjenk langs skillevegg i loftsgang', doneBadge: '+1 Eikeskjenk ✓' },
      ]),
      // 0.86..0.98: 6-piece Insulated Attic Hatch on Y = 3.58 trestle at [-0.85, 3.58, -0.85]!
      ...buildSeries(0.86, 0.98, [
        { standPos: [-0.85, 3.58, -0.85], workPos: [-0.85, 5.54, -0.06], action: 'drill', pose: 'reach', carry: 'board', label: 'Skrur 380 mm gran lukekarm sør #1/4', doneBadge: '+1 Karmbord ✓' },
        { standPos: [-0.85, 3.58, -0.85], workPos: [-0.85, 5.54, -0.64], action: 'drill', pose: 'reach', carry: 'board', label: 'Skrur 380 mm gran lukekarm nord #2/4', doneBadge: '+1 Karmbord ✓' },
        { standPos: [-0.85, 3.58, -0.85], workPos: [-1.416, 5.54, -0.35], action: 'drill', pose: 'reach', carry: 'board', label: 'Skrur gran lukekarm vest #3/4', doneBadge: '+1 Karmbord ✓' },
        { standPos: [-0.85, 3.58, -0.85], workPos: [-0.284, 5.54, -0.35], action: 'drill', pose: 'reach', carry: 'board', label: 'Skrur gran lukekarm øst #4/4 (gjennom 350 mm ull)', doneBadge: '+1 Lukekarm ✓' },
        { standPos: [-0.85, 3.58, -0.85], workPos: [-0.85, 5.48, -0.35], action: 'drill', pose: 'reach', carry: 'board', label: 'Bolter 3-delt sammenleggbar eik loftsstige', doneBadge: '+1 Loftsstige ✓' },
        { standPos: [-0.85, 3.58, -0.85], workPos: [-0.85, 5.34, -0.35], action: 'drill', pose: 'reach', carry: 'board', label: 'Monterer isolert loftsluke m/EPDM-tetning & gerikt', doneBadge: '+1 Loftsluke ✓' },
      ]),
      ...buildSeries(0.98, 1.0, [
        { standPos: [-0.5, 2.81, -0.65], workPos: [-0.85, 5.34, -0.35], action: 'inspect', pose: 'stand', carry: 'none', label: 'Kontrollerer lufttett EPDM-pakning i loftsluke' },
      ]),
    ];
  }

  // LARS (workerIdx === 3, tomrer, 1. etg West/Center & Stair-N):
  // 0.00..0.14: 1st-floor West/Center drywall, ceiling panels, R30 West/Center columns & Teknisk rom wet-zone floor tile
  // 0.14..0.16: 1st-floor West/Center ullpapp underlayment
  // 0.16..0.28: 14 kneeling parquet stops across Center -> West dry rooms
  // 0.28..0.42: 20 post-parquet doors (Teknisk rom + Bathroom M9), entrance gerikter, doorway-split baseboards & 2 column collars
  // 0.42..0.54: 10-piece 1st-floor oak joinery & furniture (hallway bench, coat rail, oak dining table, 4 chairs, coffee table, sofa, media console)
  // 0.54..0.56: 3 spruce firewood logs under wood stove (after Ingrid finishes stove at 0.54!)
  // 0.56..0.60: North oak stair stringer (Z = 0.9)
  // 0.60..0.605: Prep shims + 0.605..0.74: All 15 wooden child-safety bars right behind Eirik's treads!
  // 0.74..0.86: All 34 North stair balusters (Z = 0.9)
  // 0.86..0.89: 3 oak newels (North bottom + NW/NE gallery)
  // 0.89..0.91: 2 oak gallery bottom shoe rails (North + East)
  // 0.91..0.97: 32 gallery balusters (22 North + 10 East)
  // 0.97..1.00: 3 solid oak top handrails (North gallery + East gallery + North 4.52m sloped stair handrail)

  const larsParquetStops: ChoreographyItem[] = [
    { standPos: [-0.4, 0.02, -1.6], workPos: [-0.3, 0.018, -1.9], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker 195×1800 eikeparkett foran teknisk rom', doneBadge: '+1 Parkettrad ✓' },
    { standPos: [-0.4, 0.02, 1.5], workPos: [-0.3, 0.018, 2.0], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker eikeparkett midtsone mot inngang' },
    { standPos: [-1.05, 0.02, 2.2], workPos: [-1.0, 0.018, 2.7], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker eikeparkett innenfor ytterdør', doneBadge: '+1 Parkettrad ✓' },
    { standPos: [-1.05, 0.02, -1.4], workPos: [-1.0, 0.018, -1.8], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Kapper parkett ved teknisk-rom terskel' },
    { standPos: [-1.65, 0.02, -1.4], workPos: [-1.6, 0.018, -0.9], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker 195×1800 eikeparkett gang midt', doneBadge: '+1 Parkettrad ✓' },
    { standPos: [-1.65, 0.02, 1.8], workPos: [-1.6, 0.018, 2.3], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker eikeparkett under trappeløp' },
    { standPos: [-2.3, 0.02, 2.2], workPos: [-2.25, 0.018, 2.7], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker eikeparkett i forband hall SV', doneBadge: '+1 Parkettrad ✓' },
    { standPos: [-2.3, 0.02, -0.5], workPos: [-2.25, 0.018, -0.9], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Tilpasser parkett mot HC-eiketerskel bad' },
    { standPos: [-2.95, 0.02, -0.5], workPos: [-2.9, 0.018, -0.85], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker eikeparkett foran baderomsdør', doneBadge: '+1 Parkettrad ✓' },
    { standPos: [-2.95, 0.02, 2.0], workPos: [-2.9, 0.018, 2.5], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker eikeparkett hall midt' },
    { standPos: [-3.55, 0.02, 2.3], workPos: [-3.5, 0.018, 2.8], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker eikeparkett garderobesone SV', doneBadge: '+1 Parkettrad ✓' },
    { standPos: [-3.55, 0.02, -0.4], workPos: [-3.5, 0.018, -0.85], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker eikeparkett langs baderomsvegg' },
    { standPos: [-4.05, 0.02, -0.3], workPos: [-4.25, 0.018, -0.7], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker sluttbord langs vestvegg N', doneBadge: '+1 Parkettrad ✓' },
    { standPos: [-4.05, 0.02, 2.2], workPos: [-4.25, 0.018, 2.7], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Fullfører 14 mm eikeparkett vesthalvdel 1. etg', doneBadge: '+1 Vestgulv ✓' },
  ];

  const larsDoorsAndBaseboards: ChoreographyItem[] = [
    // Teknisk rom door (5 pieces)
    { standPos: [-1.05, 0.02, -1.65], workPos: [-1.05, 0.058, -2.24], action: 'drill', pose: 'kneel', carry: 'board', label: 'Skrur trappet eik våtromsterskel teknisk rom', doneBadge: '+1 Eiketerskel ✓' },
    { standPos: [-1.05, 0.02, -1.65], workPos: [-1.05, 1.078, -2.2], action: 'drill', pose: 'stand', carry: 'board', label: 'Henger opp teknisk-rom dør m/15 mm luftespalte', doneBadge: '+1 Dørblad ✓' },
    { standPos: [-1.35, 0.02, -1.65], workPos: [-1.49, 1.07, -2.185], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Stifter venstre gerikt teknisk rom', doneBadge: '+1 Gerikt ✓' },
    { standPos: [-0.75, 0.02, -1.65], workPos: [-0.61, 1.07, -2.185], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Stifter høyre gerikt teknisk rom', doneBadge: '+1 Gerikt ✓' },
    { standPos: [-1.05, 0.02, -1.65], workPos: [-1.05, 2.095, -2.185], action: 'hammer', pose: 'reach', carry: 'batten', label: 'Gjærer & stifter toppgerikt teknisk rom', doneBadge: '+1 Dørgerikt ✓' },
    // Bathroom M9 door (4 pieces)
    { standPos: [-2.6, 0.02, -0.58], workPos: [-2.6, 1.078, -1.14], action: 'drill', pose: 'stand', carry: 'board', label: 'Henger opp hvit M9 baderomsdør (≥800 mm fri)', doneBadge: '+1 Baderomsdør ✓' },
    { standPos: [-2.9, 0.02, -0.58], workPos: [-3.05, 1.07, -1.125], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Stifter venstre gerikt baderomsdør', doneBadge: '+1 Gerikt ✓' },
    { standPos: [-2.3, 0.02, -0.58], workPos: [-2.15, 1.07, -1.125], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Stifter høyre gerikt baderomsdør', doneBadge: '+1 Gerikt ✓' },
    { standPos: [-2.6, 0.02, -0.58], workPos: [-2.6, 2.095, -1.125], action: 'hammer', pose: 'reach', carry: 'batten', label: 'Stifter toppgerikt baderomsdør', doneBadge: '+1 Dørgerikt ✓' },
    // Entrance door 3 interior gerikter (1 stop / piece)
    { standPos: [-1.2, 0.02, 3.0], workPos: [-1.2, 1.08, 3.568], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Stifter innvendige gerikter rundt ytterdør', doneBadge: '+1 Gerikter ✓' },
    // Fixed split baseboards (NEVER blocking Teknisk rom or Bathroom doorways, all ≤ 4.5 m!)
    { standPos: [-1.7, 0.02, -1.68], workPos: [-1.735, 0.055, -2.2], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlist V for teknisk-rom dør (0,41 m)', doneBadge: '+1 Fotlist ✓' },
    { standPos: [-0.28, 0.02, -1.68], workPos: [-0.265, 0.055, -2.2], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlist Ø for teknisk-rom dør (0,61 m)', doneBadge: '+1 Fotlist ✓' },
    { standPos: [0.55, 0.02, -2.9], workPos: [0.04, 0.055, -2.94], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlist østside teknisk rom (1,38 m)', doneBadge: '+1 Fotlist ✓' },
    { standPos: [-1.42, 0.02, -1.67], workPos: [-1.93, 0.055, -1.67], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlist gang mot bad (1,08 m)', doneBadge: '+1 Fotlist ✓' },
    { standPos: [-3.75, 0.02, -0.6], workPos: [-3.775, 0.055, -1.13], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlist V for baderomsdør (1,37 m)', doneBadge: '+1 Fotlist ✓' },
    { standPos: [-2.02, 0.02, -0.6], workPos: [-2.02, 0.055, -1.13], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlist Ø for baderomsdør (0,18 m)', doneBadge: '+1 Fotlist ✓' },
    { standPos: [-3.95, 0.02, 0.04], workPos: [-4.468, 0.055, 0.04], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlist vestvegg N (2,36 m)', doneBadge: '+1 Fotlist ✓' },
    { standPos: [-3.95, 0.02, 2.4], workPos: [-4.468, 0.055, 2.4], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlist vestvegg S (2,36 m)', doneBadge: '+1 Fotlist ✓' },
    { standPos: [-3.12, 0.02, 3.02], workPos: [-3.12, 0.055, 3.562], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Spikrer fotlist front SV (2,76 m)', doneBadge: '+1 Fotlist ✓' },
    { standPos: [-0.2, 0.02, 0.55], workPos: [-0.2, 0.055, 0.0], action: 'hammer', pose: 'kneel', carry: 'batten', label: 'Gjærer fotlist-krager rundt R30 stålsøyler midt & vest', doneBadge: '+2 Søylelister ✓' },
  ];

  const larsOakFurniture: ChoreographyItem[] = [
    { standPos: [-3.65, 0.02, 2.85], workPos: [-4.24, 0.44, 2.85], action: 'drill', pose: 'kneel', carry: 'board', label: 'Skrur skandinavisk eik entrébenk m/skohylle', doneBadge: '+1 Entrébenk ✓' },
    { standPos: [-3.85, 0.02, 2.85], workPos: [-4.46, 1.61, 2.85], action: 'drill', pose: 'stand', carry: 'board', label: 'Fester veggmontert eik knaggrekke i gang', doneBadge: '+1 Knaggrekke ✓' },
    { standPos: [2.35, 0.02, -1.68], workPos: [3.18, 0.77, -1.68], action: 'drill', pose: 'stand', carry: 'board', label: 'Monterer heltre eik spisebord & pendellampe', doneBadge: '+1 Spisebord ✓' },
    { standPos: [2.45, 0.02, -2.12], workPos: [2.86, 0.48, -2.12], action: 'drill', pose: 'kneel', carry: 'board', label: 'Monterer eik spisestol #1/4', doneBadge: '+1 Eikestol ✓' },
    { standPos: [3.85, 0.02, -2.12], workPos: [3.5, 0.48, -2.12], action: 'drill', pose: 'kneel', carry: 'board', label: 'Monterer eik spisestol #2/4', doneBadge: '+1 Eikestol ✓' },
    { standPos: [2.45, 0.02, -1.24], workPos: [2.86, 0.48, -1.24], action: 'drill', pose: 'kneel', carry: 'board', label: 'Monterer eik spisestol #3/4', doneBadge: '+1 Eikestol ✓' },
    { standPos: [3.85, 0.02, -1.24], workPos: [3.5, 0.48, -1.24], action: 'drill', pose: 'kneel', carry: 'board', label: 'Monterer eik spisestol #4/4', doneBadge: '+1 Spisegruppe ✓' },
    { standPos: [1.55, 0.02, 1.0], workPos: [2.15, 0.45, 1.0], action: 'drill', pose: 'kneel', carry: 'board', label: 'Monterer heltre eik salongbord på ullteppe', doneBadge: '+1 Salongbord ✓' },
    { standPos: [2.05, 0.02, 1.65], workPos: [2.9, 0.35, 1.57], action: 'drill', pose: 'stand', carry: 'board', label: 'Monterer nordisk 3-seters tekstilsofa', doneBadge: '+1 Sofa ✓' },
    { standPos: [3.72, 0.02, 1.8], workPos: [4.3, 0.25, 1.8], action: 'drill', pose: 'kneel', carry: 'board', label: 'Monterer lav eik TV-benk, 55" TV & slukker', doneBadge: '+1 Mediebenk ✓' },
  ];

  const larsSafetyBars: ChoreographyItem[] = STAIR_STEPS.map((s) => {
    const bx = Number((s.x - 0.105).toFixed(3));
    const by = Number((s.y - 0.052).toFixed(3));
    return {
      standPos:
        s.i >= 12
          ? ([-3.95, 2.81, 0.95] as [number, number, number])
          : ([bx, s.i >= 6 ? 0.78 : 0.02, 0.42] as [number, number, number]),
      workPos: [bx, by, 1.4] as [number, number, number],
      action: 'drill' as WorkerAction,
      pose:
        s.i <= 2 || s.i >= 12
          ? ('kneel' as DynamicWorkerPose)
          : s.i >= 9
          ? ('reach' as DynamicWorkerPose)
          : ('stand' as DynamicWorkerPose),
      carry: 'batten' as CarriedMaterialType,
      label: `Skrur barnesikringslist #${s.i + 1}/15 (åpning ≤90 mm)`,
      doneBadge: `+1 Sikringslist ✓`,
    };
  });

  const larsNorthStairBalusters: ChoreographyItem[] = STAIR_BALUSTERS.map((b) => ({
    standPos:
      b.i >= 26
        ? ([-3.95, 2.81, 0.65] as [number, number, number])
        : ([b.x, b.i >= 13 ? 0.78 : 0.02, 0.42] as [number, number, number]),
    workPos: [b.x, Number((b.yBase + 0.45).toFixed(3)), 0.9] as [number, number, number],
    action: 'drill' as WorkerAction,
    pose: b.i >= 19 && b.i < 26 ? ('reach' as DynamicWorkerPose) : ('stand' as DynamicWorkerPose),
    carry: 'batten' as CarriedMaterialType,
    label: `Skrur trappespile nord #${b.i + 1}/34 (≤100 mm)`,
  }));

  const larsGalleryBalusters: ChoreographyItem[] = [
    ...Array.from({ length: 22 }, (_, i) => {
      const bx = Number((-3.52 + i * 0.108).toFixed(3));
      return {
        standPos: [bx, 2.81, -0.08] as [number, number, number],
        workPos: [bx, 3.3, 0.42] as [number, number, number],
        action: 'drill' as WorkerAction,
        pose: 'stand' as DynamicWorkerPose,
        carry: 'batten' as CarriedMaterialType,
        label: `Skrur gallerispile nord #${i + 1}/22`,
      };
    }),
    ...Array.from({ length: 10 }, (_, i) => {
      const bz = Number((0.49 + i * 0.103).toFixed(3));
      return {
        standPos: [-0.68, 2.81, bz] as [number, number, number],
        workPos: [-1.2, 3.3, bz] as [number, number, number],
        action: 'drill' as WorkerAction,
        pose: 'stand' as DynamicWorkerPose,
        carry: 'batten' as CarriedMaterialType,
        label: `Skrur gallerispile øst #${i + 1}/19`,
      };
    }),
  ];

  return [
    ...buildSeries(0.0, 0.14, [
      { standPos: [-2.6, 0.02, -0.4], workPos: [-2.86, 2.52, -1.6], action: 'drill', pose: 'reach', carry: 'gypsum', label: 'Skrur himlingsgips vest & rundt trappehull', doneBadge: '+1 Himling V ✓' },
      { standPos: [-1.45, 0.02, -1.7], workPos: [-1.01, 1.27, -2.26], action: 'drill', pose: 'stand', carry: 'gypsum', label: 'Skrur skilleveggs-gips teknisk rom & bad', doneBadge: '+1 Vegggips ✓' },
      { standPos: [-3.95, 0.02, 1.2], workPos: [-4.484, 1.27, 1.22], action: 'drill', pose: 'stand', carry: 'gypsum', label: 'Skrur vegggips vest/front & R30 søyleinnkassing', doneBadge: '+1 R30 Branngips ✓' },
      { standPos: [-1.05, 0.02, -1.85], workPos: [-1.01, 0.02, -2.94], action: 'trowel', pose: 'kneel', carry: 'tile', label: 'Legger våtsoneflis & 25 mm oppkant i teknisk rom', doneBadge: '+1 Våtsone ✓' },
    ]),
    ...buildSeries(0.14, 0.16, [
      { standPos: [-2.2, 0.02, 1.2], workPos: [-2.6, 0.01, 1.2], action: 'roller', pose: 'kneel', carry: 'membrane', label: 'Ruller ut trinnlyds-ullpapp i hall & gang', doneBadge: '+1 Ullpapp V ✓' },
    ]),
    ...buildSeries(0.16, 0.28, larsParquetStops),
    ...buildSeries(0.28, 0.42, larsDoorsAndBaseboards),
    ...buildSeries(0.42, 0.54, larsOakFurniture),
    ...buildSeries(0.54, 0.56, [
      { standPos: [2.22, 0.02, -0.68], workPos: [1.72, 0.14, -0.68], action: 'hammer', pose: 'kneel', carry: 'timber', label: 'Legger tørr vedkubbe #1/3 i vednisje under ovn', doneBadge: '+1 Vedkubbe ✓' },
      { standPos: [2.22, 0.02, -0.6], workPos: [1.72, 0.14, -0.6], action: 'hammer', pose: 'kneel', carry: 'timber', label: 'Legger tørr vedkubbe #2/3 under vedovn', doneBadge: '+1 Vedkubbe ✓' },
      { standPos: [2.22, 0.02, -0.52], workPos: [1.72, 0.14, -0.52], action: 'hammer', pose: 'kneel', carry: 'timber', label: 'Legger tørr vedkubbe #3/3 under vedovn', doneBadge: '+3 Vedkubber ✓' },
    ]),
    ...buildSeries(0.56, 0.6, [
      { standPos: [-1.4, 0.02, 0.42], workPos: [-1.835, 1.44, 0.9], action: 'drill', pose: 'stand', carry: 'beam', label: 'Bolter nordre heltre eik trappevange (Z=0,90)', doneBadge: '+1 Nordvange ✓' },
    ]),
    ...buildSeries(0.6, 0.605, [
      { standPos: [0.2, 0.02, 0.45], workPos: [-0.05, 0.18, 0.9], action: 'measure', pose: 'kneel', carry: 'none', label: 'Måler ≤90 mm barnesikringsåpning bak trinn #1' },
    ]),
    ...buildSeries(0.605, 0.74, larsSafetyBars),
    ...buildSeries(0.74, 0.86, larsNorthStairBalusters),
    ...buildSeries(0.86, 0.89, [
      { standPos: [0.45, 0.02, 0.55], workPos: [0.06, 0.56, 0.9], action: 'drill', pose: 'stand', carry: 'timber', label: 'Bolter eik bunnmegler nord (Z=0,90)', doneBadge: '+1 Megler ✓' },
      { standPos: [-3.6, 2.81, -0.08], workPos: [-3.6, 3.31, 0.42], action: 'drill', pose: 'stand', carry: 'timber', label: 'Bolter eik gallerimegler NV (2. etg)', doneBadge: '+1 Megler ✓' },
      { standPos: [-0.72, 2.81, 0.42], workPos: [-1.2, 3.31, 0.42], action: 'drill', pose: 'stand', carry: 'timber', label: 'Bolter eik gallerimegler NØ (2. etg)', doneBadge: '+1 Megler ✓' },
    ]),
    ...buildSeries(0.89, 0.91, [
      { standPos: [-2.4, 2.81, -0.08], workPos: [-2.4, 2.82, 0.42], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur eik bunnskinne/skolist galleri nord', doneBadge: '+1 Skolist ✓' },
      { standPos: [-0.68, 2.81, 1.1], workPos: [-1.2, 2.82, 1.4], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur eik bunnskinne/skolist galleri øst', doneBadge: '+1 Skolist ✓' },
    ]),
    ...buildSeries(0.91, 0.97, larsGalleryBalusters),
    ...buildSeries(0.97, 1.0, [
      { standPos: [-2.4, 2.81, -0.08], workPos: [-2.4, 3.78, 0.42], action: 'drill', pose: 'stand', carry: 'beam', label: 'Skrur massiv eik håndløper på galleri nord', doneBadge: '+1 Håndløper ✓' },
      { standPos: [-0.68, 2.81, 1.4], workPos: [-1.2, 3.78, 1.4], action: 'drill', pose: 'stand', carry: 'beam', label: 'Skrur massiv eik håndløper på galleri øst', doneBadge: '+1 Håndløper ✓' },
      { standPos: [-1.4, 0.02, 0.42], workPos: [-1.835, 2.38, 0.9], action: 'drill', pose: 'reach', carry: 'beam', label: 'Skrur 4,52 m skrå eik håndløper nord (sist!)', doneBadge: '+1 Galleri OK ✓' },
    ]),
  ];
}

// ============================================================================
// STEP 16 — 4 Workers:
//   0 = Kari   (kontrollor, Blower Door 50 Pa & 1:15 HC ramp/site)
//   1 = Sindre (kontrollor, SAK10 Ø1500 snusirkel & FDV)
//   2 = Lars   (tomrer, East Impregnated Timber Terrace, Railing & Veranda Stair)
//   3 = Eirik  (snekker, Canopy Posts, Mailbox, 23-pc Søppelskur, 14-pc Firewood Rack & 22 Birch Logs)
// ============================================================================
function buildStep16Track(workerIdx: number): PieceChoreographySegment[] {
  if (workerIdx === 0) {
    // KARI (kontrollor):
    // 0.00..0.40: 20 active outdoor site-grading, capillary-gravel, 1:15 HC-ramp, handrail, stepping-stone & bollard stops (strictly Z >= 4.55 / X <= -5.55 clear of Lars & Eirik!)
    // 0.40..0.72: 6 active Blower Door 50 Pa setup, pressurization, depressurization & anemometer leak-scan stops
    // 0.72..1.00: 5 active thermography & SAK10 airtightness protocol sign-off stops
    const kariOutdoorSiteStops: ChoreographyItem[] = [
      { standPos: [1.6, -0.45, 5.25], workPos: [1.6, -0.35, 4.45], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Avretter terrengfall ≥ 1:30 ut fra sørvegg (felt Ø1)' },
      { standPos: [2.8, -0.45, 5.25], workPos: [2.8, -0.35, 4.45], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Legger kapillærbrytende singelsone langs grunnmur SØ', doneBadge: '+1 Singelsone ✓' },
      { standPos: [4.2, -0.45, 5.25], workPos: [4.2, -0.35, 4.45], action: 'measure', pose: 'stand', carry: 'none', label: 'Kontrollerer fall 1:30 med lasermottaker ved SØ-hjørne' },
      { standPos: [0.4, -0.45, 5.25], workPos: [0.4, -0.35, 4.45], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Avretter singel og overvannsfall øst for inngangsparti' },
      { standPos: [-3.4, -0.45, 5.25], workPos: [-3.4, -0.35, 4.45], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Avretter singelsone & terrengfall 1:30 langs sør-vestvegg' },
      { standPos: [-4.6, -0.45, 5.25], workPos: [-4.6, -0.35, 4.45], action: 'measure', pose: 'stand', carry: 'none', label: 'Sjekker overvannsavledning forbi SV nedløpsrør', doneBadge: '+1 Fall 1:30 ✓' },
      { standPos: [-1.2, -0.32, 5.65], workPos: [-1.2, -0.18, 4.95], action: 'measure', pose: 'kneel', carry: 'bolt', label: 'Stikker ut 1:15 stigning på trinnfri HC-adkomstrampe (§ 12-4)' },
      { standPos: [-1.85, -0.45, 5.85], workPos: [-1.55, -0.22, 5.65], action: 'drill', pose: 'kneel', carry: 'board', label: 'Setter venstre forskalingsvang & hjulstoppkant på HC-rampe' },
      { standPos: [-0.55, -0.45, 5.85], workPos: [-0.85, -0.22, 5.65], action: 'drill', pose: 'kneel', carry: 'board', label: 'Setter høyre forskalingsvang & hjulstoppkant (≥ 50 mm)' },
      { standPos: [-1.2, -0.42, 6.35], workPos: [-1.2, -0.24, 5.75], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Avretter sklisikker kostestøpt overflate på 1:15 HC-rampe', doneBadge: '+1 HC-Rampe ✓' },
      { standPos: [-1.2, -0.12, 4.65], workPos: [-1.2, -0.02, 4.18], action: 'drill', pose: 'kneel', carry: 'bolt', label: 'Fester varmforzinket avløpsrist foran hoveddør-terskel', doneBadge: '+1 Avløpsrist ✓' },
      { standPos: [-1.92, -0.45, 5.95], workPos: [-1.68, 0.45, 5.65], action: 'drill', pose: 'stand', carry: 'timber', label: 'Bolter håndløperstolper venstre side av HC-rampe (H=90 cm)' },
      { standPos: [-0.48, -0.45, 5.95], workPos: [-0.72, 0.45, 5.65], action: 'drill', pose: 'stand', carry: 'timber', label: 'Bolter håndløperstolper høyre side av HC-rampe (§ 12-4)', doneBadge: '+2 Håndløpere ✓' },
      { standPos: [-1.92, -0.45, 6.45], workPos: [-1.68, 0.72, 6.15], action: 'measure', pose: 'stand', carry: 'none', label: 'Kontrollerer to høyder på håndløper (90 cm og 70 cm)' },
      { standPos: [-1.2, -0.58, 7.65], workPos: [-1.2, -0.52, 7.15], action: 'trowel', pose: 'kneel', carry: 'board', label: 'Legger sklisikker granitt tråkkhelle #1 ved rampefot', doneBadge: '+1 Tråkkhelle ✓' },
      { standPos: [-1.2, -0.62, 8.45], workPos: [-1.2, -0.56, 7.95], action: 'trowel', pose: 'kneel', carry: 'board', label: 'Legger sklisikker granitt tråkkhelle #2 i vater' },
      { standPos: [-1.2, -0.65, 9.25], workPos: [-1.2, -0.6, 8.75], action: 'trowel', pose: 'kneel', carry: 'board', label: 'Legger granitt tråkkhelle #3 mot gårdsplass', doneBadge: '+3 Tråkkheller ✓' },
      { standPos: [-2.15, -0.58, 7.95], workPos: [-1.85, -0.15, 7.85], action: 'drill', pose: 'kneel', carry: 'bolt', label: 'Bolter og kobler LED pullertlampe #1 langs adkomst (≥10 lux)' },
      { standPos: [-0.25, -0.64, 9.15], workPos: [-0.55, -0.18, 9.05], action: 'drill', pose: 'kneel', carry: 'bolt', label: 'Bolter LED pullertlampe #2 & husnummerskilt m/lys (§ 12-4)', doneBadge: '+1 Adkomstlys ✓' },
      { standPos: [-1.2, -0.45, 6.15], workPos: [-1.2, -0.15, 5.25], action: 'inspect', pose: 'stand', carry: 'none', label: 'Kontrollerer trinnfri 1,5×1,5 m hvileplan foran hoveddør' },
    ];

    return [
      ...buildSeries(0.0, 0.255, kariOutdoorSiteStops.slice(0, 10)),
      ...buildSeries(0.255, 0.325, [
        ...kariOutdoorSiteStops.slice(10, 14),
        { standPos: [-0.48, -0.45, 6.45], workPos: [-0.72, 0.72, 6.15], action: 'measure', pose: 'stand', carry: 'none', label: 'Kontrollerer høyre håndløperhøyde 90/70 cm & avrundet avslutning' },
        { standPos: [-1.92, -0.45, 5.45], workPos: [-1.68, 0.08, 5.35], action: 'measure', pose: 'kneel', carry: 'none', label: 'Kontrollerer 50 mm hjulstoppkant langs begge rampesider (§ 12-4)' },
        { standPos: [-1.2, -0.25, 5.15], workPos: [-1.2, -0.1, 4.75], action: 'measure', pose: 'kneel', carry: 'none', label: 'Verifiserer eksakt stigning 1:15 (6,7 %) med digitalt helningsvater' },
        { standPos: [0.85, -0.45, 5.25], workPos: [0.85, -0.35, 4.45], action: 'inspect', pose: 'stand', carry: 'none', label: 'Kontrollerer klemte grunnmurslister og luftespalte under kledning' },
      ]),
      ...buildSeries(0.325, 0.4, kariOutdoorSiteStops.slice(14)),
      ...buildSeries(0.4, 0.72, [
        { standPos: [-1.2, 0.0, 4.72], workPos: [-1.2, 1.05, 3.96], action: 'drill', pose: 'stand', carry: 'bolt', label: 'Spenner opp lufttett Blower Door-duk i ytterdørkarm', doneBadge: '+1 Testramme ✓' },
        { standPos: [-1.2, 0.0, 4.72], workPos: [-1.2, 0.58, 3.96], action: 'drill', pose: 'kneel', carry: 'bolt', label: 'Monterer kalibrert målevifte & digitalt mikromanometer' },
        { standPos: [-0.72, 0.0, 4.82], workPos: [-1.2, 0.9, 3.96], action: 'inspect', pose: 'stand', carry: 'none', label: 'Kjører undertrykksserie 50 Pa (NS-EN ISO 9972 metode 1)' },
        { standPos: [1.6, -0.45, 4.72], workPos: [1.6, 1.35, 3.95], action: 'measure', pose: 'stand', carry: 'none', label: 'Termograferer stuevindu- og svillovergang ved −50 Pa' },
        { standPos: [3.4, -0.45, 4.72], workPos: [3.4, 1.35, 3.95], action: 'measure', pose: 'stand', carry: 'none', label: 'Kontrollerer null lekkasje rundt klemt vindsperretape' },
        { standPos: [-0.72, 0.0, 4.82], workPos: [-1.2, 0.95, 3.96], action: 'inspect', pose: 'stand', carry: 'none', label: 'Kjører overtrykksserie +50 Pa — middelverdi 0,48 h⁻¹ ≤ 0,60!', doneBadge: '0,48 h⁻¹ OK ✓' },
      ]),
      ...buildSeries(0.72, 1.0, [
        { standPos: [-1.2, 0.0, 4.72], workPos: [-1.2, 0.75, 3.96], action: 'measure', pose: 'kneel', carry: 'none', label: 'Demonterer målevifte & kontrollerer ytterdørs-tetningslist' },
        { standPos: [-2.8, -0.45, 4.85], workPos: [-2.8, 1.35, 3.95], action: 'inspect', pose: 'stand', carry: 'none', label: 'Sluttkontrollerer vannbrettbeslag, dryppnese & klemlister' },
        { standPos: [1.8, -0.45, 4.85], workPos: [1.8, 0.15, 3.95], action: 'inspect', pose: 'kneel', carry: 'none', label: 'Kontrollerer luftespalte & musebånd under kledning sør' },
        { standPos: [-0.72, 0.0, 4.82], workPos: [-1.2, 1.05, 3.92], action: 'inspect', pose: 'stand', carry: 'none', label: 'Signerer uavhengig lufttetthetskontroll & FDV-dokumentasjon', doneBadge: 'FERDIGATTEST ✓' },
      ]),
    ];
  }

  if (workerIdx === 1) {
    // SINDRE (kontrollor — Room-by-Room SAK10 / TEK17 Accessibility, Fire, Wetroom & Energy Walkthrough):
    // 22 active indoor measurement & protocol stops across Hallway, Living Room, Kitchen, Teknisk rom & Bathroom (zero frozen 50-minute waits!)
    const sindreRoomWalkthrough: ChoreographyItem[] = [
      { standPos: [-0.45, 0.03, 2.55], workPos: [-1.2, 0.03, 3.55], action: 'measure', pose: 'kneel', carry: 'none', label: 'Måler trinnfri hovedinngangsterskel ≤ 25 mm (TEK17 § 12-4)', doneBadge: '+1 Terskel OK ✓' },
      { standPos: [-0.45, 0.03, 2.55], workPos: [-1.2, 1.05, 3.55], action: 'measure', pose: 'stand', carry: 'none', label: 'Kontrollerer fri åpningsbredde ≥ 860 mm i ytterdør (§ 12-6)' },
      { standPos: [-2.15, 0.03, 2.35], workPos: [-2.85, 0.04, 2.35], action: 'measure', pose: 'stand', carry: 'none', label: 'Verifiserer Ø 1500 mm fri snusirkel i entré/hall (§ 12-7)', doneBadge: '+1 Snusirkel hall ✓' },
      { standPos: [-3.35, 0.03, 2.45], workPos: [-4.2, 0.65, 2.85], action: 'inspect', pose: 'stand', carry: 'none', label: 'Kontrollerer betjeningshøyde 0,8–1,2 m på lysbrytere i entré' },
      { standPos: [1.45, 0.03, 2.35], workPos: [1.6, 1.45, 3.62], action: 'measure', pose: 'stand', carry: 'none', label: 'Måler dagslysfaktor ≥ 2,0 % og utsyn i stue (§ 13-7 / § 13-8)', doneBadge: '+1 Dagslys OK ✓' },
      { standPos: [3.25, 0.03, 2.35], workPos: [3.4, 1.45, 3.62], action: 'inspect', pose: 'stand', carry: 'none', label: 'Kontrollerer U-verdi merking ≤ 0,80 W/m²K på 3-lags vinduer' },
      { standPos: [3.45, 0.03, 0.45], workPos: [4.45, 1.45, 0.0], action: 'measure', pose: 'stand', carry: 'none', label: 'Sjekker åpne- og barnesikringsbeslag på østvindu (§ 12-16)' },
      { standPos: [2.35, 0.03, -0.55], workPos: [1.62, 0.55, -0.6], action: 'measure', pose: 'kneel', carry: 'none', label: 'Kontrollerer ≥ 300 mm gnistplate & 100 mm brannmursklaring (§ 11-8)', doneBadge: '+1 Brannkrav OK ✓' },
      { standPos: [2.35, 0.03, -0.55], workPos: [0.2, 2.48, 1.0], action: 'inspect', pose: 'stand', carry: 'none', label: 'Tester seriekoblet 230V optisk røykvarsler m/batteribackup (§ 11-12)' },
      { standPos: [3.35, 0.03, -2.35], workPos: [3.37, 1.65, -3.32], action: 'inspect', pose: 'stand', carry: 'none', label: 'Tester komfyrvakt over induksjonstopp (NEK 400-8-823)', doneBadge: '+1 Komfyrvakt OK ✓' },
      { standPos: [2.05, 0.03, -2.35], workPos: [2.0, 0.45, -3.28], action: 'measure', pose: 'kneel', carry: 'none', label: 'Kontrollerer automatisk lekkasjestopper under kjøkkenvask (§ 15-5)' },
      { standPos: [-1.05, 0.03, -2.85], workPos: [-2.0, 1.25, -2.5], action: 'inspect', pose: 'stand', carry: 'none', label: 'Kontrollerer rør-i-rør fordelerskap & synlig overløp i teknisk rom', doneBadge: '+1 Rør-i-rør OK ✓' },
      { standPos: [-0.55, 0.03, -2.85], workPos: [-0.35, 1.45, -3.55], action: 'inspect', pose: 'stand', carry: 'none', label: 'Verifiserer kursfortegnelse, jordfeilautomater & overspenningsvern' },
      { standPos: [-1.05, 0.03, -2.85], workPos: [-1.1, 1.85, -3.15], action: 'measure', pose: 'stand', carry: 'none', label: 'Leser av SFP-faktor og ≥ 80 % varmegjenvinning på aggregat (§ 14-2)', doneBadge: '+1 Energi OK ✓' },
    ];

    return [
      ...buildSeries(0.0, 0.255, sindreRoomWalkthrough.slice(0, 8)),
      ...buildSeries(0.255, 0.325, [
        ...sindreRoomWalkthrough.slice(8, 12),
        { standPos: [1.35, 0.03, -2.35], workPos: [1.31, 0.88, -3.28], action: 'measure', pose: 'stand', carry: 'none', label: 'Kontrollerer arbeidshøyde og fri plass foran kjøkkenbenk (§ 12-8)' },
        { standPos: [0.55, 0.03, -2.35], workPos: [0.53, 1.15, -3.28], action: 'inspect', pose: 'stand', carry: 'none', label: 'Kontrollerer ventilasjonsspalte over integrert kjøl/stekeovn' },
        { standPos: [2.65, 0.03, -1.65], workPos: [3.18, 0.77, -1.68], action: 'measure', pose: 'stand', carry: 'none', label: 'Verifiserer ≥ 1,10 m fri passasje forbi spiseplass i stue' },
        { standPos: [-1.05, 0.03, -1.75], workPos: [-1.05, 1.08, -2.2], action: 'measure', pose: 'stand', carry: 'none', label: 'Kontrollerer 15 mm tilluftsspalte under teknisk-rom dør (§ 13-2)' },
      ]),
      ...buildSeries(0.325, 0.4, sindreRoomWalkthrough.slice(12)),
      ...buildSeries(0.4, 0.72, [
        { standPos: [-2.55, 0.06, -1.95], workPos: [-3.15, 0.06, -2.15], action: 'measure', pose: 'stand', carry: 'none', label: 'Verifiserer Ø 1500 mm fri snusirkel på tilgjengelig bad (§ 12-9)', doneBadge: '+1 Bad snusirkel ✓' },
        { standPos: [-3.55, 0.06, -2.65], workPos: [-3.75, 0.05, -2.95], action: 'measure', pose: 'kneel', carry: 'none', label: 'Kontrollerer dokumentert fall 1:50 til sluk & ≥ 25 mm oppkant (§ 13-15)', doneBadge: '+1 Våtromsfall OK ✓' },
        { standPos: [-2.6, 0.02, -0.65], workPos: [-2.6, 0.045, -1.2], action: 'measure', pose: 'kneel', carry: 'none', label: 'Måler faset HC-baderomsterskel 23 mm ≤ 25 mm (§ 12-9)' },
        { standPos: [-1.35, 0.03, 0.45], workPos: [-1.6, 0.85, 0.9], action: 'measure', pose: 'stand', carry: 'none', label: 'Kontrollerer ≤ 100 mm åpning mellom trappespiler & barnesikring (§ 12-14)', doneBadge: '+1 Trapp OK ✓' },
      ]),
      ...buildSeries(0.72, 1.0, [
        { standPos: [0.45, 0.03, 0.85], workPos: [-0.05, 0.56, 1.4], action: 'measure', pose: 'stand', carry: 'none', label: 'Kontrollerer trinnstigning 186 mm og håndløperhøyde 90 cm (§ 12-14)' },
        { standPos: [1.85, 0.03, 1.25], workPos: [2.4, 0.75, 1.25], action: 'inspect', pose: 'stand', carry: 'none', label: 'Gjennomgår komplett FDV-mappe, samsvarserklæringer & energiattest A' },
        { standPos: [-1.75, 0.03, 2.15], workPos: [-1.2, 0.9, 2.65], action: 'inspect', pose: 'stand', carry: 'none', label: 'Godkjenner tilgjengelig boenhet & signerer SAK10 kontrollerklæring', doneBadge: '+1 SAK10 OK ✓' },
      ]),
    ];
  }

  if (workerIdx === 2) {
    // LARS (tomrer — East Impregnated Timber Terrace, Railing, Veranda Stair, Planter & Bistro Set):
    // 0.00..0.02: 3 concrete piers + galvanized søylesko
    // 0.02..0.10: 12-piece 48×148 joist framing (ledger X=4.97 + drager X=7.33 + 9 joists cc 600 + outer rim joist)
    // 0.10..0.22: 20 × 28×120 decking boards with Lars kneeling ON TOP of laid deck at Y = -0.035!
    // 0.22..0.24: 6 terrace railing posts
    // 0.24..0.255: 3 bottom rails
    // 0.255..0.32: 71 balusters one-by-one (42 East + 20 North + 9 South)
    // 0.32..0.34: 3 top handrails
    // 0.34..0.38: 6-piece veranda stair (L stringer -> R stringer -> lower tread -> upper tread -> post -> handrail)
    // 0.38..0.40: 4-board wooden planter box
    // 0.40..0.42: 5-piece oak bistro set & terrace sconce/fire-ladder
    // 0.42..1.00: 6 active final exterior carpentry, railing-load, deck-screw & fire-ladder inspection stops!

    const joistStops: ChoreographyItem[] = [
      { standPos: [5.48, -0.38, 0.0], workPos: [4.97, -0.12, 0.0], action: 'drill', pose: 'stand', carry: 'beam', label: 'Bolter 48×148 bærebjelke & veggbeslag (X=4,97)', doneBadge: '+1 Bærebjelke ✓' },
      { standPos: [7.82, -0.42, 0.0], workPos: [7.33, -0.22, 0.0], action: 'drill', pose: 'kneel', carry: 'beam', label: 'Legger 48×148 drager i søylesko (X=7,33)', doneBadge: '+1 Drager ✓' },
      ...TERRACE_JOIST_ZS.map((pz, ji) => ({
        standPos: [6.18, -0.38, Number((pz + (pz > 1.8 ? -0.48 : 0.48)).toFixed(2))] as [number, number, number],
        workPos: [6.18, -0.125, pz] as [number, number, number],
        action: 'drill' as WorkerAction,
        pose: 'kneel' as DynamicWorkerPose,
        carry: 'beam' as CarriedMaterialType,
        label: `Skrur 48×148 terrassebjelke #${ji + 1}/9 (cc 600, Z=${pz.toFixed(1)})`,
        doneBadge: '+1 Bjelke ✓',
      })),
      { standPos: [7.88, -0.42, 0.0], workPos: [7.4, -0.125, 0.0], action: 'drill', pose: 'kneel', carry: 'beam', label: 'Skrur 48×148 ytre kantbjelke på bjelkelaget', doneBadge: '+1 Bjelkelag ✓' },
    ];

    const deckBoardStops: ChoreographyItem[] = TERRACE_DECK_BOARDS.map((bx, i) => {
      const worldX = Number((6.18 + bx).toFixed(3));
      // Board 0..2 from South ground edge so shoulders stay clear of East cladding; boards 3..19 kneeling ON TOP of just-laid deck at Y = -0.035!
      const standPos: [number, number, number] =
        i <= 2
          ? [Number((5.15 + i * 0.12).toFixed(2)), -0.38, 2.98]
          : [Number(Math.max(5.26, worldX - 0.34).toFixed(3)), -0.035, i % 2 === 0 ? 0.85 : -0.85];
      return {
        standPos,
        workPos: [worldX, -0.04, i <= 2 ? 2.1 : i % 2 === 0 ? 0.85 : -0.85] as [number, number, number],
        action: 'drill' as WorkerAction,
        pose: 'kneel' as DynamicWorkerPose,
        carry: 'board' as CarriedMaterialType,
        label: `Skrur 28×120 impregnert terrassebord #${i + 1}/20`,
        doneBadge: i % 5 === 4 ? `+${i + 1} Bord ✓` : undefined,
      };
    });

    const terraceBalusterStops: ChoreographyItem[] = [
      // 42 East balusters (Z = -2.41 .. +2.387)
      ...Array.from({ length: 42 }, (_, bi) => {
        const bz = Number((-2.41 + bi * 0.117).toFixed(3));
        return {
          standPos: [6.88, -0.035, Number(Math.max(-2.1, Math.min(2.1, bz)).toFixed(2))] as [number, number, number],
          workPos: [7.38, 0.41, bz] as [number, number, number],
          action: 'drill' as WorkerAction,
          pose: 'stand' as DynamicWorkerPose,
          carry: 'batten' as CarriedMaterialType,
          label: `Skrur rekkverksspile øst #${bi + 1}/42 (≤90 mm)`,
        };
      }),
      // 20 North balusters advancing East -> West (X = 7.29 -> 5.10)
      ...Array.from({ length: 20 }, (_, k) => {
        const bi = 19 - k;
        const wx = Number((6.18 - 1.08 + bi * 0.115).toFixed(3));
        return {
          standPos: [Number(Math.max(5.28, Math.min(6.95, wx)).toFixed(2)), -0.035, -2.02] as [number, number, number],
          workPos: [wx, 0.41, -2.52] as [number, number, number],
          action: 'drill' as WorkerAction,
          pose: 'stand' as DynamicWorkerPose,
          carry: 'batten' as CarriedMaterialType,
          label: `Skrur rekkverksspile nord #${k + 1}/20`,
        };
      }),
      // 9 South balusters advancing East -> West (X = 5.90 -> 5.00)
      ...Array.from({ length: 9 }, (_, k) => {
        const bi = 8 - k;
        const wx = Number((6.18 - 1.18 + bi * 0.112).toFixed(3));
        return {
          standPos: [Number(Math.max(5.28, wx).toFixed(2)), -0.035, 2.02] as [number, number, number],
          workPos: [wx, 0.41, 2.52] as [number, number, number],
          action: 'drill' as WorkerAction,
          pose: 'stand' as DynamicWorkerPose,
          carry: 'batten' as CarriedMaterialType,
          label: `Skrur rekkverksspile sør #${k + 1}/9`,
        };
      }),
    ];

    return [
      ...buildSeries(
        0.0,
        0.02,
        [-2.3, 0.0, 2.3].map((pz, i) => ({
          standPos: [7.82, -0.42, pz] as [number, number, number],
          workPos: [7.33, -0.22, pz] as [number, number, number],
          action: 'drill' as WorkerAction,
          pose: 'kneel' as DynamicWorkerPose,
          carry: 'block' as CarriedMaterialType,
          label: `Støper punktfundament & søylesko #${i + 1}/3`,
          doneBadge: '+1 Søylesko ✓',
        }))
      ),
      ...buildSeries(0.02, 0.1, joistStops),
      ...buildSeries(0.1, 0.22, deckBoardStops),
      // 0.22..0.24: 6 Railing Posts
      ...buildSeries(0.22, 0.24, [
        { standPos: [6.13, -0.035, -2.02], workPos: [6.13, 0.38, -2.52], action: 'drill', pose: 'stand', carry: 'timber', label: 'Bolter rekkverksstolpe #1/6 (nord midt)', doneBadge: '+1 Stolpe ✓' },
        { standPos: [6.88, -0.035, -2.02], workPos: [7.38, 0.38, -2.52], action: 'drill', pose: 'stand', carry: 'timber', label: 'Bolter rekkverksstolpe #2/6 (hjørne NØ)', doneBadge: '+1 Stolpe ✓' },
        { standPos: [6.88, -0.035, -0.84], workPos: [7.38, 0.38, -0.84], action: 'drill', pose: 'stand', carry: 'timber', label: 'Bolter rekkverksstolpe #3/6 (øst N)', doneBadge: '+1 Stolpe ✓' },
        { standPos: [6.88, -0.035, 0.84], workPos: [7.38, 0.38, 0.84], action: 'drill', pose: 'stand', carry: 'timber', label: 'Bolter rekkverksstolpe #4/6 (øst S)', doneBadge: '+1 Stolpe ✓' },
        { standPos: [6.88, -0.035, 2.02], workPos: [7.38, 0.38, 2.52], action: 'drill', pose: 'stand', carry: 'timber', label: 'Bolter rekkverksstolpe #5/6 (hjørne SØ)', doneBadge: '+1 Stolpe ✓' },
        { standPos: [5.96, -0.035, 2.02], workPos: [5.96, 0.38, 2.52], action: 'drill', pose: 'stand', carry: 'timber', label: 'Bolter rekkverksstolpe #6/6 (ved trappeåpning)', doneBadge: '+6 Stolper ✓' },
      ]),
      // 0.24..0.255: 3 Bottom Rails
      ...buildSeries(0.24, 0.255, [
        { standPos: [6.23, -0.035, -2.02], workPos: [6.23, 0.0, -2.52], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur nedre spikerslag/bunnlekt nord', doneBadge: '+1 Bunnlekt ✓' },
        { standPos: [6.88, -0.035, 0.0], workPos: [7.38, 0.0, 0.0], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur nedre spikerslag/bunnlekt øst (5,04 m)', doneBadge: '+1 Bunnlekt ✓' },
        { standPos: [5.5, -0.035, 2.02], workPos: [5.46, 0.0, 2.52], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur nedre spikerslag/bunnlekt sør', doneBadge: '+1 Bunnlekt ✓' },
      ]),
      // 0.255..0.32: 71 Balusters one-by-one
      ...buildSeries(0.255, 0.32, terraceBalusterStops),
      // 0.32..0.34: 3 Top Handrails
      ...buildSeries(0.32, 0.34, [
        { standPos: [6.88, -0.035, 0.0], workPos: [7.38, 0.82, 0.0], action: 'drill', pose: 'stand', carry: 'beam', label: 'Skrur impregnert topprekke/håndløper øst', doneBadge: '+1 Topprekke ✓' },
        { standPos: [6.23, -0.035, -2.02], workPos: [6.23, 0.82, -2.52], action: 'drill', pose: 'stand', carry: 'beam', label: 'Skrur impregnert topprekke nord', doneBadge: '+1 Topprekke ✓' },
        { standPos: [5.5, -0.035, 2.02], workPos: [5.46, 0.82, 2.52], action: 'drill', pose: 'stand', carry: 'beam', label: 'Skrur impregnert topprekke sør (H=0,90 m)', doneBadge: '+1 Rekkverk ✓' },
      ]),
      // 0.34..0.38: 6-Piece Veranda Stair
      ...buildSeries(0.34, 0.38, [
        { standPos: [6.7, -0.42, 3.55], workPos: [6.08, -0.33, 2.9], action: 'drill', pose: 'kneel', carry: 'beam', label: 'Skrur venstre trappevange på terrassetrapp', doneBadge: '+1 Vange V ✓' },
        { standPos: [6.7, -0.42, 3.55], workPos: [7.32, -0.33, 2.9], action: 'drill', pose: 'kneel', carry: 'beam', label: 'Skrur høyre trappevange på terrassetrapp', doneBadge: '+1 Vange H ✓' },
        { standPos: [6.7, -0.42, 3.55], workPos: [6.7, -0.35, 3.08], action: 'drill', pose: 'kneel', carry: 'tread', label: 'Skrur nedre trappetrinn (1,35 m impregnert)', doneBadge: '+1 Nedre trinn ✓' },
        { standPos: [6.7, -0.42, 3.55], workPos: [6.7, -0.22, 2.78], action: 'drill', pose: 'kneel', carry: 'tread', label: 'Skrur øvre trappetrinn i flukt med utgang', doneBadge: '+1 Øvre trinn ✓' },
        { standPos: [6.95, -0.42, 3.55], workPos: [7.34, 0.12, 3.16], action: 'drill', pose: 'stand', carry: 'timber', label: 'Bolter meglestolpe på terrassetrapp', doneBadge: '+1 Trappestolpe ✓' },
        { standPos: [6.95, -0.42, 3.55], workPos: [7.34, 0.66, 2.84], action: 'drill', pose: 'stand', carry: 'beam', label: 'Skrur skrå håndløper på terrassetrapp', doneBadge: '+1 Terrassetrapp ✓' },
      ]),
      // 0.38..0.40: 4-Board Wooden Planter Box
      ...buildSeries(0.38, 0.4, [
        { standPos: [6.45, -0.035, -1.48], workPos: [6.63, 0.16, -1.87], action: 'hammer', pose: 'kneel', carry: 'board', label: 'Spikrer sidebord #1/4 på blomsterkasse (front)', doneBadge: '+1 Kassebord ✓' },
        { standPos: [6.45, -0.035, -1.48], workPos: [6.63, 0.16, -2.23], action: 'hammer', pose: 'kneel', carry: 'board', label: 'Spikrer sidebord #2/4 på blomsterkasse (bak)', doneBadge: '+1 Kassebord ✓' },
        { standPos: [6.1, -0.035, -1.95], workPos: [6.18, 0.16, -2.05], action: 'hammer', pose: 'kneel', carry: 'board', label: 'Spikrer endebord #3/4 på blomsterkasse (vest)', doneBadge: '+1 Kassebord ✓' },
        { standPos: [6.85, -0.035, -1.55], workPos: [7.08, 0.16, -2.05], action: 'hammer', pose: 'kneel', carry: 'board', label: 'Spikrer endebord #4/4 & planter busker', doneBadge: '+1 Blomsterkasse ✓' },
      ]),
      // 0.40..0.42: 5-Piece Oak Bistro Set + Sconce/Fire-Escape Ladder
      ...buildSeries(0.4, 0.42, [
        { standPos: [5.72, -0.035, -0.35], workPos: [6.28, 0.25, -0.35], action: 'drill', pose: 'kneel', carry: 'board', label: 'Monterer understell til utebord', doneBadge: '+1 Understell ✓' },
        { standPos: [5.72, -0.035, -0.35], workPos: [6.28, 0.69, -0.35], action: 'drill', pose: 'stand', carry: 'board', label: 'Skrur rund bordplate i heltre eik', doneBadge: '+1 Eikebord ✓' },
        { standPos: [5.72, -0.035, -0.95], workPos: [6.28, 0.4, -1.0], action: 'drill', pose: 'kneel', carry: 'board', label: 'Setter opp eik hagestol #1/2 (nord)', doneBadge: '+1 Eikestol ✓' },
        { standPos: [5.72, -0.035, 0.3], workPos: [6.28, 0.4, 0.3], action: 'drill', pose: 'kneel', carry: 'board', label: 'Setter opp eik hagestol #2/2 (sør)', doneBadge: '+1 Bistrogruppe ✓' },
        { standPos: [5.38, -0.035, -0.96], workPos: [4.915, 1.5, -0.96], action: 'drill', pose: 'stand', carry: 'bolt', label: 'Bolter utfellbar brannstige & vegglampe øst', doneBadge: '+1 Brannstige Ø ✓' },
      ]),
      ...buildSeries(0.42, 1.0, [
        { standPos: [6.85, -0.035, 1.55], workPos: [7.38, 0.82, 1.55], action: 'measure', pose: 'stand', carry: 'none', label: 'Måler rekkverkshøyde ≥ 90 cm og spileåpning ≤ 100 mm (§ 12-15)' },
        { standPos: [6.85, -0.035, -1.55], workPos: [7.38, 0.82, -1.55], action: 'drill', pose: 'stand', carry: 'screw', label: 'Ettertrekker A4 syrefaste terrasseskruer i håndløper & stolper' },
        { standPos: [6.7, -0.42, 3.55], workPos: [6.7, -0.22, 2.85], action: 'measure', pose: 'kneel', carry: 'none', label: 'Kontrollerer lik trinnstigning på terrassetrapp i vater' },
        { standPos: [5.38, -0.035, -0.96], workPos: [4.915, 1.5, -0.96], action: 'inspect', pose: 'stand', carry: 'none', label: 'Funksjonstester utløsermekanisme på utfellbar brannstige øst (§ 11-13)' },
        { standPos: [6.05, -0.035, 0.85], workPos: [6.5, -0.04, 0.85], action: 'roller', pose: 'kneel', carry: 'none', label: 'Oljer endeved på terrassebord mot sprekkdannelse' },
        { standPos: [5.85, -0.035, 1.15], workPos: [6.3, 0.45, 0.0], action: 'inspect', pose: 'stand', carry: 'none', label: 'Sluttgodkjenner østterrasse og utvendig trearbeid', doneBadge: '+1 Terrasse OK ✓' },
      ]),
    ];
  }

  // EIRIK (workerIdx === 3, snekker):
  // 0.00..0.05: 2 × 70×70 entrance canopy support posts bolted into søylesko
  // 0.05..0.07: Impregnated mailbox post + anthracite mailbox
  // 0.07..0.22: 23-piece slatted Søppelskur (4 × 73×73 posts + 18 × 21×95 slats [6 L + 6 B + 6 R] + roof)
  // 0.22..0.30: 14-piece West firewood rack (3 bottom deck boards + 4 corner posts + 6 side slats + roof)
  // 0.30..0.44: 22 split birch logs hand-stacked one-by-one!
  // 0.44..1.00: West fire-escape ladder bolt/check & exterior facade inspection clear of Kari's Blower Door rig!

  const shelterPieces: ChoreographyItem[] = [
    // 4 × 73×73 corner posts
    { standPos: [-5.55, -0.86, 7.15], workPos: [-5.73, -0.24, 7.98], action: 'drill', pose: 'stand', carry: 'timber', label: 'Bolter 73×73 hjørnestolpe #1/4 søppelskur (FV)', doneBadge: '+1 Stolpe ✓' },
    { standPos: [-5.55, -0.86, 6.95], workPos: [-5.68, -0.24, 7.14], action: 'drill', pose: 'stand', carry: 'timber', label: 'Bolter 73×73 hjørnestolpe #2/4 søppelskur (BV)', doneBadge: '+1 Stolpe ✓' },
    { standPos: [-4.35, -0.86, 6.95], workPos: [-4.13, -0.24, 7.28], action: 'drill', pose: 'stand', carry: 'timber', label: 'Bolter 73×73 hjørnestolpe #3/4 søppelskur (BH)', doneBadge: '+1 Stolpe ✓' },
    { standPos: [-4.35, -0.86, 7.15], workPos: [-4.22, -0.24, 8.08], action: 'drill', pose: 'stand', carry: 'timber', label: 'Bolter 73×73 hjørnestolpe #4/4 søppelskur (FH)', doneBadge: '+4 Stolper ✓' },
    // 6 Left-wall 21×95 horizontal slats
    ...Array.from({ length: 6 }, (_, si) => ({
      standPos: [-5.55, -0.86, 7.05] as [number, number, number],
      workPos: [-5.74, Number((-0.68 + si * 0.19).toFixed(2)), 7.56] as [number, number, number],
      action: 'hammer' as WorkerAction,
      pose: si < 2 ? ('kneel' as DynamicWorkerPose) : ('stand' as DynamicWorkerPose),
      carry: 'batten' as CarriedMaterialType,
      label: `Spikrer 21×95 liggende spile V #${si + 1}/6`,
    })),
    // 6 Back-wall 21×95 horizontal slats
    ...Array.from({ length: 6 }, (_, si) => ({
      standPos: [-4.95, -0.86, 6.95] as [number, number, number],
      workPos: [-4.95, Number((-0.68 + si * 0.19).toFixed(2)), 7.15] as [number, number, number],
      action: 'hammer' as WorkerAction,
      pose: si < 2 ? ('kneel' as DynamicWorkerPose) : ('stand' as DynamicWorkerPose),
      carry: 'batten' as CarriedMaterialType,
      label: `Spikrer 21×95 liggende spile bakvegg #${si + 1}/6`,
    })),
    // 6 Right-wall 21×95 horizontal slats
    ...Array.from({ length: 6 }, (_, si) => ({
      standPos: [-4.35, -0.86, 7.05] as [number, number, number],
      workPos: [-4.16, Number((-0.68 + si * 0.19).toFixed(2)), 7.64] as [number, number, number],
      action: 'hammer' as WorkerAction,
      pose: si < 2 ? ('kneel' as DynamicWorkerPose) : ('stand' as DynamicWorkerPose),
      carry: 'batten' as CarriedMaterialType,
      label: `Spikrer 21×95 liggende spile H #${si + 1}/6`,
    })),
    // Piece 23: Sloped metal roof + bins
    { standPos: [-4.95, -0.86, 6.95], workPos: [-4.95, 0.42, 7.64], action: 'drill', pose: 'reach', carry: 'board', label: 'Skrur pulttak i stål på spilet søppelskur', doneBadge: '+1 Søppelskur ✓' },
  ];

  const rackPieces: ChoreographyItem[] = [
    // 3 bottom pallet/deck boards
    ...[-0.17, 0.0, 0.17].map((bx, i) => ({
      standPos: [-5.92, -0.38, 0.55] as [number, number, number],
      workPos: [Number((-5.35 + bx).toFixed(2)), -0.33, 0.55] as [number, number, number],
      action: 'drill' as WorkerAction,
      pose: 'kneel' as DynamicWorkerPose,
      carry: 'board' as CarriedMaterialType,
      label: `Skrur luftet bunnbord #${i + 1}/3 på vedstativ`,
      doneBadge: i === 2 ? '+3 Bunnbord ✓' : undefined,
    })),
    // 4 corner posts
    { standPos: [-5.92, -0.38, 1.15], workPos: [-5.57, 0.3, 1.33], action: 'drill', pose: 'stand', carry: 'timber', label: 'Skrur hjørnestolpe #1/4 vedstativ (SV)' },
    { standPos: [-5.92, -0.38, 1.15], workPos: [-5.13, 0.3, 1.33], action: 'drill', pose: 'stand', carry: 'timber', label: 'Skrur hjørnestolpe #2/4 vedstativ (SØ)' },
    { standPos: [-5.92, -0.38, -0.05], workPos: [-5.57, 0.3, -0.23], action: 'drill', pose: 'stand', carry: 'timber', label: 'Skrur hjørnestolpe #3/4 vedstativ (NV)' },
    { standPos: [-5.92, -0.38, -0.05], workPos: [-5.13, 0.3, -0.23], action: 'drill', pose: 'stand', carry: 'timber', label: 'Skrur hjørnestolpe #4/4 vedstativ (NØ)', doneBadge: '+4 Stolper ✓' },
    // 3 South side slats + 3 North side slats
    ...[0.32, 0.68, 1.04].map((sy, i) => ({
      standPos: [-5.92, -0.38, 1.25] as [number, number, number],
      workPos: [-5.35, Number((-0.38 + sy).toFixed(2)), 1.36] as [number, number, number],
      action: 'hammer' as WorkerAction,
      pose: i === 0 ? ('kneel' as DynamicWorkerPose) : ('stand' as DynamicWorkerPose),
      carry: 'batten' as CarriedMaterialType,
      label: `Spikrer tverrspile sør #${i + 1}/3 på vedstativ`,
    })),
    ...[0.32, 0.68, 1.04].map((sy, i) => ({
      standPos: [-5.92, -0.38, -0.15] as [number, number, number],
      workPos: [-5.35, Number((-0.38 + sy).toFixed(2)), -0.26] as [number, number, number],
      action: 'hammer' as WorkerAction,
      pose: i === 0 ? ('kneel' as DynamicWorkerPose) : ('stand' as DynamicWorkerPose),
      carry: 'batten' as CarriedMaterialType,
      label: `Spikrer tverrspile nord #${i + 1}/3 på vedstativ`,
    })),
    // Sloped metal roof
    { standPos: [-5.92, -0.38, 0.55], workPos: [-5.35, 0.97, 0.55], action: 'drill', pose: 'reach', carry: 'board', label: 'Skrur skråtak på vedstativ mot vestvegg', doneBadge: '+1 Vedstativ ✓' },
  ];

  const birchLogStops: ChoreographyItem[] = BIRCH_LOGS.map((log, li) => ({
    standPos: [-5.92, -0.38, Number((0.55 + log.z * 0.55).toFixed(3))] as [number, number, number],
    workPos: [-5.35, Number((-0.38 + log.y).toFixed(3)), Number((0.55 + log.z).toFixed(3))] as [number, number, number],
    action: 'hammer' as WorkerAction,
    pose: log.row < 2 ? ('kneel' as DynamicWorkerPose) : ('stand' as DynamicWorkerPose),
    carry: 'timber' as CarriedMaterialType,
    label: `Stabler kløyvd bjørkeved #${li + 1}/22 for hånd`,
    doneBadge: li === 21 ? '+22 Bjørkekubber ✓' : li % 6 === 5 ? `+${li + 1} Kubber ✓` : undefined,
  }));

  return [
    ...buildSeries(0.0, 0.05, [
      { standPos: [-2.48, -0.02, 5.15], workPos: [-2.02, 0.25, 5.15], action: 'drill', pose: 'kneel', carry: 'timber', label: 'Bolter 70×70 baldakinstolpe V i varmforzinket søylesko', doneBadge: '+1 Søyle V ✓' },
      { standPos: [0.08, -0.02, 5.15], workPos: [-0.38, 0.25, 5.15], action: 'drill', pose: 'kneel', carry: 'timber', label: 'Bolter 70×70 baldakinstolpe H i varmforzinket søylesko', doneBadge: '+1 Søyle H ✓' },
    ]),
    ...buildSeries(0.05, 0.07, [
      { standPos: [-2.95, -0.86, 7.55], workPos: [-2.95, -0.24, 8.1], action: 'hammer', pose: 'stand', carry: 'timber', label: 'Slår ned impregnert postkassestolpe ved innkjørsel', doneBadge: '+1 Stolpe ✓' },
      { standPos: [-2.95, -0.86, 7.55], workPos: [-2.95, 0.42, 8.16], action: 'drill', pose: 'stand', carry: 'board', label: 'Skrur antrasitt postkasse på stolpen', doneBadge: '+1 Postkasse ✓' },
    ]),
    ...buildSeries(0.07, 0.22, shelterPieces),
    ...buildSeries(0.22, 0.3, rackPieces),
    ...buildSeries(0.3, 0.44, birchLogStops),
    ...buildSeries(0.44, 0.52, [
      { standPos: [-5.55, -0.38, -0.96], workPos: [-4.915, 1.5, -0.96], action: 'drill', pose: 'stand', carry: 'bolt', label: 'Bolter utfellbar brannstige ved rømningsvindu vest', doneBadge: '+1 Brannstige V ✓' },
    ]),
    ...buildSeries(0.52, 1.0, [
      { standPos: [-5.55, -0.38, -0.96], workPos: [-4.915, 1.45, -0.96], action: 'inspect', pose: 'stand', carry: 'none', label: 'Funksjonstester utfellbar brannstige ved vestgavl (§ 11-13)' },
      { standPos: [-5.92, -0.38, 0.55], workPos: [-5.35, 0.55, 0.55], action: 'measure', pose: 'stand', carry: 'none', label: 'Kontrollerer luftespalte & takfall på vedstativ vest' },
      { standPos: [-4.95, -0.86, 6.95], workPos: [-4.95, 0.1, 7.55], action: 'inspect', pose: 'stand', carry: 'none', label: 'Kontrollerer innfesting på spilet søppelskur & dunker' },
      { standPos: [-3.85, -0.45, 5.15], workPos: [-3.1, 1.2, 3.95], action: 'inspect', pose: 'stand', carry: 'none', label: 'Sluttkontrollerer utvendige beslag & vinduspakninger', doneBadge: '+1 Utomhus OK ✓' },
    ]),
  ];
}

/**
 * Returns the raw chronological [0..1] piece-by-piece woodwork choreography track
 * for Steps 12, 14, 15, and 16 (`workerBuildTracks.ts` runs `fillMaterialDeliveryStack` on it).
 */
export function getInteriorStepTrack(
  step: 12 | 14 | 15 | 16,
  workerIdx: number
): PieceChoreographySegment[] {
  switch (step) {
    case 12:
      return buildStep12Track(workerIdx);
    case 14:
      return buildStep14Track(workerIdx);
    case 15:
      return buildStep15Track(workerIdx);
    case 16:
      return buildStep16Track(workerIdx);
  }
}
