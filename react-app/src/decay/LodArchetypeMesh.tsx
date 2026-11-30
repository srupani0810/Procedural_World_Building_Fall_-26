/**
 * Cell-grid LOD instanced meshes (3 bands per archetype, city-wide).
 * Band chosen per 8×8 cell — not per building. Matrices rewritten only when
 * cell bands change. Wear attrs update without rebuilding the city.
 */

import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Object3D,
  type BufferGeometry,
  type Material,
} from 'three'
import { wallFamilyIdForBuilding } from './buildingWearMaterial.ts'
import {
  assignCellBands,
  cellBandsChanged,
  lodCellIndex,
  type DetailLevel,
  type LodBand,
} from './detailLod.ts'

type PlaceLike = {
  form?: string | null
  inst: {
    plotId: number
    x: number
    z: number
    floorY: number
    yaw: number
    width: number
    depth: number
    storyHeight: number
    /** Present on city BuildingInstance — used by row scaleY stretch. */
    stories?: number
    landUse?: string | null
  }
}

function landIdx(lu: string | null | undefined): number {
  if (lu === 'industry') return 0
  if (lu === 'commerce') return 1
  if (lu === 'housing') return 2
  if (lu === 'civic') return 3
  if (lu === 'park') return 4
  if (lu === 'farm') return 5
  if (lu === 'yard') return 6
  if (lu === 'backYard') return 7
  return 2
}

export function LodArchetypeMeshes({
  places,
  detailLevel,
  halfExtent,
  geoNear,
  geoMid,
  geoFar,
  scaleY,
  wearMaterial,
  wearOf,
  stageOf,
  reclaimLitOf,
  claimBandsOf,
  wearRevision = 0,
  wallForm,
  castShadows = false,
}: {
  places: PlaceLike[]
  detailLevel: DetailLevel
  halfExtent: number
  geoNear: BufferGeometry
  geoMid: BufferGeometry
  geoFar: BufferGeometry
  scaleY?: (inst: PlaceLike['inst']) => number
  /** Shared wear shader (vertex-color base). */
  wearMaterial?: Material
  wearOf?: (plotId: number) => number
  stageOf?: (plotId: number) => number
  reclaimLitOf?: (plotId: number) => number
  claimBandsOf?: (plotId: number) => { g: number; m: number; t: number }
  /** Bumps when timeline wear changes — attrs only. */
  wearRevision?: number
  /** Storyboard wall family for aMatId (kits keep vertex colors; boxes use this). */
  wallForm?: string
  /** Illustration view: near+mid bands cast soft shadows onto ground/roads. */
  castShadows?: boolean
}) {
  const nearRef = useRef<InstancedMesh>(null)
  const midRef = useRef<InstancedMesh>(null)
  const farRef = useRef<InstancedMesh>(null)
  const dummy = useMemo(() => new Object3D(), [])
  const cap = Math.max(4, places.length)
  const lastBands = useRef<LodBand[] | null>(null)
  const scaleYFn = scaleY
  const bandIndexRef = useRef<{ near: number[]; mid: number[]; far: number[] }>({
    near: [],
    mid: [],
    far: [],
  })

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

  const writeWearAttrs = (
    mesh: InstancedMesh,
    indices: number[],
  ) => {
    if (!wearOf || !wearMaterial) return
    const n = Math.max(indices.length, 1)
    const wears = new Float32Array(n)
    const stages = new Float32Array(n)
    const lands = new Float32Array(n)
    const seeds = new Float32Array(n)
    const fails = new Float32Array(n)
    const matIds = new Float32Array(n)
    const lit = new Float32Array(n)
    const claimBands = new Float32Array(n * 3)
    for (let i = 0; i < indices.length; i++) {
      const p = places[indices[i]!]!
      const pid = p.inst.plotId
      const bands = claimBandsOf?.(pid) ?? { g: 0, m: 0, t: 0 }
      const isC = bands.g + bands.m + bands.t > 0
      wears[i] = isC ? Math.min(wearOf(pid), 1.35) : wearOf(pid)
      stages[i] = stageOf?.(pid) ?? 0
      lands[i] = landIdx(p.inst.landUse)
      seeds[i] = ((pid * 2654435761) >>> 0) / 4294967295
      fails[i] = 0
      matIds[i] = wallFamilyIdForBuilding(places[indices[i]!]!.form ?? wallForm)
      lit[i] = isC ? 1 : reclaimLitOf?.(pid) ?? 0
      const o = i * 3
      claimBands[o] = bands.g
      claimBands[o + 1] = bands.m
      claimBands[o + 2] = bands.t
    }
    const g = mesh.geometry
    g.setAttribute('aWear', new InstancedBufferAttribute(wears, 1))
    g.setAttribute('aStage', new InstancedBufferAttribute(stages, 1))
    g.setAttribute('aLandUse', new InstancedBufferAttribute(lands, 1))
    g.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 1))
    g.setAttribute('aFailSide', new InstancedBufferAttribute(fails, 1))
    g.setAttribute('aMatId', new InstancedBufferAttribute(matIds, 1))
    g.setAttribute('aReclaimLit', new InstancedBufferAttribute(lit, 1))
    g.setAttribute('aClaimBands', new InstancedBufferAttribute(claimBands, 3))
  }

  const applyBands = (bands: LodBand[]) => {
    const near = nearRef.current
    const mid = midRef.current
    const far = farRef.current
    if (!near || !mid || !far) return
    const ni: number[] = []
    const mi: number[] = []
    const fi: number[] = []
    for (let i = 0; i < places.length; i++) {
      const band = bands[cellOf[i]!] ?? 'far'
      const m = matrices[i]!
      if (band === 'near') {
        near.setMatrixAt(ni.length, m)
        ni.push(i)
      } else if (band === 'mid') {
        mid.setMatrixAt(mi.length, m)
        mi.push(i)
      } else {
        far.setMatrixAt(fi.length, m)
        fi.push(i)
      }
    }
    near.count = ni.length
    mid.count = mi.length
    far.count = fi.length
    near.instanceMatrix.needsUpdate = true
    mid.instanceMatrix.needsUpdate = true
    far.instanceMatrix.needsUpdate = true
    near.visible = ni.length > 0
    mid.visible = mi.length > 0
    far.visible = fi.length > 0
    bandIndexRef.current = { near: ni, mid: mi, far: fi }
    writeWearAttrs(near, ni)
    writeWearAttrs(mid, mi)
    writeWearAttrs(far, fi)
  }

  useLayoutEffect(() => {
    lastBands.current = null
    const midFill: LodBand[] = new Array(64).fill('mid')
    applyBands(midFill)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matrices, cellOf, detailLevel, wearMaterial])

  // Wear-only refresh — reuse last band assignment.
  useLayoutEffect(() => {
    const { near, mid, far } = bandIndexRef.current
    const nMesh = nearRef.current
    const mMesh = midRef.current
    const fMesh = farRef.current
    if (!nMesh || !mMesh || !fMesh) return
    if (!wearOf || !wearMaterial) return
    writeWearAttrs(nMesh, near)
    writeWearAttrs(mMesh, mid)
    writeWearAttrs(fMesh, far)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wearRevision, wearOf, stageOf, reclaimLitOf, claimBandsOf, wearMaterial])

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

  const mat = wearMaterial ?? undefined

  return (
    <group>
      <instancedMesh
        ref={nearRef}
        args={[geoNear, mat, cap]}
        frustumCulled={false}
        raycast={() => null}
        castShadow={castShadows}
        receiveShadow={false}
      >
        {!wearMaterial ? (
          <meshStandardMaterial vertexColors roughness={0.8} metalness={0.04} />
        ) : null}
      </instancedMesh>
      <instancedMesh
        ref={midRef}
        args={[geoMid, mat, cap]}
        frustumCulled={false}
        raycast={() => null}
        castShadow={castShadows}
        receiveShadow={false}
      >
        {!wearMaterial ? (
          <meshStandardMaterial vertexColors roughness={0.8} metalness={0.04} />
        ) : null}
      </instancedMesh>
      <instancedMesh
        ref={farRef}
        args={[geoFar, mat, cap]}
        frustumCulled={false}
        raycast={() => null}
        // Illustration ortho sits far out — far LOD is most of the city, so it must cast.
        castShadow={castShadows}
        receiveShadow={false}
      >
        {!wearMaterial ? (
          <meshStandardMaterial vertexColors roughness={0.82} metalness={0.04} />
        ) : null}
      </instancedMesh>
    </group>
  )
}
