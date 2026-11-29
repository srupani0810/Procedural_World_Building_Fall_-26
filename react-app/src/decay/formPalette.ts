/**
 * Per-form Before wall / trim / roof / extras.
 * Walls: 3 tones, seeded pick ~50/30/20 (capped so no tone >40%), ±6% value jitter.
 * Shadows are deep same-hue — never gray/black. Deterministic — no Math.random.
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

/** Bump with bake when form wall hexes change. */
export const FORM_PALETTE_REV = 'f4'

export const FORM_PALETTES: Record<FormId, FormPalette> = {
  row: {
    id: 'row',
    lit: '#8F3028',
    shadow: '#5A1F1C',
    wallTones: ['#8F3028', '#A04A32', '#7A2A30'],
    trim: '#C9A06A',
    roof: '#4A3028',
    extras: { door: '#8C6A7E' },
  },
  walkup: {
    id: 'walkup',
    lit: '#A04A32',
    shadow: '#6B2A1E',
    wallTones: ['#A04A32', '#8F3028', '#B5532A'],
    trim: '#C9A06A',
    roof: '#4A3028',
    extras: { tank: '#8A3A1E', fireEscape: '#4F3050' },
  },
  tenement: {
    id: 'tenement',
    lit: '#6E2A24',
    shadow: '#4A1A1A',
    wallTones: ['#6E2A24', '#8F3028', '#5A1F1C'],
    trim: '#B08A5A',
    roof: '#4A3028',
    extras: { chimney: '#402C27' },
  },
  cornerShop: {
    id: 'cornerShop',
    lit: '#E0BB84',
    shadow: '#9A7040',
    wallTones: ['#E0BB84', '#D9B98A', '#C9A06A'],
    trim: '#8F3028',
    roof: '#4A3028',
    extras: { awning: '#B5532A', glass: '#B7B3D6' },
  },
  mainBlock: {
    id: 'mainBlock',
    lit: '#C9A06A',
    shadow: '#8F5E3E',
    wallTones: ['#C9A06A', '#D9B98A', '#B08A5A'],
    trim: '#8F3028',
    roof: '#4A3028',
    extras: { awning: '#9A7040' },
  },
  downtownBlock: {
    id: 'downtownBlock',
    lit: '#6F6296',
    shadow: '#3A2F6E',
    wallTones: ['#6F6296', '#8C7FA8', '#5A4F82'],
    trim: '#C9A06A',
    roof: '#3A4468',
    extras: { pier: '#C9A06A' },
  },
  officeTower: {
    id: 'officeTower',
    lit: '#6F6296',
    shadow: '#3A2F6E',
    wallTones: ['#6F6296', '#8C7FA8', '#5A4F82'],
    trim: '#C9A06A',
    roof: '#3A4468',
    extras: { pier: '#C9A06A', crown: '#3A4468' },
  },
  factory: {
    id: 'factory',
    lit: '#733524',
    shadow: '#4E1E1C',
    wallTones: ['#733524', '#6B3A2C', '#8A3A1E'],
    trim: '#C9A06A',
    roof: '#3A4468',
    extras: { stackLit: '#402C27', stackSh: '#2A1A18' },
  },
  warehouse: {
    id: 'warehouse',
    lit: '#8C7FA8',
    shadow: '#4A3F6E',
    wallTones: ['#8C7FA8', '#6F6296', '#9A8EC0'],
    trim: '#C9A06A',
    roof: '#4A3028',
    extras: { door: '#4F3050' },
  },
  heavyPlant: {
    id: 'heavyPlant',
    lit: '#6B3A2C',
    shadow: '#4A2418',
    wallTones: ['#6B3A2C', '#733524', '#8A3A1E'],
    trim: '#C9A06A',
    roof: '#4A3028',
    extras: { tank: '#8C7FA8', stack: '#402C27' },
  },
  railYard: {
    id: 'railYard',
    lit: '#8C6A7E',
    shadow: '#4F3050',
    wallTones: ['#8C6A7E', '#9A7A8E', '#6B4A5E'],
    trim: '#B5532A',
    roof: '#4A3028',
    extras: { rail: '#B5532A', tank: '#B5532A' },
  },
  civic: {
    id: 'civic',
    lit: '#D9B98A',
    shadow: '#8F5E3E',
    wallTones: ['#D9B98A', '#E0BB84', '#C9A06A'],
    trim: '#F0D5B0',
    roof: '#3A4468',
    extras: { column: '#F0D5B0' },
  },
}

/** Housing + industry brick forms — share of all buildings must stay &lt;55%. */
export const BRICK_FAMILY_FORMS: ReadonlySet<string> = new Set([
  'row',
  'walkup',
  'tenement',
  'factory',
  'heavyPlant',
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
 * Tone index with weights 50/30/20 intent, capped so no tone exceeds 40%:
 * seed % 10 → 40 / 30 / 30 (stable under arithmetic plot-id seeds).
 */
export function pickFormToneIndex(seed: number): 0 | 1 | 2 {
  const slot = Math.abs(seed | 0) % 10
  if (slot < 4) return 0
  if (slot < 7) return 1
  return 2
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

/** ±amt value jitter (RGB scale), seeded. Default ±6%. */
export function jitterHexValue(hex: string, seed: number, amt = 0.06): string {
  const [r, g, b] = hexToRgb01(hex)
  const f = 1 + (hash01(seed * 31 + 7) * 2 - 1) * amt
  return rgb01ToHex(r * f, g * f, b * f)
}

/** Resolve wall hex for a building: weighted tone + jitter. */
export function resolveFormWallHex(form: FormId | string, seed: number): string {
  const p = FORM_PALETTES[form as FormId]
  if (!p) return '#8F3028'
  const i = pickFormToneIndex(seed)
  return jitterHexValue(p.wallTones[i], seed + i * 13)
}

export function formPalette(form: FormId | string): FormPalette | null {
  return FORM_PALETTES[form as FormId] ?? null
}
