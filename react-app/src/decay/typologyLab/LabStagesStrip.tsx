/**
 * Typology lab Stages row — NEW / SETTLED / ABANDONED / RECLAIMED
 * side by side for the current form. Shared camera; all four fit the strip.
 */

import { Canvas, useThree } from '@react-three/fiber'
import { Html, OrthographicCamera } from '@react-three/drei'
import { useEffect, useLayoutEffect, useMemo, type CSSProperties } from 'react'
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

const LABEL_STYLE: CSSProperties = {
  pointerEvents: 'none',
  fontSize: '10px',
  letterSpacing: '0.08em',
  color: '#f0d4c8',
  textTransform: 'uppercase',
  whiteSpace: 'nowrap',
  fontFamily: "'Space Mono', ui-monospace, monospace",
  textAlign: 'center',
  background: 'rgba(12, 8, 10, 0.92)',
  border: '1px solid #2b1a24',
  padding: '4px 10px 5px',
  borderRadius: 0,
  lineHeight: 1.25,
}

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
  // Footprint + height → uniform scale so each building fits its quarter.
  const foot = Math.max(mass.width, mass.depth) * 1.15
  const height = LAB_STORY_HEIGHT * Math.max(1, stories) * 0.55
  const cell = Math.max(foot, height * 0.85) + 1.2
  const pitch = cell * 1.15
  const fitScale = Math.min(1, (cell * 0.78) / Math.max(foot, height * 0.9, 1e-3))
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

  const { camera, size } = useThree()
  useLayoutEffect(() => {
    // Shared camera — all four stages fully inside the strip at 1280 and 1920.
    const spanX = pitch * 3.15
    const spanY = cell * 1.35
    const aspect = Math.max(0.5, size.width / Math.max(1, size.height))
    const viewH = spanY * 1.08
    const viewW = spanX * 1.08
    const zoom = Math.min(
      size.height / Math.max(1, viewH),
      size.width / Math.max(1, viewW * aspect > 0 ? viewW : viewW),
    )
    const dist = Math.max(22, spanX * 0.55)
    camera.position.set(dist * 0.38, dist * 0.34, dist)
    camera.lookAt(0, height * 0.28 * fitScale, 0)
    if ('zoom' in camera) {
      ;(camera as { zoom: number; updateProjectionMatrix: () => void }).zoom =
        Math.max(4.5, zoom * 0.92)
      ;(
        camera as { updateProjectionMatrix: () => void }
      ).updateProjectionMatrix()
    }
  }, [camera, pitch, cell, height, fitScale, size.width, size.height])

  const labelY = -cell * 0.42 * fitScale - 0.35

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
              scale={[
                mass.width * 1.15 * fitScale,
                LAB_STORY_HEIGHT * fitScale,
                mass.depth * 1.15 * fitScale,
              ]}
            />
            <Html position={[0, labelY, 0]} center style={LABEL_STYLE}>
              <div>{s.label}</div>
              <div style={{ color: '#cbb9a8', fontSize: '9px' }}>{s.years}y</div>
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
          <OrthographicCamera makeDefault zoom={8} near={0.1} far={4000} />
          <StagesScene form={form} seed={seed} material={bundle.material} />
        </Canvas>
      </div>
    </div>
  )
}
