/**
 * Seeded typology grammar — samples a discrete recipe per building, snaps to an
 * archetype key (≤120 citywide), and leaves continuous variety to instance scale.
 * Deterministic. No Math.random. No new vertex attributes.
 */

import { FORM_PALETTE_REV } from './formPalette.ts'
import {
  allowedProps as rulesAllowedProps,
  allowedRoofs as rulesAllowedRoofs,
  evaluateTypologyRules,
  formatRuleTraceCompact,
  ruleInputsFromGrammar,
  type RuleTraceStep,
} from './typologyRules.ts'

/** Building form ids the grammar knows. */
export type GrammarFormId =
  | 'row'
  | 'walkup'
  | 'tenement'
  | 'cornerShop'
  | 'mainBlock'
  | 'downtownBlock'
  | 'officeTower'
  | 'factory'
  | 'warehouse'
  | 'heavyPlant'
  | 'railYard'
  | 'civic'

export type MassingKind = 'block' | 'L' | 'stepped' | 'wing'
export type RoofKind =
  | 'flatCornice'
  | 'gableFront'
  | 'sawtooth'
  | 'hip'
  | 'setbackCrown'
export type FacadeRhythm = {
  bays: 2 | 3 | 4
  windowPattern: 'even' | 'paired' | 'grid'
  doorPattern: 'left' | 'right' | 'center'
}
export type TrimSet = 'corniceBand' | 'plinthBand' | 'floorBand' | 'piers'
export type PropKind =
  | 'chimney'
  | 'stoop'
  | 'porch'
  | 'bayWindow'
  | 'fireEscape'
  | 'waterTank'
  | 'rooftopBox'
  | 'awning'
  | 'signboard'
  | 'stack'
  | 'tank'
  | 'dockDoor'
  | 'pipeLink'
  | 'gantry'
  | 'portico'
  | 'pediment'
  | 'cupola'
  | 'clockTower'
  | 'dome'
  | 'none'

export type BuildingRecipe = {
  form: GrammarFormId
  /** Discrete massing choice (keyed). */
  massing: MassingKind
  /** Quantized story band used for archetype key (not live height). */
  storiesBand: number
  roof: RoofKind
  facade: FacadeRhythm
  trim: TrimSet
  /** Up to 3 props; constrained by form. */
  props: PropKind[]
  /** 0|1|2 discrete wall tone. */
  toneIndex: 0 | 1 | 2
  /** Civic kind index 0–5 when form === civic. */
  civicKindIndex: number
  /**
   * Continuous (NOT in archetype key) — applied as instance scale / yaw.
   * width/depth are multipliers around 1; yawJitter in radians (±small).
   */
  scaleW: number
  scaleD: number
  scaleY: number
  yawJitter: number
  /**
   * Continuous weathering fields (NOT in archetype key).
   * Moisture 0–1 from site; failure modes by part for shader/geo.
   */
  moisture: number
  /** 0–1 rain-exposure vs fixed SW prevailing rain (lab / traces). */
  exposure: number
  /** Years of delayed onset for maintained core lots (0 = outer / industry first). */
  maintenanceLag: number
  /** 1–1.2 neighbor-blight age multiplier (deterministic site proxy). */
  contagion: number
  failureWall: number
  failureRoof: number
  failureMetal: number
  failureGlass: number
  /** 1 = STRUCTURAL_FAILURE_FROM_SITE selected this lot for partial bites. */
  structuralDamaged: number
  /** Bite count 0–3 (shader + debris). */
  structuralBites: number
  /** Volume lost fraction ≤ ~0.12. */
  structuralVolume: number
  /**
   * Dominant weathering personality (NOT in archetype key).
   * From WEATHERING_PERSONALITY — site conditions + id-hash tie-break.
   */
  weatheringPersonality: WeatheringPersonalityId
  /** Normalized blend weights for the six personalities (sum ≈ 1). */
  personalityWeights: PersonalityWeights
}

export type WeatheringPersonalityId =
  | 'damp-biological'
  | 'leaking-roof'
  | 'rust-dominant'
  | 'peeling-bleached'
  | 'structural'
  | 'clean-neglect'
  | 'stone-soiling'
  | 'verdigris'

export type PersonalityWeights = {
  damp: number
  leak: number
  rust: number
  peel: number
  structural: number
  clean: number
  stone: number
  verd: number
}

export type GrammarContext = {
  /** 0–1 centrality (downtown core high). */
  centrality?: number
  /** Plot is a street corner. */
  corner?: boolean
  /** Soft height field 0–1. */
  heightField?: number
  /** Prefer stacks/tanks for industry mix targets. */
  preferIndustrialProps?: boolean
  plotWidth?: number
  plotDepth?: number
  plotArea?: number
  roadAccess?: number
  roadClass?: number
  /** On / beside a main street. */
  nearMain?: boolean
  districtId?: number
  /** 0–1 district field / noise sample. */
  districtField?: number
  districtNoise?: number
  flatness?: number
  landUse?: string
  stage?: number
  wear?: number
}

/** Per-form archetype budget (sum ≤ 120). */
export const ARCHETYPE_BUDGET: Record<GrammarFormId, number> = {
  row: 12,
  walkup: 12,
  tenement: 12,
  cornerShop: 12,
  mainBlock: 12,
  downtownBlock: 9,
  officeTower: 9,
  factory: 12,
  /** Stage 4: restored massing (shed/tall) — industry needs dock variety at mid. */
  warehouse: 6,
  heavyPlant: 12,
  /** Stage 4: restored prop (shed/tank) — water tower / engine shed read. */
  railYard: 6,
  civic: 6,
}

/** Axes that participate in the archetype key (per form). Continuous scale excluded. */
export const GRAMMAR_AXES: Record<
  GrammarFormId,
  { name: string; values: string[] }[]
> = {
  row: [
    { name: 'tone', values: ['0', '1', '2'] },
    { name: 'roof', values: ['flatCornice', 'gableFront'] },
    { name: 'entry', values: ['stoop', 'porch'] },
  ],
  walkup: [
    { name: 'tone', values: ['0', '1', '2'] },
    { name: 'stories', values: ['4', '6'] },
    { name: 'front', values: ['bayWindow', 'fireEscape'] },
  ],
  tenement: [
    { name: 'tone', values: ['0', '1', '2'] },
    { name: 'stories', values: ['4', '6'] },
    { name: 'roofProp', values: ['waterTank', 'rooftopBox'] },
  ],
  cornerShop: [
    { name: 'tone', values: ['0', '1', '2'] },
    { name: 'floors', values: ['1', '2'] },
    { name: 'awning', values: ['rust', 'teal'] },
  ],
  mainBlock: [
    { name: 'tone', values: ['0', '1', '2'] },
    { name: 'floors', values: ['2', '4'] },
    { name: 'awning', values: ['rust', 'teal'] },
  ],
  downtownBlock: [
    { name: 'tone', values: ['0', '1', '2'] },
    { name: 'floors', values: ['3', '4', '5'] },
  ],
  officeTower: [
    { name: 'tone', values: ['0', '1', '2'] },
    { name: 'crown', values: ['setbackCrown', 'flatCornice', 'hip'] },
  ],
  factory: [
    { name: 'tone', values: ['0', '1', '2'] },
    { name: 'roof', values: ['sawtooth', 'flatCornice'] },
    { name: 'stack', values: ['0', '1'] },
  ],
  warehouse: [
    { name: 'tone', values: ['0', '1', '2'] },
    { name: 'massing', values: ['shed', 'tall'] },
  ],
  heavyPlant: [
    { name: 'tone', values: ['0', '1', '2'] },
    { name: 'stacks', values: ['1', '2'] },
    { name: 'tank', values: ['0', '1'] },
  ],
  railYard: [
    { name: 'tone', values: ['0', '1', '2'] },
    { name: 'prop', values: ['shed', 'tank'] },
  ],
  civic: [{ name: 'kind', values: ['0', '1', '2', '3', '4', '5'] }],
}

/** Allowed props per form — re-export from rules table. */
export function allowedProps(form: GrammarFormId): ReadonlySet<PropKind> {
  return rulesAllowedProps(form)
}

/** Roof constraints — re-export from rules table. */
export function allowedRoofs(form: GrammarFormId): ReadonlySet<RoofKind> {
  return rulesAllowedRoofs(form)
}

/**
 * Sample a recipe for one building via typologyRules (Stage 0: same look).
 * Discrete axes feed the archetype key; scale/yaw stay continuous.
 */
export function sampleRecipe(
  plotId: number,
  form: GrammarFormId,
  ctx: GrammarContext = {},
): BuildingRecipe {
  return evaluateTypologyRules(ruleInputsFromGrammar(plotId, form, ctx)).recipe
}

/** Recipe + rule trace (lab / tooltip). */
export function sampleRecipeWithTrace(
  plotId: number,
  form: GrammarFormId,
  ctx: GrammarContext = {},
) {
  return evaluateTypologyRules(ruleInputsFromGrammar(plotId, form, ctx))
}

/** Discrete archetype key — continuous scale/yaw omitted. */
export function recipeArchetypeKey(r: BuildingRecipe): string {
  const propsKey = r.props
    .filter((p) => p !== 'none')
    .slice(0, 3)
    .join('+')
  const parts = [
    FORM_PALETTE_REV,
    'g1',
    r.form,
    `m${r.massing[0]}`,
    `s${r.storiesBand}`,
    `r${r.roof.slice(0, 3)}`,
    `b${r.facade.bays}`,
    `t${r.toneIndex}`,
    `tr${r.trim.slice(0, 3)}`,
    `p${propsKey || '0'}`,
  ]
  if (r.form === 'civic') parts.push(`c${r.civicKindIndex}`)
  return parts.join('|')
}

/** Count discrete keys for one form from GRAMMAR_AXES (product of axis sizes). */
export function archetypeCountForForm(form: GrammarFormId): number {
  const axes = GRAMMAR_AXES[form]
  let n = 1
  for (const a of axes) n *= a.values.length
  return n
}

/** Full budget table — verify sum ≤ 120. */
export function archetypeBudgetTable(): {
  form: GrammarFormId
  axes: string
  count: number
  budget: number
}[] {
  return (Object.keys(ARCHETYPE_BUDGET) as GrammarFormId[]).map((form) => {
    const count = archetypeCountForForm(form)
    return {
      form,
      axes: GRAMMAR_AXES[form].map((a) => `${a.name}(${a.values.length})`).join(' × '),
      count,
      budget: ARCHETYPE_BUDGET[form],
    }
  })
}

export function totalArchetypeBudget(): number {
  return (Object.keys(ARCHETYPE_BUDGET) as GrammarFormId[]).reduce(
    (s, f) => s + ARCHETYPE_BUDGET[f],
    0,
  )
}

/** Human-readable recipe line for the Typology lab. */
export function formatRecipeLabel(r: BuildingRecipe): string {
  const props = r.props.filter((p) => p !== 'none').join(', ') || 'none'
  return [
    `personality ${r.weatheringPersonality ?? 'clean-neglect'}`,
    `massing ${r.massing}`,
    `roof ${r.roof}`,
    `bays ${r.facade.bays}`,
    `trim ${r.trim}`,
    `props ${props}`,
  ].join(' · ')
}

/** Compact rule-trace line for lab selection. */
export function formatTraceLabel(trace: RuleTraceStep[]): string {
  return formatRuleTraceCompact(trace)
}
