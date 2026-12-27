export type PhaseId = 1 | 2 | 3 | 4 | 5;

export type MacroDetailId =
  | 'bolt_joint'
  | 'wall_section'
  | 'roof_truss'
  | 'wetroom_drain'
  | 'window_seal'
  | 'floor_junction'
  | 'chimney_roof'
  | 'manifold_cabinet';

export type ClimateZoneId = 'ostlandet' | 'vestlandet' | 'innlandet' | 'nordnorge';

export interface ClimateZone {
  id: ClimateZoneId;
  name: string;
  regionExample: string;
  snowLoad: string;
  frostDepth: string;
  windExposure: string;
  boltSpacing: string;
  fastenerGrade: string;
  roofUnderlayment: string;
  wallInsulationRec: number;
  roofInsulationRec: number;
  epsFloorRec: number;
  note: string;
}

export interface EnergyParams {
  wallInsulationMm: number; // 150..350
  roofInsulationMm: number; // 200..450
  floorEpsMm: number; // 150..350
  windowU: number; // 0.60..1.40
  airtightness: number; // 0.30..1.50 h^-1 at 50Pa
  heatRecoveryPct: number; // 65..90 %
}

export type LayerKey =
  | 'terrain'
  | 'foundation'
  | 'fasteners'
  | 'framing'
  | 'membranes'
  | 'insulation'
  | 'envelope'
  | 'roof'
  | 'mep'
  | 'interior'
  | 'tek17Overlays';

export interface Tek17Reference {
  code: string;
  title: string;
  requirement: string;
  standard?: string;
}

export interface MaterialSpec {
  item: string;
  dimension: string;
  fastener: string;
  spacing: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  critical?: boolean;
}

export interface DetailHotspot {
  id: string;
  label: string;
  shortCode: string;
  position: [number, number, number];
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
  category: 'bolt' | 'membrane' | 'structure' | 'mep' | 'tek17';
  title: string;
  summary: string;
  specs: { label: string; value: string }[];
  tek17Code: string;
  macroLink?: MacroDetailId;
  cutawayOverride?: CutawayState;
}

export interface CutawayState {
  enabled: boolean;
  axis: 'x' | 'y' | 'z';
  value: number; // normalized 0..1
}

export interface BuildStep {
  id: number;
  phaseId: PhaseId;
  phaseName: string;
  phaseColor: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  description: string;
  estimatedDays: string;
  keyMetrics: { label: string; value: string }[];
  tek17Refs: Tek17Reference[];
  materials: MaterialSpec[];
  commonMistakes: string[];
  checklist: ChecklistItem[];
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
  hotspots: DetailHotspot[];
  recommendedMacro?: MacroDetailId;
  recommendedCutaway?: CutawayState;
}

export type LayerVisibility = Record<LayerKey, boolean>;
