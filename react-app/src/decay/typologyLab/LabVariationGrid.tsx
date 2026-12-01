/**
 * Lab Variation grid — 16 buildings of the same archetype at the same wear,
 * each labeled with its WEATHERING_PERSONALITY. Deterministic site variants.
 */

import { Canvas } from '@react-three/fiber'
import { Html, OrthographicCamera } from '@react-three/drei'
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { useThree } from '@react-three/fiber'
import type { BuildingFormId } from '../buildingTypeTable.ts'
import {
  createLabBuildingWearMaterial,
  syncWearUniforms,
} from '../buildingWearMaterial.ts'
import { getEndPaletteGrungy } from '../grungePalette.ts'
import {
  createDefaultMateriality,
  materialityForCompare,
} from '../materiality.ts'
import {
  attachTypologyWearAttrs,
  nearGeometryForFormVariant,
  recipeAndTraceForFormVariant,
  variationCtxForIndex,
  variationPlotId,
} from './formNearGeo.ts'
import {
  LAB_PLOT_SIZE,
  LAB_STORY_HEIGHT,
  labMassSize,
  labStoriesForVariant,
} from './plotSizes.ts'
import { sampleRecipeWithTrace } from '../typologyGrammar.ts'
import type { GrammarFormId } from '../typologyGrammar.ts'

export const VARIATION_GRID_COUNT = 16
const COLS = 4
const ROWS = 4

function VariationCell({
  form,
  seed,
  index,
  wear,
  material,
  x,
  z,
}: {
  form: BuildingFormId
  seed: number
  index: number
  wear: number
  material: ReturnType<typeof createLabBuildingWearMaterial>['material']
  x: number
  z: number
}) {
  const stories = labStoriesForVariant(form, index % 12)
  const mass = labMassSize(form, stories)
  const variantIndex = index % 12
  const ctx = useMemo(() => {
    const site = variationCtxForIndex(index, form)
    return { ...site, wear: Math.max(wear, site.wear ?? wear) }
  }, [index, form, wear])
  const plotId = useMemo(
    () => variationPlotId(form, seed, index),
    [form, seed, index],
  )
  const landCode =
    ctx.landUse === 'industry' || ctx.landUse === 'yard'
      ? 0
      : ctx.landUse === 'commerce'
        ? 1
        : ctx.landUse === 'civic'
          ? 3
          : 2

  const geo = useMemo(() => {
    const base = nearGeometryForFormVariant(form, seed + index * 17, variantIndex)
    return attachTypologyWearAttrs(base, wear, form, seed, variantIndex, {
      plotId,
      landUse: landCode,
    })
  }, [form, seed, index, wear, variantIndex, plotId, landCode])

  const personality = useMemo(() => {
    const { recipe } = sampleRecipeWithTrace(
      plotId,
      form as GrammarFormId,
      ctx,
    )
    return recipe.weatheringPersonality ?? 'clean-neglect'
  }, [form, plotId, ctx])

  useEffect(() => () => geo.dispose(), [geo])

  return (
    <group position={[x, 0, z]}>
      <mesh
        geometry={geo}
        material={material}
        scale={[mass.width, LAB_STORY_HEIGHT, mass.depth]}
        castShadow={false}
        receiveShadow={false}
      />
      <Html
        position={[0, -0.55, 0]}
        center
        style={{
          pointerEvents: 'none',
          fontSize: '9px',
          letterSpacing: '0.04em',
          color: '#f0d4c8',
          textTransform: 'uppercase',
          whiteSpace: 'nowrap',
          fontFamily: "'Space Mono', ui-monospace, monospace",
          marginTop: '6px',
          background: 'rgba(12, 8, 10, 0.92)',
          border: '1px solid #2b1a24',
          padding: '3px 8px 4px',
          lineHeight: 1.2,
        }}
      >
        {personality}
      </Html>
    </group>
  )
}

function VariationScene({
  form,
  seed,
  wear,
}: {
  form: BuildingFormId
  seed: number
  wear: number
}) {
  const { camera } = useThree()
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

  useEffect(
    () => () => {
      bundle.material.dispose()
    },
    [bundle],
  )

  const pitch = Math.max(LAB_PLOT_SIZE[form].w, LAB_PLOT_SIZE[form].d) * 1.35 + 3.2

  useLayoutEffect(() => {
    const span = pitch * 3.4
    const dist = Math.max(28, span * 1.05)
    camera.position.set(dist * 0.55, dist * 0.42, dist)
    camera.lookAt(0, LAB_STORY_HEIGHT * 0.55, 0)
    if ('zoom' in camera) {
      ;(camera as { zoom: number; updateProjectionMatrix: () => void }).zoom = 7.5
      ;(camera as { updateProjectionMatrix: () => void }).updateProjectionMatrix()
    }
  }, [camera, pitch])

  const cells = []
  for (let i = 0; i < VARIATION_GRID_COUNT; i++) {
    const col = i % COLS
    const row = Math.floor(i / COLS)
    const x = (col - (COLS - 1) * 0.5) * pitch
    const z = (row - (ROWS - 1) * 0.5) * pitch
    cells.push(
      <VariationCell
        key={i}
        form={form}
        seed={seed}
        index={i}
        wear={wear}
        material={bundle.material}
        x={x}
        z={z}
      />,
    )
  }

  return (
    <>
      <color attach="background" args={['#0c080a']} />
      <ambientLight intensity={0.58} />
      <directionalLight position={[5, 10, 4]} intensity={1.2} />
      {cells}
    </>
  )
}

/** Expose personality list for capture tooling / variety reports. */
export function variationPersonalitiesFor(
  form: BuildingFormId,
  seed: number,
  wear: number,
): string[] {
  const out: string[] = []
  for (let i = 0; i < VARIATION_GRID_COUNT; i++) {
    const plotId = variationPlotId(form, seed, i)
    const site = variationCtxForIndex(i, form)
    const { recipe } = sampleRecipeWithTrace(plotId, form as GrammarFormId, {
      ...site,
      wear: Math.max(wear, site.wear ?? wear),
    })
    out.push(recipe.weatheringPersonality ?? 'clean-neglect')
  }
  return out
}

export function LabVariationGrid({
  form,
  seed,
  wear,
}: {
  form: BuildingFormId
  seed: number
  wear: number
}) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    setReady(true)
  }, [])
  if (!ready) return null

  // Silence unused import warning path — recipeAndTrace kept for parity with lab.
  void recipeAndTraceForFormVariant

  return (
    <div
      className="typology-lab-variation"
      data-testid="typology-variation-grid"
      aria-label="Variation grid"
    >
      <div className="typology-lab-stages-head">
        <p className="typology-lab-stages-title">Variation</p>
        <div className="typology-lab-stages-labels">
          <span>Same archetype · same wear · 16 personalities</span>
        </div>
      </div>
      <div className="typology-lab-variation-canvas">
        <Canvas
          frameloop="always"
          dpr={[1, 1.5]}
          gl={{
            antialias: true,
            alpha: false,
            preserveDrawingBuffer: true,
            powerPreference: 'high-performance',
          }}
        >
          <OrthographicCamera makeDefault zoom={9} near={0.1} far={4000} />
          <VariationScene form={form} seed={seed} wear={wear} />
        </Canvas>
      </div>
    </div>
  )
}
