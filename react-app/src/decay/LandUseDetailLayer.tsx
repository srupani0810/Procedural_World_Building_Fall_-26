/**
 * Stage 6 — land-use ground detail as ≤8 shared InstancedMeshes.
 * Frustum / cell culling; far LOD collapses to pad tint only.
 * Wear / claim via existing wearOf path (no new vertex attributes).
 */

import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Object3D,
  type BufferGeometry,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { BuildingInstance } from './buildings.ts'
import type { PlotCityFields } from './cityFields.ts'
import {
  LOD_CELL_DIV,
  lodCellCenter,
  projectedHeightPx,
} from './detailLod.ts'
import type { HeightFn } from './directionField.ts'
import type { PlotLandUse } from './landUse.ts'
import { buildLandUseDetail, formatLuTraces } from './landUseDetailBuild.ts'
import {
  LU_FAR_PX,
  LU_GROUND,
  LU_KINDS,
  fenceSegmentKept,
  type LuKind,
} from './landUseDetailRules.ts'
import type { MorphPlot } from './morphology.ts'
import type { RoadNetworkParams } from './params.ts'
import type { RoadGraph } from './roadGraph.ts'

function makeTreeGeo(): BufferGeometry {
  const trunk = new CylinderGeometry(0.07, 0.1, 0.55, 5, 1)
  trunk.translate(0, 0.28, 0)
  const crown = new CylinderGeometry(0.05, 0.42, 0.7, 6, 1)
  crown.translate(0, 0.85, 0)
  const merged = mergeGeometries([trunk, crown], false)
  trunk.dispose()
  crown.dispose()
  return merged ?? new BoxGeometry(0.4, 1.1, 0.4)
}

function makeLampGeo(): BufferGeometry {
  const pole = new BoxGeometry(0.07, 2.2, 0.07)
  pole.translate(0, 1.1, 0)
  const head = new BoxGeometry(0.35, 0.12, 0.18)
  head.translate(0.12, 2.15, 0)
  const merged = mergeGeometries([pole, head], false)
  pole.dispose()
  head.dispose()
  return merged ?? new BoxGeometry(0.1, 2.2, 0.1)
}

function hexColor(hex: string, out: Color) {
  return out.set(hex)
}

function wearPadHex(base: string, tone: 0 | 1 | 2, wear: number, claimed: boolean): string {
  if (claimed || wear < 1.05) return base
  if (wear < 2.05) {
    if (tone === 2) return LU_GROUND.earth
    // Abandoned: grass over paving → plum / lavender tint.
    return wear < 1.55 ? LU_GROUND.greenLit : LU_GROUND.plum
  }
  // Reclaimed: scrub dominates.
  return tone === 2 ? LU_GROUND.earth : LU_GROUND.lav
}

export function LandUseDetailLayer({
  plots,
  instances,
  landUseById,
  cityFieldsById,
  graph,
  roads,
  heightAt,
  halfExtent,
  visible,
  wearOf,
  claimOf,
  wearRevision = 0,
}: {
  plots: MorphPlot[]
  instances: BuildingInstance[]
  landUseById?: ReadonlyMap<number, PlotLandUse>
  cityFieldsById?: ReadonlyMap<number, PlotCityFields>
  graph?: RoadGraph
  roads: RoadNetworkParams
  heightAt: HeightFn
  halfExtent: number
  visible: boolean
  wearOf?: (plotId: number) => number
  /** True when plot is shell-claimed (tidy yard/forecourt). */
  claimOf?: (plotId: number) => boolean
  wearRevision?: number
}) {
  const { camera, size } = useThree()
  const dummy = useMemo(() => new Object3D(), [])
  const color = useMemo(() => new Color(), [])
  const mats = useMemo(() => {
    const m: Record<LuKind, MeshBasicMaterial> = {} as Record<LuKind, MeshBasicMaterial>
    for (const k of LU_KINDS) {
      m[k] = new MeshBasicMaterial({
        color: '#ffffff',
        toneMapped: false,
        fog: true,
      })
    }
    return m
  }, [])
  const geos = useMemo(() => {
    return {
      pad: new BoxGeometry(1, 1, 1),
      fence: new BoxGeometry(1, 1, 1),
      tree: makeTreeGeo(),
      lamp: makeLampGeo(),
      strip: new BoxGeometry(1, 1, 1),
      mark: new BoxGeometry(1, 1, 1),
      crate: new BoxGeometry(1, 1, 1),
      rail: new BoxGeometry(1, 1, 1),
    } as Record<LuKind, BufferGeometry>
  }, [])

  const built = useMemo(
    () =>
      buildLandUseDetail({
        plots,
        instances,
        landUseById,
        cityFieldsById,
        graph,
        roads,
        heightAt,
        halfExtent,
      }),
    [
      plots,
      instances,
      landUseById,
      cityFieldsById,
      graph,
      roads,
      heightAt,
      halfExtent,
    ],
  )

  useLayoutEffect(() => {
    ;(window as unknown as { __decayLuTraces?: string }).__decayLuTraces =
      formatLuTraces(built.traces, 3)
    ;(window as unknown as { __decayLuCounts?: Record<string, number> }).__decayLuCounts =
      Object.fromEntries(LU_KINDS.map((k) => [k, built.byKind[k].length]))
  }, [built])

  const padRef = useRef<InstancedMesh>(null)
  const fenceRef = useRef<InstancedMesh>(null)
  const treeRef = useRef<InstancedMesh>(null)
  const lampRef = useRef<InstancedMesh>(null)
  const stripRef = useRef<InstancedMesh>(null)
  const markRef = useRef<InstancedMesh>(null)
  const crateRef = useRef<InstancedMesh>(null)
  const railRef = useRef<InstancedMesh>(null)
  const meshRef = useMemo(
    () =>
      ({
        pad: padRef,
        fence: fenceRef,
        tree: treeRef,
        lamp: lampRef,
        strip: stripRef,
        mark: markRef,
        crate: crateRef,
        rail: railRef,
      }) as Record<LuKind, RefObject<InstancedMesh | null>>,
    [],
  )
  const caps = useMemo(() => {
    const c: Record<LuKind, number> = {} as Record<LuKind, number>
    for (const k of LU_KINDS) c[k] = Math.max(4, built.byKind[k].length)
    return c
  }, [built])

  const cellVisible = useRef(new Uint8Array(LOD_CELL_DIV * LOD_CELL_DIV))
  const farOnly = useRef(false)
  const scratch = useMemo(() => new Matrix4(), [])

  useFrame(() => {
    if (!visible) return
    const canvasH = Math.max(1, size.height)
    const dist = Math.hypot(camera.position.x, camera.position.y, camera.position.z)
    const padPx = projectedHeightPx(camera, 1, dist, canvasH)
    farOnly.current = padPx < LU_FAR_PX

    const cells = cellVisible.current
    cells.fill(0)
    for (let cell = 0; cell < cells.length; cell++) {
      const c = lodCellCenter(cell, halfExtent)
      const d = Math.hypot(c.x - camera.position.x, c.z - camera.position.z)
      const px = projectedHeightPx(camera, 8, Math.max(8, d), canvasH)
      if (px >= LU_FAR_PX * 0.45 || d < halfExtent * 0.55) cells[cell] = 1
    }

    for (const kind of LU_KINDS) {
      const mesh = meshRef[kind].current
      if (!mesh) continue
      const list = built.byKind[kind]
      let written = 0
      const hideProps = farOnly.current && kind !== 'pad'
      for (let i = 0; i < list.length; i++) {
        const inst = list[i]!
        if (!cells[inst.cell]) continue
        if (hideProps) continue
        const wear = inst.plotId >= 0 && wearOf ? wearOf(inst.plotId) : 0
        const claimed = inst.plotId >= 0 && claimOf ? claimOf(inst.plotId) : false
        const tidyWear = claimed ? Math.min(wear, 0.85) : wear

        if (kind === 'fence' && !fenceSegmentKept(inst.fenceIndex, tidyWear)) {
          continue
        }

        let sx = inst.sx
        let sy = inst.sy
        let sz = inst.sz
        let yaw = inst.yaw
        let tip = 0
        let hex = inst.hex

        if (kind === 'pad') {
          hex = wearPadHex(inst.hex, inst.tone, tidyWear, claimed)
          if (tidyWear >= 2.2 && inst.tone !== 2) {
            sy = Math.max(sy, 0.07)
            hex = LU_GROUND.greenDeep
          }
        } else if (kind === 'tree') {
          const grow = tidyWear >= 2 ? 1.35 : tidyWear >= 1.5 ? 1.15 : 1
          sx *= grow
          sy *= grow
          sz *= grow
          hex = tidyWear >= 2 ? LU_GROUND.crownTall : LU_GROUND.crown
        } else if (kind === 'crate' && inst.tippable && tidyWear >= 1.8) {
          tip = tidyWear >= 2.4 ? 1.1 : 0.55
          yaw += tip * 0.35
        } else if (kind === 'fence' && tidyWear >= 2.4) {
          hex = LU_GROUND.fenceGone
          sy *= 0.55
        }

        dummy.position.set(inst.x, inst.y, inst.z)
        dummy.rotation.set(tip * 0.5, yaw, tip * 0.25)
        dummy.scale.set(sx, sy, sz)
        dummy.updateMatrix()
        mesh.setMatrixAt(written, dummy.matrix)
        mesh.setColorAt(written, hexColor(hex, color))
        written++
      }
      scratch.makeScale(0, 0, 0)
      for (let i = written; i < caps[kind]; i++) {
        mesh.setMatrixAt(i, scratch)
      }
      mesh.count = Math.max(written, 1)
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
    }
    void wearRevision
  })

  if (!visible) return null

  return (
    <group>
      <instancedMesh
        ref={padRef}
        args={[geos.pad, mats.pad, caps.pad]}
        frustumCulled
        raycast={() => null}
      />
      <instancedMesh
        ref={fenceRef}
        args={[geos.fence, mats.fence, caps.fence]}
        frustumCulled
        raycast={() => null}
      />
      <instancedMesh
        ref={treeRef}
        args={[geos.tree, mats.tree, caps.tree]}
        frustumCulled
        raycast={() => null}
      />
      <instancedMesh
        ref={lampRef}
        args={[geos.lamp, mats.lamp, caps.lamp]}
        frustumCulled
        raycast={() => null}
      />
      <instancedMesh
        ref={stripRef}
        args={[geos.strip, mats.strip, caps.strip]}
        frustumCulled
        raycast={() => null}
      />
      <instancedMesh
        ref={markRef}
        args={[geos.mark, mats.mark, caps.mark]}
        frustumCulled
        raycast={() => null}
      />
      <instancedMesh
        ref={crateRef}
        args={[geos.crate, mats.crate, caps.crate]}
        frustumCulled
        raycast={() => null}
      />
      <instancedMesh
        ref={railRef}
        args={[geos.rail, mats.rail, caps.rail]}
        frustumCulled
        raycast={() => null}
      />
    </group>
  )
}

/** Triangle estimate helper for budgets (unit box = 12 tris). */
export function estimateLuTriangles(counts: Record<string, number>): number {
  const treeTris = 5 * 2 * 2 + 6 * 2 * 2 // rough cylinder
  const lampTris = 12 + 12
  return (
    (counts.pad ?? 0) * 12 +
    (counts.fence ?? 0) * 12 +
    (counts.tree ?? 0) * treeTris +
    (counts.lamp ?? 0) * lampTris +
    (counts.strip ?? 0) * 12 +
    (counts.mark ?? 0) * 12 +
    (counts.crate ?? 0) * 12 +
    (counts.rail ?? 0) * 12
  )
}
