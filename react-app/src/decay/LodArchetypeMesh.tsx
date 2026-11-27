/**
 * Cell-grid LOD instanced meshes (3 bands per archetype, city-wide).
 * Band chosen per 8×8 cell — not per building. Matrices rewritten only when
 * cell bands change. Geos must be prebuilt by the caller (no build while moving).
 */

import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { InstancedMesh, Matrix4, Object3D, type BufferGeometry } from 'three'
import {
  assignCellBands,
  cellBandsChanged,
  lodCellIndex,
  type DetailLevel,
  type LodBand,
} from './detailLod.ts'

type PlaceLike = {
  inst: {
    x: number
    z: number
    floorY: number
    yaw: number
    width: number
    depth: number
    storyHeight: number
  }
}

export function LodArchetypeMeshes({
  places,
  detailLevel,
  halfExtent,
  geoNear,
  geoMid,
  geoFar,
  scaleY,
}: {
  places: PlaceLike[]
  detailLevel: DetailLevel
  halfExtent: number
  geoNear: BufferGeometry
  geoMid: BufferGeometry
  geoFar: BufferGeometry
  scaleY?: (inst: PlaceLike['inst']) => number
}) {
  const nearRef = useRef<InstancedMesh>(null)
  const midRef = useRef<InstancedMesh>(null)
  const farRef = useRef<InstancedMesh>(null)
  const dummy = useMemo(() => new Object3D(), [])
  const cap = Math.max(4, places.length)
  const lastBands = useRef<LodBand[] | null>(null)
  const scaleYFn = scaleY

  // Precompute world matrices once per places change (never while orbiting).
  const matrices = useMemo(() => {
    const out: Matrix4[] = new Array(places.length)
    for (let i = 0; i < places.length; i++) {
      const { inst } = places[i]!
      dummy.position.set(inst.x, inst.floorY, inst.z)
      dummy.rotation.set(0, inst.yaw, 0)
      const sy = scaleYFn ? scaleYFn(inst) : inst.storyHeight
      dummy.scale.set(inst.width, sy, inst.depth)
      dummy.updateMatrix()
      out[i] = dummy.matrix.clone()
    }
    return out
  }, [places, dummy, scaleYFn])

  const cellOf = useMemo(() => {
    return places.map((p) => lodCellIndex(p.inst.x, p.inst.z, halfExtent))
  }, [places, halfExtent])

  const applyBands = (bands: LodBand[]) => {
    const near = nearRef.current
    const mid = midRef.current
    const far = farRef.current
    if (!near || !mid || !far) return
    let ni = 0
    let mi = 0
    let fi = 0
    for (let i = 0; i < places.length; i++) {
      const band = bands[cellOf[i]!] ?? 'far'
      const m = matrices[i]!
      if (band === 'near') near.setMatrixAt(ni++, m)
      else if (band === 'mid') mid.setMatrixAt(mi++, m)
      else far.setMatrixAt(fi++, m)
    }
    near.count = ni
    mid.count = mi
    far.count = fi
    near.instanceMatrix.needsUpdate = true
    mid.instanceMatrix.needsUpdate = true
    far.instanceMatrix.needsUpdate = true
    near.visible = ni > 0
    mid.visible = mi > 0
    far.visible = fi > 0
  }

  // Initial fill — prefer mid until first camera sample (avoids near-spike hitch).
  useLayoutEffect(() => {
    lastBands.current = null
    const midFill: LodBand[] = new Array(64).fill('mid')
    applyBands(midFill)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matrices, cellOf, detailLevel])

  useFrame(({ camera }) => {
    const bands = assignCellBands(
      camera.position.x,
      camera.position.z,
      halfExtent,
      detailLevel,
    )
    if (!cellBandsChanged(lastBands.current, bands)) return
    lastBands.current = bands
    applyBands(bands)
  })

  return (
    <group>
      <instancedMesh
        ref={nearRef}
        args={[geoNear, undefined, cap]}
        frustumCulled
        raycast={() => null}
        castShadow={false}
        receiveShadow={false}
      >
        <meshStandardMaterial vertexColors roughness={0.8} metalness={0.04} />
      </instancedMesh>
      <instancedMesh
        ref={midRef}
        args={[geoMid, undefined, cap]}
        frustumCulled
        raycast={() => null}
        castShadow={false}
        receiveShadow={false}
      >
        <meshStandardMaterial vertexColors roughness={0.8} metalness={0.04} />
      </instancedMesh>
      <instancedMesh
        ref={farRef}
        args={[geoFar, undefined, cap]}
        frustumCulled
        raycast={() => null}
        castShadow={false}
        receiveShadow={false}
      >
        <meshStandardMaterial vertexColors roughness={0.82} metalness={0.04} />
      </instancedMesh>
    </group>
  )
}
