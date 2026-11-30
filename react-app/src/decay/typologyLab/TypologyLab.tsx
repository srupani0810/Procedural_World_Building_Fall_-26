/**
 * Typology lab — labeled grid of each form × 6 seeded near-LOD variants
 * on typical in-city plot footprints. Reuses city form builders.
 */

import { Canvas, useThree } from '@react-three/fiber'
import { Html, OrthographicCamera } from '@react-three/drei'
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Line, LineBasicMaterial } from 'three'
import {
  BUILDING_TYPE_DEFAULTS,
  type BuildingFormId,
} from '../buildingTypeTable.ts'
import {
  createLabBuildingWearMaterial,
  syncWearUniforms,
} from '../buildingWearMaterial.ts'
import {
  createDefaultMateriality,
  materialityForCompare,
} from '../materiality.ts'
import {
  attachTypologyWearAttrs,
  nearGeometryForFormVariant,
  recipeLabelForFormVariant,
  TYPOLOGY_FORMS,
  TYPOLOGY_VARIANT_COUNT,
} from './formNearGeo.ts'
import {
  LAB_PLOT_SIZE,
  LAB_STORY_HEIGHT,
  labMassSize,
  labStoriesForVariant,
  maxPlotSpan,
} from './plotSizes.ts'
import './TypologyLab.css'

export type TypologyFamily = 'all' | 'housing' | 'commerce' | 'industry' | 'civic'
export type TypologyViewMode = 'threeQuarter' | 'side'

type Props = {
  open: boolean
  onClose: () => void
  initialFamily?: TypologyFamily
  initialSeed?: number
  initialWear?: number
}

const FAMILY_ORDER: Array<'housing' | 'commerce' | 'industry' | 'civic'> = [
  'housing',
  'commerce',
  'industry',
  'civic',
]

function formsForFamily(family: TypologyFamily): BuildingFormId[] {
  if (family === 'all') return TYPOLOGY_FORMS
  return TYPOLOGY_FORMS.filter((id) => BUILDING_TYPE_DEFAULTS[id].family === family)
}

function PlotFootprint({ w, d }: { w: number; d: number }) {
  const line = useMemo(() => {
    const hw = w * 0.5
    const hd = d * 0.5
    const geo = new BufferGeometry()
    geo.setAttribute(
      'position',
      new BufferAttribute(
        new Float32Array([
          -hw, 0.04, -hd,
          hw, 0.04, -hd,
          hw, 0.04, hd,
          -hw, 0.04, hd,
          -hw, 0.04, -hd,
        ]),
        3,
      ),
    )
    const mat = new LineBasicMaterial({
      color: '#cbb9a8',
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    })
    const obj = new Line(geo, mat)
    obj.raycast = () => null
    return obj
  }, [w, d])

  useEffect(
    () => () => {
      line.geometry.dispose()
      ;(line.material as LineBasicMaterial).dispose()
    },
    [line],
  )

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} raycast={() => null}>
        <planeGeometry args={[w, d]} />
        <meshBasicMaterial
          color="#f6ebd2"
          transparent
          opacity={0.06}
          side={DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <primitive object={line} />
    </group>
  )
}

function VariantCell({
  form,
  seed,
  variantIndex,
  wear,
  material,
  x,
  z,
}: {
  form: BuildingFormId
  seed: number
  variantIndex: number
  wear: number
  material: ReturnType<typeof createLabBuildingWearMaterial>['material']
  x: number
  z: number
}) {
  const plot = LAB_PLOT_SIZE[form]
  const stories = labStoriesForVariant(form, variantIndex)
  const mass = labMassSize(form, stories)

  const geo = useMemo(() => {
    const base = nearGeometryForFormVariant(form, seed, variantIndex)
    return attachTypologyWearAttrs(base, wear, form, seed, variantIndex)
  }, [form, seed, variantIndex, wear])

  const recipe = useMemo(
    () => recipeLabelForFormVariant(form, seed, variantIndex),
    [form, seed, variantIndex],
  )

  useEffect(() => () => geo.dispose(), [geo])

  // City: scale X/Z = footprint, Y = storyHeight (3.1); local Y encodes stories.
  const sx = mass.width
  const sy = LAB_STORY_HEIGHT
  const sz = mass.depth

  return (
    <group position={[x, 0, z]}>
      <PlotFootprint w={plot.w} d={plot.d} />
      <mesh
        geometry={geo}
        material={material}
        scale={[sx, sy, sz]}
        castShadow={false}
        receiveShadow={false}
      />
      <Html
        position={[0, 0.08, plot.d * 0.5 + 1.1]}
        center
        className="typology-lab-html-label is-recipe"
        style={{ pointerEvents: 'none', maxWidth: '11rem', fontSize: '10px' }}
      >
        {recipe}
      </Html>
    </group>
  )
}

function FormRow({
  form,
  seed,
  wear,
  material,
  z,
  cellPitch,
}: {
  form: BuildingFormId
  seed: number
  wear: number
  material: ReturnType<typeof createLabBuildingWearMaterial>['material']
  z: number
  cellPitch: number
}) {
  const label = BUILDING_TYPE_DEFAULTS[form].label
  const plot = LAB_PLOT_SIZE[form]
  const rowWidth = (TYPOLOGY_VARIANT_COUNT - 1) * cellPitch
  const labelZ = plot.d * 0.5 + 2.4

  return (
    <group position={[0, 0, z]}>
      {Array.from({ length: TYPOLOGY_VARIANT_COUNT }, (_, i) => (
        <VariantCell
          key={i}
          form={form}
          seed={seed}
          variantIndex={i}
          wear={wear}
          material={material}
          x={-rowWidth * 0.5 + i * cellPitch}
          z={0}
        />
      ))}
      <Html
        position={[0, 0.05, labelZ]}
        center
        className="typology-lab-html-label"
        style={{ pointerEvents: 'none' }}
      >
        {label}
      </Html>
    </group>
  )
}

function ScaleBar({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0.05, z]}>
      <mesh position={[5, 0, 0]}>
        <boxGeometry args={[10, 0.1, 0.4]} />
        <meshBasicMaterial color="#f6ebd2" />
      </mesh>
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[0.25, 0.28, 0.55]} />
        <meshBasicMaterial color="#d12e1f" />
      </mesh>
      <mesh position={[10, 0, 0]}>
        <boxGeometry args={[0.25, 0.28, 0.55]} />
        <meshBasicMaterial color="#d12e1f" />
      </mesh>
      <Html position={[5, 0.7, 0]} center className="typology-lab-html-label is-scale">
        10 m
      </Html>
    </group>
  )
}

function LabScene({
  family,
  seed,
  wear,
  viewMode,
}: {
  family: TypologyFamily
  seed: number
  wear: number
  viewMode: TypologyViewMode
}) {
  const forms = useMemo(() => formsForFamily(family), [family])
  const pitch = useMemo(() => maxPlotSpan(forms) * 1.5, [forms])
  const rowPitch = useMemo(() => {
    let maxD = 1
    for (const f of forms) maxD = Math.max(maxD, LAB_PLOT_SIZE[f].d)
    // Clearance below label + next row's plot: ≥ 1.5× largest footprint.
    return Math.max(pitch, maxD * 1.5 + 6)
  }, [forms, pitch])

  const matLive = useMemo(
    () => materialityForCompare(createDefaultMateriality()),
    [],
  )
  const bundle = useMemo(() => createLabBuildingWearMaterial(matLive), [matLive])

  useEffect(() => {
    syncWearUniforms(bundle.uniforms, matLive, 'normal')
    bundle.uniforms.uUseVertexBase.value = 1
    bundle.material.needsUpdate = true
  }, [bundle, matLive, wear])

  useEffect(() => () => bundle.material.dispose(), [bundle])

  const layout = useMemo(() => {
    const rows: Array<{
      kind: 'family' | 'form'
      form?: BuildingFormId
      family?: string
      z: number
      x: number
    }> = []
    // Side/elevation: forms side-by-side along X so façades don't occlude.
    // 3/4: forms stacked along Z.
    if (viewMode === 'side') {
      const blockW = (TYPOLOGY_VARIANT_COUNT - 1) * pitch + maxPlotSpan(forms) + pitch * 0.35
      let x = 0
      const formList: BuildingFormId[] = []
      if (family === 'all') {
        for (const fam of FAMILY_ORDER) {
          formList.push(
            ...forms.filter((f) => BUILDING_TYPE_DEFAULTS[f].family === fam),
          )
        }
      } else {
        formList.push(...forms)
      }
      for (const form of formList) {
        rows.push({ kind: 'form', form, z: 0, x })
        x += blockW
      }
      return { rows, depth: rowPitch, rowPitch, width: Math.max(x, blockW), mode: 'side' as const }
    }

    let z = 0
    if (family === 'all') {
      for (const fam of FAMILY_ORDER) {
        const group = forms.filter((f) => BUILDING_TYPE_DEFAULTS[f].family === fam)
        if (group.length === 0) continue
        rows.push({ kind: 'family', family: fam, z, x: 0 })
        z += 3
        for (const form of group) {
          rows.push({ kind: 'form', form, z, x: 0 })
          z += rowPitch
        }
        z += rowPitch * 0.2
      }
    } else {
      for (const form of forms) {
        rows.push({ kind: 'form', form, z, x: 0 })
        z += rowPitch
      }
    }
    return {
      rows,
      depth: Math.max(z, rowPitch),
      rowPitch,
      width: (TYPOLOGY_VARIANT_COUNT - 1) * pitch + maxPlotSpan(forms),
      mode: 'threeQuarter' as const,
    }
  }, [family, forms, rowPitch, pitch, viewMode])

  const { camera, invalidate } = useThree()
  useLayoutEffect(() => {
    const midZ = layout.mode === 'side' ? 0 : layout.depth * 0.5 - layout.rowPitch * 0.5
    const midX = layout.mode === 'side' ? layout.width * 0.5 - pitch : 0
    const spanX = layout.width
    const spanZ = Math.max(layout.depth, layout.rowPitch)
    const span = Math.max(spanX, spanZ)

    if (viewMode === 'side') {
      // Straight-on elevation of −Z façades.
      const dist = Math.max(40, maxPlotSpan(forms) * 2.2)
      const tallest = Math.max(
        ...forms.map((f) => labMassSize(f, BUILDING_TYPE_DEFAULTS[f].size.storyMax).height),
        20,
      )
      camera.position.set(midX, tallest * 0.45, midZ - dist)
      camera.lookAt(midX, tallest * 0.35, midZ)
    } else {
      const dist = span * 0.75
      camera.position.set(dist * 0.95, dist * 0.68, midZ + dist * 0.95)
      camera.lookAt(0, span * 0.06, midZ)
    }

    if ('zoom' in camera) {
      const ortho = camera as typeof camera & { zoom: number }
      // Industry: pull in so stacks / sawtooth / tanks stay readable.
      const industryBoost = family === 'industry' ? 1.55 : 1
      const fit =
        (viewMode === 'side' ? 520 / Math.max(spanX, 40) : 280 / span) * industryBoost
      ortho.zoom = Math.max(
        1.6,
        Math.min(viewMode === 'side' ? 16 : 18, fit),
      )
    }
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, invalidate, layout, family, seed, wear, viewMode, pitch, forms])

  const groundW = layout.width + 28
  const groundD = layout.mode === 'side' ? maxPlotSpan(forms) + 24 : layout.depth + 20
  const midZ = layout.mode === 'side' ? 0 : layout.depth * 0.5 - layout.rowPitch * 0.5
  const midX = layout.mode === 'side' ? layout.width * 0.5 - pitch : 0
  const scaleX = midX - groundW * 0.42
  const scaleZ = midZ + groundD * 0.38

  return (
    <>
      <color attach="background" args={['#14090e']} />
      {/* Same sun + fill as DecayScene (New-stage illustration lighting). */}
      <hemisphereLight args={['#D8C8B8', '#B8B1B6', 0.82]} />
      <ambientLight intensity={0.44} color="#F0E8E0" />
      <directionalLight position={[8, 14, 4]} intensity={1.55} color="#FFF0D8" castShadow={false} />
      <directionalLight position={[-5, 4, -3]} intensity={0.24} color="#C8B8D8" />

      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[midX, 0, midZ]}
        receiveShadow={false}
      >
        <planeGeometry args={[groundW, groundD]} />
        <meshBasicMaterial color={new Color('#1a0f14')} />
      </mesh>

      {layout.rows.map((row, i) =>
        row.kind === 'family' ? (
          <Html
            key={`fam-${row.family}-${i}`}
            position={[
              -((TYPOLOGY_VARIANT_COUNT - 1) * pitch) * 0.5,
              0.1,
              row.z + 2,
            ]}
            center
            className="typology-lab-html-label is-family"
          >
            {row.family}
          </Html>
        ) : row.form ? (
          <group key={`${row.form}-${seed}-${wear}-${viewMode}`} position={[row.x, 0, 0]}>
            <FormRow
              form={row.form}
              seed={seed}
              wear={wear}
              material={bundle.material}
              z={row.z}
              cellPitch={pitch}
            />
          </group>
        ) : null,
      )}

      <ScaleBar x={scaleX} z={scaleZ} />
    </>
  )
}

export function TypologyLab({
  open,
  onClose,
  initialFamily = 'all',
  initialSeed = 42,
  initialWear = 0,
}: Props) {
  const [family, setFamily] = useState<TypologyFamily>(initialFamily)
  const [seed, setSeed] = useState(initialSeed)
  const [seedDraft, setSeedDraft] = useState(String(initialSeed))
  const [wear, setWear] = useState(initialWear)
  const [viewMode, setViewMode] = useState<TypologyViewMode>('threeQuarter')
  const [labFps, setLabFps] = useState(0)

  useEffect(() => {
    if (!open) return
    setFamily(initialFamily)
    setSeed(initialSeed)
    setSeedDraft(String(initialSeed))
    setWear(initialWear)
    setViewMode('threeQuarter')
  }, [open, initialFamily, initialSeed, initialWear])

  useEffect(() => {
    if (!open) return
    let frames = 0
    let last = performance.now()
    let raf = 0
    const tick = (now: number) => {
      frames += 1
      if (now - last >= 500) {
        setLabFps(Math.round((frames * 1000) / (now - last)))
        frames = 0
        last = now
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [open])

  if (!open) return null

  const applySeed = () => {
    const n = Number.parseInt(seedDraft, 10)
    setSeed(Number.isFinite(n) ? n : 0)
  }

  const reseed = () => {
    const n = (Math.floor(Math.random() * 90000) + 1000) | 0
    setSeed(n)
    setSeedDraft(String(n))
  }

  return (
    <div className="typology-lab" data-typology-lab="1" role="dialog" aria-label="Typology lab">
      <div className="typology-lab-bar">
        <p className="typology-lab-title">Typology lab</p>

        <label>
          Family
          <select
            value={family}
            onChange={(e) => setFamily(e.target.value as TypologyFamily)}
            data-testid="typology-family"
          >
            <option value="all">All</option>
            <option value="housing">Housing</option>
            <option value="commerce">Commerce</option>
            <option value="industry">Industry</option>
            <option value="civic">Civic</option>
          </select>
        </label>

        <label>
          Seed
          <input
            type="number"
            value={seedDraft}
            onChange={(e) => setSeedDraft(e.target.value)}
            onBlur={applySeed}
            onKeyDown={(e) => {
              if (e.key === 'Enter') applySeed()
            }}
            data-testid="typology-seed"
          />
        </label>
        <button type="button" onClick={reseed}>
          Reseed
        </button>

        <span className="typology-lab-stage" aria-label="Wear stage">
          {[0, 1, 2, 3].map((s) => (
            <button
              key={s}
              type="button"
              className={wear === s ? 'is-on' : undefined}
              onClick={() => setWear(s)}
              data-testid={`typology-wear-${s}`}
            >
              {s}
            </button>
          ))}
        </span>

        <span className="typology-lab-stage" aria-label="View">
          <button
            type="button"
            className={viewMode === 'threeQuarter' ? 'is-on' : undefined}
            onClick={() => setViewMode('threeQuarter')}
            data-testid="typology-view-34"
          >
            3/4
          </button>
          <button
            type="button"
            className={viewMode === 'side' ? 'is-on' : undefined}
            onClick={() => setViewMode('side')}
            data-testid="typology-view-side"
          >
            Side
          </button>
        </span>

        <span className="typology-lab-fps" data-testid="typology-fps">
          {labFps > 0 ? `${labFps} fps` : '— fps'}
        </span>

        <button type="button" className="is-primary" onClick={onClose}>
          Close
        </button>
      </div>

      <div className="typology-lab-canvas">
        <Canvas
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
          dpr={[1, 1.5]}
          frameloop="always"
        >
          <OrthographicCamera makeDefault zoom={10} near={0.1} far={4000} />
          <LabScene family={family} seed={seed} wear={wear} viewMode={viewMode} />
        </Canvas>
      </div>
    </div>
  )
}
