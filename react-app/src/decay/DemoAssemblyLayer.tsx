/**
 * P2/P3 assembly + adoption overlays — dedicated instanced meshes (≤6 draws, +6 max).
 * No new city vertex attributes. Cel flat colors. Deterministic timing.
 * Claim: BUILD_ORDER_FROM_GRAMMAR. Adopt: scaffold → deck → patches → lit windows.
 */

import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  Color,
  DoubleSide,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from 'three'
import {
  ADOPT_ORDER_FROM_GRAMMAR,
  BUILD_ORDER_FROM_GRAMMAR,
  type AgentAction,
} from './demoAgent.ts'

export type AssemblyJob = {
  plotId: number
  kind: 'claim' | 'adopt'
  x: number
  z: number
  yaw: number
  width: number
  depth: number
  floorY: number
  stories: number
  storyHeight: number
  startMs: number
  durationMs: number
  landUse?: string
}

const MAX_JOBS = 6
const MAX_PARTS = 48

/** Fresh cel palette — bright contrast vs grunge city. */
const COL_FACADE = new Color('#FFE8C8')
const COL_WINDOW = new Color('#5AD4E8')
const COL_LAMP = new Color('#FFF3A0')
const COL_SMOKE = new Color('#D8E0E8')
const COL_SCAFF = new Color('#E8C84A')
const COL_PATCH = new Color('#FFD9A0')

const _m = new Matrix4()
const _p = new Vector3()
const _s = new Vector3()
const _q = new Quaternion()
const _y = new Vector3(0, 1, 0)

function easeOutCubic(t: number): number {
  const u = Math.max(0, Math.min(1, t))
  return 1 - (1 - u) ** 3
}

function setBox(
  mesh: InstancedMesh,
  i: number,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  yaw: number,
) {
  _p.set(x, y, z)
  _s.set(Math.max(0.02, sx), Math.max(0.02, sy), Math.max(0.02, sz))
  _q.setFromAxisAngle(_y, yaw)
  _m.compose(_p, _q, _s)
  mesh.setMatrixAt(i, _m)
}

export function DemoAssemblyLayer({
  jobs,
  nowMs,
}: {
  jobs: AssemblyJob[]
  /** Wall-clock ms; when 0, use performance.now via useFrame. */
  nowMs?: number
}) {
  const active = useMemo(() => jobs.slice(-MAX_JOBS), [jobs])
  const bodyRef = useRef<InstancedMesh>(null)
  const glassRef = useRef<InstancedMesh>(null)
  const scaffRef = useRef<InstancedMesh>(null)
  const patchRef = useRef<InstancedMesh>(null)
  const lampRef = useRef<InstancedMesh>(null)
  const smokeRef = useRef<InstancedMesh>(null)

  const bodyMat = useMemo(
    () =>
      new MeshLambertMaterial({
        color: COL_FACADE,
        flatShading: true,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    [],
  )
  const glassMat = useMemo(
    () =>
      new MeshLambertMaterial({
        color: COL_WINDOW,
        flatShading: true,
        emissive: COL_WINDOW,
        emissiveIntensity: 0.55,
      }),
    [],
  )
  const lampMat = useMemo(
    () =>
      new MeshLambertMaterial({
        color: COL_LAMP,
        flatShading: true,
        emissive: COL_LAMP,
        emissiveIntensity: 0.85,
      }),
    [],
  )
  const smokeMat = useMemo(
    () =>
      new MeshLambertMaterial({
        color: COL_SMOKE,
        flatShading: true,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    [],
  )
  const scaffMat = useMemo(
    () =>
      new MeshLambertMaterial({
        color: COL_SCAFF,
        flatShading: true,
        side: DoubleSide,
      }),
    [],
  )
  const patchMat = useMemo(
    () =>
      new MeshLambertMaterial({
        color: COL_PATCH,
        flatShading: true,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    [],
  )

  useLayoutEffect(() => {
    for (const m of [bodyRef, glassRef, scaffRef, patchRef, lampRef, smokeRef]) {
      const mesh = m.current
      if (!mesh) continue
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      mesh.count = 0
    }
  }, [])

  useFrame(() => {
    const body = bodyRef.current
    const glass = glassRef.current
    const scaff = scaffRef.current
    const patch = patchRef.current
    const lamp = lampRef.current
    const smoke = smokeRef.current
    if (!body || !glass || !scaff || !patch || !lamp || !smoke) return
    const now = nowMs && nowMs > 0 ? nowMs : performance.now()
    let bi = 0
    let gi = 0
    let si = 0
    let pi = 0
    let li = 0
    let mi = 0
    const order = BUILD_ORDER_FROM_GRAMMAR

    for (const job of active) {
      const t = easeOutCubic((now - job.startMs) / Math.max(1, job.durationMs))
      if (t <= 0) continue
      const w = job.width
      const d = job.depth
      const sh = job.storyHeight
      const stories = Math.max(1, job.stories)
      const h = stories * sh
      const yaw = job.yaw
      const fx = job.x
      const fz = job.z
      const fy = job.floorY

      if (job.kind === 'adopt') {
        // Weathered shell + debris untouched — overlays only (ADOPT_ORDER_FROM_GRAMMAR).
        const adopt = ADOPT_ORDER_FROM_GRAMMAR
        // Scaffold poles + planks first.
        if (t > 0.05 && si + 8 < MAX_PARTS) {
          const poleH =
            h * Math.min(1, t / Math.max(0.05, adopt.scaffold)) + 0.4
          const inset = 0.55
          const corners = [
            [w * inset, d * inset],
            [-w * inset, d * inset],
            [w * inset, -d * inset],
            [-w * inset, -d * inset],
          ] as const
          for (const [lx, lz] of corners) {
            const wx = fx + Math.cos(yaw) * lx - Math.sin(yaw) * lz
            const wz = fz + Math.sin(yaw) * lx + Math.cos(yaw) * lz
            setBox(scaff, si++, wx, fy + poleH * 0.5, wz, 0.08, poleH, 0.08, 0)
          }
          // Planks
          if (t > adopt.scaffold * 0.55) {
            setBox(
              scaff,
              si++,
              fx,
              fy + Math.min(h, poleH) * 0.55,
              fz,
              w * 1.05,
              0.06,
              0.12,
              yaw,
            )
            setBox(
              scaff,
              si++,
              fx,
              fy + Math.min(h, poleH) * 0.85,
              fz,
              0.12,
              0.06,
              d * 1.05,
              yaw,
            )
          }
        }
        // New roof deck / story on top.
        if (t > adopt.scaffold && bi < MAX_PARTS) {
          const rise = easeOutCubic(
            (t - adopt.scaffold) / (adopt.deck - adopt.scaffold),
          )
          setBox(
            body,
            bi++,
            fx,
            fy + h + sh * 0.35 * rise,
            fz,
            w * 0.92,
            sh * 0.55 * rise,
            d * 0.92,
            yaw,
          )
        }
        // Patch panels into damaged areas (fresh palette).
        if (t > adopt.deck && pi + 3 < MAX_PARTS) {
          const pAmt = easeOutCubic(
            (t - adopt.deck) / (adopt.patches - adopt.deck),
          )
          setBox(
            patch,
            pi++,
            fx + Math.cos(yaw) * (w * 0.48),
            fy + h * 0.55,
            fz + Math.sin(yaw) * (w * 0.48),
            0.06,
            sh * 0.7 * pAmt,
            d * 0.28,
            yaw,
          )
          setBox(
            patch,
            pi++,
            fx - Math.cos(yaw) * (w * 0.2),
            fy + h * 0.78,
            fz - Math.sin(yaw) * (w * 0.2),
            w * 0.35,
            0.08,
            0.06,
            yaw,
          )
        }
        // Lit windows + small sign — inhabited.
        if (t > adopt.patches && gi + 2 < MAX_PARTS) {
          setBox(
            glass,
            gi++,
            fx + Math.cos(yaw) * (w * 0.51),
            fy + sh * 1.2,
            fz + Math.sin(yaw) * (w * 0.51),
            0.05,
            sh * 0.35,
            d * 0.18,
            yaw,
          )
          setBox(
            patch,
            pi++,
            fx,
            fy + h + sh * 0.7,
            fz + Math.cos(yaw + Math.PI / 2) * (d * 0.52),
            w * 0.25,
            0.12,
            0.04,
            yaw,
          )
        }
        continue
      }

      // —— New claim assembly (BUILD_ORDER_FROM_GRAMMAR) ——
      if (t >= 0 && bi < MAX_PARTS) {
        // Foundation
        const fAmt = easeOutCubic(Math.min(1, t / order.foundation))
        if (fAmt > 0.02) {
          setBox(
            body,
            bi++,
            fx,
            fy + 0.06 * fAmt,
            fz,
            w * 1.02,
            0.12 * fAmt,
            d * 1.02,
            yaw,
          )
        }
      }
      // Floor plates story by story
      if (t > order.foundation && bi + stories < MAX_PARTS) {
        const floorT =
          (t - order.foundation) / (order.floors - order.foundation)
        const nShow = Math.min(
          stories,
          Math.max(1, Math.ceil(easeOutCubic(floorT) * stories)),
        )
        for (let s = 0; s < nShow; s++) {
          const local = easeOutCubic(
            Math.min(1, floorT * stories - s),
          )
          if (local < 0.05) continue
          setBox(
            body,
            bi++,
            fx,
            fy + sh * (s + 0.5) * local,
            fz,
            w * 0.96,
            sh * 0.92 * local,
            d * 0.96,
            yaw,
          )
        }
      }
      // Facade panels bay by bay (thin front slabs)
      if (t > order.floors && bi + 4 < MAX_PARTS) {
        const facT = (t - order.floors) / (order.facade - order.floors)
        const bays = 3
        const nBay = Math.min(bays, Math.ceil(easeOutCubic(facT) * bays))
        for (let b = 0; b < nBay; b++) {
          const u = (b + 0.5) / bays - 0.5
          const slide = easeOutCubic(Math.min(1, facT * bays - b))
          const lx = u * w * 0.85
          const ox = Math.cos(yaw) * (w * 0.5 * slide)
          const oz = Math.sin(yaw) * (w * 0.5 * slide)
          setBox(
            body,
            bi++,
            fx + Math.cos(yaw) * lx + ox * 0.15,
            fy + h * 0.45,
            fz + Math.sin(yaw) * lx + oz * 0.15,
            w / bays - 0.08,
            h * 0.85 * slide,
            0.08,
            yaw,
          )
        }
      }
      // Windows
      if (t > order.facade && gi + stories * 2 < MAX_PARTS) {
        const winT = (t - order.facade) / (order.windows - order.facade)
        if (easeOutCubic(winT) > 0.2) {
          for (let s = 0; s < stories; s++) {
            setBox(
              glass,
              gi++,
              fx + Math.cos(yaw) * (w * 0.5),
              fy + sh * (s + 0.55),
              fz + Math.sin(yaw) * (w * 0.5),
              0.05,
              sh * 0.35,
              d * 0.22,
              yaw,
            )
          }
        }
      }
      // Roof
      if (t > order.windows && bi < MAX_PARTS) {
        const rAmt = easeOutCubic(
          (t - order.windows) / (order.roof - order.windows),
        )
        if (rAmt > 0.05) {
          setBox(
            body,
            bi++,
            fx,
            fy + h + 0.08 * rAmt,
            fz,
            w * 1.04,
            0.14 * rAmt,
            d * 1.04,
            yaw,
          )
        }
      }
      // Props (chimney / awning)
      if (t > order.roof && bi + 2 < MAX_PARTS) {
        const pAmt = easeOutCubic(
          (t - order.roof) / (order.props - order.roof),
        )
        if (pAmt > 0.1) {
          setBox(
            body,
            bi++,
            fx + Math.cos(yaw) * (w * 0.25),
            fy + h + sh * 0.35 * pAmt,
            fz + Math.sin(yaw) * (w * 0.25),
            0.22,
            sh * 0.55 * pAmt,
            0.22,
            yaw,
          )
          if (job.landUse === 'commerce' || job.landUse === 'industry') {
            setBox(
              body,
              bi++,
              fx + Math.cos(yaw) * (w * 0.52),
              fy + sh * 0.35,
              fz + Math.sin(yaw) * (w * 0.52),
              w * 0.4,
              0.06,
              0.35 * pAmt,
              yaw,
            )
          }
        }
      }
      // Lamps on (+ industry smoke) — BUILD_ORDER lamps phase
      if (t > order.props && li + 2 < MAX_PARTS) {
        const lAmt = easeOutCubic(
          (t - order.props) / Math.max(0.01, order.lamps - order.props),
        )
        if (lAmt > 0.15) {
          setBox(
            lamp,
            li++,
            fx + Math.cos(yaw) * (w * 0.48),
            fy + sh * 0.85,
            fz + Math.sin(yaw) * (w * 0.48),
            0.1,
            0.1 * lAmt,
            0.1,
            yaw,
          )
          setBox(
            lamp,
            li++,
            fx - Math.cos(yaw) * (w * 0.42),
            fy + h * 0.55,
            fz - Math.sin(yaw) * (w * 0.42),
            0.08,
            0.08 * lAmt,
            0.08,
            yaw,
          )
          if (job.landUse === 'industry' && mi + 2 < MAX_PARTS) {
            const puff = 0.35 + 0.55 * lAmt
            setBox(
              smoke,
              mi++,
              fx + Math.cos(yaw) * (w * 0.25),
              fy + h + sh * (0.6 + 0.5 * lAmt),
              fz + Math.sin(yaw) * (w * 0.25),
              puff,
              puff * 0.7,
              puff,
              yaw,
            )
            setBox(
              smoke,
              mi++,
              fx + Math.cos(yaw) * (w * 0.2),
              fy + h + sh * (1.1 + 0.6 * lAmt),
              fz + Math.sin(yaw) * (w * 0.2),
              puff * 0.75,
              puff * 0.55,
              puff * 0.75,
              yaw,
            )
          }
        }
      }
    }

    body.count = bi
    glass.count = gi
    scaff.count = si
    patch.count = pi
    lamp.count = li
    smoke.count = mi
    body.instanceMatrix.needsUpdate = true
    glass.instanceMatrix.needsUpdate = true
    scaff.instanceMatrix.needsUpdate = true
    patch.instanceMatrix.needsUpdate = true
    lamp.instanceMatrix.needsUpdate = true
    smoke.instanceMatrix.needsUpdate = true
  })

  return (
    <group name="demo-assembly">
      <instancedMesh ref={bodyRef} args={[undefined, undefined, MAX_PARTS]} castShadow={false} receiveShadow={false} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <primitive object={bodyMat} attach="material" />
      </instancedMesh>
      <instancedMesh ref={glassRef} args={[undefined, undefined, MAX_PARTS]} castShadow={false} receiveShadow={false} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <primitive object={glassMat} attach="material" />
      </instancedMesh>
      <instancedMesh ref={scaffRef} args={[undefined, undefined, MAX_PARTS]} castShadow={false} receiveShadow={false} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <primitive object={scaffMat} attach="material" />
      </instancedMesh>
      <instancedMesh ref={patchRef} args={[undefined, undefined, MAX_PARTS]} castShadow={false} receiveShadow={false} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <primitive object={patchMat} attach="material" />
      </instancedMesh>
      <instancedMesh ref={lampRef} args={[undefined, undefined, MAX_PARTS]} castShadow={false} receiveShadow={false} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <primitive object={lampMat} attach="material" />
      </instancedMesh>
      <instancedMesh ref={smokeRef} args={[undefined, undefined, MAX_PARTS]} castShadow={false} receiveShadow={false} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <primitive object={smokeMat} attach="material" />
      </instancedMesh>
    </group>
  )
}

export function jobFromClaimAction(
  action: Extract<AgentAction, { kind: 'claim' }>,
  geom: {
    yaw: number
    width: number
    depth: number
    floorY: number
    storyHeight: number
  },
  startMs: number,
  durationMs: number,
): AssemblyJob {
  return {
    plotId: action.plotId,
    kind: 'claim',
    x: action.x,
    z: action.z,
    yaw: geom.yaw,
    width: geom.width,
    depth: geom.depth,
    floorY: geom.floorY,
    stories: action.stories,
    storyHeight: geom.storyHeight,
    startMs,
    durationMs,
    landUse: action.landUse,
  }
}

export function jobFromAdoptAction(
  action: Extract<AgentAction, { kind: 'adopt' | 'add' }>,
  geom: {
    yaw: number
    width: number
    depth: number
    floorY: number
    stories: number
    storyHeight: number
  },
  startMs: number,
  durationMs: number,
): AssemblyJob {
  return {
    plotId: action.plotId,
    kind: 'adopt',
    x: action.x,
    z: action.z,
    yaw: geom.yaw,
    width: geom.width,
    depth: geom.depth,
    floorY: geom.floorY,
    stories: geom.stories,
    storyHeight: geom.storyHeight,
    startMs,
    durationMs,
  }
}
