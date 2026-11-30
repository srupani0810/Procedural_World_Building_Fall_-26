/**
 * Table-driven typology rules — Stage 0 wraps the existing grammar choices
 * as named rules without changing the look. Later stages replace hash picks
 * with city-data functions. No Math.random. Deterministic.
 */

import { FORM_PALETTE_REV, pickFormToneIndex } from './formPalette.ts'
import type {
  BuildingRecipe,
  FacadeRhythm,
  GrammarContext,
  GrammarFormId,
  MassingKind,
  PropKind,
  RoofKind,
  TrimSet,
} from './typologyGrammar.ts'

/** Allowed props per form — hard constraints (owned here to avoid cycles). */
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
      return new Set(['none'])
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

/** Roof constraints: sawtooth only factory/warehouse; setback crown only office. */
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

/* ── Named constants (thresholds / bay widths) ─────────────────────────── */

/** Nominal bay width (m) — Stage 1+ will drive bays from frontage / this. */
export const BAY_WIDTH_M = 3.2
/** Story bands used by the Stage-0 grammar (unchanged look). */
export const STORY_BAND_ROW = 3
export const STORY_BAND_WALKUP_LO = 4
export const STORY_BAND_WALKUP_HI = 6
export const STORY_BAND_TENEMENT_LO = 4
export const STORY_BAND_TENEMENT_HI = 6
export const HEIGHT_FIELD_WALKUP_TALL = 0.55
export const HEIGHT_FIELD_TENEMENT_TALL = 0.5
export const INDUSTRY_STACK_BIAS = 0.72
export const INDUSTRY_STACK_FAIR = 0.5
export const INDUSTRY_TANK_BIAS = 0.7
export const INDUSTRY_TANK_FAIR = 0.5

/* ── Rule I/O types ────────────────────────────────────────────────────── */

export type RuleInputs = {
  plotId: number
  form: GrammarFormId
  /** Hash seed derived from plotId (stable). */
  seed: number
  centrality: number
  corner: boolean
  heightField: number
  preferIndustrialProps: boolean
  /** Optional city fields — Stage 1+; unused for Stage 0 look. */
  plotWidth?: number
  plotDepth?: number
  plotArea?: number
  roadAccess?: number
  roadClass?: number
  districtId?: number
  districtNoise?: number
  flatness?: number
  landUse?: string
  stage?: number
  wear?: number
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
  /** Output parameter name on the recipe / intermediate. */
  output: string
  /** Whether this rule applies to the form. */
  applies: (form: GrammarFormId) => boolean
  apply: (ctx: RuleInputs, draft: Partial<BuildingRecipe>, trace: RuleTraceStep[]) => void
}

/* ── Stable hash (same as grammar) ─────────────────────────────────────── */

function hash01(a: number, b = 0): number {
  let s = (a | 0) * 374761393 + (b | 0) * 668265263
  s = (s ^ (s >>> 13)) * 1274126177
  s = s ^ (s >>> 16)
  return ((s >>> 0) % 10000) / 10000
}

function pick2<T>(seed: number, a: T, b: T): T {
  return hash01(seed, 11) < 0.5 ? a : b
}

function pick3<T>(seed: number, a: T, b: T, c: T): T {
  const u = hash01(seed, 17)
  if (u < 1 / 3) return a
  if (u < 2 / 3) return b
  return c
}

function clampStories(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.round(n)))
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

function continuousFromSeed(seed: number): Pick<
  BuildingRecipe,
  'scaleW' | 'scaleD' | 'scaleY' | 'yawJitter'
> {
  return {
    scaleW: 0.92 + hash01(seed, 101) * 0.16,
    scaleD: 0.92 + hash01(seed, 103) * 0.16,
    scaleY: 0.94 + hash01(seed, 105) * 0.12,
    yawJitter: (hash01(seed, 107) * 2 - 1) * 0.04,
  }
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

/* ── Stage-0 rules (preserve existing look) ────────────────────────────── */

const TONE_RULE: TypologyRule = {
  name: 'TONE_FROM_SEED',
  inputs: ['seed'],
  output: 'toneIndex',
  applies: () => true,
  apply(ctx, draft, trace) {
    const toneIndex = pickFormToneIndex(ctx.seed + 3) as 0 | 1 | 2
    draft.toneIndex = toneIndex
    push(
      trace,
      'TONE_FROM_SEED',
      `seed ${ctx.seed}`,
      `tone ${toneIndex}`,
      'discrete wall tone from form palette (unchanged Stage 0)',
    )
  },
}

const STORIES_RULE: TypologyRule = {
  name: 'STORIES_BAND',
  inputs: ['form', 'heightField', 'seed'],
  output: 'storiesBand',
  applies: (f) => f !== 'civic',
  apply(ctx, draft, trace) {
    const { form, seed, heightField: hf } = ctx
    let storiesBand = STORY_BAND_ROW
    let reason = 'row fixed band'
    if (form === 'row') {
      storiesBand = STORY_BAND_ROW
      reason = `row → STORIES_BAND ${STORY_BAND_ROW}`
    } else if (form === 'walkup') {
      storiesBand = hf >= HEIGHT_FIELD_WALKUP_TALL ? STORY_BAND_WALKUP_HI : STORY_BAND_WALKUP_LO
      reason = `heightField ${hf.toFixed(2)} → ${
        hf >= HEIGHT_FIELD_WALKUP_TALL ? 'STORIES_WALKUP_HI' : 'STORIES_WALKUP_LO'
      }`
    } else if (form === 'tenement') {
      storiesBand =
        hf >= HEIGHT_FIELD_TENEMENT_TALL ? STORY_BAND_TENEMENT_HI : STORY_BAND_TENEMENT_LO
      reason = `heightField ${hf.toFixed(2)} → ${
        hf >= HEIGHT_FIELD_TENEMENT_TALL ? 'STORIES_TENEMENT_HI' : 'STORIES_TENEMENT_LO'
      }`
    } else if (form === 'cornerShop' || form === 'mainBlock' || form === 'downtownBlock') {
      const lo = form === 'cornerShop' ? 1 : form === 'mainBlock' ? 2 : 3
      const hi = form === 'cornerShop' ? 3 : form === 'mainBlock' ? 4 : 5
      storiesBand = clampStories(lo + Math.floor(hf * (hi - lo + 0.99)), lo, hi)
      reason = `commerce ${form}: heightField ${hf.toFixed(2)} → band ${storiesBand}`
    } else if (form === 'officeTower') {
      storiesBand = clampStories(6 + Math.floor(hf * 4), 6, 10)
      reason = `office: heightField ${hf.toFixed(2)} → band ${storiesBand}`
    } else if (form === 'factory') {
      storiesBand = 2
      reason = 'factory → 2'
    } else if (form === 'warehouse') {
      storiesBand = draft.massing === 'wing' ? 1 : 2
      reason = `warehouse massing ${draft.massing ?? 'block'} → ${storiesBand}`
    } else if (form === 'heavyPlant') {
      storiesBand = 3
      reason = 'heavyPlant → 3'
    } else if (form === 'railYard') {
      storiesBand = 1
      reason = 'railYard → 1'
    }
    void seed
    draft.storiesBand = storiesBand
    push(trace, 'STORIES_BAND', `form ${form}, hf ${hf.toFixed(2)}`, `stories ${storiesBand}`, reason)
  },
}

const MASSING_RULE: TypologyRule = {
  name: 'MASSING',
  inputs: ['form', 'corner', 'seed'],
  output: 'massing',
  applies: () => true,
  apply(ctx, draft, trace) {
    const { form, corner, seed } = ctx
    let massing: MassingKind = 'block'
    let reason = 'default block'
    if (form === 'walkup' || form === 'tenement') {
      massing = corner ? 'L' : 'block'
      reason = corner ? 'corner → L' : 'mid-block → block'
    } else if (form === 'officeTower') {
      massing = 'stepped'
      reason = 'office → stepped'
    } else if (form === 'warehouse') {
      massing = pick2(seed, 'block', 'wing') as MassingKind
      reason = `warehouse seed pick → ${massing}`
    } else if (form === 'railYard') {
      massing = 'wing'
      reason = 'railYard → wing'
    }
    draft.massing = massing
    push(trace, 'MASSING', `form ${form}, corner ${corner}`, `massing ${massing}`, reason)
  },
}

const ROOF_RULE: TypologyRule = {
  name: 'ROOF_TYPE',
  inputs: ['form', 'seed'],
  output: 'roof',
  applies: () => true,
  apply(ctx, draft, trace) {
    const { form, seed } = ctx
    const allow = allowedRoofs(form)
    let roof: RoofKind = 'flatCornice'
    let reason = 'default flatCornice'
    if (form === 'row') {
      roof = pick2(seed, 'flatCornice', 'gableFront') as RoofKind
      reason = `row seed pick → ${roof}`
    } else if (form === 'officeTower') {
      roof = pick3(seed, 'setbackCrown', 'flatCornice', 'hip') as RoofKind
      reason = `office seed pick → ${roof}`
    } else if (form === 'factory') {
      roof = pick2(seed, 'sawtooth', 'flatCornice') as RoofKind
      reason = `factory seed pick → ${roof}`
    } else if (form === 'warehouse') {
      roof = pick2(seed + 2, 'flatCornice', 'sawtooth') as RoofKind
      reason = `warehouse seed pick → ${roof}`
    }
    if (!allow.has(roof)) roof = [...allow][0] ?? 'flatCornice'
    draft.roof = roof
    push(trace, 'ROOF_TYPE', `form ${form}`, `roof ${roof}`, reason)
  },
}

const FACADE_RULE: TypologyRule = {
  name: 'FACADE_RHYTHM',
  inputs: ['form', 'seed'],
  output: 'facade',
  applies: () => true,
  apply(ctx, draft, trace) {
    const { form, seed } = ctx
    let facade: FacadeRhythm = {
      bays: 3,
      windowPattern: 'even',
      doorPattern: 'center',
    }
    let reason = 'default'
    if (form === 'row') {
      const entry = (draft.props?.[0] ?? 'stoop') as PropKind
      facade = {
        bays: pick3(seed + 2, 2, 3, 4),
        windowPattern: 'even',
        doorPattern: entry === 'porch' ? 'right' : 'left',
      }
      reason = `row bays from seed; door from entry ${entry}`
    } else if (form === 'walkup') {
      facade = { bays: 3, windowPattern: 'paired', doorPattern: 'center' }
      reason = 'walkup fixed rhythm'
    } else if (form === 'tenement') {
      facade = { bays: 4, windowPattern: 'grid', doorPattern: 'center' }
      reason = 'tenement grid'
    } else if (form === 'cornerShop' || form === 'mainBlock' || form === 'downtownBlock') {
      facade = {
        bays: form === 'downtownBlock' ? 4 : 3,
        windowPattern: 'grid',
        doorPattern: 'center',
      }
      reason = `${form} bays ${facade.bays}`
    } else if (form === 'officeTower') {
      facade = { bays: 4, windowPattern: 'grid', doorPattern: 'center' }
      reason = 'office grid'
    } else if (form === 'factory') {
      facade = { bays: 4, windowPattern: 'grid', doorPattern: 'center' }
      reason = 'factory grid'
    } else if (form === 'warehouse') {
      facade = { bays: 3, windowPattern: 'even', doorPattern: 'center' }
      reason = 'warehouse even'
    } else if (form === 'heavyPlant') {
      facade = { bays: 3, windowPattern: 'grid', doorPattern: 'center' }
      reason = 'heavyPlant grid'
    } else if (form === 'railYard') {
      facade = { bays: 2, windowPattern: 'even', doorPattern: 'center' }
      reason = 'railYard even'
    } else if (form === 'civic') {
      facade = { bays: 4, windowPattern: 'grid', doorPattern: 'center' }
      reason = 'civic grid'
    }
    draft.facade = facade
    push(
      trace,
      'FACADE_RHYTHM',
      `form ${form}`,
      `bays ${facade.bays} · ${facade.windowPattern} · door ${facade.doorPattern}`,
      reason,
    )
  },
}

const TRIM_RULE: TypologyRule = {
  name: 'TRIM_SET',
  inputs: ['form'],
  output: 'trim',
  applies: () => true,
  apply(ctx, draft, trace) {
    const { form } = ctx
    let trim: TrimSet = 'corniceBand'
    let reason = 'default corniceBand'
    if (form === 'walkup') {
      trim = 'floorBand'
      reason = 'walkup → floorBand'
    } else if (
      form === 'factory' ||
      form === 'warehouse' ||
      form === 'heavyPlant' ||
      form === 'railYard' ||
      form === 'civic'
    ) {
      trim = 'plinthBand'
      reason = `${form} → plinthBand`
    } else if (form === 'officeTower') {
      trim = 'piers'
      reason = 'office → piers'
    }
    draft.trim = trim
    push(trace, 'TRIM_SET', `form ${form}`, `trim ${trim}`, reason)
  },
}

const PROPS_RULE: TypologyRule = {
  name: 'PROPS',
  inputs: ['form', 'seed', 'preferIndustrialProps'],
  output: 'props',
  applies: () => true,
  apply(ctx, draft, trace) {
    const { form, seed, preferIndustrialProps: preferInd } = ctx
    let props: PropKind[] = ['none']
    let reason = 'none'
    if (form === 'row') {
      const entry = pick2(seed + 1, 'stoop', 'porch') as PropKind
      props = filterProps(form, [entry, 'chimney'])
      reason = `row entry ${entry} + chimney`
      // Stash entry for facade door (already applied earlier — re-run facade if needed)
      draft.props = props
    } else if (form === 'walkup') {
      const front = pick2(seed, 'bayWindow', 'fireEscape') as PropKind
      props = filterProps(form, [front, 'chimney'])
      reason = `walkup front ${front}`
    } else if (form === 'tenement') {
      const roofProp = pick2(seed, 'waterTank', 'rooftopBox') as PropKind
      props = filterProps(form, [roofProp, 'fireEscape'])
      reason = `tenement roofProp ${roofProp}`
    } else if (form === 'cornerShop' || form === 'mainBlock' || form === 'downtownBlock') {
      props = filterProps(form, ['awning', 'signboard'])
      reason = 'commerce awning + signboard'
    } else if (form === 'officeTower') {
      props = ['none']
      reason = 'office no props'
    } else if (form === 'factory') {
      const stackOn = preferInd
        ? hash01(seed, 9) < INDUSTRY_STACK_BIAS
        : hash01(seed, 9) < INDUSTRY_STACK_FAIR
      props = filterProps(form, [stackOn ? 'stack' : 'none', 'dockDoor'])
      reason = `factory stack ${stackOn} (bias ${preferInd})`
    } else if (form === 'warehouse') {
      props = filterProps(form, ['dockDoor', 'pipeLink'])
      reason = 'warehouse dock + pipe'
    } else if (form === 'heavyPlant') {
      const stacks = pick2(seed, 1, 2)
      const tankOn = preferInd
        ? hash01(seed, 13) < INDUSTRY_TANK_BIAS
        : hash01(seed, 13) < INDUSTRY_TANK_FAIR
      props = filterProps(form, [
        'stack',
        tankOn ? 'tank' : 'none',
        stacks === 2 ? 'pipeLink' : 'none',
      ])
      reason = `heavy stacks=${stacks} tank=${tankOn}`
    } else if (form === 'railYard') {
      const prop = pick2(seed, 'dockDoor', 'tank') as PropKind
      props = filterProps(form, [prop])
      reason = `railYard ${prop}`
    } else if (form === 'civic') {
      const civicKindIndex = seed % 6
      draft.civicKindIndex = civicKindIndex
      const civicProp: PropKind[] =
        civicKindIndex === 0
          ? ['portico', 'pediment', 'clockTower']
          : civicKindIndex === 1
            ? ['portico', 'pediment']
            : civicKindIndex === 2
              ? ['portico']
              : civicKindIndex === 3
                ? ['cupola']
                : civicKindIndex === 4
                  ? ['portico', 'dome']
                  : ['portico', 'pediment']
      props = filterProps('civic', civicProp)
      reason = `civic kind ${civicKindIndex}`
      push(
        trace,
        'CIVIC_KIND',
        `seed ${seed}`,
        `kind ${civicKindIndex}`,
        `seed % 6 → ${civicKindIndex}`,
      )
    }
    draft.props = props
    push(
      trace,
      'PROPS',
      `form ${form}`,
      `props ${props.filter((p) => p !== 'none').join('+') || 'none'}`,
      reason,
    )
  },
}

const SCALE_RULE: TypologyRule = {
  name: 'INSTANCE_SCALE',
  inputs: ['seed'],
  output: 'scaleW/scaleD/scaleY/yawJitter',
  applies: () => true,
  apply(ctx, draft, trace) {
    const cont = continuousFromSeed(ctx.seed)
    Object.assign(draft, cont)
    push(
      trace,
      'INSTANCE_SCALE',
      `seed ${ctx.seed}`,
      `w ${cont.scaleW.toFixed(3)} d ${cont.scaleD.toFixed(3)} y ${cont.scaleY.toFixed(3)}`,
      'continuous instance scale (not in archetype key)',
    )
  },
}

/**
 * Ordered rule table. Stage 0 order matches previous sampleRecipe behavior
 * closely; PROPS runs before FACADE for row door Pattern from entry.
 */
export const TYPOLOGY_RULES: readonly TypologyRule[] = [
  TONE_RULE,
  MASSING_RULE,
  PROPS_RULE,
  ROOF_RULE,
  FACADE_RULE,
  TRIM_RULE,
  STORIES_RULE,
  SCALE_RULE,
]

export function ruleInputsFromGrammar(
  plotId: number,
  form: GrammarFormId,
  ctx: GrammarContext = {},
): RuleInputs {
  const seed = (plotId * 2654435761) >>> 0
  return {
    plotId,
    form,
    seed,
    centrality: ctx.centrality ?? 0.45,
    corner: !!ctx.corner,
    heightField: ctx.heightField ?? 0.45,
    preferIndustrialProps: !!ctx.preferIndustrialProps,
  }
}

/** Evaluate all applicable rules → recipe + trace. */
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
  // Civic stories after kind
  if (inputs.form === 'civic') {
    const k = draft.civicKindIndex ?? 0
    draft.storiesBand = 2 + (k % 2)
    push(
      trace,
      'STORIES_BAND',
      `civic kind ${k}`,
      `stories ${draft.storiesBand}`,
      `2 + (kind % 2)`,
    )
  }
  const recipe = draft as BuildingRecipe
  // Ensure required fields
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
  void FORM_PALETTE_REV
  return { recipe, trace }
}

/** Human-readable multi-line rule trace. */
export function formatRuleTrace(trace: RuleTraceStep[]): string {
  return trace.map((t) => `${t.output}: ${t.reason} → ${t.rule}`).join('\n')
}

/** Compact one-liner for lab / tooltip. */
export function formatRuleTraceCompact(trace: RuleTraceStep[]): string {
  return trace
    .filter((t) => t.rule !== 'INSTANCE_SCALE' && t.rule !== 'TONE_FROM_SEED')
    .map((t) => `${t.output} (${t.reason})`)
    .join('; ')
}

/**
 * Determinism test: same inputs → identical recipes twice.
 * Returns mismatches (empty = pass).
 */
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
      }
      const a = evaluateTypologyRules(ruleInputsFromGrammar(plotId, form, ctx)).recipe
      const b = evaluateTypologyRules(ruleInputsFromGrammar(plotId, form, ctx)).recipe
      compared += 1
      const ka = JSON.stringify(a)
      const kb = JSON.stringify(b)
      if (ka !== kb) mismatches.push(`${form}@${plotId}`)
    }
  }
  return { ok: mismatches.length === 0, compared, mismatches }
}
