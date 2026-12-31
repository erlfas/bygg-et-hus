import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { createNordicSkyMaterial } from '../src/components/three/NordicAtmosphericSky';
import {
  applyPondUnderwaterCaustics,
  createPondWaterMaterial,
} from '../src/components/three/NordicGardenPond3D';
import { createGpuInsectMaterial } from '../src/components/three/GpuInsects3D';
import { createSoftKneeHighPassMaterial } from '../src/components/three/EmissiveBloomPostProcessing';
import { createDepthOfFieldBokehMaterial } from '../src/components/three/DepthOfFieldPass';
import { createInstancedGrassMaterial } from '../src/components/three/InstancedGrass3D';
import { applyWorldProceduralNoise } from '../src/components/three/proceduralNoise';
import { SSS_PRESETS, applySubsurfaceScattering } from '../src/components/three/subsurfaceScattering';
import {
  VERTEX_WIND_PRESETS,
  applyVertexWind,
  getVertexWindDepthMaterial,
} from '../src/components/three/vertexWind';
import { createWetPourConcreteMaterial } from '../src/components/three/concretePourPhysics';

const ROOT = process.cwd();

/**
 * Strips C/GLSL single-line and multi-line comments so brace/parenthesis/declaration scanning
 * is never fooled by comment text.
 */
function stripGlslComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

/**
 * Resolves C/GLSL `#if` / `#ifdef` / `#ifndef` / `#elif` / `#else` / `#endif` conditional blocks
 * by keeping the primary branch of each directive so Three.js `ShaderChunk` idioms like
 * `#ifdef X \n if (a) { \n #else \n if (b) { \n #endif \n }` remain strictly brace-balanced!
 */
function pruneAlternatePreprocessorBranches(src: string): string {
  const lines = src.split('\n');
  const stack: { active: boolean; parentActive: boolean; tookBranch: boolean }[] = [];
  const out: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    const curActive = stack.length === 0 ? true : stack[stack.length - 1].active;

    if (/^#(?:ifdef|ifndef|if)\b/.test(trimmed)) {
      stack.push({ active: curActive, parentActive: curActive, tookBranch: true });
    } else if (/^#(?:elif|else)\b/.test(trimmed)) {
      if (stack.length > 0) {
        const top = stack[stack.length - 1];
        top.active = top.parentActive && !top.tookBranch;
        top.tookBranch = true;
      }
    } else if (/^#endif\b/.test(trimmed)) {
      stack.pop();
    } else if (curActive) {
      out.push(line);
    }
  }
  return out.join('\n');
}

/**
 * Validates that every `#include <chunk>` in `glsl` exists in `THREE.ShaderChunk`, expands them,
 * checks zero `NaN`/`undefined` template-literal leaks, verifies balanced `{}`, `()`, `[]` delimiters
 * both before and after `ShaderChunk` expansion, and checks zero duplicate custom `uniform`/`varying` declarations!
 */
function assertValidAndBalancedGlsl(label: string, glsl: string): void {
  assert.ok(glsl && glsl.trim().length > 40, `${label}: GLSL source is unexpectedly empty`);
  assert.ok(!glsl.includes('undefined'), `${label}: GLSL contains leaked 'undefined' interpolation`);
  assert.ok(!/\bNaN\b/.test(glsl), `${label}: GLSL contains leaked 'NaN' interpolation`);
  assert.ok(!glsl.includes('[object Object]'), `${label}: GLSL contains '[object Object]' interpolation`);
  assert.ok(/void\s+main\s*\(/.test(glsl), `${label}: GLSL is missing void main()`);

  const checkDelimiters = (code: string, phase: string) => {
    let braces = 0;
    let parens = 0;
    let brackets = 0;
    for (let i = 0; i < code.length; i++) {
      const ch = code[i];
      if (ch === '{') braces++;
      else if (ch === '}') braces--;
      else if (ch === '(') parens++;
      else if (ch === ')') parens--;
      else if (ch === '[') brackets++;
      else if (ch === ']') brackets--;

      assert.ok(braces >= 0, `${label} (${phase}): unmatched closing '}'`);
      assert.ok(parens >= 0, `${label} (${phase}): unmatched closing ')'`);
      assert.ok(brackets >= 0, `${label} (${phase}): unmatched closing ']'`);
    }
    assert.equal(braces, 0, `${label} (${phase}): unbalanced '{' / '}' count (${braces})`);
    assert.equal(parens, 0, `${label} (${phase}): unbalanced '(' / ')' count (${parens})`);
    assert.equal(brackets, 0, `${label} (${phase}): unbalanced '[' / ']' count (${brackets})`);
  };

  // 1. Check our unexpanded shader / patched top-level source directly
  checkDelimiters(pruneAlternatePreprocessorBranches(stripGlslComments(glsl)), 'top-level');

  // 2. Verify every #include <chunk> exists in Three.js r169 ShaderChunk and expand recursively
  const expandIncludes = (code: string, depth = 0): string => {
    if (depth > 8) return code;
    return code.replace(/^[ \t]*#include\s*<([\w\d_]+)>/gm, (_m, chunkName: string) => {
      const chunk = (THREE.ShaderChunk as Record<string, string | undefined>)[chunkName];
      assert.ok(
        typeof chunk === 'string',
        `${label}: references missing THREE.ShaderChunk['${chunkName}']`
      );
      return expandIncludes(chunk, depth + 1);
    });
  };

  const expanded = pruneAlternatePreprocessorBranches(stripGlslComments(expandIncludes(glsl)));
  checkDelimiters(expanded, 'expanded-ShaderChunk');

  // 3. Check our custom tek17/uTek17/vTek17 uniform & varying declarations for accidental duplicate injections
  const customDeclRegex = /^\s*(uniform|varying)\s+\w+\s+((?:uTek17|vTek17|vPond|vGrass|vHeading|uReflection)\w*)\s*;/gm;
  const seenDecls = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = customDeclRegex.exec(expanded)) !== null) {
    const key = `${match[1]}:${match[2]}`;
    assert.ok(!seenDecls.has(key), `${label}: duplicate GLSL declaration '${match[0].trim()}'`);
    seenDecls.add(key);
  }
}

function compilePatchedStandardMaterial(mat: THREE.Material) {
  const shader = {
    uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms),
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
  };
  mat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
  return shader;
}

function compilePatchedDepthMaterial(mat: THREE.Material) {
  const shader = {
    uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.depth.uniforms),
    vertexShader: THREE.ShaderLib.depth.vertexShader,
    fragmentShader: THREE.ShaderLib.depth.fragmentShader,
  };
  mat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
  return shader;
}

describe('Master Graphics Pipeline Integration, Static GLSL Validation & Living-Documentation Guards', () => {
  it('statically validates GLSL syntax, ShaderChunk includes, balanced braces & zero duplicate declarations across all 18 shaders', () => {
    // 1. Custom standalone ShaderMaterials
    const skyDay = createNordicSkyMaterial(true);
    const skyNight = createNordicSkyMaterial(false);
    const pondWater = createPondWaterMaterial(true);
    const gpuInsects = createGpuInsectMaterial(true);
    const bloomHighPass = createSoftKneeHighPassMaterial();
    const dofBokeh = createDepthOfFieldBokehMaterial();

    const standaloneMaterials: [string, THREE.ShaderMaterial][] = [
      ['NordicSky(Day)', skyDay],
      ['NordicSky(Twilight)', skyNight],
      ['PondGerstnerPlanarWater', pondWater],
      ['GpuInsectParticles', gpuInsects],
      ['EmissiveBloomSoftKneeHighPass', bloomHighPass],
      ['DepthOfFieldVogelBokeh', dofBokeh],
    ];

    for (const [name, mat] of standaloneMaterials) {
      assertValidAndBalancedGlsl(`${name}.vertexShader`, mat.vertexShader);
      assertValidAndBalancedGlsl(`${name}.fragmentShader`, mat.fragmentShader);
      mat.dispose();
    }

    // Post-processing intermediate passes must NEVER double-apply tonemapping or colorspace transfer
    assert.ok(!bloomHighPass.fragmentShader.includes('tonemapping_fragment'));
    assert.ok(!bloomHighPass.fragmentShader.includes('colorspace_fragment'));
    assert.ok(!dofBokeh.fragmentShader.includes('tonemapping_fragment'));
    assert.ok(!dofBokeh.fragmentShader.includes('colorspace_fragment'));

    // 2. Composed onBeforeCompile PBR & shadow depth shaders
    const { material: grassMat } = createInstancedGrassMaterial(0.088);
    const grassCompiled = compilePatchedStandardMaterial(grassMat);
    assertValidAndBalancedGlsl('InstancedGrass.vertex', grassCompiled.vertexShader);
    assertValidAndBalancedGlsl('InstancedGrass.fragment', grassCompiled.fragmentShader);
    grassMat.dispose();

    const tripleBotanical = applyVertexWind(
      applySubsurfaceScattering(
        applyWorldProceduralNoise(new THREE.MeshStandardMaterial(), { scale: 1.3, seed: 301.4 }),
        SSS_PRESETS.coniferNeedles
      ),
      VERTEX_WIND_PRESETS.spruceNeedles
    );
    const tripleCompiled = compilePatchedStandardMaterial(tripleBotanical);
    assertValidAndBalancedGlsl('TripleBotanical(Noise+SSS+Wind).vertex', tripleCompiled.vertexShader);
    assertValidAndBalancedGlsl('TripleBotanical(Noise+SSS+Wind).fragment', tripleCompiled.fragmentShader);

    const windDepth = getVertexWindDepthMaterial(tripleBotanical);
    assert.ok(windDepth, 'Expected synced MeshDepthMaterial for vertex-wind botanical mesh');
    const windDepthCompiled = compilePatchedDepthMaterial(windDepth);
    assertValidAndBalancedGlsl('VertexWindDepth.vertex', windDepthCompiled.vertexShader);
    assertValidAndBalancedGlsl('VertexWindDepth.fragment', windDepthCompiled.fragmentShader);
    windDepth.dispose();
    tripleBotanical.dispose();

    const pondBasinMat = applyPondUnderwaterCaustics(
      applyWorldProceduralNoise(new THREE.MeshStandardMaterial({ vertexColors: true }), {
        scale: 1.4,
        seed: 401.7,
      })
    );
    const basinCompiled = compilePatchedStandardMaterial(pondBasinMat);
    assertValidAndBalancedGlsl('PondBasin(Noise+Caustics).vertex', basinCompiled.vertexShader);
    assertValidAndBalancedGlsl('PondBasin(Noise+Caustics).fragment', basinCompiled.fragmentShader);
    pondBasinMat.dispose();

    const wetConcreteMat = createWetPourConcreteMaterial(
      applyWorldProceduralNoise(new THREE.MeshStandardMaterial({ roughness: 0.88 }), {
        scale: 0.68,
        seed: 31.7,
      })
    );
    const wetConcreteCompiled = compilePatchedStandardMaterial(wetConcreteMat);
    assertValidAndBalancedGlsl('WetPourConcrete(Noise+Wetness).vertex', wetConcreteCompiled.vertexShader);
    assertValidAndBalancedGlsl('WetPourConcrete(Noise+Wetness).fragment', wetConcreteCompiled.fragmentShader);
    wetConcreteMat.dispose();
  });

  it('enforces exact linear-HDR post-processing pass order: MSAA Depth Capture -> Soft-Knee Bloom -> Bokeh DoF -> ACES Output', () => {
    const postSrc = fs.readFileSync(
      path.join(ROOT, 'src', 'components', 'three', 'EmissiveBloomPostProcessing.tsx'),
      'utf-8'
    );

    // Must isolate 4x MSAA + hardware FloatType DepthTexture capture from single-sample post ping-pong buffers
    assert.ok(postSrc.includes('new THREE.DepthTexture(width, height, THREE.FloatType)'));
    assert.ok(postSrc.includes('msaaSceneTarget.resolveDepthBuffer = true'));
    assert.ok(postSrc.includes('samples: 0'), '2D post-processing ping-pong targets must remain samples: 0');

    const idxCapture = postSrc.indexOf('composer.addPass(sceneCapturePass)');
    const idxBloom = postSrc.indexOf('composer.addPass(bloomPass)');
    const idxDof = postSrc.indexOf('composer.addPass(dofPass)');
    const idxOutput = postSrc.indexOf('composer.addPass(outputPass)');

    assert.ok(idxCapture > 0 && idxBloom > 0 && idxDof > 0 && idxOutput > 0, 'All 4 HDR passes must be added to EffectComposer');
    assert.ok(
      idxCapture < idxBloom && idxBloom < idxDof && idxDof < idxOutput,
      `Invalid HDR pass order: capture(${idxCapture}) -> bloom(${idxBloom}) -> dof(${idxDof}) -> output(${idxOutput})`
    );
    assert.ok(postSrc.includes('}, 1);'), 'Post-processing useFrame must run at priority 1 after all scene & reflection hooks');
  });

  it('guards end-to-end scene-tree mounting across SceneCanvas, NordicSiteEnvironment, Pond, Insects, SSS & Keyboard Walking', () => {
    const sceneCanvasSrc = fs.readFileSync(path.join(ROOT, 'src', 'components', 'three', 'SceneCanvas.tsx'), 'utf-8');
    for (const token of [
      '<VertexWindClockDriver />',
      '<EmissiveBloomPostProcessing',
      '<NordicAtmosphericSky',
      '<NordicEnvironmentSkyBake',
      '<NordicSiteEnvironment',
      'enableKeyboardWalk',
      'stepKeyboardWalkCamera',
      'getNordicWalkSurfaceY',
      'Math.PI * 0.82',
      'THREE.ACESFilmicToneMapping',
    ]) {
      assert.ok(sceneCanvasSrc.includes(token), `SceneCanvas.tsx must retain '${token}'`);
    }

    const siteEnvSrc = fs.readFileSync(
      path.join(ROOT, 'src', 'components', 'three', 'NordicSiteEnvironment.tsx'),
      'utf-8'
    );
    for (const token of [
      'createNordicMeadowGeometry',
      'minPm1 >= 1.055',
      '<NordicGardenPond3D',
      '<NordicMeadowInstancedGrass',
      '<GpuInsects3D',
    ]) {
      assert.ok(siteEnvSrc.includes(token), `NordicSiteEnvironment.tsx must retain '${token}'`);
    }

    const pondSrc = fs.readFileSync(path.join(ROOT, 'src', 'components', 'three', 'NordicGardenPond3D.tsx'), 'utf-8');
    for (const token of [
      'computePlanarReflectionMatrices',
      'THREE.WebGLRenderTarget(512, 512',
      'THREE.HalfFloatType',
      'nordic-atmospheric-sky-dome',
      'gl.shadowMap.autoUpdate = false',
      'SHORELINE_LANTERNS',
      'material={POND_MATS.shoreCobble}',
      'material={POND_MATS.submergedStone}',
    ]) {
      assert.ok(pondSrc.includes(token), `NordicGardenPond3D.tsx must retain '${token}'`);
    }
    // Never allow applyPondUnderwaterCaustics back onto 3D stones (user-reported artifact guard!)
    assert.ok(
      !pondSrc.includes('wetCobble: applyPondUnderwaterCaustics') &&
        !pondSrc.includes('shoreCobble: applyPondUnderwaterCaustics') &&
        !pondSrc.includes('submergedStone: applyPondUnderwaterCaustics'),
      '3D shoreline & submerged stones must NEVER have applyPondUnderwaterCaustics applied to them'
    );

    // Guard Subsurface Scattering & Normal Mapping across secondary scenes too
    for (const relFile of [
      'src/components/three/GlbWorkerModel.tsx',
      'src/components/three/ConstructionWorker3D.tsx',
      'src/components/three/BathroomGuideScene.tsx',
      'src/components/three/FloorPourSimulatorScene.tsx',
      'src/components/three/SiteProps3D.tsx',
      'src/components/three/InstancedGrass3D.tsx',
    ]) {
      const src = fs.readFileSync(path.join(ROOT, relFile), 'utf-8');
      assert.ok(src.includes('applySubsurfaceScattering'), `${relFile} must retain Subsurface Scattering`);
    }

    const macroSrc = fs.readFileSync(path.join(ROOT, 'src', 'components', 'three', 'MacroDetailScene.tsx'), 'utf-8');
    assert.ok(macroSrc.includes('normalMap') && !macroSrc.includes('bumpMap:'), 'MacroDetailScene.tsx must retain tangent-space normalMap');

    // Guard Pond Camera Preset button & Arrow-Key walking reservation in App.tsx / ViewportControls.tsx
    const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'App.tsx'), 'utf-8');
    const controlsSrc = fs.readFileSync(
      path.join(ROOT, 'src', 'components', 'ui', 'ViewportControls.tsx'),
      'utf-8'
    );
    assert.ok(appSrc.includes('NORDIC_POND_CAMERA_PRESET') && appSrc.includes('handleFocusPond'));
    assert.ok(
      !appSrc.includes("if (e.key === 'ArrowRight') handleSelectStep"),
      'Bare ArrowLeft/ArrowRight in House Mode must remain reserved for 3D scenery walking (require Alt+Arrow for step jump)'
    );
    assert.ok(controlsSrc.includes('onFocusPond') && controlsSrc.includes('Dam'));
  });

  it('prevents documentation drift: verifies all techniques, cited file paths, and 100% of test suites are documented', () => {
    const readmePath = path.join(ROOT, 'README.md');
    const techDocPath = path.join(ROOT, 'docs', 'GRAPHICS_AND_SIMULATION_TECHNIQUES.md');
    assert.ok(fs.existsSync(readmePath), 'README.md must exist');
    assert.ok(fs.existsSync(techDocPath), 'docs/GRAPHICS_AND_SIMULATION_TECHNIQUES.md must exist');

    const readme = fs.readFileSync(readmePath, 'utf-8');
    const techDoc = fs.readFileSync(techDocPath, 'utf-8');

    assert.ok(
      readme.includes('docs/GRAPHICS_AND_SIMULATION_TECHNIQUES.md'),
      'README.md must cross-link to docs/GRAPHICS_AND_SIMULATION_TECHNIQUES.md'
    );

    // Every core graphics & simulation technique must remain documented
    const requiredDocTopics = [
      '4096×4096',
      'Tangent-Space Normal Mapping',
      'Scharr',
      'Procedural Noise',
      'periodicWorley2D',
      'Rayleigh',
      'Beer-Lambert',
      'Subsurface Scattering',
      '75,000',
      'InstancedMesh',
      'SHARED_WIND_UNIFORMS',
      'Gerstner',
      'Snell',
      'Lengyel',
      'Planar Mirror Reflections',
      'GpuInsects3D',
      'gl_PointCoord',
      'Soft-Knee',
      'Emissive Bloom',
      'Vogel-Disk',
      'Depth of Field',
      'workerNavigation',
      'keyboardWalkNavigation',
      'Do-Not-Break',
    ];
    for (const topic of requiredDocTopics) {
      assert.ok(
        techDoc.includes(topic),
        `docs/GRAPHICS_AND_SIMULATION_TECHNIQUES.md is missing documentation for '${topic}'`
      );
    }

    // Every concrete repository path cited in backticks inside docs/GRAPHICS_AND_SIMULATION_TECHNIQUES.md must exist on disk!
    const citedPathRegex = /`((?:src|scripts|public|tests)\/[^`*\s]+)`/g;
    let m: RegExpExecArray | null;
    let checkedPaths = 0;
    while ((m = citedPathRegex.exec(techDoc)) !== null) {
      const rel = m[1];
      const abs = path.join(ROOT, rel);
      assert.ok(
        fs.existsSync(abs),
        `Stale file path '${rel}' cited in docs/GRAPHICS_AND_SIMULATION_TECHNIQUES.md does not exist on disk`
      );
      checkedPaths++;
    }
    assert.ok(checkedPaths >= 25, `Expected >= 25 verified source/test paths in docs, checked ${checkedPaths}`);

    // Every *.test.ts suite in tests/ must be documented in docs/GRAPHICS_AND_SIMULATION_TECHNIQUES.md!
    const testFiles = fs
      .readdirSync(path.join(ROOT, 'tests'), { withFileTypes: true })
      .map((d) => d.name)
      .filter((f) => f.endsWith('.test.ts'))
      .sort();
    assert.ok(testFiles.length >= 16, `Expected >= 16 test suites in tests/, found ${testFiles.length}`);
    for (const tf of testFiles) {
      assert.ok(
        techDoc.includes(`tests/${tf}`),
        `Test suite 'tests/${tf}' is missing from the Verification Suite table in docs/GRAPHICS_AND_SIMULATION_TECHNIQUES.md`
      );
    }
  });
});
