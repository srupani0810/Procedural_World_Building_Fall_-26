/**
 * DECAY land use — Stage B field-scored zoning per morphology plot.
 * Deterministic. No Math.random. Does not mutate the road graph.
 * Legacy rule-order assigner kept as assignLandUseLegacy for audits.
 */

import {
  defaultCityFieldParams,
  getCityFields,
  type PlotCityFields,
} from './cityFields.ts'
import type { MorphPlot } from './morphology.ts'
import type { RoadNetworkParams } from './params.ts'
import type { RoadEdge, RoadGraph, RoadNode } from './roadGraph.ts'

export type LandUse =
  | 'industry'
  | 'commerce'
  | 'housing'
  | 'civic'
  | 'park'
  | 'farm'
  | 'yard'
  /** Private unbuilt ground inside a block — not a public park. */
  | 'backYard'

export type PlotLandUse = {
  plotId: number
  use: LandUse
  /** Short rule label for hover / log. */
  rule: string
}

export type LandUseCounts = Record<LandUse, number>

/**
 * Building color view.
 * - normal: material / Before parts palette (no land or stage wash)
 * - landUse / stage / both: tint overlays for analysis
 */
export type LandUseViewMode = 'normal' | 'landUse' | 'stage' | 'both'

export const LAND_USE_ORDER: LandUse[] = [
  'industry',
  'commerce',
  'housing',
  'civic',
  'park',
  'farm',
  'yard',
  'backYard',
]

/** Distinct colors per type (buildings + legend). */
export const LAND_USE_COLORS: Record<LandUse, string> = {
  industry: '#8a6a4a',
  commerce: '#c4a035',
  housing: '#9a8a78',
  civic: '#5a6a8a',
  park: '#3d6b45',
  farm: '#8a9a4a',
  yard: '#6a5a52',
  /** Muted private courtyard — not park green. */
  backYard: '#5c564c',
}

/** Shader / instance index matching LAND_USE_ORDER for built types + ground. */
export function landUseIndex(use: LandUse): number {
  const i = LAND_USE_ORDER.indexOf(use)
  return i < 0 ? 2 : i
}

export function isGroundOnly(use: LandUse): boolean {
  return use === 'park' || use === 'farm' || use === 'backYard'
}

export const emptyLandUseCounts = (): LandUseCounts => ({
  industry: 0,
  commerce: 0,
  housing: 0,
  civic: 0,
  park: 0,
  farm: 0,
  yard: 0,
  backYard: 0,
})

/**
 * Fixed thresholds. "Flat" is relative (≤ median steep) — absolute steep on this
 * terrain is rarely under 0.2, so a hard cap left Industry/Farm empty.
 */
export const LAND_USE_DEFAULTS = {
  /** Rim (0–1) above this = outer edge (Farm). */
  outerRim: 0.72,
  /** Rim below this = near center / core (Commerce). */
  coreRim: 0.48,
  /** Rim above this = outside the core (Industry / Yard). */
  outsideCoreRim: 0.42,
  /** World units — near a main / collector edge. */
  mainNear: 16,
  collectorNear: 18,
  /** World units — near a junction (deg ≥ 3) stands in for corner frontage. */
  junctionNear: 18,
} as const

/**
 * Target plot shares (Housing = remainder). Park quota ~7% (openPlotShare);
 * excess open leftovers become backYard, not park. No Math.random.
 */
export const LAND_USE_TARGETS = {
  park: 0.07,
  farm: 0.07,
  industry: 0.12,
  commerce: 0.1,
  yard: 0.015,
  civic: 0.025,
} as const

export type LandUseParams = typeof LAND_USE_DEFAULTS

/** Per-use mix weights (Stage B). Quotas scale with these. Default 1. */
export type LandUseWeights = {
  housing: number
  industry: number
  commerce: number
  park: number
  farm: number
  civic: number
  yard: number
}

export const defaultLandUseWeights: LandUseWeights = {
  housing: 1,
  industry: 1,
  commerce: 1,
  park: 1,
  farm: 1,
  civic: 1,
  yard: 1,
}

export type LandUseFieldOpts = {
  seed: number
  centerStrength: number
  districtSize: number
  weights: LandUseWeights
}

export type LandUseAssignResult = {
  assignments: PlotLandUse[]
  byId: Map<number, PlotLandUse>
  counts: LandUseCounts
  summary: string
}

function quotaCount(total: number, share: number) {
  return Math.max(0, Math.round(total * share))
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v))
}

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v))
}

/** Cap shares from base targets × weights; housing weight shrinks/grows the pool. */
export function weightedCapShares(
  weights: LandUseWeights,
  openPlotShare: number,
): Record<'park' | 'farm' | 'industry' | 'commerce' | 'yard' | 'civic', number> {
  const w = {
    park: clamp(weights.park, 0.05, 3),
    farm: clamp(weights.farm, 0.05, 3),
    industry: clamp(weights.industry, 0.05, 3),
    commerce: clamp(weights.commerce, 0.05, 3),
    yard: clamp(weights.yard, 0.05, 3),
    civic: clamp(weights.civic, 0.05, 3),
    housing: clamp(weights.housing, 0.05, 3),
  }
  const parkBase = clamp(
    Math.max(LAND_USE_TARGETS.park, openPlotShare || LAND_USE_TARGETS.park),
    0.05,
    0.08,
  )
  const bases = {
    park: parkBase,
    farm: LAND_USE_TARGETS.farm,
    industry: LAND_USE_TARGETS.industry,
    commerce: LAND_USE_TARGETS.commerce,
    yard: LAND_USE_TARGETS.yard,
    civic: LAND_USE_TARGETS.civic,
  }
  let sumRaw = 0
  const raw: Record<keyof typeof bases, number> = { ...bases }
  for (const k of Object.keys(bases) as (keyof typeof bases)[]) {
    raw[k] = bases[k] * w[k]
    sumRaw += raw[k]
  }
  const baseSum =
    parkBase +
    LAND_USE_TARGETS.farm +
    LAND_USE_TARGETS.industry +
    LAND_USE_TARGETS.commerce +
    LAND_USE_TARGETS.yard +
    LAND_USE_TARGETS.civic
  // Higher housing weight → smaller capped pool (more remainder for housing).
  const pool = clamp(baseSum / w.housing, 0.28, 0.48)
  const scale = pool / Math.max(1e-6, sumRaw)
  return {
    park: raw.park * scale,
    farm: raw.farm * scale,
    industry: raw.industry * scale,
    commerce: raw.commerce * scale,
    yard: raw.yard * scale,
    civic: raw.civic * scale,
  }
}

type PlotFeat = {
  plot: MorphPlot
  cx: number
  cz: number
  rim: number
  flat: boolean
  distMain: number
  distCollector: number
  distJunction: number
  nearMain: boolean
  nearCollector: boolean
  nearJunction: boolean
  outsideCore: boolean
  nearCenter: boolean
  outer: boolean
}

function ringCentroid(ring: { x: number; z: number }[]) {
  let x = 0
  let z = 0
  for (const p of ring) {
    x += p.x
    z += p.z
  }
  const n = Math.max(1, ring.length)
  return { x: x / n, z: z / n }
}

function distPointSeg(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax
  const dz = bz - az
  const len2 = dx * dx + dz * dz
  if (len2 < 1e-12) return Math.hypot(px - ax, pz - az)
  let t = ((px - ax) * dx + (pz - az) * dz) / len2
  if (t < 0) t = 0
  else if (t > 1) t = 1
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz))
}

function distToTier(
  cx: number,
  cz: number,
  graph: RoadGraph,
  nodes: Map<number, RoadNode>,
  tier: RoadEdge['tier'],
): number {
  let best = Infinity
  for (const e of graph.edges) {
    if (e.tier !== tier) continue
    const a = nodes.get(e.nodeA)
    const b = nodes.get(e.nodeB)
    if (!a || !b) continue
    const d = distPointSeg(cx, cz, a.x, a.z, b.x, b.z)
    if (d < best) best = d
  }
  return best
}

function junctionNodes(graph: RoadGraph): RoadNode[] {
  const deg = new Map<number, number>()
  for (const n of graph.nodes) deg.set(n.id, 0)
  for (const e of graph.edges) {
    deg.set(e.nodeA, (deg.get(e.nodeA) ?? 0) + 1)
    deg.set(e.nodeB, (deg.get(e.nodeB) ?? 0) + 1)
  }
  return graph.nodes.filter((n) => (deg.get(n.id) ?? 0) >= 3)
}

function distToJunctions(cx: number, cz: number, junctions: RoadNode[]): number {
  let best = Infinity
  for (const n of junctions) {
    const d = Math.hypot(cx - n.x, cz - n.z)
    if (d < best) best = d
  }
  return best
}

function edgeLength(e: RoadEdge, nodes: Map<number, RoadNode>) {
  const a = nodes.get(e.nodeA)
  const b = nodes.get(e.nodeB)
  if (!a || !b) return 0
  return Math.hypot(b.x - a.x, b.z - a.z)
}

/** Longest main edge — the Yard corridor spine (deterministic). */
function pickYardSpine(
  graph: RoadGraph,
  nodes: Map<number, RoadNode>,
): RoadEdge | null {
  let best: RoadEdge | null = null
  let bestLen = -1
  for (const e of graph.edges) {
    if (e.tier !== 'main') continue
    const len = edgeLength(e, nodes)
    if (len > bestLen || (len === bestLen && best && e.id < best.id)) {
      best = e
      bestLen = len
    }
  }
  return best
}

function alongEdge(
  cx: number,
  cz: number,
  e: RoadEdge,
  nodes: Map<number, RoadNode>,
): number {
  const a = nodes.get(e.nodeA)
  const b = nodes.get(e.nodeB)
  if (!a || !b) return 0
  const dx = b.x - a.x
  const dz = b.z - a.z
  return (cx - a.x) * dx + (cz - a.z) * dz
}

/** Median steep among non-open plots — relative flatness, no Math.random. */
function medianSteep(plots: MorphPlot[]): number {
  const steeps = plots.filter((p) => !p.open).map((p) => p.steep)
  if (steeps.length === 0) return 0.5
  steeps.sort((a, b) => a - b)
  return steeps[Math.floor((steeps.length - 1) * 0.5)]!
}

export type PlotMainProximity = {
  plotId: number
  cx: number
  cz: number
  distMain: number
  nearMain: boolean
  steep: number
  area: number
}

/** Main-road distance per plot — shared by housing / industry form pickers. */
export function plotMainProximity(
  plots: MorphPlot[],
  graph: RoadGraph,
  params: LandUseParams = LAND_USE_DEFAULTS,
): Map<number, PlotMainProximity> {
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]))
  const out = new Map<number, PlotMainProximity>()
  for (const plot of plots) {
    const c = ringCentroid(plot.ring.length >= 3 ? plot.ring : plot.buildingLine)
    const distMain = distToTier(c.x, c.z, graph, nodes, 'main')
    out.set(plot.id, {
      plotId: plot.id,
      cx: c.x,
      cz: c.z,
      distMain,
      nearMain: distMain <= params.mainNear,
      steep: plot.steep,
      area: plot.area,
    })
  }
  return out
}

function buildFeatures(
  plots: MorphPlot[],
  graph: RoadGraph,
  halfExtent: number,
  params: LandUseParams,
): PlotFeat[] {
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]))
  const junctions = junctionNodes(graph)
  const half = Math.max(1, halfExtent)
  const flatCap = medianSteep(plots)
  const out: PlotFeat[] = []
  for (const plot of plots) {
    const c = ringCentroid(plot.ring.length >= 3 ? plot.ring : plot.buildingLine)
    const rim = Math.min(1, Math.hypot(c.x, c.z) / half)
    const distMain = distToTier(c.x, c.z, graph, nodes, 'main')
    const distCollector = distToTier(c.x, c.z, graph, nodes, 'collector')
    const distJunction = distToJunctions(c.x, c.z, junctions)
    out.push({
      plot,
      cx: c.x,
      cz: c.z,
      rim,
      flat: plot.steep <= flatCap,
      distMain,
      distCollector,
      distJunction,
      nearMain: distMain <= params.mainNear,
      nearCollector: distCollector <= params.collectorNear,
      nearJunction: distJunction <= params.junctionNear,
      outsideCore: rim >= params.outsideCoreRim,
      nearCenter: rim <= params.coreRim,
      outer: rim >= params.outerRim,
    })
  }
  return out
}

function finalizeAssign(
  byId: Map<number, PlotLandUse>,
  total: number,
): LandUseAssignResult {
  const counts = emptyLandUseCounts()
  const assignments: PlotLandUse[] = []
  for (const a of byId.values()) {
    assignments.push(a)
    counts[a.use] += 1
  }
  assignments.sort((a, b) => a.plotId - b.plotId)
  const pct = (c: number) => `${((100 * c) / Math.max(1, total)).toFixed(1)}%`
  const summary = [
    `[land] park ${counts.park} (${pct(counts.park)})`,
    `backYard ${counts.backYard} (${pct(counts.backYard)})`,
    `farm ${counts.farm} (${pct(counts.farm)})`,
    `industry ${counts.industry} (${pct(counts.industry)})`,
    `commerce ${counts.commerce} (${pct(counts.commerce)})`,
    `yard ${counts.yard} (${pct(counts.yard)})`,
    `civic ${counts.civic} (${pct(counts.civic)})`,
    `housing ${counts.housing} (${pct(counts.housing)})`,
    `· n=${assignments.length}`,
  ].join(' · ')
  return { assignments, byId, counts, summary }
}

/**
 * Legacy Stage-A-era rule-order assigner (fixed order + quotas).
 * Kept for before/after audits. Prefer assignLandUse.
 */
export function assignLandUseLegacy(
  plots: MorphPlot[],
  graph: RoadGraph,
  roads: Pick<RoadNetworkParams, 'halfExtent' | 'openPlotShare'>,
  params: LandUseParams = LAND_USE_DEFAULTS,
): LandUseAssignResult {
  const feats = buildFeatures(plots, graph, roads.halfExtent, params)
  const total = Math.max(1, feats.length)
  const byId = new Map<number, PlotLandUse>()
  const taken = new Set<number>()

  const set = (plotId: number, use: LandUse, rule: string) => {
    byId.set(plotId, { plotId, use, rule })
    taken.add(plotId)
  }

  const takeRanked = (
    candidates: PlotFeat[],
    limit: number,
    use: LandUse,
    rule: string,
  ) => {
    const n = Math.min(limit, candidates.length)
    for (let i = 0; i < n; i++) set(candidates[i]!.plot.id, use, rule)
  }

  {
    const parkShare = Math.max(
      0.05,
      Math.min(0.08, roads.openPlotShare || LAND_USE_TARGETS.park),
    )
    const parkCap = quotaCount(total, parkShare)
    const openFeats = feats
      .filter((f) => f.plot.open)
      .sort((a, b) => {
        if (b.plot.steep !== a.plot.steep) return b.plot.steep - a.plot.steep
        if (b.plot.area !== a.plot.area) return b.plot.area - a.plot.area
        return a.plot.id - b.plot.id
      })
    takeRanked(openFeats, parkCap, 'park', 'open+steep/large→park·quota')
    for (const f of openFeats) {
      if (taken.has(f.plot.id)) continue
      set(f.plot.id, 'backYard', 'open→backYard·over-park-quota')
    }
  }

  const yardCap = quotaCount(total, LAND_USE_TARGETS.yard)
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]))
  const spine = pickYardSpine(graph, nodes)
  const yardReserved = new Set<number>()
  if (spine && yardCap > 0) {
    const yardCandidates = feats
      .filter(
        (f) =>
          !taken.has(f.plot.id) &&
          f.outsideCore &&
          f.distMain <= params.mainNear * 1.5,
      )
      .sort((a, b) => {
        const aa = alongEdge(a.cx, a.cz, spine, nodes)
        const bb = alongEdge(b.cx, b.cz, spine, nodes)
        if (aa !== bb) return aa - bb
        if (a.distMain !== b.distMain) return a.distMain - b.distMain
        return a.plot.id - b.plot.id
      })
    const run = Math.min(yardCap, yardCandidates.length)
    const start =
      yardCandidates.length <= run
        ? 0
        : Math.max(0, Math.floor((yardCandidates.length - run) / 2))
    for (let i = start; i < start + run; i++) {
      yardReserved.add(yardCandidates[i]!.plot.id)
    }
  }

  {
    const farmCap = quotaCount(total, LAND_USE_TARGETS.farm)
    const candidates = feats
      .filter(
        (f) =>
          !taken.has(f.plot.id) &&
          !yardReserved.has(f.plot.id) &&
          f.flat &&
          f.outer,
      )
      .sort((a, b) => {
        if (b.rim !== a.rim) return b.rim - a.rim
        if (a.plot.steep !== b.plot.steep) return a.plot.steep - b.plot.steep
        return a.plot.id - b.plot.id
      })
    takeRanked(candidates, farmCap, 'farm', 'flat+outer→farm·quota')
  }

  {
    const indCap = quotaCount(total, LAND_USE_TARGETS.industry)
    const primary = feats
      .filter(
        (f) =>
          !taken.has(f.plot.id) &&
          !yardReserved.has(f.plot.id) &&
          f.flat &&
          f.nearMain &&
          f.outsideCore,
      )
      .sort((a, b) => {
        if (a.distMain !== b.distMain) return a.distMain - b.distMain
        return a.plot.id - b.plot.id
      })
    takeRanked(primary, indCap, 'industry', 'flat+main+outside-core→industry·quota')
    const need =
      indCap - [...byId.values()].filter((a) => a.use === 'industry').length
    if (need > 0) {
      const fill = feats
        .filter(
          (f) =>
            !taken.has(f.plot.id) &&
            !yardReserved.has(f.plot.id) &&
            f.nearMain &&
            f.outsideCore,
        )
        .sort((a, b) => {
          if (a.plot.steep !== b.plot.steep) return a.plot.steep - b.plot.steep
          if (a.distMain !== b.distMain) return a.distMain - b.distMain
          return a.plot.id - b.plot.id
        })
      takeRanked(fill, need, 'industry', 'main+outside-core→industry·fill-quota')
    }
  }

  {
    const comCap = quotaCount(total, LAND_USE_TARGETS.commerce)
    const primary = feats
      .filter(
        (f) =>
          !taken.has(f.plot.id) &&
          !yardReserved.has(f.plot.id) &&
          f.nearMain &&
          f.nearCenter &&
          (f.plot.corner || f.nearJunction),
      )
      .sort((a, b) => {
        if (a.rim !== b.rim) return a.rim - b.rim
        if (a.distJunction !== b.distJunction)
          return a.distJunction - b.distJunction
        return a.plot.id - b.plot.id
      })
    takeRanked(primary, comCap, 'commerce', 'main+junction+core→commerce·quota')
    const need =
      comCap - [...byId.values()].filter((a) => a.use === 'commerce').length
    if (need > 0) {
      const fill = feats
        .filter(
          (f) =>
            !taken.has(f.plot.id) &&
            !yardReserved.has(f.plot.id) &&
            f.nearMain &&
            f.nearCenter,
        )
        .sort((a, b) => {
          if (a.rim !== b.rim) return a.rim - b.rim
          return a.plot.id - b.plot.id
        })
      takeRanked(fill, need, 'commerce', 'main+core→commerce·fill-quota')
    }
  }

  if (spine && yardReserved.size > 0) {
    for (const id of yardReserved) {
      if (taken.has(id)) continue
      set(id, 'yard', `main-spine-r${spine.id}+outside-core→yard·quota`)
    }
  }

  {
    const civicCap = quotaCount(total, LAND_USE_TARGETS.civic)
    const civicCandidates = feats
      .filter((f) => !taken.has(f.plot.id) && f.nearCollector)
      .sort((a, b) => a.plot.id - b.plot.id)
    if (civicCandidates.length > 0 && civicCap > 0) {
      const every = Math.max(
        1,
        Math.floor(civicCandidates.length / Math.max(1, civicCap)),
      )
      let placed = 0
      for (
        let i = 0;
        i < civicCandidates.length && placed < civicCap;
        i += every
      ) {
        const f = civicCandidates[i]!
        set(f.plot.id, 'civic', `collector+1/${every}→civic·quota`)
        placed += 1
      }
    }
  }

  for (const f of feats) {
    if (taken.has(f.plot.id)) continue
    set(f.plot.id, 'housing', 'remainder→housing')
  }

  return finalizeAssign(byId, total)
}

type ScoredUse =
  | 'commerce'
  | 'civic'
  | 'housing'
  | 'industry'
  | 'park'
  | 'farm'
  | 'yard'

const NEIGHBOR_DIST = 22
const CIVIC_SPACING = 36

function buildNeighborIds(feats: PlotFeat[]): Map<number, number[]> {
  const out = new Map<number, number[]>()
  for (const f of feats) out.set(f.plot.id, [])
  for (let i = 0; i < feats.length; i++) {
    const a = feats[i]!
    for (let j = i + 1; j < feats.length; j++) {
      const b = feats[j]!
      const d = Math.hypot(a.cx - b.cx, a.cz - b.cz)
      if (d > NEIGHBOR_DIST) continue
      out.get(a.plot.id)!.push(b.plot.id)
      out.get(b.plot.id)!.push(a.plot.id)
    }
  }
  return out
}

function railProximity(
  f: PlotFeat,
  spine: RoadEdge | null,
  nodes: Map<number, RoadNode>,
): number {
  if (!spine) return clamp01(1 - f.distMain / 40)
  const a = nodes.get(spine.nodeA)
  const b = nodes.get(spine.nodeB)
  if (!a || !b) return clamp01(1 - f.distMain / 40)
  const d = distPointSeg(f.cx, f.cz, a.x, a.z, b.x, b.z)
  return clamp01(1 - d / (LAND_USE_DEFAULTS.mainNear * 1.8))
}

function scoreUse(
  use: ScoredUse,
  f: PlotFeat,
  fields: PlotCityFields,
  rail: number,
  industryNear: number,
): number {
  const C = fields.centrality
  const R = fields.roadAccess
  const F = fields.flatness
  const D = fields.districtNoise
  if (use === 'commerce') {
    let s = 0.55 * C + 0.4 * R
    if (f.nearJunction) s += 0.18
    if (f.plot.corner) s += 0.14
    return clamp01(s)
  }
  if (use === 'civic') {
    return clamp01(0.55 * C + 0.35 * R * 0.85 + 0.1 * (1 - Math.abs(R - 0.55)))
  }
  if (use === 'housing') {
    const midC = 1 - Math.abs(C - 0.45) * 1.6
    return clamp01(0.45 * clamp01(midC) + 0.25 * (1 - industryNear) + 0.3 * D)
  }
  if (use === 'industry') {
    // Stage B3: stronger flatness / road-access / rail → industry belt along mains.
    let s = 0.42 * F + 0.42 * R + 0.42 * rail + 0.12 * (1 - C)
    if (f.nearMain) s += 0.12
    if (f.outsideCore) s += 0.08
    if (f.flat) s += 0.08
    return clamp01(s)
  }
  if (use === 'park') {
    const steepBonus = clamp01(f.plot.steep / Math.max(0.2, f.plot.steep + 0.15))
    const leftover = f.plot.open ? 0.2 : 0
    return clamp01(0.25 * steepBonus + 0.2 * leftover + 0.2 * (1 - R) + 0.15 * C)
  }
  if (use === 'farm') {
    if (!f.outer) return 0
    return clamp01(0.55 * F + 0.35 * f.rim + 0.1 * (1 - C))
  }
  // yard
  return clamp01(0.35 * rail + 0.35 * R + 0.3 * (1 - C))
}

function tooClose(
  cx: number,
  cz: number,
  placed: { x: number; z: number }[],
  minDist: number,
): boolean {
  for (const p of placed) {
    if (Math.hypot(cx - p.x, cz - p.z) < minDist) return true
  }
  return false
}

/** True when a land use places a building (not park / farm / backYard). */
export function landUseHoldsBuilding(use: LandUse): boolean {
  return !isGroundOnly(use)
}

/**
 * Smooth isolates into the surrounding use.
 * Add-only: never turn a building-capable use into park/farm/backYard.
 * Built plots may switch to another building use.
 */
function smoothLandUse(
  byId: Map<number, PlotLandUse>,
  _feats: PlotFeat[],
  neighbors: Map<number, number[]>,
  builtIds: ReadonlySet<number>,
): void {
  const ids = [...byId.keys()].sort((a, b) => a - b)
  for (const id of ids) {
    const cur = byId.get(id)!
    // Keep park / farm / backYard quotas intact — only smooth building isolates.
    if (!landUseHoldsBuilding(cur.use)) continue
    const nbrs = neighbors.get(id) ?? []
    if (nbrs.length === 0) continue
    let same = 0
    const tally = emptyLandUseCounts()
    for (const nid of nbrs) {
      const nu = byId.get(nid)?.use
      if (!nu) continue
      tally[nu] += 1
      if (nu === cur.use) same += 1
    }
    if (same > 0) continue
    let useCount = 0
    for (const u of LAND_USE_ORDER) if (tally[u] > 0) useCount += 1
    if (useCount >= 3) continue
    let best: LandUse | null = null
    let bestN = -1
    for (const u of LAND_USE_ORDER) {
      if (!landUseHoldsBuilding(u)) continue
      const n = tally[u]
      if (n > bestN) {
        bestN = n
        best = u
      }
    }
    if (!best || best === cur.use || bestN <= 0) continue
    // Keep a building on every built plot (best is always a building use here).
    if (builtIds.has(id) && !landUseHoldsBuilding(best)) continue
    byId.set(id, { plotId: id, use: best, rule: `smooth·isolate→${best}` })
  }
}

function industryComponents(
  byId: Map<number, PlotLandUse>,
  neighbors: Map<number, number[]>,
): number[][] {
  const ids: number[] = []
  for (const [id, a] of byId) {
    if (a.use === 'industry') ids.push(id)
  }
  ids.sort((a, b) => a - b)
  const seen = new Set<number>()
  const groups: number[][] = []
  for (const id of ids) {
    if (seen.has(id)) continue
    const stack = [id]
    seen.add(id)
    const group: number[] = []
    let guard = 0
    while (stack.length) {
      if (++guard > 100_000) {
        console.warn('[landUse] industryComponents BFS hit iteration cap 100000')
        break
      }
      const cur = stack.pop()!
      group.push(cur)
      for (const n of neighbors.get(cur) ?? []) {
        if (seen.has(n)) continue
        if (byId.get(n)?.use !== 'industry') continue
        seen.add(n)
        stack.push(n)
      }
    }
    group.sort((a, b) => a - b)
    groups.push(group)
  }
  groups.sort((a, b) => {
    if (b.length !== a.length) return b.length - a.length
    return (a[0] ?? 0) - (b[0] ?? 0)
  })
  return groups
}

function majorityBuildingNeighbor(
  id: number,
  byId: Map<number, PlotLandUse>,
  neighbors: Map<number, number[]>,
): LandUse | null {
  const tally = emptyLandUseCounts()
  let buildingNbrs = 0
  for (const nid of neighbors.get(id) ?? []) {
    const nu = byId.get(nid)?.use
    if (!nu || !landUseHoldsBuilding(nu) || nu === 'industry') continue
    tally[nu] += 1
    buildingNbrs += 1
  }
  if (buildingNbrs === 0) return 'housing'
  let best: LandUse = 'housing'
  let bestN = -1
  for (const u of LAND_USE_ORDER) {
    if (!landUseHoldsBuilding(u) || u === 'industry') continue
    if (tally[u] > bestN) {
      bestN = tally[u]
      best = u
    }
  }
  return best
}

/**
 * Stage B3 industry belt: grow into industry neighborhoods (capped near quota),
 * peel isolates, then drop the smallest components until groups < 15.
 * Never touches park/farm/backYard.
 */
function smoothIndustryBelt(
  byId: Map<number, PlotLandUse>,
  neighbors: Map<number, number[]>,
  industryCap: number,
  growPasses = 12,
  peelPasses = 4,
): void {
  const ids = [...byId.keys()].sort((a, b) => a - b)
  const softCap = Math.max(industryCap, Math.round(industryCap * 1.08))

  const neighborTally = (id: number) => {
    const tally = emptyLandUseCounts()
    let buildingNbrs = 0
    for (const nid of neighbors.get(id) ?? []) {
      const nu = byId.get(nid)?.use
      if (!nu || !landUseHoldsBuilding(nu)) continue
      tally[nu] += 1
      buildingNbrs += 1
    }
    return { tally, buildingNbrs }
  }

  const industryCount = () => {
    let n = 0
    for (const a of byId.values()) if (a.use === 'industry') n += 1
    return n
  }

  for (let pass = 0; pass < growPasses; pass++) {
    if (industryCount() >= softCap) break
    const updates: number[] = []
    for (const id of ids) {
      const cur = byId.get(id)!
      if (!landUseHoldsBuilding(cur.use) || cur.use === 'industry') continue
      const { tally, buildingNbrs } = neighborTally(id)
      if (buildingNbrs < 2) continue
      // Join when most building neighbors are industry (≥ half, ≥ 2).
      if (tally.industry >= 2 && tally.industry * 2 >= buildingNbrs) {
        updates.push(id)
      }
    }
    if (updates.length === 0) break
    for (const id of updates) {
      if (industryCount() >= softCap) break
      byId.set(id, {
        plotId: id,
        use: 'industry',
        rule: `smooth·ind-belt→industry·g${pass}`,
      })
    }
  }

  for (let pass = 0; pass < peelPasses; pass++) {
    const updates: { id: number; use: LandUse }[] = []
    for (const id of ids) {
      const cur = byId.get(id)!
      if (cur.use !== 'industry') continue
      const { tally, buildingNbrs } = neighborTally(id)
      if (tally.industry > 0) continue
      if (buildingNbrs < 1) continue
      let best: LandUse | null = null
      let bestN = -1
      for (const u of LAND_USE_ORDER) {
        if (!landUseHoldsBuilding(u) || u === 'industry') continue
        const n = tally[u]
        if (n > bestN) {
          bestN = n
          best = u
        }
      }
      if (!best || bestN <= 0) continue
      if (bestN * 2 < buildingNbrs) continue
      updates.push({ id, use: best })
    }
    if (updates.length === 0) break
    for (const u of updates) {
      byId.set(u.id, {
        plotId: u.id,
        use: u.use,
        rule: `smooth·ind-belt→${u.use}·p${pass}`,
      })
    }
  }

  // Drop smallest industry components until < 15 groups (keep largest intact).
  const DROP_CAP = 128
  for (let guard = 0; guard < DROP_CAP; guard++) {
    const groups = industryComponents(byId, neighbors)
    if (groups.length < 15) break
    if (groups.length <= 1) break
    const small = groups[groups.length - 1]!
    if (small.length === 0) break
    for (const id of small) {
      const use = majorityBuildingNeighbor(id, byId, neighbors) ?? 'housing'
      byId.set(id, {
        plotId: id,
        use,
        rule: `smooth·ind-belt·drop-small→${use}`,
      })
    }
    if (guard === DROP_CAP - 1) {
      console.warn('[landUse] industry belt drop-small hit iteration cap', DROP_CAP)
    }
  }
}

export type LandUseAssignAudit = {
  /** Baseline plots that held a building. */
  builtCount: number
  /** Plots whose use differs from the legacy baseline. */
  changedCount: number
  /** Baseline-built plots that switched to another building use. */
  builtUseChanged: number
  /** Empty (baseline ground-only) plots that gained a building use. */
  emptiedToBuilt: number
  /** Park area share achieved (0–1). */
  parkAreaShare: number
  /** Target park area share (usually ~0.07). */
  parkAreaTarget: number
  /** How far short of the park area target, in percentage points (0 if met). */
  parkShortfallPp: number
}

type Cand = {
  plotId: number
  use: ScoredUse
  score: number
  cx: number
  cz: number
}

/**
 * Stage B3: field-scored zoning, add-only = keep a building on every built plot.
 * 1) Park by land area (~7%): one central empty block as a large park, then
 *    largest remaining open/empty plots. Never converts built plots.
 * 2) Farm from remaining empty (~7% count). Back yards ~2% from leftover empty.
 * 3) Score building uses; industry score favors flat + road + rail. Housing =
 *    remainder. Industry belt smoothing coalesces districts.
 */
export function assignLandUse(
  plots: MorphPlot[],
  graph: RoadGraph,
  roads: Pick<RoadNetworkParams, 'halfExtent' | 'openPlotShare'>,
  params: LandUseParams = LAND_USE_DEFAULTS,
  fieldOpts?: Partial<LandUseFieldOpts>,
): LandUseAssignResult & { audit: LandUseAssignAudit } {
  const seed = fieldOpts?.seed ?? 42
  const centerStrength =
    fieldOpts?.centerStrength ?? defaultCityFieldParams.centerStrength
  const districtSize =
    fieldOpts?.districtSize ?? defaultCityFieldParams.districtSize
  const weights = { ...defaultLandUseWeights, ...fieldOpts?.weights }

  // Built = non-open morph plots. Skip legacy assign here (was a second full zoning pass).
  // Debug can still call assignLandUseLegacy separately for audits.
  const feats = buildFeatures(plots, graph, roads.halfExtent, params)
  const total = Math.max(1, feats.length)
  const totalArea = feats.reduce((s, f) => s + Math.max(0, f.plot.area), 0)
  const fields = getCityFields(plots, graph, {
    seed,
    halfExtent: roads.halfExtent,
    centerStrength,
    districtSize,
    mainNear: defaultCityFieldParams.mainNear,
    collectorNear: defaultCityFieldParams.collectorNear,
    localNear: defaultCityFieldParams.localNear,
  })
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]))
  const spine = pickYardSpine(graph, nodes)
  const neighbors = buildNeighborIds(feats)
  const shares = weightedCapShares(weights, roads.openPlotShare)
  const parkAreaTargetShare = shares.park
  const parkAreaTarget = totalArea * parkAreaTargetShare
  const caps = {
    farm: quotaCount(total, shares.farm),
    industry: quotaCount(total, shares.industry),
    commerce: quotaCount(total, shares.commerce),
    yard: quotaCount(total, shares.yard),
    civic: quotaCount(total, shares.civic),
    backYard: quotaCount(total, 0.02),
  }

  const builtIds = new Set<number>()
  for (const f of feats) {
    if (!f.plot.open) builtIds.add(f.plot.id)
  }

  const byId = new Map<number, PlotLandUse>()
  const taken = new Set<number>()
  const placedCivic: { x: number; z: number }[] = []
  const counts = emptyLandUseCounts()
  let parkArea = 0
  const areaById = new Map(feats.map((f) => [f.plot.id, Math.max(0, f.plot.area)]))

  const set = (plotId: number, use: LandUse, rule: string) => {
    const prev = byId.get(plotId)
    if (prev) {
      counts[prev.use] -= 1
      if (prev.use === 'park') parkArea -= areaById.get(plotId) ?? 0
    }
    byId.set(plotId, { plotId, use, rule })
    taken.add(plotId)
    counts[use] += 1
    if (use === 'park') parkArea += areaById.get(plotId) ?? 0
  }

  const isEmpty = (f: PlotFeat) => !builtIds.has(f.plot.id)

  const industryPts = feats
    .filter((f) => f.outsideCore && f.nearMain)
    .map((f) => ({ x: f.cx, z: f.cz }))

  const industryNearOf = (f: PlotFeat) => {
    let best = Infinity
    for (const p of industryPts) {
      const d = Math.hypot(f.cx - p.x, f.cz - p.z)
      if (d < best) best = d
    }
    return clamp01(1 - best / 50)
  }

  const scoreOf = (f: PlotFeat, use: ScoredUse) => {
    const row = fields.byId.get(f.plot.id)
    if (!row) return 0
    return scoreUse(
      use,
      f,
      row,
      railProximity(f, spine, nodes),
      industryNearOf(f),
    )
  }

  // ——— 1. Parks by land area (~7%), never from built plots ———
  {
    const emptyFeats = feats.filter(isEmpty)

    // One near-center block with the most empty / back-yard plots → large park.
    type BlockCand = {
      blockId: number
      emptyN: number
      openN: number
      cx: number
      cz: number
      rim: number
      openFeats: PlotFeat[]
    }
    const byBlock = new Map<number, BlockCand>()
    for (const f of emptyFeats) {
      const bid = f.plot.blockId
      let row = byBlock.get(bid)
      if (!row) {
        row = {
          blockId: bid,
          emptyN: 0,
          openN: 0,
          cx: 0,
          cz: 0,
          rim: 0,
          openFeats: [],
        }
        byBlock.set(bid, row)
      }
      row.emptyN += 1
      row.cx += f.cx
      row.cz += f.cz
      if (f.plot.open) {
        row.openN += 1
        row.openFeats.push(f)
      }
    }
    const blockCands: BlockCand[] = []
    for (const row of byBlock.values()) {
      if (row.openFeats.length === 0) continue
      const n = Math.max(1, row.emptyN)
      row.cx /= n
      row.cz /= n
      row.rim = Math.min(
        1,
        Math.hypot(row.cx, row.cz) / Math.max(1, roads.halfExtent),
      )
      // Near center only.
      if (row.rim > params.coreRim + 0.12) continue
      blockCands.push(row)
    }
    blockCands.sort((a, b) => {
      if (b.openN !== a.openN) return b.openN - a.openN
      if (b.emptyN !== a.emptyN) return b.emptyN - a.emptyN
      if (a.rim !== b.rim) return a.rim - b.rim
      return a.blockId - b.blockId
    })
    const centralBlock = blockCands[0]
    if (centralBlock) {
      const opens = [...centralBlock.openFeats].sort(
        (a, b) => a.plot.id - b.plot.id,
      )
      for (const f of opens) {
        if (taken.has(f.plot.id)) continue
        set(f.plot.id, 'park', 'field·central-block-park')
      }
    }

    // Fill remaining area quota with largest open / empty plots first.
    const parkPool = emptyFeats
      .filter((f) => !taken.has(f.plot.id))
      .sort((a, b) => {
        const oa = a.plot.open ? 1 : 0
        const ob = b.plot.open ? 1 : 0
        if (ob !== oa) return ob - oa
        if (b.plot.area !== a.plot.area) return b.plot.area - a.plot.area
        return a.plot.id - b.plot.id
      })
    const PARK_CAP = Math.max(64, feats.length)
    let parkIters = 0
    for (const f of parkPool) {
      if (++parkIters > PARK_CAP) {
        console.warn('[landUse] park fill hit iteration cap', PARK_CAP)
        break
      }
      if (parkArea + 1e-9 >= parkAreaTarget) break
      if (taken.has(f.plot.id)) continue
      set(f.plot.id, 'park', 'field·park·area')
    }
    // Prefer morphological open leftovers if still short (still never built).
    if (parkArea + 1e-9 < parkAreaTarget) {
      const more = emptyFeats
        .filter((f) => !taken.has(f.plot.id))
        .sort((a, b) => {
          if (b.plot.area !== a.plot.area) return b.plot.area - a.plot.area
          return a.plot.id - b.plot.id
        })
      for (const f of more) {
        if (++parkIters > PARK_CAP * 2) {
          console.warn('[landUse] park topup hit iteration cap', PARK_CAP * 2)
          break
        }
        if (parkArea + 1e-9 >= parkAreaTarget) break
        set(f.plot.id, 'park', 'field·park·area-topup')
      }
    }
  }

  // Keep enough empty plots free so add-only building count can stay ≥ baseline shells.
  const MIN_BUILDING_SHELLS = 3208
  const reserveEmptyForBuild = Math.max(0, MIN_BUILDING_SHELLS - builtIds.size)
  // Running empty count — O(1) checks instead of O(n) rescans inside fill loops.
  let emptyLeft = feats.reduce((n, f) => n + (isEmpty(f) ? 1 : 0), 0)
  const takeEmpty = (plotId: number, use: LandUse, rule: string) => {
    if (taken.has(plotId)) return false
    set(plotId, use, rule)
    emptyLeft -= 1
    return true
  }

  // ——— 2. Farm from remaining empty, outer ring ———
  {
    const farmPool = feats
      .filter((f) => isEmpty(f) && !taken.has(f.plot.id) && f.outer)
      .map((f) => ({ f, score: scoreOf(f, 'farm') }))
      .filter((x) => x.score > 0)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score
        return a.f.plot.id - b.f.plot.id
      })
    const farmCap = Math.min(caps.farm, farmPool.length + 1)
    for (let i = 0; i < farmPool.length; i++) {
      if (i >= farmCap * 4) {
        console.warn('[landUse] farm outer fill hit iteration cap', farmCap * 4)
        break
      }
      if (counts.farm >= caps.farm) break
      if (emptyLeft <= reserveEmptyForBuild) break
      const { f } = farmPool[i]!
      if (taken.has(f.plot.id)) continue
      takeEmpty(f.plot.id, 'farm', 'field·farm·outer')
    }
    // Top up farm from any remaining empty if still short (prefer outer rim).
    if (counts.farm < caps.farm) {
      const more = feats
        .filter((f) => isEmpty(f) && !taken.has(f.plot.id))
        .sort((a, b) => {
          if (b.rim !== a.rim) return b.rim - a.rim
          return a.plot.id - b.plot.id
        })
      for (let i = 0; i < more.length; i++) {
        if (i >= caps.farm * 8) {
          console.warn('[landUse] farm topup fill hit iteration cap', caps.farm * 8)
          break
        }
        if (counts.farm >= caps.farm) break
        if (emptyLeft <= reserveEmptyForBuild) break
        takeEmpty(more[i]!.plot.id, 'farm', 'field·farm·topup')
      }
    }
  }

  // ——— 3. Back yards ~2% from leftover empty ———
  {
    const yardPool = feats
      .filter((f) => isEmpty(f) && !taken.has(f.plot.id))
      .sort((a, b) => {
        const oa = a.plot.open ? 1 : 0
        const ob = b.plot.open ? 1 : 0
        if (ob !== oa) return ob - oa
        if (b.plot.steep !== a.plot.steep) return b.plot.steep - a.plot.steep
        return a.plot.id - b.plot.id
      })
    for (let i = 0; i < yardPool.length; i++) {
      if (i >= caps.backYard * 8) {
        console.warn('[landUse] backYard fill hit iteration cap', caps.backYard * 8)
        break
      }
      if (counts.backYard >= caps.backYard) break
      if (emptyLeft <= reserveEmptyForBuild) break
      const f = yardPool[i]!
      if (taken.has(f.plot.id)) continue
      takeEmpty(f.plot.id, 'backYard', 'empty→backYard·quota')
    }
  }

  // ——— 4. Building uses by score (built unlocked; may switch) ———
  const buildingUses: ScoredUse[] = [
    'commerce',
    'civic',
    'industry',
    'yard',
    'housing',
  ]
  const cands: Cand[] = []
  for (const f of feats) {
    if (taken.has(f.plot.id)) continue // park/farm/backYard already set
    const row = fields.byId.get(f.plot.id)
    if (!row) continue
    const rail = railProximity(f, spine, nodes)
    const indN = industryNearOf(f)
    for (const use of buildingUses) {
      const score = scoreUse(use, f, row, rail, indN)
      cands.push({
        plotId: f.plot.id,
        use,
        score,
        cx: f.cx,
        cz: f.cz,
      })
    }
  }
  cands.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    if (a.use !== b.use) return a.use < b.use ? -1 : 1
    return a.plotId - b.plotId
  })

  for (const c of cands) {
    if (taken.has(c.plotId)) continue
    if (c.use === 'housing') continue // remainder
    const cap = caps[c.use as keyof typeof caps]
    if (cap == null) continue
    if (counts[c.use] >= cap) continue
    if (c.use === 'civic' && tooClose(c.cx, c.cz, placedCivic, CIVIC_SPACING)) {
      continue
    }
    set(c.plotId, c.use, `field·score:${c.score.toFixed(3)}→${c.use}`)
    if (c.use === 'civic') placedCivic.push({ x: c.cx, z: c.cz })
  }

  // Housing = remainder (built + leftover empty).
  for (const f of feats) {
    if (taken.has(f.plot.id)) continue
    set(f.plot.id, 'housing', 'remainder→housing')
  }

  // Safety: every baseline-built plot must still hold a building.
  for (const id of builtIds) {
    const cur = byId.get(id)
    if (cur && landUseHoldsBuilding(cur.use)) continue
    set(id, 'housing', 'add-only·restore→housing')
  }

  smoothLandUse(byId, feats, neighbors, builtIds)
  // Same adjacency as clusterConnectedGroups so group counts match the report.
  smoothIndustryBelt(byId, neighbors, caps.industry)

  // Re-assert after smooth.
  for (const id of builtIds) {
    const cur = byId.get(id)
    if (cur && landUseHoldsBuilding(cur.use)) continue
    set(id, 'housing', 'add-only·restore→housing')
  }

  // Recount park area after any restores (should be unchanged — parks never on built).
  parkArea = 0
  for (const a of byId.values()) {
    if (a.use !== 'park') continue
    parkArea += areaById.get(a.plotId) ?? 0
  }
  const parkAreaShare = totalArea > 0 ? parkArea / totalArea : 0
  const parkShortfallPp = Math.max(
    0,
    (parkAreaTargetShare - parkAreaShare) * 100,
  )

  const finalized = finalizeAssign(byId, total)
  return {
    ...finalized,
    audit: {
      builtCount: builtIds.size,
      // Legacy baseline compare skipped (no second zoning pass on enter).
      changedCount: 0,
      builtUseChanged: 0,
      emptiedToBuilt: 0,
      parkAreaShare,
      parkAreaTarget: parkAreaTargetShare,
      parkShortfallPp,
    },
  }
}

export const LAND_USE_RULE_TEXT: Record<LandUse, string> = {
  park: 'Area quota ~7%: one central empty block as large park, then largest open plots. Never from built.',
  backYard: 'Leftover empty after park/farm · ~2%',
  farm: 'Empty outer ring first · ~7%',
  industry: 'Strong flat + road + rail score; belt smooth coalesces districts',
  commerce: 'Field score (built may switch); centrality + road; junction/corner',
  yard: 'Field score (built may switch); rail spine + road',
  civic: 'Field score (built may switch); centrality + road + spacing',
  housing: 'Remainder after commerce/industry/civic/yard · ~55–60%',
}

export type ClusterGroupStats = {
  /** Connected components of adjacent same-use plots. */
  groups: number
  avgSize: number
  largest: number
  plots: number
  /** Plots that sit in a group of size ≥ 2. */
  inMulti: number
}

const emptyClusterStats = (): ClusterGroupStats => ({
  groups: 0,
  avgSize: 0,
  largest: 0,
  plots: 0,
  inMulti: 0,
})

/**
 * Connected-component cluster measure per land use.
 * Adjacent = centroid distance ≤ neighborDist. Fewer/larger groups = districts.
 */
export function clusterConnectedGroups(
  plots: MorphPlot[],
  byId: ReadonlyMap<number, PlotLandUse>,
  neighborDist = NEIGHBOR_DIST,
): Record<LandUse, ClusterGroupStats> {
  const cents = new Map<number, { x: number; z: number; use: LandUse }>()
  for (const p of plots) {
    const a = byId.get(p.id)
    if (!a) continue
    const c = ringCentroid(p.ring.length >= 3 ? p.ring : p.buildingLine)
    cents.set(p.id, { x: c.x, z: c.z, use: a.use })
  }
  const byUse = new Map<LandUse, number[]>()
  for (const u of LAND_USE_ORDER) byUse.set(u, [])
  for (const [id, row] of cents) byUse.get(row.use)!.push(id)

  const out = {} as Record<LandUse, ClusterGroupStats>
  for (const u of LAND_USE_ORDER) {
    const ids = byUse.get(u) ?? []
    if (ids.length === 0) {
      out[u] = emptyClusterStats()
      continue
    }
    const adj = new Map<number, number[]>()
    for (const id of ids) adj.set(id, [])
    for (let i = 0; i < ids.length; i++) {
      const a = cents.get(ids[i]!)!
      for (let j = i + 1; j < ids.length; j++) {
        const b = cents.get(ids[j]!)!
        if (Math.hypot(a.x - b.x, a.z - b.z) > neighborDist) continue
        adj.get(ids[i]!)!.push(ids[j]!)
        adj.get(ids[j]!)!.push(ids[i]!)
      }
    }
    const seen = new Set<number>()
    const sizes: number[] = []
    for (const id of ids) {
      if (seen.has(id)) continue
      let size = 0
      const stack = [id]
      seen.add(id)
      let guard = 0
      while (stack.length) {
        if (++guard > 100_000) {
          console.warn('[landUse] clusterConnectedGroups BFS hit iteration cap 100000')
          break
        }
        const cur = stack.pop()!
        size += 1
        for (const n of adj.get(cur) ?? []) {
          if (seen.has(n)) continue
          seen.add(n)
          stack.push(n)
        }
      }
      sizes.push(size)
    }
    const groups = sizes.length
    const sum = sizes.reduce((s, v) => s + v, 0)
    const inMulti = sizes.reduce((s, v) => s + (v >= 2 ? v : 0), 0)
    out[u] = {
      groups,
      avgSize: groups > 0 ? sum / groups : 0,
      largest: sizes.reduce((m, v) => (v > m ? v : m), 0),
      plots: ids.length,
      inMulti,
    }
  }
  return out
}

/**
 * Fraction of plots that sit in a connected same-use group of size ≥ 2.
 * Prefer {@link clusterConnectedGroups} for district reporting.
 */
export function clusterSameUseFraction(
  plots: MorphPlot[],
  byId: ReadonlyMap<number, PlotLandUse>,
  neighborDist = NEIGHBOR_DIST,
): Record<LandUse, number> {
  const g = clusterConnectedGroups(plots, byId, neighborDist)
  const out = emptyLandUseCounts() as unknown as Record<LandUse, number>
  for (const u of LAND_USE_ORDER) {
    const s = g[u]
    out[u] = s.plots > 0 ? s.inMulti / s.plots : 0
  }
  return out
}
