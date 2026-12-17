/**
 * Industry + rail-yard meshes from the parts kit (Before city palette).
 * LOD: near = all parts; mid = body + roof + stack; far = box.
 */

import { useMemo } from 'react'
import type { BuildingInstance } from './buildings.ts'
import type { DetailLevel } from './detailLod.ts'
import { LodArchetypeMeshes } from './LodArchetypeMesh.tsx'
import {
  industryArchetypeKey,
  industryGeometryCached,
  industryVariantFromSeed,
  type IndustryVariant,
} from './industryForms.ts'
import { timedRebuild } from './debug/debugRuntime.ts'
import type { WearLookupProps } from './wearLookup.ts'

type Place = {
  inst: BuildingInstance
  variant: IndustryVariant
  key: string
  form: string
}

function wallFormOf(kind: IndustryVariant['kind']): string {
  if (kind === 'heavy') return 'heavyPlant'
  if (kind === 'rail') return 'railYard'
  return kind
}

export function IndustryDetailLayer({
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
  const places = useMemo(() => {
    const out: Place[] = []
    for (const inst of instances) {
      if (!inst.industryKind) continue
      if (inst.part && inst.part !== 'shell') continue
      const variant = industryVariantFromSeed(
        inst.plotId,
        inst.industryKind,
        Math.max(1, Math.round(inst.stories)),
      )
      out.push({
        inst,
        variant,
        key: industryArchetypeKey(variant),
        form: wallFormOf(variant.kind),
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
        <IndustryLodMesh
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

function IndustryLodMesh({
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
      timedRebuild('industry mesh', `lod ${industryArchetypeKey(v)}`, () => ({
        near: industryGeometryCached(v, 'near'),
        mid: industryGeometryCached(v, 'mid'),
        far: industryGeometryCached(v, 'far'),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [places[0]!.key],
  )

  const meshStories = v.stories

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
        const live = Math.max(1, Math.round(inst.stories ?? meshStories))
        return storyH * (live / Math.max(1, meshStories))
      }}
      wearMaterial={wearMaterial}
      wearOf={wearOf}
      stageOf={stageOf}
      reclaimLitOf={reclaimLitOf}
      claimBandsOf={claimBandsOf}
      wearRevision={wearRevision}
      castShadows={castShadows}
      wallForm={places[0]!.form}
    />
  )
}
