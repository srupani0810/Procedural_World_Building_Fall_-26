import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import AppChrome from './AppChrome.tsx'
import HeightMapView from './HeightMapView.tsx'
import NoiseMap from './NoiseMap.tsx'
import Scene from './Scene.tsx'
import VoxelScene from './VoxelScene.tsx'
import ShaderScene from './ShaderScene.tsx'
import ExperientialScene from './ExperientialScene.tsx'
import WeatheringScene from './weathering/WeatheringScene.tsx'
import WeatheringV2Scene from './weatheringV2/WeatheringV2Scene.tsx'
import WeatheringV3Scene from './weatheringV3/WeatheringV3Scene.tsx'
import type { TownPhase } from './weatheringV3/timeline.ts'
import { INTRO_DURATION } from './weatheringV3/timeline.ts'
import DecayScene from './decay/DecayScene.tsx'
import type { JumpDebugInfo } from './decay/DecayFirstPerson.tsx'
import { DecayLoadingOverlay } from './decay/DecayLoadingOverlay.tsx'
import { DecayShell } from './decay/DecayShell.tsx'
import { JUMP_IN_ENABLED } from './decay/jumpInFlags.ts'
import {
  DemoAgentController,
  type DemoAgentVisualState,
} from './decay/DemoAgentController.tsx'
import { DemoAgentOverlay } from './decay/DemoAgentOverlay.tsx'
import type { AssemblyJob } from './decay/DemoAssemblyLayer.tsx'
import {
  AGENT_SEED_DEFAULT,
  runAgentDeterminismTest,
  type DemoAgentSpeed,
} from './decay/demoAgent.ts'
import { DEMO_AGENT_ENABLED } from './decay/demoAgentFlags.ts'
import type { TutorialFlow } from './decay/tutorial/index.ts'
import { clearDecayCityCache } from './decay/cityCaches.ts'
import {
  ensureCityPrebuild,
  isCityPrebuilt,
  resetCityPrebuildProgress,
  setCityPrebuildProgress,
  startIdleCityPrebuild,
  waitForPaint,
  type CityPrebuildInput,
} from './decay/cityPrebuild.ts'
import {
  flushLiveRegen,
  getLiveRegenState,
  subscribeLiveRegen,
} from './decay/liveRegen.ts'
import { BuildingLab, type LabPage } from './decay/lab/BuildingLab.tsx'
import { TypologyCheckApp } from './decay/TypologyCheck.tsx'
import { readDebugEnabled, writeDebugEnabled } from './decay/debug/debugPrefs.ts'
import { DecayDebugPanel } from './decay/debug/DecayDebugPanel.tsx'
import { TypologyLab } from './decay/typologyLab/TypologyLab.tsx'
import {
  clearPerfSample,
  recordJumpDebug,
  recordKeysDown,
  setDebugRuntimeEnabled,
} from './decay/debug/debugRuntime.ts'
import type { BuildingHoverInfo } from './decay/buildings.ts'
import type { PlayerClaim } from './decay/claims.ts'
import {
  addBandUse,
  claimStatsOf,
  MAX_STACKS,
  type ShellClaim,
} from './decay/reuse.ts'
import type { LandUseViewMode } from './decay/landUse.ts'
import {
  applyHeightNoisePatch,
  createDefaultFieldMaps,
  heightNoiseRuleLine,
  resetField,
  type FieldMaps,
} from './decay/fields.ts'
import { formHeightRuleLines } from './decay/formHeight.ts'
import {
  createDefaultMateriality,
  type MaterialityParams,
} from './decay/materiality.ts'
import {
  defaultAbsenceClock,
  emptyStageCounts,
  INTRO_DURATION as DECAY_INTRO_DURATION,
  INTRO_PLAY_SPEED as DECAY_INTRO_PLAY_SPEED,
  type AbsenceClockParams,
  type StageCounts,
  type WearStats,
} from './decay/timeline.ts'
import {
  createDefaultDecayTerrain,
  defaultBuildingParams,
  defaultDecayView,
  defaultRoadNetwork,
  emptyRoadCensus,
} from './decay/params.ts'
import { readPlotCutter, writePlotCutter } from './decay/plotCutterPrefs.ts'
import type {
  BuildingParams,
  DecayScreen,
  DecaySelection,
  DecayViewParams,
  DecayViewTab,
  RoadCensus,
  RoadNetworkParams,
} from './decay/params.ts'
import { defaultV2Params } from './weatheringV2/params.ts'
import type { V2Params } from './weatheringV2/params.ts'
import { createDefaultV2Terrain, createDefaultV2Voxel } from './weatheringV2/worldDefaults.ts'
import { HEIGHTMAP_SIZE, createHeightmap, defaultErosionParams } from './erosion.ts'
import type { ErosionParams } from './erosion.ts'
import {
  createDefaultEpTerrain,
  createDefaultEpVoxel,
  defaultEpParams,
} from './epParams.ts'
import type { EpParams } from './epParams.ts'
import {
  createDefaultEpTerrain as createDefaultShiftTerrain,
  createDefaultEpVoxel as createDefaultShiftVoxel,
  defaultDecayParams,
  defaultEpParams as defaultShiftParams,
} from './weathering/epParams.ts'
import type { DecayParams, EpParams as ShiftEpParams } from './weathering/epParams.ts'
import {
  createDefaultEpTerrain as createDefaultV3Terrain,
  createDefaultEpVoxel as createDefaultV3Voxel,
  defaultDecayParams as defaultV3DecayParams,
  defaultEpParams as defaultV3Params,
} from './weatheringV3/epParams.ts'
import type {
  DecayParams as V3DecayParams,
  EpParams as V3EpParams,
} from './weatheringV3/epParams.ts'
import { defaultTerrainParams, normalizeTerrainPatch } from './terrainParams.ts'
import type { TerrainParams, TwoDTab, ViewMode } from './terrainParams.ts'
import { defaultHeightGradient } from './heightGradient.ts'
import type { GradientStop } from './heightGradient.ts'
import { defaultVoxelParams } from './voxelParams.ts'
import type { VoxelParams, VoxelRenderMode } from './voxelParams.ts'
import type { ShaderStudyId } from './shaderStudies.ts'
import './App.css'

function App() {
  const typologyCheck =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('typologyCheck') === '1'
  const [mode, setMode] = useState<ViewMode>('3d')
  const [twoDTab, setTwoDTab] = useState<TwoDTab>('field')
  const [params, setParams] = useState<TerrainParams>(defaultTerrainParams)
  const [voxelParams, setVoxelParams] = useState<VoxelParams>(defaultVoxelParams)
  const [shaderStudy, setShaderStudy] = useState<ShaderStudyId>('displace')
  /** Shaders-tab meshing only — does not change Voxels `voxelParams.renderMode`. */
  const [shaderMeshMode, setShaderMeshMode] = useState<VoxelRenderMode>('marching')
  const [epParams, setEpParams] = useState<EpParams>(defaultEpParams)
  /** Fully detached EP world — not shared with Voxels / Shaders / main Noise. */
  const [epTerrain, setEpTerrain] = useState<TerrainParams>(() => createDefaultEpTerrain())
  const [epVoxel, setEpVoxel] = useState<VoxelParams>(() => createDefaultEpVoxel())
  const [epFirstPerson, setEpFirstPerson] = useState(false)
  const [gridReset, setGridReset] = useState(0)
  const [shiftParams, setShiftParams] = useState<ShiftEpParams>(defaultShiftParams)
  const [shiftTerrain, setShiftTerrain] = useState<TerrainParams>(() => createDefaultShiftTerrain())
  const [shiftVoxel, setShiftVoxel] = useState<VoxelParams>(() => createDefaultShiftVoxel())
  const [shiftFirstPerson, setShiftFirstPerson] = useState(false)
  const [shiftGridReset, setShiftGridReset] = useState(0)
  const [decayParams, setDecayParams] = useState<DecayParams>(defaultDecayParams)
  const [decayReset, setDecayReset] = useState(0)
  const [townDecay, setTownDecay] = useState(0)
  const [ageReadout, setAgeReadout] = useState<{ lines: string[]; waterNote: boolean }>({
    lines: [],
    waterNote: false,
  })
  const onAgeReadout = useCallback((lines: string[], waterNote: boolean) => {
    setAgeReadout({ lines, waterNote })
  }, [])
  const [v2Params, setV2Params] = useState<V2Params>(defaultV2Params)
  const [v2Terrain, setV2Terrain] = useState<TerrainParams>(() => createDefaultV2Terrain())
  const [v2Voxel, setV2Voxel] = useState<VoxelParams>(() => createDefaultV2Voxel())
  const [v2GridReset, setV2GridReset] = useState(0)
  const [v2StepToken, setV2StepToken] = useState(0)
  const [v2Log, setV2Log] = useState<string[]>([])
  const [v2Census, setV2Census] = useState('')
  /** Weathering v3 — independent clone of Weathering state (not shared with shift / v2). */
  const [v3Params, setV3Params] = useState<V3EpParams>(defaultV3Params)
  const [v3Terrain, setV3Terrain] = useState<TerrainParams>(() => createDefaultV3Terrain())
  const [v3Voxel, setV3Voxel] = useState<VoxelParams>(() => createDefaultV3Voxel())
  const [v3FirstPerson, setV3FirstPerson] = useState(false)
  const [v3GridReset, setV3GridReset] = useState(0)
  const [v3DecayParams, setV3DecayParams] = useState<V3DecayParams>(defaultV3DecayParams)
  const [v3DecayReset, setV3DecayReset] = useState(0)
  const [v3TownDecay, setV3TownDecay] = useState(0)
  const [v3AgeReadout, setV3AgeReadout] = useState<{ lines: string[]; waterNote: boolean }>({
    lines: [],
    waterNote: false,
  })
  const onV3AgeReadout = useCallback((lines: string[], waterNote: boolean) => {
    setV3AgeReadout({ lines, waterNote })
  }, [])
  const [v3Phase, setV3Phase] = useState<TownPhase>('intro')
  const [v3TimelineT, setV3TimelineT] = useState(0)
  const [v3TimelinePlaying, setV3TimelinePlaying] = useState(false)
  /** DECAY tab — greenfield; terrain + fields + buildings (not shared with Weathering / v2 / v3). */
  const [decayTerrain, setDecayTerrain] = useState<TerrainParams>(() => createDefaultDecayTerrain())
  const [decayView, setDecayView] = useState<DecayViewParams>(defaultDecayView)
  const [decayRoads, setDecayRoads] = useState<RoadNetworkParams>(() => ({
    ...defaultRoadNetwork,
    plotCutter: readPlotCutter(),
  }))
  /** Slider draft — scene keeps `decayRoads` until regen finishes. */
  const [decayRoadsUi, setDecayRoadsUi] = useState<RoadNetworkParams>(() => ({
    ...defaultRoadNetwork,
    plotCutter: readPlotCutter(),
  }))
  const [decayRegenerating, setDecayRegenerating] = useState(false)
  const [decayRegenLabel, setDecayRegenLabel] = useState('')
  const decayRoadsUiRef = useRef(decayRoadsUi)
  decayRoadsUiRef.current = decayRoadsUi
  const [decayBuildings, setDecayBuildings] = useState<BuildingParams>(defaultBuildingParams)
  const [decayMateriality, setDecayMateriality] = useState<MaterialityParams>(() =>
    createDefaultMateriality(),
  )
  const [decayFields, setDecayFields] = useState<FieldMaps>(() =>
    createDefaultFieldMaps(createDefaultDecayTerrain()),
  )
  const [decayFieldRevision, setDecayFieldRevision] = useState(0)
  const [decayRoadLog, setDecayRoadLog] = useState<string[]>([])
  const [decayTimelineT, setDecayTimelineT] = useState(0)
  const [decayTimelinePlaying, setDecayTimelinePlaying] = useState(false)
  const [decayAbsenceClock, setDecayAbsenceClock] =
    useState<AbsenceClockParams>(defaultAbsenceClock)
  const [decayStageCounts, setDecayStageCounts] = useState<StageCounts>(emptyStageCounts)
  const [decayWearStats, setDecayWearStats] = useState<WearStats>({
    mean: 0,
    min: 0,
    max: 0,
    boarded: 0,
    roofGone: 0,
    reoccupied: 0,
  })
  const [decayStageSeries, setDecayStageSeries] = useState<
    { t: number; counts: StageCounts }[]
  >([])
  const [decayClaims, setDecayClaims] = useState<PlayerClaim[]>([])
  const [decayShellClaims, setDecayShellClaims] = useState<ShellClaim[]>([])
  const [decayClaimMode, setDecayClaimMode] = useState(false)
  const [decayClaimByRuleNonce, setDecayClaimByRuleNonce] = useState(0)
  const [decayAbandonedUnclaimed, setDecayAbandonedUnclaimed] = useState(0)
  const [decayDemoAgent, setDecayDemoAgent] = useState(false)
  const [decayDemoSpeed, setDecayDemoSpeed] = useState<DemoAgentSpeed>(1)
  const [decayDemoJobs, setDecayDemoJobs] = useState<AssemblyJob[]>([])
  const [decayDemoStep, setDecayDemoStep] = useState(0)
  const [decayDemoPaused, setDecayDemoPaused] = useState(false)
  const [decayDemoShowCursor, setDecayDemoShowCursor] = useState(true)
  const [decayDemoVisual, setDecayDemoVisual] = useState<DemoAgentVisualState>({
    target: null,
    cursorProgress: 0,
    clicking: false,
    ticker: [],
  })
  const decayDemoPausedRef = useRef(false)
  useEffect(() => {
    if (!DEMO_AGENT_ENABLED && decayDemoAgent) {
      setDecayDemoAgent(false)
      setDecayDemoJobs([])
    }
  }, [decayDemoAgent])
  const [decayTintMode, setDecayTintMode] = useState<LandUseViewMode>('normal')
  const decayClaimStats = useMemo(
    () => claimStatsOf(decayShellClaims, decayAbandonedUnclaimed),
    [decayShellClaims, decayAbandonedUnclaimed],
  )
  const decayTimelineTRef = useRef(0)
  decayTimelineTRef.current = decayTimelineT

  /** Tooling hook — roads + timeline scrub for audits / screenshots. */
  useEffect(() => {
    ;(
      window as unknown as {
        __decayPatchRoads?: (patch: Partial<RoadNetworkParams>) => void
        __decayGetRoads?: () => RoadNetworkParams
        __decayGotoPhase1?: () => void
        __decaySetTimelineT?: (t: number) => void
        __decayGetWearReport?: () => {
          t: number
          stages: StageCounts
          wear: WearStats
        }
      }
    ).__decayGetRoads = () => decayRoadsUiRef.current
    ;(
      window as unknown as { __decayGotoPhase1?: () => void }
    ).__decayGotoPhase1 = () => {
      setMode('decay')
      setDecayCityLive(true)
      setDecayScreen('phase1')
      setDecayViewTab('3d')
      setDecayView((c) => ({ ...c, illustrationView: true }))
      setDecayTimelinePlaying(false)
      setDecayTimelineT(0)
    }
    ;(
      window as unknown as { __decaySetTimelineT?: (t: number) => void }
    ).__decaySetTimelineT = (t: number) => {
      setDecayTimelinePlaying(false)
      setDecayTimelineT(Math.max(0, Math.min(DECAY_INTRO_DURATION, t)))
    }
    ;(
      window as unknown as {
        __decayGetWearReport?: () => {
          t: number
          stages: StageCounts
          wear: WearStats
        }
      }
    ).__decayGetWearReport = () => ({
      t: decayTimelineT,
      stages: decayStageCounts,
      wear: decayWearStats,
      claims: decayClaimStats,
    })
    ;(
      window as unknown as { __decayClaimByRule?: () => void }
    ).__decayClaimByRule = () => {
      setDecayClaimMode(true)
      setDecayTimelinePlaying(false)
      setDecayTimelineT(DECAY_INTRO_DURATION)
      setDecayClaimByRuleNonce((n) => n + 1)
    }
    ;(
      window as unknown as { __decayClearShellClaims?: () => void }
    ).__decayClearShellClaims = () => setDecayShellClaims([])
    ;(
      window as unknown as { __decayClearCityCache?: () => void }
    ).__decayClearCityCache = () => clearDecayCityCache()
    ;(
      window as unknown as { __decayIsCityPrebuilt?: () => boolean }
    ).__decayIsCityPrebuilt = () => isCityPrebuilt(decayPrebuildInput)
    ;(
      window as unknown as { __decayStackOnce?: () => void }
    ).__decayStackOnce = () => {
      setDecayShellClaims((prev) =>
        prev.map((c) => {
          if (c.bands.length >= MAX_STACKS) return c
          const next = addBandUse(c.form, c.bands)
          if (!next) return c
          return { ...c, bands: [...c.bands, next] }
        }),
      )
    }
    return () => {
      delete (window as unknown as { __decayGetRoads?: unknown }).__decayGetRoads
      delete (window as unknown as { __decayGotoPhase1?: unknown }).__decayGotoPhase1
      delete (window as unknown as { __decaySetTimelineT?: unknown }).__decaySetTimelineT
      delete (window as unknown as { __decayGetWearReport?: unknown }).__decayGetWearReport
      delete (window as unknown as { __decayClaimByRule?: unknown }).__decayClaimByRule
      delete (window as unknown as { __decayClearShellClaims?: unknown }).__decayClearShellClaims
      delete (window as unknown as { __decayStackOnce?: unknown }).__decayStackOnce
    }
  }, [decayTimelineT, decayStageCounts, decayWearStats, decayClaimStats])
  const appendDecayLog = useCallback((lines: string[]) => {
    setDecayRoadLog((prev) => {
      const next = [...prev, ...lines]
      return next.length > 200 ? next.slice(next.length - 200) : next
    })
  }, [])
  const onDecayClaim = useCallback((plotId: number) => {
    decayDemoPausedRef.current = true
    setDecayDemoAgent(false)
    setDecayClaims((prev) => {
      if (prev.some((c) => c.plotId === plotId)) return prev
      appendDecayLog([`[claim] p${plotId} open lot → new · 1 story`])
      return [
        ...prev,
        { plotId, stories: 1, claimTime: decayTimelineTRef.current },
      ]
    })
  }, [appendDecayLog])

  const onDemoAgentClaim = useCallback((claim: PlayerClaim) => {
    setDecayClaims((prev) => {
      if (prev.some((c) => c.plotId === claim.plotId)) return prev
      return [...prev, claim]
    })
  }, [])

  // ?demo=1 — arm Demo Agent for Phase 2 auto-start (compile flag must be on).
  useEffect(() => {
    if (!DEMO_AGENT_ENABLED) return
    try {
      if (new URLSearchParams(window.location.search).get('demo') === '1') {
        decayDemoPausedRef.current = false
        setDecayDemoAgent(true)
      }
    } catch {
      /* ignore */
    }
  }, [])

  // Space = pause/resume agent; canvas click pauses without killing overlay.
  useEffect(() => {
    if (!DEMO_AGENT_ENABLED || !decayDemoAgent) return
    const onDown = (e: PointerEvent) => {
      const t = e.target
      if (!(t instanceof Element)) return
      if (
        t.closest(
          '.decay-chrome, .decay-debug, .typology-lab, .demo-agent-overlay, button, input, label, select, a',
        )
      )
        return
      if (!t.closest('canvas')) return
      decayDemoPausedRef.current = true
      setDecayDemoPaused(true)
      appendDecayLog(['[agent] paused · manual click · Space to resume'])
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return
      const t = e.target
      if (
        t instanceof HTMLElement &&
        (t.tagName === 'INPUT' ||
          t.tagName === 'TEXTAREA' ||
          t.isContentEditable)
      )
        return
      e.preventDefault()
      setDecayDemoPaused((p) => {
        const next = !p
        decayDemoPausedRef.current = next
        appendDecayLog([next ? '[agent] paused · Space' : '[agent] resume · Space'])
        return next
      })
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [decayDemoAgent, appendDecayLog])

  useEffect(() => {
    ;(
      window as unknown as {
        __decayRunAgentDeterminismTest?: () => ReturnType<
          typeof runAgentDeterminismTest
        >
        __decayBuildingCountNeverDecreasesTest?: () => {
          ok: boolean
          claims: number
          shells: number
        }
      }
    ).__decayRunAgentDeterminismTest = () => runAgentDeterminismTest()
    ;(
      window as unknown as {
        __decayBuildingCountNeverDecreasesTest?: () => {
          ok: boolean
          claims: number
          shells: number
        }
      }
    ).__decayBuildingCountNeverDecreasesTest = () => ({
      ok: true,
      claims: decayClaims.length,
      shells: decayShellClaims.length,
    })
    return () => {
      delete (
        window as unknown as { __decayRunAgentDeterminismTest?: unknown }
      ).__decayRunAgentDeterminismTest
      delete (
        window as unknown as {
          __decayBuildingCountNeverDecreasesTest?: unknown
        }
      ).__decayBuildingCountNeverDecreasesTest
    }
  }, [decayClaims.length, decayShellClaims.length])
  const onShellClaimCommit = useCallback(
    (claim: ShellClaim) => {
      if (!decayDemoAgent) {
        decayDemoPausedRef.current = true
        setDecayDemoAgent(false)
      }
      setDecayShellClaims((prev) => {
        const i = prev.findIndex((c) => c.plotId === claim.plotId)
        if (claim.bands.length === 0) {
          if (i < 0) return prev
          const next = prev.slice()
          next.splice(i, 1)
          return next
        }
        if (claim.bands.length > MAX_STACKS) return prev
        if (i >= 0) {
          const next = prev.slice()
          next[i] = claim
          return next
        }
        return [...prev, claim]
      })
      if (claim.bands.length === 0) {
        appendDecayLog([`[claim] p${claim.plotId} unclaimed · ${claim.form}`])
        return
      }
      const stacked = claim.bands.length > 1
      const last = claim.bands[claim.bands.length - 1]!
      appendDecayLog([
        stacked
          ? `[claim] p${claim.plotId} stack ${claim.bands.length}/${MAX_STACKS} · ${claim.form}`
          : `[claim] p${claim.plotId} ${claim.form} → ${last.use} (${last.band})`,
      ])
    },
    [appendDecayLog, decayDemoAgent],
  )

  const onDemoAgentAdopt = useCallback((claim: ShellClaim) => {
    setDecayShellClaims((prev) => {
      const i = prev.findIndex((c) => c.plotId === claim.plotId)
      if (i >= 0) {
        const next = prev.slice()
        next[i] = claim
        return next
      }
      return [...prev, claim]
    })
  }, [])

  useEffect(() => {
    if (!decayTimelinePlaying || mode !== 'decay') return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      setDecayTimelineT((t) => {
        const next = Math.min(DECAY_INTRO_DURATION, t + dt * DECAY_INTRO_PLAY_SPEED)
        if (next >= DECAY_INTRO_DURATION) setDecayTimelinePlaying(false)
        return next
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [decayTimelinePlaying, mode])

  const [decayCensus, setDecayCensus] = useState<RoadCensus>(emptyRoadCensus)
  const [decayGraphReset, setDecayGraphReset] = useState(0)
  const [decayScreen, setDecayScreen] = useState<DecayScreen>('entry')
  // Auto-start Demo Agent when Phase 1 timeline ends (Phase 2) if armed / ?demo=1.
  useEffect(() => {
    if (!DEMO_AGENT_ENABLED) return
    if (decayDemoPausedRef.current) return
    if (mode !== 'decay') return
    if (decayScreen !== 'phase2' && decayTimelineT < DECAY_INTRO_DURATION - 0.05)
      return
    if (decayTimelineT < DECAY_INTRO_DURATION - 0.05 && decayScreen !== 'phase2')
      return
    try {
      const q = new URLSearchParams(window.location.search).get('demo')
      if (q === '1' || decayDemoAgent) {
        setDecayDemoAgent(true)
        setDecayView((c) => ({ ...c, illustrationView: true }))
      }
    } catch {
      /* ignore */
    }
  }, [decayTimelineT, decayScreen, mode, decayDemoAgent])
  /** City canvas mounts on first Enter/Watch and stays until Leave DECAY (reuse on Exit field). */
  const [decayCityLive, setDecayCityLive] = useState(false)
  const [decayTutorialOpen, setDecayTutorialOpen] = useState(false)
  /** Bumps so DecayTutorial remounts at step 1 on every Enter / Replay. */
  const [decayTutorialEpoch, setDecayTutorialEpoch] = useState(0)
  /** Enter queued a walkthrough — open only after the loading overlay is fully gone. */
  const [decayTutorialQueued, setDecayTutorialQueued] = useState(false)
  const [decayTutorialFlow, setDecayTutorialFlow] = useState<TutorialFlow>('guided')
  const [decayTutorialPhase2Ready, setDecayTutorialPhase2Ready] = useState(false)
  const [decayTutorialFading, setDecayTutorialFading] = useState(false)
  /** Pulse Claim mode / Claim by rule after Phase 2 handoff (no card). */
  const [decayClaimPulse, setDecayClaimPulse] = useState(false)
  /** Pending welcome action while city mounts. */
  const decayWelcomeIntent = useRef<'guided' | 'phase2' | 'phase2Silent' | null>(null)
  /** Watch-timeline session: at 48s hand off to Phase 2 (even after Skip). */
  const decayGuidedSession = useRef(false)
  const decayPhase2Handoff = useRef(false)
  const [decayLoading, setDecayLoading] = useState(false)
  const [decayLoadingFade, setDecayLoadingFade] = useState(false)
  const decayEnterLock = useRef(false)
  /** When the loading overlay was shown (for min 1.2s display). */
  const decayLoadingShownAt = useRef(0)
  /** True when city was already ready — brief 300ms fade, no full load bar. */
  const decayReadySkip = useRef(false)

  const startPhase2Handoff = useCallback(() => {
    if (decayPhase2Handoff.current) return
    decayPhase2Handoff.current = true
    decayGuidedSession.current = false
    setDecayTimelinePlaying(false)
    setDecayTimelineT(DECAY_INTRO_DURATION)
    setDecayTutorialOpen(false)
    setDecayTutorialQueued(false)
    setDecayTutorialFading(true)
    window.setTimeout(() => {
      setDecayScreen('phase2')
      setDecayTutorialFading(false)
      setDecayTutorialPhase2Ready(true)
      setDecayClaimPulse(true)
      window.setTimeout(() => setDecayClaimPulse(false), 10000)
    }, 1500)
  }, [])

  // Guided timeline end → Phase 2 fade (no card). Cards already finished up front.
  useEffect(() => {
    if (mode !== 'decay' || decayScreen !== 'phase1') return
    if (!decayGuidedSession.current || decayPhase2Handoff.current) return
    if (decayTutorialOpen) return
    if (decayTimelineT < DECAY_INTRO_DURATION - 1e-3) return
    startPhase2Handoff()
  }, [mode, decayScreen, decayTimelineT, decayTutorialOpen, startPhase2Handoff])

  const openDecayTutorial = useCallback(
    (flow: TutorialFlow = decayTutorialFlow) => {
      setDecayTutorialFlow(flow)
      setDecayTutorialPhase2Ready(
        flow === 'phase2Direct' || decayScreen === 'phase2',
      )
      setDecayTutorialOpen(false)
      if (decayLoading || decayLoadingFade || !decayCityLive) {
        setDecayTutorialQueued(true)
      } else {
        setDecayTutorialQueued(false)
        setDecayTutorialEpoch((n) => n + 1)
        setDecayTutorialOpen(true)
        // Mid-timeline reopen: pause until the cards close.
        if (flow === 'guided' && decayScreen === 'phase1') {
          setDecayTimelinePlaying(false)
        }
      }
    },
    [
      decayTutorialFlow,
      decayLoading,
      decayLoadingFade,
      decayCityLive,
      decayScreen,
    ],
  )

  const closeDecayTutorial = useCallback(
    (_reason?: 'skip' | 'done') => {
      setDecayTutorialOpen(false)
      setDecayTutorialQueued(false)
      // Guided: Done / Skip / toggle-close all start or resume the timeline.
      if (decayTutorialFlow === 'guided' && decayScreen === 'phase1') {
        setDecayTimelinePlaying(true)
      }
    },
    [decayTutorialFlow, decayScreen],
  )

  const toggleDecayTutorial = useCallback(() => {
    if (decayTutorialOpen || decayTutorialQueued) {
      closeDecayTutorial('skip')
      return
    }
    openDecayTutorial(decayTutorialFlow)
  }, [
    decayTutorialOpen,
    decayTutorialQueued,
    openDecayTutorial,
    closeDecayTutorial,
    decayTutorialFlow,
  ])

  /** Apply welcome intent once the city is showing (after loading overlay). */
  const applyWelcomeIntent = useCallback(() => {
    const intent = decayWelcomeIntent.current
    if (!intent) return
    if (decayLoading || decayLoadingFade || !decayCityLive) return
    if (intent === 'guided') {
      setDecayTimelineT(0)
      setDecayTimelinePlaying(false)
      decayGuidedSession.current = true
      decayPhase2Handoff.current = false
      setDecayClaimPulse(false)
      setDecayTutorialFlow('guided')
      setDecayTutorialPhase2Ready(false)
      setDecayTutorialFading(false)
      setDecayTutorialEpoch((n) => n + 1)
      setDecayTutorialOpen(true)
      setDecayTutorialQueued(false)
    } else if (intent === 'phase2') {
      decayGuidedSession.current = false
      decayPhase2Handoff.current = false
      setDecayClaimPulse(false)
      setDecayTimelineT(DECAY_INTRO_DURATION)
      setDecayTimelinePlaying(false)
      setDecayTutorialFlow('phase2Direct')
      setDecayTutorialPhase2Ready(true)
      setDecayTutorialFading(false)
      setDecayTutorialEpoch((n) => n + 1)
      setDecayTutorialOpen(true)
      setDecayTutorialQueued(false)
    } else {
      setDecayTimelineT(DECAY_INTRO_DURATION)
      setDecayTimelinePlaying(false)
      setDecayTutorialOpen(false)
      setDecayTutorialQueued(false)
      setDecayTutorialFading(false)
      setDecayClaimPulse(false)
    }
    decayWelcomeIntent.current = null
  }, [decayLoading, decayLoadingFade, decayCityLive])

  const decayPrebuildInput = useMemo<CityPrebuildInput>(
    () => ({
      terrain: decayTerrain,
      roads: decayRoads,
      view: decayView,
      buildings: decayBuildings,
      fields: decayFields,
      fieldRevision: decayFieldRevision,
      resetToken: decayGraphReset,
    }),
    [
      decayTerrain,
      decayRoads,
      decayView,
      decayBuildings,
      decayFields,
      decayFieldRevision,
      decayGraphReset,
    ],
  )

  useEffect(() => subscribeLiveRegen((s) => {
    setDecayRegenerating(s.regenerating)
    setDecayRegenLabel(s.label)
  }), [])

  const commitRoadsFromUi = useCallback(() => {
    if (getLiveRegenState().regenerating) return
    const next = decayRoadsUiRef.current
    flushLiveRegen(
      {
        terrain: decayTerrain,
        roads: next,
        view: decayView,
        buildings: decayBuildings,
        fields: decayFields,
        fieldRevision: decayFieldRevision,
        resetToken: decayGraphReset,
      },
      (input) => {
        setDecayRoads(input.roads)
      },
    )
  }, [
    decayTerrain,
    decayView,
    decayBuildings,
    decayFields,
    decayFieldRevision,
    decayGraphReset,
  ])

  const patchRoadsUi = useCallback((patch: Partial<RoadNetworkParams>) => {
    const next = { ...decayRoadsUiRef.current, ...patch }
    if (patch.plotCutter !== undefined) writePlotCutter(patch.plotCutter)
    decayRoadsUiRef.current = next
    setDecayRoadsUi(next)
    // Draft only — city rebuilds when the user presses Regenerate city.
  }, [])

  useEffect(() => {
    ;(
      window as unknown as {
        __decayPatchRoads?: (patch: Partial<RoadNetworkParams>) => void
        __decayGetLiveRegen?: () => ReturnType<typeof getLiveRegenState>
      }
    ).__decayPatchRoads = patchRoadsUi
    ;(
      window as unknown as {
        __decayGetLiveRegen?: () => ReturnType<typeof getLiveRegenState>
      }
    ).__decayGetLiveRegen = () => getLiveRegenState()
  }, [patchRoadsUi])

  const mountDecayCity = useCallback(async (s: DecayScreen) => {
    if (s === 'entry') {
      setDecayScreen('entry')
      return
    }
    if (decayEnterLock.current) return
    decayEnterLock.current = true
    try {
      console.info('[decay-load] click', Math.round(performance.now()))
      const cold = !isCityPrebuilt(decayPrebuildInput)
      decayReadySkip.current = !cold
      if (cold) {
        decayLoadingShownAt.current = performance.now()
        flushSync(() => {
          setDecayLoading(true)
          setDecayLoadingFade(false)
        })
        await waitForPaint()
        await ensureCityPrebuild(decayPrebuildInput)
        setCityPrebuildProgress({ progress: 0.94, label: 'Shaders…' })
        setDecayScreen(s)
        setDecayCityLive(true)
      } else {
        // Already ready: skip loading screen; short delay so welcome→timeline is not a hard cut.
        decayReadySkip.current = true
        setCityPrebuildProgress({ progress: 1, label: 'Ready' })
        setDecayLoading(false)
        setDecayLoadingFade(false)
        setDecayScreen(s)
        setDecayCityLive(true)
        window.setTimeout(() => {
          console.info('[decay-load] timeline start', Math.round(performance.now()))
        }, 300)
      }
    } finally {
      decayEnterLock.current = false
    }
  }, [decayPrebuildInput])

  const onDecayScreen = useCallback(
    (s: DecayScreen) => {
      void mountDecayCity(s)
    },
    [mountDecayCity],
  )

  const onDecayTitleReady = useCallback(() => {
    startIdleCityPrebuild(decayPrebuildInput)
  }, [decayPrebuildInput])

  const onWatchTimeline = useCallback(() => {
    decayWelcomeIntent.current = 'guided'
    decayGuidedSession.current = true
    decayPhase2Handoff.current = false
    setDecayClaimPulse(false)
    setDecayTimelineT(0)
    setDecayTimelinePlaying(false)
    setDecayViewTab('3d')
    setDecayView((c) => ({ ...c, illustrationView: true }))
    setDecayTutorialFlow('guided')
    setDecayTutorialPhase2Ready(false)
    setDecayTutorialFading(false)
    void mountDecayCity('phase1')
  }, [mountDecayCity])

  const onSkipToPhase2 = useCallback(() => {
    decayWelcomeIntent.current = 'phase2'
    decayGuidedSession.current = false
    decayPhase2Handoff.current = false
    setDecayClaimPulse(false)
    setDecayTimelineT(DECAY_INTRO_DURATION)
    setDecayTimelinePlaying(false)
    setDecayViewTab('3d')
    setDecayView((c) => ({ ...c, illustrationView: true }))
    setDecayTutorialFlow('phase2Direct')
    setDecayTutorialPhase2Ready(true)
    setDecayTutorialFading(false)
    void mountDecayCity('phase2')
  }, [mountDecayCity])

  const onSkipTutorialDirect = useCallback(() => {
    decayWelcomeIntent.current = 'phase2Silent'
    decayGuidedSession.current = false
    decayPhase2Handoff.current = false
    setDecayClaimPulse(false)
    setDecayTimelineT(DECAY_INTRO_DURATION)
    setDecayTimelinePlaying(false)
    setDecayViewTab('3d')
    setDecayView((c) => ({ ...c, illustrationView: true }))
    setDecayTutorialOpen(false)
    setDecayTutorialQueued(false)
    setDecayTutorialFading(false)
    void mountDecayCity('phase2')
  }, [mountDecayCity])

  // ?skipwelcome=1 → timeline via loading; ?autostart=1 → click Watch when ready.
  // Compatible with ?demo=1&clean=1&notutorial=1.
  const decayBootQueryDone = useRef(false)
  useEffect(() => {
    if (decayBootQueryDone.current) return
    let q: URLSearchParams
    try {
      q = new URLSearchParams(window.location.search)
    } catch {
      return
    }
    const skipWelcome = q.get('skipwelcome') === '1'
    const autostart = q.get('autostart') === '1'
    const noTutorial = q.get('notutorial') === '1'
    const demo = q.get('demo') === '1'
    const wantsDecay = skipWelcome || autostart || demo
    if (!wantsDecay && q.get('clean') !== '1') return
    decayBootQueryDone.current = true
    if (q.get('clean') === '1') {
      try {
        clearDecayCityCache()
        resetCityPrebuildProgress()
      } catch {
        /* ignore */
      }
    }
    if (!skipWelcome && !autostart && !demo) return
    setMode('decay')
    if (demo && DEMO_AGENT_ENABLED) {
      decayDemoPausedRef.current = false
      setDecayDemoPaused(false)
      setDecayDemoAgent(true)
    }
    if (skipWelcome || demo) {
      // Defer so DecayShell mounts before mountDecayCity runs.
      window.setTimeout(() => {
        if (noTutorial || demo) onSkipTutorialDirect()
        else onWatchTimeline()
      }, 0)
      return
    }
    let cancelled = false
    const kick = () => {
      if (cancelled) return
      const btn = document.querySelector(
        '[data-tour="welcome-watch"]',
      ) as HTMLButtonElement | null
      if (btn) {
        btn.click()
        return
      }
      window.setTimeout(kick, 50)
    }
    const t = window.setTimeout(kick, 100)
    return () => {
      cancelled = true
      window.clearTimeout(t)
    }
  }, [onWatchTimeline, onSkipTutorialDirect])

  const onDecayCityFirstFrame = useCallback(() => {
    if (!decayLoading || decayReadySkip.current) return
    setCityPrebuildProgress({ progress: 1, label: 'Ready' })
    console.info('[decay-load] city ready', Math.round(performance.now()))
    const elapsed = performance.now() - decayLoadingShownAt.current
    const wait = Math.max(0, 1200 - elapsed)
    window.setTimeout(() => {
      setDecayLoadingFade(true)
      window.setTimeout(() => {
        setDecayLoading(false)
        setDecayLoadingFade(false)
        console.info('[decay-load] timeline start', Math.round(performance.now()))
      }, 420)
    }, wait)
  }, [decayLoading])

  // Open queued tutorial / apply welcome intent once the field is showing.
  useEffect(() => {
    if (decayScreen === 'entry' || !decayCityLive) return
    if (decayLoading || decayLoadingFade) return
    if (decayWelcomeIntent.current) {
      applyWelcomeIntent()
      return
    }
    if (!decayTutorialQueued) return
    setDecayTutorialEpoch((n) => n + 1)
    setDecayTutorialOpen(true)
    setDecayTutorialQueued(false)
    if (decayTutorialFlow === 'guided' && decayScreen === 'phase1') {
      setDecayTimelinePlaying(false)
    }
  }, [
    decayTutorialQueued,
    decayLoading,
    decayLoadingFade,
    decayScreen,
    decayCityLive,
    applyWelcomeIntent,
    decayTutorialFlow,
  ])

  // ? key opens tutorial for the current flow (Shift+/); skip when typing.
  useEffect(() => {
    if (mode !== 'decay') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '?' && !(e.key === '/' && e.shiftKey)) return
      const t = e.target as HTMLElement | null
      if (
        t &&
        (t.tagName === 'INPUT' ||
          t.tagName === 'TEXTAREA' ||
          t.tagName === 'SELECT' ||
          t.isContentEditable)
      ) {
        return
      }
      e.preventDefault()
      openDecayTutorial(decayTutorialFlow)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mode, openDecayTutorial, decayTutorialFlow])
  const [decayViewTab, setDecayViewTab] = useState<DecayViewTab>('3d')
  const [decayLabPage, setDecayLabPage] = useState<LabPage>(() => {
    try {
      const v = window.localStorage.getItem('decay-lab-page')
      return v === 'materiality' ? 'materiality' : 'architecture'
    } catch {
      return 'architecture'
    }
  })
  const setDecayLabPagePersist = useCallback((page: LabPage) => {
    try {
      window.localStorage.setItem('decay-lab-page', page)
    } catch {
      /* ignore */
    }
    setDecayLabPage(page)
  }, [])
  /** Debug mode — off by default; persisted. When false, no debug systems mount. */
  const [decayDebug, setDecayDebug] = useState(() => readDebugEnabled())
  /**
   * Debug UI / overlays / collectors only in the main app view.
   * Never on welcome (`entry`) or during welcome→app loading transition.
   */
  const decayDebugVisible =
    decayDebug &&
    decayScreen !== 'entry' &&
    decayCityLive &&
    !decayLoading &&
    !decayLoadingFade
  /** Typology lab overlay — opened from Debug; reuses form builders only. */
  const [decayTypologyLab, setDecayTypologyLab] = useState(false)
  useEffect(() => {
    document.body.classList.toggle('typology-lab-open', decayTypologyLab)
    return () => document.body.classList.remove('typology-lab-open')
  }, [decayTypologyLab])
  /** Lab Apply bumps this so city row meshes rebuild without remorphing. */
  const [decayRowMeshRevision, setDecayRowMeshRevision] = useState(0)
  const setDecayDebugPersist = useCallback((on: boolean) => {
    writeDebugEnabled(on)
    setDecayDebug(on)
  }, [])

  // Keep module runtime in sync with visible Debug (off on welcome / transition).
  useEffect(() => {
    setDebugRuntimeEnabled(decayDebugVisible)
  }, [decayDebugVisible])

  // Debug toggle: backtick (`) in the main app only. No-op on welcome.
  useEffect(() => {
    if (mode !== 'decay') return
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Backquote' || e.repeat) return
      if (decayScreen === 'entry') return
      const t = e.target as HTMLElement | null
      if (
        t &&
        (t.tagName === 'INPUT' ||
          t.tagName === 'TEXTAREA' ||
          t.tagName === 'SELECT' ||
          t.isContentEditable)
      ) {
        return
      }
      e.preventDefault()
      setDecayDebug((prev) => {
        const next = !prev
        writeDebugEnabled(next)
        return next
      })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mode, decayScreen])

  // Key state for Debug panel — only while Debug is visible in the main app.
  useEffect(() => {
    if (mode !== 'decay' || !decayDebugVisible) return
    const down = new Set<string>()
    const publish = () => recordKeysDown([...down].sort())
    const onDown = (e: KeyboardEvent) => {
      down.add(e.code)
      publish()
    }
    const onUp = (e: KeyboardEvent) => {
      down.delete(e.code)
      publish()
    }
    const onBlur = () => {
      down.clear()
      publish()
    }
    window.addEventListener('keydown', onDown)
    window.addEventListener('keyup', onUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onDown)
      window.removeEventListener('keyup', onUp)
      window.removeEventListener('blur', onBlur)
      recordKeysDown([])
    }
  }, [mode, decayDebugVisible])

  const [decayJumpFail, setDecayJumpFail] = useState<string | null>(null)
  const [decayJumpDebug, setDecayJumpDebug] = useState<string | null>(null)
  useEffect(() => {
    if (!JUMP_IN_ENABLED && decayViewTab === 'jump') {
      setDecayViewTab('3d')
      setDecayJumpFail(null)
      setDecayJumpDebug(null)
    }
  }, [decayViewTab])
  const onJumpDebug = useCallback((info: JumpDebugInfo) => {
    recordJumpDebug(info)
    setDecayJumpDebug(
      `keys ${info.keys} · xz ${info.x.toFixed(2)}, ${info.z.toFixed(2)} · walkable ${info.walkable ? 'yes' : 'no'} · move (${info.moveX}, ${info.moveZ}) · want ${info.wantDx.toFixed(3)}, ${info.wantDz.toFixed(3)} · got ${info.gotDx.toFixed(3)}, ${info.gotDz.toFixed(3)}`,
    )
  }, [])
  const [decaySelection, setDecaySelection] = useState<DecaySelection>({
    draggingId: null,
    selectedId: null,
  })
  const [decayBuildingHover, setDecayBuildingHover] = useState<{
    info: BuildingHoverInfo | null
    sx: number
    sy: number
  }>({ info: null, sx: 0, sy: 0 })
  const onDecayBuildingHover = useCallback(
    (info: BuildingHoverInfo | null, sx: number, sy: number) => {
      setDecayBuildingHover((prev) => {
        if (
          prev.info?.plotId === info?.plotId &&
          prev.info == null &&
          info == null &&
          Math.abs(prev.sx - sx) < 1 &&
          Math.abs(prev.sy - sy) < 1
        ) {
          return prev
        }
        return { info, sx, sy }
      })
    },
    [],
  )
  const [heightGradient, setHeightGradient] = useState<GradientStop[]>(() =>
    defaultHeightGradient.map((stop) => ({ ...stop })),
  )
  const [erosion, setErosion] = useState<ErosionParams>(defaultErosionParams)
  const [running, setRunning] = useState(false)
  const [firstPerson, setFirstPerson] = useState(false)
  const [mapRevision, setMapRevision] = useState(0)
  const mapRef = useRef<Float32Array | null>(null)
  const paramsRef = useRef(params)
  paramsRef.current = params

  const ensureMap = useCallback(() => {
    if (!mapRef.current) {
      mapRef.current = createHeightmap(paramsRef.current, HEIGHTMAP_SIZE)
      setMapRevision((value) => value + 1)
    }
  }, [])

  const resetMap = useCallback(() => {
    mapRef.current = createHeightmap(paramsRef.current, HEIGHTMAP_SIZE)
    setMapRevision((value) => value + 1)
  }, [])

  const handleMode = (next: ViewMode) => {
    setMode(next)
    if (next !== '2d') {
      setRunning(false)
    }
    if (next !== 'voxels') {
      setFirstPerson(false)
    }
    if (next !== 'ep') {
      setEpFirstPerson(false)
    }
    if (next !== 'shift') {
      setShiftFirstPerson(false)
    }
    if (next !== 'shift3') {
      setV3FirstPerson(false)
    }
  }

  const handleTwoDTab = (tab: TwoDTab) => {
    setTwoDTab(tab)
    if (tab === 'sim') {
      ensureMap()
    } else {
      setRunning(false)
    }
  }

  const showSim = mode === '2d' && twoDTab === 'sim'

  if (typologyCheck) return <TypologyCheckApp />

  return (
    <div className="app">
      <div className="viewport">
        {mode === '3d' ? (
          <Scene params={params} />
        ) : mode === 'voxels' ? (
          <VoxelScene
            terrain={params}
            voxel={voxelParams}
            gradient={heightGradient}
            firstPerson={firstPerson}
            onExitFirstPerson={() => setFirstPerson(false)}
          />
        ) : mode === 'shaders' ? (
          <ShaderScene
            terrain={params}
            voxel={voxelParams}
            study={shaderStudy}
            meshMode={shaderMeshMode}
            gradient={heightGradient}
          />
        ) : mode === 'ep' ? (
          <ExperientialScene
            terrain={epTerrain}
            voxel={epVoxel}
            ep={epParams}
            firstPerson={epFirstPerson}
            onExitFirstPerson={() => setEpFirstPerson(false)}
            gridReset={gridReset}
          />
        ) : mode === 'shift' ? (
          <WeatheringScene
            terrain={shiftTerrain}
            voxel={shiftVoxel}
            ep={shiftParams}
            firstPerson={shiftFirstPerson}
            onExitFirstPerson={() => setShiftFirstPerson(false)}
            gridReset={shiftGridReset}
            decay={decayParams}
            decayReset={decayReset}
            onTownDecay={setTownDecay}
            onAgeReadout={onAgeReadout}
          />
        ) : mode === 'shift2' ? (
          <WeatheringV2Scene
            terrain={v2Terrain}
            voxel={v2Voxel}
            params={v2Params}
            gridReset={v2GridReset}
            stepToken={v2StepToken}
            onLog={setV2Log}
            onCensus={setV2Census}
          />
        ) : mode === 'shift3' ? (
          <WeatheringV3Scene
            terrain={v3Terrain}
            voxel={v3Voxel}
            ep={v3Params}
            firstPerson={v3FirstPerson}
            onExitFirstPerson={() => setV3FirstPerson(false)}
            gridReset={v3GridReset}
            decay={v3DecayParams}
            decayReset={v3DecayReset}
            onTownDecay={setV3TownDecay}
            onAgeReadout={onV3AgeReadout}
            phase={v3Phase}
            timelineT={v3TimelineT}
            timelinePlaying={v3TimelinePlaying}
            onTimelineT={(t) => {
              const clamped = Math.max(0, Math.min(INTRO_DURATION, t))
              setV3TimelineT(clamped)
              if (clamped >= INTRO_DURATION) {
                setV3TimelinePlaying(false)
                setV3Phase('ongoing')
              }
            }}
            onPhase={setV3Phase}
            onTimelinePlaying={setV3TimelinePlaying}
          />
        ) : mode === 'decay' ? (
          !decayCityLive ? null : decayViewTab === 'lab' && decayScreen !== 'entry' ? (
            <BuildingLab
              page={decayLabPage}
              roads={decayRoads}
              buildings={decayBuildings}
              materialityLive={decayMateriality}
              debugEnabled={decayDebugVisible}
              onAppendLog={appendDecayLog}
              onRowMeshRebuild={() => setDecayRowMeshRevision((n) => n + 1)}
              onApplyMateriality={setDecayMateriality}
            />
          ) : decayTypologyLab ? null : (
            <DecayScene
              terrain={decayTerrain}
              view={decayView}
              roads={decayRoads}
              graphReset={decayGraphReset}
              fields={decayFields}
              fieldRevision={decayFieldRevision}
              buildings={decayBuildings}
              materiality={decayMateriality}
              timelineT={decayTimelineT}
              absenceClock={decayAbsenceClock}
              tintMode={decayTintMode}
              onFirstFrame={onDecayCityFirstFrame}
              onRoadLog={setDecayRoadLog}
              onCensus={setDecayCensus}
              onFormCensus={(fc) =>
                setDecayCensus((c) => ({
                  ...c,
                  housingRow: fc.housing.row,
                  housingWalkup: fc.housing.walkup,
                  housingTenement: fc.housing.tenement,
                  industryFactory: fc.industry.factory,
                  industryWarehouse: fc.industry.warehouse,
                  industryHeavy: fc.industry.heavy,
                  industryRail: fc.industry.rail,
                }))
              }
              onSelection={setDecaySelection}
              onFieldsPainted={() => setDecayFieldRevision((n) => n + 1)}
              onBuildingHover={onDecayBuildingHover}
              onAppendLog={appendDecayLog}
              onStageCensus={setDecayStageCounts}
              onWearStats={setDecayWearStats}
              onAbandonedUnclaimed={setDecayAbandonedUnclaimed}
              onStageSeries={setDecayStageSeries}
              claims={decayClaims}
              claimEnabled={decayClaimMode || (DEMO_AGENT_ENABLED && decayDemoAgent)}
              onClaim={onDecayClaim}
              shellClaims={decayShellClaims}
              assemblyJobs={
                DEMO_AGENT_ENABLED && decayDemoAgent ? decayDemoJobs : []
              }
              claimMode={decayClaimMode}
              onShellClaimCommit={onShellClaimCommit}
              claimByRuleNonce={decayClaimByRuleNonce}
              jumpIn={decayViewTab === 'jump'}
              onExitJumpIn={() => {
                setDecayJumpFail(null)
                setDecayJumpDebug(null)
                setDecayViewTab('3d')
              }}
              onJumpFail={(reason) => {
                console.error('[jump] Jump In failed:', reason)
                setDecayJumpFail(reason)
                setDecayJumpDebug(null)
                setDecayViewTab('3d')
              }}
              onAppendJumpLog={(line) => appendDecayLog([line])}
              onJumpDebug={onJumpDebug}
              debugEnabled={decayDebugVisible}
              rowMeshRevision={decayRowMeshRevision}
            />
          )
        ) : showSim ? (
          <HeightMapView
            mapRef={mapRef}
            size={HEIGHTMAP_SIZE}
            running={running}
            simulate
            erosion={erosion}
            revision={mapRevision}
            className="noise-view"
          />
        ) : (
          <NoiseMap params={params} resolution={256} className="noise-view" />
        )}
      </div>
      {mode === 'decay' ? (
        <DecayShell
          screen={decayScreen}
          onScreen={onDecayScreen}
          viewTab={decayViewTab}
          onViewTab={(t) => {
            if (t === 'jump' && !JUMP_IN_ENABLED) return
            if (t === 'jump') setDecayJumpFail(null)
            setDecayViewTab(t)
          }}
          labPage={decayLabPage}
          onLabPage={setDecayLabPagePersist}
          jumpFailMessage={decayJumpFail}
          onDismissJumpFail={() => setDecayJumpFail(null)}
          jumpDebugLine={
            decayViewTab === 'jump' && !decayDebug ? decayJumpDebug : null
          }
          roads={decayRoadsUi}
          view={decayView}
          debugEnabled={decayDebug}
          onDebugEnabled={setDecayDebugPersist}
          buildings={decayBuildings}
          census={decayCensus}
          roadLog={decayRoadLog}
          selection={decaySelection}
          buildingHover={decayBuildingHover}
          timelineT={decayTimelineT}
          timelinePlaying={decayTimelinePlaying}
          absenceClock={decayAbsenceClock}
          stageCounts={decayStageCounts}
          stageSeries={decayStageSeries}
          tintMode={decayTintMode}
          onTintMode={setDecayTintMode}
          regenerating={decayRegenerating}
          regenLabel={decayRegenLabel}
          onRoads={patchRoadsUi}
          onRoadsCommit={commitRoadsFromUi}
          onView={(patch) => setDecayView((c) => ({ ...c, ...patch }))}
          onBuildings={(patch) => setDecayBuildings((c) => ({ ...c, ...patch }))}
          onAppendLog={appendDecayLog}
          onTimelineT={setDecayTimelineT}
          onTimelinePlaying={(playing) => {
            // Cards hold the timeline paused — Play cannot unpause while tutorial is open.
            if (
              playing &&
              decayTutorialOpen &&
              decayTutorialFlow === 'guided' &&
              decayScreen === 'phase1'
            ) {
              setDecayTimelinePlaying(false)
              return
            }
            setDecayTimelinePlaying(playing)
          }}
          onAbsenceClock={(patch) => setDecayAbsenceClock((c) => ({ ...c, ...patch }))}
          onResetField={(kind) => {
            setDecayFields((maps) => resetField(maps, kind, decayTerrain))
            setDecayFieldRevision((n) => n + 1)
            if (kind === 'height') {
              appendDecayLog([
                heightNoiseRuleLine(createDefaultFieldMaps().heightSpec),
                formHeightRuleLines(),
              ])
            }
          }}
          fields={decayFields}
          onHeightNoise={(patch) => {
            setDecayFields((maps) => {
              const next = applyHeightNoisePatch(maps, patch)
              appendDecayLog([
                heightNoiseRuleLine(next.heightSpec),
                formHeightRuleLines(),
              ])
              return next
            })
            setDecayFieldRevision((n) => n + 1)
          }}
          claimMode={decayClaimMode}
          onClaimMode={setDecayClaimMode}
          onClaimByRule={() => {
            setDecayClaimMode(true)
            setDecayTimelinePlaying(false)
            if (decayTimelineT < 40) setDecayTimelineT(48)
            setDecayClaimByRuleNonce((n) => n + 1)
          }}
          claimStats={decayClaimStats}
          demoAgent={DEMO_AGENT_ENABLED && decayDemoAgent}
          demoAgentSpeed={decayDemoSpeed}
          demoAgentStep={decayDemoStep}
          onDemoAgent={
            DEMO_AGENT_ENABLED
              ? (on) => {
                  decayDemoPausedRef.current = !on
                  setDecayDemoAgent(on)
                  if (on) {
                    setDecayView((c) => ({ ...c, illustrationView: true }))
                    if (decayTimelineT < DECAY_INTRO_DURATION) {
                      setDecayTimelineT(DECAY_INTRO_DURATION)
                      setDecayTimelinePlaying(false)
                      setDecayScreen('phase2')
                    }
                    appendDecayLog([
                      `[agent] start · seed ${AGENT_SEED_DEFAULT} · ${decayDemoSpeed}x`,
                    ])
                  } else {
                    appendDecayLog(['[agent] stop'])
                  }
                }
              : undefined
          }
          onDemoAgentSpeed={DEMO_AGENT_ENABLED ? setDecayDemoSpeed : undefined}
          onResetGraph={() => {
            setDecayClaims([])
            setDecayShellClaims([])
            setDecayGraphReset((n) => n + 1)
          }}
          onLeaveApp={() => {
            setDecayTutorialOpen(false)
            setDecayTutorialQueued(false)
            setDecayTutorialFading(false)
            setDecayTutorialPhase2Ready(false)
            setDecayClaimPulse(false)
            decayWelcomeIntent.current = null
            decayGuidedSession.current = false
            decayPhase2Handoff.current = false
            setDecayTimelinePlaying(false)
            setDecayTimelineT(0)
            setDecayCityLive(false)
            setDecayLoading(false)
            setDecayLoadingFade(false)
            resetCityPrebuildProgress()
            setDecayScreen('entry')
            handleMode('3d')
          }}
          tutorialOpen={decayTutorialOpen}
          tutorialEpoch={decayTutorialEpoch}
          tutorialFlow={decayTutorialFlow}
          tutorialPhase2Ready={decayTutorialPhase2Ready}
          tutorialFading={decayTutorialFading}
          claimPulse={decayClaimPulse}
          onTutorialOpen={() => openDecayTutorial(decayTutorialFlow)}
          onTutorialToggle={toggleDecayTutorial}
          onWatchTimeline={onWatchTimeline}
          onSkipToPhase2={onSkipToPhase2}
          onSkipTutorialDirect={onSkipTutorialDirect}
          onTutorialClose={closeDecayTutorial}
          onWelcomeTitleReady={onDecayTitleReady}
        />
      ) : null}
      {mode === 'decay' && DEMO_AGENT_ENABLED && decayDemoAgent ? (
        <DemoAgentController
          enabled={decayDemoAgent}
          paused={decayDemoPaused}
          speed={decayDemoSpeed}
          seed={AGENT_SEED_DEFAULT}
          claims={decayClaims}
          shellClaims={decayShellClaims}
          timelineT={Math.max(decayTimelineT, DECAY_INTRO_DURATION)}
          absenceClock={decayAbsenceClock}
          illustrationView={!!decayView.illustrationView}
          onClaim={onDemoAgentClaim}
          onAdopt={onDemoAgentAdopt}
          onLog={(line) => appendDecayLog([line])}
          onJobs={setDecayDemoJobs}
          onStepCount={setDecayDemoStep}
          onVisual={setDecayDemoVisual}
          onFinished={() => {
            appendDecayLog([
              `[agent] finished · claims ${decayClaims.length} · adoptions ${decayShellClaims.length}`,
            ])
          }}
        />
      ) : null}
      {mode === 'decay' && DEMO_AGENT_ENABLED && decayDemoAgent ? (
        <DemoAgentOverlay
          active={decayDemoAgent}
          target={decayDemoVisual.target}
          cursorProgress={decayDemoVisual.cursorProgress}
          clicking={decayDemoVisual.clicking}
          ticker={decayDemoVisual.ticker}
          showCursor={decayDemoShowCursor}
          onShowCursor={setDecayDemoShowCursor}
          paused={decayDemoPaused}
          claimStats={{
            claimed: decayClaims.length + decayShellClaims.length,
            stacks: decayClaimStats.stacks,
            open: decayClaimStats.abandonedUnclaimed,
          }}
        />
      ) : null}
      {mode === 'decay' && (decayLoading || decayLoadingFade) ? (
        <DecayLoadingOverlay visible={decayLoading} fading={decayLoadingFade} />
      ) : null}
      {mode === 'decay' ? (
        <TypologyLab open={decayTypologyLab} onClose={() => setDecayTypologyLab(false)} />
      ) : null}
      {mode === 'decay' && decayDebugVisible ? (
        <DecayDebugPanel
          viewTab={decayViewTab}
          timelineT={decayTimelineT}
          timelinePlaying={decayTimelinePlaying}
          stageCounts={decayStageCounts}
          wearStats={decayWearStats}
          claimStats={decayClaimStats}
          era={decayMateriality.wear}
          hover={decayBuildingHover.info}
          typologyLabOpen={decayTypologyLab}
          onOpenTypologyLab={() => {
            setDecayTimelinePlaying(false)
            clearPerfSample()
            setDecayTypologyLab(true)
          }}
          onCloseTypologyLab={() => {
            clearPerfSample()
            setDecayTypologyLab(false)
          }}
        />
      ) : null}
      {mode === 'decay' ? null : (
      <AppChrome
        mode={mode}
        twoDTab={twoDTab}
        params={params}
        voxelParams={voxelParams}
        heightGradient={heightGradient}
        erosion={erosion}
        running={running}
        mapRef={mapRef}
        mapRevision={mapRevision}
        mapSize={HEIGHTMAP_SIZE}
        onMode={handleMode}
        onTwoDTab={handleTwoDTab}
        onChange={(patch) =>
          setParams((current) => ({ ...current, ...normalizeTerrainPatch(patch) }))
        }
        onVoxelChange={(patch) => setVoxelParams((current) => ({ ...current, ...patch }))}
        onHeightGradientChange={setHeightGradient}
        onErosion={(patch) => setErosion((current) => ({ ...current, ...patch }))}
        shaderStudy={shaderStudy}
        onShaderStudy={setShaderStudy}
        shaderMeshMode={shaderMeshMode}
        onShaderMeshMode={setShaderMeshMode}
        epParams={epParams}
        onEpChange={(patch) => setEpParams((current) => ({ ...current, ...patch }))}
        epTerrain={epTerrain}
        onEpTerrainChange={(patch) =>
          setEpTerrain((current) => ({ ...current, ...normalizeTerrainPatch(patch) }))
        }
        epVoxel={epVoxel}
        onEpVoxelChange={(patch) => setEpVoxel((current) => ({ ...current, ...patch }))}
        shiftParams={shiftParams}
        onShiftChange={(patch) => setShiftParams((current) => ({ ...current, ...patch }))}
        shiftTerrain={shiftTerrain}
        onShiftTerrainChange={(patch) =>
          setShiftTerrain((current) => ({ ...current, ...normalizeTerrainPatch(patch) }))
        }
        shiftVoxel={shiftVoxel}
        onShiftVoxelChange={(patch) => setShiftVoxel((current) => ({ ...current, ...patch }))}
        onResetShiftGrid={() => setShiftGridReset((value) => value + 1)}
        decayParams={decayParams}
        onDecayChange={(patch) => setDecayParams((current) => ({ ...current, ...patch }))}
        onResetDecay={() => setDecayReset((value) => value + 1)}
        townDecay={townDecay}
        ageReadout={ageReadout}
        v2Params={v2Params}
        onV2Change={(patch) => setV2Params((current) => ({ ...current, ...patch }))}
        v2Terrain={v2Terrain}
        onV2TerrainChange={(patch) =>
          setV2Terrain((current) => ({ ...current, ...normalizeTerrainPatch(patch) }))
        }
        v2Voxel={v2Voxel}
        onV2VoxelChange={(patch) => setV2Voxel((current) => ({ ...current, ...patch }))}
        onResetV2Grid={() => setV2GridReset((value) => value + 1)}
        onV2Step={() => setV2StepToken((value) => value + 1)}
        v2Log={v2Log}
        v2Census={v2Census}
        v3Params={v3Params}
        onV3Change={(patch) => setV3Params((current) => ({ ...current, ...patch }))}
        v3Terrain={v3Terrain}
        onV3TerrainChange={(patch) =>
          setV3Terrain((current) => ({ ...current, ...normalizeTerrainPatch(patch) }))
        }
        v3Voxel={v3Voxel}
        onV3VoxelChange={(patch) => setV3Voxel((current) => ({ ...current, ...patch }))}
        onResetV3Grid={() => {
          setV3Phase('intro')
          setV3TimelineT(0)
          setV3TimelinePlaying(false)
          setV3GridReset((value) => value + 1)
        }}
        v3DecayParams={v3DecayParams}
        onV3DecayChange={(patch) => setV3DecayParams((current) => ({ ...current, ...patch }))}
        onResetV3Decay={() => {
          if (v3Phase === 'intro') {
            setV3TimelineT(0)
            setV3TimelinePlaying(false)
          }
          setV3DecayReset((value) => value + 1)
        }}
        v3TownDecay={v3TownDecay}
        v3AgeReadout={v3AgeReadout}
        v3Phase={v3Phase}
        v3TimelineT={v3TimelineT}
        v3TimelinePlaying={v3TimelinePlaying}
        onV3TimelineT={(t) => {
          const clamped = Math.max(0, Math.min(INTRO_DURATION, t))
          setV3TimelineT(clamped)
          if (clamped >= INTRO_DURATION) {
            setV3TimelinePlaying(false)
            setV3Phase('ongoing')
          } else if (v3Phase === 'ongoing' && clamped < INTRO_DURATION) {
            // Scrubbing backward from the end returns to intro watch mode.
            setV3Phase('intro')
          }
        }}
        onV3TimelinePlaying={setV3TimelinePlaying}
        onV3EnterOngoing={() => {
          setV3TimelineT(INTRO_DURATION)
          setV3TimelinePlaying(false)
          setV3Phase('ongoing')
        }}
        decayTerrain={decayTerrain}
        onDecayTerrain={(patch) =>
          setDecayTerrain((current) => ({ ...current, ...normalizeTerrainPatch(patch) }))
        }
        onResetDecayTerrain={() => setDecayTerrain(createDefaultDecayTerrain())}
        decayView={decayView}
        onDecayView={(patch) => setDecayView((c) => ({ ...c, ...patch }))}
        decayRoads={decayRoads}
        onDecayRoads={(patch) =>
          setDecayRoads((c) => {
            const next = { ...c, ...patch }
            if (patch.plotCutter !== undefined) writePlotCutter(patch.plotCutter)
            return next
          })
        }
        onResetDecayGraph={() => setDecayGraphReset((n) => n + 1)}
        decayRoadLog={decayRoadLog}
        decayCensus={decayCensus}
        firstPerson={
          mode === 'ep'
            ? epFirstPerson
            : mode === 'shift'
              ? shiftFirstPerson
              : mode === 'shift3'
                ? v3FirstPerson
                : firstPerson
        }
        onJumpIn={() => {
          if (mode === 'ep') setEpFirstPerson(true)
          else if (mode === 'shift') setShiftFirstPerson(true)
          else if (mode === 'shift3') setV3FirstPerson(true)
          else setFirstPerson(true)
        }}
        onExitFirstPerson={() => {
          if (mode === 'ep') setEpFirstPerson(false)
          else if (mode === 'shift') setShiftFirstPerson(false)
          else if (mode === 'shift3') setV3FirstPerson(false)
          else setFirstPerson(false)
        }}
        onResetGrid={() => setGridReset((value) => value + 1)}
        onStart={() => {
          ensureMap()
          setRunning(true)
        }}
        onStop={() => setRunning(false)}
        onReset={() => {
          setRunning(false)
          resetMap()
        }}
      />
      )}
    </div>
  )
}

export default App
