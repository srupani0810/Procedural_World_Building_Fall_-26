/**
 * Isolated typology color check — 11 forms × 4 stages; each cell near | mid | far.
 * Mount when URL has ?typologyCheck=1. Capture via window.__decayTypologyCapture.
 */

import { Canvas, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo } from 'react'
import {
  BufferAttribute,
  Color,
  PerspectiveCamera,
  type BufferGeometry,
} from 'three'
import {
  createLabBuildingWearMaterial,
  seedFromPlot,
  syncWearUniforms,
  wallFamilyIdForBuilding,
} from './buildingWearMaterial.ts'
import {
  getBuildingType,
  type BuildingFormId,
} from './buildingTypeTable.ts'
import {
  commerceGeometryCached,
  type CommerceKind,
  type CommerceVariant,
} from './commerceForms.ts'
import {
  RAMP_BRICK,
  RAMP_BRICK_DEEP,
  RAMP_CREAM,
  RAMP_GLASS,
  RAMP_IND_BRICK,
  RAMP_LAV,
  RAMP_SLATE,
  trimBaseHex,
} from './decayPalette.ts'
import { HOUSE_BEFORE } from './housePalette.ts'
import {
  industryGeometryCached,
  industryVariantFromSeed,
  type IndustryKind,
} from './industryForms.ts'
import {
  createDefaultMateriality,
  materialityForCompare,
} from './materiality.ts'
import {
  officeTowerGeometryCached,
  officeTowerVariantFromSeed,
} from './officeTowerForm.ts'
import {
  rowHouseGeometryCached,
  rowVariantFromSeed,
} from './rowHouseForm.ts'
import {
  tenementGeometryCached,
  tenementVariantFromSeed,
} from './tenementHouseForm.ts'
import {
  walkupHouseGeometryCached,
  walkupVariantFromSeed,
} from './walkupHouseForm.ts'

const FORMS: BuildingFormId[] = [
  'row',
  'walkup',
  'tenement',
  'cornerShop',
  'mainBlock',
  'downtownBlock',
  'officeTower',
  'factory',
  'warehouse',
  'heavyPlant',
  'railYard',
]

const STAGE_WEAR = [0, 1, 2, 3] as const

export const TYPOLOGY_SPEC: Record<
  BuildingFormId,
  { wall: string; trim: string; roof: string; glass: string }
> = {
  row: {
    wall: RAMP_BRICK.base,
    trim: RAMP_CREAM.base,
    roof: RAMP_SLATE.base,
    glass: '#E8D4C0',
  },
  walkup: {
    wall: RAMP_BRICK.light,
    trim: RAMP_CREAM.base,
    roof: RAMP_SLATE.base,
    glass: '#E8D4C0',
  },
  tenement: {
    wall: RAMP_BRICK_DEEP.base,
    trim: RAMP_CREAM.base,
    roof: RAMP_SLATE.base,
    glass: '#E8D4C0',
  },
  cornerShop: {
    wall: RAMP_CREAM.base,
    trim: RAMP_BRICK.base,
    roof: RAMP_SLATE.base,
    glass: RAMP_GLASS.base,
  },
  mainBlock: {
    wall: RAMP_CREAM.base,
    trim: RAMP_BRICK.base,
    roof: RAMP_SLATE.base,
    glass: RAMP_GLASS.base,
  },
  downtownBlock: {
    wall: RAMP_LAV.base,
    trim: RAMP_CREAM.base,
    roof: RAMP_SLATE.base,
    glass: RAMP_GLASS.base,
  },
  officeTower: {
    wall: RAMP_LAV.base,
    trim: RAMP_CREAM.base,
    roof: RAMP_SLATE.base,
    glass: RAMP_GLASS.base,
  },
  factory: {
    wall: RAMP_IND_BRICK.base,
    trim: RAMP_CREAM.base,
    roof: RAMP_SLATE.base,
    glass: RAMP_GLASS.base,
  },
  warehouse: {
    wall: RAMP_IND_BRICK.base,
    trim: RAMP_CREAM.base,
    roof: RAMP_SLATE.base,
    glass: RAMP_GLASS.base,
  },
  heavyPlant: {
    wall: RAMP_IND_BRICK.base,
    trim: RAMP_CREAM.base,
    roof: RAMP_SLATE.base,
    glass: RAMP_GLASS.base,
  },
  railYard: {
    wall: RAMP_IND_BRICK.base,
    trim: RAMP_CREAM.base,
    roof: RAMP_SLATE.base,
    glass: RAMP_GLASS.base,
  },
  civic: {
    wall: '#D9C3B0',
    trim: '#EBD8B4',
    roof: '#B8A8C0',
    glass: RAMP_GLASS.base,
  },
}

function commerceKindOf(form: BuildingFormId): CommerceKind {
  if (form === 'cornerShop') return 'cornerShop'
  if (form === 'downtownBlock') return 'downtownBlock'
  if (form === 'officeTower') return 'officeTower'
  return 'mainBlock'
}

function industryKindOf(form: BuildingFormId): IndustryKind {
  if (form === 'warehouse') return 'warehouse'
  if (form === 'heavyPlant') return 'heavy'
  if (form === 'railYard') return 'rail'
  return 'factory'
}

export function geosForForm(form: BuildingFormId): {
  near: BufferGeometry
  mid: BufferGeometry
  far: BufferGeometry
} {
  const plotId = 100 + FORMS.indexOf(form) * 17
  if (form === 'row') {
    const v = {
      ...rowVariantFromSeed(plotId, 0, 3, 3, false),
      bodyToneIndex: 0 as const,
      wallHex: HOUSE_BEFORE.brick,
    }
    return {
      near: rowHouseGeometryCached(v, 'near'),
      mid: rowHouseGeometryCached(v, 'mid'),
      far: rowHouseGeometryCached(v, 'far'),
    }
  }
  if (form === 'walkup') {
    const v = { ...walkupVariantFromSeed(plotId, 0.4, false, 5), bodyToneIndex: 0 }
    return {
      near: walkupHouseGeometryCached(v, 'near'),
      mid: walkupHouseGeometryCached(v, 'mid'),
      far: walkupHouseGeometryCached(v, 'far'),
    }
  }
  if (form === 'tenement') {
    const v = {
      ...tenementVariantFromSeed(plotId, 0.4, false, 5, 0.5),
      bodyToneIndex: 0,
    }
    return {
      near: tenementGeometryCached(v, 'near'),
      mid: tenementGeometryCached(v, 'mid'),
      far: tenementGeometryCached(v, 'far'),
    }
  }
  if (form === 'officeTower') {
    const v = { ...officeTowerVariantFromSeed(plotId, 10), bodyToneIndex: 0 }
    return {
      near: officeTowerGeometryCached(v, 'near'),
      mid: officeTowerGeometryCached(v, 'mid'),
      far: officeTowerGeometryCached(v, 'far'),
    }
  }
  if (
    form === 'cornerShop' ||
    form === 'mainBlock' ||
    form === 'downtownBlock'
  ) {
    const t = getBuildingType(form)
    const floors = Math.max(t.size.storyMin, Math.min(t.size.storyMax, 4))
    const v: CommerceVariant = {
      kind: commerceKindOf(form),
      heightH:
        form === 'mainBlock'
          ? floors <= 1
            ? 1
            : 1.3 + (floors - 1)
          : floors,
      floors,
      brickToneIndex: 0,
      wallHex: t.colors.wallTones[0] ?? t.colors.wall,
      awningToneIndex: 0,
      shopfront: form !== 'downtownBlock',
      arcade: form === 'downtownBlock',
      frontageSpan: 0.9,
    }
    return {
      near: commerceGeometryCached(v, 'near'),
      mid: commerceGeometryCached(v, 'mid'),
      far: commerceGeometryCached(v, 'far'),
    }
  }
  const iv = {
    ...industryVariantFromSeed(plotId, industryKindOf(form), 2),
    bodyToneIndex: 0,
  }
  return {
    near: industryGeometryCached(iv, 'near'),
    mid: industryGeometryCached(iv, 'mid'),
    far: industryGeometryCached(iv, 'far'),
  }
}

function attachWearAttrs(
  geo: BufferGeometry,
  stage: number,
  form: BuildingFormId,
): BufferGeometry {
  const g = geo.clone()
  const n = g.getAttribute('position').count
  const wears = new Float32Array(n)
  const stages = new Float32Array(n)
  const matIds = new Float32Array(n)
  const fails = new Float32Array(n)
  const seeds = new Float32Array(n)
  const lands = new Float32Array(n)
  const lit = new Float32Array(n)
  const claim = new Float32Array(n * 3)
  const mid = wallFamilyIdForBuilding(form)
  const seed = seedFromPlot(40 + FORMS.indexOf(form) + stage * 11)
  const land =
    form === 'factory' ||
    form === 'warehouse' ||
    form === 'heavyPlant' ||
    form === 'railYard'
      ? 0
      : form === 'cornerShop' ||
          form === 'mainBlock' ||
          form === 'downtownBlock' ||
          form === 'officeTower'
        ? 1
        : 2
  for (let i = 0; i < n; i++) {
    wears[i] = stage
    stages[i] = stage
    matIds[i] = mid
    seeds[i] = seed
    lands[i] = land
    if (stage >= 3) {
      claim[i * 3] = 1
      claim[i * 3 + 1] = 1
      claim[i * 3 + 2] = 1
      lit[i] = 1
    }
  }
  g.setAttribute('aWear', new BufferAttribute(wears, 1))
  g.setAttribute('aStage', new BufferAttribute(stages, 1))
  g.setAttribute('aMatId', new BufferAttribute(matIds, 1))
  g.setAttribute('aFailSide', new BufferAttribute(fails, 1))
  g.setAttribute('aSeed', new BufferAttribute(seeds, 1))
  g.setAttribute('aLandUse', new BufferAttribute(lands, 1))
  g.setAttribute('aReclaimLit', new BufferAttribute(lit, 1))
  g.setAttribute('aClaimBands', new BufferAttribute(claim, 3))
  return g
}

function FormCell({
  form,
  stage,
  x,
  z,
}: {
  form: BuildingFormId
  stage: number
  x: number
  z: number
}) {
  const geos = useMemo(() => geosForForm(form), [form])
  const matLive = useMemo(
    () => materialityForCompare(createDefaultMateriality()),
    [],
  )
  const bundle = useMemo(() => createLabBuildingWearMaterial(matLive), [matLive])

  useEffect(() => {
    syncWearUniforms(bundle.uniforms, matLive, 'normal')
    bundle.uniforms.uUseVertexBase.value = 1
    bundle.material.needsUpdate = true
  }, [bundle, matLive])

  useEffect(() => () => bundle.material.dispose(), [bundle])

  const near = useMemo(
    () => attachWearAttrs(geos.near, stage, form),
    [geos.near, stage, form],
  )
  const mid = useMemo(
    () => attachWearAttrs(geos.mid, stage, form),
    [geos.mid, stage, form],
  )
  const far = useMemo(
    () => attachWearAttrs(geos.far, stage, form),
    [geos.far, stage, form],
  )

  const sy = Math.max(2.2, getBuildingType(form).size.storyMin * 0.5)

  return (
    <group position={[x, 0, z]}>
      <mesh
        geometry={near}
        material={bundle.material}
        position={[-1.35, 0, 0]}
        scale={[1.05, sy, 1.05]}
      />
      <mesh
        geometry={mid}
        material={bundle.material}
        position={[0, 0, 0]}
        scale={[1.05, sy, 1.05]}
      />
      <mesh
        geometry={far}
        material={bundle.material}
        position={[1.35, 0, 0]}
        scale={[1.05, sy, 1.05]}
      />
    </group>
  )
}

function hexRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ]
}

function channelNear(
  a: [number, number, number],
  b: [number, number, number],
  tol: number,
): boolean {
  return (
    Math.abs(a[0] - b[0]) <= tol &&
    Math.abs(a[1] - b[1]) <= tol &&
    Math.abs(a[2] - b[2]) <= tol
  )
}

/** Three stores vertex Color in linear; storyboard specs are sRGB hex. */
function linearToSrgb8(c: number): number {
  const x = Math.max(0, Math.min(1, c))
  const s = x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055
  return Math.round(Math.max(0, Math.min(1, s)) * 255)
}

function collectHexCounts(geo: BufferGeometry): Map<string, number> {
  const counts = new Map<string, number>()
  const col = geo.getAttribute('color')
  if (!col) return counts
  const arr = col.array as Float32Array
  for (let i = 0; i < arr.length; i += 3) {
    const r = linearToSrgb8(arr[i]!)
    const g = linearToSrgb8(arr[i + 1]!)
    const b = linearToSrgb8(arr[i + 2]!)
    const hex = `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`
    counts.set(hex, (counts.get(hex) ?? 0) + 1)
  }
  return counts
}

function closestToSpec(
  counts: Map<string, number>,
  spec: string,
  tol = 20,
): { hex: string; n: number; pass: boolean } {
  const target = hexRgb(spec)
  let bestHex = '#000000'
  let bestN = 0
  let bestDist = 9999
  for (const [h, n] of counts) {
    const rgb = hexRgb(h)
    const d =
      Math.abs(rgb[0] - target[0]) +
      Math.abs(rgb[1] - target[1]) +
      Math.abs(rgb[2] - target[2])
    if (channelNear(rgb, target, tol) && n > bestN) {
      bestN = n
      bestHex = h
      bestDist = d
    } else if (bestN === 0 && d < bestDist) {
      bestDist = d
      bestHex = h
    }
  }
  return {
    hex: bestHex,
    n: bestN,
    pass: bestN > 0 && channelNear(hexRgb(bestHex), target, tol),
  }
}

/** Baked vertex colors vs storyboard wall/trim/roof/glass (near LOD @ 0s base). */
export function bakeColorAudit(): {
  form: BuildingFormId
  wall: { hex: string; spec: string; pass: boolean }
  trim: { hex: string; spec: string; pass: boolean }
  roof: { hex: string; spec: string; pass: boolean }
  glass: { hex: string; spec: string; pass: boolean }
  midRoofPass: boolean
  farRoofPass: boolean
}[] {
  return FORMS.map((form) => {
    const geos = geosForForm(form)
    const nearCounts = collectHexCounts(geos.near)
    const midCounts = collectHexCounts(geos.mid)
    const farCounts = collectHexCounts(geos.far)
    const spec = TYPOLOGY_SPEC[form]
    const wall = closestToSpec(nearCounts, spec.wall)
    const trim = closestToSpec(nearCounts, spec.trim)
    const roof = closestToSpec(nearCounts, spec.roof)
    const glass =
      closestToSpec(nearCounts, spec.glass).pass
        ? closestToSpec(nearCounts, spec.glass)
        : closestToSpec(nearCounts, RAMP_GLASS.light).pass
          ? { ...closestToSpec(nearCounts, RAMP_GLASS.light), pass: true }
          : closestToSpec(nearCounts, spec.glass)
    const midRoof = closestToSpec(midCounts, spec.roof)
    const farRoof = closestToSpec(farCounts, spec.roof)
    const expectsGlass = getBuildingType(form).windows.implemented
    // Industry / row may share mid=far=near — roof still required on mesh.
    return {
      form,
      wall: { hex: wall.hex, spec: spec.wall, pass: wall.pass },
      trim: { hex: trim.hex, spec: spec.trim, pass: trim.pass },
      roof: { hex: roof.hex, spec: spec.roof, pass: roof.pass },
      glass: {
        hex: glass.hex,
        spec: spec.glass,
        pass: expectsGlass ? glass.pass : true,
      },
      midRoofPass: midRoof.pass,
      farRoofPass: farRoof.pass,
    }
  })
}

function GridScene() {
  const { camera, gl, scene } = useThree()

  useLayoutEffect(() => {
    const cam = camera as PerspectiveCamera
    cam.position.set(14, 32, 48)
    cam.lookAt(14, 0, 16)
    cam.updateProjectionMatrix()
    scene.background = new Color('#1a1c22')
  }, [camera, scene])

  useEffect(() => {
    const w = window as unknown as {
      __decayTypologyReady?: boolean
      __decayTypologyCapture?: () => string
      __decayTypologyBakeAudit?: () => ReturnType<typeof bakeColorAudit>
      __decayTypologySpec?: typeof TYPOLOGY_SPEC
    }
    w.__decayTypologyReady = true
    w.__decayTypologySpec = TYPOLOGY_SPEC
    w.__decayTypologyBakeAudit = () => bakeColorAudit()
    w.__decayTypologyCapture = () => {
      gl.render(scene, camera)
      return gl.domElement.toDataURL('image/png')
    }
    return () => {
      w.__decayTypologyReady = false
    }
  }, [camera, gl, scene])

  return (
    <>
      <ambientLight intensity={0.75} />
      <directionalLight position={[14, 30, 12]} intensity={1.2} />
      <directionalLight position={[-10, 16, -8]} intensity={0.4} />
      {FORMS.map((form, ri) =>
        STAGE_WEAR.map((stage, si) => (
          <FormCell
            key={`${form}-${stage}`}
            form={form}
            stage={stage}
            x={si * 7.2 + 3.6}
            z={ri * 3.5 + 1.7}
          />
        )),
      )}
    </>
  )
}

export function TypologyCheckApp() {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: '#12141a',
      }}
      data-typology-check="1"
    >
      <Canvas
        gl={{ preserveDrawingBuffer: true, antialias: true }}
        dpr={1}
        camera={{ fov: 40, near: 0.1, far: 220, position: [14, 32, 48] }}
        style={{ width: '100%', height: '100%' }}
      >
        <GridScene />
      </Canvas>
      <div
        style={{
          position: 'absolute',
          left: 12,
          top: 10,
          color: '#e8e0d4',
          font: '12px/1.4 ui-monospace, monospace',
          pointerEvents: 'none',
        }}
      >
        typology-check · rows = 11 forms · cols = New / Settled / Abandoned /
        Adopted · each cell: near | mid | far @ stage wear
      </div>
      {/* Keep trimBaseHex referenced for tooling consumers. */}
      <span style={{ display: 'none' }}>{trimBaseHex(0)}</span>
    </div>
  )
}
