/**
 * Table-driven typology rules — Stage 1: city-data inputs only.
 * No Math.random. No seed / % N as a rule’s decision input.
 * Tie-breakers that do not change silhouette may use a centroid hash.
 */

import { FORM_PALETTE_REV } from './formPalette.ts'
import type {
  BuildingRecipe,
  FacadeRhythm,
  GrammarContext,
  GrammarFormId,
  MassingKind,
  PropKind,
  RoofKind,
  TrimSet,
  WeatheringPersonalityId,
} from './typologyGrammar.ts'

/* ── Named constants ───────────────────────────────────────────────────── */

export const BAY_WIDTH_M = 3.2
/** Plot width below this → gabled front (housing). */
export const NARROW_PLOT_W = 8.5
/** Factory depth that fits a bay of sawtooth ribs. */
export const SAWTOOTH_MIN_DEPTH = 28
/** Footprint m² per industrial stack. */
export const STACK_AREA_M2 = 420
/** Yard/footprint m² threshold for a tank. */
export const TANK_YARD_M2 = 520
/** Centrality for downtown / tower heights. */
export const CORE_CENTRALITY = 0.78
export const NEAR_CORE_CENTRALITY = 0.62
/** Min plot area (m²) for tower height band. */
export const TOWER_MIN_AREA = 180
/** Max stories outside the downtown core. */
export const MAX_STORIES_OUTSIDE_CORE = 8
/** District-field → tone bands (lookup table). */
export const DISTRICT_TONE_CUTS = [1 / 3, 2 / 3] as const

/* ── Civic kind thresholds (Stage 5 — no seed / % N) ───────────────────── */
/** Town hall: district-core centrality floor. */
export const CIVIC_TOWN_HALL_CENTRALITY = 0.72
/** Town hall: large footprint (m²). */
export const CIVIC_TOWN_HALL_AREA = 450
/** Courthouse: near-core centrality. */
export const CIVIC_COURT_CENTRALITY = 0.58
/** Courthouse: large footprint (m²). */
export const CIVIC_COURT_AREA = 380
/** Market hall: road-access floor (main / beside main). */
export const CIVIC_MARKET_ROAD = 0.55
/** Market hall: wide frontage (m). */
export const CIVIC_MARKET_WIDTH = 18
/** Library: mid-size area band (m²). */
export const CIVIC_LIBRARY_AREA_MIN = 180
export const CIVIC_LIBRARY_AREA_MAX = 480
/** School: large footprint away from core (m²). */
export const CIVIC_SCHOOL_AREA = 360
/** School: max centrality (housing edge). */
export const CIVIC_SCHOOL_CENTRALITY_MAX = 0.42
/** Fire station: road-access floor (truck frontage). */
export const CIVIC_FIRE_ROAD = 0.6
/** Reference footprints for instance scale (continuous, not keyed). */
export const REF_FOOTPRINT: Record<GrammarFormId, { w: number; d: number }> = {
  row: { w: 6, d: 14 },
  walkup: { w: 9, d: 16 },
  tenement: { w: 12, d: 18 },
  cornerShop: { w: 10, d: 10 },
  mainBlock: { w: 12, d: 16 },
  downtownBlock: { w: 20, d: 24 },
  officeTower: { w: 24, d: 24 },
  factory: { w: 30, d: 40 },
  warehouse: { w: 24, d: 50 },
  heavyPlant: { w: 40, d: 50 },
  railYard: { w: 20, d: 40 },
  civic: { w: 24, d: 30 },
}

/**
 * Stage 5: CIVIC_KIND_FROM_SITE reads district / area / centrality / road /
 * corner (named thresholds). No seed / % N as rule inputs.
 *
 * Was seed-driven: TONE_FROM_SEED, MASSING, ROOF_TYPE, FACADE_RHYTHM, PROPS,
 * INSTANCE_SCALE, CIVIC_KIND (seed % 6) — all replaced by site rules.
 */

/* ── Constraints ───────────────────────────────────────────────────────── */

export function allowedProps(form: GrammarFormId): ReadonlySet<PropKind> {
  switch (form) {
    case 'row':
      return new Set(['chimney', 'stoop', 'porch', 'none'])
    case 'walkup':
      return new Set(['bayWindow', 'fireEscape', 'chimney', 'none'])
    case 'tenement':
      return new Set(['waterTank', 'rooftopBox', 'fireEscape', 'chimney', 'none'])
    case 'cornerShop':
    case 'mainBlock':
    case 'downtownBlock':
      return new Set(['awning', 'signboard', 'none'])
    case 'officeTower':
      return new Set(['rooftopBox', 'none'])
    case 'factory':
      return new Set(['stack', 'dockDoor', 'pipeLink', 'none'])
    case 'warehouse':
      return new Set(['dockDoor', 'pipeLink', 'gantry', 'none'])
    case 'heavyPlant':
      return new Set(['stack', 'tank', 'pipeLink', 'gantry', 'none'])
    case 'railYard':
      return new Set(['dockDoor', 'tank', 'gantry', 'none'])
    case 'civic':
      return new Set(['portico', 'pediment', 'cupola', 'clockTower', 'dome', 'none'])
  }
}

export function allowedRoofs(form: GrammarFormId): ReadonlySet<RoofKind> {
  switch (form) {
    case 'row':
      return new Set(['flatCornice', 'gableFront'])
    case 'walkup':
    case 'tenement':
      return new Set(['flatCornice'])
    case 'cornerShop':
    case 'mainBlock':
    case 'downtownBlock':
      return new Set(['flatCornice'])
    case 'officeTower':
      return new Set(['setbackCrown', 'flatCornice', 'hip'])
    case 'factory':
      return new Set(['sawtooth', 'flatCornice'])
    case 'warehouse':
      return new Set(['flatCornice', 'sawtooth'])
    case 'heavyPlant':
    case 'railYard':
      return new Set(['flatCornice'])
    case 'civic':
      return new Set(['flatCornice', 'hip'])
  }
}

/* ── Types ─────────────────────────────────────────────────────────────── */

export type RuleInputs = {
  plotId: number
  form: GrammarFormId
  centrality: number
  corner: boolean
  heightField: number
  preferIndustrialProps: boolean
  plotWidth: number
  plotDepth: number
  plotArea: number
  roadAccess: number
  roadClass: number
  /** On / beside a main street (from road graph proximity). */
  nearMain: boolean
  /** Discrete district id 0–5 (from district field bands or graph). */
  districtId: number
  districtNoise: number
  flatness: number
  landUse: string
  stage: number
  wear: number
}

/**
 * Civic kind index 0–5 from site fields only (no seed / % N).
 * Order matches CIVIC_KINDS: townHall, library, school, fireStation, courthouse, marketHall.
 */
export function civicKindIndexFromSite(ctx: {
  centrality: number
  area: number
  width: number
  roadAccess: number
  corner: boolean
  nearMain: boolean
  districtId: number
}): { kind: number; reason: string } {
  const c = ctx.centrality
  const area = ctx.area
  const w = ctx.width
  const road = ctx.roadAccess
  // District bands: 0–1 housing-ish, 2–3 mixed, 4–5 commerce-ish (from districtNoise).
  const housingDistrict = ctx.districtId <= 1
  const commerceOrMixed = ctx.districtId >= 2

  // Fire station: corner + high road access (truck needs frontage).
  if (ctx.corner && road >= CIVIC_FIRE_ROAD) {
    return {
      kind: 3,
      reason: `corner + roadAccess≥${CIVIC_FIRE_ROAD} → fireStation`,
    }
  }
  // Town hall: core + large.
  if (c >= CIVIC_TOWN_HALL_CENTRALITY && area >= CIVIC_TOWN_HALL_AREA) {
    return {
      kind: 0,
      reason: `c≥${CIVIC_TOWN_HALL_CENTRALITY} + area≥${CIVIC_TOWN_HALL_AREA} → townHall`,
    }
  }
  // Courthouse: near-core + large.
  if (c >= CIVIC_COURT_CENTRALITY && area >= CIVIC_COURT_AREA) {
    return {
      kind: 4,
      reason: `c≥${CIVIC_COURT_CENTRALITY} + area≥${CIVIC_COURT_AREA} → courthouse`,
    }
  }
  // Market hall: wide + high road access on/beside main.
  if (
    road >= CIVIC_MARKET_ROAD &&
    w >= CIVIC_MARKET_WIDTH &&
    (ctx.nearMain || road >= CIVIC_MARKET_ROAD + 0.1)
  ) {
    return {
      kind: 5,
      reason: `road≥${CIVIC_MARKET_ROAD} + width≥${CIVIC_MARKET_WIDTH} → marketHall`,
    }
  }
  // School: large, low centrality, housing district, away from main.
  if (
    area >= CIVIC_SCHOOL_AREA &&
    c <= CIVIC_SCHOOL_CENTRALITY_MAX &&
    housingDistrict &&
    !ctx.nearMain
  ) {
    return {
      kind: 2,
      reason: `area≥${CIVIC_SCHOOL_AREA} + c≤${CIVIC_SCHOOL_CENTRALITY_MAX} + housing + off-main → school`,
    }
  }
  // Library: mid-size in commerce / mixed.
  if (
    area >= CIVIC_LIBRARY_AREA_MIN &&
    area <= CIVIC_LIBRARY_AREA_MAX &&
    commerceOrMixed
  ) {
    return {
      kind: 1,
      reason: `mid area in commerce/mixed district → library`,
    }
  }
  // Fallbacks by size / access (still rule-driven, no seed).
  if (area >= CIVIC_SCHOOL_AREA && c <= CIVIC_SCHOOL_CENTRALITY_MAX) {
    return {
      kind: 2,
      reason: `large + low-c fallback → school`,
    }
  }
  if (road >= CIVIC_MARKET_ROAD && w >= CIVIC_MARKET_WIDTH * 0.85) {
    return {
      kind: 5,
      reason: `wide + access fallback → marketHall`,
    }
  }
  return { kind: 1, reason: 'default mid civic → library' }
}

export type RuleTraceStep = {
  rule: string
  inputs: string
  output: string
  reason: string
}

export type RuleEvalResult = {
  recipe: BuildingRecipe
  trace: RuleTraceStep[]
}

export type TypologyRule = {
  name: string
  inputs: readonly string[]
  output: string
  applies: (form: GrammarFormId) => boolean
  apply: (ctx: RuleInputs, draft: Partial<BuildingRecipe>, trace: RuleTraceStep[]) => void
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v))
}

function clampStories(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.round(n)))
}

/** Centroid hash — non-silhouette tie-break only (yaw). */
function centroidHash01(plotId: number, w: number, d: number): number {
  const cx = Math.round(plotId * 0.01 + w * 10)
  const cz = Math.round(plotId * 0.017 + d * 10)
  let s = (cx | 0) * 374761393 + (cz | 0) * 668265263
  s = (s ^ (s >>> 13)) * 1274126177
  s = s ^ (s >>> 16)
  return ((s >>> 0) % 10000) / 10000
}

function filterProps(form: GrammarFormId, props: PropKind[]): PropKind[] {
  const allow = allowedProps(form)
  const out: PropKind[] = []
  for (const p of props) {
    if (p === 'none') continue
    if (!allow.has(p)) continue
    if (!out.includes(p)) out.push(p)
    if (out.length >= 3) break
  }
  return out.length ? out : ['none']
}

function push(
  trace: RuleTraceStep[],
  rule: string,
  inputs: string,
  output: string,
  reason: string,
) {
  trace.push({ rule, inputs, output, reason })
}

function siteDims(ctx: RuleInputs) {
  const w = Math.max(1, ctx.plotWidth)
  const d = Math.max(1, ctx.plotDepth)
  const area = Math.max(w * d * 0.25, ctx.plotArea || w * d)
  return { w, d, area }
}

/** District field / id → discrete wall tone (lookup table). */
export function toneIndexFromDistrict(
  districtId: number,
  districtNoise = 0.5,
): 0 | 1 | 2 {
  // Prefer noise bands when present; else cycle districts through 3 tones.
  const n = clamp01(districtNoise)
  if (n < DISTRICT_TONE_CUTS[0]) return 0
  if (n < DISTRICT_TONE_CUTS[1]) return 1
  if (districtNoise > 0 && districtNoise < 1) return 2
  const id = Math.max(0, districtId | 0)
  return (id % 3) as 0 | 1 | 2
}

/**
 * Live story count from centrality + plot area (Stage 1 city mix).
 * Snapped to discrete bands that keep archetype keys stable.
 */
export function storiesFromSiteRules(
  form: GrammarFormId,
  opts: {
    centrality: number
    plotArea: number
    plotWidth: number
    plotDepth: number
    heightField?: number
  },
): { stories: number; storiesBand: number; reason: string } {
  const c = clamp01(opts.centrality)
  const area = Math.max(1, opts.plotArea)
  const w = Math.max(1, opts.plotWidth)
  const d = Math.max(1, opts.plotDepth)
  const hf = clamp01(opts.heightField ?? c)

  if (form === 'row') {
    // Narrow / outer → 2–3; core mid → 3–4. Band key stays 3.
    const s = c >= NEAR_CORE_CENTRALITY && area >= 70 ? 4 : area < 55 || c < 0.35 ? 2 : 3
    return {
      stories: s,
      storiesBand: 3,
      reason: `centrality ${c.toFixed(2)}, area ${area.toFixed(0)} → ${s} (band 3)`,
    }
  }
  if (form === 'walkup') {
    const tall = c >= NEAR_CORE_CENTRALITY && area >= 100
    const storiesBand = tall ? 6 : 4
    return {
      stories: storiesBand,
      storiesBand,
      reason: tall
        ? `near-core + area≥100 → STORIES_WALKUP_HI`
        : `outer/small → STORIES_WALKUP_LO`,
    }
  }
  if (form === 'tenement') {
    const tall = c >= 0.55 && area >= 120
    const storiesBand = tall ? 6 : 4
    return {
      stories: storiesBand,
      storiesBand,
      reason: tall
        ? `centrality≥0.55 + area≥120 → STORIES_TENEMENT_HI`
        : `STORIES_TENEMENT_LO`,
    }
  }
  if (form === 'cornerShop') {
    const storiesBand = clampStories(1 + Math.floor(c * 2.2 + area / 200), 1, 3)
    return {
      stories: storiesBand,
      storiesBand,
      reason: `corner shop: c ${c.toFixed(2)} area ${area.toFixed(0)} → ${storiesBand}`,
    }
  }
  if (form === 'mainBlock') {
    const storiesBand = clampStories(2 + Math.floor(c * 2 + area / 160), 2, 4)
    return {
      stories: storiesBand,
      storiesBand,
      reason: `main block: c+area → ${storiesBand}`,
    }
  }
  if (form === 'downtownBlock') {
    const storiesBand = clampStories(3 + Math.floor(c * 2 + area / 200), 3, 5)
    return {
      stories: storiesBand,
      storiesBand,
      reason: `downtown: c+area → ${storiesBand}`,
    }
  }
  if (form === 'officeTower') {
    const inCore = c >= CORE_CENTRALITY && area >= TOWER_MIN_AREA
    if (inCore) {
      const storiesBand = hf >= 0.7 ? 10 : hf >= 0.45 ? 8 : 6
      return {
        stories: Math.min(10, storiesBand),
        storiesBand,
        reason: `TOWER_CORE c≥${CORE_CENTRALITY} area≥${TOWER_MIN_AREA} → ${storiesBand}`,
      }
    }
    // Outside core: max 8.
    const storiesBand = c >= NEAR_CORE_CENTRALITY && area >= 140 ? 8 : 6
    return {
      stories: Math.min(MAX_STORIES_OUTSIDE_CORE, storiesBand),
      storiesBand,
      reason: `outside core → ≤${MAX_STORIES_OUTSIDE_CORE} (band ${storiesBand})`,
    }
  }
  if (form === 'factory') {
    // Wide/low live height 1–3; archetype band stays 2 (no new keys).
    const stories = area >= 1400 ? 3 : area >= 800 ? 2 : 1
    return {
      stories,
      storiesBand: 2,
      reason: `factory area ${area.toFixed(0)} → ${stories} stories (band 2)`,
    }
  }
  if (form === 'warehouse') {
    const wing = d > w * 1.35
    const stories = wing ? 1 : area >= 900 ? 2 : 1
    return {
      stories,
      storiesBand: wing ? 1 : 2,
      reason: wing ? 'deep warehouse → 1 (wing)' : `warehouse area → ${stories}`,
    }
  }
  if (form === 'heavyPlant') {
    const stories = clampStories(2 + Math.floor(area / 900), 2, 4)
    return {
      stories,
      storiesBand: 3,
      reason: `heavy plant area → ${stories} (2–4, band 3)`,
    }
  }
  if (form === 'railYard') {
    return { stories: 1, storiesBand: 1, reason: 'rail yard → 1' }
  }
  // civic
  const storiesBand = c >= NEAR_CORE_CENTRALITY && area >= 400 ? 3 : 2
  return {
    stories: storiesBand,
    storiesBand,
    reason: `civic c+area → ${storiesBand}`,
  }
}

/* ── Rules ─────────────────────────────────────────────────────────────── */

const TONE_FROM_DISTRICT: TypologyRule = {
  name: 'TONE_FROM_DISTRICT',
  inputs: ['districtId', 'districtNoise'],
  output: 'toneIndex',
  applies: () => true,
  apply(ctx, draft, trace) {
    const toneIndex = toneIndexFromDistrict(ctx.districtId, ctx.districtNoise)
    draft.toneIndex = toneIndex
    push(
      trace,
      'TONE_FROM_DISTRICT',
      `district ${ctx.districtId}, noise ${ctx.districtNoise.toFixed(2)}`,
      `tone ${toneIndex}`,
      'district → palette band lookup',
    )
  },
}

const MASSING: TypologyRule = {
  name: 'MASSING',
  inputs: ['form', 'corner', 'plotWidth', 'plotDepth'],
  output: 'massing',
  applies: () => true,
  apply(ctx, draft, trace) {
    const { w, d } = siteDims(ctx)
    let massing: MassingKind = 'block'
    let reason = 'default block'
    if (ctx.form === 'walkup' || ctx.form === 'tenement') {
      massing = ctx.corner ? 'L' : 'block'
      reason = ctx.corner ? 'corner → L' : 'mid-block → block'
    } else if (ctx.form === 'officeTower') {
      massing = 'stepped'
      reason = 'office → stepped'
    } else if (ctx.form === 'warehouse') {
      massing = d > w * 1.35 ? 'wing' : 'block'
      reason = d > w * 1.35 ? 'deep lot → wing' : 'compact → block'
    } else if (ctx.form === 'railYard') {
      massing = 'wing'
      reason = 'railYard → wing'
    }
    draft.massing = massing
    push(trace, 'MASSING', `form ${ctx.form}, ${w.toFixed(1)}×${d.toFixed(1)}`, `massing ${massing}`, reason)
  },
}

const STORIES_FROM_SITE: TypologyRule = {
  name: 'STORIES_FROM_SITE',
  inputs: ['form', 'centrality', 'plotArea', 'plotWidth', 'plotDepth'],
  output: 'storiesBand',
  applies: () => true,
  apply(ctx, draft, trace) {
    const { w, d, area } = siteDims(ctx)
    const r = storiesFromSiteRules(ctx.form, {
      centrality: ctx.centrality,
      plotArea: area,
      plotWidth: w,
      plotDepth: d,
      heightField: ctx.heightField,
    })
    draft.storiesBand = r.storiesBand
    push(
      trace,
      'STORIES_FROM_SITE',
      `c ${ctx.centrality.toFixed(2)}, area ${area.toFixed(0)}`,
      `stories ${r.stories} / band ${r.storiesBand}`,
      r.reason,
    )
  },
}

/**
 * Stage 2b street rhythm for rows (applied in rowVariantFromSeed):
 * - ROW_STREET_ROOF: plot-level sample → shared roof family + cornice for adjacent units
 * - ROW_RIDGE_FROM_ASPECT: long axis → ridge along vs across street
 * - ROW_TONE_FROM_STREET: along-street position → district brick tone index
 * Corners may break the shared roof family.
 */
const ROOF_FROM_SITE: TypologyRule = {
  name: 'ROOF_FROM_SITE',
  inputs: ['form', 'plotWidth', 'plotDepth', 'districtId'],
  output: 'roof',
  applies: () => true,
  apply(ctx, draft, trace) {
    const { w, d } = siteDims(ctx)
    const allow = allowedRoofs(ctx.form)
    let roof: RoofKind = 'flatCornice'
    let reason = 'default flatCornice'
    if (ctx.form === 'row') {
      // Shared by street/plot neighbors; corners re-sample in rowVariantFromSeed.
      roof = w <= NARROW_PLOT_W || ctx.flatness < 0.45 ? 'gableFront' : 'flatCornice'
      reason =
        w <= NARROW_PLOT_W
          ? `ROW_STREET_ROOF narrow w≤${NARROW_PLOT_W} → gable`
          : ctx.flatness < 0.45
            ? 'ROW_STREET_ROOF steep lot → gable'
            : 'ROW_STREET_ROOF wide plot → flatCornice (shared cornice)'
    } else if (ctx.form === 'officeTower') {
      roof =
        ctx.centrality >= CORE_CENTRALITY
          ? 'setbackCrown'
          : ctx.districtNoise < 0.5
            ? 'flatCornice'
            : 'hip'
      reason =
        ctx.centrality >= CORE_CENTRALITY
          ? 'core → setbackCrown'
          : `districtNoise ${ctx.districtNoise.toFixed(2)} → ${roof}`
    } else if (ctx.form === 'factory' || ctx.form === 'warehouse') {
      roof = d >= SAWTOOTH_MIN_DEPTH ? 'sawtooth' : 'flatCornice'
      reason =
        d >= SAWTOOTH_MIN_DEPTH
          ? `depth≥${SAWTOOTH_MIN_DEPTH} → sawtooth`
          : 'shallow → flatCornice'
    } else if (ctx.form === 'civic') {
      roof = ctx.plotArea >= 500 ? 'hip' : 'flatCornice'
      reason = ctx.plotArea >= 500 ? 'large civic → hip' : 'flatCornice'
    }
    if (!allow.has(roof)) roof = [...allow][0] ?? 'flatCornice'
    draft.roof = roof
    push(trace, 'ROOF_FROM_SITE', `w ${w.toFixed(1)} d ${d.toFixed(1)}`, `roof ${roof}`, reason)
  },
}

const FACADE_FROM_BAYS: TypologyRule = {
  name: 'FACADE_FROM_BAYS',
  inputs: ['form', 'plotWidth', 'corner'],
  output: 'facade',
  applies: () => true,
  apply(ctx, draft, trace) {
    const { w } = siteDims(ctx)
    const raw = Math.round(w / BAY_WIDTH_M)
    const bays = (Math.max(2, Math.min(4, raw)) as 2 | 3 | 4)
    let windowPattern: FacadeRhythm['windowPattern'] = 'even'
    let doorPattern: FacadeRhythm['doorPattern'] = 'center'
    if (ctx.form === 'walkup') windowPattern = 'paired'
    if (
      ctx.form === 'tenement' ||
      ctx.form === 'officeTower' ||
      ctx.form === 'downtownBlock' ||
      ctx.form === 'factory' ||
      ctx.form === 'heavyPlant' ||
      ctx.form === 'civic'
    ) {
      windowPattern = 'grid'
    }
    if (ctx.form === 'row') {
      doorPattern = draft.props?.includes('porch') ? 'right' : 'left'
    }
    if (ctx.corner && (ctx.form === 'cornerShop' || ctx.form === 'row')) {
      doorPattern = 'left'
    }
    const facade: FacadeRhythm = { bays, windowPattern, doorPattern }
    draft.facade = facade
    push(
      trace,
      'FACADE_FROM_BAYS',
      `frontage ${w.toFixed(1)} / ${BAY_WIDTH_M}`,
      `bays ${bays} · ${windowPattern} · door ${doorPattern}`,
      `frontage÷bayWidth → ${bays}`,
    )
  },
}

const TRIM_SET: TypologyRule = {
  name: 'TRIM_SET',
  inputs: ['form'],
  output: 'trim',
  applies: () => true,
  apply(ctx, draft, trace) {
    let trim: TrimSet = 'corniceBand'
    let reason = 'default corniceBand'
    if (ctx.form === 'walkup') {
      trim = 'floorBand'
      reason = 'walkup → floorBand'
    } else if (
      ctx.form === 'factory' ||
      ctx.form === 'warehouse' ||
      ctx.form === 'heavyPlant' ||
      ctx.form === 'railYard' ||
      ctx.form === 'civic'
    ) {
      trim = 'plinthBand'
      reason = `${ctx.form} → plinthBand`
    } else if (ctx.form === 'officeTower') {
      trim = 'piers'
      reason = 'office → piers'
    }
    draft.trim = trim
    push(trace, 'TRIM_SET', `form ${ctx.form}`, `trim ${trim}`, reason)
  },
}

const PROPS_FROM_SITE: TypologyRule = {
  name: 'PROPS_FROM_SITE',
  inputs: ['form', 'corner', 'plotArea', 'storiesBand'],
  output: 'props',
  applies: () => true,
  apply(ctx, draft, trace) {
    const { area } = siteDims(ctx)
    const stories = draft.storiesBand ?? 2
    let props: PropKind[] = ['none']
    let reason = 'none'
    if (ctx.form === 'row') {
      // Street entry + at most one roof prop (chimney).
      const entry: PropKind = ctx.corner || area >= 90 ? 'porch' : 'stoop'
      props = filterProps(ctx.form, [entry, 'chimney'])
      reason = `${entry} + single chimney (street rhythm)`
    } else if (ctx.form === 'walkup') {
      // Front feature XOR chimney as sole roof prop.
      if (stories >= 5) {
        props = filterProps(ctx.form, ['fireEscape'])
        reason = '≥5 stories → fireEscape (no roof prop)'
      } else {
        props = filterProps(ctx.form, ['bayWindow', 'chimney'])
        reason = 'bayWindow + single chimney'
      }
    } else if (ctx.form === 'tenement') {
      // One roof prop only (tank or box); fire escape is façade not roof.
      const roofProp: PropKind = stories >= 5 ? 'waterTank' : 'rooftopBox'
      props = filterProps(ctx.form, [roofProp, 'fireEscape'])
      reason = `single roof prop ${roofProp} + fireEscape`
    } else if (
      ctx.form === 'cornerShop' ||
      ctx.form === 'mainBlock' ||
      ctx.form === 'downtownBlock'
    ) {
      // SHOPFRONT_FROM_ROAD: awning+signboard when roadAccess high on main class
      // (geometry gate in commerceForms); DISTRICT_AWNING_TABLE picks stripe pair.
      props = filterProps(ctx.form, ['awning', 'signboard'])
      reason =
        ctx.roadAccess >= 0.45 && (ctx.roadClass ?? 0) >= 2
          ? 'SHOPFRONT_FROM_ROAD high access + main class → awning+signboard'
          : 'commerce shopfront props'
    } else if (ctx.form === 'officeTower') {
      props = filterProps(ctx.form, ['rooftopBox'])
      reason = 'office — setback crown + single rooftop mechanical box'
    } else if (ctx.form === 'factory') {
      // Stack count ≈ floor(area / STACK_AREA_M2); presence when ≥1 (or lab prefer).
      const stackN = Math.floor(area / STACK_AREA_M2)
      const stackOn = stackN >= 1 || ctx.preferIndustrialProps
      props = filterProps(ctx.form, [stackOn ? 'stack' : 'none', 'dockDoor'])
      reason = stackOn
        ? `area ${area.toFixed(0)} / ${STACK_AREA_M2} → ≥1 stack`
        : `area < ${STACK_AREA_M2} → no stack`
    } else if (ctx.form === 'warehouse') {
      // Dock doors from frontage (geometry uses 2–3); props mark dockDoor.
      const { w } = siteDims(ctx)
      const docks = Math.max(2, Math.min(3, Math.round(w / BAY_WIDTH_M)))
      props = filterProps(ctx.form, ['dockDoor'])
      reason = `frontage ${w.toFixed(1)} / ${BAY_WIDTH_M} → ~${docks} dock doors`
    } else if (ctx.form === 'heavyPlant') {
      const stacks = Math.min(2, Math.max(1, Math.floor(area / STACK_AREA_M2) || 1))
      const tankOn = area >= TANK_YARD_M2
      props = filterProps(ctx.form, [
        'stack',
        tankOn ? 'tank' : 'none',
        stacks === 2 ? 'pipeLink' : 'none',
        'gantry',
      ])
      reason = `stacks ${stacks} (=area/${STACK_AREA_M2}) tank=${tankOn} (≥${TANK_YARD_M2})`
    } else if (ctx.form === 'railYard') {
      props = filterProps(ctx.form, [area >= TANK_YARD_M2 ? 'tank' : 'dockDoor'])
      reason =
        area >= TANK_YARD_M2
          ? `area≥${TANK_YARD_M2} → water tower + ground tank`
          : 'engine shed + bumpers'
    } else if (ctx.form === 'civic') {
      const { w } = siteDims(ctx)
      const picked = civicKindIndexFromSite({
        centrality: ctx.centrality,
        area,
        width: w,
        roadAccess: ctx.roadAccess,
        corner: ctx.corner,
        nearMain: ctx.nearMain,
        districtId: ctx.districtId,
      })
      const kind = picked.kind
      draft.civicKindIndex = kind
      const civicProp: PropKind[] =
        kind === 0
          ? ['portico', 'pediment', 'clockTower']
          : kind === 1
            ? ['pediment']
            : kind === 2
              ? ['cupola']
              : kind === 3
                ? ['none']
                : kind === 4
                  ? ['portico', 'pediment', 'dome']
                  : ['none']
      props = filterProps('civic', civicProp)
      reason = picked.reason
      push(
        trace,
        'CIVIC_KIND_FROM_SITE',
        `c ${ctx.centrality.toFixed(2)} area ${area.toFixed(0)} road ${ctx.roadAccess.toFixed(2)} corner ${ctx.corner ? 1 : 0} nearMain ${ctx.nearMain ? 1 : 0} district ${ctx.districtId}`,
        `kind ${kind}`,
        reason,
      )
    }
    draft.props = props
    push(
      trace,
      'PROPS_FROM_SITE',
      `form ${ctx.form}, stories ${stories}, area ${area.toFixed(0)}`,
      `props ${props.filter((p) => p !== 'none').join('+') || 'none'}`,
      reason,
    )
  },
}

const INSTANCE_SCALE_FROM_PLOT: TypologyRule = {
  name: 'INSTANCE_SCALE_FROM_PLOT',
  inputs: ['plotWidth', 'plotDepth', 'form'],
  output: 'scaleW/scaleD/scaleY/yawJitter',
  applies: () => true,
  apply(ctx, draft, trace) {
    const { w, d } = siteDims(ctx)
    const ref = REF_FOOTPRINT[ctx.form]
    const scaleW = Math.max(0.88, Math.min(1.12, w / ref.w))
    const scaleD = Math.max(0.88, Math.min(1.12, d / ref.d))
    const scaleY = Math.max(0.92, Math.min(1.08, Math.sqrt(scaleW * scaleD)))
    // Non-silhouette tie-break from rounded centroid.
    const yawJitter = (centroidHash01(ctx.plotId, w, d) * 2 - 1) * 0.04
    draft.scaleW = scaleW
    draft.scaleD = scaleD
    draft.scaleY = scaleY
    draft.yawJitter = yawJitter
    push(
      trace,
      'INSTANCE_SCALE_FROM_PLOT',
      `${w.toFixed(1)}×${d.toFixed(1)} vs ref ${ref.w}×${ref.d}`,
      `w ${scaleW.toFixed(3)} d ${scaleD.toFixed(3)}`,
      'continuous instance scale from plot / ref',
    )
  },
}

/**
 * Moisture from site — low flatness, low road access, deep/shaded lots,
 * dense/tall blocks (heightField), near parks/farm (district), industry yards.
 */
const MOISTURE_FROM_SITE: TypologyRule = {
  name: 'MOISTURE_FROM_SITE',
  inputs: [
    'flatness',
    'roadAccess',
    'plotDepth',
    'plotWidth',
    'landUse',
    'wear',
    'heightField',
    'districtId',
  ],
  output: 'moisture',
  applies: () => true,
  apply(ctx, draft, trace) {
    const { w, d } = siteDims(ctx)
    const lowFlat = 1 - clamp01(ctx.flatness)
    const lowAccess = 1 - clamp01(ctx.roadAccess)
    const deepShade = clamp01((d / Math.max(1, w) - 0.8) / 1.4)
    const denseBlock = clamp01(ctx.heightField) * 0.12
    // District bands 0–1 housing with parks nearby; 4–5 commerce; farm-ish low id noise.
    const nearGreen =
      ctx.districtId <= 1 ? 0.1 : ctx.landUse === 'park' || ctx.landUse === 'farm' ? 0.14 : 0
    const industryYard =
      ctx.landUse === 'industry' || ctx.landUse === 'yard' ? 0.12 : 0
    const wearPull = clamp01(ctx.wear / 3) * 0.15
    const moisture = clamp01(
      lowFlat * 0.32 +
        lowAccess * 0.24 +
        deepShade * 0.18 +
        denseBlock +
        nearGreen +
        industryYard +
        wearPull,
    )
    draft.moisture = moisture
    push(
      trace,
      'MOISTURE_FROM_SITE',
      `flat ${ctx.flatness.toFixed(2)} road ${ctx.roadAccess.toFixed(2)} depthRatio ${(d / w).toFixed(2)} hf ${ctx.heightField.toFixed(2)} dist ${ctx.districtId} land ${ctx.landUse}`,
      `moisture ${moisture.toFixed(3)}`,
      'low flatness + low access + shade/dense/green/industry → more moisture',
    )
  },
}

/**
 * Facade exposure vs fixed prevailing rain from SW.
 * Rain faces streak/erode faster; sheltered north faces grow biology faster.
 * Continuous 0–1 (high = rain-exposed). No seed/% rolls.
 */
const EXPOSURE: TypologyRule = {
  name: 'EXPOSURE',
  inputs: ['corner', 'plotWidth', 'plotDepth', 'roadAccess', 'nearMain'],
  output: 'exposure',
  applies: () => true,
  apply(ctx, draft, trace) {
    const { w, d } = siteDims(ctx)
    // Wider SW-facing frontage proxy: wider plots + open road + corner catch more rain.
    const openFront = clamp01(ctx.roadAccess) * 0.35 + (ctx.nearMain ? 0.15 : 0)
    const aspect = clamp01(w / Math.max(1, d))
    const cornerCatch = ctx.corner ? 0.18 : 0
    const exposure = clamp01(0.28 + openFront + aspect * 0.25 + cornerCatch)
    draft.exposure = exposure
    push(
      trace,
      'EXPOSURE',
      `prevailing SW · road ${ctx.roadAccess.toFixed(2)} aspect ${(w / d).toFixed(2)} corner ${ctx.corner} main ${ctx.nearMain}`,
      `exposure ${exposure.toFixed(3)}`,
      'rain-exposed faces streak faster; north/sheltered faces grow biology',
    )
  },
}

/**
 * Core lots stay maintained longer (later onset); outer + industry lose upkeep first.
 * Output: maintenanceLag years 0–12 (added to mechanism onset in lab traces).
 * City intro clock still hard-caps with STAGE_CAP_NEW / STAGE_CAP_SETTLED in timeline.ts.
 */
const MAINTENANCE_HISTORY: TypologyRule = {
  name: 'MAINTENANCE_HISTORY',
  inputs: ['centrality', 'landUse', 'roadAccess'],
  output: 'maintenanceLag',
  applies: () => true,
  apply(ctx, draft, trace) {
    const core = clamp01(ctx.centrality)
    const industry =
      ctx.landUse === 'industry' || ctx.landUse === 'yard' ? 1 : 0
    const housing = ctx.landUse === 'housing' ? 1 : 0
    // Industry / rim: lag ≈ 0. Core housing: up to ~12 years later onset.
    const lag = clamp01(core * 0.55 + housing * 0.35 - industry * 0.5) * 12
    draft.maintenanceLag = lag
    push(
      trace,
      'MAINTENANCE_HISTORY',
      `c ${ctx.centrality.toFixed(2)} land ${ctx.landUse} road ${ctx.roadAccess.toFixed(2)}`,
      `maintenanceLag ${lag.toFixed(1)}y`,
      'core/housing kept longer; industry/rim first; capped by STAGE_CAP_NEW/SETTLED',
    )
  },
}

/**
 * Neighbor blight proxy — outer / low-centrality lots age up to 20% faster.
 * Full live neighbor graph is open; site fields stand in deterministically.
 */
const NEIGHBOR_CONTAGION: TypologyRule = {
  name: 'NEIGHBOR_CONTAGION',
  inputs: ['centrality', 'landUse', 'districtNoise'],
  output: 'contagion',
  applies: () => true,
  apply(ctx, draft, trace) {
    const rim = 1 - clamp01(ctx.centrality)
    const industry =
      ctx.landUse === 'industry' || ctx.landUse === 'yard' ? 1 : 0
    const blightField = clamp01(ctx.districtNoise)
    // 1.0 … 1.2
    const contagion = 1 + Math.min(0.2, rim * 0.12 + industry * 0.06 + blightField * 0.04)
    draft.contagion = contagion
    push(
      trace,
      'NEIGHBOR_CONTAGION',
      `rim ${(rim).toFixed(2)} land ${ctx.landUse} districtNoise ${ctx.districtNoise.toFixed(2)}`,
      `contagion ×${contagion.toFixed(3)}`,
      'abandoned-neighbor proxy ages the lot up to 20% faster (deterministic)',
    )
  },
}

/** Family material + allowed-personality profile (lab tooltip / rule filter). */
export type FormWeatherProfile = {
  family: 'housing' | 'commerce' | 'industry' | 'civic'
  /** Part → material → failure modes for lab trace. */
  partTable: string
  allowed: readonly WeatheringPersonalityId[]
}

export function formWeatherProfile(form: GrammarFormId): FormWeatherProfile {
  switch (form) {
    case 'row':
    case 'walkup':
    case 'tenement':
      return {
        family: 'housing',
        partTable:
          'wall:brick→damp/spall/mortar · roof:slate|flat→moss/slip/pond · rail:iron→rust bleed · chimney:brick→soot/streak · trim:wood/paint→peel',
        allowed: [
          'damp-biological',
          'leaking-roof',
          'rust-dominant',
          'peeling-bleached',
          'structural',
          'clean-neglect',
        ],
      }
    case 'cornerShop':
    case 'mainBlock':
    case 'downtownBlock':
    case 'officeTower':
      return {
        family: 'commerce',
        partTable:
          'wall:blue render→peel/bleach/map-crack · awning:cloth→fade/droop/tear · shutter:metal→rust · ground:glazing→board-up · roof:membrane→pond/blister',
        allowed: [
          'peeling-bleached',
          'leaking-roof',
          'damp-biological',
          'structural',
          'clean-neglect',
        ],
      }
    case 'factory':
    case 'warehouse':
    case 'heavyPlant':
    case 'railYard':
      return {
        family: 'industry',
        partTable:
          'wall:brick|concrete→spall/damp · sheet:corrugated→rust gaps · steel:rails/tanks/stacks→rust bands/stain rings · base:plinth→ivy · roof:metal|sawtooth→rust/pond',
        allowed: [
          'rust-dominant',
          'structural',
          'leaking-roof',
          'damp-biological',
        ],
      }
    case 'civic':
    default:
      return {
        family: 'civic',
        partTable:
          'wall:stone→black biological soiling · dome/trim:copper→verdigris · cornice:stone→loss/spall · steps:stone→damp/wear · roof:slate|copper→moss/verd',
        allowed: [
          'stone-soiling',
          'damp-biological',
          'structural',
          'verdigris',
          'clean-neglect',
        ],
      }
  }
}

/**
 * Material failure by part — wall / roof / metal / glass each have their own
 * mode, scaled by moisture + wear. Thresholds only (no seed % N).
 * Trace documents the form's part→material→failure table.
 */
const MATERIAL_FAILURE_BY_PART: TypologyRule = {
  name: 'MATERIAL_FAILURE_BY_PART',
  inputs: ['form', 'wear', 'moisture', 'landUse', 'roof'],
  output: 'failureWall/Roof/Metal/Glass',
  applies: () => true,
  apply(ctx, draft, trace) {
    const moisture = draft.moisture ?? 0.35
    const exposure = draft.exposure ?? 0.45
    const lagY = draft.maintenanceLag ?? 0
    const contagion = draft.contagion ?? 1
    const wearN = clamp01(
      Math.max(0, ctx.wear / 3 - lagY / 60) * contagion,
    )
    const profile = formWeatherProfile(ctx.form)
    const industry = profile.family === 'industry' ? 1 : 0
    const housing = profile.family === 'housing' ? 1 : 0
    const commerce = profile.family === 'commerce' ? 1 : 0
    const civic = profile.family === 'civic' ? 1 : 0
    const wallBase =
      industry ? 0.55 : civic ? 0.38 : commerce ? 0.48 : 0.45
    const failureWall = clamp01(
      wallBase *
        (0.35 + 0.65 * moisture) *
        (0.25 + 0.75 * wearN) *
        (0.85 + 0.15 * exposure) *
        (1 - housing * 0.35),
    )
    const roofKind = draft.roof ?? 'flatCornice'
    const membrane =
      roofKind === 'flatCornice' || roofKind === 'sawtooth' ? 0.15 : 0
    const failureRoof = clamp01(
      (0.4 + membrane) * (0.3 + 0.7 * wearN) * (0.45 + 0.55 * moisture),
    )
    const failureMetal = clamp01(
      (0.25 + industry * 0.45 + civic * 0.2) *
        (0.2 + 0.8 * wearN) *
        (0.4 + 0.6 * moisture) *
        (0.8 + 0.2 * exposure),
    )
    const failureGlass = clamp01(
      (0.3 + 0.2 * industry + commerce * 0.15) *
        Math.max(0, wearN - 0.22) *
        (0.5 + 0.5 * moisture) *
        (0.75 + 0.25 * exposure),
    )
    draft.failureWall = failureWall
    draft.failureRoof = failureRoof
    draft.failureMetal = failureMetal
    draft.failureGlass = failureGlass
    push(
      trace,
      'MATERIAL_FAILURE_BY_PART',
      `form ${ctx.form} (${profile.family}) roof ${roofKind} moisture ${moisture.toFixed(2)} exposure ${exposure.toFixed(2)} lag ${lagY.toFixed(1)}y ×${contagion.toFixed(2)} wear ${ctx.wear.toFixed(2)}`,
      `wall ${failureWall.toFixed(2)} roof ${failureRoof.toFixed(2)} metal ${failureMetal.toFixed(2)} glass ${failureGlass.toFixed(2)} · ${profile.partTable}`,
      'part→material→failure table per form; modes scale by moisture/wear only',
    )
  },
}

/**
 * STRUCTURAL_FAILURE_FROM_SITE — weak points fail first on qualifying lots.
 * Industry/outer + structural/leaking-roof personalities lead; ~30–40% damaged;
 * each loses ≤~12% volume (shader bites + overlay debris). Partial only.
 */
const STRUCTURAL_FAILURE_FROM_SITE: TypologyRule = {
  name: 'STRUCTURAL_FAILURE_FROM_SITE',
  inputs: [
    'form',
    'wear',
    'centrality',
    'personality',
    'maintenanceLag',
    'contagion',
  ],
  output: 'structuralBite/DebrisAmt',
  applies: () => true,
  apply(ctx, draft, trace) {
    const profile = formWeatherProfile(ctx.form)
    const industry = profile.family === 'industry' ? 1 : 0
    const housing = profile.family === 'housing' ? 1 : 0
    // Outer lots ≈ low centrality (rim proxy — no separate rim field on RuleInputs).
    const rim = clamp01(1 - (ctx.centrality ?? 0.5))
    const lagY = draft.maintenanceLag ?? 0
    const contagion = draft.contagion ?? 1
    const wearN = clamp01(Math.max(0, ctx.wear / 3 - lagY / 80) * contagion)
    const pers = draft.weatheringPersonality ?? 'clean-neglect'
    const weakPers =
      pers === 'structural' || pers === 'leaking-roof' ? 1 : 0
    const structW = draft.personalityWeights?.structural ?? 0
    const leakW = draft.personalityWeights?.leak ?? 0
    const qualifyScore =
      0.28 +
      industry * 0.22 +
      rim * 0.18 +
      weakPers * 0.16 +
      (structW + leakW) * 0.12 +
      wearN * 0.25 -
      housing * 0.12 -
      (lagY > 8 ? 0.08 : 0)
    const h = plotHash01(ctx.plotId, 71)
    // ~30–40% of buildings when wear is mid-high.
    const damaged = h < clamp01(qualifyScore) * 0.95 && wearN > 0.28
    const biteCount = damaged
      ? 1 + (plotHash01(ctx.plotId, 73) > 0.55 ? 1 : 0) + (plotHash01(ctx.plotId, 79) > 0.78 ? 1 : 0)
      : 0
    const volumeLost = damaged
      ? Math.min(0.12, 0.04 + wearN * 0.06 + biteCount * 0.02)
      : 0
    draft.structuralDamaged = damaged ? 1 : 0
    draft.structuralBites = biteCount
    draft.structuralVolume = volumeLost
    push(
      trace,
      'STRUCTURAL_FAILURE_FROM_SITE',
      `form ${ctx.form} rim ${rim.toFixed(2)} pers ${pers} lag ${lagY.toFixed(1)}y ×${contagion.toFixed(2)} wear ${ctx.wear.toFixed(2)}`,
      damaged
        ? `damaged bites ${biteCount} vol≤${(volumeLost * 100).toFixed(0)}% · weak parapet/roof/corner first`
        : 'intact (not selected)',
      'industry/outer + structural/leak lead; ≤12% volume; debris at base',
    )
  },
}

/** Deterministic 0–1 from plot id (no Math.random, not used as % N decisions). */
function plotHash01(plotId: number, salt: number): number {
  let h = (plotId * 747796405 + salt * 2891336453) >>> 0
  h = Math.imul(h ^ (h >>> 16), 2246822519)
  h = Math.imul(h ^ (h >>> 13), 3266489917)
  h ^= h >>> 16
  return (h >>> 0) / 4294967295
}

type ScoreKey =
  | 'damp'
  | 'leak'
  | 'rust'
  | 'peel'
  | 'structural'
  | 'clean'
  | 'stone'
  | 'verd'

const SCORE_TO_ID: Record<ScoreKey, WeatheringPersonalityId> = {
  damp: 'damp-biological',
  leak: 'leaking-roof',
  rust: 'rust-dominant',
  peel: 'peeling-bleached',
  structural: 'structural',
  clean: 'clean-neglect',
  stone: 'stone-soiling',
  verd: 'verdigris',
}

/**
 * WEATHERING_PERSONALITY — dominant failure character from site conditions.
 * Allowed set is per form/family; id hash is only a continuous tie-breaker.
 * Blends top 2–3 so neighbors never read identical.
 */
const WEATHERING_PERSONALITY: TypologyRule = {
  name: 'WEATHERING_PERSONALITY',
  inputs: [
    'landUse',
    'centrality',
    'wear',
    'form',
    'moisture',
    'exposure',
    'plotId',
  ],
  output: 'weatheringPersonality',
  applies: () => true,
  apply(ctx, draft, trace) {
    const moisture = draft.moisture ?? 0.35
    const exposure = draft.exposure ?? 0.45
    const lagY = draft.maintenanceLag ?? 0
    const wearN = clamp01(ctx.wear / 3)
    const profile = formWeatherProfile(ctx.form)
    const industry = profile.family === 'industry' ? 1 : 0
    const housing = profile.family === 'housing' ? 1 : 0
    const commerce = profile.family === 'commerce' ? 1 : 0
    const civic = profile.family === 'civic' ? 1 : 0
    const core = clamp01(ctx.centrality)
    const roofKind = draft.roof ?? 'flatCornice'
    // Sawtooth sheds water better than dead-flat membrane — weaker leak prior.
    const flatRoof =
      roofKind === 'flatCornice' ? 1 : roofKind === 'sawtooth' ? 0.35 : 0
    const failureMetal = draft.failureMetal ?? 0
    const failureWall = draft.failureWall ?? 0
    const failureRoof = draft.failureRoof ?? 0
    const t0 = plotHash01(ctx.plotId, 41) * 0.08
    const t1 = plotHash01(ctx.plotId, 67) * 0.08
    const t2 = plotHash01(ctx.plotId, 89) * 0.08

    const scores: Record<ScoreKey, number> = {
      damp: clamp01(moisture * 0.85 + (1 - exposure) * 0.28 + (1 - core) * 0.08 + t0),
      leak: clamp01(
        flatRoof * 0.55 +
          failureRoof * 0.4 +
          (1 - lagY / 12) * 0.18 +
          moisture * 0.12 +
          (1 - core) * 0.1 +
          t1,
      ),
      // Industry rust leads on exposed metal; housing rails get a milder prior.
      rust: clamp01(
        industry * (0.55 + 0.35 * exposure + 0.25 * failureMetal) +
          housing * (0.38 + 0.25 * failureMetal) +
          failureMetal * 0.2 +
          t2,
      ),
      peel: clamp01(
        commerce * 0.78 +
          (ctx.form === 'mainBlock' || ctx.form === 'downtownBlock' ? 0.12 : 0) +
          wearN * 0.12 +
          t0,
      ),
      structural: clamp01(
        wearN * 0.55 +
          failureWall * 0.4 +
          (1 - lagY / 12) * 0.2 +
          (1 - core) * 0.2 +
          t1,
      ),
      clean: clamp01(
        core * 0.72 +
          housing * 0.14 +
          commerce * 0.14 +
          (1 - moisture) * 0.24 +
          lagY / 12 * 0.24 +
          t2,
      ),
      stone: clamp01(
        civic * (0.55 + moisture * 0.35 + (1 - exposure) * 0.2 + wearN * 0.15 + t0),
      ),
      verd: clamp01(
        civic * (0.55 + failureMetal * 0.3 + exposure * 0.25 + wearN * 0.18 + t1),
      ),
    }

    const allowed = new Set(profile.allowed)
    for (const k of Object.keys(scores) as ScoreKey[]) {
      if (!allowed.has(SCORE_TO_ID[k])) scores[k] = 0
    }

    const ranked = (Object.keys(scores) as ScoreKey[])
      .map((k) => ({ k, v: scores[k] }))
      .filter((x) => x.v > 0)
      .sort((a, b) => b.v - a.v || a.k.localeCompare(b.k))

    const top = (ranked.length ? ranked : [{ k: 'clean' as ScoreKey, v: 1 }]).slice(
      0,
      3,
    )
    const sumTop = top.reduce((s, x) => s + x.v, 0) || 1
    const weights = {
      damp: 0,
      leak: 0,
      rust: 0,
      peel: 0,
      structural: 0,
      clean: 0,
      stone: 0,
      verd: 0,
    }
    for (const x of top) weights[x.k] = x.v / sumTop

    const primaryId = SCORE_TO_ID[top[0]!.k]
    draft.weatheringPersonality = primaryId
    draft.personalityWeights = weights
    push(
      trace,
      'WEATHERING_PERSONALITY',
      `family ${profile.family} allowed ${profile.allowed.join(',')} · moisture ${moisture.toFixed(2)} exposure ${exposure.toFixed(2)} core ${core.toFixed(2)} wear ${wearN.toFixed(2)} roof ${roofKind}`,
      `${primaryId} · damp ${weights.damp.toFixed(2)} leak ${weights.leak.toFixed(2)} rust ${weights.rust.toFixed(2)} peel ${weights.peel.toFixed(2)} struct ${weights.structural.toFixed(2)} clean ${weights.clean.toFixed(2)} stone ${weights.stone.toFixed(2)} verd ${weights.verd.toFixed(2)}`,
      'site conditions pick within form-allowed set; id hash only breaks ties; blend top 2–3',
    )
  },
}

export const TYPOLOGY_RULES: readonly TypologyRule[] = [
  TONE_FROM_DISTRICT,
  MASSING,
  STORIES_FROM_SITE,
  PROPS_FROM_SITE,
  ROOF_FROM_SITE,
  FACADE_FROM_BAYS,
  TRIM_SET,
  INSTANCE_SCALE_FROM_PLOT,
  MOISTURE_FROM_SITE,
  EXPOSURE,
  MAINTENANCE_HISTORY,
  NEIGHBOR_CONTAGION,
  MATERIAL_FAILURE_BY_PART,
  WEATHERING_PERSONALITY,
  STRUCTURAL_FAILURE_FROM_SITE,
]

export function ruleInputsFromGrammar(
  plotId: number,
  form: GrammarFormId,
  ctx: GrammarContext = {},
): RuleInputs {
  const w = ctx.plotWidth ?? REF_FOOTPRINT[form].w
  const d = ctx.plotDepth ?? REF_FOOTPRINT[form].d
  const area = ctx.plotArea ?? w * d
  const districtNoise = ctx.districtNoise ?? ctx.districtField ?? 0.5
  const districtId =
    ctx.districtId ??
    Math.min(5, Math.max(0, Math.floor(clamp01(districtNoise) * 6)))
  return {
    plotId,
    form,
    centrality: ctx.centrality ?? 0.45,
    corner: !!ctx.corner,
    heightField: ctx.heightField ?? ctx.centrality ?? 0.45,
    preferIndustrialProps: !!ctx.preferIndustrialProps,
    plotWidth: w,
    plotDepth: d,
    plotArea: area,
    roadAccess: ctx.roadAccess ?? 0.5,
    roadClass: ctx.roadClass ?? 1,
    nearMain: !!ctx.nearMain,
    districtId,
    districtNoise,
    flatness: ctx.flatness ?? 0.7,
    landUse: ctx.landUse ?? 'unknown',
    stage: ctx.stage ?? 0,
    wear: ctx.wear ?? 0,
  }
}

export function evaluateTypologyRules(inputs: RuleInputs): RuleEvalResult {
  const trace: RuleTraceStep[] = []
  const draft: Partial<BuildingRecipe> = {
    form: inputs.form,
    civicKindIndex: 0,
  }
  for (const rule of TYPOLOGY_RULES) {
    if (!rule.applies(inputs.form)) continue
    rule.apply(inputs, draft, trace)
  }
  const recipe = draft as BuildingRecipe
  recipe.form = inputs.form
  recipe.massing = recipe.massing ?? 'block'
  recipe.storiesBand = recipe.storiesBand ?? 2
  recipe.roof = recipe.roof ?? 'flatCornice'
  recipe.facade = recipe.facade ?? {
    bays: 3,
    windowPattern: 'even',
    doorPattern: 'center',
  }
  recipe.trim = recipe.trim ?? 'corniceBand'
  recipe.props = recipe.props ?? ['none']
  recipe.toneIndex = recipe.toneIndex ?? 0
  recipe.civicKindIndex = recipe.civicKindIndex ?? 0
  recipe.scaleW = recipe.scaleW ?? 1
  recipe.scaleD = recipe.scaleD ?? 1
  recipe.scaleY = recipe.scaleY ?? 1
  recipe.yawJitter = recipe.yawJitter ?? 0
  recipe.moisture = recipe.moisture ?? 0.35
  recipe.exposure = recipe.exposure ?? 0.45
  recipe.maintenanceLag = recipe.maintenanceLag ?? 0
  recipe.contagion = recipe.contagion ?? 1
  recipe.failureWall = recipe.failureWall ?? 0
  recipe.failureRoof = recipe.failureRoof ?? 0
  recipe.failureMetal = recipe.failureMetal ?? 0
  recipe.failureGlass = recipe.failureGlass ?? 0
  recipe.structuralDamaged = recipe.structuralDamaged ?? 0
  recipe.structuralBites = recipe.structuralBites ?? 0
  recipe.structuralVolume = recipe.structuralVolume ?? 0
  recipe.weatheringPersonality = recipe.weatheringPersonality ?? 'clean-neglect'
  recipe.personalityWeights = recipe.personalityWeights ?? {
    damp: 0,
    leak: 0,
    rust: 0,
    peel: 0,
    structural: 0,
    clean: 1,
    stone: 0,
    verd: 0,
  }
  void FORM_PALETTE_REV
  return { recipe, trace }
}

export function formatRuleTrace(trace: RuleTraceStep[]): string {
  return trace.map((t) => `${t.output}: ${t.reason} → ${t.rule}`).join('\n')
}

export function formatRuleTraceCompact(trace: RuleTraceStep[]): string {
  return trace
    .filter((t) => t.rule !== 'INSTANCE_SCALE_FROM_PLOT' && t.rule !== 'TONE_FROM_DISTRICT')
    .map((t) => `${t.output} (${t.reason})`)
    .join('; ')
}

export function runDeterminismTest(opts?: {
  forms?: GrammarFormId[]
  plotIds?: number[]
}): { ok: boolean; compared: number; mismatches: string[] } {
  const forms: GrammarFormId[] = opts?.forms ?? [
    'row',
    'walkup',
    'tenement',
    'cornerShop',
    'mainBlock',
    'downtownBlock',
    'officeTower',
    'factory',
    'warehouse',
    'heavyPlant',
    'railYard',
    'civic',
  ]
  const plotIds = opts?.plotIds ?? [1, 7, 42, 100, 999, 12345]
  const mismatches: string[] = []
  let compared = 0
  for (const form of forms) {
    for (const plotId of plotIds) {
      const ctx: GrammarContext = {
        corner: plotId % 2 === 0,
        heightField: 0.35 + (plotId % 5) * 0.1,
        preferIndustrialProps: true,
        centrality: 0.2 + (plotId % 8) * 0.1,
        plotWidth: 8 + (plotId % 20),
        plotDepth: 12 + (plotId % 30),
        plotArea: (8 + (plotId % 20)) * (12 + (plotId % 30)),
        districtId: plotId % 6,
        districtNoise: (plotId % 10) / 10,
        flatness: 0.4 + (plotId % 5) * 0.1,
      }
      const a = evaluateTypologyRules(ruleInputsFromGrammar(plotId, form, ctx)).recipe
      const b = evaluateTypologyRules(ruleInputsFromGrammar(plotId, form, ctx)).recipe
      compared += 1
      if (JSON.stringify(a) !== JSON.stringify(b)) mismatches.push(`${form}@${plotId}`)
    }
  }
  return { ok: mismatches.length === 0, compared, mismatches }
}
