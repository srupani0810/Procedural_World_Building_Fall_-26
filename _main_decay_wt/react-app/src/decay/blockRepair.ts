/**
 * Post-lattice block repair — outer-face exclusion helpers, Breaks merge
 * limits, oversize splits, and sliver merges. Deterministic; no Math.random.
 */

import { segmentSteepness, smoothHeightAt, type HeightFn } from './directionField.ts'
import type { RoadNetworkParams } from './params.ts'
import {
  nodeMap,
  ringOf,
  signedArea,
  walkFaces,
} from './plots.ts'
import type { RoadEdge, RoadGraph } from './roadGraph.ts'
import { hash2 } from './streetVariation.ts'

export const SLIVER_AREA = 100
export const MAX_MERGE_BLOCKS = 3
export const MAX_AREA_FACTOR = 2.5

export type BlockFaceInfo = {
  id: number
  nodeIds: number[]
  area: number
  cx: number
  cz: number
  onBoundary: number
  boundFrac: number
  outer: boolean
  /** Estimated original lattice cells (area / spacing²). */
  cellEst: number
}

export type BlockRepairResult = {
  graph: RoadGraph
  log: string[]
  /** Largest non-outer block ring (for outline). */
  largestMergedRing: { x: number; z: number }[] | null
  faces: BlockFaceInfo[]
  sliversMerged: number
  oversizeSplit: number
  outerSkipped: number
}

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n))
}

function onFieldBoundary(x: number, z: number, h: number, eps = 0.08) {
  return Math.abs(Math.abs(x) - h) <= eps || Math.abs(Math.abs(z) - h) <= eps
}

function addNodeRaw(graph: RoadGraph, x: number, z: number): number {
  const id = graph.nextNodeId
  graph.nextNodeId += 1
  graph.nodes.push({ id, x, z })
  return id
}

export function baseBlockArea(roads: RoadNetworkParams) {
  const s = Math.max(1, roads.spacing)
  return s * s
}

export function maxMergedArea(roads: RoadNetworkParams) {
  return baseBlockArea(roads) * MAX_AREA_FACTOR
}

export function classifyFaces(graph: RoadGraph, roads: RoadNetworkParams): BlockFaceInfo[] {
  const nodes = nodeMap(graph)
  const faces = walkFaces(graph, nodes)
  const h = roads.halfExtent
  const base = baseBlockArea(roads)
  const fieldArea = (2 * h) ** 2
  const out: BlockFaceInfo[] = []
  for (let i = 0; i < faces.length; i++) {
    const nodeIds = faces[i]!
    const raw = ringOf(nodeIds, nodes)
    const area = signedArea(raw)
    if (raw.length < 3 || area <= 2.5) continue
    let cx = 0
    let cz = 0
    let onBoundary = 0
    for (const p of raw) {
      cx += p.x
      cz += p.z
      if (onFieldBoundary(p.x, p.z, h) || onFieldBoundary(p.x, p.z, h, 1.25)) onBoundary += 1
    }
    cx /= raw.length
    cz /= raw.length
    const boundFrac = onBoundary / raw.length
    let minx = Infinity
    let maxx = -Infinity
    let minz = Infinity
    let maxz = -Infinity
    for (const p of raw) {
      minx = Math.min(minx, p.x)
      maxx = Math.max(maxx, p.x)
      minz = Math.min(minz, p.z)
      maxz = Math.max(maxz, p.z)
    }
    const spanX = maxx - minx
    const spanZ = maxz - minz
    const maxA = base * MAX_AREA_FACTOR
    // Outer / rim: hugs the field edge and is far larger than a few blocks.
    const outer =
      (onBoundary >= 2 && area > Math.max(base * 4, 2000)) ||
      (onBoundary >= 1 && area > fieldArea * 0.04) ||
      (onBoundary >= 1 && area > maxA * 2 && (spanX > h * 0.85 || spanZ > h * 0.85)) ||
      area > fieldArea * 0.08
    out.push({
      id: i,
      nodeIds,
      area,
      cx,
      cz,
      onBoundary,
      boundFrac,
      outer,
      cellEst: Math.max(1, Math.round(area / base)),
    })
  }
  return out
}

/** True when morphology should skip this ring (outer rim / field moat). */
export function isOuterBlockRing(
  ring: { x: number; z: number }[],
  roads: RoadNetworkParams,
): boolean {
  const h = roads.halfExtent
  const area = Math.abs(signedArea(ring))
  const base = baseBlockArea(roads)
  const fieldArea = (2 * h) ** 2
  let onBoundary = 0
  let minx = Infinity
  let maxx = -Infinity
  let minz = Infinity
  let maxz = -Infinity
  for (const p of ring) {
    if (onFieldBoundary(p.x, p.z, h) || onFieldBoundary(p.x, p.z, h, 1.25)) onBoundary += 1
    minx = Math.min(minx, p.x)
    maxx = Math.max(maxx, p.x)
    minz = Math.min(minz, p.z)
    maxz = Math.max(maxz, p.z)
  }
  const spanX = maxx - minx
  const spanZ = maxz - minz
  if (onBoundary >= 2 && area > Math.max(base * 4, 2000)) return true
  if (onBoundary >= 1 && area > fieldArea * 0.04) return true
  // Huge span along the field edge = rim moat even if few exact-boundary snaps.
  if (onBoundary >= 1 && area > maxMergedArea(roads) * 2 && (spanX > h * 0.85 || spanZ > h * 0.85))
    return true
  if (area > fieldArea * 0.08) return true
  return false
}

function edgeKey(a: number, b: number) {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

function buildEdgeFaceMap(faces: BlockFaceInfo[]) {
  /** undirected edge → face ids that use it (1 or 2). */
  const map = new Map<string, number[]>()
  for (const f of faces) {
    const ids = f.nodeIds
    const n = ids.length
    for (let i = 0; i < n; i++) {
      const a = ids[i]!
      const b = ids[(i + 1) % n]!
      const k = edgeKey(a, b)
      let list = map.get(k)
      if (!list) {
        list = []
        map.set(k, list)
      }
      if (!list.includes(f.id)) list.push(f.id)
    }
  }
  return map
}

class UnionFind {
  parent: number[]
  count: number[]
  area: number[]
  constructor(faces: BlockFaceInfo[]) {
    const n = faces.length
    this.parent = Array.from({ length: n }, (_, i) => i)
    this.count = faces.map(() => 1)
    this.area = faces.map((f) => f.area)
  }
  find(a: number): number {
    let x = a
    let guard = 0
    while (this.parent[x] !== x) {
      if (++guard > 100_000) {
        console.warn('[blockRepair] union-find hit iteration cap 100000')
        break
      }
      this.parent[x] = this.parent[this.parent[x]!]!
      x = this.parent[x]!
    }
    return x
  }
  canMerge(a: number, b: number, maxArea: number, maxCount: number) {
    const ra = this.find(a)
    const rb = this.find(b)
    if (ra === rb) return false
    const c = this.count[ra]! + this.count[rb]!
    const ar = this.area[ra]! + this.area[rb]!
    return c <= maxCount && ar <= maxArea + 1e-6
  }
  merge(a: number, b: number) {
    const ra = this.find(a)
    const rb = this.find(b)
    if (ra === rb) return
    this.parent[rb] = ra
    this.count[ra]! += this.count[rb]!
    this.area[ra]! += this.area[rb]!
  }
}

function nodeAt(graph: RoadGraph, id: number) {
  return graph.nodes.find((n) => n.id === id)
}

function hasEdge(graph: RoadGraph, a: number, b: number) {
  return graph.edges.some(
    (e) => (e.nodeA === a && e.nodeB === b) || (e.nodeA === b && e.nodeB === a),
  )
}

function addEdgeRaw(
  graph: RoadGraph,
  a: number,
  b: number,
  tier: RoadEdge['tier'] = 'local',
): number | null {
  if (a === b || hasEdge(graph, a, b)) return null
  if (!nodeAt(graph, a) || !nodeAt(graph, b)) return null
  const id = graph.nextEdgeId
  graph.nextEdgeId += 1
  graph.edges.push({ id, nodeA: a, nodeB: b, tier })
  return id
}

/**
 * Breaks with merge caps: never unite more than MAX_MERGE_BLOCKS cells or
 * MAX_AREA_FACTOR × base area. Dead-end / merge picks stay rule-based.
 */
export function applyLimitedBreaks(
  graph: RoadGraph,
  roads: RoadNetworkParams,
  heightAt: HeightFn,
  log: string[],
): void {
  const bStr = clamp(roads.breaks, 0, 1)
  if (bStr < 1e-6) return
  const seed = roads.variationSeed | 0
  const h = roads.halfExtent
  const maxArea = maxMergedArea(roads)
  const slopeH = smoothHeightAt(heightAt)

  const faces = classifyFaces(graph, roads)
  if (!faces.length) return
  const idMap = new Map<number, number>()
  faces.forEach((f, i) => idMap.set(f.id, i))
  const uf = new UnionFind(faces)
  const edgeFaces = buildEdgeFaceMap(faces)

  const deg = new Map<number, number>()
  for (const e of graph.edges) {
    deg.set(e.nodeA, (deg.get(e.nodeA) ?? 0) + 1)
    deg.set(e.nodeB, (deg.get(e.nodeB) ?? 0) + 1)
  }

  type Cand = { e: RoadEdge; score: number }
  const cands: Cand[] = []
  for (const e of graph.edges) {
    if (e.tier !== 'local') continue
    const a = nodeAt(graph, e.nodeA)
    const b = nodeAt(graph, e.nodeB)
    if (!a || !b) continue
    const da = deg.get(e.nodeA) ?? 0
    const db = deg.get(e.nodeB) ?? 0
    if (da < 3 || db < 3) continue
    const mx = (a.x + b.x) * 0.5
    const mz = (a.z + b.z) * 0.5
    const distC = Math.hypot(mx, mz) / Math.max(1, h)
    const steep = segmentSteepness(slopeH, a.x, a.z, b.x, b.z)
    let score = 0
    if (steep > roads.slopeLimit * 0.55) score += 0.55
    if (distC > 0.62) score += 0.4
    if (steep < roads.slopeLimit * 0.28 && distC < 0.45) score += 0.5
    const u = hash2(e.id * 13 + 3, seed, seed + 1010)
    if (u < bStr * score * 0.9) cands.push({ e, score })
  }
  cands.sort((x, y) => y.score - x.score || x.e.id - y.e.id)

  const cap = Math.max(1, Math.floor(graph.edges.length * 0.1 * bStr))
  const removeIds: number[] = []
  for (const { e } of cands) {
    if (removeIds.length >= cap) break
    const pair = edgeFaces.get(edgeKey(e.nodeA, e.nodeB))
    if (!pair || pair.length < 2) {
      // Boundary / dangling — skip (would merge into outer rim).
      continue
    }
    const f0 = idMap.get(pair[0]!)
    const f1 = idMap.get(pair[1]!)
    if (f0 == null || f1 == null) continue
    const fa = faces[f0]!
    const fb = faces[f1]!
    if (fa.outer || fb.outer) continue
    if (!uf.canMerge(f0, f1, maxArea, MAX_MERGE_BLOCKS)) continue
    uf.merge(f0, f1)
    removeIds.push(e.id)
  }

  if (removeIds.length) {
    const drop = new Set(removeIds)
    graph.edges = graph.edges.filter((e) => !drop.has(e.id))
    log.push(
      `[breaks] removed ${removeIds.length} local (≤${MAX_MERGE_BLOCKS} cells / ≤${MAX_AREA_FACTOR}× area)`,
    )
  } else {
    log.push(`[breaks] none (merge caps)`)
  }
}

function removeEdgeBetween(graph: RoadGraph, a: number, b: number) {
  graph.edges = graph.edges.filter(
    (e) => !((e.nodeA === a && e.nodeB === b) || (e.nodeA === b && e.nodeB === a)),
  )
}

/**
 * Split an oversize face by inserting a cut across its longer bbox axis.
 * Ring edges that cross the cut are split; the two cut nodes are linked.
 */
function splitFaceChord(graph: RoadGraph, nodeIds: number[]): boolean {
  const n = nodeIds.length
  if (n < 4) return false
  const nodes = nodeMap(graph)
  let minx = Infinity
  let maxx = -Infinity
  let minz = Infinity
  let maxz = -Infinity
  for (const id of nodeIds) {
    const p = nodes.get(id)
    if (!p) continue
    minx = Math.min(minx, p.x)
    maxx = Math.max(maxx, p.x)
    minz = Math.min(minz, p.z)
    maxz = Math.max(maxz, p.z)
  }
  const spanX = maxx - minx
  const spanZ = maxz - minz
  if (spanX < 2 && spanZ < 2) return false

  type Hit = { a: number; b: number; x: number; z: number; tier: RoadEdge['tier'] }
  const collectHits = (vertical: boolean): Hit[] => {
    const cut = vertical ? (minx + maxx) * 0.5 : (minz + maxz) * 0.5
    const out: Hit[] = []
    for (let i = 0; i < n; i++) {
      const ia = nodeIds[i]!
      const ib = nodeIds[(i + 1) % n]!
      const a = nodes.get(ia)
      const b = nodes.get(ib)
      if (!a || !b) continue
      let t = -1
      let x = 0
      let z = 0
      if (vertical) {
        const dx = b.x - a.x
        if (Math.abs(dx) < 1e-8) continue
        t = (cut - a.x) / dx
        if (t <= 0.05 || t >= 0.95) continue
        x = cut
        z = a.z + (b.z - a.z) * t
      } else {
        const dz = b.z - a.z
        if (Math.abs(dz) < 1e-8) continue
        t = (cut - a.z) / dz
        if (t <= 0.05 || t >= 0.95) continue
        x = a.x + (b.x - a.x) * t
        z = cut
      }
      const e = graph.edges.find(
        (ed) =>
          (ed.nodeA === ia && ed.nodeB === ib) || (ed.nodeA === ib && ed.nodeB === ia),
      )
      out.push({ a: ia, b: ib, x, z, tier: e?.tier ?? 'local' })
    }
    return out
  }

  const preferVertical = spanX >= spanZ
  let hits = collectHits(preferVertical)
  let vertical = preferVertical
  if (hits.length < 2) {
    hits = collectHits(!preferVertical)
    vertical = !preferVertical
  }
  if (hits.length < 2) {
    // Degenerate axis cut — join midpoints of the two longest ring edges
    // (points guaranteed on the boundary, chord stays in convex faces).
    type EdgeLen = { i: number; len: number; ax: number; az: number; bx: number; bz: number }
    const edges: EdgeLen[] = []
    for (let i = 0; i < n; i++) {
      const a = nodes.get(nodeIds[i]!)
      const b = nodes.get(nodeIds[(i + 1) % n]!)
      if (!a || !b) continue
      edges.push({
        i,
        len: Math.hypot(b.x - a.x, b.z - a.z),
        ax: a.x,
        az: a.z,
        bx: b.x,
        bz: b.z,
      })
    }
    edges.sort((a, b) => b.len - a.len)
    if (edges.length < 2) return false
    // Prefer two edges that are far apart on the ring.
    const e0 = edges[0]!
    let e1 = edges[1]!
    for (let k = 1; k < Math.min(edges.length, 6); k++) {
      const e = edges[k]!
      const ringDist = Math.min(
        Math.abs(e.i - e0.i),
        n - Math.abs(e.i - e0.i),
      )
      if (ringDist >= 2) {
        e1 = e
        break
      }
    }
    const ia = nodeIds[e0.i]!
    const ib = nodeIds[(e0.i + 1) % n]!
    const ic = nodeIds[e1.i]!
    const id = nodeIds[(e1.i + 1) % n]!
    const n0 = addNodeRaw(graph, (e0.ax + e0.bx) * 0.5, (e0.az + e0.bz) * 0.5)
    const n1 = addNodeRaw(graph, (e1.ax + e1.bx) * 0.5, (e1.az + e1.bz) * 0.5)
    const t0 =
      graph.edges.find(
        (ed) =>
          (ed.nodeA === ia && ed.nodeB === ib) || (ed.nodeA === ib && ed.nodeB === ia),
      )?.tier ?? 'local'
    const t1 =
      graph.edges.find(
        (ed) =>
          (ed.nodeA === ic && ed.nodeB === id) || (ed.nodeA === id && ed.nodeB === ic),
      )?.tier ?? 'local'
    removeEdgeBetween(graph, ia, ib)
    removeEdgeBetween(graph, ic, id)
    addEdgeRaw(graph, ia, n0, t0)
    addEdgeRaw(graph, n0, ib, t0)
    addEdgeRaw(graph, ic, n1, t1)
    addEdgeRaw(graph, n1, id, t1)
    addEdgeRaw(graph, n0, n1, 'local')
    return true
  }

  // Use the two hits farthest apart along the cut.
  hits.sort((p, q) => (vertical ? p.z - q.z : p.x - q.x))
  const h0 = hits[0]!
  const h1 = hits[hits.length - 1]!
  const n0 = addNodeRaw(graph, h0.x, h0.z)
  const n1 = addNodeRaw(graph, h1.x, h1.z)
  removeEdgeBetween(graph, h0.a, h0.b)
  removeEdgeBetween(graph, h1.a, h1.b)
  addEdgeRaw(graph, h0.a, n0, h0.tier)
  addEdgeRaw(graph, n0, h0.b, h0.tier)
  addEdgeRaw(graph, h1.a, n1, h1.tier)
  addEdgeRaw(graph, n1, h1.b, h1.tier)
  addEdgeRaw(graph, n0, n1, 'local')
  return true
}

/**
 * Merge a sliver into its largest neighbor by deleting one shared edge.
 * Returns true if an edge was removed.
 */
function mergeSliverIntoNeighbor(
  graph: RoadGraph,
  sliver: BlockFaceInfo,
  faces: BlockFaceInfo[],
  edgeFaces: Map<string, number[]>,
  maxArea: number,
): boolean {
  const shared: { edgeId: number; other: BlockFaceInfo; len: number }[] = []
  const nodes = nodeMap(graph)
  const ids = sliver.nodeIds
  for (let i = 0; i < ids.length; i++) {
    const a = ids[i]!
    const b = ids[(i + 1) % ids.length]!
    const k = edgeKey(a, b)
    const pair = edgeFaces.get(k)
    if (!pair || pair.length < 2) continue
    const otherId = pair[0] === sliver.id ? pair[1] : pair[0]
    const other = faces.find((f) => f.id === otherId)
    if (!other) continue
    const na = nodes.get(a)
    const nb = nodes.get(b)
    if (!na || !nb) continue
    const len = Math.hypot(nb.x - na.x, nb.z - na.z)
    const e = graph.edges.find(
      (ed) =>
        (ed.nodeA === a && ed.nodeB === b) || (ed.nodeA === b && ed.nodeB === a),
    )
    if (!e || e.tier === 'main') continue
    shared.push({ edgeId: e.id, other, len })
  }
  if (!shared.length) return false
  // Prefer dissolving into outer, then larger interior neighbors.
  shared.sort((a, b) => {
    const ao = a.other.outer ? 1 : 0
    const bo = b.other.outer ? 1 : 0
    if (ao !== bo) return bo - ao
    return b.len - a.len || a.edgeId - b.edgeId
  })
  for (const s of shared) {
    if (
      !s.other.outer &&
      sliver.area + s.other.area > maxArea * 1.15 &&
      s.other.area > SLIVER_AREA
    ) {
      continue
    }
    graph.edges = graph.edges.filter((e) => e.id !== s.edgeId)
    return true
  }
  const s0 = shared[0]!
  graph.edges = graph.edges.filter((e) => e.id !== s0.edgeId)
  return true
}

/**
 * After lattice + breaks: split oversize blocks, merge slivers, report outline.
 */
export function repairBlocks(
  graph: RoadGraph,
  roads: RoadNetworkParams,
  log: string[],
): BlockRepairResult {
  const maxArea = maxMergedArea(roads)
  let oversizeSplit = 0
  let sliversMerged = 0

  const needsSplit = (f: BlockFaceInfo) =>
    !f.outer && (f.area > maxArea + 1e-3 || f.cellEst > MAX_MERGE_BLOCKS)

  // Split oversize faces one-at-a-time (reclassify after each).
  for (let pass = 0; pass < 400; pass++) {
    const faces = classifyFaces(graph, roads)
    const over = faces.filter(needsSplit).sort((a, b) => b.area - a.area)
    if (!over.length) break
    if (!splitFaceChord(graph, over[0]!.nodeIds)) break
    oversizeSplit += 1
  }

  // Merge slivers into neighbors (force last resort).
  for (let pass = 0; pass < 12; pass++) {
    const faces = classifyFaces(graph, roads)
    const edgeFaces = buildEdgeFaceMap(faces)
    const slivers = faces
      .filter((f) => !f.outer && f.area > 1e-6 && f.area < SLIVER_AREA)
      .sort((a, b) => a.area - b.area)
    if (!slivers.length) break
    let merged = 0
    const used = new Set<number>()
    for (const s of slivers) {
      if (used.has(s.id)) continue
      if (mergeSliverIntoNeighbor(graph, s, faces, edgeFaces, maxArea * 2)) {
        used.add(s.id)
        merged += 1
        sliversMerged += 1
      }
    }
    if (!merged) break
  }

  // Final split pass in case sliver merges exceeded the cap.
  for (let pass = 0; pass < 200; pass++) {
    const faces = classifyFaces(graph, roads)
    const over = faces
      .filter((f) => !f.outer && (f.area > maxArea + 1e-3 || f.cellEst > MAX_MERGE_BLOCKS))
      .sort((a, b) => b.area - a.area)
    if (!over.length) break
    if (!splitFaceChord(graph, over[0]!.nodeIds)) break
    oversizeSplit += 1
  }

  const finalFaces = classifyFaces(graph, roads)
  const outerSkipped = finalFaces.filter((f) => f.outer).length
  const interior = finalFaces.filter((f) => !f.outer).sort((a, b) => b.area - a.area)
  const largest = interior[0] ?? null
  const nodes = nodeMap(graph)
  const largestMergedRing = largest
    ? ringOf(largest.nodeIds, nodes).map((p) => ({ x: p.x, z: p.z }))
    : null

  log.push(
    `[repair] outer faces ${outerSkipped} · slivers merged ${sliversMerged} · oversize splits ${oversizeSplit} · interior blocks ${interior.length}`,
  )
  if (largest) {
    log.push(
      `[repair] largest interior · area ${largest.area.toFixed(0)} · ~${largest.cellEst} cells · at ${largest.cx.toFixed(0)},${largest.cz.toFixed(0)}`,
    )
  }

  return {
    graph,
    log,
    largestMergedRing,
    faces: finalFaces,
    sliversMerged,
    oversizeSplit,
    outerSkipped,
  }
}

export function faceSummaryForLog(faces: BlockFaceInfo[], base: number) {
  const interior = faces.filter((f) => !f.outer).sort((a, b) => b.area - a.area)
  const lines: string[] = []
  for (const f of interior.slice(0, 5)) {
    lines.push(
      `[block] large · area ${f.area.toFixed(0)} · ~${Math.round(f.area / Math.max(1, base))} cells · (${f.cx.toFixed(0)},${f.cz.toFixed(0)}) · bound ${f.onBoundary}`,
    )
  }
  const small = [...faces].filter((f) => !f.outer).sort((a, b) => a.area - b.area)
  for (const f of small.slice(0, 10)) {
    if (f.area >= SLIVER_AREA) break
    lines.push(
      `[block] sliver · area ${f.area.toFixed(1)} · (${f.cx.toFixed(0)},${f.cz.toFixed(0)}) · boundFrac ${f.boundFrac.toFixed(2)}`,
    )
  }
  return lines
}
