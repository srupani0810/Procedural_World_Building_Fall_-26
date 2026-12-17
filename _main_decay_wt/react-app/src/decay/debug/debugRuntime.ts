/**
 * DECAY Debug runtime — module store + timers.
 * When disabled, timedRebuild is a passthrough and nothing is recorded.
 * No Math.random.
 */

import type { JumpDebugInfo } from '../DecayFirstPerson.tsx'

export const DEBUG_REBUILD_CAP = 20
/** Panel / probe publish interval (~4 Hz). */
export const DEBUG_TICK_MS = 250

export type RebuildKind =
  | 'road graph'
  | 'plots + land use'
  | 'buildings'
  | 'walkable map'
  | 'jump solids'
  | 'row house mesh'
  | 'walk-up mesh'
  | 'tenement mesh'
  | 'industry mesh'
  | 'commerce mesh'
  | 'claimed buildings'

export type RebuildEntry = {
  at: number
  kind: RebuildKind | string
  ms: number
  cause: string
}

export type FormInstanceCounts = {
  row: number
  walkup: number
  tenement: number
  factory: number
  warehouse: number
  heavy: number
  rail: number
  cornerShop: number
  mainBlock: number
  civic: number
}

export type AttrBudgetSample = {
  /** Max geometry.attributes count on a wear building mesh. */
  maxAttrs: number
  /** Per-material lines: label · count (red warn if >12). */
  lines: { label: string; count: number }[]
}

export type PerfSample = {
  fps: number
  frameAvgMs: number
  frameWorstMs: number
  drawCalls: number
  triangles: number
  geometries: number
  textures: number
  /** Drawn building instances (visible wear InstancedMesh counts). */
  visibleInstances: number
  visibleMeshes: number
  /** Max WebGL attribute slots bound on wear building materials. */
  maxAttrs: number
  attrLines: { label: string; count: number }[]
  /** LOD tier instance counts (near / mid / far). */
  lodNear: number
  lodMid: number
  lodFar: number
  camPos: [number, number, number]
  camDir: [number, number, number]
  orbitEnabled: boolean | null
}

export type WalkMapDebug = {
  cells: number
  n: number
  halfExtent: number
  buildMs: number
  at: number
}

export type PlotCutterDebug = {
  cutter: string
  plots: number
  buildings: number
  corners: number
  failedPlots: number
}

export type StreetDistrictDebug = {
  id: number
  spacingFactor: number
  angleOffsetDeg: number
  spacing: number
  angleDeg: number
}

export type StreetVariationDebugInfo = {
  seed: number
  districtsStrength: number
  warp: number
  breaks: number
  districts: StreetDistrictDebug[]
}

export type CityFieldDebugStats = {
  centrality: { min: number; mean: number; max: number }
  roadAccess: { min: number; mean: number; max: number }
  flatness: { min: number; mean: number; max: number }
  districtNoise: { min: number; mean: number; max: number }
  inRange: boolean
  plotCount: number
  seed: number
}

export type DebugLive = {
  perf: PerfSample | null
  keysDown: string[]
  jump: JumpDebugInfo | null
  walkMap: WalkMapDebug | null
  forms: FormInstanceCounts
  rebuilds: RebuildEntry[]
  plotCutter: PlotCutterDebug | null
  streetVariation: StreetVariationDebugInfo | null
  cityFields: CityFieldDebugStats | null
}

const emptyForms = (): FormInstanceCounts => ({
  row: 0,
  walkup: 0,
  tenement: 0,
  factory: 0,
  warehouse: 0,
  heavy: 0,
  rail: 0,
  cornerShop: 0,
  mainBlock: 0,
  civic: 0,
})

let enabled = false
let rebuilds: RebuildEntry[] = []
let jump: JumpDebugInfo | null = null
let walkMap: WalkMapDebug | null = null
let forms: FormInstanceCounts = emptyForms()
let perf: PerfSample | null = null
let keysDown: string[] = []
let plotCutter: PlotCutterDebug | null = null
let streetVariation: StreetVariationDebugInfo | null = null
let cityFields: CityFieldDebugStats | null = null
/** Ring of last 60 frame times (ms). */
const frameMs: number[] = []
const FRAME_CAP = 60

export function setDebugRuntimeEnabled(on: boolean): void {
  enabled = on
  if (!on) {
    rebuilds = []
    jump = null
    walkMap = null
    forms = emptyForms()
    perf = null
    keysDown = []
    plotCutter = null
    streetVariation = null
    cityFields = null
    frameMs.length = 0
  }
}

export function recordCityFieldDebug(next: CityFieldDebugStats): void {
  if (!enabled) return
  cityFields = next
}

export function recordPlotCutterDebug(next: PlotCutterDebug): void {
  if (!enabled) return
  plotCutter = next
}

export function recordStreetVariationDebug(next: StreetVariationDebugInfo): void {
  if (!enabled) return
  streetVariation = next
}

export function isDebugRuntimeEnabled(): boolean {
  return enabled
}

/**
 * Passthrough when Debug is off — one boolean check, then `fn()`.
 * Optional `after` runs only while Debug is on (e.g. walk-map size meta).
 */
export function timedRebuild<T>(
  kind: RebuildKind | string,
  cause: string,
  fn: () => T,
  after?: (result: T, ms: number) => void,
): T {
  if (!enabled) return fn()
  const t0 = performance.now()
  const result = fn()
  const ms = performance.now() - t0
  rebuilds = [{ at: performance.now(), kind, ms, cause }, ...rebuilds].slice(
    0,
    DEBUG_REBUILD_CAP,
  )
  after?.(result, ms)
  return result
}

export function recordJumpDebug(info: JumpDebugInfo): void {
  if (!enabled) return
  jump = info
}

export function recordWalkMapDebug(meta: WalkMapDebug): void {
  if (!enabled) return
  walkMap = meta
}

export function recordFormInstances(next: FormInstanceCounts): void {
  if (!enabled) return
  forms = next
}

export function recordKeysDown(codes: string[]): void {
  if (!enabled) return
  keysDown = codes
}

export function pushFrameMs(ms: number): void {
  if (!enabled) return
  frameMs.push(ms)
  if (frameMs.length > FRAME_CAP) frameMs.shift()
}

/** Clear stale city renderer stats (e.g. while Typology lab has unmounted the city). */
export function clearPerfSample(): void {
  perf = null
  frameMs.length = 0
}

export function recordPerf(sample: Omit<PerfSample, 'fps' | 'frameAvgMs' | 'frameWorstMs'> & {
  fps?: number
}): void {
  if (!enabled) return
  let sum = 0
  let worst = 0
  for (const m of frameMs) {
    sum += m
    if (m > worst) worst = m
  }
  const n = frameMs.length
  const avg = n > 0 ? sum / n : 0
  const fps = n > 0 ? 1000 / Math.max(0.001, avg) : 0
  perf = {
    fps,
    frameAvgMs: avg,
    frameWorstMs: worst,
    drawCalls: sample.drawCalls,
    triangles: sample.triangles,
    geometries: sample.geometries,
    textures: sample.textures,
    visibleInstances: sample.visibleInstances ?? 0,
    visibleMeshes: sample.visibleMeshes ?? 0,
    maxAttrs: sample.maxAttrs ?? 0,
    attrLines: sample.attrLines ?? [],
    lodNear: sample.lodNear ?? 0,
    lodMid: sample.lodMid ?? 0,
    lodFar: sample.lodFar ?? 0,
    camPos: sample.camPos,
    camDir: sample.camDir,
    orbitEnabled: sample.orbitEnabled,
  }
}

export function readDebugLive(): DebugLive {
  return {
    perf,
    keysDown: keysDown.slice(),
    jump,
    walkMap,
    forms: { ...forms },
    rebuilds: rebuilds.slice(),
    plotCutter: plotCutter ? { ...plotCutter } : null,
    streetVariation: streetVariation
      ? {
          ...streetVariation,
          districts: streetVariation.districts.map((d) => ({ ...d })),
        }
      : null,
    cityFields: cityFields ? { ...cityFields } : null,
  }
}
