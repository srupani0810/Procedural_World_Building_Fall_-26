/**
 * Life turns off from abandoned (wear ≥ 2).
 * Chimney smoke + warm window lamps while still occupied.
 * Reclaim lit windows live on the wear shader (aReclaimLit).
 */

import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  CanvasTexture,
  Color,
  InstancedMesh,
  Object3D,
} from 'three'
import type { BuildingInstance } from './buildings.ts'
import { seedFromPlot } from './buildingWearMaterial.ts'
import {
  stageAtTime,
  type AbsenceClockParams,
  type BuildingVacateProfile,
} from './timeline.ts'

const MAX_SMOKE = 400
const MAX_LAMPS = 600

function makeSmokeTexture() {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const g = c.getContext('2d')!
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30)
  grd.addColorStop(0, 'rgba(255,255,255,0.95)')
  grd.addColorStop(0.35, 'rgba(255,255,255,0.55)')
  grd.addColorStop(0.65, 'rgba(180,180,180,0.35)')
  grd.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, 64, 64)
  const tex = new CanvasTexture(c)
  tex.needsUpdate = true
  return tex
}

export function LifeLayer({
  instances,
  timelineT,
  vacateById,
  absenceClock,
  visible,
}: {
  instances: BuildingInstance[]
  timelineT: number
  vacateById: Map<number, BuildingVacateProfile>
  absenceClock: AbsenceClockParams
  visible: boolean
}) {
  const smokeRef = useRef<InstancedMesh>(null)
  const lampRef = useRef<InstancedMesh>(null)
  const dummy = useMemo(() => new Object3D(), [])
  const smokeTex = useMemo(() => makeSmokeTexture(), [])
  const lampColor = useMemo(() => new Color('#ffd28a'), [])

  const shells = useMemo(
    () =>
      instances.filter(
        (b) =>
          b.part !== 'accent' &&
          b.part !== 'unit' &&
          (b.landUse === 'industry' ||
            b.landUse === 'commerce' ||
            b.landUse === 'civic' ||
            b.industryKind != null ||
            b.commerceKind != null),
      ),
    [instances],
  )

  useLayoutEffect(() => {
    const smoke = smokeRef.current
    const lamp = lampRef.current
    if (!smoke || !lamp) return

    let si = 0
    let li = 0

    for (const b of shells) {
      const { wear } = stageAtTime(b.plotId, timelineT, vacateById, absenceClock)
      if (wear >= 2) continue

      const h = Math.max(0.2, b.stories * b.storyHeight)

      if (
        (b.landUse === 'industry' || b.industryKind != null || b.stories >= 4) &&
        seedFromPlot(b.plotId + 7) > 0.45 &&
        si < MAX_SMOKE
      ) {
        const ox = (seedFromPlot(b.plotId) - 0.5) * b.width * 0.3
        const oz = (seedFromPlot(b.plotId + 1) - 0.5) * b.depth * 0.3
        dummy.position.set(b.x + ox, b.floorY + h + 1.2, b.z + oz)
        dummy.rotation.set(0, 0, 0)
        const s = 1.4 + seedFromPlot(b.plotId + 2) * 1.2
        dummy.scale.set(s, s * 1.4, 1)
        dummy.updateMatrix()
        smoke.setMatrixAt(si++, dummy.matrix)
      }

      if (li < MAX_LAMPS && seedFromPlot(b.plotId + 11) > 0.35) {
        const n = Math.min(2, 1 + Math.floor(seedFromPlot(b.plotId + 12) * 2))
        for (let k = 0; k < n && li < MAX_LAMPS; k++) {
          const story = 0.2 + seedFromPlot(b.plotId + k * 5) * 0.5
          const along = (seedFromPlot(b.plotId * 3 + k) - 0.5) * 0.5
          const c = Math.cos(b.yaw)
          const s = Math.sin(b.yaw)
          const fx = -0.48
          const lx = along
          const wx = b.x + lx * b.width * c + fx * b.depth * s
          const wz = b.z - lx * b.width * s + fx * b.depth * c
          dummy.position.set(wx, b.floorY + story * h, wz)
          dummy.rotation.set(0, b.yaw, 0)
          dummy.scale.set(0.35, 0.4, 0.06)
          dummy.updateMatrix()
          lamp.setMatrixAt(li, dummy.matrix)
          lamp.setColorAt(li, lampColor)
          li++
        }
      }
    }

    smoke.count = si
    smoke.instanceMatrix.needsUpdate = true
    lamp.count = li
    lamp.instanceMatrix.needsUpdate = true
    if (lamp.instanceColor) lamp.instanceColor.needsUpdate = true
  }, [shells, timelineT, vacateById, absenceClock, dummy, lampColor])

  if (!visible) return null

  return (
    <group>
      <instancedMesh
        ref={smokeRef}
        args={[undefined, undefined, MAX_SMOKE]}
        frustumCulled={false}
        raycast={() => null}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={smokeTex}
          transparent
          depthWrite={false}
          opacity={0.72}
          color="#E8DEC0"
          toneMapped={false}
        />
      </instancedMesh>
      <instancedMesh
        ref={lampRef}
        args={[undefined, undefined, MAX_LAMPS]}
        frustumCulled={false}
        raycast={() => null}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#ffd28a" toneMapped={false} />
      </instancedMesh>
    </group>
  )
}
