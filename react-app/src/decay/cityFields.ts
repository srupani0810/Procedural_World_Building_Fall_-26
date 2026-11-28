/**
 * Stage A city fields — deterministic 0–1 values sampled per plot.
 * Cached when the road graph / seed / field params change.
 * Does not assign land use. No Math.random.
 */

import type { MorphPlot } from './morphology.ts'
import type { RoadGraph, RoadNode } from './roadGraph.ts'
import type { CityFieldOverlay, RoadTier } from './params.ts'
import { valueNoise2 } from './streetVariation.ts'

export type CityFieldId = Exclude<CityFieldOverlay, 'off'>

export const CITY_FIELD_IDS: CityFieldId[] = [
  'centrality',
  'roadAccess',
  'flatness',
  'districtNoise',
]

export type { CityFieldOverlay }

/** Per-plot field sample — Stage B reads this map. */
export type PlotCityFields = {
  plotId: number
  cx: number
  cz: number
  centrality: number
  roadAccess: number
  flatness: number
  districtNoise: number
}

export type FieldRangeStats = {
  min: number
  mean: number
  max: number
}

export type CityFieldStats = Record<CityFieldId, FieldRangeStats>

export type CityFieldParams = {
  seed: number
  halfExtent: number
  /** 0 = soft falloff; 1 = tight center. */
  centerStrength: number
  /** 0 = fine patches; 1 = large district blobs. */
  districtSize: number
  /** World units — distance soft-caps for road access (match land-use near). */
  mainNear: number
  collectorNear: number
  localNear: number
}

export const defaultCityFieldParams = {
  centerStrength: 0.55,
  districtSize: 0.5,
  mainNear: 16,
  collectorNear: 18,
  localNear: 12,
} as const

const TIER_VALUE: Record<RoadTier, number> = {
  main: 1,
  collector: 0.6,
  local: 0.2,
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v))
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

/** Nearest road edge: distance + tier (same geometry assignLandUse uses). */
function nearestRoad(
  cx: number,
  cz: number,
  graph: RoadGraph,
  nodes: Map<number, RoadNode>,
): { dist: number; tier: RoadTier } {
  let best = Infinity
  let tier: RoadTier = 'local'
  for (const e of graph.edges) {
    const a = nodes.get(e.nodeA)
    const b = nodes.get(e.nodeB)
    if (!a || !b) continue
    const d = distPointSeg(cx, cz, a.x, a.z, b.x, b.z)
    if (d < best) {
      best = d
      tier = e.tier
    }
  }
  return { dist: best, tier }
}

function tierReach(tier: RoadTier, p: CityFieldParams): number {
  if (tier === 'main') return p.mainNear
  if (tier === 'collector') return p.collectorNear
  return p.localNear
}

function medianSteep(plots: MorphPlot[]): number {
  const steeps = plots.map((p) => p.steep)
  if (steeps.length === 0) return 0.5
  steeps.sort((a, b) => a - b)
  return steeps[Math.floor((steeps.length - 1) * 0.5)]!
}

function rangeStats(values: number[]): FieldRangeStats {
  if (values.length === 0) return { min: 0, mean: 0, max: 0 }
  let min = values[0]!
  let max = values[0]!
  let sum = 0
  for (const v of values) {
    if (v < min) min = v
    if (v > max) max = v
    sum += v
  }
  return { min, mean: sum / values.length, max }
}

function emptyStats(): CityFieldStats {
  const z = { min: 0, mean: 0, max: 0 }
  return {
    centrality: { ...z },
    roadAccess: { ...z },
    flatness: { ...z },
    districtNoise: { ...z },
  }
}

/**
 * Centrality 0–1: high at center. Distance is warped by seeded noise so the
 * falloff is not a perfect circle. centerStrength steepens the falloff.
 */
export function sampleCentrality(
  cx: number,
  cz: number,
  halfExtent: number,
  seed: number,
  centerStrength: number,
): number {
  const half = Math.max(1, halfExtent)
  const s = clamp01(centerStrength)
  // Warp amplitude grows slightly with strength so the blob stays organic.
  const warpAmp = (0.12 + 0.18 * s) * half
  const freq = 0.012
  const nx = valueNoise2(cx * freq, cz * freq, seed + 1103) - 0.5
  const nz = valueNoise2(cx * freq + 19.7, cz * freq - 7.3, seed + 2207) - 0.5
  const wx = cx + nx * 2 * warpAmp
  const wz = cz + nz * 2 * warpAmp
  const rim = clamp01(Math.hypot(wx, wz) / half)
  // Soft → tight: exponent 0.7 … 2.4
  const power = 0.7 + s * 1.7
  return clamp01(Math.pow(1 - rim, power))
}

/**
 * Road access 0–1: nearest edge tier value × distance falloff to that edge.
 */
export function sampleRoadAccess(
  cx: number,
  cz: number,
  graph: RoadGraph,
  nodes: Map<number, RoadNode>,
  params: CityFieldParams,
): number {
  if (graph.edges.length === 0) return 0
  const { dist, tier } = nearestRoad(cx, cz, graph, nodes)
  const reach = Math.max(1e-3, tierReach(tier, params))
  const near = clamp01(1 - dist / reach)
  return clamp01(TIER_VALUE[tier] * near)
}

/** Flatness 0–1: 1 = flat vs city median steep. */
export function sampleFlatness(steep: number, median: number): number {
  const m = Math.max(1e-6, median)
  // At median → 0.5; flatter → toward 1; twice median+ → 0.
  return clamp01(1 - steep / (2 * m))
}

/**
 * District noise 0–1: seeded value noise. districtSize ↑ → larger patches
 * (lower frequency).
 */
export function sampleDistrictNoise(
  cx: number,
  cz: number,
  seed: number,
  districtSize: number,
): number {
  const size = clamp01(districtSize)
  // size 0 → freq ~0.045 (fine); size 1 → freq ~0.006 (broad).
  const freq = 0.045 - size * 0.039
  return clamp01(valueNoise2(cx * freq, cz * freq, seed + 4409))
}

export type CityFieldsResult = {
  key: string
  byId: Map<number, PlotCityFields>
  list: PlotCityFields[]
  stats: CityFieldStats
  /** True if every sample is inside [0, 1]. */
  inRange: boolean
}

let cache: CityFieldsResult | null = null

export function cityFieldsCacheKey(
  plots: MorphPlot[],
  graph: RoadGraph,
  params: CityFieldParams,
): string {
  return [
    params.seed | 0,
    params.halfExtent.toFixed(1),
    params.centerStrength.toFixed(3),
    params.districtSize.toFixed(3),
    params.mainNear.toFixed(1),
    params.collectorNear.toFixed(1),
    params.localNear.toFixed(1),
    plots.length,
    graph.nodes.length,
    graph.edges.length,
    graph.edges[0]?.id ?? 0,
    graph.edges[graph.edges.length - 1]?.id ?? 0,
  ].join('|')
}

/**
 * Build / return cached per-plot fields. Safe to call every frame; rebuilds
 * only when the cache key changes.
 */
export function getCityFields(
  plots: MorphPlot[],
  graph: RoadGraph,
  params: CityFieldParams,
): CityFieldsResult {
  const key = cityFieldsCacheKey(plots, graph, params)
  if (cache && cache.key === key) return cache

  const nodes = new Map(graph.nodes.map((n) => [n.id, n]))
  const med = medianSteep(plots)
  const list: PlotCityFields[] = []
  const byId = new Map<number, PlotCityFields>()
  let inRange = true

  for (const plot of plots) {
    const c = ringCentroid(plot.ring.length >= 3 ? plot.ring : plot.buildingLine)
    const centrality = sampleCentrality(
      c.x,
      c.z,
      params.halfExtent,
      params.seed,
      params.centerStrength,
    )
    const roadAccess = sampleRoadAccess(c.x, c.z, graph, nodes, params)
    const flatness = sampleFlatness(plot.steep, med)
    const districtNoise = sampleDistrictNoise(
      c.x,
      c.z,
      params.seed,
      params.districtSize,
    )
    for (const v of [centrality, roadAccess, flatness, districtNoise]) {
      if (v < 0 || v > 1) inRange = false
    }
    const row: PlotCityFields = {
      plotId: plot.id,
      cx: c.x,
      cz: c.z,
      centrality,
      roadAccess,
      flatness,
      districtNoise,
    }
    list.push(row)
    byId.set(plot.id, row)
  }

  const stats: CityFieldStats = emptyStats()
  for (const id of CITY_FIELD_IDS) {
    stats[id] = rangeStats(list.map((r) => r[id]))
  }

  cache = { key, byId, list, stats, inRange }
  return cache
}

/** Clear cache (tests / hard reset). */
export function clearCityFieldsCache(): void {
  cache = null
}

export function fieldValue(row: PlotCityFields, id: CityFieldId): number {
  return row[id]
}

/** Dark → bright grayscale for overlay tint. */
export function cityFieldRgb(t01: number): [number, number, number] {
  const t = clamp01(t01)
  return [0.06 + 0.9 * t, 0.07 + 0.88 * t, 0.09 + 0.82 * t]
}
