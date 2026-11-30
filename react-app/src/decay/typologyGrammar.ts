/**
 * Seeded typology grammar — samples a discrete recipe per building, snaps to an
 * archetype key (≤120 citywide), and leaves continuous variety to instance scale.
 * Deterministic. No Math.random. No new vertex attributes.
 */

import { FORM_PALETTE_REV, pickFormToneIndex } from './formPalette.ts'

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
}

/** Per-form archetype budget (sum ≤ 120). */
export const ARCHETYPE_BUDGET: Record<GrammarFormId, number> = {
  row: 12,
  walkup: 12,
  tenement: 12,
  cornerShop: 9,
  mainBlock: 9,
  downtownBlock: 9,
  officeTower: 9,
  factory: 12,
  warehouse: 6,
  heavyPlant: 12,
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
    { name: 'floors', values: ['1', '2', '3'] },
  ],
  mainBlock: [
    { name: 'tone', values: ['0', '1', '2'] },
    { name: 'floors', values: ['2', '3', '4'] },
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
    { name: 'massing', values: ['block', 'wing'] },
  ],
  heavyPlant: [
    { name: 'tone', values: ['0', '1', '2'] },
    { name: 'stacks', values: ['1', '2'] },
    { name: 'tank', values: ['0', '1'] },
  ],
  railYard: [
    { name: 'tone', values: ['0', '1', '2'] },
    { name: 'prop', values: ['dockDoor', 'tank'] },
  ],
  civic: [{ name: 'kind', values: ['0', '1', '2', '3', '4', '5'] }],
}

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

/** Allowed props per form — hard constraints. */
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

/**
 * Sample a recipe for one building. Discrete axes feed the archetype key;
 * scale/yaw stay continuous and out of the key.
 */
export function sampleRecipe(
  plotId: number,
  form: GrammarFormId,
  ctx: GrammarContext = {},
): BuildingRecipe {
  const seed = (plotId * 2654435761) >>> 0
  const toneIndex = pickFormToneIndex(seed + 3) as 0 | 1 | 2
  const cont = continuousFromSeed(seed)
  const corner = !!ctx.corner
  const hf = ctx.heightField ?? 0.45
  const preferInd = !!ctx.preferIndustrialProps

  const base = {
    form,
    toneIndex,
    civicKindIndex: 0,
    ...cont,
  }

  if (form === 'row') {
    const roof = pick2(seed, 'flatCornice', 'gableFront') as RoofKind
    const entry = pick2(seed + 1, 'stoop', 'porch') as PropKind
    return {
      ...base,
      massing: 'block',
      storiesBand: 3,
      roof,
      facade: {
        bays: pick3(seed + 2, 2, 3, 4),
        windowPattern: 'even',
        doorPattern: entry === 'porch' ? 'right' : 'left',
      },
      trim: 'corniceBand',
      props: filterProps(form, [entry, 'chimney']),
    }
  }

  if (form === 'walkup') {
    const storiesBand = hf >= 0.55 ? 6 : 4
    const front = pick2(seed, 'bayWindow', 'fireEscape') as PropKind
    return {
      ...base,
      massing: corner ? 'L' : 'block',
      storiesBand,
      roof: 'flatCornice',
      facade: {
        bays: 3,
        windowPattern: 'paired',
        doorPattern: 'center',
      },
      trim: 'floorBand',
      props: filterProps(form, [front, 'chimney']),
    }
  }

  if (form === 'tenement') {
    const storiesBand = hf >= 0.5 ? 6 : 4
    const roofProp = pick2(seed, 'waterTank', 'rooftopBox') as PropKind
    return {
      ...base,
      massing: corner ? 'L' : 'block',
      storiesBand,
      roof: 'flatCornice',
      facade: {
        bays: 4,
        windowPattern: 'grid',
        doorPattern: 'center',
      },
      trim: 'corniceBand',
      props: filterProps(form, [roofProp, 'fireEscape']),
    }
  }

  if (form === 'cornerShop' || form === 'mainBlock' || form === 'downtownBlock') {
    const lo = form === 'cornerShop' ? 1 : form === 'mainBlock' ? 2 : 3
    const hi = form === 'cornerShop' ? 3 : form === 'mainBlock' ? 4 : 5
    const storiesBand = clampStories(lo + Math.floor(hf * (hi - lo + 0.99)), lo, hi)
    return {
      ...base,
      massing: 'block',
      storiesBand,
      roof: 'flatCornice',
      facade: {
        bays: form === 'downtownBlock' ? 4 : 3,
        windowPattern: 'grid',
        doorPattern: 'center',
      },
      trim: 'corniceBand',
      props: filterProps(form, ['awning', 'signboard']),
    }
  }

  if (form === 'officeTower') {
    const roof = pick3(seed, 'setbackCrown', 'flatCornice', 'hip') as RoofKind
    return {
      ...base,
      massing: 'stepped',
      storiesBand: clampStories(6 + Math.floor(hf * 4), 6, 10),
      roof,
      facade: { bays: 4, windowPattern: 'grid', doorPattern: 'center' },
      trim: 'piers',
      props: ['none'],
    }
  }

  if (form === 'factory') {
    const roof = pick2(seed, 'sawtooth', 'flatCornice') as RoofKind
    // Bias stack on when preferIndustrialProps (city mix ≥60%).
    const stackOn = preferInd ? hash01(seed, 9) < 0.72 : hash01(seed, 9) < 0.5
    return {
      ...base,
      massing: 'block',
      storiesBand: 2,
      roof,
      facade: { bays: 4, windowPattern: 'grid', doorPattern: 'center' },
      trim: 'plinthBand',
      props: filterProps(form, [stackOn ? 'stack' : 'none', 'dockDoor']),
    }
  }

  if (form === 'warehouse') {
    const massing = pick2(seed, 'block', 'wing') as MassingKind
    const roof = pick2(seed + 2, 'flatCornice', 'sawtooth') as RoofKind
    return {
      ...base,
      massing,
      storiesBand: massing === 'wing' ? 1 : 2,
      roof,
      facade: { bays: 3, windowPattern: 'even', doorPattern: 'center' },
      trim: 'plinthBand',
      props: filterProps(form, ['dockDoor', 'pipeLink']),
    }
  }

  if (form === 'heavyPlant') {
    const stacks = pick2(seed, 1, 2)
    const tankOn = preferInd ? hash01(seed, 13) < 0.7 : hash01(seed, 13) < 0.5
    return {
      ...base,
      massing: 'block',
      storiesBand: 3,
      roof: 'flatCornice',
      facade: { bays: 3, windowPattern: 'grid', doorPattern: 'center' },
      trim: 'plinthBand',
      props: filterProps(form, [
        'stack',
        tankOn ? 'tank' : 'none',
        stacks === 2 ? 'pipeLink' : 'none',
      ]),
    }
  }

  if (form === 'railYard') {
    const prop = pick2(seed, 'dockDoor', 'tank') as PropKind
    return {
      ...base,
      massing: 'wing',
      storiesBand: 1,
      roof: 'flatCornice',
      facade: { bays: 2, windowPattern: 'even', doorPattern: 'center' },
      trim: 'plinthBand',
      props: filterProps(form, [prop]),
    }
  }

  // civic
  const civicKindIndex = seed % 6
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
  return {
    ...base,
    massing: 'block',
    storiesBand: 2 + (civicKindIndex % 2),
    roof: 'flatCornice',
    facade: { bays: 4, windowPattern: 'grid', doorPattern: 'center' },
    trim: 'plinthBand',
    props: filterProps('civic', civicProp),
    civicKindIndex,
  }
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
    `massing ${r.massing}`,
    `roof ${r.roof}`,
    `bays ${r.facade.bays}`,
    `trim ${r.trim}`,
    `props ${props}`,
  ].join(' · ')
}
