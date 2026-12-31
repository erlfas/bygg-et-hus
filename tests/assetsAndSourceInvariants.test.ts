import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

interface GltfJsonHeader {
  asset?: { version?: string };
  nodes?: { name?: string }[];
  animations?: { name?: string }[];
  meshes?: { name?: string }[];
  materials?: { name?: string }[];
  skins?: { name?: string; joints?: number[] }[];
}

/**
 * Parses the binary glTF 2.0 (.glb) 12-byte header + JSON chunk0 directly from disk!
 */
function parseGlbJsonChunk(glbPath: string): GltfJsonHeader {
  assert.ok(fs.existsSync(glbPath), `Missing required 3D model file: ${glbPath}`);
  const bytes = fs.readFileSync(glbPath);
  assert.ok(bytes.byteLength > 256, `GLB file unexpectedly small: ${glbPath}`);

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = view.getUint32(0, true);
  const version = view.getUint32(4, true);
  const totalLen = view.getUint32(8, true);
  assert.equal(magic, 0x46546c67, `Invalid glTF magic header in ${glbPath}`); // 'glTF'
  assert.equal(version, 2, `Expected glTF 2.0 in ${glbPath}`);
  assert.equal(totalLen, bytes.byteLength, `Corrupted GLB byte length in ${glbPath}`);

  const jsonChunkLen = view.getUint32(12, true);
  const jsonChunkType = view.getUint32(16, true);
  assert.equal(jsonChunkType, 0x4e4f534a, `Missing JSON chunk0 in ${glbPath}`); // 'JSON'

  const jsonSlice = bytes.subarray(20, 20 + jsonChunkLen);
  const jsonText = new TextDecoder('utf-8').decode(jsonSlice);
  return JSON.parse(jsonText) as GltfJsonHeader;
}

describe('3D GLB Rigged Assets, Preferred Textures & Anti-Regression Source Guards', () => {
  it('verifies worker_rigged.glb contains all 8 skeletal animation clips (including heavy, shoulder & light carries)', () => {
    const manifestPath = path.join(ROOT, 'public', 'models', 'manifest.json');
    assert.ok(fs.existsSync(manifestPath));
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as {
      models?: Record<string, string>;
    };
    assert.equal(manifest.models?.default, 'worker_rigged.glb');

    const gltf = parseGlbJsonChunk(path.join(ROOT, 'public', 'models', 'worker_rigged.glb'));
    assert.equal(gltf.asset?.version, '2.0');
    assert.ok((gltf.skins?.length ?? 0) >= 1, 'worker_rigged.glb must contain a skeletal armature skin');

    const animNames = new Set((gltf.animations ?? []).map((a) => a.name));
    const requiredClips = [
      'Walk',
      'Work',
      'Kneel',
      'Carry',
      'CarryHeavy',
      'CarryShoulder',
      'CarryLight',
      'CarryLightBulk',
    ];
    for (const clip of requiredClips) {
      assert.ok(
        animNames.has(clip),
        `worker_rigged.glb is missing skeletal animation clip '${clip}' (found: ${[...animNames].join(', ')})`
      );
    }

    const nodeNames = new Set((gltf.nodes ?? []).map((n) => n.name));
    for (const bone of ['Pelvis', 'Spine', 'Head', 'UpperArm_L', 'UpperArm_R', 'Hand_R', 'Thigh_L', 'Thigh_R']) {
      assert.ok(nodeNames.has(bone), `worker_rigged.glb is missing rig bone '${bone}'`);
    }
  });

  it('verifies mobile_crane.glb and concrete_pump_truck.glb exist with intact IK articulable rig nodes', () => {
    const crane = parseGlbJsonChunk(path.join(ROOT, 'public', 'models', 'mobile_crane.glb'));
    const craneNodes = new Set((crane.nodes ?? []).map((n) => n.name));
    for (const part of ['CraneTurret', 'CraneBoomPivot', 'BoomStage3', 'BoomTipHead']) {
      assert.ok(craneNodes.has(part), `mobile_crane.glb missing live IK node '${part}'`);
    }

    const pump = parseGlbJsonChunk(path.join(ROOT, 'public', 'models', 'concrete_pump_truck.glb'));
    const pumpNodes = new Set((pump.nodes ?? []).map((n) => n.name));
    assert.ok(pumpNodes.has('PumpBoomTurret'), 'concrete_pump_truck.glb missing PumpBoomTurret node');

    // Verify Blender botanical tree GLBs preserve exact material names targeted by upgradeGlbBotanicalMaterial()
    const spruce = parseGlbJsonChunk(path.join(ROOT, 'public', 'models', 'nordic_spruce.glb'));
    const spruceMats = [...(spruce.materials ?? []).map((m) => m.name ?? '')];
    assert.ok(
      spruceMats.some((n) => n.includes('SpruceNeedle')),
      `nordic_spruce.glb must preserve a SpruceNeedle material for SSS + VertexWind (found: ${spruceMats.join(', ')})`
    );
    assert.ok(
      spruceMats.some((n) => n.includes('Bark')),
      `nordic_spruce.glb must preserve a Bark material for normal mapping + trunk wind (found: ${spruceMats.join(', ')})`
    );

    const birch = parseGlbJsonChunk(path.join(ROOT, 'public', 'models', 'nordic_birch.glb'));
    const birchMats = [...(birch.materials ?? []).map((m) => m.name ?? '')];
    assert.ok(
      birchMats.some((n) => n.includes('BirchLeaf')),
      `nordic_birch.glb must preserve a BirchLeaf material for SSS + VertexWind (found: ${birchMats.join(', ')})`
    );
    assert.ok(
      birchMats.some((n) => n.includes('BirchBarkWhite')),
      `nordic_birch.glb must preserve a BirchBarkWhite material for SSS + trunk wind (found: ${birchMats.join(', ')})`
    );
  });

  it('verifies 100% of photo & tangent-space normal textures referenced in materials.ts and manifest.json exist on disk', () => {
    const matSource = fs.readFileSync(
      path.join(ROOT, 'src', 'components', 'three', 'materials.ts'),
      'utf-8'
    );
    const texRegex = /['"](\/textures\/[^'"]+)['"]/g;
    const urls = new Set<string>();
    let match: RegExpExecArray | null;
    while ((match = texRegex.exec(matSource)) !== null) {
      urls.add(match[1]);
    }

    // 11 diffuse .jpg + 11 companion *_normal.png = 22 curated PBR maps!
    assert.ok(urls.size >= 22, `Expected >= 22 diffuse + normal texture maps in materials.ts, found ${urls.size}`);
    for (const url of urls) {
      const diskPath = path.join(ROOT, 'public', ...url.split('/').filter(Boolean));
      assert.ok(fs.existsSync(diskPath), `Texture referenced in materials.ts is missing on disk: ${url}`);
      const st = fs.statSync(diskPath);
      assert.ok(st.isFile() && st.size > 1024, `Texture file is empty or corrupt: ${url}`);
    }

    // Verify preferred/manifest.json tracks valid PNG normal maps for all 11 materials
    const prefManifest = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'public', 'textures', 'preferred', 'manifest.json'), 'utf-8')
    ) as { textures: { file: string; normalMap?: string }[] };
    assert.equal(prefManifest.textures.length, 11);
    for (const entry of prefManifest.textures) {
      assert.ok(entry.normalMap && entry.normalMap.endsWith('_normal.png'), `Missing normalMap on ${entry.file}`);
      const normPath = path.join(ROOT, 'public', 'textures', 'preferred', entry.normalMap);
      assert.ok(fs.existsSync(normPath), `Missing normalMap file: ${entry.normalMap}`);
      const header = fs.readFileSync(normPath).subarray(0, 4);
      // PNG magic bytes: 0x89 0x50 0x4E 0x47
      assert.equal(header[0], 0x89);
      assert.equal(header[1], 0x50);
      assert.equal(header[2], 0x4e);
      assert.equal(header[3], 0x47);
    }

    // Verify materials.ts & NordicSiteEnvironment.tsx use tangent-space normalMap + normalScale (not legacy bumpMap:)
    assert.ok(
      matSource.includes('loadTiledNormalTexture') &&
        matSource.includes('createNormalTextureFromHeightCanvas') &&
        matSource.includes('normalMap:') &&
        matSource.includes('normalScale:') &&
        !matSource.includes('bumpMap:'),
      'materials.ts must use linear tangent-space normalMap + normalScale instead of legacy bumpMap'
    );

    const envSource = fs.readFileSync(
      path.join(ROOT, 'src', 'components', 'three', 'NordicSiteEnvironment.tsx'),
      'utf-8'
    );
    assert.ok(
      envSource.includes('normalMap:') && envSource.includes('normalScale:') && !envSource.includes('bumpMap:'),
      'NordicSiteEnvironment.tsx must use tangent-space normalMap + normalScale instead of legacy bumpMap'
    );

    // Verify procedural noise maps & world-space 3D shader anti-tiling noise stay active across house & terrain
    assert.ok(
      matSource.includes('applyWorldProceduralNoise') &&
        matSource.includes('periodicWarpedFbm2D') &&
        matSource.includes('periodicWorley2D'),
      'materials.ts must retain multi-octave fBm/Worley procedural maps and world-space 3D shader noise'
    );
    assert.ok(
      envSource.includes('applyWorldProceduralNoise') &&
        envSource.includes('applySubsurfaceScattering') &&
        envSource.includes('applyVertexWind') &&
        envSource.includes('getVertexWindDepthMaterial') &&
        envSource.includes('upgradeGlbBotanicalMaterial') &&
        envSource.includes('createSculptedNoiseSphereGeometry') &&
        envSource.includes('getNordicTerrainDeltaY') &&
        envSource.includes('<NordicGardenPond3D') &&
        envSource.includes('<NordicMeadowInstancedGrass'),
      'NordicSiteEnvironment.tsx must retain procedural noise, SSS, vertex wind, Gerstner garden pond, sculpted terrain & instanced grass'
    );
    assert.ok(
      matSource.includes('applySubsurfaceScattering') && matSource.includes('SSS_PRESETS'),
      'materials.ts must retain Subsurface Scattering on EPS foam, mineral wool, membranes, PEX, timber & foliage'
    );

    const glbWorkerSrc = fs.readFileSync(
      path.join(ROOT, 'src', 'components', 'three', 'GlbWorkerModel.tsx'),
      'utf-8'
    );
    assert.ok(
      glbWorkerSrc.includes('applySubsurfaceScattering') && glbWorkerSrc.includes('SSS_PRESETS.skin'),
      'GlbWorkerModel.tsx must retain human-dermis Subsurface Scattering on SkinMat'
    );
  });

  it('guards critical Byggforsk / zero-shortcut fixes in 3D step components against accidental regression', () => {
    const foundationSrc = fs.readFileSync(
      path.join(ROOT, 'src', 'components', 'three', 'steps', 'FoundationSteps.tsx'),
      'utf-8'
    );
    assert.ok(
      foundationSrc.includes('start: 0.28, end: 0.31') && foundationSrc.includes('start: 0.31, end: 0.34'),
      'Step 2 knotteplast must remain scheduled strictly AFTER L-element ringmur (0.28..0.34)'
    );

    const framingSrc = fs.readFileSync(
      path.join(ROOT, 'src', 'components', 'three', 'steps', 'FramingSteps.tsx'),
      'utf-8'
    );
    assert.ok(
      framingSrc.includes('[-4.2, -3.6, -3.05, -2.15]'),
      'Step 5 bathroom south wall studs must stay aligned 1:1 with M9 doorway opening [-3.05 .. -2.15]'
    );

    const primitivesSrc = fs.readFileSync(
      path.join(ROOT, 'src', 'components', 'three', 'BuildSequencePrimitives.tsx'),
      'utf-8'
    );
    assert.ok(
      primitivesSrc.includes('getInstantaneousStepRateSec') && primitivesSrc.includes('* 0.44'),
      'BuildSequencePrimitives must stay locked to physics-paced step clock and 0.44 worker-arrival handoff'
    );

    // Cement 4K soft shadow pipeline & automatic 3D step shadow traversal
    const canvasSrc = fs.readFileSync(
      path.join(ROOT, 'src', 'components', 'three', 'SceneCanvas.tsx'),
      'utf-8'
    );
    assert.ok(
      canvasSrc.includes('shadows="soft"') &&
        canvasSrc.includes('shadow-mapSize-width={4096}') &&
        canvasSrc.includes('environmentIntensity=') &&
        canvasSrc.includes('<NordicAtmosphericSky') &&
        canvasSrc.includes('<NordicEnvironmentSkyBake') &&
        canvasSrc.includes('NORDIC_SUN_POSITION') &&
        canvasSrc.includes('NORDIC_HORIZON_FOG_HEX'),
      'SceneCanvas must retain 4K soft shadows, NordicAtmosphericSky dome, IBL sky cubemap bake, and unified sun/fog alignment'
    );

    const stepGroupSrc = fs.readFileSync(
      path.join(ROOT, 'src', 'components', 'three', 'StepGroup.tsx'),
      'utf-8'
    );
    assert.ok(
      stepGroupSrc.includes('applyArchitecturalShadows') &&
        stepGroupSrc.includes('obj.castShadow') &&
        stepGroupSrc.includes('obj.receiveShadow'),
      'StepGroup must automatically enforce castShadow and receiveShadow across all solid building meshes'
    );
  });
});
