import * as THREE from 'three';

export interface SubsurfaceScatteringOptions {
  /** Subsurface internal medium scatter/transmission color (hex string or THREE.Color). */
  scatterColor?: string | THREE.Color;
  /** Pre-integrated diffuse N·L wrap width across the light-to-shadow terminator (0..0.85). Default: 0.38 */
  wrap?: number;
  /** Shadow-terminator lateral subsurface bleed & wrapped volume scatter strength (0..1.5). Default: 0.55 */
  strength?: number;
  /** Forward/backlit translucent phase-lobe transmission strength (0..1.8). Default: 0.45 */
  translucency?: number;
  /** Surface normal distortion for forward-scattered ray -(L + N * distortion) (0..1.0). Default: 0.28 */
  distortion?: number;
  /** Concentration exponent of the forward-scattered phase lobe (1.0..12.0). Default: 3.2 */
  power?: number;
  /** Multi-scattered indirect/sky-dome subsurface ambient fill (0..0.6). Default: 0.14 */
  ambientScatter?: number;
  /** Thin-silhouette / backlit foliage & ear-rim transmission bypassing front-face self-shadowing (0..1.0). Default: 0.0 */
  thinPass?: number;
}

/**
 * Physically calibrated Subsurface Scattering presets for human dermis, Nordic botany,
 * cellular/fibrous thermal insulation, translucent construction membranes, and planed softwood.
 */
export const SSS_PRESETS: Record<
  | 'skin'
  | 'coniferNeedles'
  | 'deciduousLeaves'
  | 'turfGrass'
  | 'epsFoam'
  | 'mineralWool'
  | 'polymerMembrane'
  | 'pexPipe'
  | 'softwoodTimber'
  | 'wovenTextile'
  | 'hdpePlastic'
  | 'porcelainGlaze',
  Required<Omit<SubsurfaceScatteringOptions, 'scatterColor'>> & { scatterColor: string }
> = {
  // Human dermis (faces, ears, neck): warm crimson-coral blood scatter across N·L=0 + backlit ear-rim glow
  skin: {
    scatterColor: '#e0563f',
    wrap: 0.46,
    strength: 0.72,
    translucency: 0.48,
    distortion: 0.32,
    power: 3.4,
    ambientScatter: 0.18,
    thinPass: 0.22,
  },
  // Norwegian spruce needles (Picea abies): deep emerald wrap + golden-chartreuse backlit tip glow
  coniferNeedles: {
    scatterColor: '#84cc16',
    wrap: 0.48,
    strength: 0.56,
    translucency: 0.68,
    distortion: 0.38,
    power: 2.8,
    ambientScatter: 0.16,
    thinPass: 0.38,
  },
  // Silver birch & indoor plant leaves: high chlorophyll forward translucency when backlit by the Nordic sun
  deciduousLeaves: {
    scatterColor: '#a3e635',
    wrap: 0.52,
    strength: 0.62,
    translucency: 0.85,
    distortion: 0.42,
    power: 2.5,
    ambientScatter: 0.2,
    thinPass: 0.48,
  },
  // Nordic meadow & backfill lawn blades: soft warm spring-green grazing translucency
  turfGrass: {
    scatterColor: '#84cc16',
    wrap: 0.34,
    strength: 0.4,
    translucency: 0.35,
    distortion: 0.35,
    power: 2.8,
    ambientScatter: 0.12,
    thinPass: 0.12,
  },
  // Expanded polystyrene (EPS S80/S150 markisolasjon): unmistakable milky warm-ivory closed-cell foam glow
  epsFoam: {
    scatterColor: '#fff3dc',
    wrap: 0.5,
    strength: 0.68,
    translucency: 0.58,
    distortion: 0.26,
    power: 2.4,
    ambientScatter: 0.22,
    thinPass: 0.24,
  },
  // Mineral wool / glass wool batts (Glava / Rockwool): fluffy golden-amber internal fiber scattering
  mineralWool: {
    scatterColor: '#f59e0b',
    wrap: 0.46,
    strength: 0.58,
    translucency: 0.52,
    distortion: 0.34,
    power: 2.3,
    ambientScatter: 0.18,
    thinPass: 0.2,
  },
  // Polyethylene & polypropylene sheets (0,20 mm PE-folie, 0,40 mm radonsperre, fiberduk, undertak, våtromsmembran)
  polymerMembrane: {
    scatterColor: '#bae6fd',
    wrap: 0.42,
    strength: 0.48,
    translucency: 0.64,
    distortion: 0.24,
    power: 2.6,
    ambientScatter: 0.14,
    thinPass: 0.28,
  },
  // Cross-linked polyethylene gulvvarme pipes (PEX-a red/blue) & safety stakes
  pexPipe: {
    scatterColor: '#fb7185',
    wrap: 0.44,
    strength: 0.56,
    translucency: 0.62,
    distortion: 0.28,
    power: 3.0,
    ambientScatter: 0.15,
    thinPass: 0.26,
  },
  // Freshly planed Nordic C24 spruce, pine cladding & oiled oak: subtle warm amber resinous wood-cell scatter
  softwoodTimber: {
    scatterColor: '#e07a22',
    wrap: 0.22,
    strength: 0.32,
    translucency: 0.2,
    distortion: 0.25,
    power: 3.6,
    ambientScatter: 0.08,
    thinPass: 0.06,
  },
  // Woven upholstery, wool rugs, blower-door nylon canvas & heavy workwear fabric
  wovenTextile: {
    scatterColor: '#e2e8f0',
    wrap: 0.34,
    strength: 0.42,
    translucency: 0.34,
    distortion: 0.3,
    power: 2.8,
    ambientScatter: 0.12,
    thinPass: 0.14,
  },
  // Molded HDPE safety helmets & polymer housings
  hdpePlastic: {
    scatterColor: '#fef3c7',
    wrap: 0.32,
    strength: 0.4,
    translucency: 0.38,
    distortion: 0.22,
    power: 3.5,
    ambientScatter: 0.1,
    thinPass: 0.16,
  },
  // Glazed ceramic / porcelain bathroom tiles & mosaic: subtle creamy biscuit depth
  porcelainGlaze: {
    scatterColor: '#f1f5f9',
    wrap: 0.18,
    strength: 0.26,
    translucency: 0.16,
    distortion: 0.2,
    power: 4.0,
    ambientScatter: 0.07,
    thinPass: 0.04,
  },
};

const SSS_PROGRAM_CACHE_KEY = 'tek17-sss-v1';

const GLSL_SSS_PARS = /* glsl */ `
uniform vec3 uTek17SssColor;
uniform float uTek17SssWrap;
uniform float uTek17SssStrength;
uniform float uTek17SssTranslucency;
uniform float uTek17SssDistortion;
uniform float uTek17SssPower;
uniform float uTek17SssAmbient;
uniform float uTek17SssThinPass;
`;

const GLSL_SSS_RE_FUNCTIONS = /* glsl */ `
void RE_Direct_Tek17SSS(
  const in IncidentLight directLight,
  const in vec3 geometryPosition,
  const in vec3 geometryNormal,
  const in vec3 geometryViewDir,
  const in vec3 geometryClearcoatNormal,
  const in PhysicalMaterial material,
  inout ReflectedLight reflectedLight
) {
  // 1. Standard Three.js physical direct lighting (GGX multi-scatter specular + clearcoat + sheen + Lambert)
  RE_Direct_Physical(
    directLight,
    geometryPosition,
    geometryNormal,
    geometryViewDir,
    geometryClearcoatNormal,
    material,
    reflectedLight
  );

  // 2. Pre-integrated subsurface wrap & N·L=0 shadow-terminator lateral bleed (Penner / Frostbite)
  float rawNL = dot( geometryNormal, directLight.direction );
  float clampedNL = saturate( rawNL );
  float w = uTek17SssWrap;
  float wrapNL = saturate( ( rawNL + w ) / ( ( 1.0 + w ) * ( 1.0 + w ) ) );
  float wrapExcess = max( wrapNL - clampedNL / ( 1.0 + w ), 0.0 );
  float terminatorBell = exp( -abs( rawNL + 0.06 ) * 4.5 ) * smoothstep( -0.75, 0.34, rawNL );

  vec3 sssBodyTint = mix(
    material.diffuseColor * uTek17SssColor,
    material.diffuseColor * 0.45 + uTek17SssColor * 0.55,
    0.52
  );
  reflectedLight.directDiffuse +=
    directLight.color *
    BRDF_Lambert( sssBodyTint ) *
    ( wrapExcess * 1.4 + terminatorBell * 0.32 ) *
    uTek17SssStrength;

  // 3. Forward/backlit distorted phase-lobe translucency (Barré-Brisebois & Bouchard)
  if ( uTek17SssTranslucency > 0.001 ) {
    vec3 transDir = normalize( directLight.direction + geometryNormal * uTek17SssDistortion );
    float backVoL = saturate( dot( geometryViewDir, -transDir ) );
    float forwardPhase = pow( backVoL, uTek17SssPower );
    float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
    float rimThinness = 0.34 + 0.66 * pow( 1.0 - dotNV, 1.5 );
    vec3 transTint = mix( uTek17SssColor, material.diffuseColor * uTek17SssColor * 1.35, 0.5 );

    reflectedLight.directDiffuse +=
      directLight.color *
      transTint *
      RECIPROCAL_PI *
      ( forwardPhase * 0.84 + 0.16 * ( 1.0 - clampedNL ) ) *
      rimThinness *
      uTek17SssTranslucency;
  }
}

void RE_IndirectDiffuse_Tek17SSS(
  const in vec3 irradiance,
  const in vec3 geometryPosition,
  const in vec3 geometryNormal,
  const in vec3 geometryViewDir,
  const in vec3 geometryClearcoatNormal,
  const in PhysicalMaterial material,
  inout ReflectedLight reflectedLight
) {
  RE_IndirectDiffuse_Physical(
    irradiance,
    geometryPosition,
    geometryNormal,
    geometryViewDir,
    geometryClearcoatNormal,
    material,
    reflectedLight
  );
  if ( uTek17SssAmbient > 0.001 ) {
    vec3 multiBounceTint = mix( uTek17SssColor * material.diffuseColor, uTek17SssColor * 0.65, 0.35 );
    reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( multiBounceTint ) * uTek17SssAmbient;
  }
}

#undef RE_Direct
#define RE_Direct RE_Direct_Tek17SSS
#undef RE_IndirectDiffuse
#define RE_IndirectDiffuse RE_IndirectDiffuse_Tek17SSS
`;

const GLSL_SSS_THIN_BACKLIGHT = /* glsl */ `
#if ( NUM_DIR_LIGHTS > 0 )
if ( uTek17SssThinPass > 0.001 ) {
  vec3 tek17SunDir = directionalLights[ 0 ].direction;
  vec3 tek17SunCol = directionalLights[ 0 ].color;
  vec3 tek17BackDir = normalize( tek17SunDir + geometryNormal * uTek17SssDistortion );
  float tek17VoL = saturate( dot( geometryViewDir, -tek17BackDir ) );
  float tek17Phase = pow( tek17VoL, uTek17SssPower );
  float tek17Rim = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 1.75 );
  float tek17ThinAmt = ( tek17Phase * 0.68 + tek17Phase * tek17Rim * 0.88 + tek17Rim * 0.14 ) * uTek17SssThinPass;
  vec3 tek17ThinTint = mix( uTek17SssColor, material.diffuseColor * uTek17SssColor * 1.4, 0.5 );
  reflectedLight.directDiffuse += tek17SunCol * tek17ThinTint * RECIPROCAL_PI * tek17ThinAmt;
}
#endif
`;

export interface SssUniformMap {
  uTek17SssColor: THREE.IUniform<THREE.Color>;
  uTek17SssWrap: THREE.IUniform<number>;
  uTek17SssStrength: THREE.IUniform<number>;
  uTek17SssTranslucency: THREE.IUniform<number>;
  uTek17SssDistortion: THREE.IUniform<number>;
  uTek17SssPower: THREE.IUniform<number>;
  uTek17SssAmbient: THREE.IUniform<number>;
  uTek17SssThinPass: THREE.IUniform<number>;
}

/**
 * Patches a Three.js `ShaderLib.standard` shader object in-place with physically inspired
 * Subsurface Scattering (`RE_Direct_Tek17SSS` + `RE_IndirectDiffuse_Tek17SSS` + thin backlit rim transmission).
 * Exported separately so unit tests can inspect the compiled GLSL directly in Node.js.
 */
export function patchStandardShaderWithSubsurfaceScattering(
  shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string },
  uniforms: SssUniformMap
): void {
  Object.assign(shader.uniforms, uniforms);

  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${GLSL_SSS_PARS}`)
    .replace(
      '#include <lights_physical_pars_fragment>',
      `#include <lights_physical_pars_fragment>\n${GLSL_SSS_RE_FUNCTIONS}`
    )
    .replace(
      '#include <lights_fragment_begin>',
      `#include <lights_fragment_begin>\n${GLSL_SSS_THIN_BACKLIGHT}`
    );
}

/**
 * Attaches real-time physically inspired Subsurface Scattering & Translucency to any
 * `THREE.MeshStandardMaterial`. Chains seamlessly with `applyWorldProceduralNoise` (in either order!)
 * and shares compiled WebGL shader programs via `customProgramCacheKey`.
 */
export function applySubsurfaceScattering<T extends THREE.MeshStandardMaterial>(
  material: T,
  options: SubsurfaceScatteringOptions = {}
): T {
  // Guard against double-application on an already SSS-enabled material
  if (material.userData?.subsurfaceScattering) {
    return material;
  }

  const {
    scatterColor = '#fff1dc',
    wrap = 0.38,
    strength = 0.55,
    translucency = 0.45,
    distortion = 0.28,
    power = 3.2,
    ambientScatter = 0.14,
    thinPass = 0.0,
  } = options;

  const linearColor =
    scatterColor instanceof THREE.Color ? scatterColor.clone() : new THREE.Color(scatterColor);

  const uniforms: SssUniformMap = {
    uTek17SssColor: { value: linearColor },
    uTek17SssWrap: { value: wrap },
    uTek17SssStrength: { value: strength },
    uTek17SssTranslucency: { value: translucency },
    uTek17SssDistortion: { value: distortion },
    uTek17SssPower: { value: power },
    uTek17SssAmbient: { value: ambientScatter },
    uTek17SssThinPass: { value: thinPass },
  };

  material.userData.subsurfaceScattering = {
    scatterColor: `#${linearColor.getHexString()}`,
    wrap,
    strength,
    translucency,
    distortion,
    power,
    ambientScatter,
    thinPass,
  };

  const defaultCacheKey = THREE.Material.prototype.customProgramCacheKey;
  const prevCacheKey =
    material.customProgramCacheKey && material.customProgramCacheKey !== defaultCacheKey
      ? material.customProgramCacheKey.bind(material)
      : null;

  const defaultOnBeforeCompile = THREE.Material.prototype.onBeforeCompile;
  const prevOnBeforeCompile =
    material.onBeforeCompile && material.onBeforeCompile !== defaultOnBeforeCompile
      ? material.onBeforeCompile.bind(material)
      : null;

  material.customProgramCacheKey = () => {
    const base = prevCacheKey ? prevCacheKey() : '';
    return base ? `${base}|${SSS_PROGRAM_CACHE_KEY}` : SSS_PROGRAM_CACHE_KEY;
  };

  material.onBeforeCompile = (shader, renderer) => {
    if (prevOnBeforeCompile) {
      prevOnBeforeCompile(shader, renderer);
    }
    patchStandardShaderWithSubsurfaceScattering(shader, uniforms);
  };

  material.needsUpdate = true;
  return material;
}
