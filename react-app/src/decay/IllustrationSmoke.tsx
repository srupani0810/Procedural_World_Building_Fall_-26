/**
 * Soft cream smoke puffs above factory / heavy-plant stacks.
 * One instanced sprite layer — no per-building smoke geometry.
 */

import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  CanvasTexture,
  Color,
  InstancedMesh,
  Object3D,
  AdditiveBlending,
} from 'three'
import type { BuildingInstance } from './buildings.ts'
import {
  industryVariantFromSeed,
  type IndustryVariant,
} from './industryForms.ts'

const STACK_H = 4.4
const CREAM = '#E8DEC0'

function makePuffTexture(): CanvasTexture {
  const s = 64
  const c = document.createElement('canvas')
  c.width = s
  c.height = s
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2 - 1)
  g.addColorStop(0, 'rgba(255,255,255,0.55)')
  g.addColorStop(0.35, 'rgba(232,222,192,0.35)')
  g.addColorStop(0.7, 'rgba(232,222,192,0.12)')
  g.addColorStop(1, 'rgba(232,222,192,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, s, s)
  const tex = new CanvasTexture(c)
  tex.needsUpdate = true
  return tex
}

type Puff = {
  x: number
  y: number
  z: number
  phase: number
  scale: number
}

function stackLocals(v: IndustryVariant): { lx: number; lz: number }[] {
  if (v.kind === 'factory' && v.hasStack) return [{ lx: 0.42, lz: 0.2 }]
  if (v.kind === 'heavy') {
    const xs = v.stackCount === 1 ? [0.32] : [-0.32, 0.32]
    return xs.map((lx) => ({ lx, lz: 0.28 }))
  }
  return []
}

function collectPuffs(instances: BuildingInstance[]): Puff[] {
  const out: Puff[] = []
  for (const inst of instances) {
    if (inst.part && inst.part !== 'shell') continue
    const kind = inst.industryKind
    if (kind !== 'factory' && kind !== 'heavy') continue
    const stories = Math.max(1, Math.round(inst.stories))
    const v = industryVariantFromSeed(inst.plotId, kind, stories)
    const locals = stackLocals(v)
    if (locals.length === 0) continue
    const storyH = inst.storyHeight ?? 3
    const meshStories = Math.max(1, v.stories)
    const sy = storyH * (stories / meshStories)
    const tipLocalY = meshStories + STACK_H + 0.15
    const yaw = inst.yaw
    const cos = Math.cos(yaw)
    const sin = Math.sin(yaw)
    let i = 0
    for (const { lx, lz } of locals) {
      const wx = lx * inst.width
      const wz = lz * inst.depth
      const rx = wx * cos - wz * sin
      const rz = wx * sin + wz * cos
      const baseY = inst.floorY + tipLocalY * sy
      // Two soft puffs per stack, staggered.
      for (let k = 0; k < 2; k++) {
        out.push({
          x: inst.x + rx + (k === 0 ? 0 : 0.35 * inst.width * 0.15),
          y: baseY + 0.6 + k * 1.1,
          z: inst.z + rz,
          phase: ((inst.plotId * 17 + i * 13 + k * 29) % 1000) / 1000,
          scale: 2.2 + (k === 0 ? 0.4 : 0.9),
        })
        i += 1
      }
    }
  }
  return out
}

export function IllustrationSmoke({
  instances,
  active,
}: {
  instances: BuildingInstance[]
  active: boolean
}) {
  const meshRef = useRef<InstancedMesh>(null)
  const dummy = useMemo(() => new Object3D(), [])
  const tex = useMemo(() => makePuffTexture(), [])
  const puffs = useMemo(
    () => (active ? collectPuffs(instances) : []),
    [instances, active],
  )
  const cap = Math.max(4, puffs.length)

  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh || !active) return
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i]!
      dummy.position.set(p.x, p.y, p.z)
      dummy.scale.setScalar(p.scale)
      dummy.rotation.set(0, 0, 0)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.count = puffs.length
    mesh.instanceMatrix.needsUpdate = true
  }, [puffs, active, dummy])

  useFrame(({ camera, clock }) => {
    const mesh = meshRef.current
    if (!mesh || !active || puffs.length === 0) return
    const t = clock.elapsedTime
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i]!
      const bob = Math.sin(t * 0.55 + p.phase * 6.28) * 0.35
      const drift = Math.sin(t * 0.22 + p.phase * 4.1) * 0.5
      dummy.position.set(p.x + drift, p.y + bob + t * 0.08 * (0.4 + p.phase), p.z)
      // Soft wrap so puffs stay near the stack tip.
      const lift = ((dummy.position.y - p.y) % 2.8 + 2.8) % 2.8
      dummy.position.y = p.y + lift
      dummy.scale.setScalar(p.scale * (0.9 + 0.15 * Math.sin(t * 0.7 + p.phase)))
      dummy.quaternion.copy(camera.quaternion)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  if (!active || puffs.length === 0) return null

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, cap]}
      frustumCulled={false}
      raycast={() => null}
      renderOrder={6}
      castShadow={false}
      receiveShadow={false}
    >
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial
        map={tex}
        color={new Color(CREAM)}
        transparent
        opacity={0.85}
        depthWrite={false}
        toneMapped={false}
        blending={AdditiveBlending}
      />
    </instancedMesh>
  )
}
