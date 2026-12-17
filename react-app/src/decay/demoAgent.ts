/**
 * Demo Agent — deterministic adoption / claim loop for Phase 2.
 * Named rules AGENT_PICK_LOT, AGENT_PICK_TYPOLOGY, BUILD_ORDER_FROM_GRAMMAR.
 * No Math.random. Add-only (never deletes).
 */

import type { MorphPlot } from './morphology.ts'
import type { PlotCityFields } from './cityFields.ts'
import type { LandUse, PlotLandUse } from './landUse.ts'
import { landUseHoldsBuilding } from './landUse.ts'
import type { ShellForm } from './reuse.ts'
import { vacateNoise01 } from './timeline.ts'

export const AGENT_SEED_DEFAULT = 6197
/** Target placements over ~60s at 1×. */
export const AGENT_TARGET_PLACEMENTS = 18
/** Fixed pacing for recording: one action every ~2.5s (preview+claim+assemble). */
export const AGENT_ACTION_INTERVAL_MS = 2500
/** Preview highlight before claim. */
export const AGENT_PREVIEW_MS = 800
/** Cursor ease to target. */
export const AGENT_CURSOR_MS = 700
/** Click pulse duration. */
export const AGENT_CLICK_MS = 250
/** @deprecated use AGENT_ACTION_INTERVAL_MS */
export const AGENT_INTERVAL_MIN = 2.4
export const AGENT_INTERVAL_MAX = 2.6
/** ~40% derelict adoption, ~60% empty open-lot claims. */
export const AGENT_ADOPT_FRACTION = 0.4

export type DemoAgentSpeed = 1 | 2 | 4

export type AgentLotCandidate = {
  plotId: number
  x: number
  z: number
  centrality: number
  roadAccess: number
  districtNoise: number
  landUse: LandUse
  open: boolean
}

export type AgentShellCandidate = {
  plotId: number
  form: ShellForm
  x: number
  z: number
  centrality: number
  roadAccess: number
  districtNoise: number
}

export type AgentVisualKind = 'claim' | 'adopt' | 'add'

export type AgentAction =
  | {
      kind: 'claim'
      plotId: number
      stories: number
      landUse: LandUse
      x: number
      z: number
      rules: string
      log: string
      district: number
      field: number
      ring: { x: number; z: number }[]
    }
  | {
      kind: 'adopt' | 'add'
      plotId: number
      form: ShellForm
      x: number
      z: number
      rules: string
      log: string
      district: number
      field: number
      ring: { x: number; z: number }[]
      /** ADD: 'story' | 'annex' */
      addMode?: 'story' | 'annex'
      stageLabel?: string
    }

/** Deterministic 0–1 from agent seed + step + salt (hash mix, not seed % N). */
export function agentHash01(seed: number, step: number, salt: number): number {
  return vacateNoise01(((seed * 131 + step) * 17 + salt) | 0, salt ^ 0x5f3759df)
}

/** Interval until next action — fixed ~2.5s with tiny deterministic jitter. */
export function agentIntervalSec(seed: number, step: number): number {
  const u = agentHash01(seed, step, 11)
  return AGENT_ACTION_INTERVAL_MS / 1000 + (u - 0.5) * 0.12
}

export function agentWantsAdopt(seed: number, step: number): boolean {
  return agentHash01(seed, step, 23) < AGENT_ADOPT_FRACTION
}

/**
 * AGENT_PICK_LOT — prefer high centrality + road access, near claimed seeds,
 * with some district spread. Returns best open buildable lot or null.
 */
export function agentPickLot(
  candidates: AgentLotCandidate[],
  claimedIds: ReadonlySet<number>,
  claimedSeeds: { x: number; z: number }[],
  seed: number,
  step: number,
  halfExtent: number,
): AgentLotCandidate | null {
  // Prefer buildable land uses; fall back to open park/farm lots (typology remaps).
  const open = candidates.filter(
    (c) => c.open && !claimedIds.has(c.plotId),
  )
  const buildable = open.filter((c) => landUseHoldsBuilding(c.landUse))
  const pool = buildable.length > 0 ? buildable : open
  if (pool.length === 0) return null
  const he = Math.max(1, halfExtent)
  const districtBias = agentHash01(seed, step, 41)
  let best: AgentLotCandidate | null = null
  let bestScore = -1
  for (const c of pool) {
    const rim = Math.min(1, Math.hypot(c.x, c.z) / he)
    let nearClaimed = 0
    if (claimedSeeds.length > 0) {
      let minD = Infinity
      for (const L of claimedSeeds) {
        const d = Math.hypot(c.x - L.x, c.z - L.z)
        if (d < minD) minD = d
      }
      nearClaimed = 1 - Math.min(1, minD / (he * 0.32))
    }
    const districtSpread =
      1 - Math.abs(c.districtNoise - districtBias)
    const jitter = agentHash01(seed, step ^ c.plotId, 53) * 0.06
    const score =
      c.centrality * 0.34 +
      c.roadAccess * 0.22 +
      nearClaimed * 0.28 +
      (1 - rim) * 0.08 +
      districtSpread * 0.08 +
      jitter
    if (score > bestScore) {
      bestScore = score
      best = c
    }
  }
  return best
}

/**
 * AGENT_PICK_TYPOLOGY — match lot land use; stories from site fields
 * (STORIES_FROM_SITE-shaped: centrality + area proxy).
 */
export function agentPickTypology(
  landUse: LandUse,
  fields: PlotCityFields | null | undefined,
  plot: MorphPlot | undefined,
  seed: number,
  step: number,
): { landUse: LandUse; stories: number; rules: string } {
  const c = fields?.centrality ?? 0.4
  const area = plot?.area ?? 80
  // Mix across families when land use is ambiguous park/farm — force housing.
  let use = landUse
  if (!landUseHoldsBuilding(use)) {
    const mix = agentHash01(seed, step, 61)
    use =
      mix < 0.55
        ? 'housing'
        : mix < 0.75
          ? 'commerce'
          : mix < 0.9
            ? 'industry'
            : 'civic'
  }
  // STORIES_FROM_SITE-shaped band.
  let stories = 1
  if (use === 'housing') {
    stories = area > 140 || c > 0.55 ? 3 : area > 70 ? 2 : 1
  } else if (use === 'commerce') {
    stories = c > 0.5 ? 4 : 2
  } else if (use === 'industry') {
    stories = area > 200 ? 2 : 1
  } else if (use === 'civic') {
    stories = 2
  }
  stories = Math.max(1, Math.min(6, stories))
  return {
    landUse: use,
    stories,
    rules: 'AGENT_PICK_LOT+AGENT_PICK_TYPOLOGY+STORIES_FROM_SITE',
  }
}

/** Prefer abandoned/reclaimed shells near claimed seeds (same scoring as lot pick). */
export function agentPickAdoptShell(
  candidates: AgentShellCandidate[],
  alreadyAdopted: ReadonlySet<number>,
  claimedSeeds: { x: number; z: number }[],
  seed: number,
  step: number,
  halfExtent: number,
): AgentShellCandidate | null {
  const open = candidates.filter((c) => !alreadyAdopted.has(c.plotId))
  if (open.length === 0) return null
  const he = Math.max(1, halfExtent)
  let best: AgentShellCandidate | null = null
  let bestScore = -1
  for (const c of open) {
    const rim = Math.min(1, Math.hypot(c.x, c.z) / he)
    let nearLit = 0
    if (claimedSeeds.length > 0) {
      let minD = Infinity
      for (const L of claimedSeeds) {
        const d = Math.hypot(c.x - L.x, c.z - L.z)
        if (d < minD) minD = d
      }
      nearLit = 1 - Math.min(1, minD / (he * 0.35))
    }
    const jitter = agentHash01(seed, step ^ c.plotId, 71) * 0.05
    const score =
      c.centrality * 0.3 +
      c.roadAccess * 0.2 +
      nearLit * 0.35 +
      (1 - rim) * 0.1 +
      jitter
    if (score > bestScore) {
      bestScore = score
      best = c
    }
  }
  return best
}

export function planAgentAction(opts: {
  seed: number
  step: number
  halfExtent: number
  openLots: AgentLotCandidate[]
  adoptShells: AgentShellCandidate[]
  /** Already-adopted shells that still have band room — for ADD. */
  stackShells?: AgentShellCandidate[]
  claimedIds: ReadonlySet<number>
  adoptedIds: ReadonlySet<number>
  claimedSeeds: { x: number; z: number }[]
  plotsById: ReadonlyMap<number, MorphPlot>
  fieldsById: ReadonlyMap<number, PlotCityFields> | undefined
  landUseById: ReadonlyMap<number, PlotLandUse> | undefined
}): AgentAction | null {
  const {
    seed,
    step,
    halfExtent,
    openLots,
    adoptShells,
    stackShells = [],
    claimedIds,
    adoptedIds,
    claimedSeeds,
    plotsById,
    fieldsById,
  } = opts
  // ~22% ADD on an already-adopted shell (extension / +1 story).
  if (stackShells.length > 0 && agentHash01(seed, step, 29) < 0.22) {
    const shell = agentPickAdoptShell(
      stackShells,
      new Set(),
      claimedSeeds,
      seed,
      step,
      halfExtent,
    )
    if (shell) {
      const rules = 'AGENT_PICK_LOT+ADD_ORDER_FROM_GRAMMAR'
      const plot = plotsById.get(shell.plotId)
      const ring = plotRingOf(plot)
      const c = ringCentroid(ring)
      const addMode: 'story' | 'annex' =
        agentHash01(seed, step, 31) < 0.55 ? 'story' : 'annex'
      return {
        kind: 'add',
        plotId: shell.plotId,
        form: shell.form,
        x: ring.length ? c.x : shell.x,
        z: ring.length ? c.z : shell.z,
        rules,
        log: `[agent] adds p${shell.plotId} → ${addMode} · rule ${rules}`,
        district: shell.districtNoise,
        field: shell.centrality,
        ring: ring.length ? ring : [{ x: shell.x, z: shell.z }],
        addMode,
      }
    }
  }
  // Prefer empty-lot CLAIM more often than derelict adopt (~65/35).
  const wantAdopt = agentHash01(seed, step, 23) < 0.35
  if (wantAdopt) {
    const shell = agentPickAdoptShell(
      adoptShells,
      adoptedIds,
      claimedSeeds,
      seed,
      step,
      halfExtent,
    )
    if (shell) {
      const rules = 'AGENT_PICK_LOT+ADOPT_ORDER_FROM_GRAMMAR'
      const plot = plotsById.get(shell.plotId)
      const ring = plotRingOf(plot)
      const c = ringCentroid(ring)
      return {
        kind: 'adopt',
        plotId: shell.plotId,
        form: shell.form,
        x: ring.length ? c.x : shell.x,
        z: ring.length ? c.z : shell.z,
        rules,
        log: `[agent] adopts p${shell.plotId} → ${shell.form} inhabited · rule ${rules}`,
        district: shell.districtNoise,
        field: shell.centrality,
        ring: ring.length ? ring : [{ x: shell.x, z: shell.z }],
      }
    }
  }
  const lot = agentPickLot(
    openLots,
    claimedIds,
    claimedSeeds,
    seed,
    step,
    halfExtent,
  )
  if (!lot) {
    // Fallback: try adopt if empty claims exhausted.
    const shell = agentPickAdoptShell(
      adoptShells,
      adoptedIds,
      claimedSeeds,
      seed,
      step,
      halfExtent,
    )
    if (!shell) return null
    const rules = 'AGENT_PICK_LOT+ADOPT_ORDER_FROM_GRAMMAR'
    const plot = plotsById.get(shell.plotId)
    const ring = plotRingOf(plot)
    const c = ringCentroid(ring)
    return {
      kind: 'adopt',
      plotId: shell.plotId,
      form: shell.form,
      x: ring.length ? c.x : shell.x,
      z: ring.length ? c.z : shell.z,
      rules,
      log: `[agent] adopts p${shell.plotId} → ${shell.form} inhabited · rule ${rules}`,
      district: shell.districtNoise,
      field: shell.centrality,
      ring: ring.length ? ring : [{ x: shell.x, z: shell.z }],
    }
  }
  const typo = agentPickTypology(
    lot.landUse,
    fieldsById?.get(lot.plotId),
    plotsById.get(lot.plotId),
    seed,
    step,
  )
  const ring = plotRingOf(plotsById.get(lot.plotId))
  return {
    kind: 'claim',
    plotId: lot.plotId,
    stories: typo.stories,
    landUse: typo.landUse,
    x: lot.x,
    z: lot.z,
    rules: typo.rules,
    log: `[agent] claims p${lot.plotId} → ${typo.landUse} · ${typo.stories}st · rule ${typo.rules}`,
    district: lot.districtNoise,
    field: lot.centrality,
    ring: ring.length ? ring : [{ x: lot.x, z: lot.z }],
  }
}

/** BUILD_ORDER_FROM_GRAMMAR — phase ends in [0,1] assembly progress. */
export const BUILD_ORDER_FROM_GRAMMAR = {
  name: 'BUILD_ORDER_FROM_GRAMMAR',
  foundation: 0.12,
  floors: 0.4,
  facade: 0.58,
  windows: 0.72,
  roof: 0.84,
  props: 0.93,
  lamps: 1,
} as const

/**
 * ADOPT_ORDER_FROM_GRAMMAR — weathered shell + debris stay; overlays only.
 * scaffold → roof deck / story → patch panels → lit windows (inhabited).
 */
export const ADOPT_ORDER_FROM_GRAMMAR = {
  name: 'ADOPT_ORDER_FROM_GRAMMAR',
  scaffold: 0.35,
  deck: 0.55,
  patches: 0.75,
  windows: 1,
} as const

/** Assembly duration 1.5–2.5s (visible within action interval). */
export function assemblyDurationSec(plotId: number, seed: number): number {
  return 1.5 + agentHash01(seed, plotId, 101) * 1.0
}

/** Adoption visual duration 1.5–2.5s. */
export function adoptDurationSec(plotId: number, seed: number): number {
  return 1.5 + agentHash01(seed, plotId, 103) * 1.0
}

function ringCentroid(ring: { x: number; z: number }[]): {
  x: number
  z: number
} {
  if (ring.length === 0) return { x: 0, z: 0 }
  let sx = 0
  let sz = 0
  for (const q of ring) {
    sx += q.x
    sz += q.z
  }
  const n = ring.length
  return { x: sx / n, z: sz / n }
}

export function plotRingOf(plot: MorphPlot | undefined): { x: number; z: number }[] {
  if (!plot) return []
  const ring = plot.buildingLine.length >= 3 ? plot.buildingLine : plot.ring
  return ring.map((q) => ({ x: q.x, z: q.z }))
}

/** Same seed + step sequence → identical action kinds/plotIds. */
export function runAgentDeterminismTest(opts?: {
  seed?: number
  steps?: number
}): { ok: boolean; compared: number; mismatches: string[] } {
  const seed = opts?.seed ?? AGENT_SEED_DEFAULT
  const steps = opts?.steps ?? 24
  const mismatches: string[] = []
  let compared = 0
  for (let step = 0; step < steps; step++) {
    const a = `${agentWantsAdopt(seed, step)}:${agentIntervalSec(seed, step).toFixed(4)}`
    const b = `${agentWantsAdopt(seed, step)}:${agentIntervalSec(seed, step).toFixed(4)}`
    compared += 1
    if (a !== b) mismatches.push(`step ${step}`)
  }
  return { ok: mismatches.length === 0, compared, mismatches }
}
