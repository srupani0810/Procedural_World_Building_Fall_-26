/**
 * DECAY tab — noise terrain + editable draped road graph + building fields.
 */

import { useEffect, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { TerrainParams } from '../terrainParams.ts'
import type { BuildingFormCensus, BuildingHoverInfo } from './buildings.ts'
import type { PlayerClaim } from './claims.ts'
import type { FieldMaps } from './fields.ts'
import type { LandUseViewMode } from './landUse.ts'
import type { MaterialityParams } from './materiality.ts'
import {
  IllustrationCamera,
  residentialFocusOrFallback,
  commerceFocusOrFallback,
  cornerShopFocusOrFallback,
  industryFocusOrFallback,
  civicFocusOrFallback,
  setIllustrationFrame,
  type IllustrationFrameKind,
} from './IllustrationCamera.tsx'
import { IllustrationKeyLight } from './IllustrationShadows.tsx'
import { DecayFog, DecaySky, StreamedNoiseGround } from './noiseGround.tsx'
import type { JumpDebugInfo } from './DecayFirstPerson.tsx'
import { DebugPerfProbe } from './debug/DebugPerfProbe.tsx'
import { RoadNetwork } from './RoadNetwork.tsx'
import { DemoAssemblyLayer } from './DemoAssemblyLayer.tsx'
import {
  DECAY_MAX_PIXEL_RATIO,
  DECAY_SKY,
  ILLUSTRATION_CREAM,
  JUMP_SKY,
  type BuildingParams,
  type DecaySelection,
  type DecayViewParams,
  type RoadCensus,
  type RoadNetworkParams,
} from './params.ts'
import type { AbsenceClockParams, StageCounts } from './timeline.ts'
import { installZoomLodSweep } from './zoomLodSweep.ts'

/** Expose camera/controls/scene for tooling / screenshots (window.__decayView). */
function DecayViewApi() {
  const { camera, controls, scene, gl } = useThree()
  useEffect(() => {
    installZoomLodSweep()
    const frameIllustration = (
      kind: IllustrationFrameKind = 'city',
      focusMode:
        | 'housing'
        | 'commerce'
        | 'corner'
        | 'industry'
        | 'civic' = 'housing',
    ) => {
      const focus =
        kind === 'city'
          ? { x: 0, z: 0 }
          : focusMode === 'commerce'
            ? commerceFocusOrFallback()
            : focusMode === 'corner'
              ? cornerShopFocusOrFallback()
              : focusMode === 'industry'
                ? industryFocusOrFallback()
                : focusMode === 'civic'
                  ? civicFocusOrFallback()
                  : residentialFocusOrFallback()
      return setIllustrationFrame(kind, focus)
    }
    ;(window as unknown as { __decayView?: unknown }).__decayView = {
      camera,
      controls,
      scene,
      gl,
      frameIllustration,
      setIllustrationFrame,
      residentialFocusOrFallback,
      commerceFocusOrFallback,
      cornerShopFocusOrFallback,
      industryFocusOrFallback,
      civicFocusOrFallback,
      /** True when Illustration ortho is the active R3F default camera. */
      isIllustration: !!(camera as { isOrthographicCamera?: boolean })
        .isOrthographicCamera,
    }
    return () => {
      delete (window as unknown as { __decayView?: unknown }).__decayView
    }
  }, [camera, controls, scene, gl])
  return null
}

function FirstFrameSignal({ onFirstFrame }: { onFirstFrame?: () => void }) {
  const { gl, scene, camera } = useThree()
  const sent = useRef(false)
  useFrame(() => {
    if (sent.current || !onFirstFrame) return
    sent.current = true
    try {
      // Compile all shaders + one warm-up render before dropping the loading gate.
      gl.compile(scene, camera)
      gl.render(scene, camera)
    } catch {
      /* ignore compile failures — still signal so UI never sticks */
    }
    onFirstFrame()
  })
  return null
}

export type DecaySceneProps = {
  terrain: TerrainParams
  view: DecayViewParams
  roads: RoadNetworkParams
  graphReset: number
  fields: FieldMaps
  fieldRevision: number
  buildings: BuildingParams
  materiality: MaterialityParams
  timelineT: number
  absenceClock: AbsenceClockParams
  tintMode?: LandUseViewMode
  onRoadLog: (lines: string[]) => void
  onCensus: (census: RoadCensus) => void
  onSelection?: (sel: DecaySelection) => void
  onFieldsPainted: () => void
  onBuildingHover: (info: BuildingHoverInfo | null, sx: number, sy: number) => void
  onAppendLog: (lines: string[]) => void
  onStageCensus: (counts: StageCounts) => void
  onWearStats?: (stats: import('./timeline.ts').WearStats) => void
  onAbandonedUnclaimed?: (n: number) => void
  onStageSeries: (series: { t: number; counts: StageCounts }[]) => void
  claims?: PlayerClaim[]
  claimEnabled?: boolean
  onClaim?: (plotId: number) => void
  shellClaims?: import('./reuse.ts').ShellClaim[]
  claimMode?: boolean
  onShellClaimCommit?: (claim: import('./reuse.ts').ShellClaim) => void
  claimByRuleNonce?: number
  onFormCensus?: (census: BuildingFormCensus) => void
  /** Jump In first-person walk. */
  jumpIn?: boolean
  onExitJumpIn?: () => void
  onJumpFail?: (reason: string) => void
  onAppendJumpLog?: (line: string) => void
  onJumpDebug?: (info: JumpDebugInfo) => void
  /** When true, mount the perf/camera probe (Debug mode). */
  debugEnabled?: boolean
  /** Lab Apply — rebuild row house meshes only. */
  rowMeshRevision?: number
  /** Fired once after the first rendered frame (loading overlay fade). */
  onFirstFrame?: () => void
  /** Demo Agent assembly / adoption overlays (P2/P3). */
  assemblyJobs?: import('./DemoAssemblyLayer.tsx').AssemblyJob[]
}

export default function DecayScene({
  terrain,
  view,
  roads,
  graphReset,
  fields,
  fieldRevision,
  buildings,
  materiality,
  timelineT,
  absenceClock,
  tintMode = 'normal',
  onRoadLog,
  onCensus,
  onSelection,
  onFieldsPainted,
  onBuildingHover,
  onAppendLog,
  onStageCensus,
  onWearStats,
  onAbandonedUnclaimed,
  onStageSeries,
  claims = [],
  claimEnabled = false,
  onClaim,
  shellClaims = [],
  claimMode = false,
  onShellClaimCommit,
  claimByRuleNonce = 0,
  onFormCensus,
  jumpIn = false,
  onExitJumpIn,
  onJumpFail,
  onAppendJumpLog,
  onJumpDebug,
  debugEnabled = false,
  rowMeshRevision = 0,
  onFirstFrame,
  assemblyJobs = [],
}: DecaySceneProps) {
  const graphKey = [
    graphReset,
    roads.spacing,
    roads.angleDeg,
    roads.diagonals ? 1 : 0,
    roads.diagonalSpacing,
    roads.slopeLimit,
    roads.halfExtent,
    roads.mainEvery,
    roads.collectorEvery,
    terrain.noiseId,
    terrain.frequency,
    terrain.amplitude,
    terrain.extras[terrain.noiseId],
  ].join('|')

  const illustration = !!view.illustrationView && !jumpIn

  return (
    <Canvas
      className="viewport-canvas"
      gl={{ antialias: true }}
      dpr={[1, DECAY_MAX_PIXEL_RATIO]}
      shadows
      onCreated={({ gl }) => {
        gl.setPixelRatio(Math.min(window.devicePixelRatio, DECAY_MAX_PIXEL_RATIO))
      }}
    >
      <IllustrationCamera active={!!view.illustrationView} jumpIn={jumpIn} />
      <color
        attach="background"
        args={[
          jumpIn
            ? JUMP_SKY
            : illustration
              ? ILLUSTRATION_CREAM
              : DECAY_SKY,
        ]}
      />
      <DecaySky jumpIn={jumpIn} timelineT={timelineT} illustration={illustration} />
      <DecayFog
        density={view.fogDensity}
        jumpIn={jumpIn}
        timelineT={timelineT}
        illustration={illustration}
      />
      {/* Warm key + soft fill — New-stage illustration lighting. */}
      <hemisphereLight
        args={[
          '#D8C8B8',
          illustration ? '#6A7E78' : '#B8B1B6',
          jumpIn ? 0.72 : illustration ? 0.7 : 0.82,
        ]}
      />
      <ambientLight
        intensity={jumpIn ? 0.42 : illustration ? 0.38 : 0.44}
        color={illustration ? '#D8E4E0' : '#F0E8E0'}
      />
      {/* Non-illustration key; illustration uses IllustrationKeyLight (shadow map). */}
      {!illustration ? (
        <directionalLight
          position={[8, 14, 4]}
          intensity={jumpIn ? 1.45 : 1.55}
          color="#FFF0D8"
          castShadow={false}
        />
      ) : null}
      <IllustrationKeyLight active={illustration} />
      <directionalLight
        position={[-5, 4, -3]}
        intensity={jumpIn ? 0.28 : illustration ? 0.18 : 0.24}
        color={illustration ? '#A8C0B8' : '#C8B8D8'}
      />
      <StreamedNoiseGround
        terrain={terrain}
        fogDensity={view.fogDensity}
        illustration={illustration}
        timelineT={timelineT}
      />
      <RoadNetwork
        key={graphKey}
        terrain={terrain}
        roads={roads}
        view={view}
        resetToken={graphReset}
        onLog={onRoadLog}
        onCensus={onCensus}
        onSelection={onSelection}
        fields={fields}
        fieldRevision={fieldRevision}
        buildings={buildings}
        materiality={materiality}
        timelineT={timelineT}
        absenceClock={absenceClock}
        tintMode={tintMode}
        onFieldsPainted={onFieldsPainted}
        onBuildingHover={onBuildingHover}
        onAppendLog={onAppendLog}
        onStageCensus={onStageCensus}
        onWearStats={onWearStats}
        onAbandonedUnclaimed={onAbandonedUnclaimed}
        onStageSeries={onStageSeries}
        claims={claims}
        claimEnabled={claimEnabled && !jumpIn}
        onClaim={onClaim}
        shellClaims={shellClaims}
        claimMode={claimMode && !jumpIn}
        onShellClaimCommit={onShellClaimCommit}
        claimByRuleNonce={claimByRuleNonce}
        onFormCensus={onFormCensus}
        jumpIn={jumpIn}
        onExitJumpIn={onExitJumpIn}
        onJumpFail={onJumpFail}
        onAppendJumpLog={onAppendJumpLog}
        onJumpDebug={onJumpDebug}
        rowMeshRevision={rowMeshRevision}
        debugEnabled={debugEnabled}
      />
      {assemblyJobs.length > 0 ? (
        <DemoAssemblyLayer jobs={assemblyJobs} />
      ) : null}
      <OrbitControls
        makeDefault
        enabled={!jumpIn}
        enableRotate={!jumpIn}
        enablePan={!jumpIn}
        enableZoom={!jumpIn}
        // Arrow keys are for Jump In walk — never pan the orbit camera with them here.
        keyEvents={false}
        target={[0, 2, 0]}
        maxPolarAngle={Math.PI * 0.495}
        minPolarAngle={0}
        minDistance={6}
        maxDistance={480}
        minZoom={illustration ? 0.2 : undefined}
        maxZoom={illustration ? 12 : undefined}
      />
      <DecayViewApi />
      <FirstFrameSignal onFirstFrame={onFirstFrame} />
      {debugEnabled ? <DebugPerfProbe /> : null}
    </Canvas>
  )
}
