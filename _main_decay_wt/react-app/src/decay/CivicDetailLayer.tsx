/**
 * Civic meshes from the parts kit (Before cream/stone + lavender roof).
 * 6 seeded variants × LOD bands. Deterministic.
 */

import { useMemo } from 'react'
import type { BuildingInstance } from './buildings.ts'
import type { DetailLevel } from './detailLod.ts'
import { LodArchetypeMeshes } from './LodArchetypeMesh.tsx'
import type { WearLookupProps } from './wearLookup.ts'
import {
  civicArchetypeKey,
  civicGeometryCached,
  civicVariantForKind,
  type CivicKind,
  type CivicVariant,
} from './civicForms.ts'
import { timedRebuild } from './debug/debugRuntime.ts'

type Place = {
  inst: BuildingInstance
  variant: CivicVariant
  key: string
}

export function CivicDetailLayer({
  instances,
  halfExtent,
  visible,
  detailLevel = 'medium',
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
} & WearLookupProps) {
  void halfExtent
  const places = useMemo(() => {
    const out: Place[] = []
    for (const inst of instances) {
      if (inst.landUse !== 'civic') continue
      if (inst.part && inst.part !== 'shell') continue
      const kind = (inst.civicKind ?? 'townHall') as CivicKind
      const variant = civicVariantForKind(kind)
      out.push({
        inst,
        variant,
        key: civicArchetypeKey(variant),
      })
    }
    return out
  }, [instances])

  const byKey = useMemo(() => {
    const m = new Map<string, Place[]>()
    for (const p of places) {
      const list = m.get(p.key)
      if (list) list.push(p)
      else m.set(p.key, [p])
    }
    return m
  }, [places])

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
      {[...byKey.entries()].map(([key, list]) => (
        <CivicLodMesh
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

function CivicLodMesh({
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
  places: Place[]
  detailLevel: DetailLevel
  halfExtent: number
} & WearLookupProps) {
  const v = places[0]!.variant
  const geos = useMemo(
    () =>
      timedRebuild('civic mesh', `lod ${civicArchetypeKey(v)}`, () => ({
        near: civicGeometryCached(v, 'near'),
        mid: civicGeometryCached(v, 'mid'),
        far: civicGeometryCached(v, 'far'),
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
      wallForm="civic"
    />
  )
}
