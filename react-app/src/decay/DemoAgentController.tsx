/**
 * Demo Agent runtime — Phase 2 loop. Deterministic. Add-only.
 * Preview → cursor → click → claim/adopt/add. Emits overlay visuals.
 */

import { useEffect, useRef } from 'react'
import type { BuildingInstance } from './buildings.ts'
import type { PlotCityFields } from './cityFields.ts'
import type { MorphPlot } from './morphology.ts'
import type { PlotLandUse } from './landUse.ts'
import type { PlayerClaim } from './claims.ts'
import {
  addBandUse,
  shellFormOf,
  type ShellClaim,
} from './reuse.ts'
import {
  AGENT_ACTION_INTERVAL_MS,
  AGENT_CLICK_MS,
  AGENT_CURSOR_MS,
  AGENT_PREVIEW_MS,
  AGENT_SEED_DEFAULT,
  AGENT_TARGET_PLACEMENTS,
  assemblyDurationSec,
  adoptDurationSec,
  planAgentAction,
  type AgentLotCandidate,
  type AgentShellCandidate,
  type DemoAgentSpeed,
} from './demoAgent.ts'
import {
  jobFromAdoptAction,
  jobFromClaimAction,
  type AssemblyJob,
} from './DemoAssemblyLayer.tsx'
import type {
  AgentOverlayTarget,
  AgentTickerLine,
} from './DemoAgentOverlay.tsx'
import { easeIllustrationFocus } from './IllustrationCamera.tsx'
import {
  stageAtTime,
  type AbsenceClockParams,
  type BuildingVacateProfile,
} from './timeline.ts'
import { DECAY_FIELD_HALF } from './params.ts'

type AgentWorld = {
  plots: MorphPlot[]
  shells: BuildingInstance[]
  landUseById?: ReadonlyMap<number, PlotLandUse>
  cityFieldsById?: ReadonlyMap<number, PlotCityFields>
}

function readWorld(): AgentWorld | null {
  const w = (
    window as unknown as { __decayAgentWorld?: AgentWorld }
  ).__decayAgentWorld
  if (!w || !w.plots?.length) return null
  return w
}

function readVacateById(): Map<number, BuildingVacateProfile> {
  return (
    (
      window as unknown as {
        __decayVacateById?: Map<number, BuildingVacateProfile>
      }
    ).__decayVacateById ?? new Map()
  )
}

export type DemoAgentVisualState = {
  target: AgentOverlayTarget | null
  cursorProgress: number
  clicking: boolean
  ticker: AgentTickerLine[]
}

export type DemoAgentControllerProps = {
  enabled: boolean
  paused?: boolean
  speed: DemoAgentSpeed
  seed?: number
  claims: PlayerClaim[]
  shellClaims: ShellClaim[]
  timelineT: number
  absenceClock: AbsenceClockParams
  illustrationView: boolean
  onClaim: (claim: PlayerClaim) => void
  onAdopt: (claim: ShellClaim) => void
  onLog: (line: string) => void
  onJobs: (jobs: AssemblyJob[]) => void
  onStepCount?: (n: number) => void
  onFinished?: () => void
  onVisual?: (v: DemoAgentVisualState) => void
  agentT0Ms?: number
}

type Phase =
  | { name: 'idle'; wait: number }
  | {
      name: 'preview'
      action: NonNullable<ReturnType<typeof planAgentAction>>
      visualKind: 'claim' | 'adopt' | 'add'
      actionLabel: string
      lotLabel: string
      addMode?: 'story' | 'annex'
      stageLabel?: string
      t0: number
    }
  | {
      name: 'click'
      action: NonNullable<ReturnType<typeof planAgentAction>>
      visualKind: 'claim' | 'adopt' | 'add'
      actionLabel: string
      lotLabel: string
      addMode?: 'story' | 'annex'
      stageLabel?: string
      t0: number
    }
  | { name: 'assemble'; until: number }

let tickerSeq = 0

export function DemoAgentController({
  enabled,
  paused = false,
  speed,
  seed = AGENT_SEED_DEFAULT,
  claims,
  shellClaims,
  timelineT,
  absenceClock,
  illustrationView,
  onClaim,
  onAdopt,
  onLog,
  onJobs,
  onStepCount,
  onFinished,
  onVisual,
  agentT0Ms,
}: DemoAgentControllerProps) {
  const stepRef = useRef(0)
  const phaseRef = useRef<Phase>({ name: 'idle', wait: 0.35 })
  const jobsRef = useRef<AssemblyJob[]>([])
  const finishedRef = useRef(false)
  const claimsRef = useRef(claims)
  const shellClaimsRef = useRef(shellClaims)
  const tickerRef = useRef<AgentTickerLine[]>([])
  const visualRef = useRef<DemoAgentVisualState>({
    target: null,
    cursorProgress: 0,
    clicking: false,
    ticker: [],
  })
  const t0Ref = useRef(agentT0Ms ?? performance.now())
  claimsRef.current = claims
  shellClaimsRef.current = shellClaims
  const pausedRef = useRef(paused)
  pausedRef.current = paused

  const publish = (patch: Partial<DemoAgentVisualState>) => {
    visualRef.current = { ...visualRef.current, ...patch }
    onVisual?.(visualRef.current)
  }

  useEffect(() => {
    if (!enabled) {
      stepRef.current = 0
      phaseRef.current = { name: 'idle', wait: 0.35 }
      finishedRef.current = false
      jobsRef.current = []
      tickerRef.current = []
      t0Ref.current = performance.now()
      onJobs([])
      onStepCount?.(0)
      publish({
        target: null,
        cursorProgress: 0,
        clicking: false,
        ticker: [],
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, seed, onJobs, onStepCount])

  useEffect(() => {
    if (!enabled || finishedRef.current) return
    let raf = 0
    let last = performance.now()

    const commitAction = (
      action: NonNullable<ReturnType<typeof planAgentAction>>,
      visualKind: 'claim' | 'adopt' | 'add',
      _actionLabel: string,
      addMode?: 'story' | 'annex',
    ) => {
      const world = readWorld()
      if (!world) return
      const { plots, shells, cityFieldsById } = world
      const plotsById = new Map(plots.map((p) => [p.id, p]))
      const startMs = performance.now()
      const elapsed = (startMs - t0Ref.current) / 1000
      onLog(action.log)
      if (action.kind === 'claim') {
        onClaim({
          plotId: action.plotId,
          stories: action.stories,
          claimTime: timelineT,
        })
        const plot = plotsById.get(action.plotId)
        const w = Math.sqrt(plot?.area ?? 64) * 0.55
        const job = jobFromClaimAction(
          action,
          {
            yaw: 0,
            width: w,
            depth: w * 0.85,
            floorY: 0,
            storyHeight: 3.2,
          },
          startMs,
          assemblyDurationSec(action.plotId, seed) * 1000,
        )
        jobsRef.current = [...jobsRef.current, job].slice(-6)
        onJobs(jobsRef.current.slice())
        tickerRef.current = [
          ...tickerRef.current,
          {
            id: ++tickerSeq,
            tSec: elapsed,
            text: `CLAIM p${action.plotId} ${action.landUse} ${action.stories} st`,
          },
        ].slice(-8)
      } else {
        const shell = shells.find((b) => b.plotId === action.plotId)
        if (shell) {
          const form = shellFormOf(shell)
          const fields = cityFieldsById?.get(action.plotId)
          const existing = shellClaimsRef.current.find(
            (c) => c.plotId === action.plotId,
          )
          const bands = existing?.bands ?? []
          const next = addBandUse(form, bands, fields, shell.sizeField)
          if (next) {
            onAdopt({
              plotId: action.plotId,
              form,
              bands: [...bands, next],
              claimTime: existing?.claimTime ?? timelineT,
            })
            const job = jobFromAdoptAction(
              { ...action, kind: 'adopt' },
              {
                yaw: shell.yaw,
                width: shell.width,
                depth: shell.depth,
                floorY: shell.floorY,
                stories: shell.stories,
                storyHeight: shell.storyHeight,
              },
              startMs,
              adoptDurationSec(action.plotId, seed) * 1000,
            )
            jobsRef.current = [...jobsRef.current, job].slice(-6)
            onJobs(jobsRef.current.slice())
            const line =
              visualKind === 'add'
                ? `ADD p${action.plotId} ${addMode === 'annex' ? 'annex' : '+1 story'}`
                : `ADOPT p${action.plotId} (reclaimed)`
            tickerRef.current = [
              ...tickerRef.current,
              { id: ++tickerSeq, tSec: elapsed, text: line },
            ].slice(-8)
          }
        }
      }
      publish({ ticker: tickerRef.current.slice(), clicking: false })
      stepRef.current += 1
      onStepCount?.(stepRef.current)
      const assembleMs = Math.max(
        assemblyDurationSec(action.plotId, seed),
        adoptDurationSec(action.plotId, seed),
      ) * 1000
      const remain = Math.max(
        200,
        AGENT_ACTION_INTERVAL_MS - AGENT_PREVIEW_MS - AGENT_CLICK_MS,
      )
      phaseRef.current = {
        name: 'assemble',
        until: startMs + Math.min(assembleMs, remain),
      }
    }

    const beginPreview = () => {
      const step = stepRef.current
      if (step >= AGENT_TARGET_PLACEMENTS) {
        if (!finishedRef.current) {
          finishedRef.current = true
          onLog(`[agent] done · ${step} placements · seed ${seed}`)
          publish({ target: null, cursorProgress: 1, clicking: false })
          onFinished?.()
        }
        return
      }
      const world = readWorld()
      if (!world) {
        phaseRef.current = { name: 'idle', wait: 0.4 }
        return
      }
      const { plots, shells, landUseById, cityFieldsById } = world
      const luMap = landUseById ?? new Map()
      const claimedIds = new Set(claimsRef.current.map((c) => c.plotId))
      const adoptedIds = new Set(shellClaimsRef.current.map((c) => c.plotId))
      const claimedSeeds: { x: number; z: number }[] = []
      for (const c of claimsRef.current) {
        const p = plots.find((pp) => pp.id === c.plotId)
        if (p) {
          const ring = p.buildingLine.length >= 3 ? p.buildingLine : p.ring
          let sx = 0
          let sz = 0
          for (const q of ring) {
            sx += q.x
            sz += q.z
          }
          const n = Math.max(1, ring.length)
          claimedSeeds.push({ x: sx / n, z: sz / n })
        }
      }
      for (const sc of shellClaimsRef.current) {
        const sh = shells.find((b) => b.plotId === sc.plotId)
        if (sh) claimedSeeds.push({ x: sh.x, z: sh.z })
      }

      const openLots: AgentLotCandidate[] = []
      for (const p of plots) {
        if (!p.open) continue
        const lu = luMap.get(p.id)
        if (!lu) continue
        const cf = cityFieldsById?.get(p.id)
        const ring = p.buildingLine.length >= 3 ? p.buildingLine : p.ring
        let sx = 0
        let sz = 0
        for (const q of ring) {
          sx += q.x
          sz += q.z
        }
        const n = Math.max(1, ring.length)
        openLots.push({
          plotId: p.id,
          x: sx / n,
          z: sz / n,
          centrality: cf?.centrality ?? 0.4,
          roadAccess: cf?.roadAccess ?? 0.4,
          districtNoise: cf?.districtNoise ?? 0.5,
          landUse: lu.use,
          open: true,
        })
      }

      const adoptShells: AgentShellCandidate[] = []
      const seen = new Set<number>()
      for (const b of shells) {
        if (seen.has(b.plotId)) continue
        seen.add(b.plotId)
        if (adoptedIds.has(b.plotId)) continue
        const st = stageAtTime(
          b.plotId,
          timelineT,
          readVacateById(),
          absenceClock,
        )
        if (st.wear < 2 && timelineT < 36) continue
        const cf = cityFieldsById?.get(b.plotId)
        adoptShells.push({
          plotId: b.plotId,
          form: shellFormOf(b),
          x: b.x,
          z: b.z,
          centrality: cf?.centrality ?? 0.4,
          roadAccess: cf?.roadAccess ?? 0.4,
          districtNoise: cf?.districtNoise ?? 0.5,
        })
      }

      const plotsById = new Map(plots.map((p) => [p.id, p]))
      const action = planAgentAction({
        seed,
        step,
        halfExtent: DECAY_FIELD_HALF,
        openLots,
        adoptShells,
        claimedIds,
        adoptedIds,
        claimedSeeds,
        plotsById,
        fieldsById: cityFieldsById,
        landUseById: luMap,
      })
      if (!action) {
        phaseRef.current = { name: 'idle', wait: 0.5 }
        return
      }

      let visualKind: 'claim' | 'adopt' | 'add' = action.kind === 'claim' ? 'claim' : 'adopt'
      let actionLabel = ''
      let addMode: 'story' | 'annex' | undefined
      let stageLabel: string | undefined
      if (action.kind === 'claim') {
        actionLabel = `CLAIM · typology ${action.landUse} · ${action.stories} stories`
      } else {
        const existing = shellClaimsRef.current.find(
          (c) => c.plotId === action.plotId,
        )
        if (existing && existing.bands.length > 0) {
          visualKind = 'add'
          addMode =
            existing.bands.length >= 2 ||
            agentHashStory(seed, step)
              ? 'annex'
              : 'story'
          // Prefer +1 story for first stack, annex later — deterministic.
          addMode = existing.bands.length === 1 ? 'story' : 'annex'
          actionLabel =
            addMode === 'annex' ? 'ADD · annex' : 'ADD · +1 story'
        } else {
          visualKind = 'adopt'
          stageLabel = 'reclaimed'
          actionLabel = 'ADOPT · patch + scaffold'
        }
      }
      const lotLabel = `lot p${action.plotId} · ${
        action.kind === 'claim' ? 'open' : 'shell'
      } · rule: AGENT_PICK_LOT (district ${action.district.toFixed(2)}, field ${action.field.toFixed(2)})`

      if (illustrationView) {
        easeIllustrationFocus({ x: action.x, z: action.z }, 'mid', 1100)
      }

      const t0 = performance.now()
      phaseRef.current = {
        name: 'preview',
        action,
        visualKind,
        actionLabel,
        lotLabel,
        addMode,
        stageLabel,
        t0,
      }
      publish({
        target: {
          kind: visualKind,
          plotId: action.plotId,
          x: action.x,
          z: action.z,
          ring: action.ring,
          district: action.district,
          field: action.field,
          actionLabel,
          lotLabel,
          t0,
        },
        cursorProgress: 0,
        clicking: false,
        ticker: tickerRef.current.slice(),
      })
    }

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000) * (pausedRef.current ? 0 : speed)
      last = now
      jobsRef.current = jobsRef.current.filter(
        (j) => now - j.startMs < j.durationMs + 400,
      )
      onJobs(jobsRef.current.slice())

      if (pausedRef.current) {
        publish({ ...visualRef.current })
        raf = requestAnimationFrame(tick)
        return
      }

      const phase = phaseRef.current
      if (phase.name === 'idle') {
        phase.wait -= dt
        if (phase.wait <= 0) beginPreview()
      } else if (phase.name === 'preview') {
        const elapsed = now - phase.t0
        const cursorP = Math.min(1, elapsed / AGENT_CURSOR_MS)
        publish({
          cursorProgress: cursorP,
          clicking: false,
          target: {
            kind: phase.visualKind,
            plotId: phase.action.plotId,
            x: phase.action.x,
            z: phase.action.z,
            ring: phase.action.ring,
            district: phase.action.district,
            field: phase.action.field,
            actionLabel: phase.actionLabel,
            lotLabel: phase.lotLabel,
            t0: phase.t0,
          },
        })
        if (elapsed >= AGENT_PREVIEW_MS) {
          phaseRef.current = {
            name: 'click',
            action: phase.action,
            visualKind: phase.visualKind,
            actionLabel: phase.actionLabel,
            lotLabel: phase.lotLabel,
            addMode: phase.addMode,
            stageLabel: phase.stageLabel,
            t0: now,
          }
          publish({ cursorProgress: 1, clicking: true })
        }
      } else if (phase.name === 'click') {
        const elapsed = now - phase.t0
        publish({ cursorProgress: 1, clicking: true })
        if (elapsed >= AGENT_CLICK_MS) {
          commitAction(
            phase.action,
            phase.visualKind,
            phase.actionLabel,
            phase.addMode,
          )
        }
      } else if (phase.name === 'assemble') {
        if (now >= phase.until) {
          publish({ target: null, clicking: false, cursorProgress: 1 })
          phaseRef.current = { name: 'idle', wait: 0.15 }
        }
      }

      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [
    enabled,
    speed,
    seed,
    timelineT,
    absenceClock,
    illustrationView,
    onClaim,
    onAdopt,
    onLog,
    onJobs,
    onStepCount,
    onFinished,
    onVisual,
  ])

  return null
}

/** Deterministic annex/story helper (unused path kept pure). */
function agentHashStory(seed: number, step: number): boolean {
  let n = ((seed * 131 + step) * 17 + 91) | 0
  n = (n ^ (n >>> 13)) * 1274126177
  return ((n >>> 0) / 4294967295) > 0.5
}
