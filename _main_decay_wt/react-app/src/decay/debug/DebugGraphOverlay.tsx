/**
 * Thin high-contrast road-graph edges for Debug mode.
 * Mount only when Debug is on — zero cost when off.
 */

import { useEffect, useMemo } from 'react'
import { BufferGeometry, Float32BufferAttribute } from 'three'
import type { RoadGraph } from '../roadGraph.ts'
import { getNode } from '../roadGraph.ts'

export function DebugGraphOverlay({
  graph,
  heightAt,
}: {
  graph: RoadGraph
  heightAt: (x: number, z: number) => number
}) {
  const geo = useMemo(() => {
    const pos: number[] = []
    for (const e of graph.edges) {
      const a = getNode(graph, e.nodeA)
      const b = getNode(graph, e.nodeB)
      if (!a || !b) continue
      const y0 = heightAt(a.x, a.z) + 0.35
      const y1 = heightAt(b.x, b.z) + 0.35
      pos.push(a.x, y0, a.z, b.x, y1, b.z)
    }
    const g = new BufferGeometry()
    if (pos.length > 0) {
      g.setAttribute('position', new Float32BufferAttribute(pos, 3))
    }
    return g
  }, [graph, heightAt])

  useEffect(() => () => geo.dispose(), [geo])

  if (!geo.attributes.position) return null

  return (
    <lineSegments geometry={geo} frustumCulled={false} renderOrder={9} raycast={() => null}>
      <lineBasicMaterial color="#F2E8D0" transparent opacity={0.92} depthTest />
    </lineSegments>
  )
}
