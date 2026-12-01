/**
 * Illustration-view industry smoke plumes.
 * Streaming ribbons of squashed icosphere lobes + ink outline hulls.
 * Motion uses wall-clock elapsed time (not the timeline). 2 draw calls.
 */

import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  BackSide,
  Color,
  IcosahedronGeometry,
  InstancedMesh,
  Object3D,
  ShaderMaterial,
  Vector3,
} from 'three'
import type { BuildingInstance } from './buildings.ts'
import {
  industryVariantFromSeed,
  type IndustryVariant,
} from './industryForms.ts'
import {
  stageAtTime,
  type AbsenceClockParams,
  type BuildingVacateProfile,
  type LotStage,
} from './timeline.ts'

/** Flip to false only as a last-resort kill switch. */
export const SMOKE_ENABLED = true

const CREAM = new Color('#EFE6D2')
const UNDERSIDE = new Color('#B9B0C4')
const OUTLINE = new Color('#3A2523')

/** Shared wind — mostly horizontal, slight rise (reference trails sideways). */
const WIND0 = new Vector3(1, 0.14, 0.1).normalize()

const LOBE_LIFE = 7.2
const LOBES_FULL = 7
const LOBES_THIN = 3
const FAR_ORTHO_ZOOM = 1.15
/** Local shaft width in industry mesh space (indBandedStack tip ~0.12–0.14). */
const STACK_LOCAL_W = 0.14

type Emitter = {
  x: number
  y: number
  z: number
  width: number
  seed: number
  /** 1 = full plume, <1 = abandoned thinning. */
  strength: number
  plotId: number
}

type LobeSlot = {
  emitter: number
  index: number
  phase: number
}

function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

function stackLocals(v: IndustryVariant): { lx: number; lz: number }[] {
  if (v.kind === 'factory' && v.hasStack) return [{ lx: 0.42, lz: 0.18 }]
  if (v.kind === 'heavy') {
    const xs = v.stackCount === 1 ? [0.32] : [-0.32, 0.32]
    return xs.map((lx) => ({ lx, lz: 0.28 }))
  }
  return []
}

function emissionStrength(stage: LotStage): number {
  // New: full. Settled: continues. Abandoned-onset: thins away. Reclaimed: cold stacks.
  if (stage === 'reclaimed') return 0
  if (stage === 'abandoned') return 0.06
  if (stage === 'settled') return 0.85
  return 1
}

/**
 * World tip of an indBandedStack: local (lx,lz) on footprint, tip Y =
 * floorY + (meshStories + stackH + lip) * scaleY.
 */
function tipWorld(
  inst: BuildingInstance,
  lx: number,
  lz: number,
  stackH: number,
  meshStories: number,
): { x: number; y: number; z: number; width: number } {
  const live = Math.max(1, Math.round(inst.stories))
  const storyH = inst.storyHeight ?? 3
  const meshS = Math.max(1, meshStories)
  const sy = storyH * (live / meshS)
  const cos = Math.cos(inst.yaw)
  const sin = Math.sin(inst.yaw)
  const wx = lx * inst.width
  const wz = lz * inst.depth
  const rx = wx * cos - wz * sin
  const rz = wx * sin + wz * cos
  // Cap lip top: y0 + height + 0.03 + half lip (0.03) ≈ height + 0.06.
  const tipLocalY = meshS + stackH + 0.06
  const y = inst.floorY + tipLocalY * sy
  const width = Math.max(0.55, Math.min(1.4, STACK_LOCAL_W * inst.width))
  return { x: inst.x + rx, y, z: inst.z + rz, width }
}

function collectEmitters(
  instances: BuildingInstance[],
  timelineT: number,
  vacateById: Map<number, BuildingVacateProfile>,
  absenceClock: AbsenceClockParams,
): Emitter[] {
  const out: Emitter[] = []
  for (const inst of instances) {
    if (inst.part && inst.part !== 'shell') continue
    const kind = inst.industryKind
    // Only factory / heavy stacks — no roof vents, no warehouse wisps.
    if (kind !== 'factory' && kind !== 'heavy') continue

    const { stage } = stageAtTime(
      inst.plotId,
      timelineT,
      vacateById,
      absenceClock,
    )
    const strength = emissionStrength(stage)
    if (strength <= 0) continue

    const liveStories = Math.max(1, Math.round(inst.stories))
    const v = industryVariantFromSeed(inst.plotId, kind, liveStories)
    const locals = stackLocals(v)
    if (locals.length === 0) continue

    const meshStories = Math.max(1, v.stories)
    const stackH = 2.8 + meshStories * 0.85
    let ei = 0
    for (const { lx, lz } of locals) {
      const tip = tipWorld(inst, lx, lz, stackH, meshStories)
      // Guard: never emit at origin / underground.
      if (!Number.isFinite(tip.x) || !Number.isFinite(tip.y) || !Number.isFinite(tip.z)) {
        continue
      }
      if (tip.y < inst.floorY + 1) continue
      out.push({
        x: tip.x,
        y: tip.y,
        z: tip.z,
        width: tip.width,
        seed: hash01(inst.plotId * 19.1 + ei * 7.3),
        strength,
        plotId: inst.plotId,
      })
      ei += 1
    }
  }
  return out
}

function buildSlots(emitters: Emitter[]): LobeSlot[] {
  const slots: LobeSlot[] = []
  for (let e = 0; e < emitters.length; e++) {
    const em = emitters[e]!
    const n = em.strength < 0.5 ? LOBES_THIN : LOBES_FULL
    for (let i = 0; i < n; i++) {
      slots.push({
        emitter: e,
        index: i,
        phase: (i + em.seed) / n,
      })
    }
  }
  return slots
}

function makeLobeMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uCream: { value: CREAM.clone() },
      uUnder: { value: UNDERSIDE.clone() },
      uLightDir: { value: new Vector3(0.4, 0.9, 0.2).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      void main() {
        mat4 im = modelMatrix * instanceMatrix;
        vN = normalize(mat3(im) * normal);
        gl_Position = projectionMatrix * viewMatrix * im * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uCream;
      uniform vec3 uUnder;
      uniform vec3 uLightDir;
      varying vec3 vN;
      void main() {
        vec3 n = normalize(vN);
        float ndl = clamp(dot(n, uLightDir), 0.0, 1.0);
        float band = ndl < 0.33 ? 0.0 : (ndl < 0.66 ? 0.5 : 1.0);
        float up = clamp(n.y * 0.7 + 0.25, 0.0, 1.0);
        vec3 base = mix(uUnder, uCream, up);
        vec3 col = mix(base * 0.72, base, band);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    transparent: false,
    depthWrite: true,
    toneMapped: false,
  })
}

function makeOutlineMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uColor: { value: OUTLINE.clone() },
      uGrow: { value: 0.1 },
    },
    side: BackSide,
    vertexShader: /* glsl */ `
      uniform float uGrow;
      void main() {
        vec3 p = position + normal * uGrow;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }
    `,
    transparent: false,
    depthWrite: true,
    toneMapped: false,
  })
}

export function IllustrationSmoke({
  instances,
  active,
  timelineT = 0,
  vacateById,
  absenceClock,
}: {
  instances: BuildingInstance[]
  active: boolean
  timelineT?: number
  vacateById?: Map<number, BuildingVacateProfile>
  absenceClock?: AbsenceClockParams
}) {
  const lobeRef = useRef<InstancedMesh>(null)
  const outlineRef = useRef<InstancedMesh>(null)
  const dummy = useMemo(() => new Object3D(), [])
  const outlineDummy = useMemo(() => new Object3D(), [])
  const tmp = useMemo(() => new Vector3(), [])
  const wind = useMemo(() => WIND0.clone(), [])
  const smokeTime = useRef(0)

  const vacate = vacateById ?? emptyVacate
  const clockParams = absenceClock ?? emptyAbsence

  const emitters = useMemo(
    () =>
      active && SMOKE_ENABLED
        ? collectEmitters(instances, timelineT, vacate, clockParams)
        : [],
    [instances, active, timelineT, vacate, clockParams],
  )
  const slots = useMemo(() => buildSlots(emitters), [emitters])
  const cap = Math.max(8, slots.length)

  useLayoutEffect(() => {
    const w = window as unknown as {
      __decaySmokeReport?: { chimneys: number; plumes: number; lobes: number }
    }
    w.__decaySmokeReport = {
      chimneys: emitters.length,
      plumes: emitters.length,
      lobes: slots.length,
    }
  }, [emitters, slots])

  const geo = useMemo(() => new IcosahedronGeometry(0.5, 0), [])
  const lobeMat = useMemo(() => makeLobeMaterial(), [])
  const outlineMat = useMemo(() => makeOutlineMaterial(), [])

  useLayoutEffect(() => {
    return () => {
      geo.dispose()
      lobeMat.dispose()
      outlineMat.dispose()
    }
  }, [geo, lobeMat, outlineMat])

  const frameMsRef = useRef(16)
  useFrame(({ camera, clock }, dt) => {
    if (typeof document !== 'undefined' && document.hidden) return
    // Still-frame / lodtrace verify: freeze plume motion so pixel diffs measure buildings only.
    try {
      if (
        (window as unknown as { __decayFreezeFx?: boolean }).__decayFreezeFx
      ) {
        return
      }
    } catch {
      /* ignore */
    }
    const lobes = lobeRef.current
    const outlines = outlineRef.current
    if (!lobes || !outlines || !active || !SMOKE_ENABLED || slots.length === 0) {
      return
    }

    const ortho = camera as { isOrthographicCamera?: boolean; zoom?: number }
    const zoom = ortho.isOrthographicCamera ? (ortho.zoom ?? 1) : 99
    if (zoom < FAR_ORTHO_ZOOM) {
      lobes.count = 0
      outlines.count = 0
      return
    }

    frameMsRef.current = frameMsRef.current * 0.85 + dt * 1000 * 0.15
    const slow = frameMsRef.current > 16
    const lobeStride = slow ? 2 : 1

    // Wall-clock motion — keeps streaming while timeline is paused / at 0s.
    smokeTime.current = clock.elapsedTime
    const t = smokeTime.current

    const sway = Math.sin((t * Math.PI * 2) / 20) * 0.1
    wind.copy(WIND0)
    wind.x += sway
    wind.z -= sway * 0.35
    wind.normalize()

    // Off-screen emitters: skip when outside a generous plate disk around look-at.
    const camX = camera.position.x
    const camZ = camera.position.z
    let focusX = camX
    let focusZ = camZ
    camera.getWorldDirection(tmp)
    if (Math.abs(tmp.y) > 1e-4) {
      const tt = -camera.position.y / tmp.y
      if (tt > 0 && Number.isFinite(tt)) {
        focusX = camX + tmp.x * tt
        focusZ = camZ + tmp.z * tt
      }
    }
    const viewR = 220 / Math.max(0.35, zoom)

    let written = 0
    for (let s = 0; s < slots.length; s += lobeStride) {
      const slot = slots[s]!
      const em = emitters[slot.emitter]
      if (!em) continue
      if (Math.hypot(em.x - focusX, em.z - focusZ) > viewR) continue

      const life = LOBE_LIFE * (0.88 + 0.18 * hash01(em.seed * 50 + slot.index))
      const u = ((t / life + slot.phase) % 1 + 1) % 1
      const travel = 1 - (1 - u) * (1 - u)
      // 3–5 chimney widths along wind (reference ribbon length).
      const pathLen =
        em.width * (3.2 + 1.6 * hash01(em.seed + 2)) * (0.55 + 0.45 * em.strength)

      tmp.copy(wind).multiplyScalar(travel * pathLen)
      const rise = travel * em.width * 0.55
      dummy.position.set(em.x + tmp.x, em.y + tmp.y + rise, em.z + tmp.z)

      // Thin at chimney (~40%) → fat scalloped tail (~160%).
      let grow = 0.4 + 1.2 * travel
      let fade = 1
      if (u < 0.05) fade = u / 0.05
      else if (u > 0.8) {
        const f = (u - 0.8) / 0.2
        fade = 1 - f
        grow *= 1 - 0.2 * f
      }
      if (fade < 0.05) continue

      const base = em.width * grow * (0.7 + 0.3 * em.strength) * Math.max(0.15, fade)
      // Squashed sphere 1 : 0.6 : 1
      dummy.scale.set(base, base * 0.6, base)
      dummy.rotation.set(
        hash01(em.seed + slot.index) * 0.3,
        hash01(em.seed * 3 + slot.index) * 6.28,
        hash01(em.seed + 9) * 0.25,
      )
      dummy.updateMatrix()
      lobes.setMatrixAt(written, dummy.matrix)

      outlineDummy.position.copy(dummy.position)
      outlineDummy.rotation.copy(dummy.rotation)
      outlineDummy.scale.set(base * 1.12, base * 0.6 * 1.12, base * 1.12)
      outlineDummy.updateMatrix()
      outlines.setMatrixAt(written, outlineDummy.matrix)
      written++
    }

    lobes.count = written
    outlines.count = written
    lobes.instanceMatrix.needsUpdate = true
    outlines.instanceMatrix.needsUpdate = true
    outlineMat.uniforms.uGrow!.value = Math.max(
      0.08,
      0.22 * (2.5 / Math.max(1, zoom)),
    )
  })

  if (!active || !SMOKE_ENABLED || slots.length === 0) return null

  return (
    <group>
      <instancedMesh
        ref={outlineRef}
        args={[geo, outlineMat, cap]}
        frustumCulled={false}
        raycast={() => null}
        renderOrder={5}
        castShadow={false}
        receiveShadow={false}
      />
      <instancedMesh
        ref={lobeRef}
        args={[geo, lobeMat, cap]}
        frustumCulled={false}
        raycast={() => null}
        renderOrder={6}
        castShadow={false}
        receiveShadow={false}
      />
    </group>
  )
}

const emptyVacate = new Map<number, BuildingVacateProfile>()
const emptyAbsence: AbsenceClockParams = {
  decaySpeed: 1,
  settledAt: 8,
  abandonedAt: 20,
  reclaimedAt: 40,
}
