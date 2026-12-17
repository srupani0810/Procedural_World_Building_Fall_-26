/**
 * Warm window lamps on settled-stage lots only.
 * Industry smoke lives in IllustrationSmoke (illustration view).
 */

import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { Color, InstancedMesh, Object3D } from 'three'
import type { BuildingInstance } from './buildings.ts'
import { seedFromPlot } from './buildingWearMaterial.ts'
import {
  stageAtTime,
  type AbsenceClockParams,
  type BuildingVacateProfile,
} from './timeline.ts'

const MAX_LAMPS = 600
/** Hide lamps below this ortho zoom (far + mid city plate). */
const LAMP_MIN_ZOOM = 2.0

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
  const lampRef = useRef<InstancedMesh>(null)
  const dummy = useMemo(() => new Object3D(), [])
  const lampColor = useMemo(() => new Color('#E8B86A'), [])
  const countRef = useRef(0)

  const shells = useMemo(
    () =>
      instances.filter(
        (b) =>
          b.part !== 'accent' &&
          b.part !== 'unit' &&
          (b.landUse === 'industry' ||
            b.landUse === 'commerce' ||
            b.landUse === 'civic' ||
            b.landUse === 'housing' ||
            b.industryKind != null ||
            b.commerceKind != null),
      ),
    [instances],
  )

  useLayoutEffect(() => {
    const lamp = lampRef.current
    if (!lamp) return

    let li = 0

    for (const b of shells) {
      const { stage } = stageAtTime(b.plotId, timelineT, vacateById, absenceClock)
      // Settled-stage lots only — not floating mid-air glow for every shell.
      if (stage !== 'settled') continue
      if (li >= MAX_LAMPS) break
      if (seedFromPlot(b.plotId + 11) <= 0.4) continue

      const h = Math.max(0.2, b.stories * b.storyHeight)
      const n = Math.min(2, 1 + Math.floor(seedFromPlot(b.plotId + 12) * 2))
      for (let k = 0; k < n && li < MAX_LAMPS; k++) {
        // Attach to a mid-facade window cell (front face).
        const story = 0.25 + seedFromPlot(b.plotId + k * 5) * 0.45
        const along = (seedFromPlot(b.plotId * 3 + k) - 0.5) * 0.55
        const c = Math.cos(b.yaw)
        const s = Math.sin(b.yaw)
        const fx = -0.5
        const lx = along
        const wx = b.x + lx * b.width * c + fx * b.depth * s
        const wz = b.z - lx * b.width * s + fx * b.depth * c
        dummy.position.set(wx, b.floorY + story * h, wz)
        dummy.rotation.set(0, b.yaw, 0)
        // Small warm window pane, flush to facade.
        dummy.scale.set(0.16, 0.2, 0.03)
        dummy.updateMatrix()
        lamp.setMatrixAt(li, dummy.matrix)
        lamp.setColorAt(li, lampColor)
        li++
      }
    }

    countRef.current = li
    lamp.count = li
    lamp.instanceMatrix.needsUpdate = true
    if (lamp.instanceColor) lamp.instanceColor.needsUpdate = true
  }, [shells, timelineT, vacateById, absenceClock, dummy, lampColor])

  useFrame(({ camera }) => {
    const lamp = lampRef.current
    if (!lamp || !visible) return
    const ortho = camera as { isOrthographicCamera?: boolean; zoom?: number }
    const zoom = ortho.isOrthographicCamera ? (ortho.zoom ?? 1) : 99
    // Hide at far + mid city plate; only near/close framing.
    lamp.count = zoom < LAMP_MIN_ZOOM ? 0 : countRef.current
  })

  if (!visible) return null

  return (
    <instancedMesh
      ref={lampRef}
      args={[undefined, undefined, MAX_LAMPS]}
      frustumCulled={false}
      raycast={() => null}
      renderOrder={4}
      castShadow={false}
      receiveShadow={false}
    >
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial color="#E8B86A" toneMapped={false} transparent opacity={0.92} />
    </instancedMesh>
  )
}
