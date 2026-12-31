import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Grid, Html, Lightformer, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  BuildStep,
  ClimateZone,
  CutawayState,
  DetailHotspot,
  LayerVisibility,
  MacroDetailId,
} from '../../types/tek17';
import { HouseModel } from './HouseModel';
import { MacroDetailScene } from './MacroDetailScene';
import { CadDimensions } from './CadDimensions';
import { BathroomGuideScene, BathroomOverlays } from './BathroomGuideScene';
import { BathroomStep } from '../../data/bathroomGuideSteps';
import { FloorPourSimulatorScene } from './FloorPourSimulatorScene';
import { ConstructionWorker3D } from './ConstructionWorker3D';
import { BathroomSiteProps3D, HouseSiteProps3D } from './SiteProps3D';
import { NordicSiteEnvironment } from './NordicSiteEnvironment';
import {
  NORDIC_HORIZON_FOG_HEX,
  NORDIC_SUN_POSITION,
  NORDIC_TWILIGHT_FOG_HEX,
  NordicAtmosphericSky,
  createNordicSkyMaterial,
} from './NordicAtmosphericSky';
import { BuildSequenceClock } from './BuildSequencePrimitives';
import { advanceSharedVertexWindClock } from './vertexWind';
import { EmissiveBloomPostProcessing } from './EmissiveBloomPostProcessing';
import {
  KeyboardWalkVelocityState,
  getNordicWalkSurfaceY,
  stepKeyboardWalkCamera,
} from './keyboardWalkNavigation';
import { ShadowGroup } from './StepGroup';
import {
  getBathroomWorkersForStep,
  getFloorSimWorkersForStage,
  getHouseWorkersForStep,
} from '../../data/workerAssignments';

interface CameraRigProps {
  targetPos: [number, number, number];
  targetLookAt: [number, number, number];
  transitionKey: string;
  enableKeyboardWalk?: boolean;
  trackTerrain?: boolean;
}

const CameraRig: React.FC<CameraRigProps> = ({
  targetPos,
  targetLookAt,
  transitionKey,
  enableKeyboardWalk = false,
  trackTerrain = false,
}) => {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera, size } = useThree();
  const isTransitioning = useRef(false);
  const goalPos = useRef(new THREE.Vector3(...targetPos));
  const goalLook = useRef(new THREE.Vector3(...targetLookAt));
  const pressedKeysRef = useRef({
    up: false,
    down: false,
    left: false,
    right: false,
    shift: false,
  });
  const walkVelRef = useRef<KeyboardWalkVelocityState>({ forwardVel: 0, turnVel: 0 });

  // Widen vertical FOV on portrait mobile screens so the full house & macro callouts fit naturally
  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const aspect = size.width / Math.max(1, size.height);
    const targetFov = aspect < 1 ? Math.min(64, 42 / Math.pow(aspect, 0.5)) : 42;
    if (Math.abs(camera.fov - targetFov) > 0.25) {
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
    }
  }, [camera, size.width, size.height]);

  useEffect(() => {
    goalPos.current.set(...targetPos);
    goalLook.current.set(...targetLookAt);
    walkVelRef.current.forwardVel = 0;
    walkVelRef.current.turnVel = 0;
    isTransitioning.current = true;
  }, [
    transitionKey,
    targetPos[0],
    targetPos[1],
    targetPos[2],
    targetLookAt[0],
    targetLookAt[1],
    targetLookAt[2],
  ]);

  useEffect(() => {
    if (!enableKeyboardWalk) {
      pressedKeysRef.current = { up: false, down: false, left: false, right: false, shift: false };
      walkVelRef.current = { forwardVel: 0, turnVel: 0 };
      return;
    }

    const isEditableElement = (el: EventTarget | null) =>
      el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLSelectElement ||
      (el instanceof HTMLElement && el.isContentEditable);

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableElement(e.target)) return;
      if (e.key === 'Shift') {
        pressedKeysRef.current.shift = true;
        return;
      }
      if (e.altKey || e.ctrlKey || e.metaKey) return;

      if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        e.preventDefault();
        pressedKeysRef.current.shift = e.shiftKey;
        if (e.key === 'ArrowUp') pressedKeysRef.current.up = true;
        if (e.key === 'ArrowDown') pressedKeysRef.current.down = true;
        if (e.key === 'ArrowLeft') pressedKeysRef.current.left = true;
        if (e.key === 'ArrowRight') pressedKeysRef.current.right = true;
        // Immediately hand camera control over to the user when walking
        isTransitioning.current = false;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      pressedKeysRef.current.shift = e.shiftKey;
      if (e.key === 'ArrowUp') pressedKeysRef.current.up = false;
      else if (e.key === 'ArrowDown') pressedKeysRef.current.down = false;
      else if (e.key === 'ArrowLeft') pressedKeysRef.current.left = false;
      else if (e.key === 'ArrowRight') pressedKeysRef.current.right = false;
    };

    const onBlur = () => {
      pressedKeysRef.current = { up: false, down: false, left: false, right: false, shift: false };
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [enableKeyboardWalk]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    if (enableKeyboardWalk) {
      const keys = pressedKeysRef.current;
      const forward = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);
      const turn = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
      const walked = stepKeyboardWalkCamera(
        camera.position,
        controls.target,
        { forward, turn, sprint: keys.shift },
        walkVelRef.current,
        delta,
        { trackTerrain }
      );
      if (walked) {
        controls.update();
      }
    }

    if (isTransitioning.current) {
      const step = 1 - Math.exp(-5.2 * delta);
      camera.position.lerp(goalPos.current, step);
      controls.target.lerp(goalLook.current, step);
      controls.update();

      if (
        camera.position.distanceTo(goalPos.current) < 0.04 &&
        controls.target.distanceTo(goalLook.current) < 0.04
      ) {
        isTransitioning.current = false;
      }
    }

    if (enableKeyboardWalk) {
      const minSurfaceY =
        (trackTerrain ? getNordicWalkSurfaceY(camera.position.x, camera.position.z) : -0.9) + 0.36;
      if (camera.position.y < minSurfaceY) {
        camera.position.y = minSurfaceY;
      }
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={0.6}
      maxDistance={28}
      maxPolarAngle={enableKeyboardWalk ? Math.PI * 0.82 : Math.PI / 2 - 0.03}
      onStart={() => {
        isTransitioning.current = false;
      }}
    />
  );
};

interface SceneCanvasProps {
  mode: 'house' | 'bathroom' | 'floorsim' | 'macro';
  currentStepData: BuildStep;
  bathroomStepData: BathroomStep;
  bathroomOverlays: BathroomOverlays;
  simStage: number;
  simStageProgress: number;
  simExaggeratedSlope: boolean;
  simDefect: boolean;
  simShowCallouts: boolean;
  workersEnabled: boolean;
  workerBubbles: boolean;
  daylightMode: boolean;
  onSyncStepProgress?: (progress: number) => void;
  layers: LayerVisibility;
  cutaway: CutawayState;
  highlightNewOnly: boolean;
  showDimensions: boolean;
  climateZone: ClimateZone;
  showHotspots: boolean;
  activeHotspot: DetailHotspot | null;
  onSelectHotspot: (hs: DetailHotspot) => void;
  cameraRequest: {
    pos: [number, number, number];
    target: [number, number, number];
    key: string;
  };
  macroId: MacroDetailId;
  macroExplode: number;
  macroLabels: boolean;
  wallInsulationMm: number;
}

const MACRO_CAM_WALL: [number, number, number] = [4.9, 1.9, 5.2];
const MACRO_CAM_DEFAULT: [number, number, number] = [4.6, 2.4, 5.0];
const MACRO_CAM_TARGET: [number, number, number] = [0, 0.05, 0];
const CUTAWAY_PLANE_GEOM = new THREE.PlaneGeometry(12.5, 9.5);
const STUDIO_SHADOW_PLANE_GEOM = new THREE.PlaneGeometry(48, 48);
const STUDIO_SHADOW_MAT = new THREE.ShadowMaterial({ opacity: 0.42, color: '#020617' });
const ENV_SKY_BAKE_GEOM = new THREE.SphereGeometry(45, 32, 20);

const VertexWindClockDriver: React.FC = () => {
  useFrame((_, rawDelta) => {
    advanceSharedVertexWindClock(rawDelta);
  });
  return null;
};

const NordicEnvironmentSkyBake: React.FC<{ daylight: boolean }> = React.memo(({ daylight }) => {
  const mat = useMemo(() => createNordicSkyMaterial(daylight), [daylight]);
  useEffect(() => {
    return () => {
      mat.dispose();
    };
  }, [mat]);
  return <mesh geometry={ENV_SKY_BAKE_GEOM} material={mat} />;
});
const CUTAWAY_PLANE_MAT = new THREE.MeshBasicMaterial({
  color: '#38bdf8',
  transparent: true,
  opacity: 0.06,
  side: THREE.DoubleSide,
  depthWrite: false,
});

const HOTSPOT_COLORS: Record<DetailHotspot['category'], string> = {
  bolt: 'border-amber-400 bg-amber-500/90 text-slate-950',
  membrane: 'border-sky-400 bg-sky-500/90 text-slate-950',
  structure: 'border-yellow-300 bg-yellow-400/90 text-slate-950',
  mep: 'border-purple-400 bg-purple-500/90 text-white',
  tek17: 'border-emerald-400 bg-emerald-500/90 text-slate-950',
};

export const SceneCanvas: React.FC<SceneCanvasProps> = React.memo(({
  mode,
  currentStepData,
  bathroomStepData,
  bathroomOverlays,
  simStage,
  simStageProgress,
  simExaggeratedSlope,
  simDefect,
  simShowCallouts,
  workersEnabled,
  workerBubbles,
  daylightMode,
  onSyncStepProgress,
  layers,
  cutaway,
  highlightNewOnly,
  showDimensions,
  climateZone,
  showHotspots,
  activeHotspot,
  onSelectHotspot,
  cameraRequest,
  macroId,
  macroExplode,
  macroLabels,
  wallInsulationMm,
}) => {
  const houseWorkers = useMemo(
    () => (workersEnabled && mode === 'house' ? getHouseWorkersForStep(currentStepData.id) : []),
    [workersEnabled, mode, currentStepData.id]
  );
  const bathroomWorkers = useMemo(
    () =>
      workersEnabled && mode === 'bathroom'
        ? getBathroomWorkersForStep(bathroomStepData.id).map((w) => ({ ...w, scale: 0.84 }))
        : [],
    [workersEnabled, mode, bathroomStepData.id]
  );
  const floorSimWorkers = useMemo(
    () =>
      workersEnabled && mode === 'floorsim'
        ? getFloorSimWorkersForStage(simStage).map((w) => ({ ...w, scale: 0.84 }))
        : [],
    [workersEnabled, mode, simStage]
  );

  // Slightly wider camera in macro mode so 3D leader-line badges fit with generous breathing room
  const macroCamPos = macroId === 'wall_section' ? MACRO_CAM_WALL : MACRO_CAM_DEFAULT;
  const macroCamTarget = MACRO_CAM_TARGET;

  return (
    <Canvas
      shadows="soft"
      dpr={[1, 2]}
      gl={{
        antialias: true,
        localClippingEnabled: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.04,
      }}
      camera={{ position: [10.5, 6.2, 10.2], fov: 42, near: 0.05, far: 260 }}
      className="h-full w-full"
    >
      <color
        attach="background"
        args={[
          mode === 'house' && daylightMode
            ? NORDIC_HORIZON_FOG_HEX
            : mode === 'house'
              ? NORDIC_TWILIGHT_FOG_HEX
              : '#0b1220',
        ]}
      />
      <fog
        attach="fog"
        args={[
          mode === 'house' && daylightMode
            ? NORDIC_HORIZON_FOG_HEX
            : mode === 'house'
              ? NORDIC_TWILIGHT_FOG_HEX
              : '#0b1220',
          mode === 'house' ? 32 : 24,
          mode === 'house' ? 76 : 62,
        ]}
      />

      {/* Global GPU Vertex Wind Clock — drives coherent travelling wind gusts across grass, trees, shrubs, ribbons & banners */}
      <VertexWindClockDriver />

      {/* 16-bit HalfFloat Linear HDR + 4× MSAA Soft-Knee Emissive Bloom & Vogel-Disk Bokeh Depth-of-Field */}
      <EmissiveBloomPostProcessing daylight={mode === 'house' && daylightMode} mode={mode} />

      {/* Real Panoramic Atmospheric Sky & Volumetric Cloudscape in House Mode (Daylight & Nordic Twilight!) */}
      {mode === 'house' && <NordicAtmosphericSky daylight={daylightMode} />}

      {/* Offline Procedural Nordic Sky + Daylight HDRI Environment (specular reflections on steel, glass & tiles without washing out shadows!) */}
      <Environment
        key={mode === 'house' && !daylightMode ? 'nordic-env-twilight' : 'nordic-env-daylight'}
        resolution={256}
        frames={1}
        environmentIntensity={mode === 'house' && daylightMode ? 0.36 : 0.42}
      >
        <NordicEnvironmentSkyBake daylight={mode !== 'house' || daylightMode} />
        <Lightformer
          form="rect"
          intensity={1.65}
          color="#fff7ed"
          position={[-10, 12, 9]}
          rotation={[-Math.PI / 4, -Math.PI / 4, 0]}
          scale={[12, 12, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.55}
          color="#dbeafe"
          position={[0, -6, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[24, 24, 1]}
        />
      </Environment>

      {/* Cool Nordic sky hemisphere fill balanced against warm cross-angled directional sunlight for crisp architectural shadow contrast */}
      <hemisphereLight
        args={[
          daylightMode && mode === 'house' ? '#c7e0f7' : mode === 'house' ? '#93c5fd' : '#dbeafe',
          daylightMode && mode === 'house' ? '#4a5d43' : mode === 'house' ? '#0f172a' : '#1e293b',
          daylightMode && mode === 'house' ? 0.46 : mode === 'house' ? 0.36 : 0.48,
        ]}
      />
      <directionalLight
        position={mode === 'house' ? [...NORDIC_SUN_POSITION] : [-5.5, 7.5, 4.8]}
        intensity={daylightMode && mode === 'house' ? 2.85 : mode === 'house' ? 1.85 : 2.4}
        color={daylightMode && mode === 'house' ? '#fff5e4' : mode === 'house' ? '#e2e8f0' : '#fffaf0'}
        castShadow
        shadow-mapSize-width={4096}
        shadow-mapSize-height={4096}
        shadow-camera-near={1}
        shadow-camera-far={mode === 'house' ? 48 : 24}
        shadow-camera-left={mode === 'house' ? -16.5 : -5.4}
        shadow-camera-right={mode === 'house' ? 16.5 : 5.4}
        shadow-camera-top={mode === 'house' ? 16.5 : 5.4}
        shadow-camera-bottom={mode === 'house' ? -16.5 : -5.4}
        shadow-bias={-0.00018}
        shadow-normalBias={0.014}
        shadow-radius={2.2}
      />
      <directionalLight
        position={[10, 7, -11]}
        intensity={mode === 'house' && !daylightMode ? 0.24 : 0.22}
        color="#bfdbfe"
      />
      {/* Warm Evening Architectural Accent Lights (porch sconce + facade sconces + warm living-room hearth glow) in Dark/Studio Mode */}
      {mode === 'house' && !daylightMode && currentStepData.id >= 11 && (
        <>
          <pointLight position={[-1.95, 1.9, 4.35]} intensity={4.8} distance={7.5} decay={2} color="#fde68a" />
          <pointLight position={[2.45, 1.9, 4.45]} intensity={4.5} distance={8.5} decay={2} color="#fde68a" />
          {currentStepData.id >= 15 && (
            <>
              <pointLight position={[2.4, 1.55, 2.3]} intensity={7.5} distance={9.5} decay={1.6} color="#fed7aa" />
              <pointLight position={[2.3, 3.6, -1.2]} intensity={4.2} distance={7.0} decay={1.8} color="#fef08a" />
            </>
          )}
          {currentStepData.id >= 16 && (
            <pointLight position={[5.3, 1.85, 1.35]} intensity={4.4} distance={7.2} decay={2} color="#fde68a" />
          )}
        </>
      )}

      {mode === 'house' ? (
        <>
          <CameraRig
            targetPos={cameraRequest.pos}
            targetLookAt={cameraRequest.target}
            transitionKey={cameraRequest.key}
            enableKeyboardWalk
            trackTerrain={daylightMode}
          />

          <HouseModel
            currentStep={currentStepData.id}
            layers={layers}
            cutaway={cutaway}
            highlightNewOnly={highlightNewOnly}
            workersEnabled={workersEnabled}
          />

          <BuildSequenceClock
            step={currentStepData.id}
            enabled={mode === 'house' && workersEnabled}
            onSyncHud={onSyncStepProgress}
          />

          {/* Realistic Norwegian Construction Site Props (Scaffolding, Unloaded Material Piles, Miter Saw, Crane, Pump Truck!) */}
          {workersEnabled && (
            <ShadowGroup watchKey={currentStepData.id}>
              <HouseSiteProps3D step={currentStepData.id} />
            </ShadowGroup>
          )}

          {/* Lush Nordic Building Plot with Meadow, Gravel Pad & Spruce Trees in Daylight Mode! */}
          <NordicSiteEnvironment daylight={daylightMode} />

          <CadDimensions
            currentStep={currentStepData.id}
            visible={showDimensions}
            climateZone={climateZone}
          />

          {/* Live Sims-inspired Norwegian Construction Crew (House Mode — synced to Micro-Phases!) */}
          {houseWorkers.map((w, idx) => (
            <ConstructionWorker3D
              key={w.id}
              assignment={w}
              showBubbles={workerBubbles}
              indexOffset={idx}
              houseStep={currentStepData.id}
            />
          ))}

          {!daylightMode && (
            <>
              <mesh
                position={[0, -0.895, 0]}
                rotation={[-Math.PI / 2, 0, 0]}
                geometry={STUDIO_SHADOW_PLANE_GEOM}
                material={STUDIO_SHADOW_MAT}
                receiveShadow
              />
              <Grid
                position={[0, -0.9, 0]}
                args={[34, 34]}
                cellSize={0.6}
                cellThickness={0.5}
                cellColor="#1e293b"
                sectionSize={3.0}
                sectionThickness={1.1}
                sectionColor="#334155"
                fadeDistance={28}
                fadeStrength={1.2}
              />
            </>
          )}

          {cutaway.enabled && (
            <mesh
              position={
                cutaway.axis === 'x'
                  ? [-5.4 + cutaway.value * 10.8, 3.2, 0]
                  : cutaway.axis === 'y'
                  ? [0, -0.6 + cutaway.value * 8.2, 0]
                  : [0, 3.2, -4.6 + cutaway.value * 9.2]
              }
              rotation={
                cutaway.axis === 'x'
                  ? [0, Math.PI / 2, 0]
                  : cutaway.axis === 'y'
                  ? [Math.PI / 2, 0, 0]
                  : [0, 0, 0]
              }
              geometry={CUTAWAY_PLANE_GEOM}
              material={CUTAWAY_PLANE_MAT}
            />
          )}

          {showHotspots &&
            currentStepData.hotspots.map((hs) => {
              const isSelected = activeHotspot?.id === hs.id;
              return (
                <Html key={hs.id} position={hs.position} center zIndexRange={[14, 0]}>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectHotspot(hs);
                    }}
                    title={hs.label}
                    className={`group flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold shadow-xl transition-all duration-200 ${
                      isSelected
                        ? 'border-white bg-sky-400/90 text-slate-950 ring-2 ring-sky-400/40'
                        : `${HOTSPOT_COLORS[hs.category]} hotspot-pulse hover:scale-105`
                    }`}
                  >
                    <span className="font-mono text-[10px]">{hs.shortCode}</span>
                    {!isSelected && (
                      <span className="max-w-[140px] truncate whitespace-nowrap">{hs.label}</span>
                    )}
                  </button>
                </Html>
              );
            })}
        </>
      ) : mode === 'bathroom' ? (
        <>
          <CameraRig
            targetPos={cameraRequest.pos}
            targetLookAt={cameraRequest.target}
            transitionKey={cameraRequest.key}
            enableKeyboardWalk
            trackTerrain={daylightMode}
          />
          <BathroomGuideScene
            currentStep={bathroomStepData.id}
            highlightNewOnly={highlightNewOnly}
            workersEnabled={workersEnabled}
            overlays={bathroomOverlays}
            showHotspots={showHotspots}
            hotspots={bathroomStepData.hotspots}
            activeHotspot={activeHotspot}
            onSelectHotspot={onSelectHotspot}
          />
          {workersEnabled && (
            <ShadowGroup watchKey={bathroomStepData.id}>
              <BathroomSiteProps3D step={bathroomStepData.id} />
            </ShadowGroup>
          )}
          {bathroomWorkers.length > 0 && (
            <group position={[0, -0.45, 0]}>
              {bathroomWorkers.map((w, idx) => (
                <ConstructionWorker3D
                  key={w.id}
                  assignment={w}
                  showBubbles={workerBubbles}
                  indexOffset={idx}
                />
              ))}
            </group>
          )}
          <mesh
            position={[0, -0.785, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            geometry={STUDIO_SHADOW_PLANE_GEOM}
            material={STUDIO_SHADOW_MAT}
            receiveShadow
          />
          <ContactShadows position={[0, -0.78, 0]} opacity={0.45} scale={6} blur={2.2} far={3} resolution={256} />
          <Grid
            position={[0, -0.79, 0]}
            args={[10, 10]}
            cellSize={0.3}
            cellThickness={0.5}
            cellColor="#1e293b"
            sectionSize={1.2}
            sectionThickness={1.0}
            sectionColor="#334155"
            fadeDistance={10}
          />
        </>
      ) : mode === 'floorsim' ? (
        <>
          <CameraRig
            targetPos={cameraRequest.pos}
            targetLookAt={cameraRequest.target}
            transitionKey={cameraRequest.key}
            enableKeyboardWalk
            trackTerrain={daylightMode}
          />
          <ShadowGroup watchKey={`${simStage}-${simExaggeratedSlope}-${simDefect}`}>
            <FloorPourSimulatorScene
              stage={simStage}
              stageProgress={simStageProgress}
              exaggeratedSlope={simExaggeratedSlope}
              simulateDefect={simDefect}
              showCallouts={simShowCallouts}
            />
          </ShadowGroup>
          {floorSimWorkers.length > 0 && (
            <group position={[0, -0.35, 0]}>
              {floorSimWorkers.map((w, idx) => (
                <ConstructionWorker3D
                  key={w.id}
                  assignment={w}
                  showBubbles={workerBubbles}
                  indexOffset={idx}
                />
              ))}
            </group>
          )}
          <mesh
            position={[0, -0.685, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            geometry={STUDIO_SHADOW_PLANE_GEOM}
            material={STUDIO_SHADOW_MAT}
            receiveShadow
          />
          <ContactShadows position={[0, -0.68, 0]} opacity={0.45} scale={6} blur={2.2} far={3} resolution={256} />
          <Grid
            position={[0, -0.69, 0]}
            args={[10, 10]}
            cellSize={0.3}
            cellThickness={0.5}
            cellColor="#1e293b"
            sectionSize={1.2}
            sectionThickness={1.0}
            sectionColor="#334155"
            fadeDistance={10}
          />
        </>
      ) : (
        <>
          <CameraRig
            targetPos={macroCamPos}
            targetLookAt={macroCamTarget}
            transitionKey={`macro-${macroId}`}
          />
          <ShadowGroup watchKey={`${macroId}-${macroExplode}-${wallInsulationMm}`}>
            <MacroDetailScene
              macroId={macroId}
              explode={macroExplode}
              showLabels={macroLabels}
              wallInsulationMm={wallInsulationMm}
            />
          </ShadowGroup>
          <mesh
            position={[0, -1.905, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            geometry={STUDIO_SHADOW_PLANE_GEOM}
            material={STUDIO_SHADOW_MAT}
            receiveShadow
          />
          <ContactShadows position={[0, -1.9, 0]} opacity={0.5} scale={9} blur={2.4} far={4} resolution={256} />
          <Grid
            position={[0, -1.92, 0]}
            args={[14, 14]}
            cellSize={0.25}
            cellThickness={0.5}
            cellColor="#1e293b"
            sectionSize={1.0}
            sectionThickness={1.0}
            sectionColor="#334155"
            fadeDistance={12}
          />
        </>
      )}
    </Canvas>
  );
});
