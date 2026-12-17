/**
 * Geometry weathering overlays — prebuilt boards / roof void / debris by wear.
 * Claimed floor bands: boards come off (shader adoption only — no annex geometry).
 * Local, capped, late. Never removes the building. Deterministic.
 */

import { useLayoutEffect, useMemo, useRef } from 'react'
import { InstancedMesh, Object3D } from 'three'
import type { BuildingInstance } from './buildings.ts'
import { exposedFailSide } from './materiality.ts'
import { seedFromPlot } from './buildingWearMaterial.ts'
import {
  bandAtRelY,
  isBandClaimed,
  type ShellClaim,
} from './reuse.ts'
import {
  stageAtTime,
  type AbsenceClockParams,
  type BuildingVacateProfile,
} from './timeline.ts'

const MAX_BOARD = 2400
const MAX_ROOF = 800

function failFace(fail: number) {
  if (fail === 1) return { x: 0.52, z: 0, yaw: Math.PI * 0.5 }
  if (fail === 3) return { x: -0.52, z: 0, yaw: -Math.PI * 0.5 }
  if (fail === 2) return { x: 0, z: 0.52, yaw: Math.PI }
  return { x: 0, z: -0.52, yaw: 0 }
}

function worldFromLocal(
  b: BuildingInstance,
  lx: number,
  ly: number,
  lz: number,
) {
  const c = Math.cos(b.yaw)
  const s = Math.sin(b.yaw)
  const h = Math.max(0.2, b.stories * b.storyHeight)
  return {
    x: b.x + lx * b.width * c + lz * b.depth * s,
    y: b.floorY + (ly + 0.5) * h,
    z: b.z - lx * b.width * s + lz * b.depth * c,
  }
}

export function WearGeoOverlay({
  instances,
  timelineT,
  vacateById,
  absenceClock,
  shellClaims = [],
  visible,
}: {
  instances: BuildingInstance[]
  timelineT: number
  vacateById: Map<number, BuildingVacateProfile>
  absenceClock: AbsenceClockParams
  shellClaims?: ShellClaim[]
  visible: boolean
}) {
  const boardRef = useRef<InstancedMesh>(null)
  const roofRef = useRef<InstancedMesh>(null)
  const debrisRef = useRef<InstancedMesh>(null)
  const dummy = useMemo(() => new Object3D(), [])

  const shells = useMemo(
    () => instances.filter((b) => b.part !== 'accent' && b.part !== 'unit'),
    [instances],
  )

  const claimById = useMemo(() => {
    const m = new Map<number, ShellClaim>()
    for (const c of shellClaims) m.set(c.plotId, c)
    return m
  }, [shellClaims])

  useLayoutEffect(() => {
    const board = boardRef.current
    const roof = roofRef.current
    const debris = debrisRef.current
    if (!board || !roof || !debris) return

    let bi = 0
    let ri = 0
    let di = 0

    for (const b of shells) {
      const { wear } = stageAtTime(b.plotId, timelineT, vacateById, absenceClock)
      const fail = exposedFailSide(b.x, b.z, b.yaw)
      const face = failFace(fail)
      const h = Math.max(0.2, b.stories * b.storyHeight)
      const claim = claimById.get(b.plotId)

      // Boarded windows — wear ≥ 2.5; skip bands that are claimed (boards come off).
      if (wear >= 2.5 && bi < MAX_BOARD) {
        const nBoard = Math.min(3, 1 + Math.floor(seedFromPlot(b.plotId + 5) * 2.5))
        for (let k = 0; k < nBoard && bi < MAX_BOARD; k++) {
          const along = (seedFromPlot(b.plotId * 13 + k) - 0.5) * 0.55
          const story = 0.15 + seedFromPlot(b.plotId + k * 9) * 0.55
          if (isBandClaimed(claim, bandAtRelY(story))) continue
          const w = worldFromLocal(
            b,
            face.x * 0.98 + (fail === 1 || fail === 3 ? 0 : along),
            story - 0.5,
            face.z * 0.98 + (fail === 0 || fail === 2 ? 0 : along),
          )
          const bw = Math.min(b.width, b.depth) * 0.22
          const bh = h * 0.18
          dummy.position.set(w.x, w.y, w.z)
          dummy.rotation.set(0, b.yaw + face.yaw, 0)
          dummy.scale.set(bw, bh, 0.04)
          dummy.updateMatrix()
          board.setMatrixAt(bi++, dummy.matrix)
        }
      }

      // Missing roof section + ground debris — wear ≥ 3.0 (wear only, not claim props).
      if (wear >= 3.0) {
        if (ri < MAX_ROOF && !isBandClaimed(claim, 'top')) {
          const along = (seedFromPlot(b.plotId + 41) - 0.5) * 0.35
          dummy.position.set(
            b.x + Math.cos(b.yaw) * along * b.width * 0.4,
            b.floorY + h * 0.92,
            b.z + Math.sin(b.yaw) * along * b.width * 0.4,
          )
          dummy.rotation.set(0.05, b.yaw, 0.03)
          dummy.scale.set(b.width * 0.35, h * 0.08, b.depth * 0.4)
          dummy.updateMatrix()
          roof.setMatrixAt(ri++, dummy.matrix)
        }
        const scraps = Math.min(3, 1 + Math.floor(seedFromPlot(b.plotId + 3) * 2))
        for (let s = 0; s < scraps && di < MAX_BOARD; s++) {
          const along = (seedFromPlot(b.plotId * 17 + s) - 0.5) * 0.7
          const w = worldFromLocal(
            b,
            face.x * 0.55 + (fail === 1 || fail === 3 ? 0 : along),
            -0.48,
            face.z * 0.55 + (fail === 0 || fail === 2 ? 0 : along),
          )
          const size = 0.22 + seedFromPlot(b.plotId + s * 3) * 0.2
          dummy.position.set(w.x, b.floorY + size * 0.3, w.z)
          dummy.rotation.set(0, b.yaw + 0.2, 0)
          dummy.scale.set(size, size * 0.4, size * 0.65)
          dummy.updateMatrix()
          debris.setMatrixAt(di++, dummy.matrix)
        }
      }
    }

    board.count = bi
    board.instanceMatrix.needsUpdate = true
    roof.count = ri
    roof.instanceMatrix.needsUpdate = true
    debris.count = di
    debris.instanceMatrix.needsUpdate = true
  }, [shells, timelineT, vacateById, absenceClock, claimById, dummy])

  if (!visible) return null

  return (
    <group>
      <instancedMesh
        ref={boardRef}
        args={[undefined, undefined, MAX_BOARD]}
        frustumCulled={false}
        raycast={() => null}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#C99A6B" roughness={0.92} metalness={0.02} />
      </instancedMesh>
      <instancedMesh
        ref={roofRef}
        args={[undefined, undefined, MAX_ROOF]}
        frustumCulled={false}
        raycast={() => null}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#3A4468" roughness={0.95} metalness={0.02} />
      </instancedMesh>
      <instancedMesh
        ref={debrisRef}
        args={[undefined, undefined, MAX_BOARD]}
        frustumCulled={false}
        raycast={() => null}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#6B2A18" roughness={0.94} metalness={0.02} />
      </instancedMesh>
    </group>
  )
}
