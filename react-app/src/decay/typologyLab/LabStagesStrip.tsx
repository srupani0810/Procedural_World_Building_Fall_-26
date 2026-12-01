/**
 * Typology lab Stages row — NEW / SETTLED / ABANDONED / RECLAIMED
 * side by side for the current form. Shared camera; large meshes.
 */

import { Canvas, useThree } from '@react-three/fiber'
import { Html, OrthographicCamera } from '@react-three/drei'
import { useEffect, useLayoutEffect, useMemo } from 'react'
import { BufferAttribute, type BufferGeometry, type Material } from 'three'
import {
  createLabBuildingWearMaterial,
  syncWearUniforms,
} from '../buildingWearMaterial.ts'
import { getEndPaletteGrungy } from '../grungePalette.ts'
import {
  createDefaultMateriality,
  materialityForCompare,
} from '../materiality.ts'
import type { BuildingFormId } from '../buildingTypeTable.ts'
import {
  attachTypologyWearAttrs,
  landUseForForm,
  nearGeometryForFormVariant,
} from './formNearGeo.ts'
import { LAB_STORY_HEIGHT, labMassSize, labStoriesForVariant } from './plotSizes.ts'

export const STAGES = [
  { wear: 0, label: 'NEW', years: 0 },
  { wear: 1, label: 'SETTLED', years: 20 },
  { wear: 2, label: 'ABANDONED', years: 40 },
  /** 2.9 keeps reclaim look without adopted claim bands. */
  { wear: 2.9, label: 'RECLAIMED', years: 58 },
] as const

function landCodeForForm(form: BuildingFormId): number {
  const lu = landUseForForm(form)
  if (lu === 'industry') return 0
  if (lu === 'commerce') return 1
  if (lu === 'civic') return 3
  return 2
}

function stageGeo(form: BuildingFormId, seed: number, wear: number) {
  const base = nearGeometryForFormVariant(form, seed, 0)
  const g = attachTypologyWearAttrs(base, wear, form, seed, 0, {
    landUse: landCodeForForm(form),
  })
  const n = g.getAttribute('position').count
  g.setAttribute('aReclaimLit', new BufferAttribute(new Float32Array(n), 1))
  g.setAttribute('aClaimBands', new BufferAttribute(new Float32Array(n * 3), 3))
  const stages = new Float32Array(n)
  const wears = new Float32Array(n)
  const stageIdx = Math.min(3, Math.floor(wear + 1e-3))
  for (let i = 0; i < n; i++) {
    stages[i] = stageIdx
    wears[i] = wear
  }
  g.setAttribute('aStage', new BufferAttribute(stages, 1))
  g.setAttribute('aWear', new BufferAttribute(wears, 1))
  return g
}

function StagesScene({
  form,
  seed,
  material,
}: {
  form: BuildingFormId
  seed: number
  material: Material
}) {
  const stories = labStoriesForVariant(form, 0)
  const mass = labMassSize(form, stories)
  const pitch = Math.max(mass.width, mass.depth) * 2.1 + 3.5
  const geos = useMemo(
    () => STAGES.map((s) => stageGeo(form, seed, s.wear)),
    [form, seed],
  )

  useEffect(
    () => () => {
      for (const g of geos) g.dispose()
    },
    [geos],
  )

  const { camera } = useThree()
  useLayoutEffect(() => {
    // Shared camera for all four stages — buildings fill ~40% of view height.
    const span = pitch * 3.4
    const dist = Math.max(18, span * 0.72)
    camera.position.set(dist * 0.42, dist * 0.38, dist)
    camera.lookAt(0, LAB_STORY_HEIGHT * stories * 0.35, 0)
    if ('zoom' in camera) {
      ;(camera as { zoom: number; updateProjectionMatrix: () => void }).zoom =
        11.5
      ;(
        camera as { updateProjectionMatrix: () => void }
      ).updateProjectionMatrix()
    }
  }, [camera, pitch, stories])

  const labelY = -0.55

  return (
    <>
      <color attach="background" args={['#14090e']} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[4, 8, 3]} intensity={1.15} />
      {geos.map((g, i) => {
        const x = (i - 1.5) * pitch
        const s = STAGES[i]!
        return (
          <group key={s.label} position={[x, 0, 0]}>
            <mesh
              geometry={g as BufferGeometry}
              material={material}
              scale={[mass.width * 1.15, LAB_STORY_HEIGHT, mass.depth * 1.15]}
            />
            <Html
              position={[0, labelY, mass.depth * 0.55]}
              center
              style={{
                pointerEvents: 'none',
                fontSize: '10px',
                letterSpacing: '0.08em',
                color: '#d12e1f',
                textTransform: 'uppercase',
                whiteSpace: 'nowrap',
                fontFamily: "'Space Mono', ui-monospace, monospace",
                textAlign: 'center',
              }}
            >
              {s.label}
              <br />
              <span style={{ color: '#cbb9a8', fontSize: '9px' }}>
                {s.years}y
              </span>
            </Html>
          </group>
        )
      })}
    </>
  )
}

export function LabStagesStrip({
  form,
  seed,
}: {
  form: BuildingFormId
  seed: number
}) {
  const matLive = useMemo(
    () => materialityForCompare(createDefaultMateriality()),
    [],
  )
  const bundle = useMemo(() => createLabBuildingWearMaterial(matLive), [matLive])

  useEffect(() => {
    syncWearUniforms(bundle.uniforms, matLive, 'normal', false, getEndPaletteGrungy())
    bundle.uniforms.uUseVertexBase.value = 1
    bundle.material.needsUpdate = true
  }, [bundle, matLive])

  useEffect(() => () => bundle.material.dispose(), [bundle])

  return (
    <div
      className="typology-lab-stages"
      aria-label="Stages"
      data-testid="typology-stages"
    >
      <div className="typology-lab-stages-head">
        <p className="typology-lab-stages-title">Stages</p>
        <div className="typology-lab-stages-labels">
          <span>Same form · shared camera · NEW → RECLAIMED</span>
        </div>
      </div>
      <div className="typology-lab-stages-canvas">
        <Canvas
          frameloop="always"
          dpr={[1, 1.25]}
          gl={{ antialias: true, alpha: false, preserveDrawingBuffer: true }}
        >
          <OrthographicCamera makeDefault zoom={11.5} near={0.1} far={4000} />
          <StagesScene form={form} seed={seed} material={bundle.material} />
        </Canvas>
      </div>
    </div>
  )
}
