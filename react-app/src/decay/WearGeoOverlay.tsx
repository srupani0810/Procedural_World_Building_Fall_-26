/**
 * Geometry weathering overlays — boards / rust streaks / roof void / plants.
 * Same three InstancedMeshes (draw-call count unchanged). Instance colors
 * distinguish boards vs rust vs moss plants. Never removes the building.
 */

import { useLayoutEffect, useMemo, useRef } from 'react'
import { Color, InstancedBufferAttribute, InstancedMesh, Object3D } from 'three'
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
import { yearsFromWear, mechanismAmt } from './weatheringYears.ts'
import { MOSS_MID, RUST_STREAK, MEADOW_GROUND } from './decayPalette.ts'

const MAX_BOARD = 2400
const MAX_ROOF = 800

const COL_BOARD = new Color('#C99A6B')
const COL_RUST = new Color(RUST_STREAK)
const COL_MOSS = new Color(MOSS_MID)
const COL_MEADOW = new Color(MEADOW_GROUND)
const COL_ROOF = new Color('#3A4468')
const COL_DEBRIS = new Color('#6B2A18')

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

function isIndustryLot(b: BuildingInstance) {
  return b.landUse === 'industry' || b.landUse === 'yard'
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

    if (!board.instanceColor) {
      board.instanceColor = new InstancedBufferAttribute(
        new Float32Array(MAX_BOARD * 3),
        3,
      )
    }
    if (!roof.instanceColor) {
      roof.instanceColor = new InstancedBufferAttribute(
        new Float32Array(MAX_ROOF * 3),
        3,
      )
    }
    if (!debris.instanceColor) {
      debris.instanceColor = new InstancedBufferAttribute(
        new Float32Array(MAX_BOARD * 3),
        3,
      )
    }

    let bi = 0
    let ri = 0
    let di = 0

    for (const b of shells) {
      const { wear, stage } = stageAtTime(
        b.plotId,
        timelineT,
        vacateById,
        absenceClock,
      )
      const fail = exposedFailSide(b.x, b.z, b.yaw)
      const face = failFace(fail)
      const h = Math.max(0.2, b.stories * b.storyHeight)
      const claim = claimById.get(b.plotId)
      const industry = isIndustryLot(b)
      const housing = b.landUse === 'housing'
      const abandonedPlus = stage === 'abandoned' || stage === 'reclaimed'

      // Abandoned+: vertical rust streaks under sills / on industry stacks (trim geo).
      if (abandonedPlus && stage !== 'reclaimed' && bi < MAX_BOARD && !housing) {
        const nStreak = industry
          ? Math.min(4, 2 + Math.floor(seedFromPlot(b.plotId + 11) * 2.5))
          : seedFromPlot(b.plotId + 11) > 0.55
            ? 1
            : 0
        for (let k = 0; k < nStreak && bi < MAX_BOARD; k++) {
          const along = (seedFromPlot(b.plotId * 19 + k) - 0.5) * 0.7
          const story = 0.12 + seedFromPlot(b.plotId + k * 7) * 0.45
          const w = worldFromLocal(
            b,
            face.x * 0.99 + (fail === 1 || fail === 3 ? 0 : along),
            story - 0.5,
            face.z * 0.99 + (fail === 0 || fail === 2 ? 0 : along),
          )
          const streakH = h * (industry ? 0.28 : 0.16)
          dummy.position.set(w.x, w.y - streakH * 0.25, w.z)
          dummy.rotation.set(0, b.yaw + face.yaw, 0)
          dummy.scale.set(0.045, streakH, 0.04)
          dummy.updateMatrix()
          board.setMatrixAt(bi, dummy.matrix)
          board.setColorAt(bi, COL_RUST)
          bi++
        }
      }

      // Boarded windows — abandoned stage; skip claimed bands.
      if (stage === 'abandoned' && bi < MAX_BOARD) {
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
          board.setMatrixAt(bi, dummy.matrix)
          board.setColorAt(bi, COL_BOARD)
          bi++
        }
      }

      const years = yearsFromWear(wear)
      const ivyAmt = abandonedPlus ? mechanismAmt(years, 'ivy') : 0
      const saplingAmt = abandonedPlus ? mechanismAmt(years, 'saplings') : 0

      // Ivy columns (15y+) — stage-gated; height ∝ absence age; industry leads.
      if (ivyAmt > 0.15 && bi < MAX_BOARD && !housing) {
        const ivyN = Math.min(
          3,
          1 + Math.floor(seedFromPlot(b.plotId + 29) * (1 + ivyAmt * 2)),
        )
        for (let k = 0; k < ivyN && bi < MAX_BOARD; k++) {
          const along = (seedFromPlot(b.plotId * 23 + k) - 0.5) * 0.6
          const w = worldFromLocal(
            b,
            face.x * 0.95 + (fail === 1 || fail === 3 ? 0 : along),
            -0.42,
            face.z * 0.95 + (fail === 0 || fail === 2 ? 0 : along),
          )
          const ivyH = h * (0.15 + ivyAmt * 0.55)
          dummy.position.set(w.x, b.floorY + ivyH * 0.5, w.z)
          dummy.rotation.set(0, b.yaw + face.yaw, 0)
          dummy.scale.set(0.08, ivyH, 0.05)
          dummy.updateMatrix()
          board.setMatrixAt(bi, dummy.matrix)
          board.setColorAt(bi, COL_MOSS)
          bi++
        }
      }

      // Roof / yard plants (20y+) — stage-gated big biology.
      if (abandonedPlus && (saplingAmt > 0.2 || stage === 'reclaimed')) {
        const plantChance =
          (housing ? 0.28 : industry ? 0.72 : 0.45) * Math.max(0.35, saplingAmt)
        if (seedFromPlot(b.plotId + 61) < plantChance && di < MAX_BOARD) {
          const nPlant = housing
            ? 1
            : Math.min(3, 1 + Math.floor(seedFromPlot(b.plotId + 8) * 2.2))
          for (let s = 0; s < nPlant && di < MAX_BOARD; s++) {
            const along = (seedFromPlot(b.plotId * 31 + s) - 0.5) * 0.55
            const onRoof = seedFromPlot(b.plotId + s * 5) > 0.35
            dummy.position.set(
              b.x + Math.cos(b.yaw) * along * b.width * 0.35,
              onRoof ? b.floorY + h * 0.98 : b.floorY + 0.15,
              b.z + Math.sin(b.yaw) * along * b.width * 0.35,
            )
            dummy.rotation.set(0, b.yaw, 0)
            const size = onRoof ? 0.18 + seedFromPlot(b.plotId + s) * 0.14 : 0.22
            dummy.scale.set(size * 0.55, size * (onRoof ? 1.4 : 0.7), size * 0.55)
            dummy.updateMatrix()
            debris.setMatrixAt(di, dummy.matrix)
            debris.setColorAt(di, onRoof ? COL_MOSS : COL_MEADOW)
            di++
          }
        }

        // Industry yard meadow patches (ground cue without new draw calls).
        if (industry && di < MAX_BOARD && seedFromPlot(b.plotId + 77) > 0.25) {
          const patches = Math.min(2, 1 + Math.floor(seedFromPlot(b.plotId + 2) * 2))
          for (let s = 0; s < patches && di < MAX_BOARD; s++) {
            const along = (seedFromPlot(b.plotId * 41 + s) - 0.5) * 0.85
            const w = worldFromLocal(
              b,
              face.x * 0.7 + (fail === 1 || fail === 3 ? 0 : along),
              -0.48,
              face.z * 0.7 + (fail === 0 || fail === 2 ? 0 : along),
            )
            dummy.position.set(w.x, b.floorY + 0.04, w.z)
            dummy.rotation.set(0, b.yaw, 0)
            const size = 0.45 + seedFromPlot(b.plotId + s * 3) * 0.35
            dummy.scale.set(size, 0.05, size * 0.7)
            dummy.updateMatrix()
            debris.setMatrixAt(di, dummy.matrix)
            debris.setColorAt(di, COL_MEADOW)
            di++
          }
        }
      }

      // Missing roof section — wear ≥ 3.0 (shell remains; localized only).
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
          roof.setMatrixAt(ri, dummy.matrix)
          roof.setColorAt(ri, COL_ROOF)
          ri++
        }
        if (wear < 2.85) {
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
            debris.setMatrixAt(di, dummy.matrix)
            debris.setColorAt(di, COL_DEBRIS)
            di++
          }
        }
      }
    }

    board.count = bi
    board.instanceMatrix.needsUpdate = true
    if (board.instanceColor) board.instanceColor.needsUpdate = true
    roof.count = ri
    roof.instanceMatrix.needsUpdate = true
    if (roof.instanceColor) roof.instanceColor.needsUpdate = true
    debris.count = di
    debris.instanceMatrix.needsUpdate = true
    if (debris.instanceColor) debris.instanceColor.needsUpdate = true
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
        <meshStandardMaterial color="#ffffff" roughness={0.92} metalness={0.02} />
      </instancedMesh>
      <instancedMesh
        ref={roofRef}
        args={[undefined, undefined, MAX_ROOF]}
        frustumCulled={false}
        raycast={() => null}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" roughness={0.95} metalness={0.02} />
      </instancedMesh>
      <instancedMesh
        ref={debrisRef}
        args={[undefined, undefined, MAX_BOARD]}
        frustumCulled={false}
        raycast={() => null}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" roughness={0.94} metalness={0.02} />
      </instancedMesh>
    </group>
  )
}
