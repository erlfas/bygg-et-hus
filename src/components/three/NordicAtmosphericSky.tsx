import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Exact normalized sun direction matching SceneCanvas's primary 4K shadow-casting directionalLight [-13.5, 14.5, 10.5].
 */
export const NORDIC_SUN_POSITION: readonly [number, number, number] = [-13.5, 14.5, 10.5];
export const NORDIC_HORIZON_FOG_HEX = '#cfe2f2';
export const NORDIC_TWILIGHT_FOG_HEX = '#0d1829';

export const NORDIC_SKY_VERTEX_SHADER = /* glsl */ `
varying vec3 vSkyDir;

void main() {
  vSkyDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}
`;

/**
 * Physically inspired Scandinavian atmospheric sky + multi-layer volumetric-lit cloudscape shader.
 * Outputs linear HDR radiance calibrated for Three.js ACESFilmicToneMapping (exposure ~1.04):
 * - Rayleigh + Mie atmospheric gradient (deep cobalt zenith -> Nordic cerulean -> aerial horizon mist)
 * - Henyey-Greenstein solar aureole & limb-darkened photosphere sun disc aligned 1:1 with scene shadows
 * - Curved-Earth shell perspective cloud projection (zero horizon UV blowup!)
 * - High-altitude wind-sheared ice-crystal cirrus wisps + volumetric fair-weather cumulus clouds
 *   lit via 3-step Beer-Lambert directional sun ray-marching, powder effect & silver-lining rim scatter
 * - Evening / Blue-Hour Nordic starry twilight mode when uDaylight < 0.5
 */
export const NORDIC_SKY_FRAGMENT_SHADER = /* glsl */ `
varying vec3 vSkyDir;

uniform vec3 uSunDir;
uniform float uTime;
uniform float uDaylight;
uniform vec3 uHorizonLinear;
uniform vec3 uTwilightHorizonLinear;

float skyHash21( vec2 p ) {
  vec3 p3 = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) );
  p3 += dot( p3, p3.yzx + 33.33 );
  return fract( ( p3.x + p3.y ) * p3.z );
}

float skyHash31( vec3 p ) {
  p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) );
  p += dot( p, p.yxz + 33.33 );
  return fract( ( p.x + p.y ) * p.z );
}

float skyNoise2( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  vec2 u = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );
  float a = skyHash21( i );
  float b = skyHash21( i + vec2( 1.0, 0.0 ) );
  float c = skyHash21( i + vec2( 0.0, 1.0 ) );
  float d = skyHash21( i + vec2( 1.0, 1.0 ) );
  return mix( mix( a, b, u.x ), mix( c, d, u.x ), u.y );
}

// 5-octave rotated fractional Brownian motion with billowy cumulus cauliflower tops
float cumulusFbm( vec2 p ) {
  float sum = 0.0;
  float amp = 0.52;
  const mat2 rot = mat2( 0.80, -0.60, 0.60, 0.80 );
  for ( int i = 0; i < 5; i ++ ) {
    float n = skyNoise2( p );
    // Blend classic fBm with billow (1 - |2n - 1|) for crisp rounded cauliflower cloud domes
    float billow = 1.0 - abs( n * 2.0 - 1.0 );
    sum += amp * mix( n, billow, 0.34 );
    p = rot * p * 2.04 + vec2( 13.7, 29.3 );
    amp *= 0.5;
  }
  return sum;
}

// Anisotropic domain-warped fBm for high-altitude feathery ice-crystal cirrus streaks
float cirrusDensityField( vec2 uv, float t ) {
  vec2 wind = vec2( t * 0.0032, -t * 0.0014 );
  vec2 p = uv * vec2( 0.42, 1.15 ) + wind;
  float warpA = skyNoise2( p * 0.85 + vec2( 4.2, 9.1 ) );
  float warpB = skyNoise2( p * 1.7 - vec2( 7.4, 2.8 ) );
  vec2 q = p + vec2( warpA - 0.5, warpB - 0.5 ) * 0.85;

  float streak = 0.0;
  float amp = 0.55;
  const mat2 rot = mat2( 0.866, -0.5, 0.5, 0.866 );
  for ( int i = 0; i < 4; i ++ ) {
    streak += amp * skyNoise2( q * vec2( 1.0, 2.4 ) );
    q = rot * q * 2.1 + vec2( 5.1, 11.7 );
    amp *= 0.48;
  }
  return smoothstep( 0.56, 0.86, streak );
}

// Evaluates volumetric cumulus cloud density at curved-shell UV coordinate
float cumulusDensityField( vec2 uv, float t ) {
  vec2 drift = vec2( t * 0.0085, t * 0.0032 );
  vec2 p = uv * 0.44 + drift;

  // Macro weather-map modulation creates natural open sky patches vs cloud banks
  float macroGroup = skyNoise2( p * 0.34 + vec2( 3.1, 8.7 ) );
  vec2 warp = vec2(
    skyNoise2( p * 0.9 + vec2( 1.7, 9.2 ) ) - 0.5,
    skyNoise2( p * 0.9 + vec2( 8.3, 2.8 ) ) - 0.5
  ) * 0.42;

  float base = cumulusFbm( p + warp );
  float coverage = mix( 0.38, 0.62, macroGroup );
  float d = smoothstep( coverage, coverage + 0.30, base );
  return d;
}

// Curved Earth-atmosphere shell projection: maps ray direction to finite cloud-plane coordinates
vec2 projectToCloudShell( vec3 dir, float shellRatio ) {
  float ySafe = max( dir.y, 0.0 );
  float dist = ( sqrt( ySafe * ySafe + 2.0 * shellRatio ) - ySafe ) / shellRatio;
  return dir.xz * dist;
}

float hgPhase( float cosTheta, float g ) {
  float g2 = g * g;
  return ( 1.0 - g2 ) / ( 4.0 * 3.14159265 * pow( max( 1.0 + g2 - 2.0 * g * cosTheta, 1e-4 ), 1.5 ) );
}

void main() {
  vec3 dir = normalize( vSkyDir );
  vec3 sunDir = normalize( uSunDir );
  float mu = clamp( dot( dir, sunDir ), -1.0, 1.0 );
  float elev = clamp( dir.y, 0.0, 1.0 );

  if ( uDaylight > 0.5 ) {
    // =========================================================================
    // 1. DAYLIGHT NORDIC ATMOSPHERIC RAYLEIGH + MIE SCATTERING (Linear HDR)
    // =========================================================================
    vec3 zenithCol = vec3( 0.015, 0.082, 0.335 );   // Deep stratospheric cobalt-azure
    vec3 midSkyCol = vec3( 0.062, 0.235, 0.625 );   // Crisp Scandinavian cerulean mid-sky
    vec3 lowSkyCol = vec3( 0.220, 0.455, 0.805 );   // Luminous powder-blue lower sky
    vec3 horizonCol = uHorizonLinear;               // Exact match to scene horizon fog!

    // Smooth physical optical-depth air-mass transitions from horizon to zenith
    vec3 skyCol = mix( lowSkyCol, midSkyCol, smoothstep( 0.04, 0.26, elev ) );
    skyCol = mix( skyCol, zenithCol, pow( smoothstep( 0.18, 0.95, elev ), 0.72 ) );

    // Warm Mie forward-scattered horizon band & solar aureole toward the sun azimuth
    float sunAzimuthGlow = pow( max( mu, 0.0 ), 3.0 ) * exp( -elev * 5.5 );
    vec3 warmHorizonScatter = vec3( 0.96, 0.84, 0.68 );
    vec3 horizonTarget = mix( horizonCol, warmHorizonScatter, sunAzimuthGlow * 0.42 );
    float horizonBand = exp( -elev * 13.5 );
    skyCol = mix( skyCol, horizonTarget, horizonBand );

    // Solar corona & crisp limb-darkened photosphere disc
    float coronaWide = pow( max( mu, 0.0 ), 9.0 ) * 0.11;
    float coronaTight = pow( max( mu, 0.0 ), 85.0 ) * 0.52;
    float sunDisc = smoothstep( 0.99935, 0.99982, mu ) * smoothstep( 0.0, 0.04, dir.y + 0.02 );
    skyCol += vec3( 1.0, 0.86, 0.66 ) * ( coronaWide + coronaTight );
    skyCol += vec3( 11.5, 9.8, 7.6 ) * sunDisc;

    if ( dir.y > 0.002 ) {
      // =======================================================================
      // 2. HIGH-ALTITUDE ICE-CRYSTAL CIRRUS WISPS
      // =======================================================================
      vec2 cirrusUv = projectToCloudShell( dir, 0.065 );
      float cirrus = cirrusDensityField( cirrusUv, uTime );
      float cirrusMask = smoothstep( 0.03, 0.22, elev );
      float cirrusSunBoost = 1.0 + pow( max( mu, 0.0 ), 5.0 ) * 0.65;
      vec3 cirrusCol = vec3( 0.84, 0.90, 0.98 ) * cirrusSunBoost;
      skyCol = mix( skyCol, cirrusCol, cirrus * cirrusMask * 0.38 );

      // =======================================================================
      // 3. VOLUMETRIC FAIR-WEATHER CUMULUS CLOUDS (3-tap Beer-Lambert Sun Lit)
      // =======================================================================
      vec2 cloudUv = projectToCloudShell( dir, 0.036 );
      float density = cumulusDensityField( cloudUv, uTime );
      float horizonCloudMask = smoothstep( 0.012, 0.14, elev );
      float effDensity = density * horizonCloudMask;

      if ( effDensity > 0.004 ) {
        // March 3 steps along projected 3D sun direction to compute self-shadow optical depth
        vec2 sunStep = sunDir.xz / max( sunDir.y + 0.35, 0.25 );
        float d1 = cumulusDensityField( cloudUv + sunStep * 0.08, uTime );
        float d2 = cumulusDensityField( cloudUv + sunStep * 0.20, uTime );
        float d3 = cumulusDensityField( cloudUv + sunStep * 0.42, uTime );
        float sunOpticalDepth = ( d1 * 0.45 + d2 * 0.35 + d3 * 0.20 ) * 2.55;

        // Beer-Lambert transmittance + multiple-scattering floor + Beer's-Law powder rim
        float transmittance = exp( -sunOpticalDepth );
        float multiScatter = 0.22 + 0.78 * exp( -sunOpticalDepth * 0.42 );
        float powder = 1.0 - 0.48 * exp( -effDensity * 4.8 );

        // Forward-scattered Henyey-Greenstein silver lining near the sun
        float phase = mix( 1.0, 1.0 + 3.6 * hgPhase( mu, 0.72 ), 0.65 );
        float directLit = clamp( mix( transmittance, multiScatter, 0.35 ) * powder * phase, 0.0, 1.85 );

        // Vertical ambient sky-dome & meadow-bounce gradient inside cloud volume
        vec3 shadowBaseCol = vec3( 0.175, 0.255, 0.395 ); // Cool Nordic slate-blue cloud base
        vec3 sunlitTopCol = vec3( 1.32, 1.25, 1.14 );     // Warm luminous creamy-white sunlit top
        vec3 cloudCol = mix( shadowBaseCol, sunlitTopCol, clamp( directLit, 0.0, 1.18 ) );

        // Add subtle golden silver-lining rim on thin sunlit cloud edges
        float rimEdge = ( 1.0 - effDensity ) * effDensity * 4.0 * pow( max( mu, 0.0 ), 4.0 );
        cloudCol += vec3( 0.95, 0.80, 0.58 ) * rimEdge * 0.55;

        // Aerial perspective: distant low-elevation clouds blend gently into horizon scatter
        float aerialPerspective = exp( -elev * 9.0 );
        cloudCol = mix( cloudCol, horizonTarget, aerialPerspective * 0.72 );

        float cloudAlpha = clamp( effDensity * 1.22, 0.0, 0.96 );
        skyCol = mix( skyCol, cloudCol, cloudAlpha );
      }
    } else {
      // Below mathematical horizon (behind distant fogged terrain skirt): match horizon haze smoothly
      skyCol = mix( horizonCol, horizonCol * 0.88, clamp( -dir.y * 6.0, 0.0, 1.0 ) );
    }

    gl_FragColor = vec4( skyCol, 1.0 );
  } else {
    // =========================================================================
    // NORDIC BLUE-HOUR / TWILIGHT STARRY SKY (Evening Architectural Mode)
    // =========================================================================
    vec3 nightZenith = vec3( 0.004, 0.009, 0.028 );
    vec3 nightMid = vec3( 0.010, 0.024, 0.064 );
    vec3 duskGlow = vec3( 0.095, 0.055, 0.048 );
    vec3 nightCol = mix( uTwilightHorizonLinear, nightMid, smoothstep( 0.0, 0.28, elev ) );
    nightCol = mix( nightCol, nightZenith, smoothstep( 0.22, 0.90, elev ) );

    // Subtle western afterglow toward sun azimuth
    float duskBand = pow( max( mu, 0.0 ), 2.5 ) * exp( -elev * 6.5 );
    nightCol += duskGlow * duskBand * 0.75;

    if ( dir.y > 0.05 ) {
      // Pinpoint high-latitude stars with gentle atmospheric scintillation
      vec3 starGrid = floor( dir * 210.0 );
      float starSeed = skyHash31( starGrid );
      if ( starSeed > 0.9955 ) {
        vec3 cellCenter = ( starGrid + vec3( 0.5 ) ) / 210.0;
        float distToCenter = length( dir - normalize( cellCenter ) ) * 210.0;
        float spot = smoothstep( 0.42, 0.05, distToCenter );
        float twinkle = 0.72 + 0.28 * sin( uTime * 2.1 + starSeed * 628.0 );
        float starFade = smoothstep( 0.06, 0.30, elev );
        vec3 starTint = mix( vec3( 0.75, 0.86, 1.0 ), vec3( 1.0, 0.93, 0.82 ), fract( starSeed * 97.3 ) );
        nightCol += starTint * spot * twinkle * starFade * 0.85;
      }

      // Soft nocturnal twilight cloud silhouettes
      vec2 nightCloudUv = projectToCloudShell( dir, 0.04 );
      float nCloud = cumulusDensityField( nightCloudUv, uTime * 0.6 );
      float nMask = smoothstep( 0.04, 0.22, elev );
      vec3 nightCloudCol = mix( vec3( 0.012, 0.022, 0.048 ), vec3( 0.055, 0.050, 0.068 ), duskBand );
      nightCol = mix( nightCol, nightCloudCol, nCloud * nMask * 0.55 );
    }

    gl_FragColor = vec4( nightCol, 1.0 );
  }

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createNordicSkyMaterial(daylight = true): THREE.ShaderMaterial {
  const sunDir = new THREE.Vector3(
    NORDIC_SUN_POSITION[0],
    NORDIC_SUN_POSITION[1],
    NORDIC_SUN_POSITION[2]
  ).normalize();

  const horizonColor = new THREE.Color(NORDIC_HORIZON_FOG_HEX);
  const twilightHorizonColor = new THREE.Color(NORDIC_TWILIGHT_FOG_HEX);

  return new THREE.ShaderMaterial({
    name: 'NordicAtmosphericSkyMaterial',
    vertexShader: NORDIC_SKY_VERTEX_SHADER,
    fragmentShader: NORDIC_SKY_FRAGMENT_SHADER,
    uniforms: {
      uSunDir: { value: sunDir },
      uTime: { value: 0 },
      uDaylight: { value: daylight ? 1.0 : 0.0 },
      uHorizonLinear: { value: new THREE.Vector3(horizonColor.r, horizonColor.g, horizonColor.b) },
      uTwilightHorizonLinear: {
        value: new THREE.Vector3(twilightHorizonColor.r, twilightHorizonColor.g, twilightHorizonColor.b),
      },
    },
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
    fog: false,
    toneMapped: true,
  });
}

const SKY_DOME_GEOM = new THREE.SphereGeometry(1, 64, 40);

/**
 * Infinite camera-centered physically inspired Nordic atmospheric sky dome with volumetric-shaded
 * fair-weather cumulus clouds, high cirrus streaks, solar aureole, and starry twilight mode.
 */
export const NordicAtmosphericSky: React.FC<{ daylight: boolean; animate?: boolean }> = React.memo(
  ({ daylight, animate = true }) => {
    const meshRef = useRef<THREE.Mesh | null>(null);
    const { camera } = useThree();
    const material = useMemo(() => createNordicSkyMaterial(daylight), []);

    useEffect(() => {
      material.uniforms.uDaylight.value = daylight ? 1.0 : 0.0;
    }, [daylight, material]);

    useEffect(() => {
      return () => {
        material.dispose();
      };
    }, [material]);

    useFrame((_, rawDelta) => {
      const mesh = meshRef.current;
      if (mesh) {
        mesh.position.copy(camera.position);
      }
      if (animate) {
        material.uniforms.uTime.value += Math.min(rawDelta, 0.05);
      }
    });

    return (
      <mesh
        ref={meshRef}
        name="nordic-atmospheric-sky-dome"
        geometry={SKY_DOME_GEOM}
        material={material}
        scale={[140, 140, 140]}
        renderOrder={-1000}
        frustumCulled={false}
      />
    );
  }
);
