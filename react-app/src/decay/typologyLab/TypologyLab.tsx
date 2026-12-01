/**
 * Typology lab — 4×3 grid of 12 seeded near-LOD variants per form.
 * Labels off by default; city-distance view; rule trace for selection.
 */

import { Canvas, useThree } from '@react-three/fiber'
import { Html, OrthographicCamera } from '@react-three/drei'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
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
  getEndPaletteGrungy,
  setEndPaletteGrungy,
  subscribeEndPaletteGrungy,
} from '../grungePalette.ts'
import {
  createDefaultMateriality,
  materialityForCompare,
} from '../materiality.ts'
import { DECAY_FIELD_HALF } from '../params.ts'
import {
  attachTypologyWearAttrs,
  nearGeometryForFormVariant,
  recipeAndTraceForFormVariant,
  TYPOLOGY_FORMS,
  TYPOLOGY_VARIANT_COUNT,
} from './formNearGeo.ts'
import { LabStagesStrip } from './LabStagesStrip.tsx'
import { LabVariationGrid } from './LabVariationGrid.tsx'
import {
  LAB_PLOT_SIZE,
  LAB_STORY_HEIGHT,
  labMassSize,
  labStoriesForVariant,
  maxPlotSpan,
} from './plotSizes.ts'
import {
  WEATHERING_YEARS_MAX,
  wearFromYears,
  yearsFromWear,
} from '../weatheringYears.ts'
import './TypologyLab.css'

export type TypologyFamily = 'all' | 'housing' | 'commerce' | 'industry' | 'civic'
export type TypologyViewMode = 'threeQuarter' | 'side' | 'cityDistance'

type Props = {
  open: boolean
  onClose: () => void
  initialFamily?: TypologyFamily
  initialSeed?: number
  initialWear?: number
  /** Force-collapse the debug panel while the lab is open. */
  onLabOpenChange?: (open: boolean) => void
}

const FAMILY_ORDER: Array<'housing' | 'commerce' | 'industry' | 'civic'> = [
  'housing',
  'commerce',
  'industry',
  'civic',
]

const GRID_COLS = 4
const GRID_ROWS = 3

export function formsForFamily(family: TypologyFamily): BuildingFormId[] {
  if (family === 'all') return TYPOLOGY_FORMS
  return TYPOLOGY_FORMS.filter((id) => BUILDING_TYPE_DEFAULTS[id].family === family)
}

function downloadDataUrl(filename: string, dataUrl: string) {
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
}

/** Capture Stages + Variation canvases for the current lab form. */
export function captureLabContactCanvases(form: BuildingFormId): {
  stages: string | null
  variation: string | null
} {
  const lab = document.querySelector('[data-typology-lab="1"]')
  if (!lab) return { stages: null, variation: null }
  const stagesRoot = lab.querySelector('[data-testid="typology-stages"]')
  const varRoot = lab.querySelector('[data-testid="typology-variation-grid"]')
  const stagesCanvas = stagesRoot?.querySelector('canvas') as HTMLCanvasElement | null
  const varCanvas = varRoot?.querySelector('canvas') as HTMLCanvasElement | null
  let stages: string | null = null
  let variation: string | null = null
  try {
    if (stagesCanvas) stages = stagesCanvas.toDataURL('image/png')
  } catch {
    stages = null
  }
  try {
    if (varCanvas) variation = varCanvas.toDataURL('image/png')
  } catch {
    variation = null
  }
  void form
  return { stages, variation }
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
  showLabels,
  selected,
  onSelect,
}: {
  form: BuildingFormId
  seed: number
  variantIndex: number
  wear: number
  material: ReturnType<typeof createLabBuildingWearMaterial>['material']
  x: number
  z: number
  showLabels: boolean
  selected: boolean
  onSelect: () => void
}) {
  const plot = LAB_PLOT_SIZE[form]
  const stories = labStoriesForVariant(form, variantIndex)
  const mass = labMassSize(form, stories)

  const geo = useMemo(() => {
    const base = nearGeometryForFormVariant(form, seed, variantIndex)
    return attachTypologyWearAttrs(base, wear, form, seed, variantIndex)
  }, [form, seed, variantIndex, wear])

  const { recipe, traceCompact } = useMemo(
    () => recipeAndTraceForFormVariant(form, seed, variantIndex),
    [form, seed, variantIndex],
  )

  useEffect(() => () => geo.dispose(), [geo])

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
        onClick={(e) => {
          e.stopPropagation()
          onSelect()
        }}
      />
      {selected ? (
        <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <ringGeometry args={[Math.max(plot.w, plot.d) * 0.42, Math.max(plot.w, plot.d) * 0.48, 32]} />
          <meshBasicMaterial color="#d12e1f" transparent opacity={0.85} depthWrite={false} />
        </mesh>
      ) : null}
      {showLabels ? (
        <Html
          position={[0, 0.08, plot.d * 0.5 + 1.1]}
          center
          className="typology-lab-html-label is-recipe"
          style={{ pointerEvents: 'none', maxWidth: '11rem', fontSize: '10px' }}
        >
          {recipe}
          <br />
          <span style={{ opacity: 0.75 }}>{traceCompact.slice(0, 120)}</span>
        </Html>
      ) : null}
    </group>
  )
}

function LabScene({
  form,
  seed,
  wear,
  viewMode,
  showLabels,
  grunge,
  selectedIndex,
  onSelect,
}: {
  form: BuildingFormId
  seed: number
  wear: number
  viewMode: TypologyViewMode
  showLabels: boolean
  grunge: boolean
  selectedIndex: number
  onSelect: (i: number) => void
}) {
  const forms = useMemo(() => [form], [form])
  const widest = useMemo(() => maxPlotSpan(forms), [forms])
  /** Cell pitch ≥ 1.5× widest building. */
  const cellPitch = useMemo(() => widest * 1.5, [widest])

  const matLive = useMemo(
    () => materialityForCompare(createDefaultMateriality()),
    [],
  )
  const bundle = useMemo(() => createLabBuildingWearMaterial(matLive), [matLive])

  useEffect(() => {
    syncWearUniforms(bundle.uniforms, matLive, 'normal', false, grunge)
    bundle.uniforms.uUseVertexBase.value = 1
    bundle.material.needsUpdate = true
  }, [bundle, matLive, wear, grunge])

  useEffect(() => () => bundle.material.dispose(), [bundle])

  const cells = useMemo(() => {
    const out: Array<{ i: number; x: number; z: number }> = []
    const rowW = (GRID_COLS - 1) * cellPitch
    const colD = (GRID_ROWS - 1) * cellPitch
    for (let i = 0; i < TYPOLOGY_VARIANT_COUNT; i++) {
      const col = i % GRID_COLS
      const row = Math.floor(i / GRID_COLS)
      out.push({
        i,
        x: -rowW * 0.5 + col * cellPitch,
        z: -colD * 0.5 + row * cellPitch,
      })
    }
    return out
  }, [cellPitch])

  const span = cellPitch * Math.max(GRID_COLS, GRID_ROWS)

  const { camera, invalidate } = useThree()
  useLayoutEffect(() => {
    if (viewMode === 'cityDistance') {
      // Match Illustration View framing scale (field half → viewH).
      const half = DECAY_FIELD_HALF
      const viewH = half * 2.48
      const dist = half * 1.85
      const yaw = Math.PI / 4
      const elev = (35 * Math.PI) / 180
      camera.position.set(
        Math.cos(elev) * Math.sin(yaw) * dist,
        2 + Math.sin(elev) * dist,
        Math.cos(elev) * Math.cos(yaw) * dist,
      )
      camera.lookAt(0, 2, 0)
      if ('zoom' in camera) {
        const ortho = camera as typeof camera & { zoom: number }
        // Lab canvas height ≈ window; approximate city zoom so the 4×3 reads as city-scale.
        ortho.zoom = Math.max(0.28, 720 / Math.max(1, viewH))
      }
    } else if (viewMode === 'side') {
      const dist = Math.max(40, widest * 2.2)
      const tallest = labMassSize(form, BUILDING_TYPE_DEFAULTS[form].size.storyMax).height
      camera.position.set(0, tallest * 0.45, -dist)
      camera.lookAt(0, tallest * 0.35, 0)
      if ('zoom' in camera) {
        const ortho = camera as typeof camera & { zoom: number }
        ortho.zoom = Math.max(2, Math.min(16, 520 / Math.max(span, 40)))
      }
    } else {
      const dist = span * 0.85
      camera.position.set(dist * 0.95, dist * 0.7, dist * 0.95)
      camera.lookAt(0, span * 0.05, 0)
      if ('zoom' in camera) {
        const ortho = camera as typeof camera & { zoom: number }
        ortho.zoom = Math.max(2.2, Math.min(18, 320 / span))
      }
    }
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, invalidate, viewMode, span, widest, form, seed, wear])

  const groundW = span + 28
  const groundD = span + 28

  return (
    <>
      <color attach="background" args={['#14090e']} />
      <hemisphereLight args={['#D8C8B8', '#B8B1B6', 0.82]} />
      <ambientLight intensity={0.44} color="#F0E8E0" />
      <directionalLight position={[8, 14, 4]} intensity={1.55} color="#FFF0D8" castShadow={false} />
      <directionalLight position={[-5, 4, -3]} intensity={0.24} color="#C8B8D8" />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow={false}>
        <planeGeometry args={[groundW, groundD]} />
        <meshBasicMaterial color={new Color('#1a0f14')} />
      </mesh>

      {cells.map((c) => (
        <VariantCell
          key={`${form}-${seed}-${wear}-${c.i}`}
          form={form}
          seed={seed}
          variantIndex={c.i}
          wear={wear}
          material={bundle.material}
          x={c.x}
          z={c.z}
          showLabels={showLabels}
          selected={selectedIndex === c.i}
          onSelect={() => onSelect(c.i)}
        />
      ))}
    </>
  )
}

export function TypologyLab({
  open,
  onClose,
  initialFamily = 'housing',
  initialSeed = 42,
  initialWear = 0,
  onLabOpenChange,
}: Props) {
  const [family, setFamily] = useState<TypologyFamily>(
    initialFamily === 'all' ? 'housing' : initialFamily,
  )
  const familyForms = useMemo(() => formsForFamily(family), [family])
  const [form, setForm] = useState<BuildingFormId>(familyForms[0] ?? 'row')
  const [seed, setSeed] = useState(initialSeed)
  const [seedDraft, setSeedDraft] = useState(String(initialSeed))
  const [wear, setWear] = useState(initialWear)
  const [years, setYears] = useState(() => yearsFromWear(initialWear))
  const [viewMode, setViewMode] = useState<TypologyViewMode>('threeQuarter')
  const [showLabels, setShowLabels] = useState(false)
  const [grunge, setGrunge] = useState(() => getEndPaletteGrungy())
  const [selectedIndex, setSelectedIndex] = useState(0)

  useEffect(() => subscribeEndPaletteGrungy(() => setGrunge(getEndPaletteGrungy())), [])
  const [labFps, setLabFps] = useState(0)
  const [contactBusy, setContactBusy] = useState(false)
  const contactCancel = useRef(false)

  const setWearSynced = (w: number) => {
    const ww = Math.max(0, Math.min(3, w))
    setWear(ww)
    setYears(yearsFromWear(ww))
  }
  const setYearsSynced = (y: number) => {
    const yy = Math.max(0, Math.min(WEATHERING_YEARS_MAX, y))
    setYears(yy)
    setWear(wearFromYears(yy))
  }

  useEffect(() => {
    onLabOpenChange?.(open)
  }, [open, onLabOpenChange])

  useEffect(() => {
    if (!open) return
    const fam = initialFamily === 'all' ? 'housing' : initialFamily
    setFamily(fam)
    const forms = formsForFamily(fam)
    setForm(forms[0] ?? 'row')
    setSeed(initialSeed)
    setSeedDraft(String(initialSeed))
    setWearSynced(initialWear)
    setViewMode('threeQuarter')
    setShowLabels(false)
    setSelectedIndex(0)
  }, [open, initialFamily, initialSeed, initialWear])

  useEffect(() => {
    if (!familyForms.includes(form)) {
      setForm(familyForms[0] ?? 'row')
      setSelectedIndex(0)
    }
  }, [family, familyForms, form])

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

  const selection = useMemo(
    () => recipeAndTraceForFormVariant(form, seed, selectedIndex),
    [form, seed, selectedIndex],
  )

  if (!open) return null

  const applySeed = () => {
    const n = Number.parseInt(seedDraft, 10)
    setSeed(Number.isFinite(n) ? n : 0)
  }

  const reseed = () => {
    // Lab-only UI reseed — not used by city generation.
    const n = (Math.floor(Math.random() * 90000) + 1000) | 0
    setSeed(n)
    setSeedDraft(String(n))
  }

  const runContactSheet = useCallback(async () => {
    if (contactBusy) return
    setContactBusy(true)
    contactCancel.current = false
    const prevFamily = family
    const prevForm = form
    const saved: string[] = []
    try {
      for (const fam of FAMILY_ORDER) {
        const forms = formsForFamily(fam)
        setFamily(fam)
        for (const f of forms) {
          if (contactCancel.current) break
          setForm(f)
          setSelectedIndex(0)
          // Allow Stages + Variation to remount for the new form.
          await new Promise((r) => setTimeout(r, 900))
          const { stages, variation } = captureLabContactCanvases(f)
          if (stages) {
            const name = `contact-${fam}-${f}-stages.png`
            downloadDataUrl(name, stages)
            saved.push(name)
          }
          if (variation) {
            const name = `contact-${fam}-${f}-variation.png`
            downloadDataUrl(name, variation)
            saved.push(name)
          }
          await new Promise((r) => setTimeout(r, 200))
        }
      }
    } finally {
      setFamily(prevFamily)
      setForm(prevForm)
      setContactBusy(false)
      ;(
        window as unknown as { __decayContactSheetLast?: string[] }
      ).__decayContactSheetLast = saved
    }
  }, [contactBusy, family, form])

  useEffect(() => {
    ;(
      window as unknown as {
        __decayRunContactSheet?: () => Promise<void>
      }
    ).__decayRunContactSheet = () => runContactSheet()
    return () => {
      delete (
        window as unknown as { __decayRunContactSheet?: unknown }
      ).__decayRunContactSheet
    }
  }, [runContactSheet])

  return (
    <div className="typology-lab" data-typology-lab="1" role="dialog" aria-label="Typology lab">
      <div className="typology-lab-bar">
        <p className="typology-lab-title">Typology lab</p>

        <label>
          Family
          <select
            value={family}
            onChange={(e) => {
              const f = e.target.value as TypologyFamily
              setFamily(f === 'all' ? 'housing' : f)
            }}
            data-testid="typology-family"
          >
            {FAMILY_ORDER.map((f) => (
              <option key={f} value={f}>
                {f[0]!.toUpperCase() + f.slice(1)}
              </option>
            ))}
          </select>
        </label>

        <label>
          Form
          <select
            value={form}
            onChange={(e) => {
              setForm(e.target.value as BuildingFormId)
              setSelectedIndex(0)
            }}
            data-testid="typology-form"
          >
            {familyForms.map((id) => (
              <option key={id} value={id}>
                {BUILDING_TYPE_DEFAULTS[id].label}
              </option>
            ))}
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
              className={Math.round(wear) === s ? 'is-on' : undefined}
              onClick={() => setWearSynced(s)}
              data-testid={`typology-wear-${s}`}
            >
              {s}
            </button>
          ))}
        </span>

        <label className="typology-lab-years" data-testid="typology-years">
          Years
          <input
            type="range"
            min={0}
            max={WEATHERING_YEARS_MAX}
            step={0.5}
            value={years}
            onChange={(e) => setYearsSynced(Number(e.target.value))}
          />
          <span>{years.toFixed(0)}</span>
        </label>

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
          <button
            type="button"
            className={viewMode === 'cityDistance' ? 'is-on' : undefined}
            onClick={() => setViewMode('cityDistance')}
            data-testid="typology-view-city"
          >
            City distance
          </button>
        </span>

        <label className="typology-lab-check">
          <input
            type="checkbox"
            checked={showLabels}
            onChange={(e) => setShowLabels(e.target.checked)}
            data-testid="typology-labels"
          />
          Labels
        </label>

        <label
          className="typology-lab-check"
          title="End palette: grungy dark tones vs current ramps"
        >
          <input
            type="checkbox"
            checked={grunge}
            onChange={(e) => {
              setEndPaletteGrungy(e.target.checked)
              setGrunge(e.target.checked)
            }}
            data-testid="typology-end-palette-grunge"
          />
          End palette: {grunge ? 'grungy' : 'current'}
        </label>

        <span className="typology-lab-fps" data-testid="typology-fps">
          {labFps > 0 ? `${labFps} fps` : '— fps'}
        </span>

        <button
          type="button"
          data-testid="typology-contact-sheet"
          disabled={contactBusy}
          onClick={() => void runContactSheet()}
          title="Render Stages + Variation for every form and download PNGs"
        >
          {contactBusy ? 'Contact…' : 'Contact sheet'}
        </button>

        <button type="button" className="is-primary" onClick={onClose}>
          Close
        </button>
      </div>

      <div className="typology-lab-trace" data-testid="typology-trace">
        <strong>
          #{selectedIndex} · {BUILDING_TYPE_DEFAULTS[form].label}
        </strong>
        <span className="typology-lab-trace-recipe">{selection.recipe}</span>
        <pre className="typology-lab-trace-body">{selection.traceLines}</pre>
      </div>

      <div className="typology-lab-canvas">
        <Canvas
          gl={{
            antialias: true,
            alpha: false,
            powerPreference: 'high-performance',
            preserveDrawingBuffer: true,
          }}
          dpr={[1, 1.5]}
          frameloop="always"
        >
          <OrthographicCamera makeDefault zoom={10} near={0.1} far={4000} />
          <LabScene
            form={form}
            seed={seed}
            wear={wear}
            viewMode={viewMode}
            showLabels={showLabels}
            grunge={grunge}
            selectedIndex={selectedIndex}
            onSelect={setSelectedIndex}
          />
        </Canvas>
      </div>

      <LabStagesStrip form={form} seed={seed} />
      <LabVariationGrid form={form} seed={seed} wear={Math.max(wear, 2)} />
    </div>
  )
}
