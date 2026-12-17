/**
 * Module-level city caches shared by RoadNetwork, BuildingLayer, and cityPrebuild.
 * Kept separate to avoid circular imports during cold Enter prebuild.
 */

import type { TerrainParams } from '../terrainParams.ts'
import type { BuildBuildingsResult } from './buildings.ts'
import type { assignLandUse } from './landUse.ts'
import type { buildMorphology } from './morphology.ts'
import type { BuildingParams, RoadNetworkParams } from './params.ts'
import type { StreetDistrictInfo } from './streetVariation.ts'
import type { RoadGraph } from './roadGraph.ts'

export type GraphCacheEntry = {
  genKey: string
  graph: RoadGraph
  log: string[]
  districts: StreetDistrictInfo[]
  largestMergedRing: { x: number; z: number }[] | null
}

export type MorphCacheEntry = {
  key: string
  morph: ReturnType<typeof buildMorphology>
  land0: ReturnType<typeof assignLandUse>
}

let graphCache: GraphCacheEntry | null = null
let morphLandCache: MorphCacheEntry | null = null
let seedBuildCache: { key: string; built: BuildBuildingsResult } | null = null

export function clearDecayCityCache() {
  graphCache = null
  morphLandCache = null
  seedBuildCache = null
}

export function peekDecayGraphCache(genKey: string): GraphCacheEntry | null {
  return graphCache?.genKey === genKey ? graphCache : null
}

export function seedDecayGraphCache(entry: GraphCacheEntry) {
  graphCache = entry
}

export function peekDecayMorphLandCache(key: string): MorphCacheEntry | null {
  return morphLandCache?.key === key ? morphLandCache : null
}

export function seedDecayMorphLandCache(entry: MorphCacheEntry) {
  morphLandCache = entry
}

export function peekSeedBuildCache(key: string): BuildBuildingsResult | null {
  return seedBuildCache?.key === key ? seedBuildCache.built : null
}

export function seedSeedBuildCache(key: string, built: BuildBuildingsResult) {
  if (built.instances.length > 0) {
    seedBuildCache = { key, built }
  }
}

export function decayCityGenKey(
  roads: RoadNetworkParams,
  terrain: TerrainParams,
  resetToken: number,
): string {
  return [
    resetToken,
    roads.spacing,
    roads.angleDeg,
    roads.diagonals ? 1 : 0,
    roads.diagonalSpacing,
    roads.slopeLimit,
    roads.halfExtent,
    roads.mainEvery,
    roads.collectorEvery,
    roads.variationSeed,
    roads.districtsStrength,
    roads.warp,
    roads.breaks,
    roads.centerDensity,
    roads.localWidth,
    roads.sidewalkWidth,
    roads.frontSetback,
    roads.sideSetback,
    roads.plotFrontage,
    roads.plotDepth,
    terrain.noiseId,
    terrain.frequency,
    terrain.amplitude,
    terrain.extras[terrain.noiseId],
  ].join('|')
}

export function decaySeedBuildKey(args: {
  plotsLen: number
  fieldRevision: number
  halfExtent: number
  variationSeed: number
  landUseSize: number
  buildings: BuildingParams
  heightRange: number
  towerCount: number
  cityFieldsSize: number
}): string {
  const b = args.buildings
  return [
    args.plotsLen,
    args.fieldRevision,
    args.halfExtent,
    args.variationSeed,
    args.landUseSize,
    b.storyHeight,
    b.minStories,
    b.maxStories,
    b.minSizeFill,
    b.maxSizeFill,
    b.floorMode,
    b.terrace,
    b.terraceStep,
    b.steepShrink,
    b.placementVariation,
    args.heightRange,
    args.towerCount,
    args.cityFieldsSize,
  ].join('|')
}
