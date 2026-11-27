/**
 * Street-variation mess metrics — deterministic, no Math.random.
 * Counts sharp junctions, short dead ends, street↔building hits, tiny blocks.
 */

import type { BuildingInstance } from './buildings.ts'
import type { MorphPlot } from './morphology.ts'
import { signedArea, walkFaces, nodeMap } from './plots.ts'
import type { RoadGraph, RoadNode } from './roadGraph.ts'

export type StreetMessAudit = {
  sharpJunctions: number
  shortDeadEnds: number
  streetBuildingHits: number
  tinyBlocks: number
  nodes: number
  edges: number
  blocks: number
}

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n))
}

function edgeLen(a: RoadNode, b: RoadNode) {
  return Math.hypot(b.x - a.x, b.z - a.z)
}

/** Smallest angle (degrees) between two unit directions. */
function angleBetweenDeg(ax: number, az: number, bx: number, bz: number) {
  const la = Math.hypot(ax, az) || 1
  const lb = Math.hypot(bx, bz) || 1
  const dot = clamp((ax * bx + az * bz) / (la * lb), -1, 1)
  return (Math.acos(dot) * 180) / Math.PI
}

/**
 * Junctions where any consecutive incident-edge pair forms an angle under 60°.
 * Degree-1 nodes are not junctions.
 */
export function countSharpJunctions(graph: RoadGraph, minDeg = 60): number {
  const adj = new Map<number, number[]>()
  for (const e of graph.edges) {
    let a = adj.get(e.nodeA)
    if (!a) {
      a = []
      adj.set(e.nodeA, a)
    }
    a.push(e.nodeB)
    let b = adj.get(e.nodeB)
    if (!b) {
      b = []
      adj.set(e.nodeB, b)
    }
    b.push(e.nodeA)
  }
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  let sharp = 0
  for (const n of graph.nodes) {
    const nbrs = adj.get(n.id)
    if (!nbrs || nbrs.length < 2) continue
    // Sort neighbors by bearing around n.
    const dirs = nbrs
      .map((oid) => {
        const o = byId.get(oid)
        if (!o) return null
        return { oid, ang: Math.atan2(o.z - n.z, o.x - n.x) }
      })
      .filter((d): d is { oid: number; ang: number } => !!d)
      .sort((a, b) => a.ang - b.ang)
    if (dirs.length < 2) continue
    let bad = false
    for (let i = 0; i < dirs.length; i++) {
      const a = dirs[i]!
      const b = dirs[(i + 1) % dirs.length]!
      const oa = byId.get(a.oid)!
      const ob = byId.get(b.oid)!
      const ax = oa.x - n.x
      const az = oa.z - n.z
      const bx = ob.x - n.x
      const bz = ob.z - n.z
      // Interior angle between consecutive spokes = smaller turn.
      let turn = angleBetweenDeg(ax, az, bx, bz)
      // For >2 neighbors, consecutive bearings give the wedge; use that.
      let dAng = b.ang - a.ang
      if (dAng < 0) dAng += Math.PI * 2
      turn = (dAng * 180) / Math.PI
      if (turn < minDeg - 1e-6) {
        bad = true
        break
      }
    }
    if (bad) sharp += 1
  }
  return sharp
}

/** Degree-1 stubs shorter than one plot frontage. */
export function countShortDeadEnds(graph: RoadGraph, minLen: number): number {
  const deg = new Map<number, number>()
  for (const e of graph.edges) {
    deg.set(e.nodeA, (deg.get(e.nodeA) ?? 0) + 1)
    deg.set(e.nodeB, (deg.get(e.nodeB) ?? 0) + 1)
  }
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  let n = 0
  for (const e of graph.edges) {
    const da = deg.get(e.nodeA) ?? 0
    const db = deg.get(e.nodeB) ?? 0
    if (da !== 1 && db !== 1) continue
    const a = byId.get(e.nodeA)
    const b = byId.get(e.nodeB)
    if (!a || !b) continue
    if (edgeLen(a, b) + 1e-6 < minLen) n += 1
  }
  return n
}

/** Axis-aligned segment vs oriented building footprint (local AABB). */
function segHitsBuilding(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  b: BuildingInstance,
  pad = 0.05,
): boolean {
  const cos = Math.cos(-b.yaw)
  const sin = Math.sin(-b.yaw)
  const toLocal = (x: number, z: number) => {
    const dx = x - b.x
    const dz = z - b.z
    return { x: dx * cos - dz * sin, z: dx * sin + dz * cos }
  }
  const p0 = toLocal(ax, az)
  const p1 = toLocal(bx, bz)
  const hw = b.width * 0.5 + pad
  const hd = b.depth * 0.5 + pad
  // Liang–Barsky clip against [-hw,hw]×[-hd,hd]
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

export function countStreetBuildingHits(
  graph: RoadGraph,
  buildings: BuildingInstance[],
): number {
  if (!buildings.length) return 0
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  // Skip accent/unit secondary masses — main shells only.
  const shells = buildings.filter((b) => b.part !== 'accent' && b.part !== 'unit')
  let hits = 0
  for (const e of graph.edges) {
    const a = byId.get(e.nodeA)
    const b = byId.get(e.nodeB)
    if (!a || !b) continue
    for (const build of shells) {
      if (segHitsBuilding(a.x, a.z, b.x, b.z, build)) {
        hits += 1
        break
      }
    }
  }
  return hits
}

/** Closed faces with |area| under threshold (skip outer rim). */
export function countTinyBlocks(graph: RoadGraph, minArea = 100): number {
  const nodes = nodeMap(graph)
  const faces = walkFaces(graph, nodes)
  let tiny = 0
  let maxA = 0
  for (const face of faces) {
    const ring = face.map((id) => {
      const n = nodes.get(id)!
      return { x: n.x, z: n.z }
    })
    const a = Math.abs(signedArea(ring))
    if (a > maxA) maxA = a
  }
  // Outer face ≈ field; skip faces within 40% of max (rim) and tiny interiors.
  const rimCut = maxA * 0.4
  for (const face of faces) {
    const ring = face.map((id) => {
      const n = nodes.get(id)!
      return { x: n.x, z: n.z }
    })
    const a = Math.abs(signedArea(ring))
    if (a >= rimCut) continue
    if (a + 1e-6 < minArea) tiny += 1
  }
  return tiny
}

export function auditStreetMess(
  graph: RoadGraph,
  buildings: BuildingInstance[],
  plotFrontage: number,
  _plots?: MorphPlot[],
): StreetMessAudit {
  const minDead = Math.max(4, plotFrontage)
  const nodes = nodeMap(graph)
  const faces = walkFaces(graph, nodes)
  let maxA = 0
  for (const face of faces) {
    const ring = face.map((id) => {
      const n = nodes.get(id)!
      return { x: n.x, z: n.z }
    })
    maxA = Math.max(maxA, Math.abs(signedArea(ring)))
  }
  let blocks = 0
  for (const face of faces) {
    const ring = face.map((id) => {
      const n = nodes.get(id)!
      return { x: n.x, z: n.z }
    })
    const a = Math.abs(signedArea(ring))
    if (a < maxA * 0.4) blocks += 1
  }
  return {
    sharpJunctions: countSharpJunctions(graph),
    shortDeadEnds: countShortDeadEnds(graph, minDead),
    streetBuildingHits: countStreetBuildingHits(graph, buildings),
    tinyBlocks: countTinyBlocks(graph, 100),
    nodes: graph.nodes.length,
    edges: graph.edges.length,
    blocks,
  }
}
