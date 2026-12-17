/**
 * Chunked city prebuild — fills the same module caches RoadNetwork / BuildingLayer
 * read on mount, so cold Enter can show a loading overlay without freezing Chrome.
 */

import type { TerrainParams } from '../terrainParams.ts'
import { buildBuildingsAsync } from './buildings.ts'
import {
  decayCityGenKey,
  decaySeedBuildKey,
  peekDecayGraphCache,
  peekDecayMorphLandCache,
  peekSeedBuildCache,
  seedDecayGraphCache,
  seedDecayMorphLandCache,
  seedSeedBuildCache,
} from './cityCaches.ts'
import {
  defaultCityFieldParams,
  getCityFields,
} from './cityFields.ts'
import { recordStreetVariationDebug } from './debug/debugRuntime.ts'
import type { FieldMaps } from './fields.ts'
import { assignLandUse } from './landUse.ts'
import { buildMorphology, emptyMorphCache } from './morphology.ts'
import type { BuildingParams, DecayViewParams, RoadNetworkParams } from './params.ts'
import { applyPlotVariation } from './plotVariation.ts'
import { buildGridGraph } from './roadGraph.ts'
import {
  decayCityMorphKey,
  makeHeightAt,
  mulTableFromRoads,
} from './RoadNetwork.tsx'

export type CityPrebuildInput = {
  terrain: TerrainParams
  roads: RoadNetworkParams
  view: DecayViewParams
  buildings: BuildingParams
  fields: FieldMaps
  fieldRevision: number
  resetToken: number
}

export type CityPrebuildProgress = {
  /** 0–1 overall */
  progress: number
  label: string
}

type Listener = (p: CityPrebuildProgress) => void

let inflight: {
  key: string
  promise: Promise<void>
} | null = null

let lastProgress: CityPrebuildProgress = { progress: 0, label: 'Idle' }
const listeners = new Set<Listener>()

function emit(p: CityPrebuildProgress) {
  lastProgress = p
  for (const l of listeners) {
    try {
      l(p)
    } catch {
      /* ignore */
    }
  }
}

export function subscribeCityPrebuild(listener: Listener): () => void {
  listeners.add(listener)
  listener(lastProgress)
  return () => listeners.delete(listener)
}

export function getCityPrebuildProgress(): CityPrebuildProgress {
  return lastProgress
}

/** Push stage progress from outside prebuild (GPU buffers / shader / first frame). */
export function setCityPrebuildProgress(p: CityPrebuildProgress): void {
  const next = {
    progress: Math.max(lastProgress.progress, Math.max(0, Math.min(1, p.progress))),
    label: p.label,
  }
  emit(next)
}

/** Reset progress when returning to welcome so the next load can start at 0. */
export function resetCityPrebuildProgress(): void {
  emit({ progress: 0, label: 'Idle' })
}

export function cityPrebuildCacheKey(input: CityPrebuildInput): string {
  const genKey = decayCityGenKey(input.roads, input.terrain, input.resetToken)
  const morphKey = decayCityMorphKey(input.roads)
  return [
    genKey,
    morphKey,
    input.fieldRevision,
    input.buildings.storyHeight,
    input.buildings.minStories,
    input.buildings.maxStories,
    input.buildings.minSizeFill,
    input.buildings.maxSizeFill,
    input.buildings.floorMode,
    input.buildings.terrace,
    input.buildings.terraceStep,
    input.buildings.steepShrink,
    input.buildings.placementVariation,
    input.view.heightRange ?? 0.55,
    input.view.towerCount ?? 4,
  ].join('||')
}

function buildingsAlreadyCached(input: CityPrebuildInput): boolean {
  const genKey = decayCityGenKey(input.roads, input.terrain, input.resetToken)
  const morphKey = decayCityMorphKey(input.roads)
  const graphHit = peekDecayGraphCache(genKey)
  if (!graphHit || graphHit.graph.nodes.length === 0) return false
  const morphLandKey = `${genKey}|${morphKey}|${graphHit.graph.nodes.length}|${graphHit.graph.edges.length}`
  const morphHit = peekDecayMorphLandCache(morphLandKey)
  if (!morphHit) return false
  const varied = applyPlotVariation(
    morphHit.morph.plots,
    morphHit.land0.byId,
    input.roads,
    mulTableFromRoads(input.roads),
  )
  const cityFields = getCityFields(varied.plots, graphHit.graph, {
    seed: input.roads.variationSeed,
    halfExtent: input.roads.halfExtent,
    centerStrength: input.view.centerStrength ?? defaultCityFieldParams.centerStrength,
    districtSize: input.view.districtSize ?? defaultCityFieldParams.districtSize,
    mainNear: defaultCityFieldParams.mainNear,
    collectorNear: defaultCityFieldParams.collectorNear,
    localNear: defaultCityFieldParams.localNear,
  })
  const buildKey = decaySeedBuildKey({
    plotsLen: varied.plots.length,
    fieldRevision: input.fieldRevision,
    halfExtent: input.roads.halfExtent,
    variationSeed: input.roads.variationSeed,
    landUseSize: varied.landById.size,
    buildings: input.buildings,
    heightRange: input.view.heightRange ?? 0.55,
    towerCount: input.view.towerCount ?? 4,
    cityFieldsSize: cityFields.byId.size,
  })
  return peekSeedBuildCache(buildKey) != null
}

export function isCityPrebuilt(input: CityPrebuildInput): boolean {
  try {
    return buildingsAlreadyCached(input)
  } catch {
    return false
  }
}

function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0)
  })
}

/** Two animation frames (or 50 ms) so the loading overlay can paint first. */
export function waitForPaint(): Promise<void> {
  return new Promise((resolve) => {
    let settled = false
    const done = () => {
      if (settled) return
      settled = true
      resolve()
    }
    window.setTimeout(done, 50)
    requestAnimationFrame(() => {
      requestAnimationFrame(done)
    })
  })
}

async function runPrebuild(input: CityPrebuildInput): Promise<void> {
  const t0 = performance.now()
  // Cap at 0.9 — GPU buffers / shader compile / first frame fill 0.9→1.0 in App.
  emit({ progress: 0, label: 'Graph…' })
  await yieldToBrowser()
  emit({ progress: 0.04, label: 'Graph…' })
  await yieldToBrowser()

  const genKey = decayCityGenKey(input.roads, input.terrain, input.resetToken)
  const morphKey = decayCityMorphKey(input.roads)
  const heightAt = makeHeightAt(input.terrain)

  let graphEntry = peekDecayGraphCache(genKey)
  if (!graphEntry) {
    const built = buildGridGraph(input.roads, heightAt)
    recordStreetVariationDebug({
      seed: input.roads.variationSeed,
      districtsStrength: input.roads.districtsStrength,
      warp: input.roads.warp,
      breaks: input.roads.breaks,
      districts: built.districts.map((d) => ({
        id: d.id,
        spacingFactor: d.spacingFactor,
        angleOffsetDeg: d.angleOffsetDeg,
        spacing: d.spacing,
        angleDeg: d.angleDeg,
      })),
    })
    graphEntry = {
      genKey,
      graph: built.graph,
      log: built.log,
      districts: built.districts,
      largestMergedRing: built.largestMergedRing,
    }
    seedDecayGraphCache(graphEntry)
  }
  emit({ progress: 0.14, label: 'Districts…' })
  await yieldToBrowser()

  const graph = graphEntry.graph
  const morphLandKey = `${genKey}|${morphKey}|${graph.nodes.length}|${graph.edges.length}`
  let morphLand = peekDecayMorphLandCache(morphLandKey)
  if (!morphLand) {
    const morph = buildMorphology(graph, input.roads, heightAt, emptyMorphCache())
    emit({ progress: 0.26, label: 'Plots…' })
    await yieldToBrowser()
    const land0 = assignLandUse(morph.plots, graph, input.roads, undefined, {
      seed: input.roads.variationSeed,
      centerStrength: input.view.centerStrength ?? 0.55,
      districtSize: input.view.districtSize ?? 0.5,
      weights: {
        housing: input.view.weightHousing ?? 1,
        industry: input.view.weightIndustry ?? 1,
        commerce: input.view.weightCommerce ?? 1,
        park: input.view.weightPark ?? 1,
        farm: input.view.weightFarm ?? 1,
        civic: input.view.weightCivic ?? 1,
        yard: input.view.weightYard ?? 1,
      },
    })
    morphLand = { key: morphLandKey, morph, land0 }
    if (graph.nodes.length > 0) seedDecayMorphLandCache(morphLand)
  }
  emit({ progress: 0.36, label: 'Land use…' })
  await yieldToBrowser()

  const varied = applyPlotVariation(
    morphLand.morph.plots,
    morphLand.land0.byId,
    input.roads,
    mulTableFromRoads(input.roads),
  )
  const cityFields = getCityFields(varied.plots, graph, {
    seed: input.roads.variationSeed,
    halfExtent: input.roads.halfExtent,
    centerStrength: input.view.centerStrength ?? defaultCityFieldParams.centerStrength,
    districtSize: input.view.districtSize ?? defaultCityFieldParams.districtSize,
    mainNear: defaultCityFieldParams.mainNear,
    collectorNear: defaultCityFieldParams.collectorNear,
    localNear: defaultCityFieldParams.localNear,
  })

  const buildKey = decaySeedBuildKey({
    plotsLen: varied.plots.length,
    fieldRevision: input.fieldRevision,
    halfExtent: input.roads.halfExtent,
    variationSeed: input.roads.variationSeed,
    landUseSize: varied.landById.size,
    buildings: input.buildings,
    heightRange: input.view.heightRange ?? 0.55,
    towerCount: input.view.towerCount ?? 4,
    cityFieldsSize: cityFields.byId.size,
  })

  if (peekSeedBuildCache(buildKey)) {
    emit({ progress: 0.9, label: 'Instances…' })
    console.info(
      '[decay-build] prebuild cache hit',
      Math.round(performance.now() - t0) + 'ms',
    )
    return
  }

  emit({ progress: 0.42, label: 'Buildings…' })
  await yieldToBrowser()

  const built = await buildBuildingsAsync(
    varied.plots,
    input.fields,
    heightAt,
    input.buildings,
    varied.landById,
    input.roads.halfExtent,
    graph,
    input.roads.variationSeed,
    {
      cityFieldsById: cityFields.byId,
      heightRange: input.view.heightRange ?? 0.55,
      towerCount: input.view.towerCount ?? 4,
      yieldEveryMs: 8,
      onProgress: (t) => {
        emit({
          progress: 0.42 + 0.42 * Math.max(0, Math.min(1, t)),
          label: t < 0.85 ? 'Buildings…' : 'Typologies…',
        })
      },
    },
  )
  seedSeedBuildCache(buildKey, built)
  emit({ progress: 0.9, label: 'Instances…' })
  console.info(
    '[decay-build] prebuild',
    Math.round(performance.now() - t0) + 'ms',
    'instances',
    built.instances.length,
  )
}

/**
 * Ensure the city caches are warm. Concurrent callers share one in-flight build.
 */
export function ensureCityPrebuild(input: CityPrebuildInput): Promise<void> {
  const key = cityPrebuildCacheKey(input)
  if (isCityPrebuilt(input)) {
    emit({ progress: 0.9, label: 'Instances…' })
    return Promise.resolve()
  }
  if (inflight?.key === key) return inflight.promise
  const promise = runPrebuild(input).finally(() => {
    if (inflight?.promise === promise) inflight = null
  })
  inflight = { key, promise }
  return promise
}

/**
 * Idle-time warm after welcome first paint. Short slices so CTAs stay responsive.
 * Safe to interrupt — Enter joins the same inflight promise.
 */
export function startIdleCityPrebuild(input: CityPrebuildInput): void {
  if (isCityPrebuilt(input) || inflight) return
  const key = cityPrebuildCacheKey(input)

  const kick = () => {
    if (inflight || isCityPrebuilt(input)) return
    const promise = runPrebuild(input).finally(() => {
      if (inflight?.promise === promise) inflight = null
    })
    inflight = { key, promise }
  }

  // Yield so welcome hover/clicks win the main thread.
  window.setTimeout(kick, 0)
}
