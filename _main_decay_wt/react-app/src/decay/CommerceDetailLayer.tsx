/**
 * Commerce meshes from the parts kit (Before palette).
 * Corner shop + main-street / downtown block + office tower.
 * Tall forms and towers use LOD bands. Deterministic.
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
  commerceArchetypeKey,
  commerceGeometryCached,
  commerceVariantFromInstance,
  type CommerceVariant,
} from './commerceForms.ts'
import {
  officeTowerArchetypeKey,
  officeTowerGeometryCached,
  officeTowerVariantFromSeed,
  type OfficeTowerVariant,
} from './officeTowerForm.ts'
import { timedRebuild } from './debug/debugRuntime.ts'

type Place = {
  inst: BuildingInstance
  variant: CommerceVariant
  key: string
}

type TowerPlace = {
  inst: BuildingInstance
  variant: OfficeTowerVariant
  key: string
}

function rimOf(x: number, z: number, half: number) {
  return Math.min(1, Math.hypot(x, z) / Math.max(1, half))
}

/** Tall commerce = main/downtown block with 3+ floors (not towers). */
function isTallCommerce(v: CommerceVariant) {
  return (
    (v.kind === 'mainBlock' || v.kind === 'downtownBlock') && v.floors >= 3
  )
}

export function CommerceDetailLayer({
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
      if (!inst.commerceKind || inst.commerceKind === 'officeTower') continue
      if (inst.part && inst.part !== 'shell') continue
      const rim = rimOf(inst.x, inst.z, halfExtent)
      const variant = commerceVariantFromInstance(
        inst.plotId,
        inst.commerceKind,
        inst.stories,
        rim,
        inst.heightField,
      )
      out.push({
        inst,
        variant,
        key: commerceArchetypeKey(variant),
      })
    }
    return out
  }, [instances, halfExtent])

  const towers = useMemo(() => {
    const out: TowerPlace[] = []
    for (const inst of instances) {
      if (inst.commerceKind !== 'officeTower') continue
      if (inst.part && inst.part !== 'shell') continue
      const variant = officeTowerVariantFromSeed(inst.plotId, inst.stories)
      out.push({
        inst,
        variant,
        key: officeTowerArchetypeKey(variant),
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

  const towersByKey = useMemo(() => {
    const m = new Map<string, TowerPlace[]>()
    for (const p of towers) {
      const list = m.get(p.key)
      if (list) list.push(p)
      else m.set(p.key, [p])
    }
    return m
  }, [towers])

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
      {[...byKey.entries()].map(([key, list]) =>
        isTallCommerce(list[0]!.variant) ? (
          <CommerceLodMesh
            key={key}
            places={list}
            detailLevel={detailLevel}
            halfExtent={halfExtent}
            {...wear}
          />
        ) : (
          <CommerceArchetypeMesh key={key} places={list} {...wear} />
        ),
      )}
      {[...towersByKey.entries()].map(([key, list]) => (
        <OfficeTowerLodMesh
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

/** Corner / short main block — always near detail (cheap). */
function CommerceArchetypeMesh({
  places,
  wearMaterial,
  wearOf,
  stageOf,
  reclaimLitOf,
  claimBandsOf,
  wearRevision = 0,
  castShadows = false,
}: { places: Place[] } & WearLookupProps) {
  const mesh = useRef<InstancedMesh>(null)
  const dummy = useMemo(() => new Object3D(), [])
  const geo: BufferGeometry = useMemo(
    () =>
      timedRebuild('commerce mesh', `archetype ${places[0]!.key}`, () =>
        commerceGeometryCached(places[0]!.variant, 'near'),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [places[0]!.key],
  )
  const cap = Math.max(4, places.length)

  useLayoutEffect(() => {
    const m = mesh.current
    if (!m) return
    const storyH = places[0]?.inst.storyHeight ?? 3
    for (let i = 0; i < places.length; i++) {
      const { inst, variant } = places[i]!
      dummy.position.set(inst.x, inst.floorY, inst.z)
      dummy.rotation.set(0, inst.yaw, 0)
      dummy.scale.set(inst.width, storyH, inst.depth)
      void variant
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
      lands[i] = 1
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
    const claimBands = new Float32Array(n * 3)
    for (let i = 0; i < places.length; i++) {
      const bands = claimBandsOf?.(places[i]!.inst.plotId) ?? { g: 0, m: 0, t: 0 }
      const o = i * 3
      claimBands[o] = bands.g
      claimBands[o + 1] = bands.m
      claimBands[o + 2] = bands.t
    }
    g.setAttribute('aClaimBands', new InstancedBufferAttribute(claimBands, 3))
  }, [places, wearOf, stageOf, reclaimLitOf, claimBandsOf, wearMaterial, wearRevision])

  return (
    <instancedMesh
      ref={mesh}
      args={[geo, wearMaterial, cap]}
      frustumCulled={false}
      raycast={() => null}
      castShadow={castShadows}
      receiveShadow={false}
    >
      {!wearMaterial ? (
        <meshStandardMaterial vertexColors roughness={0.8} metalness={0.04} />
      ) : null}
    </instancedMesh>
  )
}

function CommerceLodMesh({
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
      timedRebuild('commerce mesh', `lod ${commerceArchetypeKey(v)}`, () => ({
        near: commerceGeometryCached(v, 'near'),
        mid: commerceGeometryCached(v, 'mid'),
        far: commerceGeometryCached(v, 'far'),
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
      wallForm={places[0]?.variant.kind ?? 'mainBlock'}
    />
  )
}

function OfficeTowerLodMesh({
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
  places: TowerPlace[]
  detailLevel: DetailLevel
  halfExtent: number
} & WearLookupProps) {
  const v = places[0]!.variant
  const geos = useMemo(
    () =>
      timedRebuild('tower mesh', `lod ${officeTowerArchetypeKey(v)}`, () => ({
        near: officeTowerGeometryCached(v, 'near'),
        mid: officeTowerGeometryCached(v, 'mid'),
        far: officeTowerGeometryCached(v, 'far'),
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
      wallForm="officeTower"
    />
  )
}
