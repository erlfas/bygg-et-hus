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
import { BuildSequenceClock } from './BuildSequencePrimitives';
import {
  getBathroomWorkersForStep,
  getFloorSimWorkersForStage,
  getHouseWorkersForStep,
} from '../../data/workerAssignments';

interface CameraRigProps {
  targetPos: [number, number, number];
  targetLookAt: [number, number, number];
  transitionKey: string;
}

const CameraRig: React.FC<CameraRigProps> = ({ targetPos, targetLookAt, transitionKey }) => {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera, size } = useThree();
  const isTransitioning = useRef(false);
  const goalPos = useRef(new THREE.Vector3(...targetPos));
  const goalLook = useRef(new THREE.Vector3(...targetLookAt));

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

  useFrame((_, delta) => {
    if (!isTransitioning.current || !controlsRef.current) return;
    const step = 1 - Math.exp(-5.2 * delta);
    camera.position.lerp(goalPos.current, step);
    controlsRef.current.target.lerp(goalLook.current, step);
    controlsRef.current.update();

    if (
      camera.position.distanceTo(goalPos.current) < 0.04 &&
      controlsRef.current.target.distanceTo(goalLook.current) < 0.04
    ) {
      isTransitioning.current = false;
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
      maxPolarAngle={Math.PI / 2 - 0.03}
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
      shadows
      dpr={[1, 2]}
      gl={{
        antialias: true,
        localClippingEnabled: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.06,
      }}
      camera={{ position: [10.5, 6.2, 10.2], fov: 42, near: 0.05, far: 120 }}
      className="h-full w-full"
    >
      <color
        attach="background"
        args={[mode === 'house' && daylightMode ? '#c8dced' : mode === 'house' ? '#0f172a' : '#0b1220']}
      />
      <fog
        attach="fog"
        args={[
          mode === 'house' && daylightMode ? '#d4e4f2' : mode === 'house' ? '#0f172a' : '#0b1220',
          24,
          62,
        ]}
      />

      {/* Offline Procedural Nordic Daylight HDRI Environment (photorealistic reflections on bolts, glass & tiles!) */}
      <Environment resolution={256} frames={1}>
        <Lightformer
          form="rect"
          intensity={2.2}
          color="#f8fafc"
          position={[8, 12, 8]}
          rotation={[-Math.PI / 4, Math.PI / 4, 0]}
          scale={[14, 14, 1]}
        />
        <Lightformer
          form="ring"
          intensity={1.3}
          color="#bae6fd"
          position={[-8, 9, -6]}
          rotation={[Math.PI / 3, -Math.PI / 4, 0]}
          scale={12}
        />
        <Lightformer
          form="rect"
          intensity={0.75}
          color="#fef3c7"
          position={[0, -6, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[24, 24, 1]}
        />
      </Environment>

      <hemisphereLight
        args={[
          daylightMode && mode === 'house' ? '#e8f4ff' : mode === 'house' ? '#93c5fd' : '#e0f2fe',
          daylightMode && mode === 'house' ? '#5e7356' : mode === 'house' ? '#1e293b' : '#334155',
          daylightMode && mode === 'house' ? 1.05 : mode === 'house' ? 0.58 : 0.85,
        ]}
      />
      <directionalLight
        position={[11, 16, 10]}
        intensity={daylightMode && mode === 'house' ? 2.1 : mode === 'house' ? 1.15 : 1.75}
        color={daylightMode && mode === 'house' ? '#fff7ea' : mode === 'house' ? '#dbeafe' : '#ffffff'}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-13.5}
        shadow-camera-right={13.5}
        shadow-camera-top={13.5}
        shadow-camera-bottom={-13.5}
        shadow-bias={-0.0003}
        shadow-normalBias={0.035}
      />
      <directionalLight position={[-10, 8, -9]} intensity={mode === 'house' && !daylightMode ? 0.42 : 0.55} color="#bae6fd" />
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
          />

          <HouseModel
            currentStep={currentStepData.id}
            layers={layers}
            cutaway={cutaway}
            highlightNewOnly={highlightNewOnly}
            workersEnabled={workersEnabled}
          />

          <BuildSequenceClock
            enabled={mode === 'house' && workersEnabled}
            onSyncHud={onSyncStepProgress}
          />

          {/* Realistic Norwegian Construction Site Props (Scaffolding, Miter Saw, Laser Tripod, Wheelbarrow!) */}
          {workersEnabled && <HouseSiteProps3D step={currentStepData.id} />}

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
          {workersEnabled && <BathroomSiteProps3D step={bathroomStepData.id} />}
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
          <ContactShadows position={[0, -0.78, 0]} opacity={0.4} scale={6} blur={2.2} far={3} resolution={256} />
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
          />
          <FloorPourSimulatorScene
            stage={simStage}
            stageProgress={simStageProgress}
            exaggeratedSlope={simExaggeratedSlope}
            simulateDefect={simDefect}
            showCallouts={simShowCallouts}
          />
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
          <ContactShadows position={[0, -0.68, 0]} opacity={0.4} scale={6} blur={2.2} far={3} resolution={256} />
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
          <MacroDetailScene
            macroId={macroId}
            explode={macroExplode}
            showLabels={macroLabels}
            wallInsulationMm={wallInsulationMm}
          />
          <ContactShadows position={[0, -1.9, 0]} opacity={0.45} scale={9} blur={2.4} far={4} resolution={256} />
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
