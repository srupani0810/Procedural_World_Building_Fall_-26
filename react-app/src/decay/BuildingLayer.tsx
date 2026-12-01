/**
 * Instanced building + foundation layer over morphology plots.
 * Shared wear material; instance attrs carry material id + wear.
 * Hover uses a grid lookup; never disables OrbitControls.
 */

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'

import { useFrame, useThree } from '@react-three/fiber'
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  Object3D,
  Plane,
  Raycaster,
  Vector2,
  Vector3,
} from 'three'
import {
  buildBuildings,
  buildClaimedBuildings,
  buildHoverIndex,
  lookupHover,
  type BuildingFormCensus,
  type BuildingHoverInfo,
  type BuildingInstance,
} from './buildings.ts'
import type { PlotCityFields } from './cityFields.ts'
import {
  decaySeedBuildKey,
  peekSeedBuildCache,
  seedSeedBuildCache,
} from './cityCaches.ts'

export { decaySeedBuildKey, peekSeedBuildCache, seedSeedBuildCache }
import {
  claimableHover,
  claimVacateProfile,
  findClaimablePlot,
  type PlayerClaim,
} from './claims.ts'
import { HousingDetailLayer } from './HousingDetailLayer.tsx'
import { CommerceDetailLayer } from './CommerceDetailLayer.tsx'
import { IndustryDetailLayer } from './IndustryDetailLayer.tsx'
import { CivicDetailLayer } from './CivicDetailLayer.tsx'
import {
  isDebugRuntimeEnabled,
  recordFormInstances,
  timedRebuild,
} from './debug/debugRuntime.ts'
import type { RoadGraph } from './roadGraph.ts'
import { auditStreetMess } from './streetAudit.ts'
import {
  landUseIndex,
  type LandUseViewMode,
  type PlotLandUse,
} from './landUse.ts'
import {
  createBuildingWearMaterial,
  createLabBuildingWearMaterial,
  seedFromPlot,
  syncWearUniforms,
  wallFamilyIdForBuilding,
} from './buildingWearMaterial.ts'
import {
  assignUniformZoomBands,
  weatherDetailFromLodBand,
} from './detailLod.ts'
import { subscribeEndPaletteGrungy } from './grungePalette.ts'
import { IllustrationSmoke } from './IllustrationSmoke.tsx'
import { LifeLayer } from './LifeLayer.tsx'
import {
  addBandUse,
  claimBandAttrs,
  formatReuseTooltip,
  pickClaimsByRule,
  shellFormOf,
  stackCountForForm,
  type ShellClaim,
} from './reuse.ts'
import { WearGeoOverlay } from './WearGeoOverlay.tsx'
import {
  fieldArray,
  heatmapColor,
  paintField,
  type FieldKind,
  type FieldMaps,
} from './fields.ts'
import type { HeightFn } from './directionField.ts'
import {
  exposedFailSide,
  type MaterialityParams,
} from './materiality.ts'
import type { MorphPlot } from './morphology.ts'
import {
  DECAY_FIELD_HALF,
  DECAY_FIELD_SIZE,
  type BuildingParams,
  type DecayViewParams,
} from './params.ts'
import {
  buildVacateProfiles,
  countStages,
  formatStageLog,
  isReclaimedOccupied,
  profileMap,
  runStageMonotonicityTest,
  sampleStageSeries,
  stageAtTime,
  stageIndex,
  wearStatsFor,
  type AbsenceClockParams,
  type LotStage,
  type StageCounts,
  type WearStats,
} from './timeline.ts'

const HOVER_MS = 70
const MAX_FOUNDATION_POOL = 12000
const HEAT_RES = 96

function kindOf(params: BuildingParams): FieldKind {
  return params.activeField
}

/** Densest main-street commerce cell — Stage 3 mid framing. */
function commerceFocusFromInstances(
  instances: {
    x: number
    z: number
    landUse?: string | null
    commerceKind?: string | null
    part?: string | null
  }[],
): { x: number; z: number; n: number } {
  const shops = instances.filter(
    (b) =>
      b.landUse === 'commerce' &&
      (b.commerceKind === 'mainBlock' || b.commerceKind === 'downtownBlock') &&
      b.part !== 'accent',
  )
  if (shops.length === 0) return { x: 28, z: 18, n: 0 }
  const cell = 20
  const bins = new Map<string, { n: number; sx: number; sz: number }>()
  for (const b of shops) {
    const ix = Math.floor(b.x / cell)
    const iz = Math.floor(b.z / cell)
    const key = `${ix}:${iz}`
    const row = bins.get(key) ?? { n: 0, sx: 0, sz: 0 }
    row.n += 1
    row.sx += b.x
    row.sz += b.z
    bins.set(key, row)
  }
  let best: { n: number; sx: number; sz: number } | null = null
  for (const row of bins.values()) {
    if (!best || row.n > best.n) best = row
  }
  if (best && best.n >= 2) {
    return { x: best.sx / best.n, z: best.sz / best.n, n: best.n }
  }
  const b = shops[0]!
  return { x: b.x, z: b.z, n: 1 }
}

/** A corner-shop plot for Stage 3 close framing. */
function cornerShopFocusFromInstances(
  instances: {
    x: number
    z: number
    landUse?: string | null
    commerceKind?: string | null
    housingCorner?: boolean | null
    part?: string | null
  }[],
): { x: number; z: number; n: number } {
  const corners = instances.filter(
    (b) =>
      b.landUse === 'commerce' &&
      b.commerceKind === 'cornerShop' &&
      b.part !== 'accent',
  )
  if (corners.length === 0) {
    const any = instances.find((b) => b.landUse === 'commerce')
    return any ? { x: any.x, z: any.z, n: 1 } : { x: 36, z: -22, n: 0 }
  }
  // Prefer a corner away from the absolute core so the shop reads at ¼ distance.
  let best = corners[0]!
  let bestScore = -1
  for (const b of corners) {
    const r = Math.hypot(b.x, b.z)
    const score = r >= 25 && r <= 90 ? r : r * 0.3
    if (score > bestScore) {
      best = b
      bestScore = score
    }
  }
  return { x: best.x, z: best.z, n: 1 }
}

/** Town hall or densest civic cluster — Stage 5 mid/close framing. */
function civicFocusFromInstances(
  instances: {
    x: number
    z: number
    landUse?: string | null
    civicKind?: string | null
    part?: string | null
  }[],
): { x: number; z: number; n: number } {
  const halls = instances.filter(
    (b) =>
      b.landUse === 'civic' &&
      b.civicKind === 'townHall' &&
      b.part !== 'accent',
  )
  if (halls.length > 0) {
    const b = halls[0]!
    return { x: b.x, z: b.z, n: halls.length }
  }
  const civic = instances.filter(
    (b) => b.landUse === 'civic' && b.part !== 'accent',
  )
  if (civic.length === 0) return { x: 12, z: 8, n: 0 }
  // Prefer courthouse, else densest cell.
  const court = civic.find((b) => b.civicKind === 'courthouse')
  if (court) return { x: court.x, z: court.z, n: 1 }
  let sx = 0
  let sz = 0
  for (const b of civic) {
    sx += b.x
    sz += b.z
  }
  return { x: sx / civic.length, z: sz / civic.length, n: civic.length }
}

/** Densest industry cell — Stage 4 mid/close framing (prefer factories inward). */
function industryFocusFromInstances(
  instances: {
    x: number
    z: number
    landUse?: string | null
    industryKind?: string | null
    part?: string | null
  }[],
): { x: number; z: number; n: number } {
  const plants = instances.filter(
    (b) =>
      b.landUse === 'industry' &&
      b.part !== 'accent' &&
      (b.industryKind === 'factory' ||
        b.industryKind === 'heavy' ||
        b.industryKind === 'warehouse'),
  )
  if (plants.length === 0) return { x: -48, z: 42, n: 0 }
  const cell = 28
  const bins = new Map<
    string,
    { n: number; sx: number; sz: number; factories: number }
  >()
  for (const b of plants) {
    const ix = Math.floor(b.x / cell)
    const iz = Math.floor(b.z / cell)
    const key = `${ix}:${iz}`
    const row = bins.get(key) ?? { n: 0, sx: 0, sz: 0, factories: 0 }
    row.n += 1
    row.sx += b.x
    row.sz += b.z
    if (b.industryKind === 'factory' || b.industryKind === 'heavy') {
      row.factories += 1
    }
    bins.set(key, row)
  }
  let best: {
    n: number
    sx: number
    sz: number
    factories: number
    score: number
  } | null = null
  for (const row of bins.values()) {
    const cx = row.sx / row.n
    const cz = row.sz / row.n
    const r = Math.hypot(cx, cz)
    // Prefer dense factory cells that are still on-plate (not extreme rim).
    const score =
      row.n * 2 +
      row.factories * 3 -
      (r > 160 ? (r - 160) * 0.08 : 0) +
      (r >= 50 && r <= 140 ? 8 : 0)
    if (!best || score > best.score) {
      best = { ...row, score }
    }
  }
  if (best && best.n >= 2) {
    return { x: best.sx / best.n, z: best.sz / best.n, n: best.n }
  }
  const b = plants[0]!
  return { x: b.x, z: b.z, n: 1 }
}

/** Densest housing cell off the downtown core — for mid/close Illustration framing. */
function housingFocusFromInstances(
  instances: { x: number; z: number; landUse?: string | null; housingKind?: string | null; part?: string | null }[],
): { x: number; z: number; n: number } {
  // Prefer row houses — Stage 2 mid/close must show gable vs cornice variety.
  const rows = instances.filter(
    (b) =>
      b.landUse === 'housing' &&
      b.housingKind === 'row' &&
      b.part !== 'accent' &&
      b.part !== 'unit',
  )
  const housing = (
    rows.length >= 12
      ? rows
      : instances.filter(
          (b) =>
            b.landUse === 'housing' &&
            b.housingKind &&
            b.part !== 'accent' &&
            b.part !== 'unit',
        )
  )
  if (housing.length === 0) return { x: 52, z: -38, n: 0 }
  const cell = 22
  const bins = new Map<string, { n: number; sx: number; sz: number }>()
  for (const b of housing) {
    const r = Math.hypot(b.x, b.z)
    if (r < 42) continue
    const ix = Math.floor(b.x / cell)
    const iz = Math.floor(b.z / cell)
    const key = `${ix}:${iz}`
    const row = bins.get(key) ?? { n: 0, sx: 0, sz: 0 }
    row.n += 1
    row.sx += b.x
    row.sz += b.z
    bins.set(key, row)
  }
  let best: { n: number; sx: number; sz: number } | null = null
  for (const row of bins.values()) {
    if (!best || row.n > best.n) best = row
  }
  if (best && best.n >= 4) {
    return { x: best.sx / best.n, z: best.sz / best.n, n: best.n }
  }
  // Fallback: farthest housing shell from origin.
  let far = housing[0]!
  let farR = Math.hypot(far.x, far.z)
  for (const b of housing) {
    const r = Math.hypot(b.x, b.z)
    if (r > farR) {
      far = b
      farR = r
    }
  }
  return { x: far.x, z: far.z, n: 1 }
}

function sampleGrid(grid: Float32Array, res: number, u: number, v: number) {
  const gx = u * (res - 1)
  const gz = v * (res - 1)
  const x0 = Math.max(0, Math.min(res - 2, Math.floor(gx)))
  const z0 = Math.max(0, Math.min(res - 2, Math.floor(gz)))
  const fx = gx - x0
  const fz = gz - z0
  const i00 = z0 * res + x0
  const a = grid[i00]!
  const b = grid[i00 + 1]!
  const c = grid[i00 + res]!
  const d = grid[i00 + res + 1]!
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz
}

function buildHeatGeometry(
  fields: FieldMaps,
  kind: FieldKind,
  heightAt: HeightFn,
): BufferGeometry {
  const res = HEAT_RES
  const grid = fieldArray(fields, kind)
  const fres = fields.res
  const pos = new Float32Array(res * res * 3)
  const col = new Float32Array(res * res * 3)
  const idx: number[] = []
  for (let iz = 0; iz < res; iz++) {
    for (let ix = 0; ix < res; ix++) {
      const u = ix / (res - 1)
      const v = iz / (res - 1)
      const x = -DECAY_FIELD_HALF + u * DECAY_FIELD_SIZE
      const z = -DECAY_FIELD_HALF + v * DECAY_FIELD_SIZE
      const i = iz * res + ix
      pos[i * 3] = x
      pos[i * 3 + 1] = heightAt(x, z) + 0.55
      pos[i * 3 + 2] = z
      const t = sampleGrid(grid, fres, u, v)
      const [r, g, b] = heatmapColor(t)
      col[i * 3] = r
      col[i * 3 + 1] = g
      col[i * 3 + 2] = b
    }
  }
  for (let iz = 0; iz < res - 1; iz++) {
    for (let ix = 0; ix < res - 1; ix++) {
      const a = iz * res + ix
      const b = a + 1
      const c = a + res
      const d = c + 1
      idx.push(a, c, b, b, c, d)
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(pos, 3))
  geo.setAttribute('color', new BufferAttribute(col, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

export function BuildingLayer({
  plots,
  heightAt,
  fields,
  fieldRevision,
  buildings,
  materiality,
  halfExtent,
  view,
  timelineT,
  absenceClock,
  tintMode = 'normal',
  onFieldsPainted,
  onHover,
  onAppendLog,
  onStageCensus,
  onStageSeries,
  onWearStats,
  onAbandonedUnclaimed,
  claims = [],
  claimEnabled = false,
  onClaim,
  shellClaims = [],
  claimMode = false,
  onShellClaimCommit,
  claimByRuleNonce = 0,
  landUseById,
  graph,
  onFormCensus,
  rowMeshRevision = 0,
  variationSeed = 42,
  plotFrontage = 8,
  cityFieldsById,
}: {
  plots: MorphPlot[]
  heightAt: HeightFn
  fields: FieldMaps
  fieldRevision: number
  buildings: BuildingParams
  materiality: MaterialityParams
  halfExtent: number
  view: DecayViewParams
  timelineT: number
  absenceClock: AbsenceClockParams
  tintMode?: LandUseViewMode
  onFieldsPainted: () => void
  onHover: (info: BuildingHoverInfo | null, sx: number, sy: number) => void
  onAppendLog: (lines: string[]) => void
  onStageCensus: (counts: StageCounts) => void
  onStageSeries: (series: { t: number; counts: StageCounts }[]) => void
  onWearStats?: (stats: WearStats) => void
  /** Abandoned (wear ≥ 2) shells with no adoption claim. */
  onAbandonedUnclaimed?: (n: number) => void
  /** Phase 2 open-lot claims (empty plots) — disabled for adoption-only. */
  claims?: PlayerClaim[]
  /** When true, click empty open lot to claim; hover shows claimable. */
  claimEnabled?: boolean
  onClaim?: (plotId: number) => void
  /** Phase 2 shell reuse claims (abandoned shells, wear ≥ 2). */
  shellClaims?: ShellClaim[]
  /** Claim mode: click abandoned shell to claim, stack, or unclaim. */
  claimMode?: boolean
  /** Commit a new, stacked, or empty (unclaim) shell claim. */
  onShellClaimCommit?: (claim: ShellClaim) => void
  /** Bump to run seeded Claim-by-rule. */
  claimByRuleNonce?: number
  landUseById?: ReadonlyMap<number, PlotLandUse>
  graph?: RoadGraph
  onFormCensus?: (census: BuildingFormCensus) => void
  /** Lab Apply — rebuild row house meshes only. */
  rowMeshRevision?: number
  /** Street variation seed — placement hashes (buildings-only). */
  variationSeed?: number
  /** Plot frontage — short dead-end threshold. */
  plotFrontage?: number
  /** Stage A centrality map — Stage C height / form pick. */
  cityFieldsById?: ReadonlyMap<number, import('./cityFields.ts').PlotCityFields>
}) {
  const buildingMesh = useRef<InstancedMesh>(null)
  const foundationMesh = useRef<InstancedMesh>(null)
  const dummy = useMemo(() => new Object3D(), [])
  const { camera, gl } = useThree()
  const controls = useThree((s) => s.controls) as { enabled?: boolean } | undefined
  const controlsRef = useRef(controls)
  controlsRef.current = controls
  const raycaster = useMemo(() => new Raycaster(), [])
  const ndc = useMemo(() => new Vector2(), [])
  const hit = useMemo(() => new Vector3(), [])
  const xzPlane = useMemo(() => new Plane(new Vector3(0, 1, 0), 0), [])

  const wearBundle = useMemo(() => createBuildingWearMaterial(materiality), [])
  const wearUniforms = wearBundle.uniforms
  const wearMaterial = wearBundle.material
  const partsWearBundle = useMemo(() => createLabBuildingWearMaterial(materiality), [])
  const partsWearUniforms = partsWearBundle.uniforms
  const partsWearMaterial = partsWearBundle.material

  useEffect(() => {
    const ill = !!view.illustrationView
    const sync = () => {
      syncWearUniforms(wearUniforms, materiality, tintMode, ill)
      syncWearUniforms(partsWearUniforms, materiality, tintMode, ill)
      partsWearUniforms.uUseVertexBase.value = 1
      wearMaterial.needsUpdate = true
      partsWearMaterial.needsUpdate = true
    }
    sync()
    return subscribeEndPaletteGrungy(sync)
  }, [
    materiality,
    wearUniforms,
    wearMaterial,
    partsWearUniforms,
    partsWearMaterial,
    tintMode,
    view.illustrationView,
  ])

  // Illustration: shader detail tracks ortho zoom only (same for every building).
  const illuDetailBand = useRef<'near' | 'mid' | 'far' | 'culled' | null>(null)
  useFrame(({ camera, size }) => {
    if (!view.illustrationView) return
    const { band } = assignUniformZoomBands({
      camera,
      canvasHeight: size.height,
      detailLevel: view.detailLevel ?? 'medium',
      prevBand: illuDetailBand.current,
    })
    illuDetailBand.current = band
    const d = weatherDetailFromLodBand(band)
    if (wearUniforms.uWeatherDetail.value !== d) {
      wearUniforms.uWeatherDetail.value = d
    }
    if (partsWearUniforms.uWeatherDetail.value !== d) {
      partsWearUniforms.uWeatherDetail.value = d
    }
  })

  useEffect(
    () => () => {
      wearMaterial.dispose()
      partsWearMaterial.dispose()
    },
    [wearMaterial, partsWearMaterial],
  )

  const claimById = useMemo(() => {
    const m = new Map<number, PlayerClaim>()
    for (const c of claims) m.set(c.plotId, c)
    return m
  }, [claims])
  const shellClaimById = useMemo(() => {
    const m = new Map<number, ShellClaim>()
    for (const c of shellClaims) m.set(c.plotId, c)
    return m
  }, [shellClaims])
  const shellClaimByIdRef = useRef(shellClaimById)
  shellClaimByIdRef.current = shellClaimById
  const claimModeRef = useRef(claimMode)
  claimModeRef.current = claimMode
  const onShellClaimCommitRef = useRef(onShellClaimCommit)
  onShellClaimCommitRef.current = onShellClaimCommit
  const cityFieldsRef = useRef(cityFieldsById)
  cityFieldsRef.current = cityFieldsById
  const halfExtentRef = useRef(halfExtent)
  halfExtentRef.current = halfExtent

  const seedBuildKey = [
    plots.length,
    fieldRevision,
    halfExtent,
    variationSeed,
    landUseById?.size ?? 0,
    buildings.storyHeight,
    buildings.minStories,
    buildings.maxStories,
    buildings.minSizeFill,
    buildings.maxSizeFill,
    buildings.floorMode,
    buildings.terrace,
    buildings.terraceStep,
    buildings.steepShrink,
    buildings.placementVariation,
    view.heightRange ?? 0.55,
    view.towerCount ?? 4,
    cityFieldsById?.size ?? 0,
  ].join('|')

  const seedBuild = useMemo(
    () =>
      timedRebuild('buildings', 'plots/fields/massing', () => {
        const cached = peekSeedBuildCache(seedBuildKey)
        let built = cached
        if (cached) {
          console.info('[decay-build] buildings cache hit', cached.instances.length)
        } else {
          const t0 = performance.now()
          built = buildBuildings(
            plots,
            fields,
            heightAt,
            buildings,
            landUseById,
            halfExtent,
            graph,
            variationSeed,
            {
              cityFieldsById,
              heightRange: view.heightRange ?? 0.55,
              towerCount: view.towerCount ?? 4,
            },
          )
          console.info(
            '[decay-build] buildings',
            Math.round(performance.now() - t0) + 'ms',
            'instances',
            built.instances.length,
          )
          // Empty graph on remount must not wipe a good city cache (Leave → Enter).
          if (plots.length > 0 && built.instances.length > 0) {
            seedSeedBuildCache(seedBuildKey, built)
          }
        }
        if (!built) {
          throw new Error('[decay-build] buildings missing')
        }
        ;(
          window as unknown as { __decayPlacementAudit?: unknown }
        ).__decayPlacementAudit = built.placementAudit
        ;(
          window as unknown as { __decayBuildingFitAudit?: unknown }
        ).__decayBuildingFitAudit = built.placementAudit.fit
        // Residential focus for mid/close Illustration framing (away from core).
        {
          ;(
            window as unknown as {
              __decayHousingFocus?: { x: number; z: number; n: number }
            }
          ).__decayHousingFocus = housingFocusFromInstances(built.instances)
          ;(
            window as unknown as {
              __decayCommerceFocus?: { x: number; z: number; n: number }
            }
          ).__decayCommerceFocus = commerceFocusFromInstances(built.instances)
          ;(
            window as unknown as {
              __decayCornerShopFocus?: { x: number; z: number; n: number }
            }
          ).__decayCornerShopFocus = cornerShopFocusFromInstances(
            built.instances,
          )
          ;(
            window as unknown as {
              __decayIndustryFocus?: { x: number; z: number; n: number }
            }
          ).__decayIndustryFocus = industryFocusFromInstances(built.instances)
          ;(
            window as unknown as {
              __decayCivicFocus?: { x: number; z: number; n: number }
            }
          ).__decayCivicFocus = civicFocusFromInstances(built.instances)
        }
        if (graph) {
          ;(
            window as unknown as { __decayStreetAudit?: unknown }
          ).__decayStreetAudit = auditStreetMess(
            graph,
            built.instances,
            plotFrontage,
            plots,
          )
        }
        // Stage B add-only inventory: one primary shell per plot + form label.
        const shells = built.instances.filter(
          (b) => b.part !== 'accent' && b.part !== 'unit',
        )
        const items = shells.map((b) => {
          let form = 'unknown'
          if (b.housingKind) form = b.housingKind
          else if (b.industryKind) {
            form =
              b.industryKind === 'heavy'
                ? 'heavyPlant'
                : b.industryKind === 'rail'
                  ? 'railYard'
                  : b.industryKind
          } else if (b.commerceKind) form = b.commerceKind
          else if (b.landUse === 'civic') form = 'civic'
          else if (b.landUse) form = b.landUse
          return {
            plotId: b.plotId,
            form,
            landUse: b.landUse ?? null,
            stories: b.stories,
          }
        })
        items.sort((a, b) => a.plotId - b.plotId)
        const storyHist: Record<string, number> = {}
        for (const it of items) {
          const s = Math.max(1, Math.round(it.stories))
          const k = String(s)
          storyHist[k] = (storyHist[k] ?? 0) + 1
        }
        const accentLeak = built.instances.filter(
          (b) =>
            b.part === 'accent' &&
            (b.housingKind != null ||
              b.commerceKind != null ||
              b.industryKind != null),
        ).length
        const capByForm: Record<
          string,
          { n: number; lowered: number; sumDrop: number; avgDrop: number }
        > = {}
        for (const e of built.heightCapAudit) {
          const row = (capByForm[e.formId] ??= {
            n: 0,
            lowered: 0,
            sumDrop: 0,
            avgDrop: 0,
          })
          row.n += 1
          if (e.loweredBy > 0) {
            row.lowered += 1
            row.sumDrop += e.loweredBy
          }
        }
        for (const row of Object.values(capByForm)) {
          row.avgDrop =
            row.lowered > 0
              ? Math.round((row.sumDrop / row.lowered) * 100) / 100
              : 0
        }
        const downtown = shells
          .filter(
            (b) =>
              b.commerceKind === 'downtownBlock' ||
              b.commerceKind === 'officeTower',
          )
          .map((b) => ({
            plotId: b.plotId,
            form: b.commerceKind,
            stories: b.stories,
            width: Math.round(b.width * 100) / 100,
            depth: Math.round(b.depth * 100) / 100,
            narrow: Math.round(Math.min(b.width, b.depth) * 100) / 100,
            x: Math.round(b.x * 10) / 10,
            z: Math.round(b.z * 10) / 10,
          }))
          .sort((a, b) => a.plotId - b.plotId)
        const tooSmall = built.tooSmallPlots
        ;(
          window as unknown as {
            __decayAgentWorld?: {
              plots: MorphPlot[]
              shells: BuildingInstance[]
              landUseById?: ReadonlyMap<number, PlotLandUse>
              cityFieldsById?: ReadonlyMap<number, PlotCityFields>
            }
          }
        ).__decayAgentWorld = {
          plots,
          shells: built.instances.filter(
            (b) => b.part !== 'accent' && b.part !== 'unit',
          ),
          landUseById,
          cityFieldsById,
        }
        ;(
          window as unknown as { __decayBuildingInventory?: unknown }
        ).__decayBuildingInventory = {
          count: items.length,
          items,
          seed: variationSeed,
          storyHist,
          accentLeak,
          accentCount: built.instances.filter((b) => b.part === 'accent')
            .length,
          capByForm,
          downtown,
          tooSmall,
        }
        return built
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      seedBuildKey,
      plots,
      fields,
      fieldRevision,
      heightAt,
      halfExtent,
      landUseById,
      graph,
      variationSeed,
      plotFrontage,
      buildings.storyHeight,
      buildings.minStories,
      buildings.maxStories,
      buildings.minSizeFill,
      buildings.maxSizeFill,
      buildings.floorMode,
      buildings.terrace,
      buildings.terraceStep,
      buildings.steepShrink,
      buildings.placementVariation,
      cityFieldsById,
      view.heightRange,
      view.towerCount,
    ],
  )
  const seedInstances = seedBuild.instances

  // Keep residential framing focus fresh (incl. cache hits / HMR).
  useEffect(() => {
    ;(
      window as unknown as {
        __decayHousingFocus?: { x: number; z: number; n: number }
      }
    ).__decayHousingFocus = housingFocusFromInstances(seedInstances)
    ;(
      window as unknown as {
        __decayCommerceFocus?: { x: number; z: number; n: number }
      }
    ).__decayCommerceFocus = commerceFocusFromInstances(seedInstances)
    ;(
      window as unknown as {
        __decayCornerShopFocus?: { x: number; z: number; n: number }
      }
    ).__decayCornerShopFocus = cornerShopFocusFromInstances(seedInstances)
    ;(
      window as unknown as {
        __decayIndustryFocus?: { x: number; z: number; n: number }
      }
    ).__decayIndustryFocus = industryFocusFromInstances(seedInstances)
    ;(
      window as unknown as {
        __decayCivicFocus?: { x: number; z: number; n: number }
      }
    ).__decayCivicFocus = civicFocusFromInstances(seedInstances)
  }, [seedInstances])
  const formCensus = seedBuild.formCensus

  /** One primary shell per plot for vacate / census — skip accents + row units. */
  const seedShells = useMemo(
    () => seedInstances.filter((b) => b.part !== 'accent' && b.part !== 'unit'),
    [seedInstances],
  )

  const claimedInstances = useMemo(
    () =>
      timedRebuild('claimed buildings', 'claims/fields', () =>
        buildClaimedBuildings(plots, fields, heightAt, buildings, claimById),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      plots,
      fields,
      fieldRevision,
      heightAt,
      claimById,
      buildings.storyHeight,
      buildings.minStories,
      buildings.maxStories,
      buildings.minSizeFill,
      buildings.maxSizeFill,
      buildings.floorMode,
      buildings.terrace,
      buildings.terraceStep,
      buildings.steepShrink,
    ],
  )

  const instances = useMemo(
    () =>
      claimedInstances.length === 0
        ? seedInstances
        : [...seedInstances, ...claimedInstances],
    [seedInstances, claimedInstances],
  )
  const instancesRefForClaim = useRef(instances)
  instancesRefForClaim.current = instances

  // Claim by rule — nearest center + already-lit shells; stack 1–3 by form.
  useEffect(() => {
    if (!claimByRuleNonce || !onShellClaimCommit) return
    const shells = instances.filter(
      (b) => b.part !== 'accent' && b.part !== 'unit',
    )
    const candidates: {
      plotId: number
      form: ReturnType<typeof shellFormOf>
      x: number
      z: number
      centrality: number
      roadAccess: number
    }[] = []
    const litSeeds: { x: number; z: number }[] = []
    const seen = new Set<number>()
    for (const b of shells) {
      if (seen.has(b.plotId)) continue
      seen.add(b.plotId)
      const st = stageAtTime(b.plotId, timelineT, vacateById, absenceClock)
      if (shellClaimById.has(b.plotId) || isReclaimedOccupied(b.plotId, st.wear)) {
        litSeeds.push({ x: b.x, z: b.z })
      }
      if (shellClaimById.has(b.plotId)) continue
      if (st.wear < 2) continue
      const cf = cityFieldsById?.get(b.plotId)
      candidates.push({
        plotId: b.plotId,
        form: shellFormOf(b),
        x: b.x,
        z: b.z,
        centrality: cf?.centrality ?? 0.4,
        roadAccess: cf?.roadAccess ?? 0.4,
      })
    }
    const picks = pickClaimsByRule(candidates, halfExtent, 48, litSeeds)
    const byPlot = new Map(shells.map((b) => [b.plotId, b]))
    let stackedUses = 0
    for (const plotId of picks) {
      const b = byPlot.get(plotId)
      if (!b) continue
      const form = shellFormOf(b)
      const fields = cityFieldsById?.get(plotId)
      const n = stackCountForForm(form, plotId)
      const bands = []
      for (let i = 0; i < n; i++) {
        const band = addBandUse(form, bands, fields, b.sizeField)
        if (!band) break
        bands.push(band)
      }
      if (bands.length === 0) continue
      stackedUses += bands.length
      onShellClaimCommit({
        plotId,
        form,
        bands,
        claimTime: timelineT,
      })
    }
    onAppendLog([
      `[claim] by-rule · ${picks.length} shells · ${stackedUses} uses · t=${timelineT.toFixed(1)}s`,
    ])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claimByRuleNonce])

  // Seed vacate ranks stay frozen when claims are added — Phase 1 end state unchanged.
  const seedVacateProfiles = useMemo(
    () => buildVacateProfiles(seedShells, halfExtent),
    [seedShells, halfExtent],
  )

  useEffect(() => {
    ;(
      window as unknown as {
        __decayRunStageMonotonicityTest?: () => ReturnType<
          typeof runStageMonotonicityTest
        >
      }
    ).__decayRunStageMonotonicityTest = () =>
      runStageMonotonicityTest(seedShells, halfExtent, absenceClock)
    return () => {
      delete (
        window as unknown as {
          __decayRunStageMonotonicityTest?: unknown
        }
      ).__decayRunStageMonotonicityTest
    }
  }, [seedShells, halfExtent, absenceClock])
  const vacateById = useMemo(() => {
    const m = profileMap(seedVacateProfiles)
    for (const c of claims) m.set(c.plotId, claimVacateProfile(c))
    return m
  }, [seedVacateProfiles, claims])
  useEffect(() => {
    const w = (
      window as unknown as { __decayAgentWorld?: Record<string, unknown> }
    ).__decayAgentWorld
    if (w) w.vacateById = vacateById
    ;(
      window as unknown as {
        __decayVacateById?: typeof vacateById
      }
    ).__decayVacateById = vacateById
  }, [vacateById])
  const vacateByIdRef = useRef(vacateById)
  vacateByIdRef.current = vacateById
  const clockRef = useRef(absenceClock)
  clockRef.current = absenceClock
  const timelineTRef = useRef(timelineT)
  timelineTRef.current = timelineT
  const claimByIdRef = useRef(claimById)
  claimByIdRef.current = claimById
  const claimEnabledRef = useRef(claimEnabled)
  claimEnabledRef.current = claimEnabled
  const onClaimRef = useRef(onClaim)
  onClaimRef.current = onClaim
  const plotsRef = useRef(plots)
  plotsRef.current = plots
  const prevStagesRef = useRef<Map<number, LotStage>>(new Map())
  const claimPointerRef = useRef<{ x: number; y: number } | null>(null)

  const censusInstances = useMemo(
    () => instances.filter((b) => b.part !== 'accent' && b.part !== 'unit'),
    [instances],
  )

  // Chart series is seed/clock only — do not rescan 49 samples on every timeline tick.
  useEffect(() => {
    onStageSeries(sampleStageSeries(seedShells, profileMap(seedVacateProfiles), absenceClock))
  }, [seedShells, seedVacateProfiles, absenceClock, onStageSeries])

  useEffect(() => {
    onStageCensus(countStages(censusInstances, timelineT, vacateById, absenceClock))
    onWearStats?.(wearStatsFor(censusInstances, timelineT, vacateById, absenceClock))
    let abandonedUnclaimed = 0
    const seen = new Set<number>()
    for (const b of censusInstances) {
      if (seen.has(b.plotId)) continue
      seen.add(b.plotId)
      const { wear } = stageAtTime(b.plotId, timelineT, vacateById, absenceClock)
      if (wear >= 2 && !shellClaimById.has(b.plotId)) abandonedUnclaimed += 1
    }
    onAbandonedUnclaimed?.(abandonedUnclaimed)
  }, [
    censusInstances,
    vacateById,
    absenceClock,
    timelineT,
    shellClaimById,
    onStageCensus,
    onWearStats,
    onAbandonedUnclaimed,
  ])

  const wearOf = useMemo(
    () => (plotId: number) =>
      stageAtTime(plotId, timelineT, vacateById, absenceClock).wear,
    [timelineT, vacateById, absenceClock],
  )
  const stageOf = useMemo(
    () => (plotId: number) =>
      stageIndex(stageAtTime(plotId, timelineT, vacateById, absenceClock).stage),
    [timelineT, vacateById, absenceClock],
  )
  const reclaimLitOf = useMemo(
    () => (plotId: number) => {
      if (shellClaimById.has(plotId)) return 1
      const { wear } = stageAtTime(plotId, timelineT, vacateById, absenceClock)
      return isReclaimedOccupied(plotId, wear) ? 1 : 0
    },
    [timelineT, vacateById, absenceClock, shellClaimById],
  )
  const claimBandsOf = useMemo(
    () => (plotId: number) => claimBandAttrs(shellClaimById.get(plotId)),
    [shellClaimById],
  )
  // Coarse revision — avoid rewriting instance attrs every frame while timeline plays.
  const wearRevision =
    Math.round(timelineT * 2) +
    shellClaims.reduce((n, c) => n + c.bands.length * 19, 0)

  const hoverIndex = useMemo(() => buildHoverIndex(instances), [instances])
  const hoverIndexRef = useRef(hoverIndex)
  hoverIndexRef.current = hoverIndex
  const heightRef = useRef(heightAt)
  heightRef.current = heightAt
  const buildingsRef = useRef(buildings)
  buildingsRef.current = buildings
  const fieldsRef = useRef(fields)
  fieldsRef.current = fields
  const onPaintRef = useRef(onFieldsPainted)
  onPaintRef.current = onFieldsPainted
  const onHoverRef = useRef(onHover)
  onHoverRef.current = onHover
  const onAppendLogRef = useRef(onAppendLog)
  onAppendLogRef.current = onAppendLog
  const onFormCensusRef = useRef(onFormCensus)
  onFormCensusRef.current = onFormCensus
  const formLogKey = useRef('')
  useEffect(() => {
    onFormCensusRef.current?.(formCensus)
    if (isDebugRuntimeEnabled()) {
      let civic = 0
      for (const b of instances) {
        if (b.landUse === 'civic' && (!b.part || b.part === 'shell')) civic += 1
      }
      recordFormInstances({
        row: formCensus.housing.row,
        walkup: formCensus.housing.walkup,
        tenement: formCensus.housing.tenement,
        factory: formCensus.industry.factory,
        warehouse: formCensus.industry.warehouse,
        heavy: formCensus.industry.heavy,
        rail: formCensus.industry.rail,
        cornerShop: formCensus.commerce.cornerShop,
        mainBlock: formCensus.commerce.mainBlock,
        civic,
      })
    }
    const key = `${formCensus.housingSummary}|${formCensus.industrySummary}|${formCensus.commerceSummary}`
    if (key === formLogKey.current) return
    formLogKey.current = key
    onAppendLogRef.current([
      formCensus.housingSummary,
      formCensus.industrySummary,
      formCensus.commerceSummary,
    ])
  }, [formCensus, instances])
  const lastHoverAt = useRef(0)
  const lastPointer = useRef({ x: 0, y: 0, moved: false })
  const paintingRef = useRef(false)

  /**
   * Normal view: parts-kit meshes draw Before colors (no land tint).
   * Land use / Stage / Both: fall back to tinted boxes for those shells.
   */
  const showPartsKit = tintMode === 'normal'
  const boxInstances = useMemo(
    () =>
      showPartsKit
        ? instances.filter(
            (b) =>
              b.housingKind !== 'row' &&
              b.housingKind !== 'walkup' &&
              b.housingKind !== 'tenement' &&
              !b.industryKind &&
              !b.commerceKind &&
              b.landUse !== 'civic',
          )
        : instances,
    [instances, showPartsKit],
  )

  const foundationCount = useMemo(() => {
    let n = 0
    for (const b of boxInstances) n += b.foundations.length
    return n
  }, [boxInstances])

  const buildingCap = Math.max(4, boxInstances.length || 4)

  // City layout — matrices + static attrs. Not on timeline scrub.
  useLayoutEffect(() => {
    const mesh = buildingMesh.current
    const found = foundationMesh.current
    if (!mesh || !found) return

    const n = boxInstances.length
    const matIds = new Float32Array(Math.max(n, 1))
    const fails = new Float32Array(Math.max(n, 1))
    const seeds = new Float32Array(Math.max(n, 1))
    const lands = new Float32Array(Math.max(n, 1))
    let fi = 0

    for (let i = 0; i < n; i++) {
      const b = boxInstances[i]!
      const h = Math.max(0.2, b.stories * b.storyHeight)
      const fail = exposedFailSide(b.x, b.z, b.yaw)
      matIds[i] = wallFamilyIdForBuilding(shellFormOf(b))
      fails[i] = fail
      seeds[i] = seedFromPlot(b.plotId)
      lands[i] = b.landUse != null ? landUseIndex(b.landUse) : 2

      dummy.position.set(b.x, b.floorY + h * 0.5, b.z)
      dummy.rotation.set(0, b.yaw, 0)
      dummy.scale.set(b.width, h, b.depth)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)

      for (const slab of b.foundations) {
        if (fi >= MAX_FOUNDATION_POOL) break
        dummy.position.set(b.x, slab.y, b.z)
        dummy.rotation.set(0, b.yaw, 0)
        dummy.scale.set(b.width * 1.02, Math.max(0.08, slab.height), b.depth * 1.02)
        dummy.updateMatrix()
        found.setMatrixAt(fi, dummy.matrix)
        fi++
      }
    }

    const geo = mesh.geometry
    geo.setAttribute('aMatId', new InstancedBufferAttribute(matIds, 1))
    geo.setAttribute('aFailSide', new InstancedBufferAttribute(fails, 1))
    geo.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 1))
    geo.setAttribute('aLandUse', new InstancedBufferAttribute(lands, 1))

    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true
    found.count = fi
    found.instanceMatrix.needsUpdate = true
  }, [
    boxInstances,
    dummy,
    materiality,
    buildings.maxStories,
    halfExtent,
  ])

  // Wear attrs only — no mesh / city rebuild on scrub.
  useLayoutEffect(() => {
    const mesh = buildingMesh.current
    if (!mesh) return

    const n = boxInstances.length
    const wears = new Float32Array(Math.max(n, 1))
    const stages = new Float32Array(Math.max(n, 1))
    const lit = new Float32Array(Math.max(n, 1))
    const claimBands = new Float32Array(Math.max(n, 1) * 3)
    const stageLogs: string[] = []
    const prev = prevStagesRef.current
    const nextPrev = new Map<number, LotStage>()

    for (const b of instances) {
      if (b.part === 'accent' || b.part === 'unit') continue
      const st = stageAtTime(b.plotId, timelineT, vacateById, absenceClock)
      nextPrev.set(b.plotId, st.stage)
      const was = prev.get(b.plotId)
      // Forward-only: scrubbing backward must not log reclaimed→new etc.
      if (
        was != null &&
        was !== st.stage &&
        stageIndex(st.stage) > stageIndex(was)
      ) {
        stageLogs.push(formatStageLog(b.plotId, was, st.stage, st.rule, timelineT))
      }
    }

    for (let i = 0; i < n; i++) {
      const b = boxInstances[i]!
      const st = stageAtTime(b.plotId, timelineT, vacateById, absenceClock)
      const bands = claimBandAttrs(shellClaimById.get(b.plotId))
      const isClaimed = bands.g + bands.m + bands.t > 0
      wears[i] = isClaimed ? Math.min(st.wear, 1.35) : st.wear
      stages[i] = stageIndex(st.stage)
      lit[i] =
        isClaimed || isReclaimedOccupied(b.plotId, st.wear) ? 1 : 0
      const o = i * 3
      claimBands[o] = bands.g
      claimBands[o + 1] = bands.m
      claimBands[o + 2] = bands.t
    }

    const geo = mesh.geometry
    geo.setAttribute('aWear', new InstancedBufferAttribute(wears, 1))
    geo.setAttribute('aStage', new InstancedBufferAttribute(stages, 1))
    geo.setAttribute('aReclaimLit', new InstancedBufferAttribute(lit, 1))
    geo.setAttribute('aClaimBands', new InstancedBufferAttribute(claimBands, 3))

    prevStagesRef.current = nextPrev
    if (stageLogs.length > 0) onAppendLogRef.current(stageLogs)
  }, [instances, boxInstances, timelineT, absenceClock, vacateById, shellClaimById])

  const heatGeo = useMemo(() => {
    if (!buildings.heatmap) return null
    return buildHeatGeometry(fields, kindOf(buildings), heightAt)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    buildings.heatmap,
    buildings.activeField,
    fields,
    fields.heightSpec.heatView,
    fieldRevision,
    heightAt,
  ])

  useEffect(() => () => heatGeo?.dispose(), [heatGeo])

  useEffect(() => {
    const el = gl.domElement
    const CLICK_PX = 6

    const worldHit = (clientX: number, clientY: number) => {
      const rect = el.getBoundingClientRect()
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(ndc, camera)
      const y0 = heightRef.current(0, 0)
      xzPlane.constant = -y0
      if (!raycaster.ray.intersectPlane(xzPlane, hit)) return null
      const y = heightRef.current(hit.x, hit.z)
      xzPlane.constant = -y
      if (!raycaster.ray.intersectPlane(xzPlane, hit)) return null
      return { x: hit.x, z: hit.z }
    }

    const paintAt = (clientX: number, clientY: number) => {
      const bp = buildingsRef.current
      if (!bp.painting) return
      const w = worldHit(clientX, clientY)
      if (!w) return
      const maps = fieldsRef.current
      paintField(
        fieldArray(maps, kindOf(bp)),
        maps.res,
        w.x,
        w.z,
        bp.brushRadius,
        bp.brushStrength,
        bp.paintMode === 'raise',
      )
      onPaintRef.current()
    }

    const onMove = (e: PointerEvent) => {
      lastPointer.current = { x: e.clientX, y: e.clientY, moved: true }
      if (paintingRef.current && buildingsRef.current.painting && e.buttons & 1) {
        paintAt(e.clientX, e.clientY)
      }
    }

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return
      if (buildingsRef.current.painting) {
        paintingRef.current = true
        claimPointerRef.current = null
        if (controlsRef.current) controlsRef.current.enabled = false
        paintAt(e.clientX, e.clientY)
        return
      }
      if (claimEnabledRef.current) {
        claimPointerRef.current = { x: e.clientX, y: e.clientY }
      }
    }

    const onUp = (e: PointerEvent) => {
      if (paintingRef.current && controlsRef.current) controlsRef.current.enabled = true
      paintingRef.current = false

      const pending = claimPointerRef.current
      claimPointerRef.current = null
      if (!pending || !claimEnabledRef.current || !onClaimRef.current) return
      if (e.button !== 0) return
      const dist = Math.hypot(e.clientX - pending.x, e.clientY - pending.y)
      if (dist > CLICK_PX) return
      const w = worldHit(e.clientX, e.clientY)
      if (!w) return
      if (claimModeRef.current && onShellClaimCommitRef.current) {
        const info = lookupHover(hoverIndexRef.current, w.x, w.z)
        if (info) {
          const st = stageAtTime(
            info.plotId,
            timelineTRef.current,
            vacateByIdRef.current,
            clockRef.current,
          )
          const existing = shellClaimByIdRef.current.get(info.plotId)
          // Adoption only: wear ≥ 2, or already claimed (stack / unclaim).
          if (existing || st.wear >= 2) {
            const shell = instancesRefForClaim.current.find(
              (b) =>
                b.plotId === info.plotId &&
                b.part !== 'accent' &&
                b.part !== 'unit',
            )
            if (shell) {
              const form = shellFormOf(shell)
              const fields = cityFieldsRef.current?.get(info.plotId)
              const bands = existing?.bands ?? []
              // Full stack → unclaim. Else add next free band.
              if (bands.length >= 3) {
                onShellClaimCommitRef.current({
                  plotId: info.plotId,
                  form,
                  bands: [],
                  claimTime: existing?.claimTime ?? timelineTRef.current,
                })
                return
              }
              const next = addBandUse(form, bands, fields, shell.sizeField)
              if (!next) return
              onShellClaimCommitRef.current({
                plotId: info.plotId,
                form,
                bands: [...bands, next],
                claimTime: existing?.claimTime ?? timelineTRef.current,
              })
              return
            }
          }
        }
        // Claim mode: never spawn new geometry on open plots.
        return
      }
      const plot = findClaimablePlot(plotsRef.current, w.x, w.z, claimByIdRef.current)
      if (plot) onClaimRef.current(plot.id)
    }

    el.addEventListener('pointermove', onMove, { passive: true })
    el.addEventListener('pointerdown', onDown, { passive: true })
    window.addEventListener('pointerup', onUp, { passive: true })
    return () => {
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
    }
  }, [camera, gl, ndc, raycaster, hit, xzPlane])

  useFrame(() => {
    const now = performance.now()
    if (!lastPointer.current.moved && now - lastHoverAt.current < HOVER_MS) return
    if (now - lastHoverAt.current < HOVER_MS) return
    lastHoverAt.current = now
    lastPointer.current.moved = false
    const { x: cx, y: cy } = lastPointer.current
    const rect = gl.domElement.getBoundingClientRect()
    if (cx < rect.left || cy < rect.top || cx > rect.right || cy > rect.bottom) {
      onHoverRef.current(null, 0, 0)
      return
    }
    ndc.x = ((cx - rect.left) / rect.width) * 2 - 1
    ndc.y = -((cy - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(ndc, camera)
    const yGuess = heightRef.current(0, 0)
    xzPlane.constant = -yGuess
    if (!raycaster.ray.intersectPlane(xzPlane, hit)) {
      onHoverRef.current(null, cx, cy)
      return
    }
    const y = heightRef.current(hit.x, hit.z)
    xzPlane.constant = -y
    raycaster.ray.intersectPlane(xzPlane, hit)
    let info = lookupHover(hoverIndexRef.current, hit.x, hit.z)
    if (info) {
      const st = stageAtTime(
        info.plotId,
        timelineTRef.current,
        vacateByIdRef.current,
        clockRef.current,
      )
      info.stage = st.stage
      info.age = st.age
      info.stageRule = st.rule
      const sc = shellClaimByIdRef.current.get(info.plotId)
      if (sc) info.reuseLabel = formatReuseTooltip(sc.form, sc.bands)
      else if (claimModeRef.current && st.wear >= 2) {
        info.reuseLabel = 'Claimable · adopt'
      }
    } else if (claimEnabledRef.current) {
      const plot = findClaimablePlot(
        plotsRef.current,
        hit.x,
        hit.z,
        claimByIdRef.current,
      )
      if (plot) info = claimableHover(plot, hit.x, hit.z)
    }
    onHoverRef.current(info, cx, cy)
  })

  if (!view.showBuildings) return null

  const foundationCap = Math.max(
    4,
    Math.min(MAX_FOUNDATION_POOL, Math.max(foundationCount, 4)),
  )

  return (
    <group>
      <HousingDetailLayer
        instances={instances}
        halfExtent={halfExtent}
        visible={view.showBuildings && showPartsKit}
        detailLevel={view.detailLevel ?? 'medium'}
        rowMeshRevision={rowMeshRevision}
        wearMaterial={partsWearMaterial}
        wearOf={wearOf}
        stageOf={stageOf}
        reclaimLitOf={reclaimLitOf}
        claimBandsOf={claimBandsOf}
        wearRevision={wearRevision}
        castShadows={!!view.illustrationView}
      />
      <IndustryDetailLayer
        instances={instances}
        halfExtent={halfExtent}
        visible={view.showBuildings && showPartsKit}
        detailLevel={view.detailLevel ?? 'medium'}
        wearMaterial={partsWearMaterial}
        wearOf={wearOf}
        stageOf={stageOf}
        reclaimLitOf={reclaimLitOf}
        claimBandsOf={claimBandsOf}
        wearRevision={wearRevision}
        castShadows={!!view.illustrationView}
      />
      <CommerceDetailLayer
        instances={instances}
        halfExtent={halfExtent}
        visible={view.showBuildings && showPartsKit}
        detailLevel={view.detailLevel ?? 'medium'}
        wearMaterial={partsWearMaterial}
        wearOf={wearOf}
        stageOf={stageOf}
        reclaimLitOf={reclaimLitOf}
        claimBandsOf={claimBandsOf}
        wearRevision={wearRevision}
        castShadows={!!view.illustrationView}
      />
      <CivicDetailLayer
        instances={instances}
        halfExtent={halfExtent}
        visible={view.showBuildings && showPartsKit}
        detailLevel={view.detailLevel ?? 'medium'}
        wearMaterial={partsWearMaterial}
        wearOf={wearOf}
        stageOf={stageOf}
        reclaimLitOf={reclaimLitOf}
        claimBandsOf={claimBandsOf}
        wearRevision={wearRevision}
        castShadows={!!view.illustrationView}
      />
      <WearGeoOverlay
        instances={instances}
        timelineT={timelineT}
        vacateById={vacateById}
        absenceClock={absenceClock}
        shellClaims={shellClaims}
        visible={view.showBuildings}
      />
      <LifeLayer
        instances={instances}
        timelineT={timelineT}
        vacateById={vacateById}
        absenceClock={absenceClock}
        visible={!!view.showBuildings && !!view.illustrationView}
      />
      <IllustrationSmoke
        instances={instances}
        active={!!view.illustrationView && !!view.showBuildings}
        timelineT={timelineT}
        vacateById={vacateById}
        absenceClock={absenceClock}
      />
      <instancedMesh
        key={`b-${buildingCap}`}
        ref={buildingMesh}
        args={[undefined, undefined, buildingCap]}
        material={wearMaterial}
        frustumCulled={false}
        raycast={() => null}
        castShadow={!!view.illustrationView}
        receiveShadow={false}
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <instancedMesh
        key={`f-${foundationCap}`}
        ref={foundationMesh}
        args={[undefined, undefined, foundationCap]}
        frustumCulled={false}
        raycast={() => null}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#C99A6B" roughness={0.92} metalness={0.02} />
      </instancedMesh>
      {heatGeo ? (
        <mesh geometry={heatGeo} raycast={() => null} renderOrder={2}>
          <meshBasicMaterial
            vertexColors
            transparent
            opacity={0.52}
            depthWrite={false}
            side={DoubleSide}
          />
        </mesh>
      ) : null}
    </group>
  )
}
