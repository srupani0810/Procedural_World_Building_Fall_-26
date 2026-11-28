/**
 * Detailed housing meshes from the parts kit (Before palette).
 * Row + walk-up + tenement. LOD: near / mid / far by camera distance.
 * Detail level only changes band thresholds — no city rebuild.
 */

import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  InstancedBufferAttribute,
  InstancedMesh,
  Object3D,
  type BufferGeometry,
} from 'three'
import type { BuildingInstance } from './buildings.ts'
import type { DetailLevel } from './detailLod.ts'
import { LodArchetypeMeshes } from './LodArchetypeMesh.tsx'
import type { WearLookupProps } from './wearLookup.ts'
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
  wearMaterial,
  wearOf,
  stageOf,
  reclaimLitOf,
  claimBandsOf,
  wearRevision = 0,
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
  }

  return (
    <group>
      {[...rowsByKey.entries()].map(([key, list]) => (
        <RowArchetypeMesh
          key={`${key}|${rowMeshRevision}`}
          places={list}
          revision={rowMeshRevision}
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

function landIdx(lu: BuildingInstance['landUse']): number {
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

function RowArchetypeMesh({
  places,
  revision,
  wearMaterial,
  wearOf,
  stageOf,
  reclaimLitOf,
  claimBandsOf,
  wearRevision = 0,
}: {
  places: RowPlace[]
  revision: number
} & WearLookupProps) {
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

  useLayoutEffect(() => {
    const m = mesh.current
    if (!m || !wearOf || !wearMaterial) return
    const n = Math.max(places.length, 1)
    const wears = new Float32Array(n)
    const stages = new Float32Array(n)
    const lands = new Float32Array(n)
    const seeds = new Float32Array(n)
    const fails = new Float32Array(n)
    const matIds = new Float32Array(n)
    const lit = new Float32Array(n)
    for (let i = 0; i < places.length; i++) {
      const { inst } = places[i]!
      wears[i] = wearOf(inst.plotId)
      stages[i] = stageOf?.(inst.plotId) ?? 0
      lands[i] = landIdx(inst.landUse)
      seeds[i] = ((inst.plotId * 2654435761) >>> 0) / 4294967295
      lit[i] = reclaimLitOf?.(inst.plotId) ?? 0
    }
    const g = m.geometry
    g.setAttribute('aWear', new InstancedBufferAttribute(wears, 1))
    g.setAttribute('aStage', new InstancedBufferAttribute(stages, 1))
    g.setAttribute('aLandUse', new InstancedBufferAttribute(lands, 1))
    g.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 1))
    g.setAttribute('aFailSide', new InstancedBufferAttribute(fails, 1))
    g.setAttribute('aMatId', new InstancedBufferAttribute(matIds, 1))
    g.setAttribute('aReclaimLit', new InstancedBufferAttribute(lit, 1))
    const claimG = new Float32Array(n)
    const claimM = new Float32Array(n)
    const claimT = new Float32Array(n)
    for (let i = 0; i < places.length; i++) {
      const bands = claimBandsOf?.(places[i]!.inst.plotId) ?? { g: 0, m: 0, t: 0 }
      claimG[i] = bands.g
      claimM[i] = bands.m
      claimT[i] = bands.t
    }
    g.setAttribute('aClaimG', new InstancedBufferAttribute(claimG, 1))
    g.setAttribute('aClaimM', new InstancedBufferAttribute(claimM, 1))
    g.setAttribute('aClaimT', new InstancedBufferAttribute(claimT, 1))
  }, [places, wearOf, stageOf, reclaimLitOf, claimBandsOf, wearMaterial, wearRevision])

  return (
    <instancedMesh
      ref={mesh}
      args={[geo, wearMaterial, cap]}
      frustumCulled
      raycast={() => null}
      castShadow={false}
      receiveShadow={false}
    >
      {!wearMaterial ? (
        <meshStandardMaterial vertexColors roughness={0.82} metalness={0.04} />
      ) : null}
    </instancedMesh>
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
    />
  )
}
