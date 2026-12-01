/**
 * Demo Agent runtime — Phase 2 loop. Deterministic. Add-only.
 * Reads city world from window.__decayAgentWorld (published by BuildingLayer).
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
  AGENT_SEED_DEFAULT,
  AGENT_TARGET_PLACEMENTS,
  agentIntervalSec,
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

export type DemoAgentControllerProps = {
  enabled: boolean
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

export function DemoAgentController({
  enabled,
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
}: DemoAgentControllerProps) {
  const stepRef = useRef(0)
  const accRef = useRef(0)
  const nextInRef = useRef(agentIntervalSec(seed, 0))
  const jobsRef = useRef<AssemblyJob[]>([])
  const finishedRef = useRef(false)
  const claimsRef = useRef(claims)
  const shellClaimsRef = useRef(shellClaims)
  claimsRef.current = claims
  shellClaimsRef.current = shellClaims

  useEffect(() => {
    if (!enabled) {
      stepRef.current = 0
      accRef.current = 0
      nextInRef.current = agentIntervalSec(seed, 0)
      finishedRef.current = false
      jobsRef.current = []
      onJobs([])
      onStepCount?.(0)
    }
  }, [enabled, seed, onJobs, onStepCount])

  useEffect(() => {
    if (!enabled || finishedRef.current) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000) * speed
      last = now
      accRef.current += dt
      jobsRef.current = jobsRef.current.filter(
        (j) => now - j.startMs < j.durationMs + 400,
      )
      onJobs(jobsRef.current.slice())

      if (accRef.current >= nextInRef.current) {
        accRef.current = 0
        const step = stepRef.current
        if (step >= AGENT_TARGET_PLACEMENTS) {
          if (!finishedRef.current) {
            finishedRef.current = true
            onLog(`[agent] done · ${step} placements · seed ${seed}`)
            onFinished?.()
          }
        } else {
          const world = readWorld()
          if (!world) {
            nextInRef.current = 0.4
          } else {
            const { plots, shells, landUseById, cityFieldsById } = world
            const luMap = landUseById ?? new Map()
            const claimedIds = new Set(
              claimsRef.current.map((c) => c.plotId),
            )
            const adoptedIds = new Set(
              shellClaimsRef.current.map((c) => c.plotId),
            )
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

            if (action) {
              if (illustrationView) {
                easeIllustrationFocus(
                  { x: action.x, z: action.z },
                  'mid',
                  1100,
                )
              }
              onLog(action.log)
              const startMs = performance.now()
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
              } else {
                const shell = shells.find((b) => b.plotId === action.plotId)
                if (shell) {
                  const form = shellFormOf(shell)
                  const fields = cityFieldsById?.get(action.plotId)
                  const existing = shellClaimsRef.current.find(
                    (c) => c.plotId === action.plotId,
                  )
                  const bands = existing?.bands ?? []
                  const next = addBandUse(
                    form,
                    bands,
                    fields,
                    shell.sizeField,
                  )
                  if (next) {
                    onAdopt({
                      plotId: action.plotId,
                      form,
                      bands: [...bands, next],
                      claimTime: existing?.claimTime ?? timelineT,
                    })
                    const job = jobFromAdoptAction(
                      action,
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
                  }
                }
              }
            }
            stepRef.current = step + 1
            onStepCount?.(stepRef.current)
            nextInRef.current = agentIntervalSec(seed, step + 1)
          }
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
  ])

  return null
}
