import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MACRO_DETAILS, TEK17_STEPS } from '../src/data/tek17Steps';
import { BATHROOM_STEPS } from '../src/data/bathroomGuideSteps';
import { FLOOR_SIM_STAGES } from '../src/data/floorPourStages';
import { HOUSE_STEP_MICRO_PHASES } from '../src/data/stepMicroPhases';
import {
  CLIMATE_ZONES,
  DEFAULT_ENERGY_PARAMS,
  calculateTek17Energy,
} from '../src/data/climateZones';
import { DRAIN_X, DRAIN_Z, getFloorSlopeY } from '../src/components/three/floorSlopeMath';

describe('TEK17 & Byggforsk Curriculum, Micro-Phases & Physics Calculators', () => {
  it('maintains all 16 sequential house construction steps with valid cameras, checklists, and TEK17 references', () => {
    assert.equal(TEK17_STEPS.length, 16, 'Must have exactly 16 house construction steps');
    const seenChecklistIds = new Set<string>();
    const seenHotspotIds = new Set<string>();

    for (let i = 0; i < TEK17_STEPS.length; i++) {
      const step = TEK17_STEPS[i];
      assert.equal(step.id, i + 1, `Step index ${i} must have sequential id ${i + 1}`);
      assert.ok(step.title.trim().length > 5, `Step ${step.id} must have a descriptive title`);
      assert.ok(step.description.trim().length > 40, `Step ${step.id} must have a thorough description`);
      assert.ok(step.tek17Refs.length >= 1, `Step ${step.id} must cite at least 1 TEK17 regulation`);
      assert.ok(step.materials.length >= 2, `Step ${step.id} must list construction materials`);
      assert.ok(step.commonMistakes.length >= 2, `Step ${step.id} must document common construction mistakes`);
      assert.ok(step.checklist.length >= 3, `Step ${step.id} must provide >= 3 inspection checklist items`);
      assert.ok(
        step.checklist.some((c) => c.critical),
        `Step ${step.id} must mark at least one critical SAK10/TEK17 control item`
      );

      for (const c of step.checklist) {
        assert.ok(!seenChecklistIds.has(c.id), `Duplicate checklist ID '${c.id}' in step ${step.id}`);
        seenChecklistIds.add(c.id);
      }

      assert.equal(step.cameraPos.length, 3);
      assert.equal(step.cameraTarget.length, 3);
      assert.ok(step.cameraPos.every(Number.isFinite), `Step ${step.id} cameraPos must be finite`);
      assert.ok(step.cameraTarget.every(Number.isFinite), `Step ${step.id} cameraTarget must be finite`);

      if (step.recommendedMacro) {
        assert.ok(
          step.recommendedMacro in MACRO_DETAILS,
          `Step ${step.id} recommendedMacro '${step.recommendedMacro}' missing from MACRO_DETAILS`
        );
      }

      for (const hs of step.hotspots) {
        assert.ok(!seenHotspotIds.has(hs.id), `Duplicate hotspot ID '${hs.id}'`);
        seenHotspotIds.add(hs.id);
        assert.ok(hs.position.every(Number.isFinite));
        if (hs.macroLink) {
          assert.ok(hs.macroLink in MACRO_DETAILS, `Hotspot '${hs.id}' has invalid macroLink`);
        }
      }
    }

    // Cement wide camera framing on Steps 1–2 so the outdoor unloaded material yard (Z ≈ 6.45) is visible above HUD!
    assert.ok(TEK17_STEPS[0].cameraPos[2] >= 10.8, 'Step 1 camera should frame outdoor material yard');
    assert.ok(TEK17_STEPS[1].cameraPos[2] >= 10.8, 'Step 2 camera should frame outdoor material yard');
  });

  it('maintains all 10 Bathroom BVN steps, 12 Floor-Pour simulation stages, and Macro Details', () => {
    assert.equal(BATHROOM_STEPS.length, 10, 'Bathroom BVN mode must have 10 steps');
    BATHROOM_STEPS.forEach((b, idx) => {
      assert.equal(b.id, idx + 1);
      assert.ok(b.howToSteps.length >= 3, `Bathroom step ${b.id} must have step-by-step instructions`);
      assert.ok(b.tek17Refs.length >= 1, `Bathroom step ${b.id} must cite TEK17 / BVN`);
      assert.ok(b.cameraPos.every(Number.isFinite));
    });

    assert.equal(FLOOR_SIM_STAGES.length, 12, 'Floor-slope simulator must have 12 stages');
    FLOOR_SIM_STAGES.forEach((st, idx) => {
      assert.equal(st.id, idx + 1);
      assert.ok(st.durationSec > 0);
      assert.ok(st.instrumentReadings.length >= 2);
      assert.ok(st.cameraPos.every(Number.isFinite));
    });

    const macroKeys = Object.keys(MACRO_DETAILS);
    assert.ok(macroKeys.length >= 8, 'Must retain all >= 8 architectural macro cross-sections');
    for (const key of macroKeys) {
      const m = MACRO_DETAILS[key as keyof typeof MACRO_DETAILS];
      assert.ok(m.layers.length >= 4, `Macro detail '${key}' must document >= 4 physical layers`);
    }
  });

  it('keeps HOUSE_STEP_MICRO_PHASES contiguous and gap-free across [0.00 .. 1.00] for all 16 steps', () => {
    for (let step = 1; step <= 16; step++) {
      const phases = HOUSE_STEP_MICRO_PHASES[step];
      assert.ok(Array.isArray(phases) && phases.length >= 3, `Step ${step} must define >= 3 micro-phases`);
      assert.equal(phases[0].start, 0, `Step ${step} first micro-phase must start at 0`);
      assert.equal(phases[phases.length - 1].end, 1, `Step ${step} last micro-phase must end at 1`);
      for (let i = 0; i < phases.length; i++) {
        assert.ok(phases[i].end > phases[i].start, `Step ${step} phase ${i} must have end > start`);
        if (i > 0) {
          assert.ok(
            Math.abs(phases[i].start - phases[i - 1].end) < 1e-6,
            `Step ${step} micro-phases ${i - 1} and ${i} must be contiguous without gaps or overlaps`
          );
        }
      }
    }
  });

  it('computes TEK17 § 14-2 energy frame & § 14-3 minimum U-values accurately across Norwegian climate zones', () => {
    assert.equal(Object.keys(CLIMATE_ZONES).length, 4);

    const baseline = calculateTek17Energy(DEFAULT_ENERGY_PARAMS, 150, 'ostlandet');
    assert.equal(baseline.tek17MaxKwhPerM2, 110.7);
    assert.equal(baseline.meetsMinimum, true);
    assert.equal(baseline.meetsTiltakspakke, true);
    assert.equal(baseline.meetsEnergyFrame, true);
    assert.equal(baseline.overallPass, true);
    assert.ok(baseline.uWall <= 0.18 && baseline.uRoof <= 0.13 && baseline.uFloor <= 0.1);

    // Violating TEK17 § 14-3 minimum airtightness (> 1.5 h^-1) or window U (> 1.2) MUST fail overallPass!
    const leaky = calculateTek17Energy(
      { ...DEFAULT_ENERGY_PARAMS, airtightness: 1.8, windowU: 1.35 },
      150,
      'ostlandet'
    );
    assert.equal(leaky.meetsMinimum, false);
    assert.equal(leaky.overallPass, false);

    // Regional NS 3031 heating degree-day ordering: Vestlandet < Østlandet < Innlandet < Nord-Norge
    const eVest = calculateTek17Energy(DEFAULT_ENERGY_PARAMS, 150, 'vestlandet').estimatedKwhPerM2;
    const eOst = baseline.estimatedKwhPerM2;
    const eInnl = calculateTek17Energy(DEFAULT_ENERGY_PARAMS, 150, 'innlandet').estimatedKwhPerM2;
    const eNord = calculateTek17Energy(DEFAULT_ENERGY_PARAMS, 150, 'nordnorge').estimatedKwhPerM2;
    assert.ok(eVest < eOst && eOst < eInnl && eInnl < eNord, 'Climate zone energy demand must scale monotonically');
  });

  it('enforces TEK17 § 13-15 / BVN 1:50 shower slope, 1:100 outer bathroom slope, and motfall defect pooling', () => {
    // At drain center (-0.65, -0.65), elevation is 0 mm
    assert.equal(getFloorSlopeY(DRAIN_X, DRAIN_Z, 1, false), 0);

    // At 0.80 m from drain (shower zone boundary), 1:50 (20 mm/m) => exact +16 mm (0.016 m)
    const h80 = getFloorSlopeY(DRAIN_X + 0.8, DRAIN_Z, 1, false);
    assert.ok(Math.abs(h80 - 0.016) < 1e-6, `Expected 0.016 m at 0.80 m shower radius, got ${h80}`);

    // At door threshold corner (1.1, 1.1) => r ≈ 2.475 m => 16 mm + 1.675 * 10 mm ≈ 32.7 mm (>= 25 mm BVN requirement!)
    const hDoor = getFloorSlopeY(1.1, 1.1, 1, false);
    assert.ok(hDoor >= 0.025, `Threshold height above drain must meet >= 25 mm BVN requirement, got ${hDoor}`);

    // Defect mode (`simulateDefect = true`) creates a genuine puddle hollow at (0.25, 0.20) lower than intermediate ridge toward drain!
    const hPoolCenter = getFloorSlopeY(0.25, 0.2, 1, true);
    const hRimTowardDrain = getFloorSlopeY(-0.1, -0.1, 1, true);
    assert.ok(
      hPoolCenter < hRimTowardDrain,
      'Defect mode must create a physical motfall depression where water pools instead of draining'
    );
  });
});
