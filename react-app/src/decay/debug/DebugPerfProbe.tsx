/**
 * R3F probe — only mount while Debug is on.
 * Samples frame times every frame; publishes renderer/camera ~4 Hz.
 */

import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import { Vector3, type InstancedMesh, type Material } from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { getLodTierCounts } from '../detailLod.ts'
import {
  DEBUG_TICK_MS,
  isDebugRuntimeEnabled,
  pushFrameMs,
  recordPerf,
} from './debugRuntime.ts'

const _dir = new Vector3()

const ATTR_BUDGET = 12

function countVisibleBuildingInstances(scene: {
  traverse: (fn: (o: unknown) => void) => void
}): {
  visibleInstances: number
  visibleMeshes: number
  maxAttrs: number
  attrLines: { label: string; count: number }[]
} {
  let visibleInstances = 0
  let visibleMeshes = 0
  let maxAttrs = 0
  const byKey = new Map<string, number>()
  scene.traverse((obj) => {
    const o = obj as InstancedMesh & {
      isInstancedMesh?: boolean
      visible?: boolean
      count?: number
      name?: string
      geometry?: { attributes?: Record<string, unknown>; getAttribute?: (n: string) => unknown }
      material?: Material | Material[]
      parent?: { visible?: boolean }
    }
    if (!o.isInstancedMesh || !o.visible || !o.count) return
    if (o.parent && o.parent.visible === false) return
    const wear = o.geometry?.getAttribute?.('aWear')
    const claim = o.geometry?.getAttribute?.('aClaimBands')
    if (!wear && !claim) return
    visibleMeshes += 1
    visibleInstances += o.count

    const attrs = o.geometry?.attributes ? Object.keys(o.geometry.attributes).length : 0
    if (attrs > maxAttrs) maxAttrs = attrs
    const mat = Array.isArray(o.material) ? o.material[0] : o.material
    const matKey =
      (mat && 'customProgramCacheKey' in mat && typeof mat.customProgramCacheKey === 'function'
        ? String(mat.customProgramCacheKey())
        : mat?.type) || o.name || 'wear'
    const prev = byKey.get(matKey)
    if (prev == null || attrs > prev) byKey.set(matKey, attrs)
  })
  const attrLines = [...byKey.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
  return { visibleInstances, visibleMeshes, maxAttrs, attrLines }
}

export function DebugPerfProbe() {
  const { gl, camera, controls, scene } = useThree()
  const lastPub = useRef(0)

  useFrame((_, dt) => {
    if (!isDebugRuntimeEnabled()) return
    pushFrameMs(dt * 1000)
    const now = performance.now()
    if (now - lastPub.current < DEBUG_TICK_MS) return
    lastPub.current = now

    camera.getWorldDirection(_dir)
    const orbit = controls as OrbitControlsImpl | null
    const info = gl.info
    const { visibleInstances, visibleMeshes, maxAttrs, attrLines } =
      countVisibleBuildingInstances(scene)
    const lod = getLodTierCounts()
    recordPerf({
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      visibleInstances,
      visibleMeshes,
      maxAttrs,
      attrLines,
      lodNear: lod.near,
      lodMid: lod.mid,
      lodFar: lod.far,
      camPos: [camera.position.x, camera.position.y, camera.position.z],
      camDir: [_dir.x, _dir.y, _dir.z],
      orbitEnabled: orbit ? orbit.enabled : null,
    })
  })

  return null
}

export { ATTR_BUDGET }
