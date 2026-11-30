/**
 * Typology lab — labeled grid of each form × 6 seeded near-LOD variants.
 * Reuses city form builders; New-stage palette by default; wear stage 0–3.
 */

import { Canvas, useThree } from '@react-three/fiber'
import { Html, OrthographicCamera } from '@react-three/drei'
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { Color } from 'three'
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
  TYPOLOGY_FORMS,
  TYPOLOGY_VARIANT_COUNT,
} from './formNearGeo.ts'
import './TypologyLab.css'

export type TypologyFamily = 'all' | 'housing' | 'commerce' | 'industry' | 'civic'

type Props = {
  open: boolean
  onClose: () => void
  /** Optional external control of family filter (screenshots). */
  initialFamily?: TypologyFamily
  initialSeed?: number
  initialWear?: number
}

const COL_GAP = 3.4
const ROW_GAP = 5.6
const FAMILY_GAP = 1.8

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

function VariantMesh({
  form,
  seed,
  variantIndex,
  wear,
  material,
}: {
  form: BuildingFormId
  seed: number
  variantIndex: number
  wear: number
  material: ReturnType<typeof createLabBuildingWearMaterial>['material']
}) {
  const geo = useMemo(() => {
    const base = nearGeometryForFormVariant(form, seed, variantIndex)
    return attachTypologyWearAttrs(base, wear, form, seed, variantIndex)
  }, [form, seed, variantIndex, wear])

  useEffect(() => () => geo.dispose(), [geo])

  const sy = Math.max(
    1.6,
    BUILDING_TYPE_DEFAULTS[form].size.storyMin * (form === 'civic' ? 1.2 : 0.55),
  )

  return (
    <mesh
      geometry={geo}
      material={material}
      scale={[1.15, sy, 1.15]}
      castShadow={false}
      receiveShadow={false}
    />
  )
}

function FormRow({
  form,
  seed,
  wear,
  material,
  z,
}: {
  form: BuildingFormId
  seed: number
  wear: number
  material: ReturnType<typeof createLabBuildingWearMaterial>['material']
  z: number
}) {
  const label = BUILDING_TYPE_DEFAULTS[form].label
  const rowWidth = (TYPOLOGY_VARIANT_COUNT - 1) * COL_GAP
  return (
    <group position={[0, 0, z]}>
      <Html position={[-rowWidth * 0.5 - 1.6, 1.2, 0]} center className="typology-lab-html-label">
        {label}
      </Html>
      {Array.from({ length: TYPOLOGY_VARIANT_COUNT }, (_, i) => (
        <group key={i} position={[-rowWidth * 0.5 + i * COL_GAP, 0, 0]}>
          <VariantMesh
            form={form}
            seed={seed}
            variantIndex={i}
            wear={wear}
            material={material}
          />
        </group>
      ))}
    </group>
  )
}

function LabScene({
  family,
  seed,
  wear,
}: {
  family: TypologyFamily
  seed: number
  wear: number
}) {
  const forms = useMemo(() => formsForFamily(family), [family])
  const matLive = useMemo(
    () => materialityForCompare(createDefaultMateriality()),
    [],
  )
  const bundle = useMemo(() => createLabBuildingWearMaterial(matLive), [matLive])

  useEffect(() => {
    syncWearUniforms(bundle.uniforms, matLive, 'normal')
    bundle.uniforms.uUseVertexBase.value = 1
    // New-stage look: keep wear scrub at the selected stage via vertex attrs.
    bundle.material.needsUpdate = true
  }, [bundle, matLive, wear])

  useEffect(() => () => bundle.material.dispose(), [bundle])

  const layout = useMemo(() => {
    const rows: Array<{
      kind: 'family' | 'form'
      form?: BuildingFormId
      family?: string
      z: number
    }> = []
    let z = 0
    if (family === 'all') {
      for (const fam of FAMILY_ORDER) {
        const group = forms.filter((f) => BUILDING_TYPE_DEFAULTS[f].family === fam)
        if (group.length === 0) continue
        rows.push({ kind: 'family', family: fam, z })
        z += 1.1
        for (const form of group) {
          rows.push({ kind: 'form', form, z })
          z += ROW_GAP
        }
        z += FAMILY_GAP
      }
    } else {
      for (const form of forms) {
        rows.push({ kind: 'form', form, z })
        z += ROW_GAP
      }
    }
    return { rows, depth: Math.max(z, ROW_GAP) }
  }, [family, forms])

  const { camera, invalidate } = useThree()
  useLayoutEffect(() => {
    const midZ = layout.depth * 0.5 - ROW_GAP * 0.5
    const spanX = (TYPOLOGY_VARIANT_COUNT - 1) * COL_GAP + 2
    const spanZ = Math.max(layout.depth, ROW_GAP)
    const dist = Math.max(spanX, spanZ) * 0.72
    // Isometric-style 3/4: equal X/Z bias, elevated Y.
    camera.position.set(dist * 0.92, dist * 0.78, midZ + dist * 0.92)
    camera.lookAt(0, 0.8, midZ)
    if ('zoom' in camera) {
      const ortho = camera as typeof camera & { zoom: number }
      const fit = Math.min(38, 520 / Math.max(spanX, spanZ))
      ortho.zoom = Math.max(18, fit)
    }
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, invalidate, layout.depth, family, seed, wear])

  const groundW = (TYPOLOGY_VARIANT_COUNT - 1) * COL_GAP + 8
  const groundD = layout.depth + 6
  const midZ = layout.depth * 0.5 - ROW_GAP * 0.5

  return (
    <>
      <color attach="background" args={['#14090e']} />
      <ambientLight intensity={0.72} />
      <directionalLight position={[8, 14, 6]} intensity={1.05} color="#fff4e6" />
      <directionalLight position={[-6, 6, -4]} intensity={0.35} color="#9a8dba" />

      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.01, midZ]}
        receiveShadow={false}
      >
        <planeGeometry args={[groundW, groundD]} />
        <meshBasicMaterial color={new Color('#2b1a24')} />
      </mesh>

      {layout.rows.map((row, i) =>
        row.kind === 'family' ? (
          <Html
            key={`fam-${row.family}-${i}`}
            position={[
              -((TYPOLOGY_VARIANT_COUNT - 1) * COL_GAP) * 0.5 - 1.6,
              2.2,
              row.z,
            ]}
            center
            className="typology-lab-html-label is-family"
          >
            {row.family}
          </Html>
        ) : row.form ? (
          <FormRow
            key={`${row.form}-${seed}-${wear}`}
            form={row.form}
            seed={seed}
            wear={wear}
            material={bundle.material}
            z={row.z}
          />
        ) : null,
      )}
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

  useEffect(() => {
    if (!open) return
    setFamily(initialFamily)
    setSeed(initialSeed)
    setSeedDraft(String(initialSeed))
    setWear(initialWear)
  }, [open, initialFamily, initialSeed, initialWear])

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

        <button type="button" className="is-primary" onClick={onClose}>
          Close
        </button>
      </div>

      <div className="typology-lab-canvas">
        <Canvas
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
          dpr={[1, 1.5]}
          frameloop="demand"
        >
          <OrthographicCamera makeDefault zoom={28} near={0.1} far={800} />
          <LabScene family={family} seed={seed} wear={wear} />
        </Canvas>
      </div>
    </div>
  )
}

