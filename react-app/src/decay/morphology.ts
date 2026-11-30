/**
 * City morphology from the road graph.
 * Blocks = closed road loops. Plots pack along each lot edge (not world AABB).
 * Deterministic — no randomness.
 */

import { isOuterBlockRing, maxMergedArea } from './blockRepair.ts'
import type { HeightFn, Vec2 } from './directionField.ts'
import type { PlotCutter, RoadNetworkParams, RoadTier } from './params.ts'
import { tierHalfWidth } from './params.ts'
import {
  bbox,
  clipHalfPlane,
  clipToConvex,
  degreeStats,
  insetRing,
  pointInRing,
  ringOf,
  signedArea,
  walkFaces,
  nodeMap,
} from './plots.ts'
import type { RoadEdge, RoadGraph, RoadNode } from './roadGraph.ts'

export type MorphPlot = {
  id: number
  blockId: number
  blockKey: string
  ring: Vec2[]
  buildingLine: Vec2[]
  area: number
  corner: boolean
  open: boolean
  roadTouch: number
  steep: number
}

/** Why a block fell back from New → Old (exclusive primary reason). */
export type BlockFallbackReason = 'not_4_sided' | 'thin' | 'seam' | 'warp'

export type BlockFallbackMarker = {
  reason: BlockFallbackReason
  ring: Vec2[]
  cx: number
  cz: number
  sides: number
}

export type BlockFallbackAudit = {
  total: number
  not_4_sided: number
  thin: number
  seam: number
  warp: number
  markers: BlockFallbackMarker[]
}

export type MorphStats = {
  blocks: number
  plots: number
  cornerPlots: number
  openPlots: number
  avgPlotArea: number
  roadShare: number
  sidewalkShare: number
  plotShare: number
  junctions: number
  deadEnds: number
  /** Cutter actually used for the returned plots (after city fallback). */
  activeCutter: PlotCutter
  failedPlots: number
  blockFallbacks: number
  cityCutterFallback: boolean
  cutterBanner: string
  selfCheckOk: boolean
  selfCheckMessage: string
  /** Pairwise plot overlaps within blocks (exact clip intersection). New exact-split target: 0. */
  overlappingPlots: number
  /** Mean over blocks of (Σ plot area / usable lot area). */
  usableCoverPct: number
  blockAreaMin: number
  blockAreaAvg: number
  blockAreaMax: number
  plotsPerBlock: number
  fallbackAudit: BlockFallbackAudit
}

export type BlockCacheEntry = {
  fingerprint: string
  nodeIds: number[]
  plots: Omit<MorphPlot, 'id' | 'blockId'>[]
  usableArea: number
  /** True when this block's cached plots came from Old fallback. */
  fellBack?: boolean
  fallbackReason?: BlockFallbackReason
}

export type MorphCache = {
  blocks: Map<string, BlockCacheEntry>
}

export type MorphologyResult = {
  plots: MorphPlot[]
  stats: MorphStats
  log: string[]
  curbInset: number
  cache: MorphCache
  rebuiltBlocks: number
}

const AREA_EPS = 2.5
const MIN_FRONT = 2.2
const MIN_DEPTH = 2.0
/** New cutter — buildable floor (frontage / depth / area). */
const NEW_MIN_FRONT = 4
const NEW_MIN_DEPTH = 4
const NEW_MIN_AREA = 20

export function emptyMorphCache(): MorphCache {
  return { blocks: new Map() }
}

function centroid(ring: Vec2[]): Vec2 {
  let x = 0
  let z = 0
  for (const p of ring) {
    x += p.x
    z += p.z
  }
  const n = Math.max(1, ring.length)
  return { x: x / n, z: z / n }
}

function edgeLen(a: RoadNode, b: RoadNode) {
  return Math.hypot(b.x - a.x, b.z - a.z)
}

function canonFaceKey(nodeIds: number[]): string {
  const n = nodeIds.length
  if (n === 0) return ''
  const fwd = (s: number) => {
    const parts: number[] = []
    for (let i = 0; i < n; i++) parts.push(nodeIds[(s + i) % n]!)
    return parts.join(',')
  }
  const revIds = [...nodeIds].reverse()
  const rev = (s: number) => {
    const parts: number[] = []
    for (let i = 0; i < n; i++) parts.push(revIds[(s + i) % n]!)
    return parts.join(',')
  }
  let best = fwd(0)
  for (let s = 1; s < n; s++) {
    const a = fwd(s)
    if (a < best) best = a
  }
  for (let s = 0; s < n; s++) {
    const a = rev(s)
    if (a < best) best = a
  }
  return best
}

/** Bump when New packer semantics change so block cache cannot reuse stale parcels. */
const NEW_PACKER_REV = 2

function morphParamKey(roads: RoadNetworkParams): string {
  return [
    roads.localWidth,
    roads.collectorWidth,
    roads.mainWidth,
    roads.sidewalkWidth,
    roads.frontSetback,
    roads.sideSetback,
    roads.backSetback,
    roads.plotFrontage,
    roads.plotDepth,
    roads.backLanes ? 1 : 0,
    roads.openPlotShare,
    roads.blockSize,
    roads.blockShape,
    roads.plotCutter,
    roads.plotVariation ?? 0,
    NEW_PACKER_REV,
  ].join('|')
}

function emptyFallbackAudit(): BlockFallbackAudit {
  return { total: 0, not_4_sided: 0, thin: 0, seam: 0, warp: 0, markers: [] }
}

/** True when a 4-gon is nearly rectangular (edge-pack safe). */
function isCleanQuad(lot: Vec2[]): boolean {
  if (lot.length !== 4 || !lotIsConvex(lot)) return false
  const lens: number[] = []
  for (let i = 0; i < 4; i++) {
    lens.push(edgeLen2(lot[i]!, lot[(i + 1) % 4]!))
  }
  const a = lens[0]!
  const b = lens[1]!
  const c = lens[2]!
  const d = lens[3]!
  const oppOk =
    Math.min(a, c) / Math.max(a, c) >= 0.72 && Math.min(b, d) / Math.max(b, d) >= 0.72
  if (!oppOk) return false
  for (let i = 0; i < 4; i++) {
    const p0 = lot[i]!
    const p1 = lot[(i + 1) % 4]!
    const p2 = lot[(i + 2) % 4]!
    const e0x = p1.x - p0.x
    const e0z = p1.z - p0.z
    const e1x = p2.x - p1.x
    const e1z = p2.z - p1.z
    const l0 = Math.hypot(e0x, e0z) || 1
    const l1 = Math.hypot(e1x, e1z) || 1
    const dot = Math.abs((e0x * e1x + e0z * e1z) / (l0 * l1))
    // Near-orthogonal corners (cos within ~0.35 ≈ 70–110°).
    if (dot > 0.35) return false
  }
  return true
}

/**
 * Exclusive fallback bucket for audit / markers.
 * Priority: not 4-sided → seam → warp (skewed 4-gon) → thin.
 */
function classifyFallbackReason(
  raw: Vec2[],
  lot: Vec2[] | null,
  roads: RoadNetworkParams,
): BlockFallbackReason {
  const sides = lot && lot.length >= 3 ? lot.length : raw.length
  if (sides !== 4) return 'not_4_sided'
  const poly = lot && lot.length >= 3 ? lot : raw
  if (nearDistrictSeam(poly, roads)) return 'seam'
  if (!isCleanQuad(poly)) return 'warp'
  return 'thin'
}

/** Block straddles a Voronoi district boundary (district-seam irregularity). */
function nearDistrictSeam(ring: Vec2[], roads: RoadNetworkParams): boolean {
  if (roads.districtsStrength < 0.05 || ring.length < 3) return false
  // Lazy import avoided — districts rebuilt from same params as the graph.
  // Use a light inline Voronoi check matching streetVariation.buildStreetDistricts.
  const districts = buildDistrictSites(roads)
  if (districts.length < 2) return false
  const c = centroid(ring)
  const home = nearestDistrictIdx(c.x, c.z, districts)
  for (const p of ring) {
    if (nearestDistrictIdx(p.x, p.z, districts) !== home) return true
  }
  // Mid-edge samples catch seams that miss vertices.
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    const mx = (a.x + b.x) * 0.5
    const mz = (a.z + b.z) * 0.5
    if (nearestDistrictIdx(mx, mz, districts) !== home) return true
  }
  return false
}

type DistSite = { cx: number; cz: number }

function buildDistrictSites(roads: RoadNetworkParams): DistSite[] {
  const strength = Math.max(0, Math.min(1, roads.districtsStrength))
  const seed = roads.variationSeed | 0
  const h = roads.halfExtent
  if (strength < 1e-6) return [{ cx: 0, cz: 0 }]
  const count = 5 + Math.round(strength * 4)
  const out: DistSite[] = []
  for (let i = 0; i < count; i++) {
    const u = hash01(i * 17 + 3, seed * 13 + 7, seed + 101)
    const v = hash01(i * 31 + 5, seed * 19 + 11, seed + 202)
    out.push({
      cx: (u * 2 - 1) * h * 0.82,
      cz: (v * 2 - 1) * h * 0.82,
    })
  }
  return out
}

function hash01(ix: number, iz: number, salt: number) {
  let n = (ix | 0) * 374761393 + (iz | 0) * 668265263 + (salt | 0) * 982451653
  n = (n ^ (n >>> 13)) * 1274126177
  n = n ^ (n >>> 16)
  return (n >>> 0) / 4294967295
}

function nearestDistrictIdx(x: number, z: number, districts: DistSite[]): number {
  let best = 0
  let bestD = Infinity
  for (let i = 0; i < districts.length; i++) {
    const d = districts[i]!
    const dx = x - d.cx
    const dz = z - d.cz
    const dist = dx * dx + dz * dz
    if (dist < bestD) {
      bestD = dist
      best = i
    }
  }
  return best
}

function ringHasNaN(ring: Vec2[]): boolean {
  for (const p of ring) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) return true
  }
  return false
}

/** Non-open plots must be buildable: valid buildingLine, area, street front. */
export function validateMorphPlot(
  p: Pick<MorphPlot, 'open' | 'buildingLine' | 'ring' | 'area' | 'roadTouch'>,
): string | null {
  if (ringHasNaN(p.ring) || ringHasNaN(p.buildingLine)) return 'NaN in ring/buildingLine'
  if (p.ring.length < 3) return 'ring < 3'
  if (!(p.area > 0) || !Number.isFinite(p.area)) return 'bad area'
  if (Math.abs(signedArea(p.ring)) < AREA_EPS * 0.25) return 'degenerate ring'
  if (p.open) return null
  if (!p.buildingLine || p.buildingLine.length < 3) return 'buildingLine < 3'
  if (Math.abs(signedArea(p.buildingLine)) < 1e-6) return 'buildingLine area 0'
  if (p.roadTouch < 1) return 'no street edge (roadTouch < 1)'
  const bl = p.buildingLine
  if (bl.length >= 2) {
    const front = Math.hypot(bl[1]!.x - bl[0]!.x, bl[1]!.z - bl[0]!.z)
    if (front < 1e-4) return 'zero street front on buildingLine'
  }
  return null
}

function faceFingerprint(
  nodeIds: number[],
  nodes: Map<number, RoadNode>,
  roads: RoadNetworkParams,
): string {
  const pts = nodeIds
    .map((id) => {
      const n = nodes.get(id)
      return n ? `${id}:${n.x.toFixed(3)},${n.z.toFixed(3)}` : `${id}:?`
    })
    .join(';')
  return `${pts}#${morphParamKey(roads)}`
}

function edgeLen2(a: Vec2, b: Vec2) {
  return Math.hypot(b.x - a.x, b.z - a.z)
}

/** Inward unit normal for a ring edge (works for CW or CCW). */
function inwardNormal(a: Vec2, b: Vec2, areaSign: number): Vec2 {
  const dx = b.x - a.x
  const dz = b.z - a.z
  const len = Math.hypot(dx, dz) || 1
  // Left of A→B for CCW (positive area).
  let nx = -dz / len
  let nz = dx / len
  if (areaSign < 0) {
    nx = -nx
    nz = -nz
  }
  return { x: nx, z: nz }
}

function inwardDepth(lot: Vec2[], origin: Vec2, n: Vec2, maxD: number): number {
  if (maxD <= 0) return 0
  let lo = 0
  let hi = maxD
  // Ensure start is inside; if not, no depth.
  if (!pointInRing(lot, origin.x + n.x * 0.05, origin.z + n.z * 0.05)) return 0
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) * 0.5
    const p = { x: origin.x + n.x * mid, z: origin.z + n.z * mid }
    if (pointInRing(lot, p.x, p.z)) lo = mid
    else hi = mid
  }
  return lo
}

function lerp(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }
}

function ringFromQuad(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2): Vec2[] {
  return [p0, p1, p2, p3]
}

type RawParcel = {
  ring: Vec2[]
  buildingLine: Vec2[]
  corner: boolean
  open: boolean
  edgeIndex: number
}

function clipRingToLot(ring: Vec2[], lot: Vec2[]): Vec2[] | null {
  const c = centroid(ring)
  if (!pointInRing(lot, c.x, c.z)) return null
  if (Math.abs(signedArea(ring)) < AREA_EPS) return null
  // Soft-pull any vertex that sits outside the lot back toward the centroid.
  const out: Vec2[] = ring.map((p) => {
    if (pointInRing(lot, p.x, p.z)) return { x: p.x, z: p.z }
    return { x: c.x + (p.x - c.x) * 0.82, z: c.z + (p.z - c.z) * 0.82 }
  })
  if (!pointInRing(lot, centroid(out).x, centroid(out).z)) return null
  if (Math.abs(signedArea(out)) < AREA_EPS) return null
  return out
}

function overlapsExisting(ring: Vec2[], existing: RawParcel[]): boolean {
  const c = centroid(ring)
  for (const e of existing) {
    if (pointInRing(e.ring, c.x, c.z)) return true
    const ec = centroid(e.ring)
    if (pointInRing(ring, ec.x, ec.z)) return true
  }
  return false
}

function sampleSteep(ring: Vec2[], heightAt: HeightFn): number {
  const b = bbox(ring)
  const step = Math.max(1.2, Math.min(b.w, b.h) / 4)
  let maxS = 0
  for (let x = b.minX; x <= b.maxX; x += step) {
    for (let z = b.minZ; z <= b.maxZ; z += step) {
      if (!pointInRing(ring, x, z)) continue
      const h0 = heightAt(x, z)
      const hx = heightAt(x + 0.8, z)
      const hz = heightAt(x, z + 0.8)
      const s = Math.max(Math.abs(hx - h0), Math.abs(hz - h0)) / 0.8
      if (s > maxS) maxS = s
    }
  }
  return maxS
}

/**
 * Pack plots along every edge of the lot polygon.
 * Depth is capped to half the inward clearance so opposite edges never overlap.
 * Adjacent-edge corner overlaps are skipped (first edge keeps the corner).
 * Leftover frontage joins the last plot, or becomes an open remnant if large.
 */
function packLotAlongEdges(
  lot: Vec2[],
  roads: RoadNetworkParams,
): RawParcel[] {
  const area = signedArea(lot)
  if (Math.abs(area) < AREA_EPS) return []
  const areaSign = Math.sign(area) || 1
  const n = lot.length
  const frontage = Math.max(MIN_FRONT, roads.plotFrontage)
  const targetDepth = Math.max(MIN_DEPTH, roads.plotDepth)
  const sideGap = Math.max(0, roads.sideSetback)
  const backGap = Math.max(0, roads.backSetback)
  const out: RawParcel[] = []

  for (let ei = 0; ei < n; ei++) {
    const A = lot[ei]!
    const B = lot[(ei + 1) % n]!
    const L = edgeLen2(A, B)
    if (L < MIN_FRONT * 0.85) continue
    const N = inwardNormal(A, B, areaSign)
    const mid = lerp(A, B, 0.5)
    const probe = { x: mid.x + N.x * 0.08, z: mid.z + N.z * 0.08 }
    const avail = inwardDepth(lot, probe, N, Math.max(L, targetDepth * 4))
    const halfClear = Math.max(0, avail * 0.5 - backGap * 0.5)
    let depth = Math.min(targetDepth, halfClear)
    if (roads.backLanes) depth = Math.min(depth, Math.max(MIN_DEPTH, halfClear * 0.92))
    if (depth < MIN_DEPTH * 0.85) continue

    const cornerW = Math.min(frontage, Math.max(MIN_FRONT, depth), L * 0.42)
    type Seg = { w: number; open: boolean; corner: boolean }
    const segs: Seg[] = []
    if (L >= cornerW * 2 + MIN_FRONT * 0.9) {
      segs.push({ w: cornerW, open: false, corner: true })
      const midLen = L - 2 * cornerW
      let midCount = Math.floor((midLen + 1e-6) / frontage)
      if (midCount < 1 && midLen >= MIN_FRONT) midCount = 1
      if (midCount >= 1) {
        const gaps = Math.max(0, midCount - 1) * sideGap
        const usable = Math.max(MIN_FRONT, midLen - gaps)
        const rem = usable - midCount * frontage
        if (midCount === 1) segs.push({ w: usable, open: false, corner: false })
        else if (rem < frontage * 0.4) {
          const extra = rem / midCount
          for (let i = 0; i < midCount; i++) segs.push({ w: frontage + extra, open: false, corner: false })
        } else {
          for (let i = 0; i < midCount; i++) segs.push({ w: frontage, open: false, corner: false })
          segs.push({ w: rem, open: true, corner: false })
        }
      }
      segs.push({ w: cornerW, open: false, corner: true })
    } else {
      segs.push({ w: L, open: false, corner: false })
    }

    let cursor = 0
    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i]!
      const t0 = cursor / L
      cursor += seg.w
      const t1 = cursor / L
      if (i < segs.length - 1) {
        const nxt = segs[i + 1]!
        if (!seg.corner && !nxt.corner) cursor += sideGap
      }
      const p0 = lerp(A, B, t0)
      const p1 = lerp(A, B, Math.min(1, t1))
      const p2 = { x: p1.x + N.x * depth, z: p1.z + N.z * depth }
      const p3 = { x: p0.x + N.x * depth, z: p0.z + N.z * depth }
      const ring = clipRingToLot(ringFromQuad(p0, p1, p2, p3), lot)
      if (!ring || overlapsExisting(ring, out)) continue
      const blDepth = Math.max(0.2, Math.min(depth * 0.35, backGap + 0.25))
      const buildingLine =
        clipRingToLot(
          ringFromQuad(
            { x: p0.x + N.x * blDepth, z: p0.z + N.z * blDepth },
            { x: p1.x + N.x * blDepth, z: p1.z + N.z * blDepth },
            { x: p2.x - N.x * blDepth * 0.25, z: p2.z - N.z * blDepth * 0.25 },
            { x: p3.x - N.x * blDepth * 0.25, z: p3.z - N.z * blDepth * 0.25 },
          ),
          lot,
        ) ?? ring
      out.push({
        ring,
        buildingLine,
        corner: seg.corner && !seg.open,
        open: seg.open,
        edgeIndex: ei,
      })
    }
  }

  return out
}

/** Keep points at least as close to edge ei as to any other edge (exact bisector). */
function clipCloserToEdge(ring: Vec2[], lot: Vec2[], ei: number): Vec2[] {
  const n = lot.length
  if (ring.length < 3 || n < 3) return []
  const areaSign = Math.sign(signedArea(lot)) || 1
  const A = lot[ei]!
  const B = lot[(ei + 1) % n]!
  const Ni = inwardNormal(A, B, areaSign)
  const ci = Ni.x * A.x + Ni.z * A.z
  let out = ring
  for (let j = 0; j < n; j++) {
    if (j === ei) continue
    const C = lot[j]!
    const D = lot[(j + 1) % n]!
    const Nj = inwardNormal(C, D, areaSign)
    const cj = Nj.x * C.x + Nj.z * C.z
    out = clipHalfPlane(out, Ni.x - Nj.x, Ni.z - Nj.z, ci - cj)
    if (out.length < 3) return []
  }
  return out
}

/** Convex inset: inward distance ≥ dist on every edge. */
function exactInset(lot: Vec2[], dist: number): Vec2[] | null {
  if (dist <= 1e-9) return lot.map((p) => ({ x: p.x, z: p.z }))
  const n = lot.length
  if (n < 3) return null
  const areaSign = Math.sign(signedArea(lot)) || 1
  let out = lot.map((p) => ({ x: p.x, z: p.z }))
  for (let i = 0; i < n; i++) {
    const A = lot[i]!
    const N = inwardNormal(A, lot[(i + 1) % n]!, areaSign)
    out = clipHalfPlane(out, -N.x, -N.z, -(N.x * A.x + N.z * A.z) - dist)
    if (out.length < 3) return null
  }
  if (Math.abs(signedArea(out)) < AREA_EPS) return null
  if (signedArea(out) * signedArea(lot) < 0) return null
  return out
}

function ringsOverlapExact(a: Vec2[], b: Vec2[]): boolean {
  const inter = clipToConvex(a, b)
  return inter.length >= 3 && Math.abs(signedArea(inter)) > AREA_EPS
}

function clipAwayConvex(subject: Vec2[], obstacle: Vec2[], keepHint: Vec2): Vec2[] {
  let out = subject
  const oSign = Math.sign(signedArea(obstacle)) || 1
  const n = obstacle.length
  for (let iter = 0; iter < n + 2; iter++) {
    if (!ringsOverlapExact(out, obstacle)) return out
    let best: Vec2[] = []
    let bestArea = -1
    for (let i = 0; i < n; i++) {
      const a = obstacle[i]!
      const b = obstacle[(i + 1) % n]!
      const dx = b.x - a.x
      const dz = b.z - a.z
      const nx = dz * oSign
      const nz = -dx * oSign
      const c = nx * a.x + nz * a.z
      if (nx * keepHint.x + nz * keepHint.z < c - 1e-8) continue
      const clipped = clipHalfPlane(out, -nx, -nz, -c)
      const area = clipped.length >= 3 ? Math.abs(signedArea(clipped)) : 0
      if (area > bestArea) {
        bestArea = area
        best = clipped
      }
    }
    if (bestArea < AREA_EPS) return []
    out = best
  }
  return out
}

function makeBuildingLine(
  p0: Vec2,
  p1: Vec2,
  p2: Vec2,
  p3: Vec2,
  N: Vec2,
  depth: number,
  backGap: number,
  lot: Vec2[],
  fallback: Vec2[],
): Vec2[] {
  const blDepth = Math.max(0.2, Math.min(depth * 0.35, backGap + 0.25))
  const q0 = { x: p0.x + N.x * blDepth, z: p0.z + N.z * blDepth }
  const q1 = { x: p1.x + N.x * blDepth, z: p1.z + N.z * blDepth }
  const q2 = { x: p2.x - N.x * blDepth * 0.25, z: p2.z - N.z * blDepth * 0.25 }
  const q3 = { x: p3.x - N.x * blDepth * 0.25, z: p3.z - N.z * blDepth * 0.25 }
  const ordered = ringFromQuad(q0, q1, q2, q3)
  const clipped = clipToConvex(ordered, lot)
  return clipped.length >= 3 && Math.abs(signedArea(clipped)) > 1e-6 ? ordered : fallback
}

/** Longest edge of a ring (rotation-safe). */
function longestEdge(ring: Vec2[]): number {
  let best = 0
  for (let i = 0; i < ring.length; i++) {
    best = Math.max(best, edgeLen2(ring[i]!, ring[(i + 1) % ring.length]!))
  }
  return best
}

/** Street-front for stats: buildingLine first edge, else longest ring edge. */
function parcelFrontage(p: RawParcel): number {
  const bl = p.buildingLine
  if (bl.length >= 2) {
    const f = edgeLen2(bl[0]!, bl[1]!)
    if (f > 1e-6) return f
  }
  return longestEdge(p.ring)
}

/** Depth ≈ area / frontage (rejects thin spines). */
function _parcelDepth(p: RawParcel): number {
  const front = Math.max(parcelFrontage(p), longestEdge(p.ring) * 0.5)
  const area = Math.abs(signedArea(p.ring))
  if (front < 1e-6) return 0
  return area / front
}
void _parcelDepth

function parcelMeetsNewMin(p: RawParcel): boolean {
  if (p.open) return true
  const area = Math.abs(signedArea(p.ring))
  const long = longestEdge(p.ring)
  const depth = long > 1e-6 ? area / long : 0
  // long ≈ frontage or depth side; depth = area/long ≈ the other extent.
  return (
    long + 1e-4 >= NEW_MIN_FRONT &&
    depth + 1e-4 >= NEW_MIN_DEPTH &&
    area + 0.05 >= NEW_MIN_AREA
  )
}

/** Final gate on MorphPlot buildables (catches fallback shells). */
function morphMeetsNewMin(p: Pick<MorphPlot, 'open' | 'ring' | 'area'>): boolean {
  if (p.open) return true
  const area = Math.abs(signedArea(p.ring))
  const long = longestEdge(p.ring)
  const depth = long > 1e-6 ? area / long : 0
  return (
    long + 1e-4 >= NEW_MIN_FRONT &&
    depth + 1e-4 >= NEW_MIN_DEPTH &&
    area + 0.05 >= NEW_MIN_AREA &&
    p.area + 0.05 >= NEW_MIN_AREA
  )
}

/** True if ring shares a boundary stretch with the lot curb (street/lane). */
function ringTouchesLotBoundary(ring: Vec2[], lot: Vec2[], eps = 0.35): boolean {
  if (ring.length < 2 || lot.length < 2) return false
  for (const p of ring) {
    for (let i = 0; i < lot.length; i++) {
      const a = lot[i]!
      const b = lot[(i + 1) % lot.length]!
      const abx = b.x - a.x
      const abz = b.z - a.z
      const L2 = abx * abx + abz * abz
      if (L2 < 1e-12) continue
      let t = ((p.x - a.x) * abx + (p.z - a.z) * abz) / L2
      t = Math.max(0, Math.min(1, t))
      const qx = a.x + abx * t
      const qz = a.z + abz * t
      if (Math.hypot(p.x - qx, p.z - qz) <= eps) return true
    }
  }
  return false
}

/**
 * Drop undersized buildable parcels (slivers) so leftover folds into the core yard.
 * Open parcels are kept. No hull-union (that created overlaps).
 */
function enforceNewMinSizes(parcels: RawParcel[], _lot: Vec2[]): RawParcel[] {
  return parcels.filter((p) => {
    if (p.ring.length < 3 || Math.abs(signedArea(p.ring)) < AREA_EPS) return false
    if (p.open) return true
    return parcelMeetsNewMin(p)
  })
}

/**
 * New exact pack: corners first, mid strips exclusive by edge Voronoi,
 * shared edges via half-plane clips — no centroid pull, no area overlap.
 * Mid count = max(1, round(midLen / plotFrontage)) so the frontage slider bites.
 */
function packLotAlongEdgesNew(
  lotIn: Vec2[],
  roads: RoadNetworkParams,
): RawParcel[] {
  const lot = signedArea(lotIn) >= 0 ? lotIn : [...lotIn].reverse()
  const area = signedArea(lot)
  if (Math.abs(area) < AREA_EPS) return []
  const areaSign = 1
  const n = lot.length
  const frontage = Math.max(NEW_MIN_FRONT, roads.plotFrontage)
  const targetDepth = Math.max(NEW_MIN_DEPTH, roads.plotDepth)
  const sideGap = Math.max(0, roads.sideSetback)
  const backGap = Math.max(0, roads.backSetback)
  const out: RawParcel[] = []
  const placed: Vec2[][] = []

  // Depth = plotDepth, capped by inward room (Voronoi keeps opposite edges exclusive).
  const edgeDepth: number[] = []
  const edgeLens: number[] = []
  for (let ei = 0; ei < n; ei++) {
    const A = lot[ei]!
    const B = lot[(ei + 1) % n]!
    const L = edgeLen2(A, B)
    edgeLens.push(L)
    const N = inwardNormal(A, B, areaSign)
    const mid = lerp(A, B, 0.5)
    const probe = { x: mid.x + N.x * 0.08, z: mid.z + N.z * 0.08 }
    const avail = inwardDepth(lot, probe, N, Math.max(L, targetDepth * 4))
    let depth = Math.min(targetDepth, Math.max(0, avail - backGap * 0.35))
    if (roads.backLanes) depth = Math.min(depth, Math.max(NEW_MIN_DEPTH * 0.75, depth * 0.92))
    if (depth + 1e-6 < NEW_MIN_DEPTH) depth = 0
    edgeDepth.push(depth)
  }

  // Corner width: one convex plot per vertex (strip intersection ≈ cw×cw).
  // Need cw² ≥ NEW_MIN_AREA. Prefer ~0.5×frontage so midLen/frontage ≈ 1 at
  // default spacing (about 2 lots along each side including corners).
  const cornerMinW = Math.max(NEW_MIN_FRONT, Math.sqrt(NEW_MIN_AREA) * 1.05)
  const cornerW: number[] = []
  for (let i = 0; i < n; i++) {
    const d = Math.min(edgeDepth[(i + n - 1) % n]!, edgeDepth[i]!)
    const Lp = edgeLens[(i + n - 1) % n]!
    const Ln = edgeLens[i]!
    const want = Math.max(cornerMinW, Math.min(frontage * 0.65, d * 0.65))
    cornerW.push(Math.min(want, Lp * 0.38, Ln * 0.38))
  }

  const cornerPlaced = new Array<boolean>(n).fill(false)

  // Corners first — intersection of the two end strips (exact).
  for (let vi = 0; vi < n; vi++) {
    const U = lot[(vi + n - 1) % n]!
    const V = lot[vi]!
    const W = lot[(vi + 1) % n]!
    const Lprev = edgeLens[(vi + n - 1) % n]!
    const Lnext = edgeLens[vi]!
    const cw = cornerW[vi]!
    const dPrev = edgeDepth[(vi + n - 1) % n]!
    const dNext = edgeDepth[vi]!
    if (cw + 1e-6 < cornerMinW || dPrev + 1e-6 < NEW_MIN_DEPTH || dNext + 1e-6 < NEW_MIN_DEPTH)
      continue
    if (Lprev < cornerMinW || Lnext < cornerMinW) continue
    const Nprev = inwardNormal(U, V, areaSign)
    const Nnext = inwardNormal(V, W, areaSign)
    const a0 = lerp(U, V, Math.max(0, (Lprev - cw) / Lprev))
    const a1 = V
    const a2 = { x: a1.x + Nprev.x * dPrev, z: a1.z + Nprev.z * dPrev }
    const a3 = { x: a0.x + Nprev.x * dPrev, z: a0.z + Nprev.z * dPrev }
    const b0 = V
    const b1 = lerp(V, W, Math.min(1, cw / Lnext))
    const b2 = { x: b1.x + Nnext.x * dNext, z: b1.z + Nnext.z * dNext }
    const b3 = { x: b0.x + Nnext.x * dNext, z: b0.z + Nnext.z * dNext }
    const s1 = clipToConvex(ringFromQuad(a0, a1, a2, a3), lot)
    const s2 = clipToConvex(ringFromQuad(b0, b1, b2, b3), lot)
    if (s1.length < 3 || s2.length < 3) continue
    let ring = clipToConvex(s1, s2)
    if (ring.length < 3 || Math.abs(signedArea(ring)) < AREA_EPS) continue
    for (const obs of placed) {
      ring = clipAwayConvex(ring, obs, V)
      if (ring.length < 3) break
    }
    if (ring.length < 3 || Math.abs(signedArea(ring)) < AREA_EPS) continue
    if (placed.some((obs) => ringsOverlapExact(ring, obs))) continue
    const depth = Math.min(dPrev, dNext)
    const N = inwardNormal(a0, a1, areaSign)
    const candidate: RawParcel = {
      ring,
      buildingLine: makeBuildingLine(a0, a1, a2, a3, N, depth, backGap, lot, ring),
      corner: true,
      open: false,
      edgeIndex: vi,
    }
    if (!parcelMeetsNewMin(candidate)) continue
    out.push(candidate)
    placed.push(ring)
    cornerPlaced[vi] = true
  }

  // Mid-edge: count = max(1, round(midLen / plotFrontage)); equal widths; drop count if under mins.
  for (let ei = 0; ei < n; ei++) {
    const A = lot[ei]!
    const B = lot[(ei + 1) % n]!
    const L = edgeLens[ei]!
    const depth = edgeDepth[ei]!
    if (L < NEW_MIN_FRONT || depth + 1e-6 < NEW_MIN_DEPTH) continue
    const N = inwardNormal(A, B, areaSign)
    const w0 = cornerPlaced[ei] ? cornerW[ei]! : 0
    const w1 = cornerPlaced[(ei + 1) % n]! ? cornerW[(ei + 1) % n]! : 0
    const midStart = w0
    const midEnd = L - w1
    const midLen = midEnd - midStart
    if (midLen + 1e-6 < NEW_MIN_FRONT) continue

    let count = Math.max(1, Math.round(midLen / frontage))
    let shrinkGuard = 0
    const SHRINK_CAP = 10_000
    while (count > 1) {
      if (++shrinkGuard > SHRINK_CAP) {
        console.warn('[morphology] mid-edge shrink hit iteration cap', SHRINK_CAP)
        count = 1
        break
      }
      const gaps = (count - 1) * sideGap
      const usable = midLen - gaps
      const w = usable / count
      if (w + 1e-6 >= NEW_MIN_FRONT && w * depth + 1e-6 >= NEW_MIN_AREA) break
      count -= 1
    }
    {
      const gaps = Math.max(0, count - 1) * sideGap
      const usable = midLen - gaps
      const w = usable / Math.max(1, count)
      if (w + 1e-6 < NEW_MIN_FRONT || w * depth + 1e-6 < NEW_MIN_AREA) continue
    }

    const gaps = Math.max(0, count - 1) * sideGap
    const usable = midLen - gaps
    const segW = usable / count
    // Plot variation: unequal mid widths so neighbors of the same pack differ.
    const pv = Math.max(0, Math.min(1, roads.plotVariation ?? 0))
    const seed = roads.variationSeed | 0
    const weights: number[] = []
    let wSum = 0
    for (let si = 0; si < count; si++) {
      let w = 1
      if (pv > 1e-6 && count > 1) {
        let h =
          ((ei * 374761393 + si * 668265263 + seed * 982451653) | 0) >>> 0
        h = (h ^ (h >>> 13)) * 1274126177
        h = (h ^ (h >>> 16)) >>> 0
        const u = h / 4294967295
        w = 1 + (u * 2 - 1) * 0.22 * pv
      }
      weights.push(w)
      wSum += w
    }

    let cursor = midStart
    let carry = 0
    for (let si = 0; si < count; si++) {
      const w = (usable * (weights[si]! / wSum) || segW) + carry
      carry = 0
      const p0 = lerp(A, B, cursor / L)
      const p1 = lerp(A, B, Math.min(1, (cursor + w) / L))
      const p2 = { x: p1.x + N.x * depth, z: p1.z + N.z * depth }
      const p3 = { x: p0.x + N.x * depth, z: p0.z + N.z * depth }
      let ring = clipToConvex(ringFromQuad(p0, p1, p2, p3), lot)
      ring = clipCloserToEdge(ring, lot, ei)
      const keep = lerp(A, B, (cursor + w * 0.5) / L)
      if (ring.length >= 3) {
        for (const obs of placed) {
          ring = clipAwayConvex(ring, obs, keep)
          if (ring.length < 3) break
        }
      }
      const candidate: RawParcel = {
        ring,
        buildingLine:
          ring.length >= 3
            ? makeBuildingLine(p0, p1, p2, p3, N, depth, backGap, lot, ring)
            : [],
        corner: false,
        open: false,
        edgeIndex: ei,
      }
      const ok =
        ring.length >= 3 &&
        Math.abs(signedArea(ring)) >= AREA_EPS &&
        !placed.some((obs) => ringsOverlapExact(ring, obs)) &&
        parcelMeetsNewMin(candidate)
      if (!ok) {
        // Fold this strip into the next mid on the same street (no sliver).
        if (si < count - 1) {
          carry = w + sideGap
          cursor += w + sideGap
          continue
        }
        // Last on edge: leave for core yard rather than a tiny buildable.
        cursor += w
        continue
      }
      out.push(candidate)
      placed.push(ring)
      cursor += w
      if (si < count - 1) cursor += sideGap
    }
  }

  let cleaned = enforceNewMinSizes(out, lot)

  // Rebuild placed from survivors for core carve.
  const placedNow = cleaned.map((p) => p.ring)

  // Core leftover — shared back yard (open), unless large enough and street-touching.
  const depths = edgeDepth.filter((d) => d >= NEW_MIN_DEPTH)
  const coreD =
    depths.length > 0 ? depths.reduce((a, b) => a + b, 0) / depths.length : targetDepth
  const core = exactInset(lot, coreD)
  if (core && Math.abs(signedArea(core)) >= AREA_EPS) {
    let ring = core
    const keep = centroid(core)
    for (const obs of placedNow) {
      ring = clipAwayConvex(ring, obs, keep)
      if (ring.length < 3) break
    }
    if (
      ring.length >= 3 &&
      Math.abs(signedArea(ring)) >= AREA_EPS &&
      !placedNow.some((o) => ringsOverlapExact(ring, o))
    ) {
      const coreArea = Math.abs(signedArea(ring))
      const streetTouch = ringTouchesLotBoundary(ring, lot)
      const buildableCore = coreArea + 1e-6 >= NEW_MIN_AREA * 2 && streetTouch
      cleaned.push({
        ring,
        buildingLine: ring,
        corner: false,
        open: !buildableCore,
        edgeIndex: -1,
      })
    }
  }

  cleaned = enforceNewMinSizes(cleaned, lot)

  cleaned.sort((a, b) => {
    if (a.edgeIndex !== b.edgeIndex) return a.edgeIndex - b.edgeIndex
    if (a.corner !== b.corner) return a.corner ? -1 : 1
    const ca = centroid(a.ring)
    const cb = centroid(b.ring)
    return ca.z - cb.z || ca.x - cb.x
  })
  return cleaned
}

/** Axis-aligned in a frame: origin + unit axes u (long), v (short). */
type ObbFrame = {
  ox: number
  oz: number
  ux: number
  uz: number
  vx: number
  vz: number
  u0: number
  u1: number
  v0: number
  v1: number
}

/** Oriented bbox from longest edge direction (deterministic). */
function orientedBBox(poly: Vec2[]): ObbFrame | null {
  const n = poly.length
  if (n < 3) return null
  let bestL = 0
  let bestI = 0
  for (let i = 0; i < n; i++) {
    const L = edgeLen2(poly[i]!, poly[(i + 1) % n]!)
    if (L > bestL) {
      bestL = L
      bestI = i
    }
  }
  if (bestL < 1e-6) return null
  const A = poly[bestI]!
  const B = poly[(bestI + 1) % n]!
  let ux = (B.x - A.x) / bestL
  let uz = (B.z - A.z) / bestL
  let vx = -uz
  let vz = ux
  let u0 = Infinity
  let u1 = -Infinity
  let v0 = Infinity
  let v1 = -Infinity
  let ox = 0
  let oz = 0
  for (const p of poly) {
    ox += p.x
    oz += p.z
  }
  ox /= n
  oz /= n
  for (const p of poly) {
    const du = (p.x - ox) * ux + (p.z - oz) * uz
    const dv = (p.x - ox) * vx + (p.z - oz) * vz
    if (du < u0) u0 = du
    if (du > u1) u1 = du
    if (dv < v0) v0 = dv
    if (dv > v1) v1 = dv
  }
  const uLen = u1 - u0
  const vLen = v1 - v0
  // Ensure u is the longer axis.
  if (vLen > uLen) {
    const tux = ux
    const tuz = uz
    ux = vx
    uz = vz
    vx = -tux
    vz = -tuz
    const tu0 = u0
    const tu1 = u1
    u0 = v0
    u1 = v1
    v0 = -tu1
    v1 = -tu0
  }
  return { ox, oz, ux, uz, vx, vz, u0, u1, v0, v1 }
}

/** Split polygon with a line perpendicular to OBB long axis at u = uCut. */
function splitAtU(poly: Vec2[], frame: ObbFrame, uCut: number): [Vec2[], Vec2[]] {
  const nx = frame.ux
  const nz = frame.uz
  const c = nx * (frame.ox + frame.ux * uCut) + nz * (frame.oz + frame.uz * uCut)
  const lo = clipHalfPlane(poly, nx, nz, c)
  const hi = clipHalfPlane(poly, -nx, -nz, -c)
  return [lo, hi]
}

function pieceStreetFront(
  piece: Vec2[],
  lot: Vec2[],
  areaSign: number,
): { p0: Vec2; p1: Vec2; N: Vec2; edgeIndex: number; corner: boolean } | null {
  const nLot = lot.length
  const nP = piece.length
  if (nLot < 3 || nP < 2) return null
  type Hit = { edgeIndex: number; t0: number; t1: number; len: number }
  const hits: Hit[] = []
  for (let ei = 0; ei < nLot; ei++) {
    const A = lot[ei]!
    const B = lot[(ei + 1) % nLot]!
    const abx = B.x - A.x
    const abz = B.z - A.z
    const L2 = abx * abx + abz * abz
    if (L2 < 1e-8) continue
    const L = Math.sqrt(L2)
    let tMin = 1
    let tMax = 0
    let touching = 0
    for (const p of piece) {
      let t = ((p.x - A.x) * abx + (p.z - A.z) * abz) / L2
      t = Math.max(0, Math.min(1, t))
      const qx = A.x + abx * t
      const qz = A.z + abz * t
      if (Math.hypot(p.x - qx, p.z - qz) <= 0.4) {
        touching += 1
        if (t < tMin) tMin = t
        if (t > tMax) tMax = t
      }
    }
    // Also sample piece edge midpoints against this lot edge.
    for (let i = 0; i < nP; i++) {
      const s = piece[i]!
      const e = piece[(i + 1) % nP]!
      const mx = (s.x + e.x) * 0.5
      const mz = (s.z + e.z) * 0.5
      let t = ((mx - A.x) * abx + (mz - A.z) * abz) / L2
      t = Math.max(0, Math.min(1, t))
      const qx = A.x + abx * t
      const qz = A.z + abz * t
      if (Math.hypot(mx - qx, mz - qz) <= 0.4) {
        touching += 1
        if (t < tMin) tMin = t
        if (t > tMax) tMax = t
      }
    }
    const span = (tMax - tMin) * L
    if (touching >= 2 && span >= NEW_MIN_FRONT * 0.5) {
      hits.push({ edgeIndex: ei, t0: tMin, t1: tMax, len: span })
    }
  }
  if (hits.length === 0) return null
  hits.sort((a, b) => b.len - a.len)
  const best = hits[0]!
  const A = lot[best.edgeIndex]!
  const B = lot[(best.edgeIndex + 1) % nLot]!
  const p0 = lerp(A, B, best.t0)
  const p1 = lerp(A, B, best.t1)
  const N = inwardNormal(A, B, areaSign)
  // Corner if two distinct lot edges touch with meaningful span.
  const corner = hits.filter((h) => h.len >= NEW_MIN_FRONT * 0.45).length >= 2
  return { p0, p1, N, edgeIndex: best.edgeIndex, corner }
}

/**
 * Recursive OBB split for irregular (non-clean-quad) lots.
 * Street-touching leaves → buildable plots; interior / undersized → open yard.
 * Exact half-plane clips — shared edges, no overlap.
 */
function packLotObbRecursive(lotIn: Vec2[], roads: RoadNetworkParams): RawParcel[] {
  const lot = signedArea(lotIn) >= 0 ? lotIn : [...lotIn].reverse()
  const lotArea = signedArea(lot)
  if (Math.abs(lotArea) < AREA_EPS) return []
  const areaSign = 1
  const frontage = Math.max(NEW_MIN_FRONT, roads.plotFrontage)
  const targetDepth = Math.max(NEW_MIN_DEPTH, roads.plotDepth)
  const targetArea = frontage * targetDepth
  const backGap = Math.max(0, roads.backSetback)

  const leaves: Vec2[][] = []

  const splitRecursive = (piece: Vec2[], depth: number) => {
    if (piece.length < 3) return
    const area = Math.abs(signedArea(piece))
    if (area < AREA_EPS) return
    const frame = orientedBBox(piece)
    if (!frame) {
      leaves.push(piece)
      return
    }
    const longLen = frame.u1 - frame.u0
    const shortLen = frame.v1 - frame.v0
    // Stop near target plot size / frontage.
    const nearSize =
      area <= targetArea * 1.45 ||
      (longLen <= frontage * 1.55 && area <= targetArea * 1.9) ||
      longLen <= frontage * 1.15
    if (nearSize || depth >= 14 || shortLen < NEW_MIN_DEPTH * 0.55) {
      leaves.push(piece)
      return
    }
    // Cut count from long side vs frontage; first cut near one frontage.
    const nSeg = Math.max(2, Math.round(longLen / frontage))
    const step = longLen / nSeg
    // Prefer a cut near target frontage from the low-u end (deterministic).
    let uCut = frame.u0 + Math.min(Math.max(frontage, step), longLen * 0.55)
    // Keep both halves large enough to recurse usefully.
    const minKeep = Math.max(NEW_MIN_FRONT * 0.85, frontage * 0.45)
    if (uCut - frame.u0 < minKeep) uCut = frame.u0 + minKeep
    if (frame.u1 - uCut < minKeep) uCut = frame.u1 - minKeep
    if (uCut <= frame.u0 + 1e-4 || uCut >= frame.u1 - 1e-4) {
      leaves.push(piece)
      return
    }
    const [lo, hi] = splitAtU(piece, frame, uCut)
    const aLo = lo.length >= 3 ? Math.abs(signedArea(lo)) : 0
    const aHi = hi.length >= 3 ? Math.abs(signedArea(hi)) : 0
    if (aLo < AREA_EPS || aHi < AREA_EPS) {
      leaves.push(piece)
      return
    }
    // Guard against no-progress splits.
    if (aLo > area * 0.97 || aHi > area * 0.97) {
      leaves.push(piece)
      return
    }
    splitRecursive(lo, depth + 1)
    splitRecursive(hi, depth + 1)
  }

  splitRecursive(lot, 0)

  const out: RawParcel[] = []
  for (const ring0 of leaves) {
    let ring = signedArea(ring0) >= 0 ? ring0 : [...ring0].reverse()
    // Leaves are already subsets of `lot` (half-plane splits). Only re-clip when lot is convex.
    if (lotIsConvex(lot)) {
      ring = clipToConvex(ring, lot)
    }
    if (ring.length < 3 || Math.abs(signedArea(ring)) < AREA_EPS) continue
    if (out.some((p) => ringsOverlapExact(ring, p.ring))) {
      const keep = centroid(ring)
      for (const p of out) {
        ring = clipAwayConvex(ring, p.ring, keep)
        if (ring.length < 3) break
      }
      if (ring.length < 3 || Math.abs(signedArea(ring)) < AREA_EPS) continue
    }
    const front = pieceStreetFront(ring, lot, areaSign)
    const area = Math.abs(signedArea(ring))
    if (!front) {
      out.push({
        ring,
        buildingLine: ring,
        corner: false,
        open: true,
        edgeIndex: -1,
      })
      continue
    }
    const frontLen = edgeLen2(front.p0, front.p1)
    // Depth ≈ area / frontage along street.
    const depthEst = frontLen > 1e-6 ? area / frontLen : 0
    const buildable =
      frontLen + 1e-4 >= NEW_MIN_FRONT &&
      depthEst + 1e-4 >= NEW_MIN_DEPTH &&
      area + 0.05 >= NEW_MIN_AREA
    if (!buildable) {
      out.push({
        ring,
        buildingLine: ring,
        corner: false,
        open: true,
        edgeIndex: front.edgeIndex,
      })
      continue
    }
    const depth = Math.min(targetDepth, Math.max(NEW_MIN_DEPTH, depthEst))
    // Quad for buildingLine: street p0→p1, then inward.
    const p2 = { x: front.p1.x + front.N.x * depth, z: front.p1.z + front.N.z * depth }
    const p3 = { x: front.p0.x + front.N.x * depth, z: front.p0.z + front.N.z * depth }
    const bl = makeBuildingLine(
      front.p0,
      front.p1,
      p2,
      p3,
      front.N,
      depth,
      backGap,
      lot,
      ring,
    )
    const candidate: RawParcel = {
      ring,
      buildingLine: bl.length >= 3 ? bl : ring,
      corner: front.corner,
      open: false,
      edgeIndex: front.edgeIndex,
    }
    if (!parcelMeetsNewMin(candidate)) {
      out.push({
        ring,
        buildingLine: ring,
        corner: false,
        open: true,
        edgeIndex: front.edgeIndex,
      })
      continue
    }
    out.push(candidate)
  }

  let cleaned = enforceNewMinSizes(out, lot)
  cleaned.sort((a, b) => {
    if (a.edgeIndex !== b.edgeIndex) return a.edgeIndex - b.edgeIndex
    if (a.corner !== b.corner) return a.corner ? -1 : 1
    const ca = centroid(a.ring)
    const cb = centroid(b.ring)
    return ca.z - cb.z || ca.x - cb.x
  })
  return cleaned
}

/** Irregular lots use recursive OBB packer when true. */
let NEW_USE_OBB = true

/** One successful OBB-packed lot for tooling / screenshots. */
let lastObbSample: { lot: Vec2[]; cx: number; cz: number } | null = null

export function setNewPackerObb(enabled: boolean) {
  NEW_USE_OBB = enabled
}

export function getNewPackerObb() {
  return NEW_USE_OBB
}

export function getLastObbSample() {
  return lastObbSample
}

function packLotNew(lot: Vec2[], roads: RoadNetworkParams): RawParcel[] {
  if (!NEW_USE_OBB || isCleanQuad(lot)) return packLotAlongEdgesNew(lot, roads)
  const parcels = packLotObbRecursive(lot, roads)
  if (parcels.some((p) => !p.open)) {
    const c = centroid(lot)
    if (!lastObbSample || lot.length > lastObbSample.lot.length) {
      lastObbSample = { lot: lot.map((p) => ({ x: p.x, z: p.z })), cx: c.x, cz: c.z }
    }
  }
  return parcels
}

/** Prefer a usable convex lot; step down inset when the full curb inset collapses. */
function insetLotRobust(
  rawIn: Vec2[],
  curbInset: number,
  frontSetback: number,
): Vec2[] | null {
  const raw = signedArea(rawIn) >= 0 ? rawIn : [...rawIn].reverse()
  const scales = [1, 0.65, 0.4, 0.22, 0.1]
  let best: Vec2[] | null = null
  let bestScore = -1
  for (const s of scales) {
    const walk = insetRing(raw, curbInset * s)
    if (!walk) continue
    const lot =
      frontSetback > 0.02
        ? insetRing(walk, frontSetback * Math.max(0.35, s)) ?? walk
        : walk
    const area = Math.abs(signedArea(lot))
    if (area < AREA_EPS * 0.5) continue
    let minE = Infinity
    for (let i = 0; i < lot.length; i++) {
      minE = Math.min(minE, edgeLen2(lot[i]!, lot[(i + 1) % lot.length]!))
    }
    const convexBonus = lotIsConvex(lot) ? 20 : 0
    const score = area + convexBonus + Math.min(8, minE) * 3
    if (score > bestScore) {
      bestScore = score
      best = lot
    }
    // Good enough early exit.
    if (lotIsConvex(lot) && minE >= MIN_FRONT * 0.5 && area >= MIN_FRONT * MIN_DEPTH) {
      return lot
    }
  }
  // Last resort: raw face as lot (still street-bounded).
  if (!best && Math.abs(signedArea(raw)) >= AREA_EPS) return raw.map((p) => ({ x: p.x, z: p.z }))
  return best
}

function fillBlock(
  nodeIds: number[],
  nodes: Map<number, RoadNode>,
  roads: RoadNetworkParams,
  heightAt: HeightFn,
  curbInset: number,
  cutter: PlotCutter,
): { plots: Omit<MorphPlot, 'id' | 'blockId'>[]; usableArea: number } {
  const rawIn = ringOf(nodeIds, nodes)
  if (rawIn.length < 3) return { plots: [], usableArea: 0 }
  if (signedArea(rawIn) <= AREA_EPS) return { plots: [], usableArea: 0 }
  const raw = signedArea(rawIn) >= 0 ? rawIn : [...rawIn].reverse()
  const blockKey = canonFaceKey(nodeIds)
  const minPlotArea = MIN_FRONT * MIN_DEPTH * 0.75

  let lot: Vec2[] | null
  if (cutter === 'new') {
    lot = insetLotRobust(raw, curbInset, roads.frontSetback)
  } else {
    const afterWalk = insetRing(raw, curbInset)
    if (!afterWalk) return { plots: [], usableArea: 0 }
    lot =
      roads.frontSetback > 0.02
        ? insetRing(afterWalk, roads.frontSetback) ?? afterWalk
        : afterWalk
  }
  if (!lot) return { plots: [], usableArea: 0 }

  const lotArea = Math.abs(signedArea(lot))

  // Too small for a normal plot → whole lot is one open plot.
  if (lotArea < minPlotArea) {
    return {
      usableArea: lotArea,
      plots: [
        {
          blockKey,
          ring: lot,
          buildingLine: lot,
          area: lotArea,
          corner: false,
          open: true,
          roadTouch: raw.length,
          steep: sampleSteep(lot, heightAt),
        },
      ],
    }
  }

  let parcels =
    cutter === 'new' ? packLotNew(lot, roads) : packLotAlongEdges(lot, roads)

  // New: if edge pack fails on a usable lot, keep one street-fronting buildable shell.
  if (cutter === 'new' && parcels.length === 0 && lotArea >= minPlotArea) {
    const bl = insetRing(lot, Math.min(1.2, Math.sqrt(lotArea) * 0.12))
    parcels = [
      {
        ring: lot,
        buildingLine: bl && bl.length >= 3 ? bl : lot,
        corner: false,
        open: false,
        edgeIndex: 0,
      },
    ]
  }

  if (parcels.length === 0) {
    return {
      usableArea: lotArea,
      plots: [
        {
          blockKey,
          ring: lot,
          buildingLine: lot,
          area: lotArea,
          corner: false,
          open: true,
          roadTouch: 1,
          steep: sampleSteep(lot, heightAt),
        },
      ],
    }
  }

  return {
    usableArea: lotArea,
    plots: parcels.map((p) => {
      const area = Math.abs(signedArea(p.ring))
      let open = p.open
      let corner = p.corner
      if (
        cutter === 'new' &&
        !open &&
        !morphMeetsNewMin({
          open: false,
          ring: p.ring,
          area,
        })
      ) {
        // Undersized remnant → open yard / back ground, not a buildable sliver.
        open = true
        corner = false
      }
      return {
        blockKey,
        ring: p.ring,
        buildingLine: p.buildingLine,
        area,
        corner,
        open,
        roadTouch: p.edgeIndex < 0 ? 0 : corner ? 2 : 1,
        steep: sampleSteep(p.ring, heightAt),
      }
    }),
  }
}

/** Why New produced no usable buildable plots for a block (for fallback audit). */
export type NewBlockFailReason =
  | 'too_small'
  | 'inset_fail'
  | 'pack_empty_shallow'
  | 'pack_empty_narrow'
  | 'pack_empty_triangular'
  | 'pack_empty_concave'
  | 'pack_empty_other'
  | 'all_open_only'
  | 'validation_fail'
  | 'ok'

function lotIsConvex(lot: Vec2[]): boolean {
  const n = lot.length
  if (n < 3) return false
  const sign = Math.sign(signedArea(lot)) || 1
  for (let i = 0; i < n; i++) {
    const a = lot[i]!
    const b = lot[(i + 1) % n]!
    const c = lot[(i + 2) % n]!
    const cross = (b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x)
    if (sign > 0 && cross < -1e-6) return false
    if (sign < 0 && cross > 1e-6) return false
  }
  return true
}

/**
 * Classify a New fill for one face — used for fallback audit / repair.
 */
export function diagnoseNewBlock(
  nodeIds: number[],
  nodes: Map<number, RoadNode>,
  roads: RoadNetworkParams,
  heightAt: HeightFn,
  curbInset: number,
): {
  reason: NewBlockFailReason
  plots: Omit<MorphPlot, 'id' | 'blockId'>[]
  n: number
  lotArea: number
  minEdge: number
} {
  const raw = ringOf(nodeIds, nodes)
  const n = raw.length
  if (n < 3 || signedArea(raw) <= AREA_EPS) {
    return { reason: 'too_small', plots: [], n, lotArea: 0, minEdge: 0 }
  }
  const lot = insetLotRobust(raw, curbInset, roads.frontSetback)
  if (!lot) {
    return { reason: 'inset_fail', plots: [], n, lotArea: 0, minEdge: 0 }
  }
  const lotArea = Math.abs(signedArea(lot))
  let minEdge = Infinity
  for (let i = 0; i < lot.length; i++) {
    minEdge = Math.min(minEdge, edgeLen2(lot[i]!, lot[(i + 1) % lot.length]!))
  }
  const minPlotArea = MIN_FRONT * MIN_DEPTH * 0.75
  const filled = fillBlock(nodeIds, nodes, roads, heightAt, curbInset, 'new')
  const plots = filled.plots
  if (lotArea < minPlotArea) {
    return { reason: 'too_small', plots, n, lotArea, minEdge }
  }

  const parcels = packLotNew(lot, roads)
  const buildable = plots.filter((p) => !p.open)
  const buildableOk = buildable.filter((p) => !validateMorphPlot(p))

  if (
    (parcels.length === 0 && buildable.length === 0) ||
    (buildable.length === 0 && plots.every((p) => p.open))
  ) {
    // Distinguish empty-pack causes
    const areaSign = Math.sign(signedArea(lot)) || 1
    let shallow = 0
    let short = 0
    let usable = 0
    for (let i = 0; i < lot.length; i++) {
      const A = lot[i]!
      const B = lot[(i + 1) % lot.length]!
      const L = edgeLen2(A, B)
      if (L < MIN_FRONT * 0.85) {
        short += 1
        continue
      }
      usable += 1
      const N = inwardNormal(A, B, areaSign)
      const mid = lerp(A, B, 0.5)
      const probe = { x: mid.x + N.x * 0.08, z: mid.z + N.z * 0.08 }
      const avail = inwardDepth(lot, probe, N, Math.max(L, roads.plotDepth * 4))
      const halfClear = Math.max(0, avail * 0.5 - roads.backSetback * 0.5)
      if (halfClear < MIN_DEPTH * 0.85) shallow += 1
    }
    if (n === 3) return { reason: 'pack_empty_triangular', plots, n, lotArea, minEdge }
    if (!lotIsConvex(lot)) return { reason: 'pack_empty_concave', plots, n, lotArea, minEdge }
    if (usable > 0 && shallow === usable) {
      return { reason: 'pack_empty_shallow', plots, n, lotArea, minEdge }
    }
    if (short === lot.length || minEdge < MIN_FRONT * 0.85) {
      return { reason: 'pack_empty_narrow', plots, n, lotArea, minEdge }
    }
    return { reason: 'pack_empty_other', plots, n, lotArea, minEdge }
  }

  if (buildable.length === 0) {
    return { reason: 'all_open_only', plots, n, lotArea, minEdge }
  }
  if (buildableOk.length === 0) {
    return { reason: 'validation_fail', plots, n, lotArea, minEdge }
  }
  return { reason: 'ok', plots, n, lotArea, minEdge }
}

/**
 * Unit check: square lot under New must get non-open plots on all 4 sides + ≥1 corner.
 */
export function selfCheckNewCutter(roads: RoadNetworkParams): { ok: boolean; message: string } {
  const lot: Vec2[] = [
    { x: 0, z: 0 },
    { x: 40, z: 0 },
    { x: 40, z: 40 },
    { x: 0, z: 40 },
  ]
  const parcels = packLotAlongEdgesNew(lot, { ...roads, plotFrontage: 8, plotDepth: 10 })
  const buildable = parcels.filter((p) => !p.open)
  const sides = new Set(buildable.map((p) => p.edgeIndex))
  const corners = buildable.filter((p) => p.corner)
  for (const p of buildable) {
    const err = validateMorphPlot({
      open: false,
      buildingLine: p.buildingLine,
      ring: p.ring,
      area: Math.abs(signedArea(p.ring)),
      roadTouch: p.corner ? 2 : 1,
    })
    if (err) return { ok: false, message: `square check plot fail: ${err}` }
  }
  if (sides.size < 4) {
    return { ok: false, message: `square check: sides=${sides.size} (need 4), parcels=${parcels.length}` }
  }
  if (corners.length < 1) {
    return { ok: false, message: `square check: corners=${corners.length} (need ≥1)` }
  }
  return {
    ok: true,
    message: `square ok · parcels ${parcels.length} · corners ${corners.length} · sides ${sides.size}`,
  }
}

function roadArea(graph: RoadGraph, roads: RoadNetworkParams) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  let area = 0
  for (const e of graph.edges) {
    const a = byId.get(e.nodeA)
    const b = byId.get(e.nodeB)
    if (!a || !b) continue
    area += edgeLen(a, b) * 2 * tierHalfWidth(roads, e.tier)
  }
  // Rough junction correction: each deg≥3 node over-counts ~ halfW² overlap.
  const deg = new Map<number, number>()
  for (const n of graph.nodes) deg.set(n.id, 0)
  for (const e of graph.edges) {
    deg.set(e.nodeA, (deg.get(e.nodeA) ?? 0) + 1)
    deg.set(e.nodeB, (deg.get(e.nodeB) ?? 0) + 1)
  }
  for (const n of graph.nodes) {
    const d = deg.get(n.id) ?? 0
    if (d < 3) continue
    const w = roads.localWidth
    area -= w * w * Math.max(0, d - 2) * 0.35
  }
  return Math.max(0, area)
}

function sidewalkArea(graph: RoadGraph, roads: RoadNetworkParams) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  let area = 0
  const w = Math.max(0, roads.sidewalkWidth)
  for (const e of graph.edges) {
    const a = byId.get(e.nodeA)
    const b = byId.get(e.nodeB)
    if (!a || !b) continue
    area += edgeLen(a, b) * 2 * w
  }
  return area
}

/** Exclusive shares: roads, then sidewalks, then plots, never summing past 100%. */
function exclusiveShares(roadA: number, walkA: number, plotA: number, field: number) {
  if (field <= 0) return { roadShare: 0, sidewalkShare: 0, plotShare: 0 }
  let r = Math.max(0, roadA) / field
  let s = Math.max(0, walkA) / field
  let p = Math.max(0, plotA) / field
  if (r > 1) r = 1
  if (r + s > 1) s = Math.max(0, 1 - r)
  if (r + s + p > 1) p = Math.max(0, 1 - r - s)
  return { roadShare: r, sidewalkShare: s, plotShare: p }
}

function finishMorphPlots(
  plots: MorphPlot[],
  roads: RoadNetworkParams,
  log: string[],
): void {
  // New cutter: force undersized buildables to open yard (no sliver buildings).
  if (roads.plotCutter === 'new') {
    let n = 0
    for (const p of plots) {
      if (p.open) continue
      if (morphMeetsNewMin(p)) continue
      p.open = true
      p.corner = false
      n += 1
    }
    if (n > 0) log.push(`[morph] new-min · opened ${n} undersized buildables as yard`)
  }

  const share = Math.max(0, Math.min(1, roads.openPlotShare))
  const alreadyOpen = plots.filter((p) => p.open).length
  const openN = Math.floor(plots.length * share)
  // New cutter cores already contribute shared yards; don't pile on more open
  // if cores already meet the open-share target (keeps park near the 6–8% band).
  if (roads.plotCutter === 'new' && alreadyOpen >= openN) {
    log.push(
      `[open] skipped steep-open · cores/yards already ${alreadyOpen}/${plots.length} (≥ share ${openN})`,
    )
    return
  }
  const candidates = plots.filter((p) => !p.open)
  const ranked = [...candidates].sort((a, b) => {
    if (b.steep !== a.steep) return b.steep - a.steep
    return b.area - a.area || a.id - b.id
  })
  let taggedOpen = alreadyOpen
  for (let i = 0; i < ranked.length && taggedOpen < openN; i++) {
    const p = ranked[i]!
    if (p.corner) continue
    p.open = true
    taggedOpen += 1
    log.push(
      `[open] plot p${p.id} · steep ${p.steep.toFixed(2)} · area ${p.area.toFixed(0)} · rule steepest`,
    )
  }
}

export function buildMorphology(
  graph: RoadGraph,
  roads: RoadNetworkParams,
  heightAt: HeightFn,
  prevCache: MorphCache = emptyMorphCache(),
): MorphologyResult {
  const log: string[] = []
  lastObbSample = null
  const nodes = nodeMap(graph)
  const faces = walkFaces(graph, nodes)
  const curbInset =
    Math.max(roads.localWidth, roads.collectorWidth * 0.75, roads.mainWidth * 0.55) +
    Math.max(0, roads.sidewalkWidth)

  const requested: PlotCutter = roads.plotCutter === 'new' ? 'new' : 'old'
  const selfCheck =
    requested === 'new'
      ? selfCheckNewCutter(roads)
      : { ok: true, message: 'old cutter — self-check skipped' }
  if (requested === 'new') {
    log.push(`[cutter] self-check ${selfCheck.ok ? 'ok' : 'FAIL'} · ${selfCheck.message}`)
  }

  let activeCutter: PlotCutter = requested
  let cityCutterFallback = false
  let cutterBanner = ''
  let failedPlots = 0
  let blockFallbacks = 0
  let validatedPlotSlots = 0
  let fallbackAudit = emptyFallbackAudit()

  const runPass = (cutter: PlotCutter, allowBlockFallback: boolean) => {
    const nextCache: MorphCache = { blocks: new Map() }
    const plots: MorphPlot[] = []
    let blockId = 0
    let rebuiltBlocks = 0
    let reusedBlocks = 0
    let id = 1
    let failN = 0
    let slotN = 0
    let blockFb = 0
    let usableSum = 0
    let coveredSum = 0
    const blockAreas: number[] = []
    const audit = emptyFallbackAudit()

    const roadsForFp = { ...roads, plotCutter: cutter }

    let skippedOuter = 0
    let skippedOversize = 0
    const maxBlock = maxMergedArea(roads) * 1.02
    for (const face of faces) {
      if (face.length < 3) continue
      const raw = ringOf(face, nodes)
      if (raw.length < 3 || signedArea(raw) <= AREA_EPS) continue
      // Field-rim / outer moat — not a buildable city block.
      if (isOuterBlockRing(raw, roads)) {
        skippedOuter += 1
        continue
      }
      // Safety: repair should have split these; skip leftovers so they don't tank cover.
      const faceArea = signedArea(raw)
      if (faceArea > maxBlock) {
        skippedOversize += 1
        continue
      }
      const key = canonFaceKey(face)
      const fp = faceFingerprint(face, nodes, roadsForFp)
      blockId += 1
      const cached = prevCache.blocks.get(key)
      let rawPlots: Omit<MorphPlot, 'id' | 'blockId'>[]
      let usableArea = 0
      let usedCutter = cutter

      let fellBack = false
      let fallbackReason: BlockFallbackReason | undefined

      if (cached && cached.fingerprint === fp) {
        rawPlots = cached.plots
        usableArea = cached.usableArea
        fellBack = !!cached.fellBack
        fallbackReason = cached.fallbackReason
        reusedBlocks += 1
        if (fellBack && fallbackReason) {
          blockFb += 1
          audit[fallbackReason] += 1
          audit.total += 1
          const c = centroid(raw)
          audit.markers.push({
            reason: fallbackReason,
            ring: raw.map((p) => ({ x: p.x, z: p.z })),
            cx: c.x,
            cz: c.z,
            sides: raw.length,
          })
        }
      } else {
        const filled = fillBlock(face, nodes, roads, heightAt, curbInset, cutter)
        rawPlots = filled.plots
        usableArea = filled.usableArea
        rebuiltBlocks += 1
      }

      if (cutter === 'new' && allowBlockFallback && !(cached && cached.fingerprint === fp)) {
        let blockFail = 0
        for (const p of rawPlots) {
          slotN += 1
          const err = validateMorphPlot(p)
          if (err) {
            blockFail += 1
            failN += 1
            log.push(`[cutter] fail block ${key.slice(0, 24)}… · ${err}`)
          }
        }
        const buildable = rawPlots.filter((p) => !p.open)
        const buildableOk = buildable.filter((p) => !validateMorphPlot(p))
        // Keep New all-open yards (too-small / skinny blocks). Only fall back when
        // New returned nothing, or every buildable plot failed validation.
        const coveredNow = rawPlots.reduce((s, p) => s + p.area, 0)
        const thinCover =
          usableArea > 50 && coveredNow / Math.max(usableArea, 1e-6) < 0.88
        const needsOld =
          rawPlots.length === 0 ||
          (buildable.length > 0 && buildableOk.length === 0) ||
          thinCover
        if (needsOld) {
          const oldFilled = fillBlock(face, nodes, roads, heightAt, curbInset, 'old')
          const oldCovered = oldFilled.plots.reduce((s, p) => s + p.area, 0)
          const oldPct =
            oldFilled.usableArea > 1e-6 ? oldCovered / oldFilled.usableArea : 0
          const newPct = usableArea > 1e-6 ? coveredNow / usableArea : 0
          if (rawPlots.length === 0 || oldPct >= newPct - 0.02) {
            rawPlots = oldFilled.plots
            usableArea = oldFilled.usableArea
            usedCutter = 'old'
            blockFb += 1
            fellBack = true
            const lot = insetLotRobust(raw, curbInset, roads.frontSetback)
            const reason = classifyFallbackReason(raw, lot, roads)
            fallbackReason = reason
            const c = centroid(raw)
            audit[reason] += 1
            audit.total += 1
            audit.markers.push({
              reason,
              ring: raw.map((p) => ({ x: p.x, z: p.z })),
              cx: c.x,
              cz: c.z,
              sides: lot?.length ?? raw.length,
            })
            log.push(
              `[cutter] block fallback → Old · ${reason} · ${key.slice(0, 28)}… · cover ${(newPct * 100).toFixed(0)}%→${(oldPct * 100).toFixed(0)}%`,
            )
          }
        } else if (blockFail > 0) {
          rawPlots = rawPlots.filter((p) => !validateMorphPlot(p))
        }
        void usedCutter
      }

      const covered = rawPlots.reduce((s, p) => s + p.area, 0)
      usableSum += usableArea
      coveredSum += covered
      if (usableArea > 1e-6) blockAreas.push(usableArea)
      nextCache.blocks.set(key, {
        fingerprint: fp,
        nodeIds: face,
        plots: rawPlots,
        usableArea,
        fellBack,
        fallbackReason,
      })
      for (const p of rawPlots) {
        plots.push({ ...p, id, blockId })
        id += 1
      }
    }

    finishMorphPlots(plots, roads, log)
    if (skippedOuter > 0) {
      log.push(`[morph] skipped ${skippedOuter} outer/rim face(s)`)
    }
    if (skippedOversize > 0) {
      log.push(`[morph] skipped ${skippedOversize} oversize face(s) (>${maxBlock.toFixed(0)} area)`)
    }
    if (audit.total > 0) {
      log.push(
        `[cutter] fallbacks ${audit.total} · not4=${audit.not_4_sided} thin=${audit.thin} seam=${audit.seam} warp=${audit.warp}`,
      )
    }
    return {
      plots,
      nextCache,
      blockId,
      rebuiltBlocks,
      reusedBlocks,
      failN,
      slotN,
      blockFb,
      usableSum,
      coveredSum,
      blockAreas,
      audit,
    }
  }

  let pass = runPass(activeCutter, activeCutter === 'new')
  failedPlots = pass.failN
  blockFallbacks = pass.blockFb
  validatedPlotSlots = pass.slotN
  fallbackAudit = pass.audit

  if (activeCutter === 'new' && validatedPlotSlots > 0 && failedPlots / validatedPlotSlots > 0.05) {
    cityCutterFallback = true
    cutterBanner = `Plot cutter New failed validation on ${failedPlots}/${validatedPlotSlots} plots (>5%) — fell back to Old for the whole city.`
    log.push(`[cutter] CITY FALLBACK · ${cutterBanner}`)
    activeCutter = 'old'
    pass = runPass('old', false)
    failedPlots = pass.failN
    blockFallbacks = pass.blockFb
    fallbackAudit = pass.audit
  } else if (activeCutter === 'new' && !selfCheck.ok) {
    cityCutterFallback = true
    cutterBanner = `Plot cutter New failed square self-check (${selfCheck.message}) — fell back to Old.`
    log.push(`[cutter] CITY FALLBACK · ${cutterBanner}`)
    activeCutter = 'old'
    pass = runPass('old', false)
    fallbackAudit = pass.audit
  }

  const { plots: plotsRaw, nextCache, blockId, rebuiltBlocks, reusedBlocks, usableSum, coveredSum, blockAreas } =
    pass

  let overlappingPlots = 0
  const byBlock = new Map<number, MorphPlot[]>()
  for (const p of plotsRaw) {
    let list = byBlock.get(p.blockId)
    if (!list) {
      list = []
      byBlock.set(p.blockId, list)
    }
    list.push(p)
  }
  const dropIds = new Set<number>()
  for (const list of byBlock.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]!
        const b = list[j]!
        if (dropIds.has(a.id) || dropIds.has(b.id)) continue
        if (!ringsOverlapExact(a.ring, b.ring)) continue
        // Keep the larger buildable plot; drop the smaller (overlap repair).
        const drop = a.area <= b.area ? a : b
        const keep = drop === a ? b : a
        dropIds.add(drop.id)
        log.push(
          `[overlap] drop p${drop.id} in block ${drop.blockId} · kept p${keep.id} · at ${(
            drop.ring.reduce((s, q) => s + q.x, 0) / Math.max(1, drop.ring.length)
          ).toFixed(0)},${(
            drop.ring.reduce((s, q) => s + q.z, 0) / Math.max(1, drop.ring.length)
          ).toFixed(0)}`,
        )
      }
    }
  }
  const plots = dropIds.size ? plotsRaw.filter((p) => !dropIds.has(p.id)) : plotsRaw
  let coveredAdj = coveredSum
  if (dropIds.size) {
    for (const p of plotsRaw) {
      if (dropIds.has(p.id)) coveredAdj -= p.area
    }
    overlappingPlots = 0
    const byBlock2 = new Map<number, MorphPlot[]>()
    for (const p of plots) {
      let list = byBlock2.get(p.blockId)
      if (!list) {
        list = []
        byBlock2.set(p.blockId, list)
      }
      list.push(p)
    }
    for (const list of byBlock2.values()) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          if (ringsOverlapExact(list[i]!.ring, list[j]!.ring)) overlappingPlots += 1
        }
      }
    }
  }

  const cornerPlots = plots.filter((p) => p.corner).length
  const openPlots = plots.filter((p) => p.open).length
  const plotArea = plots.reduce((s, p) => s + p.area, 0)
  const fieldArea = (2 * roads.halfExtent) ** 2
  const rArea = roadArea(graph, roads)
  const sArea = sidewalkArea(graph, roads)
  const shares = exclusiveShares(rArea, sArea, plotArea, fieldArea)
  const deg = degreeStats(graph)

  const usableCoverPct = usableSum > 1e-6 ? (100 * coveredAdj) / usableSum : 0
  const blockAreaMin = blockAreas.length ? Math.min(...blockAreas) : 0
  const blockAreaMax = blockAreas.length ? Math.max(...blockAreas) : 0
  const blockAreaAvg = blockAreas.length
    ? blockAreas.reduce((s, a) => s + a, 0) / blockAreas.length
    : 0
  const plotsPerBlock = blockId > 0 ? plots.length / blockId : 0

  log.unshift(
    `[morph] cutter ${activeCutter}${cityCutterFallback ? ' (city-fallback)' : ''} · blocks ${blockId} · plots ${plots.length} · corner ${cornerPlots} · open ${openPlots} · rebuilt ${rebuiltBlocks} · cached ${reusedBlocks} · fail ${failedPlots} · blockFb ${blockFallbacks}`,
  )
  log.push(
    `[morph] exact-split · overlaps ${overlappingPlots} · usable cover ${usableCoverPct.toFixed(1)}% · frontage ${roads.plotFrontage.toFixed(1)} · depth ${roads.plotDepth.toFixed(1)}`,
  )
  log.push(
    `[morph] curb ${curbInset.toFixed(2)} (= road½+walk) · front ${roads.frontSetback.toFixed(2)} · edge-pack frontage ${roads.plotFrontage.toFixed(1)} depth ${roads.plotDepth.toFixed(1)}`,
  )
  log.push(
    `[morph] land roads ${(shares.roadShare * 100).toFixed(1)}% · walks ${(shares.sidewalkShare * 100).toFixed(1)}% · plots ${(shares.plotShare * 100).toFixed(1)}% · sum ${((shares.roadShare + shares.sidewalkShare + shares.plotShare) * 100).toFixed(1)}%`,
  )

  return {
    plots,
    curbInset,
    rebuiltBlocks,
    cache: nextCache,
    stats: {
      blocks: blockId,
      plots: plots.length,
      cornerPlots,
      openPlots,
      avgPlotArea: plots.length ? plotArea / plots.length : 0,
      roadShare: shares.roadShare,
      sidewalkShare: shares.sidewalkShare,
      plotShare: shares.plotShare,
      junctions: deg.junctions,
      deadEnds: deg.deadEnds,
      activeCutter,
      failedPlots,
      blockFallbacks,
      cityCutterFallback,
      cutterBanner,
      selfCheckOk: selfCheck.ok,
      selfCheckMessage: selfCheck.message,
      overlappingPlots,
      usableCoverPct,
      blockAreaMin,
      blockAreaAvg,
      blockAreaMax,
      plotsPerBlock,
      fallbackAudit,
    },
    log,
  }
}

export function edgeHalfWidth(e: RoadEdge, roads: RoadNetworkParams) {
  return tierHalfWidth(roads, e.tier)
}

export type { RoadTier }
