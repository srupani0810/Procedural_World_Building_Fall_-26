/**
 * Industry + rail-yard meshes from the parts kit (Before city palette).
 * Params from buildingTypeTable via industryForms.
 */

import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  InstancedBufferAttribute,
  InstancedMesh,
  Object3D,
  type BufferGeometry,
} from 'three'
import type { BuildingInstance } from './buildings.ts'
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
}

export function IndustryDetailLayer({
  instances,
  visible,
  wearMaterial,
  wearOf,
  stageOf,
  reclaimLitOf,
  claimBandsOf,
  wearRevision = 0,
}: {
  instances: BuildingInstance[]
  visible: boolean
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
  }

  return (
    <group>
      {[...byKey.entries()].map(([key, list]) => (
        <IndustryArchetypeMesh key={key} places={list} {...wear} />
      ))}
    </group>
  )
}

function IndustryArchetypeMesh({
  places,
  wearMaterial,
  wearOf,
  stageOf,
  reclaimLitOf,
  claimBandsOf,
  wearRevision = 0,
}: { places: Place[] } & WearLookupProps) {
  const mesh = useRef<InstancedMesh>(null)
  const dummy = useMemo(() => new Object3D(), [])
  const geo: BufferGeometry = useMemo(
    () =>
      timedRebuild('industry mesh', `archetype ${places[0]!.key}`, () =>
        industryGeometryCached(places[0]!.variant),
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
      lands[i] = 0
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
      frustumCulled={false}
      raycast={() => null}
      castShadow={false}
      receiveShadow={false}
    >
      {!wearMaterial ? (
        <meshStandardMaterial vertexColors roughness={0.84} metalness={0.06} />
      ) : null}
    </instancedMesh>
  )
}
