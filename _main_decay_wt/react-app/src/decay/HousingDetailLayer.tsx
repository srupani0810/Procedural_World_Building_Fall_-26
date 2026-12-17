/**
 * Detailed housing meshes from the parts kit (Before palette).
 * Row + walk-up + tenement. LOD: near / mid / far by camera distance.
 * Detail level only changes band thresholds — no city rebuild.
 */

import { useMemo } from 'react'
import type { BuildingInstance } from './buildings.ts'
import type { DetailLevel } from './detailLod.ts'
import { LodArchetypeMeshes } from './LodArchetypeMesh.tsx'
import type { WearLookupProps } from './wearLookup.ts'
import {
  ROW_MESH_STORIES,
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
  wearMaterial,
  wearOf,
  stageOf,
  reclaimLitOf,
  claimBandsOf,
  wearRevision = 0,
  castShadows = false,
}: {
  instances: BuildingInstance[]
  halfExtent: number
  visible: boolean
  detailLevel?: DetailLevel
  /** Lab Apply bumps this so row meshes rebuild from buildingTypeTable. */
  rowMeshRevision?: number
} & WearLookupProps) {
  const rows = useMemo(() => {
    const out: RowPlace[] = []
    for (const inst of instances) {
      if (inst.housingKind !== 'row') continue
      // Accents/sheds must never get the full house kit (FE / tanks at shed height).
      if (inst.part === 'accent') continue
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
      if (inst.part === 'accent') continue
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
      if (inst.part === 'accent') continue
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

  const wear: WearLookupProps = {
    wearMaterial,
    wearOf,
    stageOf,
    reclaimLitOf,
    claimBandsOf,
    wearRevision,
    castShadows,
  }

  return (
    <group>
      {[...rowsByKey.entries()].map(([key, list]) => (
        <RowLodMesh
          key={`${key}|${rowMeshRevision}`}
          places={list}
          revision={rowMeshRevision}
          detailLevel={detailLevel}
          halfExtent={halfExtent}
          {...wear}
        />
      ))}
      {[...walkupsByKey.entries()].map(([key, list]) => (
        <WalkupLodMesh
          key={key}
          places={list}
          detailLevel={detailLevel}
          halfExtent={halfExtent}
          {...wear}
        />
      ))}
      {[...tenementsByKey.entries()].map(([key, list]) => (
        <TenementLodMesh
          key={key}
          places={list}
          detailLevel={detailLevel}
          halfExtent={halfExtent}
          {...wear}
        />
      ))}
    </group>
  )
}

function RowLodMesh({
  places,
  revision,
  detailLevel,
  halfExtent,
  wearMaterial,
  wearOf,
  stageOf,
  reclaimLitOf,
  claimBandsOf,
  wearRevision = 0,
  castShadows = false,
}: {
  places: RowPlace[]
  revision: number
  detailLevel: DetailLevel
  halfExtent: number
} & WearLookupProps) {
  const v = places[0]!.variant
  const geos = useMemo(
    () =>
      timedRebuild('row house mesh', `lod ${places[0]!.key}`, () => ({
        near: rowHouseGeometryCached(v, 'near'),
        mid: rowHouseGeometryCached(v, 'mid'),
        far: rowHouseGeometryCached(v, 'far'),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [places[0]!.key, revision],
  )
  return (
    <LodArchetypeMeshes
      places={places}
      detailLevel={detailLevel}
      halfExtent={halfExtent}
      geoNear={geos.near}
      geoMid={geos.mid}
      geoFar={geos.far}
      scaleY={(inst) => {
        const storyH = inst.storyHeight ?? 3
        const live = Math.max(2, Math.round(inst.stories ?? ROW_MESH_STORIES))
        return storyH * (live / ROW_MESH_STORIES)
      }}
      wearMaterial={wearMaterial}
      wearOf={wearOf}
      stageOf={stageOf}
      reclaimLitOf={reclaimLitOf}
      claimBandsOf={claimBandsOf}
      wearRevision={wearRevision}
      castShadows={castShadows}
      wallForm="row"
    />
  )
}

function WalkupLodMesh({
  places,
  detailLevel,
  halfExtent,
  wearMaterial,
  wearOf,
  stageOf,
  reclaimLitOf,
  claimBandsOf,
  wearRevision = 0,
  castShadows = false,
}: {
  places: WalkupPlace[]
  detailLevel: DetailLevel
  halfExtent: number
} & WearLookupProps) {
  const v = places[0]!.variant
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
      wearMaterial={wearMaterial}
      wearOf={wearOf}
      stageOf={stageOf}
      reclaimLitOf={reclaimLitOf}
      claimBandsOf={claimBandsOf}
      wearRevision={wearRevision}
      castShadows={castShadows}
      wallForm="walkup"
    />
  )
}

function TenementLodMesh({
  places,
  detailLevel,
  halfExtent,
  wearMaterial,
  wearOf,
  stageOf,
  reclaimLitOf,
  claimBandsOf,
  wearRevision = 0,
  castShadows = false,
}: {
  places: TenementPlace[]
  detailLevel: DetailLevel
  halfExtent: number
} & WearLookupProps) {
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
      wearMaterial={wearMaterial}
      wearOf={wearOf}
      stageOf={stageOf}
      reclaimLitOf={reclaimLitOf}
      claimBandsOf={claimBandsOf}
      wearRevision={wearRevision}
      castShadows={castShadows}
      wallForm="tenement"
    />
  )
}
