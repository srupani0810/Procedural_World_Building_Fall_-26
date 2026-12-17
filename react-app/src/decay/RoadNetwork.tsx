/**
 * Editable road graph draped on the noise heightfield.
 * Tiered roads, sidewalks, setbacks, plots + building layer.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useThree } from '@react-three/fiber'
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Object3D,
  Plane,
  Raycaster,
  Vector2,
  Vector3,
  type Camera,
  type InstancedMesh,
} from 'three'
import { createNoise, terrainAmplitude, type TerrainParams } from '../terrainParams.ts'
import type { HeightFn } from './directionField.ts'
import {
  buildMorphology,
  edgeHalfWidth,
  emptyMorphCache,
  getLastObbSample,
  setNewPackerObb,
  type BlockFallbackMarker,
  type MorphCache,
} from './morphology.ts'
import { BuildingLayer } from './BuildingLayer.tsx'
import {
  buildBuildings,
  buildClaimedBuildings,
  type BuildingFormCensus,
  type BuildingHoverInfo,
} from './buildings.ts'
import type { PlayerClaim } from './claims.ts'
import { DecayFirstPerson, type JumpDebugInfo } from './DecayFirstPerson.tsx'
import type { FieldMaps } from './fields.ts'
import { findJumpInSpawn } from './jumpInSpawn.ts'
import { JumpInErrorBoundary } from './JumpInErrorBoundary.tsx'
import { DebugGraphOverlay } from './debug/DebugGraphOverlay.tsx'
import { buildSolidGrid } from './jumpSolids.ts'
import {
  cityFieldRgb,
  defaultCityFieldParams,
  fieldValue,
  getCityFields,
  type CityFieldId,
  type CityFieldsResult,
  type PlotCityFields,
} from './cityFields.ts'
import {
  assignLandUse,
  assignLandUseLegacy,
  clusterConnectedGroups,
  LAND_USE_COLORS,
  type LandUse,
  type LandUseViewMode,
  type PlotLandUse,
} from './landUse.ts'
import type { MaterialityParams } from './materiality.ts'
import type {
  BuildingParams,
  DecaySelection,
  DecayViewParams,
  RoadCensus,
  RoadNetworkParams,
} from './params.ts'
import type { AbsenceClockParams, StageCounts } from './timeline.ts'
import {
  DECAY_MORPH,
  ILLUSTRATION_PLOT,
  ILLUSTRATION_ROAD,
  ILLUSTRATION_ROAD_EDGE,
} from './params.ts'
import { plotQuads } from './plots.ts'
import {
  buildGridGraph,
  closestPointOnEdge,
  connectNodes,
  deleteEdge,
  deleteNode,
  emptyGraph,
  getNode,
  insertNodeOnEdge,
  moveNode,
  pickNearest,
  type RoadGraph,
} from './roadGraph.ts'
import {
  JUMP_ROAD_LIFT,
  JUMP_WALK_LIFT,
  ORBIT_ROAD_LIFT,
  ORBIT_WALK_LIFT,
} from './jumpSurface.ts'
import {
  buildWalkableMap,
  JUMP_WALK_WINDOW_HALF,
} from './walkableMap.ts'
import {
  isDebugRuntimeEnabled,
  recordCityFieldDebug,
  recordPlotCutterDebug,
  recordStreetVariationDebug,
  recordWalkMapDebug,
  timedRebuild,
} from './debug/debugRuntime.ts'
import { nearestDistrict, type StreetDistrictInfo } from './streetVariation.ts'
import {
  applyPlotVariation,
  DEFAULT_PLOT_MUL,
  type PlotMulTable,
} from './plotVariation.ts'
import {
  clearDecayCityCache,
  peekDecayGraphCache,
  peekDecayMorphLandCache,
  seedDecayGraphCache,
  seedDecayMorphLandCache,
} from './cityCaches.ts'

export {
  clearDecayCityCache,
  peekDecayGraphCache,
  peekDecayMorphLandCache,
  seedDecayGraphCache,
  seedDecayMorphLandCache,
}

export function makeHeightAt(terrain: TerrainParams): HeightFn {
  const sample = createNoise(terrain)
  const scale = terrainAmplitude(terrain)
  return (x, z) => sample(x, z) * scale + 0.25
}

/** Same key RoadNetwork uses for morphology / land-use. */
export function decayCityMorphKey(roads: RoadNetworkParams): string {
  return morphKeyOf(roads)
}

const SAMPLE_STEP = 1.05
/** Illustration: fewer samples along each edge → flatter ribbons (less terrain wobble). */
const SAMPLE_STEP_ILL = 6.5
const SMOOTH_PASSES = 4
const SMOOTH_PASSES_ILL = 8
/** Thin curb strip width outside the road half-width (world units ≈ 1 px at illustration framing). */
const ILL_CURB = 0.32
const LIFT = ORBIT_ROAD_LIFT
const WALK_LIFT = ORBIT_WALK_LIFT
const PLOT_LIFT = 0.48
const LINE_LIFT = 0.56

type Sample = { x: number; y: number; z: number }
type Rgb = [number, number, number]

function hexRgb(hex: string): Rgb {
  const h = hex.replace('#', '')
  return [
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255,
  ]
}

const RGB_MAIN = hexRgb(DECAY_MORPH.main)
const RGB_COLL = hexRgb(DECAY_MORPH.collector)
const RGB_LOCAL = hexRgb(DECAY_MORPH.local)
const RGB_WALK = hexRgb(DECAY_MORPH.sidewalk)
const RGB_PLOT = hexRgb(DECAY_MORPH.plot)
const RGB_CORNER = hexRgb(DECAY_MORPH.cornerPlot)
const RGB_OPEN = hexRgb(DECAY_MORPH.openPlot)
const RGB_LAND: Record<LandUse, Rgb> = {
  industry: hexRgb(LAND_USE_COLORS.industry),
  commerce: hexRgb(LAND_USE_COLORS.commerce),
  housing: hexRgb(LAND_USE_COLORS.housing),
  civic: hexRgb(LAND_USE_COLORS.civic),
  park: hexRgb(LAND_USE_COLORS.park),
  farm: hexRgb(LAND_USE_COLORS.farm),
  yard: hexRgb(LAND_USE_COLORS.yard),
  backYard: hexRgb(LAND_USE_COLORS.backYard),
}

const RGB_ILL_LAND: Record<LandUse, Rgb> = {
  industry: hexRgb(ILLUSTRATION_PLOT.industry),
  commerce: hexRgb(ILLUSTRATION_PLOT.commerce),
  housing: hexRgb(ILLUSTRATION_PLOT.housing),
  civic: hexRgb(ILLUSTRATION_PLOT.civic),
  park: hexRgb(ILLUSTRATION_PLOT.park),
  farm: hexRgb(ILLUSTRATION_PLOT.farm),
  yard: hexRgb(ILLUSTRATION_PLOT.yard),
  backYard: hexRgb(ILLUSTRATION_PLOT.backYard),
}
const RGB_ILL_PLOT = hexRgb(ILLUSTRATION_PLOT.plot)
const RGB_ILL_OPEN = hexRgb(ILLUSTRATION_PLOT.open)
const RGB_ILL_CORNER = hexRgb(ILLUSTRATION_PLOT.corner)
const RGB_ILL_ROAD = hexRgb(ILLUSTRATION_ROAD)
// Curb = road colour nudged toward the edge tone (soft, so a sub-pixel curb never
// flashes as a bright crawling line when orbiting).
const RGB_ILL_CURB: Rgb = (() => {
  const road = hexRgb(ILLUSTRATION_ROAD)
  const edge = hexRgb(ILLUSTRATION_ROAD_EDGE)
  return [
    road[0]! + (edge[0]! - road[0]!) * 0.45,
    road[1]! + (edge[1]! - road[1]!) * 0.45,
    road[2]! + (edge[2]! - road[2]!) * 0.45,
  ] as Rgb
})()

function sampleEdge(
  a: { x: number; z: number },
  b: { x: number; z: number },
  heightAt: HeightFn,
  lift = LIFT,
  /** Orbit ribbons smooth along the edge; Jump In stays locked to terrain. */
  smooth = true,
  /** Override sample spacing (illustration uses a larger step for flatter roads). */
  step = SAMPLE_STEP,
  smoothPasses = SMOOTH_PASSES,
): Sample[] {
  const len = Math.hypot(b.x - a.x, b.z - a.z)
  const n = Math.max(2, Math.ceil(len / step) + 1)
  const pts: Sample[] = []
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    const x = a.x + (b.x - a.x) * t
    const z = a.z + (b.z - a.z) * t
    pts.push({ x, y: heightAt(x, z) + lift, z })
  }
  if (smooth) {
    for (let p = 0; p < smoothPasses; p++) {
      const ys = pts.map((s) => s.y)
      for (let i = 1; i < pts.length - 1; i++) {
        pts[i]!.y = ys[i - 1]! * 0.25 + ys[i]! * 0.5 + ys[i + 1]! * 0.25
      }
    }
  }
  return pts
}

function pushBand(
  pos: number[],
  nrm: number[],
  col: number[],
  samples: Sample[],
  inner: number,
  outer: number,
  rgb: Rgb,
  yLift = 0,
) {
  if (samples.length < 2 || outer <= inner + 1e-4) return
  const leftI: Sample[] = []
  const leftO: Sample[] = []
  const rightI: Sample[] = []
  const rightO: Sample[] = []
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i]!
    const prev = samples[Math.max(0, i - 1)]!
    const next = samples[Math.min(samples.length - 1, i + 1)]!
    let tx = next.x - prev.x
    let tz = next.z - prev.z
    const tl = Math.hypot(tx, tz) || 1
    tx /= tl
    tz /= tl
    const nx = -tz
    const nz = tx
    const y = p.y + yLift
    leftI.push({ x: p.x + nx * inner, y, z: p.z + nz * inner })
    leftO.push({ x: p.x + nx * outer, y, z: p.z + nz * outer })
    rightI.push({ x: p.x - nx * inner, y, z: p.z - nz * inner })
    rightO.push({ x: p.x - nx * outer, y, z: p.z - nz * outer })
  }
  const pushQuad = (a: Sample, b: Sample, c: Sample, d: Sample) => {
    const ax = b.x - a.x
    const ay = b.y - a.y
    const az = b.z - a.z
    const bx = d.x - a.x
    const by = d.y - a.y
    const bz = d.z - a.z
    let nx = ay * bz - az * by
    let ny = az * bx - ax * bz
    let nz = ax * by - ay * bx
    const nl = Math.hypot(nx, ny, nz) || 1
    nx /= nl
    ny /= nl
    nz /= nl
    if (ny < 0) {
      nx = -nx
      ny = -ny
      nz = -nz
    }
    for (const v of [a, b, c, a, c, d]) {
      pos.push(v.x, v.y, v.z)
      nrm.push(nx, ny, nz)
      col.push(rgb[0], rgb[1], rgb[2])
    }
  }
  for (let i = 0; i < samples.length - 1; i++) {
    pushQuad(leftI[i]!, leftO[i]!, leftO[i + 1]!, leftI[i + 1]!)
    pushQuad(rightI[i]!, rightI[i + 1]!, rightO[i + 1]!, rightO[i]!)
  }
}

function pushRoadStrip(
  pos: number[],
  nrm: number[],
  col: number[],
  samples: Sample[],
  halfW: number,
  rgb: Rgb,
) {
  if (samples.length < 2) return
  const left: Sample[] = []
  const right: Sample[] = []
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i]!
    const prev = samples[Math.max(0, i - 1)]!
    const next = samples[Math.min(samples.length - 1, i + 1)]!
    let tx = next.x - prev.x
    let tz = next.z - prev.z
    const tl = Math.hypot(tx, tz) || 1
    tx /= tl
    tz /= tl
    left.push({ x: p.x - tz * halfW, y: p.y, z: p.z + tx * halfW })
    right.push({ x: p.x + tz * halfW, y: p.y, z: p.z - tx * halfW })
  }
  for (let i = 0; i < samples.length - 1; i++) {
    const l0 = left[i]!
    const r0 = right[i]!
    const l1 = left[i + 1]!
    const r1 = right[i + 1]!
    const ax = r0.x - l0.x
    const ay = r0.y - l0.y
    const az = r0.z - l0.z
    const bx = l1.x - l0.x
    const by = l1.y - l0.y
    const bz = l1.z - l0.z
    let nx = ay * bz - az * by
    let ny = az * bx - ax * bz
    let nz = ax * by - ay * bx
    const nl = Math.hypot(nx, ny, nz) || 1
    nx /= nl
    ny /= nl
    nz /= nl
    if (ny < 0) {
      nx = -nx
      ny = -ny
      nz = -nz
    }
    for (const v of [l0, r0, r1, l0, r1, l1]) {
      pos.push(v.x, v.y, v.z)
      nrm.push(nx, ny, nz)
      col.push(rgb[0], rgb[1], rgb[2])
    }
  }
}

function tierRgb(tier: 'main' | 'collector' | 'local'): Rgb {
  if (tier === 'main') return RGB_MAIN
  if (tier === 'collector') return RGB_COLL
  return RGB_LOCAL
}

function buildRoadMesh(
  graph: RoadGraph,
  heightAt: HeightFn,
  roads: RoadNetworkParams,
  roadLift = LIFT,
  flush = false,
  illustration = false,
) {
  const pos: number[] = []
  const nrm: number[] = []
  const col: number[] = []
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const step = illustration || flush ? SAMPLE_STEP_ILL : SAMPLE_STEP
  const passes = illustration || flush ? SMOOTH_PASSES_ILL : SMOOTH_PASSES
  const deg = new Map<number, number>()
  const widest = new Map<number, number>() // widest incident half-width per node
  for (const n of graph.nodes) deg.set(n.id, 0)
  for (const e of graph.edges) {
    deg.set(e.nodeA, (deg.get(e.nodeA) ?? 0) + 1)
    deg.set(e.nodeB, (deg.get(e.nodeB) ?? 0) + 1)
    const hw = edgeHalfWidth(e, roads)
    widest.set(e.nodeA, Math.max(widest.get(e.nodeA) ?? 0, hw))
    widest.set(e.nodeB, Math.max(widest.get(e.nodeB) ?? 0, hw))
  }
  for (const e of graph.edges) {
    const a = byId.get(e.nodeA)
    const b = byId.get(e.nodeB)
    if (!a || !b) continue
    const half = edgeHalfWidth(e, roads)
    const samples = sampleEdge(a, b, heightAt, roadLift, true, step, passes)
    // Illustration + Jump In (flush): one asphalt colour for every tier so crossings
    // read as continuous pavement instead of overlapping per-tier slabs.
    const rgb = illustration || flush ? RGB_ILL_ROAD : tierRgb(e.tier)
    pushRoadStrip(pos, nrm, col, samples, half, rgb)
    if (illustration) {
      // Curb line outside each side, pulled back from junctions so it never
      // cuts across the crossing road (that made the choppy white flecks).
      const len = Math.hypot(b.x - a.x, b.z - a.z)
      if (len > 1e-3) {
        const ux = (b.x - a.x) / len
        const uz = (b.z - a.z) / len
        const clear = (id: number) =>
          (deg.get(id) ?? 0) >= 3 ? (widest.get(id) ?? half) * 1.15 + ILL_CURB + 0.4 : 0
        const tA = clear(e.nodeA)
        const tB = clear(e.nodeB)
        if (len - tA - tB > 2) {
          const a2 = { ...a, x: a.x + ux * tA, z: a.z + uz * tA }
          const b2 = { ...b, x: b.x - ux * tB, z: b.z - uz * tB }
          const cs = sampleEdge(a2, b2, heightAt, roadLift, true, step, passes)
          pushBand(pos, nrm, col, cs, half, half + ILL_CURB, RGB_ILL_CURB, 0.02)
        }
      }
    }
  }
  // Corner fillets at junctions (degree ≥ 3)
  const r = Math.max(0, roads.cornerRadius)
  if (r > 0.05) {
    const segs = illustration ? 8 : 10
    for (const n of graph.nodes) {
      if ((deg.get(n.id) ?? 0) < 3) continue
      const y = heightAt(n.x, n.z) + roadLift + 0.01
      const rgb = illustration || flush ? RGB_ILL_ROAD : RGB_MAIN
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2
        const a1 = ((i + 1) / segs) * Math.PI * 2
        const p0 = { x: n.x, y, z: n.z }
        const p1 = { x: n.x + Math.cos(a0) * r, y, z: n.z + Math.sin(a0) * r }
        const p2 = { x: n.x + Math.cos(a1) * r, y, z: n.z + Math.sin(a1) * r }
        for (const v of [p0, p1, p2]) {
          pos.push(v.x, v.y, v.z)
          nrm.push(0, 1, 0)
          col.push(rgb[0], rgb[1], rgb[2])
        }
      }
    }
  }
  const geo = new BufferGeometry()
  if (pos.length === 0) return geo
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new Float32BufferAttribute(nrm, 3))
  geo.setAttribute('color', new Float32BufferAttribute(col, 3))
  geo.computeBoundingSphere()
  return geo
}

function buildSidewalkMesh(
  graph: RoadGraph,
  heightAt: HeightFn,
  roads: RoadNetworkParams,
  walkLift = WALK_LIFT,
  flush = false,
  illustration = false,
) {
  const pos: number[] = []
  const nrm: number[] = []
  const col: number[] = []
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const walk = Math.max(0, roads.sidewalkWidth)
  if (walk < 0.05) return new BufferGeometry()
  // Junction clearance: a sidewalk stops at the edge of the crossing road instead of
  // running across its pavement (at Jump In the walk sits 0.15 above the road, so the
  // overrun showed as staggered slabs lying across intersections).
  const deg = new Map<number, number>()
  const widest = new Map<number, number>()
  for (const e of graph.edges) {
    deg.set(e.nodeA, (deg.get(e.nodeA) ?? 0) + 1)
    deg.set(e.nodeB, (deg.get(e.nodeB) ?? 0) + 1)
    const hw = edgeHalfWidth(e, roads)
    widest.set(e.nodeA, Math.max(widest.get(e.nodeA) ?? 0, hw))
    widest.set(e.nodeB, Math.max(widest.get(e.nodeB) ?? 0, hw))
  }
  for (const e0 of graph.edges) {
    const a0 = byId.get(e0.nodeA)
    const b0 = byId.get(e0.nodeB)
    if (!a0 || !b0) continue
    const half = edgeHalfWidth(e0, roads)
    const len = Math.hypot(b0.x - a0.x, b0.z - a0.z)
    if (len < 1e-3) continue
    const ux = (b0.x - a0.x) / len
    const uz = (b0.z - a0.z) / len
    const clear = (id: number) => ((deg.get(id) ?? 0) >= 3 ? (widest.get(id) ?? half) + 0.02 : 0)
    const tA = clear(e0.nodeA)
    const tB = clear(e0.nodeB)
    if (len - tA - tB < 0.5) continue
    const a = { ...a0, x: a0.x + ux * tA, z: a0.z + uz * tA }
    const b = { ...b0, x: b0.x - ux * tB, z: b0.z - uz * tB }
    // Illustration: sample + smooth exactly like the road ribbon so the sidewalk
    // follows the same surface (raw terrain here poked through the road edge in
    // ragged teeth). Other views keep the original raw-terrain behaviour.
    const samples = illustration || flush
      ? sampleEdge(a, b, heightAt, walkLift, true, SAMPLE_STEP_ILL, SMOOTH_PASSES_ILL)
      : sampleEdge(a, b, heightAt, walkLift, !flush).map((s) => ({
          ...s,
          y: heightAt(s.x, s.z) + walkLift,
        }))
    pushBand(pos, nrm, col, samples, half, half + walk, RGB_WALK, 0)
  }
  const geo = new BufferGeometry()
  if (pos.length === 0) return geo
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new Float32BufferAttribute(nrm, 3))
  geo.setAttribute('color', new Float32BufferAttribute(col, 3))
  geo.computeBoundingSphere()
  return geo
}

function pushRingTris(
  pos: number[],
  nrm: number[],
  col: number[],
  quads: { x: number; y: number; z: number }[][],
  rgb: Rgb,
) {
  for (const q of quads) {
    const a = q[0]!
    const b = q[1]!
    const c = q[2]!
    const d = q[3]!
    for (const tri of [
      [a, b, c],
      [a, c, d],
    ] as const) {
      const [p0, p1, p2] = tri
      const ax = p1.x - p0.x
      const ay = p1.y - p0.y
      const az = p1.z - p0.z
      const bx = p2.x - p0.x
      const by = p2.y - p0.y
      const bz = p2.z - p0.z
      let nx = ay * bz - az * by
      let ny = az * bx - ax * bz
      let nz = ax * by - ay * bx
      const nl = Math.hypot(nx, ny, nz) || 1
      nx /= nl
      ny /= nl
      nz /= nl
      if (ny < 0) {
        nx = -nx
        ny = -ny
        nz = -nz
      }
      for (const v of [p0, p1, p2]) {
        pos.push(v.x, v.y, v.z)
        nrm.push(nx, ny, nz)
        col.push(rgb[0], rgb[1], rgb[2])
      }
    }
  }
}

function farmStripeRgb(x: number, z: number, illustration = false): Rgb {
  const band = Math.floor((x + z) / 3.2)
  const on = ((band % 2) + 2) % 2 === 0
  const base = illustration ? RGB_ILL_LAND.farm : RGB_LAND.farm
  if (on) return base
  return [base[0]! * 0.72, base[1]! * 0.78, base[2]! * 0.55]
}

function buildPlotMeshes(
  morph: ReturnType<typeof buildMorphology>,
  heightAt: HeightFn,
  view: DecayViewParams,
  landById?: ReadonlyMap<number, PlotLandUse>,
  fieldsById?: ReadonlyMap<number, PlotCityFields>,
) {
  const pos: number[] = []
  const nrm: number[] = []
  const col: number[] = []
  const linePos: number[] = []
  const overlay =
    view.cityFieldOverlay && view.cityFieldOverlay !== 'off'
      ? (view.cityFieldOverlay as CityFieldId)
      : null
  const ill = !!view.illustrationView
  const landRgb = ill ? RGB_ILL_LAND : RGB_LAND
  const plotRgb = ill ? RGB_ILL_PLOT : RGB_PLOT
  const openRgb = ill ? RGB_ILL_OPEN : RGB_OPEN
  const cornerRgb = ill ? RGB_ILL_CORNER : RGB_CORNER

  for (const plot of morph.plots) {
    const lu = landById?.get(plot.id)
    const isPark = lu?.use === 'park'
    const isFarm = lu?.use === 'farm'
    const isBackYard = lu?.use === 'backYard'
    const isOpen = plot.open && view.showOpenPlots
    const isCorner = plot.corner && view.showCornerPlots
    // Field overlay draws every plot; otherwise park/farm/back-yard always,
    // other plots follow showPlots flags.
    if (
      !overlay &&
      !isPark &&
      !isFarm &&
      !isBackYard &&
      !view.showPlots &&
      !isOpen &&
      !isCorner
    ) {
      continue
    }

    const quads = plotQuads(plot.ring, heightAt, PLOT_LIFT)
    if (overlay && fieldsById) {
      const row = fieldsById.get(plot.id)
      const t = row ? fieldValue(row, overlay) : 0
      pushRingTris(pos, nrm, col, quads, cityFieldRgb(t))
    } else if (isFarm) {
      for (const q of quads) {
        const cx = (q[0]!.x + q[1]!.x + q[2]!.x + q[3]!.x) * 0.25
        const cz = (q[0]!.z + q[1]!.z + q[2]!.z + q[3]!.z) * 0.25
        pushRingTris(pos, nrm, col, [q], farmStripeRgb(cx, cz, ill))
      }
    } else {
      let rgb = plotRgb
      if (lu) rgb = landRgb[lu.use]
      else if (isOpen) rgb = openRgb
      else if (isCorner) rgb = cornerRgb
      pushRingTris(pos, nrm, col, quads, rgb)
    }

    if (
      view.showBuildingLine &&
      plot.buildingLine.length >= 2 &&
      !isPark &&
      !isFarm &&
      !isBackYard
    ) {
      const ring = plot.buildingLine
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i]!
        const b = ring[(i + 1) % ring.length]!
        linePos.push(a.x, heightAt(a.x, a.z) + LINE_LIFT, a.z, b.x, heightAt(b.x, b.z) + LINE_LIFT, b.z)
      }
    }
  }

  const geo = new BufferGeometry()
  if (pos.length > 0) {
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
    geo.setAttribute('normal', new Float32BufferAttribute(nrm, 3))
    geo.setAttribute('color', new Float32BufferAttribute(col, 3))
    geo.computeBoundingSphere()
  }
  const lineGeo = new BufferGeometry()
  if (linePos.length > 0) {
    lineGeo.setAttribute('position', new Float32BufferAttribute(linePos, 3))
  }
  return { geo, lineGeo }
}

function appendLog(prev: string[], extra: string[]) {
  const next = [...prev, ...extra]
  return next.length > 600 ? next.slice(next.length - 600) : next
}

/** Screen-pixel threshold: smaller move = click, larger = camera drag. */
const CLICK_PX = 5
/** Node must be within this many screen pixels to count as a hit. */
const NODE_PICK_PX = 10
/** Road hit half-width in world units (Connect / Delete only). */
const EDGE_PICK_WORLD = 0.85

type PendingPick =
  | { kind: 'node'; id: number; x: number; y: number }
  | { kind: 'edge'; id: number; wx: number; wz: number; x: number; y: number }

function projectNode(
  camera: Camera,
  canvas: HTMLCanvasElement,
  x: number,
  y: number,
  z: number,
  out: Vector3,
): { sx: number; sy: number } | null {
  out.set(x, y, z).project(camera)
  if (!Number.isFinite(out.x) || !Number.isFinite(out.y)) return null
  if (out.z < -1 || out.z > 1) return null
  const rect = canvas.getBoundingClientRect()
  return {
    sx: (out.x * 0.5 + 0.5) * rect.width,
    sy: (-out.y * 0.5 + 0.5) * rect.height,
  }
}

/** Prefer the nearest node in screen space (few pixels), not a large world radius. */
function pickNodeScreen(
  graph: RoadGraph,
  camera: Camera,
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
  heightAt: HeightFn,
  maxPx: number,
  scratch: Vector3,
): number | null {
  const rect = canvas.getBoundingClientRect()
  const mx = clientX - rect.left
  const my = clientY - rect.top
  let best: { id: number; d: number } | null = null
  for (const n of graph.nodes) {
    const p = projectNode(camera, canvas, n.x, heightAt(n.x, n.z) + LIFT, n.z, scratch)
    if (!p) continue
    const d = Math.hypot(p.sx - mx, p.sy - my)
    if (d <= maxPx && (!best || d < best.d)) best = { id: n.id, d }
  }
  return best?.id ?? null
}

export function morphKeyOf(roads: RoadNetworkParams) {
  return [
    roads.mainWidth,
    roads.collectorWidth,
    roads.localWidth,
    roads.sidewalkWidth,
    roads.frontSetback,
    roads.sideSetback,
    roads.backSetback,
    roads.cornerRadius,
    roads.blockSize,
    roads.blockShape,
    roads.plotFrontage,
    roads.plotDepth,
    roads.backLanes ? 1 : 0,
    roads.openPlotShare,
    roads.mainEvery,
    roads.collectorEvery,
    roads.roadWidth,
    roads.plotCutter,
    roads.plotVariation,
    roads.plotFrontMul.housing,
    roads.plotFrontMul.commerce,
    roads.plotFrontMul.industry,
    roads.plotFrontMul.civic,
    roads.plotDepthMul.housing,
    roads.plotDepthMul.commerce,
    roads.plotDepthMul.industry,
    roads.plotDepthMul.civic,
  ].join('|')
}

export function mulTableFromRoads(roads: RoadNetworkParams): PlotMulTable {
  const t: PlotMulTable = { ...DEFAULT_PLOT_MUL }
  t.housing = {
    frontage: roads.plotFrontMul.housing,
    depth: roads.plotDepthMul.housing,
  }
  t.commerce = {
    frontage: roads.plotFrontMul.commerce,
    depth: roads.plotDepthMul.commerce,
  }
  t.industry = {
    frontage: roads.plotFrontMul.industry,
    depth: roads.plotDepthMul.industry,
  }
  t.civic = {
    frontage: roads.plotFrontMul.civic,
    depth: roads.plotDepthMul.civic,
  }
  return t
}

function recountLand(
  byId: Map<number, { plotId: number; use: LandUse; rule: string }>,
  plots?: { id: number; area: number }[],
) {
  const counts = {
    industry: 0,
    commerce: 0,
    housing: 0,
    civic: 0,
    park: 0,
    farm: 0,
    yard: 0,
    backYard: 0,
  }
  const areas = {
    industry: 0,
    commerce: 0,
    housing: 0,
    civic: 0,
    park: 0,
    farm: 0,
    yard: 0,
    backYard: 0,
  }
  if (plots && plots.length) {
    for (const p of plots) {
      const a = byId.get(p.id)
      if (!a) continue
      counts[a.use] += 1
      areas[a.use] += Math.max(0, p.area)
    }
  } else {
    for (const a of byId.values()) counts[a.use] += 1
  }
  return { counts, areas }
}

export function RoadNetwork({
  terrain,
  roads,
  view,
  resetToken,
  onLog,
  onCensus,
  onSelection,
  fields,
  fieldRevision,
  buildings,
  materiality,
  timelineT,
  absenceClock,
  tintMode = 'normal',
  onFieldsPainted,
  onBuildingHover,
  onAppendLog,
  onStageCensus,
  onWearStats,
  onAbandonedUnclaimed,
  onStageSeries,
  claims = [],
  claimEnabled = false,
  onClaim,
  shellClaims = [],
  claimMode = false,
  onShellClaimCommit,
  claimByRuleNonce = 0,
  onFormCensus,
  jumpIn = false,
  onExitJumpIn,
  onJumpFail,
  onAppendJumpLog,
  onJumpDebug,
  rowMeshRevision = 0,
  debugEnabled = false,
}: {
  terrain: TerrainParams
  roads: RoadNetworkParams
  view: DecayViewParams
  resetToken: number
  onLog: (lines: string[]) => void
  onCensus: (census: RoadCensus) => void
  onSelection?: (sel: DecaySelection) => void
  fields: FieldMaps
  fieldRevision: number
  buildings: BuildingParams
  materiality: MaterialityParams
  timelineT: number
  absenceClock: AbsenceClockParams
  tintMode?: LandUseViewMode
  onFieldsPainted: () => void
  onBuildingHover: (info: BuildingHoverInfo | null, sx: number, sy: number) => void
  onAppendLog: (lines: string[]) => void
  onStageCensus: (counts: StageCounts) => void
  onWearStats?: (stats: import('./timeline.ts').WearStats) => void
  onAbandonedUnclaimed?: (n: number) => void
  onStageSeries: (series: { t: number; counts: StageCounts }[]) => void
  claims?: PlayerClaim[]
  claimEnabled?: boolean
  onClaim?: (plotId: number) => void
  shellClaims?: import('./reuse.ts').ShellClaim[]
  claimMode?: boolean
  onShellClaimCommit?: (claim: import('./reuse.ts').ShellClaim) => void
  claimByRuleNonce?: number
  onFormCensus?: (census: BuildingFormCensus) => void
  jumpIn?: boolean
  onExitJumpIn?: () => void
  onJumpFail?: (reason: string) => void
  onAppendJumpLog?: (line: string) => void
  onJumpDebug?: (info: JumpDebugInfo) => void
  rowMeshRevision?: number
  /** When true, draw road-graph nodes + plot outlines (Debug mode). */
  debugEnabled?: boolean
}) {
  const heightAt = useMemo(() => makeHeightAt(terrain), [terrain])
  const [graph, setGraph] = useState<RoadGraph>(() => emptyGraph())
  const logRef = useRef<string[]>([])
  const morphCacheRef = useRef<MorphCache>(emptyMorphCache())
  const roadsRef = useRef(roads)
  roadsRef.current = roads
  const heightRef = useRef(heightAt)
  heightRef.current = heightAt
  const graphRef = useRef(graph)
  graphRef.current = graph
  const fieldsRef = useRef(fields)
  fieldsRef.current = fields
  const buildingsRef = useRef(buildings)
  buildingsRef.current = buildings
  const onCensusRef = useRef(onCensus)
  onCensusRef.current = onCensus
  const formCensusRef = useRef({
    housingRow: 0,
    housingWalkup: 0,
    housingTenement: 0,
    industryFactory: 0,
    industryWarehouse: 0,
    industryHeavy: 0,
    industryRail: 0,
  })
  const districtsRef = useRef<StreetDistrictInfo[]>([])
  const [largestBlockRing, setLargestBlockRing] = useState<{ x: number; z: number }[] | null>(null)
  const [fallbackMarkers, setFallbackMarkers] = useState<BlockFallbackMarker[]>([])

  const genKey = [
    resetToken,
    roads.spacing,
    roads.angleDeg,
    roads.diagonals ? 1 : 0,
    roads.diagonalSpacing,
    roads.slopeLimit,
    roads.halfExtent,
    roads.mainEvery,
    roads.collectorEvery,
    roads.variationSeed,
    roads.districtsStrength,
    roads.warp,
    roads.breaks,
    roads.centerDensity,
    roads.localWidth,
    roads.sidewalkWidth,
    roads.frontSetback,
    roads.sideSetback,
    roads.plotFrontage,
    roads.plotDepth,
    terrain.noiseId,
    terrain.frequency,
    terrain.amplitude,
    terrain.extras[terrain.noiseId],
  ].join('|')

  const morphKey = morphKeyOf(roads)

  const [hoverNode, setHoverNode] = useState<number | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [dragging, setDragging] = useState<number | null>(null)
  const dragMoved = useRef(false)
  const draggingRef = useRef<number | null>(null)
  const pendingRef = useRef<PendingPick | null>(null)
  const viewRef = useRef(view)
  viewRef.current = view
  const jumpInRef = useRef(jumpIn)
  jumpInRef.current = jumpIn
  const selectedRef = useRef(selected)
  selectedRef.current = selected
  const nodeMeshRef = useRef<InstancedMesh>(null)
  const dummy = useMemo(() => new Object3D(), [])
  const nodeColor = useMemo(() => new Color('#5A4A5A'), [])
  const { camera, gl } = useThree()
  const controls = useThree((s) => s.controls) as
    | { enabled?: boolean; enableRotate?: boolean; enablePan?: boolean; enableZoom?: boolean }
    | undefined
  const controlsRef = useRef(controls)
  controlsRef.current = controls
  const xzPlane = useMemo(() => new Plane(new Vector3(0, 1, 0), 0), [])
  const raycaster = useMemo(() => new Raycaster(), [])
  const ndc = useMemo(() => new Vector2(), [])
  const hit = useMemo(() => new Vector3(), [])
  const projScratch = useMemo(() => new Vector3(), [])

  const setControlsEnabled = (on: boolean) => {
    const c = controlsRef.current
    if (!c) return
    c.enabled = on && !jumpInRef.current
  }

  const publish = (lines: string[]) => {
    logRef.current = lines
    onLog(lines)
  }

  /** Census only — never rebuilds morphology or buildings (those live in useMemos / BuildingLayer). */
  const report = (
    g: RoadGraph,
    morph: ReturnType<typeof buildMorphology>,
    landCounts?: {
      industry: number
      commerce: number
      housing: number
      civic: number
      park: number
      farm: number
      yard: number
      backYard: number
    },
    landAreas?: {
      industry: number
      commerce: number
      housing: number
      civic: number
      park: number
      farm: number
      yard: number
      backYard: number
    },
  ) => {
    const form = formCensusRef.current
    const builtBuildings =
      form.housingRow +
      form.housingWalkup +
      form.housingTenement +
      form.industryFactory +
      form.industryWarehouse +
      form.industryHeavy +
      form.industryRail

    onCensusRef.current({
      nodes: g.nodes.length,
      roads: g.edges.length,
      plots: morph.stats.plots,
      blocks: morph.stats.blocks,
      junctions: morph.stats.junctions,
      deadEnds: morph.stats.deadEnds,
      cornerPlots: morph.stats.cornerPlots,
      openPlots: morph.stats.openPlots,
      avgPlotArea: morph.stats.avgPlotArea,
      roadShare: morph.stats.roadShare,
      sidewalkShare: morph.stats.sidewalkShare,
      plotShare: morph.stats.plotShare,
      plotCutter: morph.stats.activeCutter,
      failedPlots: morph.stats.failedPlots,
      blockFallbacks: morph.stats.blockFallbacks,
      cityCutterFallback: morph.stats.cityCutterFallback,
      cutterBanner: morph.stats.cutterBanner,
      // Parity columns reuse live morph stats — never rebuild the other cutter here.
      parityOldPlots: morph.stats.plots,
      parityNewPlots: morph.stats.plots,
      parityOldCorners: morph.stats.cornerPlots,
      parityNewCorners: morph.stats.cornerPlots,
      parityOldOpen: morph.stats.openPlots,
      parityNewOpen: morph.stats.openPlots,
      parityOldBuildings: builtBuildings,
      parityNewBuildings: builtBuildings,
      overlappingPlots: morph.stats.overlappingPlots,
      usableCoverPct: morph.stats.usableCoverPct,
      blockAreaMin: morph.stats.blockAreaMin,
      blockAreaAvg: morph.stats.blockAreaAvg,
      blockAreaMax: morph.stats.blockAreaMax,
      plotsPerBlock: morph.stats.plotsPerBlock,
      fallbackNot4: morph.stats.fallbackAudit.not_4_sided,
      fallbackThin: morph.stats.fallbackAudit.thin,
      fallbackSeam: morph.stats.fallbackAudit.seam,
      fallbackWarp: morph.stats.fallbackAudit.warp,
      builtBuildings,
      landIndustry: landCounts?.industry ?? 0,
      landCommerce: landCounts?.commerce ?? 0,
      landHousing: landCounts?.housing ?? 0,
      landCivic: landCounts?.civic ?? 0,
      landPark: landCounts?.park ?? 0,
      landFarm: landCounts?.farm ?? 0,
      landYard: landCounts?.yard ?? 0,
      landBackYard: landCounts?.backYard ?? 0,
      landAreaIndustry: landAreas?.industry ?? 0,
      landAreaCommerce: landAreas?.commerce ?? 0,
      landAreaHousing: landAreas?.housing ?? 0,
      landAreaCivic: landAreas?.civic ?? 0,
      landAreaPark: landAreas?.park ?? 0,
      landAreaFarm: landAreas?.farm ?? 0,
      landAreaYard: landAreas?.yard ?? 0,
      landAreaBackYard: landAreas?.backYard ?? 0,
      landAreaTotal:
        (landAreas?.industry ?? 0) +
        (landAreas?.commerce ?? 0) +
        (landAreas?.housing ?? 0) +
        (landAreas?.civic ?? 0) +
        (landAreas?.park ?? 0) +
        (landAreas?.farm ?? 0) +
        (landAreas?.yard ?? 0) +
        (landAreas?.backYard ?? 0),
      ...form,
    })

    recordPlotCutterDebug({
      cutter: morph.stats.activeCutter,
      plots: morph.stats.plots,
      buildings: builtBuildings,
      corners: morph.stats.cornerPlots,
      failedPlots: morph.stats.failedPlots,
    })
  }

  const handleFormCensus = (fc: BuildingFormCensus) => {
    formCensusRef.current = {
      housingRow: fc.housing.row,
      housingWalkup: fc.housing.walkup,
      housingTenement: fc.housing.tenement,
      industryFactory: fc.industry.factory,
      industryWarehouse: fc.industry.warehouse,
      industryHeavy: fc.industry.heavy,
      industryRail: fc.industry.rail,
    }
    onFormCensus?.(fc)
  }

  /** Queue log lines only — city build is the useMemo path (once per graph/morphKey). */
  const pendingMorphLogRef = useRef<{ extra: string[]; replaceLog: boolean } | null>(null)
  const queueMorphLog = (extra: string[] = [], replaceLog = false) => {
    pendingMorphLogRef.current = { extra, replaceLog }
  }

  const apply = (next: RoadGraph, extra: string[]) => {
    morphCacheRef.current = emptyMorphCache()
    clearDecayCityCache()
    queueMorphLog(extra, false)
    setGraph(next)
  }

  useEffect(() => {
    const cached = peekDecayGraphCache(genKey)
    if (cached) {
      districtsRef.current = cached.districts
      setLargestBlockRing(cached.largestMergedRing)
      queueMorphLog(cached.log, true)
      setGraph(cached.graph)
      setSelected(null)
      setDragging(null)
      onSelection?.({ draggingId: null, selectedId: null })
      console.info('[decay-build] graph cache hit', genKey.slice(0, 24))
      return
    }
    const built = timedRebuild('road graph', 'genKey / lattice', () =>
      buildGridGraph(roadsRef.current, heightRef.current),
    )
    const g = built.graph
    const log = built.log
    districtsRef.current = built.districts
    setLargestBlockRing(built.largestMergedRing)
    const r = roadsRef.current
    recordStreetVariationDebug({
      seed: r.variationSeed,
      districtsStrength: r.districtsStrength,
      warp: r.warp,
      breaks: r.breaks,
      districts: built.districts.map((d) => ({
        id: d.id,
        spacingFactor: d.spacingFactor,
        angleOffsetDeg: d.angleOffsetDeg,
        spacing: d.spacing,
        angleDeg: d.angleDeg,
      })),
    })
    morphCacheRef.current = emptyMorphCache()
    clearDecayCityCache()
    seedDecayGraphCache({
      genKey,
      graph: g,
      log,
      districts: built.districts,
      largestMergedRing: built.largestMergedRing,
    })
    queueMorphLog(log, true)
    setGraph(g)
    setSelected(null)
    setDragging(null)
    onSelection?.({ draggingId: null, selectedId: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [genKey])

  // Morphology-only param changes: useMemo([morphKey]) rebuilds once; queue log publish.
  useEffect(() => {
    if (graph.nodes.length === 0) return
    queueMorphLog([], false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [morphKey])

  // Camera stays on unless Jump In or a node is actively being dragged.
  useEffect(() => {
    setControlsEnabled(!jumpIn && dragging == null)
    return () => setControlsEnabled(!jumpInRef.current)
  }, [dragging, jumpIn])

  const morphLandKey = `${genKey}|${morphKey}|${graph.nodes.length}|${graph.edges.length}`

  const morphRaw = useMemo(() => {
    const morphHit = peekDecayMorphLandCache(morphLandKey)
    if (morphHit && graph.nodes.length > 0) {
      console.info('[decay-build] morph cache hit', morphLandKey.slice(0, 32))
      morphCacheRef.current = morphHit.morph.cache
      return morphHit.morph
    }
    const t0 = performance.now()
    const result = buildMorphology(graph, roads, heightAt, morphCacheRef.current)
    morphCacheRef.current = result.cache
    console.info(
      '[decay-build] morphology',
      Math.round(performance.now() - t0) + 'ms',
      'plots',
      result.plots.length,
    )
    return result
  }, [graph, roads, heightAt, morphKey, morphLandKey])

  const landUse0 = useMemo(() => {
    const morphHit = peekDecayMorphLandCache(morphLandKey)
    if (morphHit) {
      return morphHit.land0
    }
    const t0 = performance.now()
    const land = assignLandUse(morphRaw.plots, graph, roads, undefined, {
      seed: roads.variationSeed,
      centerStrength: view.centerStrength ?? 0.55,
      districtSize: view.districtSize ?? 0.5,
      weights: {
        housing: view.weightHousing ?? 1,
        industry: view.weightIndustry ?? 1,
        commerce: view.weightCommerce ?? 1,
        park: view.weightPark ?? 1,
        farm: view.weightFarm ?? 1,
        civic: view.weightCivic ?? 1,
        yard: view.weightYard ?? 1,
      },
    })
    console.info(
      '[decay-build] landUse',
      Math.round(performance.now() - t0) + 'ms',
      'plots',
      morphRaw.plots.length,
    )
    if (graph.nodes.length > 0) {
      seedDecayMorphLandCache({ key: morphLandKey, morph: morphRaw, land0: land })
    }
    return land
  }, [
    morphRaw,
    morphRaw.plots,
    graph,
    roads.halfExtent,
    roads.openPlotShare,
    roads.variationSeed,
    view.centerStrength,
    view.districtSize,
    view.weightHousing,
    view.weightIndustry,
    view.weightCommerce,
    view.weightPark,
    view.weightFarm,
    view.weightCivic,
    view.weightYard,
    morphKey,
    morphLandKey,
  ])

  const landUse = useMemo(() => {
    const varied = applyPlotVariation(
      morphRaw.plots,
      landUse0.byId,
      roads,
      mulTableFromRoads(roads),
    )
    const recounted = recountLand(varied.landById, varied.plots)
    return {
      ...landUse0,
      byId: varied.landById,
      counts: recounted.counts,
      areas: recounted.areas,
      plots: varied.plots,
      varLog: varied.log,
      audit: landUse0.audit,
    }
  }, [morphRaw.plots, landUse0, roads, morphKey])

  const morph = useMemo(() => {
    return {
      ...morphRaw,
      plots: landUse.plots ?? morphRaw.plots,
      stats: {
        ...morphRaw.stats,
        plots: (landUse.plots ?? morphRaw.plots).length,
      },
    }
  }, [morphRaw, landUse])

  /** Stage A fields — cached; does not change land use or buildings. */
  const cityFields: CityFieldsResult = useMemo(() => {
    return getCityFields(morph.plots, graph, {
      seed: roads.variationSeed,
      halfExtent: roads.halfExtent,
      centerStrength: view.centerStrength ?? defaultCityFieldParams.centerStrength,
      districtSize: view.districtSize ?? defaultCityFieldParams.districtSize,
      mainNear: defaultCityFieldParams.mainNear,
      collectorNear: defaultCityFieldParams.collectorNear,
      localNear: defaultCityFieldParams.localNear,
    })
  }, [
    morph.plots,
    graph,
    roads.variationSeed,
    roads.halfExtent,
    view.centerStrength,
    view.districtSize,
    morphKey,
  ])

  useEffect(() => {
    ;(
      window as unknown as { __decayCityFields?: CityFieldsResult }
    ).__decayCityFields = cityFields
    recordCityFieldDebug({
      centrality: cityFields.stats.centrality,
      roadAccess: cityFields.stats.roadAccess,
      flatness: cityFields.stats.flatness,
      districtNoise: cityFields.stats.districtNoise,
      inRange: cityFields.inRange,
      plotCount: cityFields.list.length,
      seed: roads.variationSeed,
    })
    return () => {
      delete (window as unknown as { __decayCityFields?: unknown }).__decayCityFields
    }
  }, [cityFields, roads.variationSeed])

  // Legacy assign + cluster compare only while Debug is on (avoid a second full land-use pass on enter).
  const landUseLegacy = useMemo(() => {
    if (!isDebugRuntimeEnabled()) return null
    return assignLandUseLegacy(morphRaw.plots, graph, roads)
  }, [morphRaw.plots, graph, roads.halfExtent, roads.openPlotShare, morphKey])

  useEffect(() => {
    if (!isDebugRuntimeEnabled()) {
      delete (window as unknown as { __decayLandUse?: unknown }).__decayLandUse
      return
    }
    const clusterAfter = clusterConnectedGroups(morph.plots, landUse.byId)
    const clusterBefore = landUseLegacy
      ? clusterConnectedGroups(morphRaw.plots, landUseLegacy.byId)
      : null
    const targetShares = {
      park: 0.07,
      farm: 0.07,
      industry: 0.12,
      commerce: 0.1,
      yard: 0.015,
      civic: 0.025,
      housing: 0.575,
      backYard: 0.02,
    }
    const totalArea = Object.values(landUse.areas).reduce((s, v) => s + v, 0)
    const totalCount = Object.values(landUse.counts).reduce((s, v) => s + v, 0)
    const areaPct: Record<string, number> = {}
    const countPct: Record<string, number> = {}
    const deltaPct: Record<string, number> = {}
    for (const [k, v] of Object.entries(landUse.areas)) {
      const pct = totalArea > 0 ? (100 * v) / totalArea : 0
      areaPct[k] = pct
      const t = (targetShares as Record<string, number>)[k]
      deltaPct[k] = t != null ? pct - 100 * t : 0
    }
    for (const [k, v] of Object.entries(landUse.counts)) {
      countPct[k] = totalCount > 0 ? (100 * v) / totalCount : 0
    }
    ;(
      window as unknown as {
        __decayLandUse?: unknown
      }
    ).__decayLandUse = {
      byId: landUse.byId,
      counts: landUse.counts,
      areas: landUse.areas,
      areaPct,
      countPct,
      deltaPct,
      summary: landUse.summary,
      audit: landUse.audit,
      legacy: landUseLegacy
        ? {
            counts: landUseLegacy.counts,
            summary: landUseLegacy.summary,
          }
        : null,
      clusterAfter,
      clusterBefore,
    }
    return () => {
      delete (window as unknown as { __decayLandUse?: unknown }).__decayLandUse
    }
  }, [landUse, landUseLegacy, morph.plots, morphRaw.plots])

  // Publish morph log + light census once per city build (no second morphology/buildings pass).
  useEffect(() => {
    if (graph.nodes.length === 0) return
    const pending = pendingMorphLogRef.current
    pendingMorphLogRef.current = null
    if (pending) {
      const districtLines: string[] = []
      const dists = districtsRef.current
      if (dists.length && pending.replaceLog) {
        const plotsByDistrict = new Array(dists.length).fill(0) as number[]
        for (const p of morph.plots) {
          if (p.open || p.ring.length < 3) continue
          let cx = 0
          let cz = 0
          for (const q of p.ring) {
            cx += q.x
            cz += q.z
          }
          cx /= p.ring.length
          cz /= p.ring.length
          const di = nearestDistrict(cx, cz, dists)
          plotsByDistrict[di] = (plotsByDistrict[di] ?? 0) + 1
        }
        const empty = plotsByDistrict
          .map((n, i) => (n === 0 ? i : -1))
          .filter((i) => i >= 0)
        districtLines.push(
          empty.length
            ? `[district] no buildable plots in: ${empty.map((i) => `d${i}`).join(', ')}`
            : `[district] buildable plots in all ${dists.length} districts`,
        )
      }
      const morphLines = [
        ...pending.extra,
        ...morphRaw.log,
        ...(landUse.varLog ?? []),
        ...districtLines,
        landUse.summary,
      ]
      if (pending.replaceLog) publish(morphLines)
      else {
        publish(
          appendLog(
            logRef.current.filter((l) => !l.startsWith('[land]') && !l.startsWith('[plot-var]')),
            morphLines,
          ),
        )
      }
    }
    setFallbackMarkers(morphRaw.stats.fallbackAudit.markers)
    const obb = getLastObbSample()
    ;(
      window as unknown as {
        __decayFallbackAudit?: unknown
        __decayObbSample?: unknown
        __decaySetPackerObb?: (on: boolean) => void
      }
    ).__decayFallbackAudit = morphRaw.stats.fallbackAudit
    ;(
      window as unknown as {
        __decayFallbackAudit?: unknown
        __decayObbSample?: unknown
        __decaySetPackerObb?: (on: boolean) => void
      }
    ).__decayObbSample = obb
    ;(
      window as unknown as {
        __decayFallbackAudit?: unknown
        __decayObbSample?: unknown
        __decaySetPackerObb?: (on: boolean) => void
      }
    ).__decaySetPackerObb = (on: boolean) => {
      setNewPackerObb(on)
      morphCacheRef.current = emptyMorphCache()
      queueMorphLog([], false)
      setGraph((g) => ({ ...g }))
    }
    report(graph, morph, landUse.counts, landUse.areas)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landUse.summary, graph, morph])

  const surfaceRoadLift = jumpIn ? JUMP_ROAD_LIFT : ORBIT_ROAD_LIFT
  const surfaceWalkLift = jumpIn ? JUMP_WALK_LIFT : ORBIT_WALK_LIFT

  const illustration = !!view.illustrationView && !jumpIn
  const roadGeo = useMemo(
    () =>
      buildRoadMesh(
        graph,
        heightAt,
        roads,
        surfaceRoadLift,
        jumpIn,
        illustration,
      ),
    [
      graph,
      heightAt,
      roads.mainWidth,
      roads.collectorWidth,
      roads.localWidth,
      roads.cornerRadius,
      surfaceRoadLift,
      jumpIn,
      illustration,
    ],
  )
  const walkGeo = useMemo(
    () => buildSidewalkMesh(graph, heightAt, roads, surfaceWalkLift, jumpIn, illustration),
    [
      graph,
      heightAt,
      roads.mainWidth,
      roads.collectorWidth,
      roads.localWidth,
      roads.sidewalkWidth,
      surfaceWalkLift,
      jumpIn,
      illustration,
    ],
  )
  const plotBuilt = useMemo(
    () =>
      buildPlotMeshes(
        morph,
        heightAt,
        view,
        landUse.byId,
        cityFields.byId,
      ),
    [
      morph,
      heightAt,
      view.showPlots,
      view.showCornerPlots,
      view.showOpenPlots,
      view.showBuildingLine,
      view.cityFieldOverlay,
      view.illustrationView,
      landUse.byId,
      cityFields.byId,
    ],
  )

  const largestBlockOutline = useMemo(() => {
    const ring = largestBlockRing
    if (!ring || ring.length < 3) return null
    const pos: number[] = []
    for (const p of ring) {
      pos.push(p.x, heightAt(p.x, p.z) + surfaceRoadLift + 0.35, p.z)
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
    return geo
  }, [largestBlockRing, heightAt, surfaceRoadLift])

  const FALLBACK_COLORS: Record<BlockFallbackMarker['reason'], string> = {
    not_4_sided: '#ff4d6d',
    thin: '#3ecfcf',
    seam: '#ff9f1c',
    warp: '#b8f200',
  }

  const fallbackOutlines = useMemo(() => {
    return fallbackMarkers
      .map((m, i) => {
        if (m.ring.length < 3) return null
        const pos: number[] = []
        for (const p of m.ring) {
          pos.push(p.x, heightAt(p.x, p.z) + surfaceRoadLift + 0.42, p.z)
        }
        // Close the loop for LineLoop.
        const p0 = m.ring[0]!
        pos.push(p0.x, heightAt(p0.x, p0.z) + surfaceRoadLift + 0.42, p0.z)
        const geo = new BufferGeometry()
        geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
        return { key: `${m.reason}-${i}`, geo, color: FALLBACK_COLORS[m.reason] }
      })
      .filter(Boolean) as { key: string; geo: BufferGeometry; color: string }[]
  }, [fallbackMarkers, heightAt, surfaceRoadLift])

  const claimById = useMemo(() => {
    const m = new Map<number, PlayerClaim>()
    for (const c of claims) m.set(c.plotId, c)
    return m
  }, [claims])

  /** Shared building list for Jump In collision — only when Jump In is on (BuildingLayer owns orbit). */
  const jumpInstances = useMemo(() => {
    if (!jumpIn) return []
    const seed = buildBuildings(
      morph.plots,
      fields,
      heightAt,
      buildings,
      landUse.byId,
      roads.halfExtent,
      graph,
      roads.variationSeed,
      {
        cityFieldsById: cityFields.byId,
        heightRange: view.heightRange ?? 0.55,
        towerCount: view.towerCount ?? 4,
      },
    ).instances
    const claimed = buildClaimedBuildings(morph.plots, fields, heightAt, buildings, claimById)
    return claimed.length === 0 ? seed : [...seed, ...claimed]
  }, [
    jumpIn,
    morph.plots,
    fields,
    fieldRevision,
    heightAt,
    buildings,
    buildings.placementVariation,
    landUse.byId,
    roads.halfExtent,
    roads.variationSeed,
    graph,
    claimById,
    cityFields.byId,
    view.heightRange,
    view.towerCount,
  ])

  /** Spawn-centered window on enter; followOrigin updates as the player walks. */
  const spawnOrigin = useMemo(() => {
    if (!jumpIn) return { x: 0, z: 0 }
    try {
      const spawn = findJumpInSpawn(graph, roads, heightAt)
      return { x: spawn?.x ?? 0, z: spawn?.z ?? 0 }
    } catch {
      return { x: 0, z: 0 }
    }
  }, [jumpIn, graph, roads, heightAt])

  const [followOrigin, setFollowOrigin] = useState<{ x: number; z: number } | null>(null)
  useEffect(() => {
    if (!jumpIn) setFollowOrigin(null)
  }, [jumpIn])

  const jumpWindow = followOrigin ?? spawnOrigin
  const jumpWindowRef = useRef(jumpWindow)
  jumpWindowRef.current = jumpWindow

  const walkMap = useMemo(() => {
    if (!jumpIn) return null
    return timedRebuild(
      'walkable map',
      'Jump in window',
      () =>
        buildWalkableMap(
          graph,
          roads,
          morph.plots,
          landUse.byId,
          jumpInstances,
          heightAt,
          0.5,
          {
            originX: jumpWindow.x,
            originZ: jumpWindow.z,
            windowHalf: JUMP_WALK_WINDOW_HALF,
          },
        ),
      (map, buildMs) => {
        if (!map) return
        recordWalkMapDebug({
          cells: map.n * map.n,
          n: map.n,
          halfExtent: map.halfExtent,
          buildMs,
          at: performance.now(),
        })
      },
    )
  }, [
    jumpIn,
    jumpWindow.x,
    jumpWindow.z,
    graph,
    roads,
    morph.plots,
    landUse.byId,
    jumpInstances,
    heightAt,
  ])

  const solidGrid = useMemo(() => {
    if (!jumpIn) return null
    return timedRebuild('jump solids', 'Jump in window', () =>
      buildSolidGrid(jumpInstances, roads.halfExtent, 1.0, {
        originX: jumpWindow.x,
        originZ: jumpWindow.z,
        windowHalf: JUMP_WALK_WINDOW_HALF,
      }),
    )
  }, [jumpIn, jumpWindow.x, jumpWindow.z, jumpInstances, roads.halfExtent])

  const walkMapLogged = useRef(false)
  useEffect(() => {
    if (!jumpIn) {
      walkMapLogged.current = false
      return
    }
    if (!walkMap || !solidGrid) return
    if (walkMapLogged.current) return
    walkMapLogged.current = true
    onAppendJumpLog?.(walkMap.rule)
    onAppendJumpLog?.(solidGrid.rule)
    onAppendJumpLog?.(
      `[jump] overlays hidden · roads/walks flush (curb ${JUMP_WALK_LIFT - JUMP_ROAD_LIFT})`,
    )
  }, [jumpIn, walkMap, solidGrid, onAppendJumpLog])

  const onWindowFollow = (x: number, z: number) => {
    const cur = jumpWindowRef.current
    if (Math.abs(x - cur.x) < 0.5 && Math.abs(z - cur.z) < 0.5) return
    setFollowOrigin({ x, z })
  }

  const handleJumpFail = (reason: string) => {
    console.error('[jump] Jump In failed:', reason)
    onJumpFail?.(reason)
  }

  /** Jump In / Illustration: hide debug overlays unless Debug mode is on. */
  const drawView = useMemo(() => {
    if (jumpIn) {
      return {
        ...view,
        showPlots: false,
        showCornerPlots: false,
        showOpenPlots: false,
        showBuildingLine: false,
        showNodes: false,
      }
    }
    if (debugEnabled) {
      // Debug ON: thin plot outlines + node markers (road edges via DebugGraphOverlay).
      return {
        ...view,
        showBuildingLine: true,
        showNodes: true,
      }
    }
    // Debug OFF: keep illustration / 3D free of graph overlays.
    return {
      ...view,
      showBuildingLine: false,
      showNodes: false,
    }
  }, [view, jumpIn, debugEnabled])

  useEffect(() => {
    onSelection?.({ draggingId: dragging, selectedId: selected })
  }, [dragging, selected, onSelection])

  useEffect(() => () => roadGeo.dispose(), [roadGeo])
  useEffect(() => () => walkGeo.dispose(), [walkGeo])
  useEffect(
    () => () => {
      plotBuilt.geo.dispose()
      plotBuilt.lineGeo.dispose()
    },
    [plotBuilt],
  )

  useLayoutEffect(() => {
    const mesh = nodeMeshRef.current
    if (!mesh) return
    const nodes = graph.nodes
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i]!
      dummy.position.set(n.x, heightAt(n.x, n.z) + LIFT + 0.08, n.z)
      dummy.scale.setScalar(1)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
    mesh.count = nodes.length
  }, [graph, heightAt, dummy])

  const clickNode = (id: number) => {
    const tool = viewRef.current.editTool
    if (tool === 'delete') {
      const result = deleteNode(graphRef.current, id)
      if (result) apply(result.graph, result.log)
      setSelected(null)
      return
    }
    if (tool === 'connect') {
      const cur = selectedRef.current
      if (cur == null) setSelected(id)
      else if (cur === id) setSelected(null)
      else {
        const result = connectNodes(
          graphRef.current,
          cur,
          id,
          heightRef.current,
          roadsRef.current.slopeLimit,
        )
        if (result) apply(result.graph, result.log)
        setSelected(null)
      }
      return
    }
    // Edit: click selects (drag of a selected node moves it — see pointer handlers).
    setSelected(id)
  }

  const clickEdge = (edgeId: number, x: number, z: number) => {
    const tool = viewRef.current.editTool
    if (tool === 'delete') {
      const result = deleteEdge(graphRef.current, edgeId)
      if (result) apply(result.graph, result.log)
      return
    }
    if (tool === 'connect') return
    // Edit: click on road inserts a node (only on confirmed click, not drag).
    const hitPt = closestPointOnEdge(graphRef.current, edgeId, x, z)
    if (!hitPt) return
    const result = insertNodeOnEdge(
      graphRef.current,
      edgeId,
      hitPt.x,
      hitPt.z,
      heightRef.current,
      roadsRef.current.slopeLimit,
    )
    if (result) apply(result.graph, result.log)
  }

  const beginNodeDrag = (id: number) => {
    draggingRef.current = id
    dragMoved.current = false
    setDragging(id)
    setControlsEnabled(false)
  }

  const endNodeDrag = () => {
    const id = draggingRef.current
    if (id != null && dragMoved.current) {
      const n = getNode(graphRef.current, id)
      const extra = n ? [`[node] moved n${n.id} to ${n.x.toFixed(1)}, ${n.z.toFixed(1)}`] : []
      morphCacheRef.current = emptyMorphCache()
      clearDecayCityCache()
      queueMorphLog(extra, false)
      setGraph({ ...graphRef.current })
    }
    draggingRef.current = null
    dragMoved.current = false
    setDragging(null)
    setControlsEnabled(true)
    onSelection?.({ draggingId: null, selectedId: selectedRef.current })
  }

  useEffect(() => {
    const el = gl.domElement
    let moveTicks = 0

    const groundHit = (clientX: number, clientY: number) => {
      const rect = el.getBoundingClientRect()
      ndc.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      )
      raycaster.setFromCamera(ndc, camera)
      if (!raycaster.ray.intersectPlane(xzPlane, hit)) return null
      return { x: hit.x, z: hit.z }
    }

    const onDown = (ev: PointerEvent) => {
      if (ev.button !== 0) return
      if (jumpInRef.current || !viewRef.current.editingEnabled) {
        pendingRef.current = null
        return
      }
      // Already dragging a node — ignore.
      if (draggingRef.current != null) return

      const tool = viewRef.current.editTool
      const nodeId = pickNodeScreen(
        graphRef.current,
        camera,
        el,
        ev.clientX,
        ev.clientY,
        heightRef.current,
        NODE_PICK_PX,
        projScratch,
      )

      // Edit: press on already-selected node → steal so orbit doesn't start;
      // move past threshold = node drag, release without move = click.
      if (tool === 'edit' && nodeId != null && selectedRef.current === nodeId) {
        pendingRef.current = { kind: 'node', id: nodeId, x: ev.clientX, y: ev.clientY }
        ev.stopImmediatePropagation()
        return
      }

      // Tight node pick — do not stopPropagation (camera still gets the event).
      // Click confirmed on pointerup if movement stays under CLICK_PX.
      if (nodeId != null) {
        pendingRef.current = { kind: 'node', id: nodeId, x: ev.clientX, y: ev.clientY }
        return
      }

      // Connect is nodes-only.
      if (tool === 'connect') {
        pendingRef.current = null
        return
      }

      // Edit insert / Delete road: pending edge click only (no capture).
      const g = groundHit(ev.clientX, ev.clientY)
      if (!g) {
        pendingRef.current = null
        return
      }
      const edgePick = pickNearest(graphRef.current, g.x, g.z, 0, EDGE_PICK_WORLD)
      if (edgePick?.kind === 'edge' && (tool === 'edit' || tool === 'delete')) {
        pendingRef.current = {
          kind: 'edge',
          id: edgePick.id,
          wx: edgePick.x,
          wz: edgePick.z,
          x: ev.clientX,
          y: ev.clientY,
        }
        return
      }
      pendingRef.current = null
    }

    const onMove = (ev: PointerEvent) => {
      // Active node drag → move the node.
      const dragId = draggingRef.current
      if (dragId != null) {
        const g = groundHit(ev.clientX, ev.clientY)
        if (!g) return
        dragMoved.current = true
        const { graph: next } = moveNode(graphRef.current, dragId, g.x, g.z)
        graphRef.current = next
        setGraph(next)
        // Defer morph rebuild to drag end — never rebuild the city every pointer move.
        moveTicks += 1
        return
      }

      const pending = pendingRef.current
      if (pending) {
        const dist = Math.hypot(ev.clientX - pending.x, ev.clientY - pending.y)
        if (dist > CLICK_PX) {
          // Past click threshold.
          if (
            pending.kind === 'node' &&
            viewRef.current.editTool === 'edit' &&
            selectedRef.current === pending.id
          ) {
            // Selected node drag → take over from camera.
            ev.stopImmediatePropagation()
            beginNodeDrag(pending.id)
            pendingRef.current = null
            const g = groundHit(ev.clientX, ev.clientY)
            if (g) {
              dragMoved.current = true
              const { graph: next } = moveNode(graphRef.current, pending.id, g.x, g.z)
              graphRef.current = next
              setGraph(next)
            }
            return
          }
          // Otherwise it's a camera drag — drop the pending edit.
          pendingRef.current = null
        }
      }

      // Hover highlight only (does not capture).
      if (jumpInRef.current || !viewRef.current.editingEnabled) {
        setHoverNode(null)
        return
      }
      const hover = pickNodeScreen(
        graphRef.current,
        camera,
        el,
        ev.clientX,
        ev.clientY,
        heightRef.current,
        NODE_PICK_PX,
        projScratch,
      )
      setHoverNode(hover)
    }

    const onUp = (ev: PointerEvent) => {
      if (draggingRef.current != null) {
        endNodeDrag()
        pendingRef.current = null
        return
      }
      const pending = pendingRef.current
      pendingRef.current = null
      if (!pending || jumpInRef.current || !viewRef.current.editingEnabled) return
      if (ev.button !== 0) return
      const dist = Math.hypot(ev.clientX - pending.x, ev.clientY - pending.y)
      if (dist > CLICK_PX) return // was a camera drag
      if (pending.kind === 'node') {
        setHoverNode(pending.id)
        clickNode(pending.id)
      } else {
        clickEdge(pending.id, pending.wx, pending.wz)
      }
    }

    const onCancel = () => {
      if (draggingRef.current != null) endNodeDrag()
      pendingRef.current = null
      setControlsEnabled(true)
    }

    // Bubble phase — do NOT capture. OrbitControls sees the event first / alongside.
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('blur', onCancel)
    return () => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      window.removeEventListener('blur', onCancel)
      setControlsEnabled(true)
    }
  }, [camera, gl, hit, ndc, raycaster, xzPlane, projScratch])

  return (
    <group>
      <BuildingLayer
        plots={morph.plots}
        heightAt={heightAt}
        fields={fields}
        fieldRevision={fieldRevision}
        buildings={jumpIn ? { ...buildings, heatmap: false } : buildings}
        materiality={materiality}
        halfExtent={roads.halfExtent}
        view={drawView}
        timelineT={timelineT}
        absenceClock={absenceClock}
        tintMode={tintMode}
        onFieldsPainted={onFieldsPainted}
        onHover={onBuildingHover}
        onAppendLog={onAppendLog}
        onStageCensus={onStageCensus}
        onWearStats={onWearStats}
        onAbandonedUnclaimed={onAbandonedUnclaimed}
        onStageSeries={onStageSeries}
        claims={claims}
        claimEnabled={claimEnabled}
        onClaim={onClaim}
        shellClaims={shellClaims}
        claimMode={claimMode}
        onShellClaimCommit={onShellClaimCommit}
        claimByRuleNonce={claimByRuleNonce}
        landUseById={landUse.byId}
        graph={graph}
        onFormCensus={handleFormCensus}
        rowMeshRevision={rowMeshRevision}
        variationSeed={roads.variationSeed}
        plotFrontage={roads.plotFrontage}
        cityFieldsById={cityFields.byId}
      />
      {drawView.showPlots ||
      drawView.showCornerPlots ||
      drawView.showOpenPlots ||
      (drawView.cityFieldOverlay && drawView.cityFieldOverlay !== 'off') ? (
        plotBuilt.geo.attributes.position ? (
          <mesh
            geometry={plotBuilt.geo}
            frustumCulled={false}
            renderOrder={1}
            raycast={() => null}
          >
            <meshStandardMaterial
              vertexColors
              side={DoubleSide}
              roughness={0.98}
              metalness={0}
              transparent
              opacity={
                drawView.cityFieldOverlay && drawView.cityFieldOverlay !== 'off'
                  ? 0.88
                  : 0.62
              }
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-1}
              polygonOffsetUnits={-1}
            />
          </mesh>
        ) : null
      ) : null}
      {drawView.showSidewalks && walkGeo.attributes.position ? (
        <mesh
          geometry={walkGeo}
          frustumCulled={false}
          renderOrder={2}
          raycast={() => null}
          receiveShadow={illustration}
          castShadow={false}
        >
          <meshStandardMaterial
            vertexColors
            side={DoubleSide}
            roughness={0.92}
            metalness={0}
            polygonOffset
            polygonOffsetFactor={-2}
            polygonOffsetUnits={-2}
          />
        </mesh>
      ) : null}
      {drawView.showRoads ? (
        <mesh
          geometry={roadGeo}
          frustumCulled={false}
          renderOrder={3}
          raycast={() => null}
          receiveShadow={illustration}
          castShadow={false}
        >
          {illustration ? (
            // Standard so soft shadows tint teal roads toward dark teal (not black).
            <meshStandardMaterial
              vertexColors
              side={DoubleSide}
              roughness={1}
              metalness={0}
              emissive="#4A6670"
              emissiveIntensity={0.12}
              polygonOffset
              polygonOffsetFactor={-3}
              polygonOffsetUnits={-3}
            />
          ) : (
            <meshStandardMaterial
              vertexColors
              side={DoubleSide}
              roughness={jumpIn ? 0.82 : 0.88}
              metalness={0}
              emissive={jumpIn ? '#7A6A7A' : '#4A6670'}
              emissiveIntensity={jumpIn ? 0.5 : 0.32}
              polygonOffset
              polygonOffsetFactor={-3}
              polygonOffsetUnits={-3}
            />
          )}
        </mesh>
      ) : null}
      {drawView.showBuildingLine && plotBuilt.lineGeo.attributes.position ? (
        <lineSegments geometry={plotBuilt.lineGeo} frustumCulled={false} renderOrder={4} raycast={() => null}>
          <lineBasicMaterial
            color={debugEnabled ? '#F5E6C8' : DECAY_MORPH.buildingLine}
            transparent
            opacity={debugEnabled ? 0.9 : 0.85}
          />
        </lineSegments>
      ) : null}
      {debugEnabled && !jumpIn ? (
        <DebugGraphOverlay graph={graph} heightAt={heightAt} />
      ) : null}
      {!illustration && largestBlockOutline ? (
        <lineLoop geometry={largestBlockOutline} frustumCulled={false} renderOrder={7} raycast={() => null}>
          <lineBasicMaterial color="#e8c36a" linewidth={2} />
        </lineLoop>
      ) : null}
      {!illustration
        ? fallbackOutlines.map((o) => (
            <lineLoop key={o.key} geometry={o.geo} frustumCulled={false} renderOrder={8} raycast={() => null}>
              <lineBasicMaterial color={o.color} linewidth={2} />
            </lineLoop>
          ))
        : null}
      {drawView.showNodes && graph.nodes.length > 0 ? (
        <instancedMesh
          ref={nodeMeshRef}
          key={graph.nodes.length}
          args={[undefined, undefined, Math.max(1, graph.nodes.length)]}
          frustumCulled={false}
          renderOrder={5}
          raycast={() => null}
        >
          <cylinderGeometry args={[0.48, 0.48, 0.2, 8]} />
          <meshStandardMaterial color={nodeColor} roughness={0.7} metalness={0.05} />
        </instancedMesh>
      ) : null}
      {(() => {
        if (jumpIn) return null
        const id = dragging ?? selected ?? hoverNode
        const n = id != null ? getNode(graph, id) : null
        if (!n) return null
        return (
          <mesh
            position={[n.x, heightAt(n.x, n.z) + LIFT + 0.14, n.z]}
            rotation={[-Math.PI / 2, 0, 0]}
            renderOrder={6}
            raycast={() => null}
          >
            <ringGeometry args={[0.9, 1.15, 24]} />
            <meshBasicMaterial color="#e10600" transparent opacity={0.9} side={DoubleSide} />
          </mesh>
        )
      })()}
      <JumpInErrorBoundary enabled={jumpIn} onFail={handleJumpFail}>
        <DecayFirstPerson
          enabled={jumpIn}
          graph={graph}
          roads={roads}
          heightAt={heightAt}
          walkMap={walkMap}
          solidGrid={solidGrid}
          onExit={() => onExitJumpIn?.()}
          onFail={handleJumpFail}
          onWindowFollow={onWindowFollow}
          onSpawnLog={onAppendJumpLog}
          onDebug={onJumpDebug}
        />
      </JumpInErrorBoundary>
    </group>
  )
}
