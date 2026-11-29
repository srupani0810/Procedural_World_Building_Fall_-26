/**
 * Post-graph clean-up — deterministic, no Math.random.
 * Short dead ends, near-node merges, straighten sharp junctions.
 */

import type { RoadNetworkParams } from './params.ts'
import type { RoadEdge, RoadGraph, RoadNode } from './roadGraph.ts'

function nodeAt(graph: RoadGraph, id: number) {
  return graph.nodes.find((n) => n.id === id)
}

function edgeKey(a: number, b: number) {
  return a < b ? `${a}:${b}` : `${b}:${a}`
}

function rebuildAdj(graph: RoadGraph) {
  const adj = new Map<number, { oid: number; edge: RoadEdge }[]>()
  for (const e of graph.edges) {
    let a = adj.get(e.nodeA)
    if (!a) {
      a = []
      adj.set(e.nodeA, a)
    }
    a.push({ oid: e.nodeB, edge: e })
    let b = adj.get(e.nodeB)
    if (!b) {
      b = []
      adj.set(e.nodeB, b)
    }
    b.push({ oid: e.nodeA, edge: e })
  }
  return adj
}

function degOf(adj: Map<number, { oid: number; edge: RoadEdge }[]>, id: number) {
  return adj.get(id)?.length ?? 0
}

/** Merge nodes closer than snapDist into the lower id (centroid). */
function mergeCloseNodes(graph: RoadGraph, snapDist: number, log: string[]) {
  if (graph.nodes.length < 2) return 0
  const cellSize = Math.max(snapDist, 0.5)
  const byCell = new Map<string, number[]>()
  const cell = (x: number, z: number) =>
    `${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`
  for (const n of graph.nodes) {
    const k = cell(n.x, n.z)
    let list = byCell.get(k)
    if (!list) {
      list = []
      byCell.set(k, list)
    }
    list.push(n.id)
  }

  const parent = new Map<number, number>()
  for (const n of graph.nodes) parent.set(n.id, n.id)
  const find = (id: number): number => {
    let p = parent.get(id) ?? id
    let guard = 0
    while ((parent.get(p) ?? p) !== p) {
      if (++guard > 100_000) {
        console.warn('[streetCleanup] union-find hit iteration cap 100000')
        break
      }
      p = parent.get(p)!
    }
    parent.set(id, p)
    return p
  }
  const unite = (a: number, b: number) => {
    const ra = find(a)
    const rb = find(b)
    if (ra === rb) return
    if (ra < rb) parent.set(rb, ra)
    else parent.set(ra, rb)
  }

  let pairs = 0
  for (const n of graph.nodes) {
    const ix = Math.floor(n.x / cellSize)
    const iz = Math.floor(n.z / cellSize)
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const list = byCell.get(`${ix + ox},${iz + oz}`)
        if (!list) continue
        for (const oid of list) {
          if (oid <= n.id) continue
          const o = nodeAt(graph, oid)
          if (!o) continue
          const d = Math.hypot(o.x - n.x, o.z - n.z)
          if (d < snapDist && d > 1e-9) {
            unite(n.id, oid)
            pairs += 1
          }
        }
      }
    }
  }
  if (pairs === 0) return 0

  const groups = new Map<number, number[]>()
  for (const n of graph.nodes) {
    const r = find(n.id)
    let g = groups.get(r)
    if (!g) {
      g = []
      groups.set(r, g)
    }
    g.push(n.id)
  }
  const remap = new Map<number, number>()
  const drop = new Set<number>()
  for (const [root, ids] of groups) {
    if (ids.length < 2) {
      remap.set(root, root)
      continue
    }
    let sx = 0
    let sz = 0
    for (const id of ids) {
      const n = nodeAt(graph, id)!
      sx += n.x
      sz += n.z
    }
    const keep = nodeAt(graph, root)!
    keep.x = sx / ids.length
    keep.z = sz / ids.length
    for (const id of ids) {
      remap.set(id, root)
      if (id !== root) drop.add(id)
    }
  }
  const seen = new Set<string>()
  const nextEdges: RoadEdge[] = []
  for (const e of graph.edges) {
    const a = remap.get(e.nodeA) ?? e.nodeA
    const b = remap.get(e.nodeB) ?? e.nodeB
    if (a === b) continue
    const k = edgeKey(a, b)
    if (seen.has(k)) continue
    seen.add(k)
    nextEdges.push({ ...e, nodeA: a, nodeB: b })
  }
  graph.edges = nextEdges
  graph.nodes = graph.nodes.filter((n) => !drop.has(n.id))
  log.push(`[cleanup] merge-near · pairs ${pairs} · dropped ${drop.size} nodes (<${snapDist.toFixed(1)}m)`)
  return drop.size
}

/** Drop degree-1 stubs shorter than minLen. */
function removeShortDeadEnds(graph: RoadGraph, minLen: number, log: string[]) {
  let removed = 0
  for (let pass = 0; pass < 4; pass++) {
    const adj = rebuildAdj(graph)
    const drop = new Set<number>()
    for (const e of graph.edges) {
      const da = degOf(adj, e.nodeA)
      const db = degOf(adj, e.nodeB)
      if (da !== 1 && db !== 1) continue
      const a = nodeAt(graph, e.nodeA)!
      const b = nodeAt(graph, e.nodeB)!
      if (Math.hypot(b.x - a.x, b.z - a.z) + 1e-6 < minLen) drop.add(e.id)
    }
    if (drop.size === 0) break
    graph.edges = graph.edges.filter((e) => !drop.has(e.id))
    // Drop isolated nodes left behind.
    const used = new Set<number>()
    for (const e of graph.edges) {
      used.add(e.nodeA)
      used.add(e.nodeB)
    }
    graph.nodes = graph.nodes.filter((n) => used.has(n.id))
    removed += drop.size
  }
  if (removed) log.push(`[cleanup] short-dead-ends removed ${removed} (<${minLen.toFixed(1)})`)
  return removed
}

/**
 * Straighten junctions with a wedge under minDeg.
 * Degree-2 kinks: remove middle node, link endpoints.
 * Higher degree: drop the shortest local edge in the acute wedge when safe.
 */
function straightenSharpJunctions(
  graph: RoadGraph,
  minDeg: number,
  log: string[],
) {
  let fixed = 0
  for (let pass = 0; pass < 3; pass++) {
    const adj = rebuildAdj(graph)
    const byId = new Map(graph.nodes.map((n) => [n.id, n]))
    const dropEdges = new Set<number>()
    const dropNodes = new Set<number>()
    const addLinks: { a: number; b: number; tier: RoadEdge['tier'] }[] = []

    for (const n of graph.nodes) {
      const nbrs = adj.get(n.id)
      if (!nbrs || nbrs.length < 2) continue
      const dirs = nbrs
        .map((x) => {
          const o = byId.get(x.oid)
          if (!o) return null
          return {
            oid: x.oid,
            edge: x.edge,
            ang: Math.atan2(o.z - n.z, o.x - n.x),
            len: Math.hypot(o.x - n.x, o.z - n.z),
          }
        })
        .filter(
          (
            d,
          ): d is {
            oid: number
            edge: RoadEdge
            ang: number
            len: number
          } => !!d,
        )
        .sort((a, b) => a.ang - b.ang)
      if (dirs.length < 2) continue

      let worstI = -1
      let worstTurn = 999
      for (let i = 0; i < dirs.length; i++) {
        const a = dirs[i]!
        const b = dirs[(i + 1) % dirs.length]!
        let dAng = b.ang - a.ang
        if (dAng < 0) dAng += Math.PI * 2
        const turn = (dAng * 180) / Math.PI
        if (turn < worstTurn) {
          worstTurn = turn
          worstI = i
        }
      }
      if (worstI < 0 || worstTurn >= minDeg - 1e-6) continue

      // Degree-2 fold: collapse node, link the two neighbors.
      if (dirs.length === 2) {
        const a = dirs[0]!
        const b = dirs[1]!
        dropEdges.add(a.edge.id)
        dropEdges.add(b.edge.id)
        dropNodes.add(n.id)
        const tier =
          a.edge.tier === 'main' || b.edge.tier === 'main'
            ? 'main'
            : a.edge.tier === 'collector' || b.edge.tier === 'collector'
              ? 'collector'
              : 'local'
        addLinks.push({ a: a.oid, b: b.oid, tier })
        fixed += 1
        continue
      }

      // Higher degree: drop shorter of the two edges in the acute wedge if local
      // and the far node keeps another connection.
      const a = dirs[worstI]!
      const b = dirs[(worstI + 1) % dirs.length]!
      const pick = a.len <= b.len ? a : b
      if (pick.edge.tier === 'main') continue
      const farDeg = degOf(adj, pick.oid)
      if (farDeg < 2) continue
      dropEdges.add(pick.edge.id)
      fixed += 1
    }

    if (dropEdges.size === 0 && addLinks.length === 0) break
    graph.edges = graph.edges.filter((e) => !dropEdges.has(e.id))
    if (dropNodes.size) {
      graph.nodes = graph.nodes.filter((n) => !dropNodes.has(n.id))
    }
    const seen = new Set(graph.edges.map((e) => edgeKey(e.nodeA, e.nodeB)))
    for (const link of addLinks) {
      const k = edgeKey(link.a, link.b)
      if (seen.has(k) || link.a === link.b) continue
      if (!nodeAt(graph, link.a) || !nodeAt(graph, link.b)) continue
      seen.add(k)
      const id = graph.nextEdgeId
      graph.nextEdgeId += 1
      graph.edges.push({
        id,
        nodeA: link.a,
        nodeB: link.b,
        tier: link.tier,
      })
    }
  }
  if (fixed) log.push(`[cleanup] straighten · fixed ${fixed} sharp wedges (<${minDeg}°)`)
  return fixed
}

/** Full clean-up pass after lattice / breaks / block repair. */
export function cleanupStreetGraph(
  graph: RoadGraph,
  roads: RoadNetworkParams,
  log: string[],
): void {
  const minDead = Math.max(4, roads.plotFrontage)
  const snapDist = 2
  const minDeg = 60

  mergeCloseNodes(graph, snapDist, log)
  removeShortDeadEnds(graph, minDead, log)
  straightenSharpJunctions(graph, minDeg, log)
  // Second merge / dead-end pass after straighten may leave stubs.
  mergeCloseNodes(graph, snapDist, log)
  removeShortDeadEnds(graph, minDead, log)

  // Drop orphans.
  const used = new Set<number>()
  for (const e of graph.edges) {
    used.add(e.nodeA)
    used.add(e.nodeB)
  }
  const before = graph.nodes.length
  graph.nodes = graph.nodes.filter((n) => used.has(n.id))
  if (graph.nodes.length < before) {
    log.push(`[cleanup] dropped ${before - graph.nodes.length} orphan nodes`)
  }
}
