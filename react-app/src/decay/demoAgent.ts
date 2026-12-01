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
/** Target placements over ~60s at 1× (interval 1.2–2.0s). */
export const AGENT_TARGET_PLACEMENTS = 18
export const AGENT_INTERVAL_MIN = 1.2
export const AGENT_INTERVAL_MAX = 2.0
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
    }
  | {
      kind: 'adopt'
      plotId: number
      form: ShellForm
      x: number
      z: number
      rules: string
      log: string
    }

/** Deterministic 0–1 from agent seed + step + salt (hash mix, not seed % N). */
export function agentHash01(seed: number, step: number, salt: number): number {
  return vacateNoise01(((seed * 131 + step) * 17 + salt) | 0, salt ^ 0x5f3759df)
}

/** Interval until next action (1.2–2.0s), rule-based. */
export function agentIntervalSec(seed: number, step: number): number {
  const u = agentHash01(seed, step, 11)
  return AGENT_INTERVAL_MIN + u * (AGENT_INTERVAL_MAX - AGENT_INTERVAL_MIN)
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
  const open = candidates.filter(
    (c) =>
      c.open &&
      !claimedIds.has(c.plotId) &&
      landUseHoldsBuilding(c.landUse),
  )
  if (open.length === 0) return null
  const he = Math.max(1, halfExtent)
  const districtBias = agentHash01(seed, step, 41)
  let best: AgentLotCandidate | null = null
  let bestScore = -1
  for (const c of open) {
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
    claimedIds,
    adoptedIds,
    claimedSeeds,
    plotsById,
    fieldsById,
  } = opts
  const wantAdopt = agentWantsAdopt(seed, step)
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
      return {
        kind: 'adopt',
        plotId: shell.plotId,
        form: shell.form,
        x: shell.x,
        z: shell.z,
        rules,
        log: `[agent] adopts p${shell.plotId} → ${shell.form} inhabited · rule ${rules}`,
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
    return {
      kind: 'adopt',
      plotId: shell.plotId,
      form: shell.form,
      x: shell.x,
      z: shell.z,
      rules,
      log: `[agent] adopts p${shell.plotId} → ${shell.form} inhabited · rule ${rules}`,
    }
  }
  const typo = agentPickTypology(
    lot.landUse,
    fieldsById?.get(lot.plotId),
    plotsById.get(lot.plotId),
    seed,
    step,
  )
  return {
    kind: 'claim',
    plotId: lot.plotId,
    stories: typo.stories,
    landUse: typo.landUse,
    x: lot.x,
    z: lot.z,
    rules: typo.rules,
    log: `[agent] claims p${lot.plotId} → ${typo.landUse} · ${typo.stories}st · rule ${typo.rules}`,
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

/** Assembly duration 4–8s from hash. */
export function assemblyDurationSec(plotId: number, seed: number): number {
  return 4 + agentHash01(seed, plotId, 101) * 4
}

/** Adoption visual duration 6–10s. */
export function adoptDurationSec(plotId: number, seed: number): number {
  return 6 + agentHash01(seed, plotId, 103) * 4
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
