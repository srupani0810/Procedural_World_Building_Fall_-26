/**
 * Post-massing footprint clip — deterministic, no Math.random.
 * Clip every shell/unit/shed to buildingLine inset ~0.3 (hard: plot ring),
 * drop secondaries that cannot fit, resolve overlaps (secondary → main).
 */

import type { BuildingInstance } from './buildings.ts'
import type { Vec2 } from './directionField.ts'
import type { MorphPlot } from './morphology.ts'
import { insetRing, pointInRing, signedArea } from './plots.ts'
import type { RoadGraph, RoadNode } from './roadGraph.ts'

/** Inset from building line so footprints clear sidewalk/street. */
export const BUILDING_LINE_INSET = 0.3
const MIN_FOOT = 1.35
const AREA_EPS = 0.04
/** Penetration above this counts as overlap (edge-touch OK). */
const OVERLAP_GAP = 0.06
/** Unit-space detail reach past footprint faces (stoop/porch/fence/yard). */
const DETAIL_FRONT = 0.28
const DETAIL_BACK = 0.34
const DETAIL_SIDE = 0.05

export type BuildingFitAudit = {
  shrunk: number
  dropped: number
  shrinkReasons: Record<string, number>
  dropReasons: Record<string, number>
  outsidePlot: number
  overlappingRoads: number
  overlappingBuildings: number
  builtCount: number
  plotCount: number
  streetBuildingHits: number
}

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v))
}

function ringCentroid(ring: Vec2[]): Vec2 {
  let x = 0
  let z = 0
  for (const p of ring) {
    x += p.x
    z += p.z
  }
  const n = Math.max(1, ring.length)
  return { x: x / n, z: z / n }
}

function localToWorld(
  cx: number,
  cz: number,
  yaw: number,
  lx: number,
  lz: number,
): Vec2 {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  return {
    x: cx + lx * c + lz * s,
    z: cz - lx * s + lz * c,
  }
}

function worldToLocal(
  cx: number,
  cz: number,
  yaw: number,
  x: number,
  z: number,
): Vec2 {
  const dx = x - cx
  const dz = z - cz
  const c = Math.cos(-yaw)
  const s = Math.sin(-yaw)
  return { x: dx * c - dz * s, z: dx * s + dz * c }
}

export function footprintCorners(b: BuildingInstance): Vec2[] {
  const hw = b.width * 0.5
  const hd = b.depth * 0.5
  return [
    localToWorld(b.x, b.z, b.yaw, -hw, -hd),
    localToWorld(b.x, b.z, b.yaw, hw, -hd),
    localToWorld(b.x, b.z, b.yaw, hw, hd),
    localToWorld(b.x, b.z, b.yaw, -hw, hd),
  ]
}

function cornersInside(corners: Vec2[], ring: Vec2[]): boolean {
  if (ring.length < 3) return false
  for (const p of corners) {
    if (!pointInRing(ring, p.x, p.z)) return false
  }
  return true
}

function detailCorners(b: BuildingInstance): Vec2[] {
  const hw = b.width * 0.5 + DETAIL_SIDE * b.width
  const hdF = b.depth * 0.5 + DETAIL_FRONT * b.depth
  const hdB = b.depth * 0.5 + DETAIL_BACK * b.depth
  return [
    localToWorld(b.x, b.z, b.yaw, -hw, -hdF),
    localToWorld(b.x, b.z, b.yaw, hw, -hdF),
    localToWorld(b.x, b.z, b.yaw, hw, hdB),
    localToWorld(b.x, b.z, b.yaw, -hw, hdB),
  ]
}

/** Prefer inset buildingLine; always intersect conceptually with plot ring via point tests. */
export function clipRegionForPlot(plot: MorphPlot): Vec2[] | null {
  const src =
    plot.buildingLine.length >= 3
      ? plot.buildingLine
      : plot.ring.length >= 3
        ? plot.ring
        : null
  if (!src) return null
  const inset = insetRing(src, BUILDING_LINE_INSET)
  let region = inset && inset.length >= 3 ? inset : src.map((p) => ({ x: p.x, z: p.z }))
  // If inset buildingLine escapes the plot, fall back to inset plot ring.
  if (plot.ring.length >= 3) {
    const sample = ringCentroid(region)
    if (!pointInRing(plot.ring, sample.x, sample.z)) {
      const ringInset = insetRing(plot.ring, BUILDING_LINE_INSET)
      if (ringInset && ringInset.length >= 3) region = ringInset
      else region = plot.ring.map((p) => ({ x: p.x, z: p.z }))
    }
  }
  if (region.length < 3 || Math.abs(signedArea(region)) < AREA_EPS) return null
  return region
}

type Foot = {
  cx: number
  cz: number
  yaw: number
  width: number
  depth: number
}

function streetAxes(p0: Vec2, p1: Vec2, region: Vec2[]) {
  const fx = p1.x - p0.x
  const fz = p1.z - p0.z
  const frontLen = Math.hypot(fx, fz) || 1
  const ux = fx / frontLen
  const uz = fz / frontLen
  let ix = -uz
  let iz = ux
  const c = ringCentroid(region)
  const mid0 = { x: (p0.x + p1.x) * 0.5, z: (p0.z + p1.z) * 0.5 }
  if ((c.x - mid0.x) * ix + (c.z - mid0.z) * iz < 0) {
    ix = -ix
    iz = -iz
  }
  return { ux, uz, ix, iz, yaw: Math.atan2(ix, iz), frontLen }
}

/**
 * Largest oriented rectangle inside `region` with front on street edge p0→p1.
 * Also requires footprint corners inside hardRing when provided.
 */
export function largestStreetRect(
  region: Vec2[],
  p0: Vec2,
  p1: Vec2,
  maxW: number,
  maxD: number,
  hardRing?: Vec2[] | null,
  withDetail = true,
): Foot | null {
  if (region.length < 3) return null
  const { ux, uz, ix, iz, yaw } = streetAxes(p0, p1, region)

  let minU = Infinity
  let maxU = -Infinity
  let minI = Infinity
  let maxI = -Infinity
  for (const p of region) {
    const dx = p.x - p0.x
    const dz = p.z - p0.z
    const u = dx * ux + dz * uz
    const i = dx * ix + dz * iz
    if (u < minU) minU = u
    if (u > maxU) maxU = u
    if (i < minI) minI = i
    if (i > maxI) maxI = i
  }
  const iFront = Math.max(0, minI)
  const spanI = maxI - iFront
  const spanU = maxU - minU
  if (spanI < MIN_FOOT * 0.5 || spanU < MIN_FOOT * 0.5) return null

  const tryFoot = (w: number, d: number, uMid: number, i0: number): Foot | null => {
    if (w < MIN_FOOT - 1e-6 || d < MIN_FOOT - 1e-6) return null
    const cx = p0.x + ux * uMid + ix * (i0 + d * 0.5)
    const cz = p0.z + uz * uMid + iz * (i0 + d * 0.5)
    const probe: BuildingInstance = {
      plotId: -1,
      x: cx,
      z: cz,
      yaw,
      width: w,
      depth: d,
      floorY: 0,
      stories: 1,
      storyHeight: 3,
      area: w * d,
      slopeRise: 0,
      slope: 0,
      heightField: 0,
      sizeField: 0,
      slopeField: 0,
      shrink: 1,
      foundations: [],
    }
    if (!cornersInside(footprintCorners(probe), region)) return null
    if (hardRing && hardRing.length >= 3) {
      if (!cornersInside(footprintCorners(probe), hardRing)) return null
      if (withDetail && !cornersInside(detailCorners(probe), hardRing)) return null
    }
    return { cx, cz, yaw, width: w, depth: d }
  }

  const targetW = clamp(Math.min(maxW, spanU * 0.96), MIN_FOOT, spanU)
  const targetD = clamp(Math.min(maxD, spanI * 0.96), MIN_FOOT, spanI)
  const uCenter = (minU + maxU) * 0.5

  for (let ds = 0; ds < 18; ds++) {
    const d = targetD * (1 - ds * 0.05)
    if (d < MIN_FOOT) break
    for (let ws = 0; ws < 18; ws++) {
      const w = targetW * (1 - ws * 0.05)
      if (w < MIN_FOOT) break
      for (const shift of [0, -0.12, 0.12, -0.28, 0.28, -0.45, 0.45]) {
        const uMid = uCenter + shift * (spanU - w) * 0.5
        const foot = tryFoot(w, d, uMid, iFront)
        if (foot) return foot
      }
      for (const pull of [0.1, 0.25, 0.45, 0.7, 1.1]) {
        const foot = tryFoot(w, d, uCenter, iFront + pull)
        if (foot) return foot
      }
    }
  }
  return null
}

function isIrregularPlot(plot: MorphPlot): boolean {
  if (plot.ring.length > 4) return true
  if (plot.buildingLine.length !== 4) return true
  const bl = plot.buildingLine
  if (bl.length >= 4) {
    const front = Math.hypot(bl[1]!.x - bl[0]!.x, bl[1]!.z - bl[0]!.z)
    const back = Math.hypot(bl[2]!.x - bl[3]!.x, bl[2]!.z - bl[3]!.z)
    if (front > 1e-3) {
      const r = back / front
      if (r < 0.55 || r > 1.85) return true
    }
  }
  return false
}

function shrinkInPlace(
  inst: BuildingInstance,
  region: Vec2[],
  hardRing?: Vec2[] | null,
  withDetail = true,
): Foot | null {
  let w = inst.width
  let d = inst.depth
  let cx = inst.x
  let cz = inst.z
  const yaw = inst.yaw
  const ix = Math.sin(yaw)
  const iz = Math.cos(yaw)
  // Prefer pulling toward region centroid if current center is outside.
  const rc = ringCentroid(region)
  const toCx = rc.x - cx
  const toCz = rc.z - cz
  const toLen = Math.hypot(toCx, toCz) || 1

  for (let k = 0; k < 22; k++) {
    const probe: BuildingInstance = {
      ...inst,
      x: cx,
      z: cz,
      width: w,
      depth: d,
    }
    const inRegion = cornersInside(footprintCorners(probe), region)
    let inHard = true
    if (hardRing && hardRing.length >= 3) {
      inHard = cornersInside(footprintCorners(probe), hardRing)
      if (inHard && withDetail) inHard = cornersInside(detailCorners(probe), hardRing)
    }
    if (inRegion && inHard) return { cx, cz, yaw, width: w, depth: d }
    w = Math.max(MIN_FOOT, w * 0.9)
    d = Math.max(MIN_FOOT, d * 0.9)
    // Mix inward (+local Z) and toward centroid.
    cx += ix * 0.05 + (toCx / toLen) * 0.04
    cz += iz * 0.05 + (toCz / toLen) * 0.04
  }
  const probe: BuildingInstance = { ...inst, x: cx, z: cz, width: w, depth: d }
  if (
    cornersInside(footprintCorners(probe), region) &&
    (!hardRing ||
      hardRing.length < 3 ||
      cornersInside(footprintCorners(probe), hardRing))
  ) {
    return { cx, cz, yaw, width: w, depth: d }
  }
  return null
}

function fitSecondaryInBack(
  region: Vec2[],
  p0: Vec2,
  p1: Vec2,
  inst: BuildingInstance,
  hardRing?: Vec2[] | null,
): Foot | null {
  const { ux, uz, ix, iz, yaw } = streetAxes(p0, p1, region)
  let minU = Infinity
  let maxU = -Infinity
  let minI = Infinity
  let maxI = -Infinity
  for (const p of region) {
    const dx = p.x - p0.x
    const dz = p.z - p0.z
    const u = dx * ux + dz * uz
    const iv = dx * ix + dz * iz
    if (u < minU) minU = u
    if (u > maxU) maxU = u
    if (iv < minI) minI = iv
    if (iv > maxI) maxI = iv
  }
  const spanI = maxI - Math.max(0, minI)
  const spanU = maxU - minU
  if (spanI < MIN_FOOT * 1.15 || spanU < MIN_FOOT) return null
  const w = clamp(Math.min(inst.width, spanU * 0.42), MIN_FOOT, 4.0)
  const d = clamp(Math.min(inst.depth, spanI * 0.26), MIN_FOOT, 3.0)
  const i0 = Math.max(0, minI) + spanI * 0.64
  if (i0 + d > maxI - 0.04) return null
  for (const shift of [0, -0.2, 0.2, -0.4, 0.4]) {
    const uMid = (minU + maxU) * 0.5 + shift * (spanU - w) * 0.5
    const cx = p0.x + ux * uMid + ix * (i0 + d * 0.5)
    const cz = p0.z + uz * uMid + iz * (i0 + d * 0.5)
    const probe: BuildingInstance = {
      ...inst,
      x: cx,
      z: cz,
      yaw,
      width: w,
      depth: d,
    }
    if (!cornersInside(footprintCorners(probe), region)) continue
    if (hardRing && hardRing.length >= 3 && !cornersInside(footprintCorners(probe), hardRing))
      continue
    return { cx, cz, yaw, width: w, depth: d }
  }
  return null
}

function partRank(b: BuildingInstance): number {
  if (b.part === 'accent') return 0
  if (b.part === 'unit') return 1
  return 2
}

/** Prefer keeping downtown/tower shafts wide enough for their aspect-cap height. */
function peakShaftFloor(b: BuildingInstance): number {
  if (b.commerceKind === 'officeTower') {
    return Math.min(b.width, b.depth, (8 * Math.max(1.5, b.storyHeight)) / 4)
  }
  if (b.commerceKind === 'downtownBlock') {
    return Math.min(b.width, b.depth, (5 * Math.max(1.5, b.storyHeight)) / 4)
  }
  return MIN_FOOT
}

function applyFoot(b: BuildingInstance, foot: Foot): boolean {
  const floor = peakShaftFloor(b)
  // Prefer the target shaft when the available foot can hold it; else take the foot.
  let w = Math.min(b.width, foot.width)
  let d = Math.min(b.depth, foot.depth)
  if (floor > MIN_FOOT) {
    if (foot.width >= floor) w = Math.max(w, Math.min(foot.width, floor))
    if (foot.depth >= floor) d = Math.max(d, Math.min(foot.depth, floor))
    w = Math.min(w, foot.width)
    d = Math.min(d, foot.depth)
  }
  w = Math.max(MIN_FOOT, w)
  d = Math.max(MIN_FOOT, d)
  const changed =
    Math.abs(b.x - foot.cx) > 1e-4 ||
    Math.abs(b.z - foot.cz) > 1e-4 ||
    Math.abs(b.width - w) > 1e-4 ||
    Math.abs(b.depth - d) > 1e-4 ||
    Math.abs(b.yaw - foot.yaw) > 1e-4
  b.x = foot.cx
  b.z = foot.cz
  b.yaw = foot.yaw
  b.width = w
  b.depth = d
  return changed
}

/** OBB overlap with penetration above OVERLAP_GAP (edge-touch OK). */
export function footprintsOverlap(
  a: BuildingInstance,
  b: BuildingInstance,
  gap = OVERLAP_GAP,
): boolean {
  const axes = [
    { x: Math.cos(a.yaw), z: -Math.sin(a.yaw) },
    { x: Math.sin(a.yaw), z: Math.cos(a.yaw) },
    { x: Math.cos(b.yaw), z: -Math.sin(b.yaw) },
    { x: Math.sin(b.yaw), z: Math.cos(b.yaw) },
  ]
  const ac = footprintCorners(a)
  const bc = footprintCorners(b)
  for (const axis of axes) {
    let minA = Infinity
    let maxA = -Infinity
    let minB = Infinity
    let maxB = -Infinity
    for (const p of ac) {
      const t = p.x * axis.x + p.z * axis.z
      if (t < minA) minA = t
      if (t > maxA) maxA = t
    }
    for (const p of bc) {
      const t = p.x * axis.x + p.z * axis.z
      if (t < minB) minB = t
      if (t > maxB) maxB = t
    }
    if (maxA < minB + gap || maxB < minA + gap) return false
  }
  return true
}

function shrinkAgainst(victim: BuildingInstance, blocker: BuildingInstance): void {
  const dx = victim.x - blocker.x
  const dz = victim.z - blocker.z
  const len = Math.hypot(dx, dz) || 1
  const nx = dx / len
  const nz = dz / len
  for (let k = 0; k < 14; k++) {
    if (!footprintsOverlap(victim, blocker)) break
    victim.x += nx * 0.1
    victim.z += nz * 0.1
    victim.width = Math.max(MIN_FOOT, victim.width * 0.9)
    victim.depth = Math.max(MIN_FOOT, victim.depth * 0.9)
  }
}

function streetFrontOf(plot: MorphPlot): { p0: Vec2; p1: Vec2 } {
  const bl = plot.buildingLine.length >= 2 ? plot.buildingLine : plot.ring
  return { p0: bl[0]!, p1: bl[1]! }
}

function bumpReason(map: Record<string, number>, key: string) {
  map[key] = (map[key] ?? 0) + 1
}

function segHitsFoot(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  b: BuildingInstance,
  pad = 0.05,
): boolean {
  const p0 = worldToLocal(b.x, b.z, b.yaw, ax, az)
  const p1 = worldToLocal(b.x, b.z, b.yaw, bx, bz)
  const hw = b.width * 0.5 + pad
  const hd = b.depth * 0.5 + pad
  let t0 = 0
  let t1 = 1
  const dx = p1.x - p0.x
  const dz = p1.z - p0.z
  const clip = (p: number, q: number) => {
    if (Math.abs(p) < 1e-12) return q >= 0
    const r = q / p
    if (p < 0) {
      if (r > t1) return false
      if (r > t0) t0 = r
    } else {
      if (r < t0) return false
      if (r < t1) t1 = r
    }
    return true
  }
  if (!clip(-dx, p0.x + hw)) return false
  if (!clip(dx, hw - p0.x)) return false
  if (!clip(-dz, p0.z + hd)) return false
  if (!clip(dz, hd - p0.z)) return false
  return t0 <= t1
}

function buildingHitsAnyRoad(
  b: BuildingInstance,
  graph: RoadGraph,
  pad = 0.08,
  halfWidth = 0.55,
): boolean {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  for (const e of graph.edges) {
    const a = byId.get(e.nodeA)
    const c = byId.get(e.nodeB)
    if (!a || !c) continue
    if (segHitsFoot(a.x, a.z, c.x, c.z, b, pad)) return true
    const len = Math.hypot(c.x - a.x, c.z - a.z) || 1
    const nx = -(c.z - a.z) / len
    const nz = (c.x - a.x) / len
    const ox = nx * halfWidth
    const oz = nz * halfWidth
    if (
      segHitsFoot(a.x + ox, a.z + oz, c.x + ox, c.z + oz, b, 0.04) ||
      segHitsFoot(a.x - ox, a.z - oz, c.x - ox, c.z - oz, b, 0.04)
    ) {
      return true
    }
  }
  return false
}

function pullClearOfRoads(
  b: BuildingInstance,
  plot: MorphPlot,
  region: Vec2[],
  graph: RoadGraph,
): boolean {
  let changed = false
  const rc = ringCentroid(plot.ring.length >= 3 ? plot.ring : region)
  const { p0, p1 } = streetFrontOf(plot)
  const { ix, iz } = streetAxes(p0, p1, region)
  for (let k = 0; k < 20; k++) {
    if (!buildingHitsAnyRoad(b, graph, 0.16, 0.6)) break
    // Prefer pull into the lot (street inward) plus toward centroid.
    const dx = rc.x - b.x
    const dz = rc.z - b.z
    const len = Math.hypot(dx, dz) || 1
    b.x += ix * 0.14 + (dx / len) * 0.06
    b.z += iz * 0.14 + (dz / len) * 0.06
    const floor = peakShaftFloor(b)
    const shrink = floor > MIN_FOOT ? 0.96 : 0.88
    b.width = Math.max(floor > MIN_FOOT ? floor : MIN_FOOT, b.width * shrink)
    b.depth = Math.max(floor > MIN_FOOT ? floor : MIN_FOOT, b.depth * shrink)
    changed = true
  }
  // Re-seat inside region/plot if the pull left it.
  if (!cornersInside(footprintCorners(b), plot.ring)) {
    const foot =
      shrinkInPlace(b, region, plot.ring, false) ??
      largestStreetRect(region, p0, p1, b.width, b.depth, plot.ring, false)
    if (foot) {
      applyFoot(b, foot)
      changed = true
    }
  }
  return changed
}

/**
 * Clip / refit / drop / de-overlap. Mutates instances; returns survivors + audit.
 */
export function resolveBuildingFit(
  instances: BuildingInstance[],
  plots: MorphPlot[],
  graph?: RoadGraph | null,
): { instances: BuildingInstance[]; audit: BuildingFitAudit } {
  const byId = new Map(plots.map((p) => [p.id, p]))
  const regions = new Map<number, Vec2[] | null>()
  for (const p of plots) regions.set(p.id, clipRegionForPlot(p))

  const shrinkReasons: Record<string, number> = {}
  const dropReasons: Record<string, number> = {}
  let shrunk = 0
  let dropped = 0
  const shrunkIds = new Set<string>()
  const markShrunk = (b: BuildingInstance, reason: string) => {
    const key = `${b.plotId}:${b.part ?? 'shell'}:${b.unitIndex ?? 0}`
    if (!shrunkIds.has(key)) {
      shrunkIds.add(key)
      shrunk += 1
    }
    bumpReason(shrinkReasons, reason)
  }

  const ordered = [...instances].sort((a, b) => {
    const pr = partRank(b) - partRank(a)
    if (pr) return pr
    if (a.plotId !== b.plotId) return a.plotId - b.plotId
    return (a.unitIndex ?? 0) - (b.unitIndex ?? 0)
  })

  const kept: BuildingInstance[] = []

  for (const inst of ordered) {
    const plot = byId.get(inst.plotId)
    if (!plot || plot.ring.length < 3) {
      kept.push(inst)
      continue
    }
    const region = regions.get(inst.plotId) ?? plot.ring
    if (!region) {
      if (inst.part === 'accent') {
        dropped += 1
        bumpReason(dropReasons, 'no-clip-region')
        continue
      }
      kept.push(inst)
      continue
    }
    const { p0, p1 } = streetFrontOf(plot)
    const hard = plot.ring

    let foot: Foot | null = null
    if (inst.part === 'accent') {
      foot = fitSecondaryInBack(region, p0, p1, inst, hard)
    } else if (inst.part === 'unit' || !isIrregularPlot(plot)) {
      foot = shrinkInPlace(inst, region, hard, true)
      if (!foot) foot = shrinkInPlace(inst, region, hard, false)
      if (!foot && inst.part !== 'unit') {
        foot = largestStreetRect(region, p0, p1, inst.width, inst.depth, hard, false)
      }
    } else {
      foot =
        largestStreetRect(region, p0, p1, inst.width, inst.depth, hard, true) ??
        largestStreetRect(region, p0, p1, inst.width, inst.depth, hard, false)
    }

    if (!foot) {
      if (inst.part === 'accent') {
        dropped += 1
        bumpReason(dropReasons, 'secondary-no-fit')
        continue
      }
      if (inst.part === 'unit') {
        dropped += 1
        bumpReason(dropReasons, 'unit-no-fit')
        continue
      }
      // Last resort: tiny footprint at plot centroid oriented to street.
      // Add-only: never drop a main shell — keep the min foot even if slightly off.
      const c = ringCentroid(region)
      const { yaw } = streetAxes(p0, p1, region)
      foot = { cx: c.x, cz: c.z, yaw, width: MIN_FOOT, depth: MIN_FOOT }
      if (!cornersInside(footprintCorners({ ...inst, ...foot }), hard)) {
        bumpReason(dropReasons, 'main-no-fit-kept')
        markShrunk(inst, 'main-no-fit-kept')
      }
    }

    if (applyFoot(inst, foot)) {
      markShrunk(
        inst,
        inst.part === 'accent'
          ? 'clip-secondary'
          : inst.part === 'unit'
            ? 'clip-unit'
            : 'clip-to-building-line',
      )
    }
    if (graph && buildingHitsAnyRoad(inst, graph, 0.16, 0.6)) {
      if (pullClearOfRoads(inst, plot, region, graph)) markShrunk(inst, 'clear-road')
      if (buildingHitsAnyRoad(inst, graph, 0.16, 0.6)) {
        if (inst.part === 'accent' || inst.part === 'unit') {
          dropped += 1
          bumpReason(dropReasons, 'road-no-clear')
          continue
        }
        // Add-only: keep main shell; shrink to min and pull again.
        inst.width = MIN_FOOT
        inst.depth = MIN_FOOT
        pullClearOfRoads(inst, plot, region, graph)
        bumpReason(dropReasons, 'road-no-clear-kept')
        markShrunk(inst, 'road-no-clear-kept')
      }
    }
    if (!cornersInside(footprintCorners(inst), hard)) {
      if (inst.part === 'accent' || inst.part === 'unit') {
        dropped += 1
        bumpReason(dropReasons, 'outside-after-fit')
        continue
      }
      const c = ringCentroid(region)
      const { yaw } = streetAxes(p0, p1, region)
      applyFoot(inst, { cx: c.x, cz: c.z, yaw, width: MIN_FOOT, depth: MIN_FOOT })
      bumpReason(dropReasons, 'outside-after-fit-kept')
      markShrunk(inst, 'outside-after-fit-kept')
    }
    kept.push(inst)
  }

  // Overlap resolve — many passes; always shrink lower priority / higher plotId.
  const list = kept
  const cell = 10
  for (let pass = 0; pass < 8; pass++) {
    let hits = 0
    const buckets = new Map<string, number[]>()
    for (let i = 0; i < list.length; i++) {
      const b = list[i]!
      if (b.width < MIN_FOOT * 0.5) continue
      const key = `${Math.floor(b.x / cell)},${Math.floor(b.z / cell)}`
      const arr = buckets.get(key)
      if (arr) arr.push(i)
      else buckets.set(key, [i])
    }
    for (let i = 0; i < list.length; i++) {
      const a = list[i]!
      if (a.width < MIN_FOOT * 0.5) continue
      const cx0 = Math.floor(a.x / cell)
      const cz0 = Math.floor(a.z / cell)
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const arr = buckets.get(`${cx0 + dx},${cz0 + dz}`)
          if (!arr) continue
          for (const j of arr) {
            if (j <= i) continue
            const b = list[j]!
            if (b.width < MIN_FOOT * 0.5) continue
            if (!footprintsOverlap(a, b)) continue
            hits += 1
            // Victim: secondary first, then unit, then higher plotId / unitIndex.
            let victim = a
            let other = b
            const ra = partRank(a)
            const rb = partRank(b)
            if (rb < ra) {
              victim = b
              other = a
            } else if (rb === ra) {
              if (b.plotId > a.plotId || (b.plotId === a.plotId && (b.unitIndex ?? 0) > (a.unitIndex ?? 0))) {
                victim = b
                other = a
              }
            }
            const beforeW = victim.width
            const beforeD = victim.depth
            shrinkAgainst(victim, other)
            if (victim.width !== beforeW || victim.depth !== beforeD) {
              markShrunk(
                victim,
                victim.part === 'accent' ? 'overlap-secondary' : 'overlap-resolve',
              )
            }
            // Reclamp victim into its plot after nudge.
            const plot = byId.get(victim.plotId)
            const region = regions.get(victim.plotId)
            if (plot && region && plot.ring.length >= 3) {
              if (!cornersInside(footprintCorners(victim), plot.ring)) {
                const { p0, p1 } = streetFrontOf(plot)
                const foot =
                  shrinkInPlace(victim, region, plot.ring, false) ??
                  largestStreetRect(
                    region,
                    p0,
                    p1,
                    victim.width,
                    victim.depth,
                    plot.ring,
                    false,
                  )
                if (foot) applyFoot(victim, foot)
              }
              if (graph) pullClearOfRoads(victim, plot, region, graph)
            }
            // Drop secondary / tiny unit if still overlapping.
            if (footprintsOverlap(victim, other)) {
              if (victim.part === 'accent' || victim.part === 'unit') {
                victim.width = 0
                dropped += 1
                bumpReason(
                  dropReasons,
                  victim.part === 'accent' ? 'secondary-overlap' : 'unit-overlap',
                )
              } else if (pass >= 5) {
                // Last passes: force-shrink main further.
                victim.width = Math.max(MIN_FOOT, victim.width * 0.8)
                victim.depth = Math.max(MIN_FOOT, victim.depth * 0.8)
                markShrunk(victim, 'overlap-force')
              }
            }
          }
        }
      }
    }
    if (hits === 0) break
  }

  // Final hard filter.
  const cleaned: BuildingInstance[] = []
  for (const b of list) {
    if (b.width < MIN_FOOT - 1e-6 || b.depth < MIN_FOOT - 1e-6) continue
    const plot = byId.get(b.plotId)
    if (!plot || plot.ring.length < 3) {
      cleaned.push(b)
      continue
    }
    if (!cornersInside(footprintCorners(b), plot.ring)) {
      const region = regions.get(b.plotId) ?? plot.ring
      const { p0, p1 } = streetFrontOf(plot)
      const foot =
        shrinkInPlace(b, region, plot.ring, false) ??
        largestStreetRect(region, p0, p1, b.width, b.depth, plot.ring, false)
      if (foot) {
        applyFoot(b, foot)
        markShrunk(b, 'final-reclamp')
      }
      if (!cornersInside(footprintCorners(b), plot.ring)) {
        if (b.part === 'accent' || b.part === 'unit') {
          dropped += 1
          bumpReason(dropReasons, 'final-outside')
          continue
        }
        // Add-only: keep main at min foot on centroid.
        const region = regions.get(b.plotId) ?? plot.ring
        const { p0, p1 } = streetFrontOf(plot)
        const c = ringCentroid(region)
        const { yaw } = streetAxes(p0, p1, region)
        applyFoot(b, { cx: c.x, cz: c.z, yaw, width: MIN_FOOT, depth: MIN_FOOT })
        bumpReason(dropReasons, 'final-outside-kept')
        markShrunk(b, 'final-outside-kept')
      }
    }
    if (graph && buildingHitsAnyRoad(b, graph, 0.16, 0.6)) {
      const region = regions.get(b.plotId) ?? plot.ring
      pullClearOfRoads(b, plot, region, graph)
      if (
        buildingHitsAnyRoad(b, graph, 0.16, 0.6) ||
        !cornersInside(footprintCorners(b), plot.ring)
      ) {
        if (b.part === 'accent' || b.part === 'unit') {
          dropped += 1
          bumpReason(dropReasons, 'final-road')
          continue
        }
        b.width = MIN_FOOT
        b.depth = MIN_FOOT
        pullClearOfRoads(b, plot, region, graph)
        bumpReason(dropReasons, 'final-road-kept')
        markShrunk(b, 'final-road-kept')
      } else {
        markShrunk(b, 'final-road-clear')
      }
    }
    cleaned.push(b)
  }

  // One more overlap sweep — drop leftovers rather than ship overlaps.
  for (let i = 0; i < cleaned.length; i++) {
    const a = cleaned[i]!
    if (a.width < MIN_FOOT * 0.5) continue
    for (let j = i + 1; j < cleaned.length; j++) {
      const b = cleaned[j]!
      if (b.width < MIN_FOOT * 0.5) continue
      if (!footprintsOverlap(a, b)) continue
      const victim =
        partRank(a) < partRank(b)
          ? a
          : partRank(b) < partRank(a)
            ? b
            : a.plotId >= b.plotId
              ? a
              : b
      if (victim.part === 'accent' || victim.part === 'unit' || partRank(victim) < 2) {
        victim.width = 0
        dropped += 1
        bumpReason(dropReasons, 'final-overlap-drop')
      } else {
        // Both mains: shrink the higher plotId until clear or min.
        // Add-only: never zero a main shell.
        shrinkAgainst(victim, victim === a ? b : a)
        markShrunk(victim, 'final-overlap-shrink')
        if (footprintsOverlap(a, b)) {
          victim.width = MIN_FOOT
          victim.depth = MIN_FOOT
          bumpReason(dropReasons, 'final-overlap-main-kept')
          markShrunk(victim, 'final-overlap-main-kept')
        }
      }
    }
  }

  const out = cleaned.filter((b) => b.width >= MIN_FOOT - 1e-6 && b.depth >= MIN_FOOT - 1e-6)

  return {
    instances: out,
    audit: {
      shrunk,
      dropped,
      shrinkReasons,
      dropReasons,
      outsidePlot: 0,
      overlappingRoads: 0,
      overlappingBuildings: 0,
      builtCount: out.length,
      plotCount: plots.filter((p) => !p.open).length,
      streetBuildingHits: 0,
    },
  }
}

function edgeLen(a: RoadNode, b: RoadNode) {
  return Math.hypot(b.x - a.x, b.z - a.z)
}

/** Measure containment / overlaps after fit. */
export function auditBuildingFit(
  instances: BuildingInstance[],
  plots: MorphPlot[],
  graph?: RoadGraph | null,
  roadHalfWidth = 0.55,
): Pick<
  BuildingFitAudit,
  | 'outsidePlot'
  | 'overlappingRoads'
  | 'overlappingBuildings'
  | 'builtCount'
  | 'plotCount'
  | 'streetBuildingHits'
> {
  const byId = new Map(plots.map((p) => [p.id, p]))
  let outsidePlot = 0
  for (const b of instances) {
    const plot = byId.get(b.plotId)
    if (!plot || plot.ring.length < 3) continue
    if (!cornersInside(footprintCorners(b), plot.ring)) outsidePlot += 1
  }

  let overlappingBuildings = 0
  const cell = 12
  const buckets = new Map<string, number[]>()
  for (let i = 0; i < instances.length; i++) {
    const b = instances[i]!
    const key = `${Math.floor(b.x / cell)},${Math.floor(b.z / cell)}`
    const list = buckets.get(key)
    if (list) list.push(i)
    else buckets.set(key, [i])
  }
  for (let i = 0; i < instances.length; i++) {
    const a = instances[i]!
    const cx0 = Math.floor(a.x / cell)
    const cz0 = Math.floor(a.z / cell)
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const list = buckets.get(`${cx0 + dx},${cz0 + dz}`)
        if (!list) continue
        for (const j of list) {
          if (j <= i) continue
          const b = instances[j]!
          if (footprintsOverlap(a, b, OVERLAP_GAP)) overlappingBuildings += 1
        }
      }
    }
  }

  let overlappingRoads = 0
  let streetBuildingHits = 0
  if (graph) {
    const byNode = new Map(graph.nodes.map((n) => [n.id, n]))
    const shells = instances.filter((b) => b.part !== 'accent' && b.part !== 'unit')
    for (const e of graph.edges) {
      const a = byNode.get(e.nodeA)
      const b = byNode.get(e.nodeB)
      if (!a || !b) continue
      const len = edgeLen(a, b) || 1
      const tx = (b.x - a.x) / len
      const tz = (b.z - a.z) / len
      const nx = -tz
      const nz = tx
      let hitCenter = false
      let hitFat = false
      for (const build of shells) {
        if (segHitsFoot(a.x, a.z, b.x, b.z, build, 0.05)) {
          hitCenter = true
          hitFat = true
          break
        }
        const ox = nx * roadHalfWidth
        const oz = nz * roadHalfWidth
        if (
          segHitsFoot(a.x + ox, a.z + oz, b.x + ox, b.z + oz, build, 0.02) ||
          segHitsFoot(a.x - ox, a.z - oz, b.x - ox, b.z - oz, build, 0.02)
        ) {
          hitFat = true
        }
      }
      if (hitCenter) streetBuildingHits += 1
      if (hitFat) overlappingRoads += 1
    }
  }

  return {
    outsidePlot,
    overlappingRoads,
    overlappingBuildings,
    builtCount: instances.length,
    plotCount: plots.filter((p) => !p.open).length,
    streetBuildingHits,
  }
}
