/**
 * Detailed housing meshes from the parts kit (Before palette).
 * Row + walk-up + tenement. LOD: near / mid / far by camera distance.
 * Detail level only changes band thresholds — no city rebuild.
 */

import { useLayoutEffect, useMemo, useRef } from 'react'
import { InstancedMesh, Object3D, type BufferGeometry } from 'three'
import type { BuildingInstance } from './buildings.ts'
import type { DetailLevel } from './detailLod.ts'
import { LodArchetypeMeshes } from './LodArchetypeMesh.tsx'
import {
  rowArchetypeKey,
  rowHouseGeometryCached,
  rowVariantFromSeed,
  type RowVariant,
} from './rowHouseForm.ts'
import {
  tenementArchetypeKey,
  tenementGeometryCached,
  tenementVariantFromSeed,
  type TenementVariant,
} from './tenementHouseForm.ts'
import {
  walkupArchetypeKey,
  walkupHouseGeometryCached,
  walkupVariantFromSeed,
  type WalkupVariant,
} from './walkupHouseForm.ts'
import { timedRebuild } from './debug/debugRuntime.ts'

type RowPlace = {
  inst: BuildingInstance
  variant: RowVariant
  key: string
}

type WalkupPlace = {
  inst: BuildingInstance
  variant: WalkupVariant
  key: string
}

type TenementPlace = {
  inst: BuildingInstance
  variant: TenementVariant
  key: string
}

function rimOf(x: number, z: number, half: number) {
  return Math.min(1, Math.hypot(x, z) / Math.max(1, half))
}

export function HousingDetailLayer({
  instances,
  halfExtent,
  visible,
  detailLevel = 'medium',
  rowMeshRevision = 0,
}: {
  instances: BuildingInstance[]
  halfExtent: number
  visible: boolean
  detailLevel?: DetailLevel
  /** Lab Apply bumps this so row meshes rebuild from buildingTypeTable. */
  rowMeshRevision?: number
}) {
  const rows = useMemo(() => {
    const out: RowPlace[] = []
    for (const inst of instances) {
      if (inst.housingKind !== 'row') continue
      const variant = rowVariantFromSeed(
        inst.plotId,
        inst.unitIndex ?? 0,
        inst.unitCount ?? 1,
        Math.max(2, Math.round(inst.stories)),
        inst.housingCorner ?? false,
      )
      out.push({
        inst,
        variant,
        key: `${rowArchetypeKey(variant)}|r${rowMeshRevision}`,
      })
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instances, rowMeshRevision])

  const walkups = useMemo(() => {
    const out: WalkupPlace[] = []
    for (const inst of instances) {
      if (inst.housingKind !== 'walkup') continue
      const rim = rimOf(inst.x, inst.z, halfExtent)
      const variant = walkupVariantFromSeed(
        inst.plotId,
        rim,
        inst.housingCorner ?? false,
        Math.max(4, Math.min(6, Math.round(inst.stories))),
      )
      out.push({
        inst,
        variant,
        key: walkupArchetypeKey(variant),
      })
    }
    return out
  }, [instances, halfExtent])

  const tenements = useMemo(() => {
    const out: TenementPlace[] = []
    for (const inst of instances) {
      if (inst.housingKind !== 'tenement') continue
      const rim = rimOf(inst.x, inst.z, halfExtent)
      const depthCue = Math.min(1, inst.depth / Math.max(1, inst.width + inst.depth))
      const variant = tenementVariantFromSeed(
        inst.plotId,
        rim,
        inst.housingCorner ?? false,
        Math.max(4, Math.min(6, Math.round(inst.stories))),
        depthCue,
      )
      out.push({
        inst,
        variant,
        key: tenementArchetypeKey(variant),
      })
    }
    return out
  }, [instances, halfExtent])

  const rowsByKey = useMemo(() => {
    const m = new Map<string, RowPlace[]>()
    for (const r of rows) {
      const list = m.get(r.key)
      if (list) list.push(r)
      else m.set(r.key, [r])
    }
    return m
  }, [rows])

  const walkupsByKey = useMemo(() => {
    const m = new Map<string, WalkupPlace[]>()
    for (const w of walkups) {
      const list = m.get(w.key)
      if (list) list.push(w)
      else m.set(w.key, [w])
    }
    return m
  }, [walkups])

  const tenementsByKey = useMemo(() => {
    const m = new Map<string, TenementPlace[]>()
    for (const t of tenements) {
      const list = m.get(t.key)
      if (list) list.push(t)
      else m.set(t.key, [t])
    }
    return m
  }, [tenements])

  if (!visible) return null

  return (
    <group>
      {[...rowsByKey.entries()].map(([key, list]) => (
        <RowArchetypeMesh key={`${key}|${rowMeshRevision}`} places={list} revision={rowMeshRevision} />
      ))}
      {[...walkupsByKey.entries()].map(([key, list]) => (
        <WalkupLodMesh
          key={key}
          places={list}
          detailLevel={detailLevel}
          halfExtent={halfExtent}
        />
      ))}
      {[...tenementsByKey.entries()].map(([key, list]) => (
        <TenementLodMesh
          key={key}
          places={list}
          detailLevel={detailLevel}
          halfExtent={halfExtent}
        />
      ))}
    </group>
  )
}

function RowArchetypeMesh({
  places,
  revision,
}: {
  places: RowPlace[]
  revision: number
}) {
  const mesh = useRef<InstancedMesh>(null)
  const dummy = useMemo(() => new Object3D(), [])
  const geo: BufferGeometry = useMemo(
    () =>
      timedRebuild('row house mesh', `archetype ${places[0]!.key}`, () =>
        rowHouseGeometryCached(places[0]!.variant),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [places[0]!.key, revision],
  )
  const cap = Math.max(4, places.length)

  useLayoutEffect(() => {
    const m = mesh.current
    if (!m) return
    const storyH = places[0]?.inst.storyHeight ?? 3
    for (let i = 0; i < places.length; i++) {
      const { inst } = places[i]!
      dummy.position.set(inst.x, inst.floorY, inst.z)
      dummy.rotation.set(0, inst.yaw, 0)
      dummy.scale.set(inst.width, storyH, inst.depth)
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    }
    m.count = places.length
    m.instanceMatrix.needsUpdate = true
  }, [places, dummy])

  return (
    <instancedMesh
      ref={mesh}
      args={[geo, undefined, cap]}
      frustumCulled
      raycast={() => null}
      castShadow={false}
      receiveShadow={false}
    >
      <meshStandardMaterial vertexColors roughness={0.82} metalness={0.04} />
    </instancedMesh>
  )
}

function WalkupLodMesh({
  places,
  detailLevel,
  halfExtent,
}: {
  places: WalkupPlace[]
  detailLevel: DetailLevel
  halfExtent: number
}) {
  const v = places[0]!.variant
  // Prebuild all three bands once — never while the camera moves.
  const geos = useMemo(
    () =>
      timedRebuild('walk-up mesh', `lod ${walkupArchetypeKey(v)}`, () => ({
        near: walkupHouseGeometryCached(v, 'near'),
        mid: walkupHouseGeometryCached(v, 'mid'),
        far: walkupHouseGeometryCached(v, 'far'),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [places[0]!.key],
  )
  return (
    <LodArchetypeMeshes
      places={places}
      detailLevel={detailLevel}
      halfExtent={halfExtent}
      geoNear={geos.near}
      geoMid={geos.mid}
      geoFar={geos.far}
    />
  )
}

function TenementLodMesh({
  places,
  detailLevel,
  halfExtent,
}: {
  places: TenementPlace[]
  detailLevel: DetailLevel
  halfExtent: number
}) {
  const v = places[0]!.variant
  const geos = useMemo(
    () =>
      timedRebuild('tenement mesh', `lod ${tenementArchetypeKey(v)}`, () => ({
        near: tenementGeometryCached(v, 'near'),
        mid: tenementGeometryCached(v, 'mid'),
        far: tenementGeometryCached(v, 'far'),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [places[0]!.key],
  )
  return (
    <LodArchetypeMeshes
      places={places}
      detailLevel={detailLevel}
      halfExtent={halfExtent}
      geoNear={geos.near}
      geoMid={geos.mid}
      geoFar={geos.far}
    />
  )
}
