/**
 * Typology lab Stages row — new / settled / abandoned / reclaimed
 * side by side for the current form. Shared wear material; no extra
 * city archetypes. Lab-only.
 */

import { Canvas, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo } from 'react'
import { BufferAttribute, Vector3, type BufferGeometry, type Material } from 'three'
import {
  createLabBuildingWearMaterial,
  syncWearUniforms,
} from '../buildingWearMaterial.ts'
import {
  createDefaultMateriality,
  materialityForCompare,
} from '../materiality.ts'
import type { BuildingFormId } from '../buildingTypeTable.ts'
import { BUILDING_TYPE_DEFAULTS } from '../buildingTypeTable.ts'
import {
  attachTypologyWearAttrs,
  nearGeometryForFormVariant,
} from './formNearGeo.ts'
import { labMassSize } from './plotSizes.ts'

const STAGES = [
  { wear: 0, label: 'New', years: 0 },
  { wear: 1, label: 'Settled', years: 20 },
  { wear: 2, label: 'Abandoned', years: 40 },
  /** 2.9 keeps reclaim look without adopted claim bands. */
  { wear: 2.9, label: 'Reclaimed', years: 58 },
] as const

function stageGeo(form: BuildingFormId, seed: number, wear: number) {
  const base = nearGeometryForFormVariant(form, seed, 0)
  const g = attachTypologyWearAttrs(base, wear, form, seed, 0)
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
  const mass = labMassSize(form, BUILDING_TYPE_DEFAULTS[form].size.storyMax)
  const pitch = Math.max(mass.width, mass.depth) * 1.55 + 2.5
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
    const span = pitch * 3.2
    const dist = Math.max(14, span * 0.85)
    camera.position.set(0, dist * 0.42, dist)
    camera.lookAt(new Vector3(0, mass.height * 0.25, 0))
    if ('fov' in camera) {
      ;(camera as typeof camera & { fov: number }).fov = 28
    }
    camera.updateProjectionMatrix()
  }, [camera, pitch, mass.height])

  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight position={[4, 8, 3]} intensity={1.15} />
      {geos.map((g, i) => (
        <mesh
          key={STAGES[i]!.label}
          geometry={g as BufferGeometry}
          material={material}
          position={[(i - 1.5) * pitch, 0, 0]}
        />
      ))}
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
    syncWearUniforms(bundle.uniforms, matLive, 'normal')
    bundle.uniforms.uUseVertexBase.value = 1
    bundle.material.needsUpdate = true
  }, [bundle, matLive])

  useEffect(() => () => bundle.material.dispose(), [bundle])

  return (
    <div className="typology-lab-stages" aria-label="Stages">
      <div className="typology-lab-stages-head">
        <p className="typology-lab-stages-title">Stages</p>
        <div className="typology-lab-stages-labels">
          {STAGES.map((s) => (
            <span key={s.label}>
              {s.label} · {s.years}y
            </span>
          ))}
        </div>
      </div>
      <div className="typology-lab-stages-canvas">
        <Canvas
          frameloop="always"
          dpr={[1, 1.25]}
          gl={{ antialias: true, alpha: false, preserveDrawingBuffer: true }}
          camera={{ fov: 28, near: 0.05, far: 400, position: [0, 6, 16] }}
        >
          <color attach="background" args={['#14090e']} />
          <StagesScene form={form} seed={seed} material={bundle.material} />
        </Canvas>
      </div>
    </div>
  )
}
