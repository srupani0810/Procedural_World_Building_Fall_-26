/**
 * Per-form Before wall / trim / roof / extras.
 * New-stage (wear 0) hexes sampled from the warm industrial illustration.
 * Walls: 3 tones, seeded pick 50/30/20. Geometry uses exact tone hexes (no ±jitter)
 * so LOD archetype keys stay finite. Shadows are deep same-hue — never gray/black.
 */

export type FormId =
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

export type FormPalette = {
  id: FormId
  /** Primary lit / shadow (pixel targets). */
  lit: string
  shadow: string
  /** Exactly 3 wall tones; index 0 = primary (≈50%), 1 ≈30%, 2 ≈20%. */
  wallTones: readonly [string, string, string]
  trim: string
  roof: string
  extras: Record<string, string>
}

/** Bump with bake when form wall hexes / archetype key policy change. */
export const FORM_PALETTE_REV = 'n5-h5c'

/** Illustration-refined New-stage hexes (lit / shadow). */
export const NEW = {
  brickLit: '#C4513F',
  brickSh: '#8A2F2A',
  /** Stage 4 industry brick — darker/redder than housing. */
  facLit: '#A8453A',
  facSh: '#6E2A2A',
  facMid: '#8A3430',
  ochreLit: '#E6AA54',
  ochreSh: '#AE7B3C',
  /** Stage 5 civic stone. */
  stoneLit: '#D9C4B0',
  stoneSh: '#9A8478',
  stoneMid: '#C4B09C',
  civicLav: '#6F6296',
  greenLit: '#9EAC92',
  /** Same-hue deep green — S≥24% for gated shadow (illustration ~#5E7260). */
  greenSh: '#3E6A4E',
  trim: '#EBD8B4',
  trimSh: '#A8906A',
  roof: '#4A5E68',
  roofRust: '#A8453A',
  roofOchre: '#B07A3A',
  roofSh: '#2E3E48',
  /** Civic-only light roof (other forms stay muted). */
  roofCivic: '#E8DFD0',
  awningTeal: '#3F8F8A',
  awningRed: '#C54C40',
  /** Stage 3 commerce dusty-blue family (lighter than teal roads). */
  comLit: '#7FA3B8',
  comMid: '#6A8DA3',
  comShade: '#4F7388',
  comDeep: '#35526A',
  comPale: '#A9C1CC',
  comTrim: '#EBD9B4',
  comRoof: '#2E3E48',
  tankY: '#E0A52A',
  tankRust: '#C9622E',
  stackBand: '#EBD9B4',
  glassLit: '#F1CF8B',
  glass: '#7FA3B0',
  glassSh: '#4A6670',
  road: '#4A6670',
  roadSh: '#34505C',
  ground: '#B8B1B6',
  groundSh: '#837C88',
  smoke: '#E8DDC0',
  smokeSh: '#B8A888',
  park: '#7FA070',
  parkDeep: '#4A6A4A',
  grain: '#D6B26A',
} as const

export const FORM_PALETTES: Record<FormId, FormPalette> = {
  row: {
    id: 'row',
    lit: NEW.brickLit,
    shadow: NEW.brickSh,
    // Stage 2b: muted slate roof (not near-black) + cream trim contrast.
    wallTones: ['#C24532', '#A83228', '#8A2420'],
    trim: '#F4E4C0',
    roof: '#5A6E78',
    extras: { door: '#6E1E28' },
  },
  walkup: {
    id: 'walkup',
    lit: NEW.ochreLit,
    shadow: NEW.ochreSh,
    wallTones: ['#E8A040', '#D08830', '#B87028'],
    trim: '#F6E8CE',
    roof: '#A85840',
    extras: { tank: NEW.tankRust, fireEscape: '#6E292A' },
  },
  tenement: {
    id: 'tenement',
    lit: NEW.stoneLit,
    shadow: NEW.stoneSh,
    wallTones: ['#C8B098', '#A89078', '#8A7460'],
    trim: '#F0DCC0',
    roof: '#B88848',
    extras: { chimney: NEW.facSh },
  },
  cornerShop: {
    id: 'cornerShop',
    lit: NEW.comLit,
    shadow: NEW.comShade,
    // Dusty blue: lit / mid / shade — lighter than teal roads.
    wallTones: [NEW.comLit, NEW.comMid, NEW.comShade],
    trim: NEW.comTrim,
    roof: NEW.comRoof,
    extras: { awning: NEW.roofRust, awningAlt: NEW.awningTeal, glass: NEW.glassLit, accent: NEW.roofRust },
  },
  mainBlock: {
    id: 'mainBlock',
    lit: NEW.comLit,
    shadow: NEW.comShade,
    wallTones: [NEW.comLit, NEW.comMid, NEW.comShade],
    trim: NEW.comTrim,
    roof: NEW.comRoof,
    extras: { awning: NEW.awningTeal, awningAlt: NEW.roofRust, glass: NEW.glassLit, accent: NEW.roofRust },
  },
  downtownBlock: {
    id: 'downtownBlock',
    lit: NEW.comPale,
    shadow: NEW.comShade,
    // Pale blue-grey primary for downtown plates.
    wallTones: [NEW.comPale, NEW.comLit, NEW.comMid],
    trim: NEW.comTrim,
    roof: NEW.comRoof,
    extras: { pier: NEW.comTrim, glass: NEW.glassLit, accent: NEW.roofRust },
  },
  officeTower: {
    id: 'officeTower',
    lit: NEW.comPale,
    shadow: NEW.comDeep,
    wallTones: [NEW.comPale, NEW.comLit, NEW.comShade],
    trim: NEW.comTrim,
    roof: NEW.comRoof,
    extras: { pier: NEW.comTrim, crown: NEW.comRoof, glass: NEW.glassLit, accent: NEW.roofRust },
  },
  factory: {
    id: 'factory',
    lit: NEW.facLit,
    shadow: NEW.facSh,
    // Lit / mid / deep — darker redder brick than housing.
    wallTones: [NEW.facLit, NEW.facMid, NEW.facSh],
    trim: '#EBD9B4',
    roof: NEW.roof,
    extras: {
      stackLit: NEW.facLit,
      stackSh: NEW.facSh,
      stackBand: NEW.stackBand,
      roofDeep: NEW.roofSh,
      smoke: NEW.smoke,
    },
  },
  warehouse: {
    id: 'warehouse',
    lit: NEW.facLit,
    shadow: NEW.facSh,
    wallTones: [NEW.facMid, NEW.facLit, NEW.facSh],
    trim: '#EBD9B4',
    roof: NEW.roof,
    extras: { door: NEW.facSh, roofDeep: NEW.roofSh },
  },
  heavyPlant: {
    id: 'heavyPlant',
    lit: NEW.facLit,
    shadow: NEW.facSh,
    wallTones: [NEW.facSh, NEW.facMid, NEW.facLit],
    trim: '#EBD9B4',
    roof: NEW.roofSh,
    extras: {
      tank: NEW.tankY,
      tankRust: NEW.tankRust,
      stack: NEW.facSh,
      stackBand: NEW.stackBand,
    },
  },
  railYard: {
    id: 'railYard',
    lit: NEW.facMid,
    shadow: NEW.facSh,
    wallTones: [NEW.facMid, NEW.facSh, NEW.facLit],
    trim: '#EBD9B4',
    roof: NEW.roofSh,
    extras: { rail: NEW.tankRust, tank: NEW.tankY, bumper: NEW.facSh },
  },
  civic: {
    id: 'civic',
    lit: NEW.stoneLit,
    shadow: NEW.stoneSh,
    // Lit stone / cream / deep stone — never brick red.
    wallTones: [NEW.stoneLit, '#EBD9B4', NEW.stoneSh],
    trim: '#EBD9B4',
    roof: NEW.roof,
    extras: {
      column: '#EBD9B4',
      lav: NEW.civicLav,
      dome: NEW.civicLav,
      roofSlate: NEW.roof,
    },
  },
}

/** Brick/maroon forms — share of all buildings capped at ~35%. */
export const BRICK_FAMILY_FORMS: ReadonlySet<string> = new Set([
  'row',
  'factory',
  'heavy',
])

function hash01(seed: number): number {
  let s = seed | 0
  s = Math.imul(s ^ (s >>> 16), 0x45d9f3b)
  s = Math.imul(s ^ (s >>> 16), 0x45d9f3b)
  s = s ^ (s >>> 16)
  return ((s >>> 0) % 10000) / 10000
}

/**
 * Tone index with weights 50 / 30 / 20 (seed % 10 → 0–4 / 5–7 / 8–9).
 */
export function pickFormToneIndex(seed: number): 0 | 1 | 2 {
  const slot = Math.abs(seed | 0) % 10
  if (slot < 5) return 0
  if (slot < 8) return 1
  return 2
}

/** Snap stories into ≤bands discrete heights so archetype counts stay capped. */
export function quantizeStoryBands(
  stories: number,
  min: number,
  max: number,
  bands = 3,
): number {
  const lo = Math.min(min, max)
  const hi = Math.max(min, max)
  const s = Math.max(lo, Math.min(hi, Math.round(stories)))
  if (bands <= 1 || hi <= lo) return lo
  const t = (s - lo) / (hi - lo)
  const i = Math.min(bands - 1, Math.floor(t * bands + 1e-9))
  return Math.round(lo + (i / (bands - 1)) * (hi - lo))
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x
}

function hexToRgb01(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255,
  ]
}

function rgb01ToHex(r: number, g: number, b: number): string {
  const to = (v: number) =>
    Math.round(clamp01(v) * 255)
      .toString(16)
      .padStart(2, '0')
  return `#${to(r)}${to(g)}${to(b)}`.toUpperCase()
}

/**
 * ±amt value jitter (RGB scale), seeded. Default ±6%.
 * Do not use for kit geometry / archetype keys — that exploded draw calls.
 * Kept for non-mesh callers that still want continuous tint.
 */
export function jitterHexValue(hex: string, seed: number, amt = 0.06): string {
  const [r, g, b] = hexToRgb01(hex)
  const f = 1 + (hash01(seed * 31 + 7) * 2 - 1) * amt
  return rgb01ToHex(r * f, g * f, b * f)
}

/** Resolve wall hex for a building: weighted discrete tone (no ±jitter). */
export function resolveFormWallHex(form: FormId | string, seed: number): string {
  const p = FORM_PALETTES[form as FormId]
  if (!p) return NEW.brickLit
  const i = pickFormToneIndex(seed)
  return p.wallTones[i]!
}

/** Exact palette wall hex for tone index 0–2. */
export function formWallToneHex(
  form: FormId | string,
  toneIndex: number,
  fallback = NEW.brickLit,
): string {
  const p = FORM_PALETTES[form as FormId]
  if (!p) return fallback
  const i = Math.max(0, Math.min(2, toneIndex | 0))
  return p.wallTones[i]!
}

export function formPalette(form: FormId | string): FormPalette | null {
  return FORM_PALETTES[form as FormId] ?? null
}
