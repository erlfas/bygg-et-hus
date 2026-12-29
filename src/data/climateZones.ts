import { ClimateZone, ClimateZoneId, EnergyParams } from '../types/tek17';

export const CLIMATE_ZONES: Record<ClimateZoneId, ClimateZone> = {
  ostlandet: {
    id: 'ostlandet',
    name: 'Østlandet / Lavland',
    regionExample: 'Oslo, Drammen, Fredrikstad',
    snowLoad: '3,5 kN/m²',
    frostDepth: '1,6 m',
    windExposure: 'Moderat (vb,0 = 22 m/s)',
    boltSpacing: 'cc 900 mm (≤ 150 mm hjørne)',
    fastenerGrade: 'Varmforsinket (HDG / C4)',
    roofUnderlayment: 'Forenklet diffusjonsåpent undertak',
    wallInsulationRec: 250,
    roofInsulationRec: 350,
    epsFloorRec: 250,
    note: 'Standard TEK17-tiltakspakke gir god margin. Husk frostsikringsvinge rundt grunnmurshjørner ved telefarlig leire.',
  },
  vestlandet: {
    id: 'vestlandet',
    name: 'Vestlandet / Kystklima',
    regionExample: 'Bergen, Stavanger, Ålesund',
    snowLoad: '2,5 kN/m²',
    frostDepth: '1,1 m',
    windExposure: 'Høy vind + ekstremt slagregn (26–28 m/s)',
    boltSpacing: 'cc 600 mm (forsterket vindløft!)',
    fastenerGrade: 'Syrefast A4 (kyst/saltholdig luft)',
    roofUnderlayment: 'Baneprodukt m/klebekant + 36 mm sløyfe (toveis)',
    wallInsulationRec: 250,
    roofInsulationRec: 350,
    epsFloorRec: 250,
    note: 'Høy slagregns- og vindlast: bruk syrefast A4 i utvendige beslag/bolter, ekstra stormklips på takstein og nøye utførte vannbrettbeslag med endeoppbrett!',
  },
  innlandet: {
    id: 'innlandet',
    name: 'Innlandet / Fjell',
    regionExample: 'Lillehammer, Røros, Geilo',
    snowLoad: '5,5–6,5 kN/m²',
    frostDepth: '2,0–2,2 m',
    windExposure: 'Moderat–høy (fjellstrøk)',
    boltSpacing: 'cc 750 mm',
    fastenerGrade: 'Varmforsinket (HDG)',
    roofUnderlayment: 'Forsterket undertak / rupanel + papp ved lav takvinkel',
    wallInsulationRec: 300,
    roofInsulationRec: 400,
    epsFloorRec: 300,
    note: 'Ekstrem snølast og vinterkulde krever dimensjonerte takstoler (ofte 48×223 overgurt), ekstra snøfangere, 300 mm markisolasjon og kontinuerlig dampsperre.',
  },
  nordnorge: {
    id: 'nordnorge',
    name: 'Nord-Norge / Arktisk',
    regionExample: 'Tromsø, Bodø, Alta',
    snowLoad: '5,0–6,0 kN/m²',
    frostDepth: '2,2 m',
    windExposure: 'Svært høy (kyststorm + fokksnø)',
    boltSpacing: 'cc 600 mm + forsterkede takstolbeslag',
    fastenerGrade: 'Syrefast A4 utvendig / HDG innvendig',
    roofUnderlayment: 'Tett bordtak (rupanel + underlagspapp) anbefalt',
    wallInsulationRec: 300,
    roofInsulationRec: 400,
    epsFloorRec: 300,
    note: 'Kombinasjon av fokksnø, kraftig storm og lang fyringssesong: bruk tette vindsperreløsninger, 300/400 mm isolasjon og ekstra fokus på tetting av takfot mot fyksnø.',
  },
};

export const DEFAULT_ENERGY_PARAMS: EnergyParams = {
  wallInsulationMm: 250,
  roofInsulationMm: 350,
  floorEpsMm: 250,
  windowU: 0.8,
  airtightness: 0.55,
  heatRecoveryPct: 83,
};

export interface Tek17EnergyResult {
  uWall: number;
  uRoof: number;
  uFloor: number;
  uWindow: number;
  airtightness: number;
  heatRecoveryPct: number;
  estimatedKwhPerM2: number;
  tek17MaxKwhPerM2: number; // 100 + 1600/BRA for småhus (150m² => 110.7)
  meetsTiltakspakke: boolean;
  meetsMinimum: boolean;
  meetsEnergyFrame: boolean;
  overallPass: boolean;
  energyGrade: 'A' | 'B' | 'C' | 'D';
}

// Authentic NS 3031 regional heating degree-day climate factors (Oslo = 1.00 reference)
const CLIMATE_HEAT_FACTOR: Record<ClimateZoneId, number> = {
  ostlandet: 1.0,
  vestlandet: 0.9,
  innlandet: 1.22,
  nordnorge: 1.26,
};

/**
 * Engineering approximation aligned with TEK17 § 14-2 (energiramme småhus = 100 + 1600/m² BRA),
 * § 14-3 (minimumskrav), NS 3031 climate zones and NS-EN ISO 13370 ground thermal resistance.
 */
export function calculateTek17Energy(
  p: EnergyParams,
  braM2 = 150,
  climateZoneId: ClimateZoneId = 'ostlandet'
): Tek17EnergyResult {
  // Thermal resistances (incl. wood framing thermal bridge factor ~12 % & NS-EN ISO 13370 ground resistance Rg ≈ 2.65 for B'≈4.3 m!)
  const rWall = 0.17 + (p.wallInsulationMm / 1000) / 0.039 + 0.25;
  const rRoof = 0.14 + (p.roofInsulationMm / 1000) / 0.037 + 0.18;
  const rFloor = 0.17 + (p.floorEpsMm / 1000) / 0.035 + 2.65;

  const uWall = Number((1 / rWall).toFixed(2));
  const uRoof = Number((1 / rRoof).toFixed(2));
  const uFloor = Number((1 / rFloor).toFixed(2));

  const climateFactor = CLIMATE_HEAT_FACTOR[climateZoneId] ?? 1.0;

  // Simplified NS 3031 net energy demand model scaled by Norwegian climate zone heating degree-days
  const transmissionLoss =
    (uWall * 145 + uRoof * 95 + uFloor * 75 + p.windowU * 26 + 0.05 * braM2) * 0.52 * climateFactor;
  const infiltrationLoss = p.airtightness * 14.5 * climateFactor;
  const ventilationLoss = (1 - p.heatRecoveryPct / 100) * 62 * climateFactor;
  const hotWaterAndLights = 49; // standard NS 3031 tappevann + belysning + teknisk

  const estimatedKwhPerM2 = Number(
    ((transmissionLoss / braM2) * 48 + infiltrationLoss + ventilationLoss + hotWaterAndLights).toFixed(1)
  );
  const tek17MaxKwhPerM2 = Number((100 + 1600 / braM2).toFixed(1)); // 110.7 kWh/m²

  // TEK17 § 14-3 absolute minimums (must ALWAYS be met regardless of energy frame!)
  const meetsMinimum =
    uWall <= 0.22 &&
    uRoof <= 0.18 &&
    uFloor <= 0.18 &&
    p.windowU <= 1.2 &&
    p.airtightness <= 1.5;

  // TEK17 § 14-2 (2) Energitiltakspakke
  const meetsTiltakspakke =
    uWall <= 0.18 &&
    uRoof <= 0.13 &&
    uFloor <= 0.10 &&
    p.windowU <= 0.8 &&
    p.airtightness <= 0.6 &&
    p.heatRecoveryPct >= 80;

  const meetsEnergyFrame = estimatedKwhPerM2 <= tek17MaxKwhPerM2;
  const overallPass = meetsMinimum && (meetsTiltakspakke || meetsEnergyFrame);

  let energyGrade: 'A' | 'B' | 'C' | 'D' = 'C';
  if (estimatedKwhPerM2 <= 88) energyGrade = 'A';
  else if (estimatedKwhPerM2 <= 106) energyGrade = 'B';
  else if (estimatedKwhPerM2 <= 125) energyGrade = 'C';
  else energyGrade = 'D';

  return {
    uWall,
    uRoof,
    uFloor,
    uWindow: p.windowU,
    airtightness: p.airtightness,
    heatRecoveryPct: p.heatRecoveryPct,
    estimatedKwhPerM2,
    tek17MaxKwhPerM2,
    meetsTiltakspakke,
    meetsMinimum,
    meetsEnergyFrame,
    overallPass,
    energyGrade,
  };
}
