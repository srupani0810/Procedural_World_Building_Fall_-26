/**
 * DECAY tab params — terrain + road graph + city morphology + building fields.
 */

import { defaultTerrainParams, type TerrainParams } from '../terrainParams.ts'
import {
  FOG_COLOR,
  ROAD_DEEP,
  ROAD_LIGHT,
  ROAD_MID,
  RAMP_CREAM,
  RAMP_GROUND,
  RAMP_OCHRE,
  SKY_HORIZON,
  SKY_ZENITH,
} from './decayPalette.ts'

/** Independent terrain defaults — edits here do not touch Weathering / Noise tabs. */
export function createDefaultDecayTerrain(): TerrainParams {
  return {
    ...defaultTerrainParams,
    extras: { ...defaultTerrainParams.extras },
  }
}

export const DECAY_SKY = SKY_HORIZON
export const DECAY_FOG = FOG_COLOR
/** Jump In look — same hue family as orbit sky (no gray haze). */
export const JUMP_SKY = SKY_HORIZON
export const JUMP_SKY_ZENITH = SKY_ZENITH
export const JUMP_FOG = FOG_COLOR

/** Illustration view — flat pale cream sky / fog from the reference plate. */
export const ILLUSTRATION_CREAM = '#EDE3CC'
/** Warm light-stone ground (replaces lavender empty field). */
export const ILLUSTRATION_STONE = '#D2C4A8'
/** Opaque teal road body (illustration plate). */
export const ILLUSTRATION_ROAD = '#4A6670'
/** Lighter curb / edge line next to roads. */
export const ILLUSTRATION_ROAD_EDGE = '#7A96A0'
/** Shadow tint target — dark teal of the road family (not black). */
export const ILLUSTRATION_SHADOW_TEAL = '#34505C'
/** Plot fills in illustration view — muted green / sand / paving (land-use). */
export const ILLUSTRATION_PLOT: Record<
  | 'industry'
  | 'commerce'
  | 'housing'
  | 'civic'
  | 'park'
  | 'farm'
  | 'yard'
  | 'backYard'
  | 'plot'
  | 'open'
  | 'corner',
  string
> = {
  park: '#7E916C',
  backYard: '#8A9678',
  farm: '#C4B090',
  yard: '#B8A888',
  housing: '#C8C0B0',
  commerce: '#BEB6A6',
  industry: '#A8A89A',
  civic: '#D0C8B8',
  plot: '#C2B8A4',
  open: '#C9B896',
  corner: '#BCAE96',
}

/** Axis-aligned noise plane in DECAY: size × size, centered at origin. Not endless. */
export const DECAY_FIELD_SIZE = 520
export const DECAY_FIELD_HALF = DECAY_FIELD_SIZE / 2

/** Stage colors used across DECAY chrome. */
export const DECAY_STAGE = {
  new: RAMP_CREAM.base,
  settled: RAMP_OCHRE.base,
  abandoned: '#A84828',
  reclaimed: '#8A4A78',
} as const

/** Morphology display colors (layout only — soft lavender-grey family). */
export const DECAY_MORPH = {
  sidewalk: ROAD_LIGHT,
  buildingLine: RAMP_CREAM.shadow,
  cornerPlot: RAMP_OCHRE.base,
  openPlot: RAMP_GROUND.base,
  plot: RAMP_GROUND.shadow,
  main: ROAD_DEEP,
  collector: ROAD_MID,
  local: ROAD_MID,
} as const

export type DecayScreen = 'entry' | 'phase1' | 'phase2' | 'roads'
export type DecayViewTab = '3d' | '2d' | 'jump' | 'lab'
export type RoadEditTool = 'edit' | 'connect' | 'delete'
export type DecayLogFilter = 'all' | 'stage' | 'rule' | 'glass' | 'lamp'
export type RoadTier = 'main' | 'collector' | 'local'
export type BlockShape = 'square' | 'long'
/** Plot subdivision: Old = edge-pack pinwheel path; New = exact-clip cutter. Default Old. */
export type PlotCutter = 'old' | 'new'

/** Building facade LOD detail. Changes band distances only — no city rebuild. */
export type DetailLevel = 'low' | 'medium' | 'high'

/** Stage A city-field debug overlay. Recolors plots only — no building rebuild. */
export type CityFieldOverlay =
  | 'off'
  | 'centrality'
  | 'roadAccess'
  | 'flatness'
  | 'districtNoise'

export type DecayViewParams = {
  fogDensity: number
  editTool: RoadEditTool
  /** When false, the field ignores clicks so the camera is never blocked. */
  editingEnabled: boolean
  showRoads: boolean
  showPlots: boolean
  showNodes: boolean
  showSidewalks: boolean
  showBuildingLine: boolean
  showCornerPlots: boolean
  showOpenPlots: boolean
  showBuildings: boolean
  /** Facade LOD: Low shortens near/mid; High extends. Default Medium = 45 / 130 m. */
  detailLevel: DetailLevel
  /**
   * Orthographic isometric “illustration” camera (45° yaw, ~35° down).
   * Perspective 3D view is unchanged when this is false.
   */
  illustrationView: boolean
  /** Debug: tint plots by a Stage A city field. */
  cityFieldOverlay: CityFieldOverlay
  /** Centrality falloff tightness (0 soft … 1 tight). Fields only. */
  centerStrength: number
  /** District noise patch size (0 fine … 1 broad). Fields only. */
  districtSize: number
  /**
   * Stage C height character (buildings only — no graph/plot rebuild).
   * 0 = flat heights; 1 = strong core→edge falloff via centrality.
   */
  heightRange: number
  /** Stage C: downtown office tower count target (0–12). Buildings only. */
  towerCount: number
  /** Stage B land-use mix weights (quotas follow these). */
  weightHousing: number
  weightIndustry: number
  weightCommerce: number
  weightPark: number
  weightFarm: number
  weightCivic: number
  weightYard: number
}

/** Cap device pixel ratio — Illustration lag killer on retina displays. */
export const DECAY_MAX_PIXEL_RATIO = 1.5

export const defaultDecayView: DecayViewParams = {
  fogDensity: 0.045,
  editTool: 'edit',
  editingEnabled: true,
  showRoads: true,
  showPlots: true,
  showNodes: true,
  showSidewalks: true,
  showBuildingLine: true,
  showCornerPlots: true,
  showOpenPlots: true,
  showBuildings: true,
  detailLevel: 'medium',
  /** Default: orthographic isometric plate (tan sky, shadows, smoke). */
  illustrationView: true,
  cityFieldOverlay: 'off',
  centerStrength: 0.55,
  districtSize: 0.5,
  heightRange: 0.55,
  /** Illustration plate: fewer tall towers so the district reads low and dense. */
  towerCount: 2,
  weightHousing: 1,
  weightIndustry: 1,
  weightCommerce: 1,
  weightPark: 1,
  weightFarm: 1,
  weightCivic: 1,
  weightYard: 1,
}

/** Floor level from footprint corner samples. */
export type FloorMode = 'lowest' | 'average' | 'highest'

export type FieldPaintMode = 'raise' | 'lower'

export type BuildingParams = {
  /** World height of one story. */
  storyHeight: number
  /** Stories at Height field = 0. */
  minStories: number
  /** Stories at Height field = 1. */
  maxStories: number
  /** Footprint fill of building line at Size field = 0. */
  minSizeFill: number
  /** Footprint fill of building line at Size field = 1. */
  maxSizeFill: number
  floorMode: FloorMode
  /** Step foundation into flat levels. */
  terrace: boolean
  /** World height of each terrace step when terrace is on. */
  terraceStep: number
  /** How hard steepness shrinks footprint and stories (0 = none). */
  steepShrink: number
  /**
   * Placement inside plots: 0 = prior swirl/fill look; 1 = full street-front
   * coverage, gaps, secondary sheds, no identical neighbors.
   * Buildings-only — does not rebuild streets/plots.
   */
  placementVariation: number
  /** Active field for paint / heatmap. */
  activeField: 'height' | 'size' | 'slope'
  /** Paint brush world radius. */
  brushRadius: number
  /** Paint strength 0–1. */
  brushStrength: number
  paintMode: FieldPaintMode
  /** When true, left-drag paints the active field (camera still orbits unless Editing). */
  painting: boolean
  /** Color the ground by the active field. */
  heatmap: boolean
}

export const defaultBuildingParams: BuildingParams = {
  storyHeight: 3.1,
  minStories: 1,
  maxStories: 8,
  minSizeFill: 0.35,
  maxSizeFill: 0.92,
  floorMode: 'average',
  terrace: false,
  terraceStep: 1.2,
  steepShrink: 0.55,
  placementVariation: 0.55,
  activeField: 'height',
  brushRadius: 18,
  brushStrength: 0.55,
  paintMode: 'raise',
  painting: false,
  heatmap: false,
}

/** Starting lattice + morphology for the editable road graph. */
export type RoadNetworkParams = {
  /** World spacing of the orthogonal grid. */
  spacing: number
  /** Rotation of the whole grid, degrees (0 = +X). */
  angleDeg: number
  /** Extra 45° lattice of roads. */
  diagonals: boolean
  /** World spacing of the diagonal lattice (when on). */
  diagonalSpacing: number
  /** Max |rise|/run along a road; steeper segments are skipped. */
  slopeLimit: number
  /** Half-width of local roads (collector/main use their own). Kept for pick radius. */
  roadWidth: number
  /** Half-width by tier. */
  mainWidth: number
  collectorWidth: number
  localWidth: number
  /** Clip square half-extent (matches the terrain field). */
  halfExtent: number
  /** Sidewalk strip outside each road curb. */
  sidewalkWidth: number
  /** Distance from sidewalk to building line. */
  frontSetback: number
  /** Gap between neighbouring plot sides. */
  sideSetback: number
  /** Gap at the rear of a plot. */
  backSetback: number
  /** Fillet radius at junctions. */
  cornerRadius: number
  /** Max block span before an extra split road / cut. */
  blockSize: number
  /** Square = split longest axis mid; long = prefer elongated parcels. */
  blockShape: BlockShape
  /** Target plot width along the facing road. */
  plotFrontage: number
  /** Target plot depth into the block. */
  plotDepth: number
  /** Leave a narrow service lane through long blocks. */
  backLanes: boolean
  /** Share of plots left open (parks / plazas), 0–1. */
  openPlotShare: number
  /** Lattice stride for main roads (every Nth line). */
  mainEvery: number
  /** Lattice stride for collectors (every Nth line; mains win). */
  collectorEvery: number
  /** Plot cutter — New by default. Persisted in localStorage; Old remains available. */
  plotCutter: PlotCutter
  /** Seeded street variation (deterministic; change to reshuffle districts / warp / breaks). */
  variationSeed: number
  /** 0 = uniform slider lattice; 1 = full district spacing/angle offsets. */
  districtsStrength: number
  /** 0 = straight lattice; 1 = strong contour-biased bend. */
  warp: number
  /** 0 = full grid; 1 = more dead ends + merged blocks (rule-picked). */
  breaks: number
  /**
   * Block size by position: 0 = uniform district spacing; 1 = strong
   * center-dense / edge-large lattice (still relative to Spacing).
   */
  centerDensity: number
  /**
   * Plot variation: 0 = current even packs; 1 = full land-use size muls,
   * merges, corner cuts, irregular lots at odd angles.
   */
  plotVariation: number
  /** Frontage multipliers on Plot frontage slider, by land use. */
  plotFrontMul: {
    housing: number
    commerce: number
    industry: number
    civic: number
  }
  /** Depth multipliers on Plot depth slider, by land use. */
  plotDepthMul: {
    housing: number
    commerce: number
    industry: number
    civic: number
  }
}

export const defaultRoadNetwork: RoadNetworkParams = {
  /**
   * Raised from 16 so default frontage 8 / depth 10 fit ~2 lots along each side.
   * After curb+setback (~1.9/side) usable ≈ 20. Spacing 26 reaches usable ~22 but
   * pushes mid-edge count above the 4–7 plots/block target.
   */
  spacing: 24,
  angleDeg: 12,
  diagonals: false,
  diagonalSpacing: 32,
  slopeLimit: 0.42,
  roadWidth: 0.45,
  mainWidth: 1.05,
  collectorWidth: 0.7,
  localWidth: 0.45,
  halfExtent: DECAY_FIELD_HALF,
  sidewalkWidth: 0.55,
  frontSetback: 0.75,
  sideSetback: 0.3,
  backSetback: 0.4,
  cornerRadius: 0.85,
  blockSize: 30,
  blockShape: 'square',
  plotFrontage: 8,
  plotDepth: 10,
  backLanes: false,
  /** Parks track this share (land-use target band ~6–8%). */
  openPlotShare: 0.07,
  mainEvery: 4,
  collectorEvery: 2,
  plotCutter: 'new',
  variationSeed: 42,
  districtsStrength: 0.3,
  warp: 0.08,
  breaks: 0.15,
  centerDensity: 0.3,
  plotVariation: 0.55,
  plotFrontMul: {
    housing: 0.82,
    commerce: 1.0,
    industry: 1.4,
    civic: 1.28,
  },
  plotDepthMul: {
    housing: 0.88,
    commerce: 1.0,
    industry: 1.35,
    civic: 1.22,
  },
}

export type RoadCensus = {
  nodes: number
  roads: number
  plots: number
  junctions: number
  deadEnds: number
  blocks: number
  cornerPlots: number
  openPlots: number
  avgPlotArea: number
  roadShare: number
  sidewalkShare: number
  plotShare: number
  /** Active plot cutter after safety fallbacks. */
  plotCutter: PlotCutter
  /** Plots that failed New validation (pre-fallback). */
  failedPlots: number
  /** Blocks that fell back to Old under New. */
  blockFallbacks: number
  cityCutterFallback: boolean
  cutterBanner: string
  /** Parity vs Old when New is active (buildings = unique plot ids with a shell). */
  parityOldPlots: number
  parityNewPlots: number
  parityOldCorners: number
  parityNewCorners: number
  parityOldOpen: number
  parityNewOpen: number
  parityOldBuildings: number
  parityNewBuildings: number
  overlappingPlots: number
  usableCoverPct: number
  /** Usable block area (min / avg / max). */
  blockAreaMin: number
  blockAreaAvg: number
  blockAreaMax: number
  /** Mean plots per block. */
  plotsPerBlock: number
  /** New→Old block fallbacks by reason. */
  fallbackNot4: number
  fallbackThin: number
  fallbackSeam: number
  fallbackWarp: number
  /** Unique plots that received a building shell. */
  builtBuildings: number
  landIndustry: number
  landCommerce: number
  landHousing: number
  landCivic: number
  landPark: number
  landFarm: number
  landYard: number
  /** Private block interiors over park quota (not parks). */
  landBackYard: number
  /** Land-use area shares (plot ring area). Targets apply to these. */
  landAreaIndustry: number
  landAreaCommerce: number
  landAreaHousing: number
  landAreaCivic: number
  landAreaPark: number
  landAreaFarm: number
  landAreaYard: number
  landAreaBackYard: number
  /** Sum of plot areas used for land-use area %. */
  landAreaTotal: number
  /** Housing form shells (plot-level, not row units). */
  housingRow: number
  housingWalkup: number
  housingTenement: number
  /** Industry / yard forms. */
  industryFactory: number
  industryWarehouse: number
  industryHeavy: number
  industryRail: number
}

export const emptyRoadCensus: RoadCensus = {
  nodes: 0,
  roads: 0,
  plots: 0,
  junctions: 0,
  deadEnds: 0,
  blocks: 0,
  cornerPlots: 0,
  openPlots: 0,
  avgPlotArea: 0,
  roadShare: 0,
  sidewalkShare: 0,
  plotShare: 0,
  plotCutter: 'new',
  failedPlots: 0,
  blockFallbacks: 0,
  cityCutterFallback: false,
  cutterBanner: '',
  parityOldPlots: 0,
  parityNewPlots: 0,
  parityOldCorners: 0,
  parityNewCorners: 0,
  parityOldOpen: 0,
  parityNewOpen: 0,
  parityOldBuildings: 0,
  parityNewBuildings: 0,
  overlappingPlots: 0,
  usableCoverPct: 0,
  blockAreaMin: 0,
  blockAreaAvg: 0,
  blockAreaMax: 0,
  plotsPerBlock: 0,
  fallbackNot4: 0,
  fallbackThin: 0,
  fallbackSeam: 0,
  fallbackWarp: 0,
  builtBuildings: 0,
  landIndustry: 0,
  landCommerce: 0,
  landHousing: 0,
  landCivic: 0,
  landPark: 0,
  landFarm: 0,
  landYard: 0,
  landBackYard: 0,
  landAreaIndustry: 0,
  landAreaCommerce: 0,
  landAreaHousing: 0,
  landAreaCivic: 0,
  landAreaPark: 0,
  landAreaFarm: 0,
  landAreaYard: 0,
  landAreaBackYard: 0,
  landAreaTotal: 0,
  housingRow: 0,
  housingWalkup: 0,
  housingTenement: 0,
  industryFactory: 0,
  industryWarehouse: 0,
  industryHeavy: 0,
  industryRail: 0,
}

export type DecaySelection = {
  draggingId: number | null
  selectedId: number | null
}

export function tierHalfWidth(roads: RoadNetworkParams, tier: RoadTier): number {
  if (tier === 'main') return roads.mainWidth
  if (tier === 'collector') return roads.collectorWidth
  return roads.localWidth
}
