/**
 * Illustration-view industry smoke plumes.
 * Streaming ribbons of squashed icosphere lobes + ink outline hulls.
 * 2 draw calls total (lobes + outlines). Capture/live share this mesh.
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
} from './timeline.ts'

const CREAM = new Color('#EFE6D2')
const UNDERSIDE = new Color('#B9B0C4')
const OUTLINE = new Color('#3A2523')

/** Shared wind — mostly +X in world, slight +Y (reference: trails sideways). */
const WIND0 = new Vector3(1, 0.12, 0.08).normalize()

const LOBE_LIFE = 7.5
const LOBES_CHIMNEY = 7
const LOBES_VENT = 3
/** Hide plumes on the far city plate. */
const FAR_ORTHO_ZOOM = 1.15
/**
 * Chimney shaft in mesh-local X (indBandedStack ~0.12–0.2).
 * World width = local × footprint; keep plumes readable vs cream sky.
 */
const STACK_LOCAL_W = 0.2

type Emitter = {
  x: number
  y: number
  z: number
  /** World chimney width ≈ max lobe size. */
  width: number
  seed: number
  kind: 'chimney' | 'vent'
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

function tipWorld(
  inst: BuildingInstance,
  lx: number,
  lz: number,
  /** Mesh-local stack height (from industry variant stories). */
  stackH: number,
  /** Mesh archetype story count (geometry is authored at this height). */
  meshStories: number,
): { x: number; y: number; z: number; width: number } {
  const live = Math.max(1, Math.round(inst.stories))
  const storyH = inst.storyHeight ?? 3
  const meshS = Math.max(1, meshStories)
  // Matches IndustryDetailLayer scaleY: storyH * (live / meshStories).
  const sy = storyH * (live / meshS)
  const yaw = inst.yaw
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  const wx = lx * inst.width
  const wz = lz * inst.depth
  const rx = wx * cos - wz * sin
  const rz = wx * sin + wz * cos
  // Stack tip in mesh-local story units (indBandedStack cap ≈ y0 + height + 0.03).
  // Sit just above the lip so the ribbon roots on the chimney, not floating.
  const tipLocalY = meshS + stackH - 0.05
  const y = inst.floorY + tipLocalY * sy
  // World chimney width = local shaft × footprint scale (cap ≈ one stack width).
  const width = Math.max(0.7, Math.min(1.8, STACK_LOCAL_W * inst.width))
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
    if (kind !== 'factory' && kind !== 'heavy' && kind !== 'warehouse') continue
    const { stage } = stageAtTime(
      inst.plotId,
      timelineT,
      vacateById,
      absenceClock,
    )
    // Smoke stops when abandoned/reclaimed (factory emptied).
    if (stage === 'abandoned' || stage === 'reclaimed') continue

    const liveStories = Math.max(1, Math.round(inst.stories))
    const v = industryVariantFromSeed(inst.plotId, kind, liveStories)
    const meshStories = Math.max(1, v.stories)
    const stackH = 2.8 + meshStories * 0.85
    const locals = stackLocals(v)
    let ei = 0
    for (const { lx, lz } of locals) {
      const tip = tipWorld(inst, lx, lz, stackH, meshStories)
      out.push({
        x: tip.x,
        y: tip.y,
        z: tip.z,
        width: tip.width,
        seed: hash01(inst.plotId * 19.1 + ei * 7.3),
        kind: 'chimney',
        plotId: inst.plotId,
      })
      ei += 1
    }
    // Short rooftop vent wisps only when there is no tall stack (and not every warehouse).
    if (locals.length === 0 && kind !== 'warehouse') {
      const tip = tipWorld(inst, -0.15, -0.22, 0.35, meshStories)
      out.push({
        x: tip.x,
        y: tip.y,
        z: tip.z,
        width: Math.max(0.35, tip.width * 0.5),
        seed: hash01(inst.plotId * 41.7 + 3.1),
        kind: 'vent',
        plotId: inst.plotId,
      })
    } else if (kind === 'warehouse' && hash01(inst.plotId * 3.7) > 0.72) {
      const tip = tipWorld(inst, -0.12, -0.2, 0.28, meshStories)
      out.push({
        x: tip.x,
        y: tip.y,
        z: tip.z,
        width: Math.max(0.32, tip.width * 0.45),
        seed: hash01(inst.plotId * 41.7 + 3.1),
        kind: 'vent',
        plotId: inst.plotId,
      })
    }
  }
  return out
}

function buildSlots(emitters: Emitter[]): LobeSlot[] {
  const slots: LobeSlot[] = []
  for (let e = 0; e < emitters.length; e++) {
    const em = emitters[e]!
    const n = em.kind === 'chimney' ? LOBES_CHIMNEY : LOBES_VENT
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

/** Cream top / lavender underside with soft 3-band N·L (opaque, inkable). */
function makeLobeMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uCream: { value: CREAM.clone() },
      uUnder: { value: UNDERSIDE.clone() },
      uLightDir: { value: new Vector3(0.45, 0.85, 0.25).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      void main() {
        // Approximate normal xform (squash is mild 0.6 Y).
        mat4 im = modelMatrix * instanceMatrix;
        vN = normalize(mat3(im) * normal);
        vec4 wp = im * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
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
        // Bias toward lavender underside so plumes separate from cream sky.
        float up = clamp(n.y * 0.75 + 0.2, 0.0, 1.0);
        vec3 base = mix(uUnder, uCream, up);
        vec3 col = mix(base * 0.7, base, band);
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
      uGrow: { value: 0.12 },
    },
    side: BackSide,
    vertexShader: /* glsl */ `
      uniform float uGrow;
      void main() {
        vec3 p = position + normal * uGrow;
        vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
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
  const lastTimelineT = useRef<number | null>(null)

  const vacate = vacateById ?? emptyVacate
  const clockParams = absenceClock ?? emptyAbsence

  const emitters = useMemo(
    () =>
      active
        ? collectEmitters(instances, timelineT, vacate, clockParams)
        : [],
    [instances, active, timelineT, vacate, clockParams],
  )
  const slots = useMemo(() => buildSlots(emitters), [emitters])
  const cap = Math.max(8, slots.length)

  // detail 0 = 20 tris — low-poly billowy lobes, keeps smoke cheap at city scale.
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

  useFrame(({ camera }) => {
    const lobes = lobeRef.current
    const outlines = outlineRef.current
    if (!lobes || !outlines || !active || slots.length === 0) return

    const ortho = camera as { isOrthographicCamera?: boolean; zoom?: number }
    const zoom = ortho.isOrthographicCamera ? (ortho.zoom ?? 1) : 99
    if (zoom < FAR_ORTHO_ZOOM) {
      lobes.count = 0
      outlines.count = 0
      return
    }

    // Advance only while the timeline moves (paused → frozen plumes).
    // Scrub jumps also advance smoke so capture sequences stay in sync.
    const prevT = lastTimelineT.current
    if (prevT != null) {
      const dT = timelineT - prevT
      if (dT !== 0) smokeTime.current = Math.max(0, smokeTime.current + dT)
    } else {
      smokeTime.current = timelineT
    }
    lastTimelineT.current = timelineT

    const t = smokeTime.current
    const sway = Math.sin((t * Math.PI * 2) / 20) * 0.12
    wind.copy(WIND0)
    wind.x += sway
    wind.z -= sway * 0.4
    wind.normalize()

    let written = 0
    for (let s = 0; s < slots.length; s++) {
      const slot = slots[s]!
      const em = emitters[slot.emitter]
      if (!em) continue

      const life = LOBE_LIFE * (0.85 + 0.2 * hash01(em.seed * 50 + slot.index))
      const u = ((t / life + slot.phase) % 1 + 1) % 1
      // Ease-out along wind — taper at chimney, fat scalloped tail.
      const travel = 1 - (1 - u) * (1 - u)
      const pathLen =
        em.kind === 'chimney'
          ? em.width * (4.0 + 1.8 * hash01(em.seed + 2))
          : em.width * (1.8 + 0.7 * hash01(em.seed + 2))

      tmp.copy(wind).multiplyScalar(travel * pathLen)
      const rise = travel * em.width * (em.kind === 'chimney' ? 0.7 : 0.35)
      dummy.position.set(em.x + tmp.x, em.y + tmp.y + rise, em.z + tmp.z)

      // Grow ~40% → ~160%, shrink slightly while fading.
      let grow = 0.4 + 1.2 * travel
      let fade = 1
      if (u < 0.06) fade = u / 0.06
      else if (u > 0.78) {
        const f = (u - 0.78) / 0.22
        fade = 1 - f
        grow *= 1 - 0.22 * f
      }
      if (fade < 0.04) continue

      const base = em.width * grow
      // Squashed sphere 1 : 0.6 : 1
      dummy.scale.set(base, base * 0.6, base)
      dummy.rotation.set(
        hash01(em.seed + slot.index) * 0.35,
        hash01(em.seed * 3 + slot.index) * 6.28,
        hash01(em.seed + 9) * 0.3,
      )
      dummy.updateMatrix()
      lobes.setMatrixAt(written, dummy.matrix)

      outlineDummy.position.copy(dummy.position)
      outlineDummy.rotation.copy(dummy.rotation)
      outlineDummy.scale.set(base * 1.1, base * 0.6 * 1.1, base * 1.1)
      outlineDummy.updateMatrix()
      outlines.setMatrixAt(written, outlineDummy.matrix)
      written++
    }

    lobes.count = written
    outlines.count = written
    lobes.instanceMatrix.needsUpdate = true
    outlines.instanceMatrix.needsUpdate = true
    // Thick ink rim so cream lobes read against cream sky (~2 px near).
    outlineMat.uniforms.uGrow!.value = Math.max(
      0.1,
      0.28 * (2.8 / Math.max(1, zoom)),
    )
  })

  if (!active || slots.length === 0) return null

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
