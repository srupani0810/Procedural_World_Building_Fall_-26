/**
 * DECAY city color ramps — light / base / shadow / deep per material family.
 * No neutrals: every entry stays in-hue. Deterministic. No Math.random.
 *
 * Spec hexes that failed S≥25% or V≥15% were shifted in-family (see PALETTE_FIXES).
 */

export type Ramp = {
  light: string
  base: string
  shadow: string
  deep: string
}

/** Brick (housing / accents) — oxblood family. */
export const RAMP_BRICK: Ramp = {
  light: '#E27A3C',
  base: '#D9622B',
  shadow: '#A83A1A',
  deep: '#6E1F14',
}

/** Cream trim / stone — umber family. Spec light #F8E6C8 failed S→#F2D4A0. */
export const RAMP_CREAM: Ramp = {
  light: '#F2D4A0',
  base: '#F0D5B0',
  shadow: '#C99A6B',
  deep: '#8F5E3E',
}

/** Industry brick — darker oxblood. */
export const RAMP_INDUSTRY_BRICK: Ramp = {
  light: '#C46A48',
  base: '#9A4A30',
  shadow: '#6E2E20',
  deep: '#4E1E1C',
}

/**
 * Slate roofs — indigo family.
 * Spec light #7C88A3 / base #5A6478 failed or borderline S→#6E7AB0 / #4E5A90.
 */
export const RAMP_SLATE: Ramp = {
  light: '#6E7AB0',
  base: '#4E5A90',
  shadow: '#3A4468',
  deep: '#232A50',
}

/**
 * Window glass — violet family. Lit = warm amber.
 * Spec light #CFCBEA / base #B7B3D6 failed S→#A8A0E0 / #8E86C8.
 */
export const RAMP_GLASS: Ramp = {
  light: '#A8A0E0',
  base: '#8E86C8',
  shadow: '#6F6BA8',
  deep: '#3A2F6E',
}
export const GLASS_LIT = '#FFC36B'

/** Colored commerce panes (occasional). */
export const GLASS_BLUE = '#6F6BA8'
export const GLASS_GREEN = '#5A8A68'
export const GLASS_RED = '#B34A2E'

/** Awnings / signs. */
export const RAMP_OCHRE: Ramp = {
  light: '#E2C08A',
  base: '#C9A06A',
  shadow: '#9A7040',
  deep: '#7A4F25',
}
export const RAMP_AWNING_RED: Ramp = {
  light: '#D46A4A',
  base: '#B34A2E',
  shadow: '#8A3820',
  deep: '#6B2A18',
}

/**
 * Shutters / doors — warm mauve → plum.
 * Spec light #C9B3C0 / shadow #8C6A7E failed S→#C890A0 / #9A6080.
 */
export const RAMP_MAUVE: Ramp = {
  light: '#C890A0',
  base: '#B07088',
  shadow: '#9A6080',
  deep: '#4F3050',
}

/**
 * Corrugated industry walls — dusty lavender.
 * Spec base #A89BC0 failed S→#9A88C8.
 */
export const RAMP_CORRUGATED: Ramp = {
  light: '#B898E0',
  base: '#9A88C8',
  shadow: '#6E628E',
  deep: '#4A3F6E',
}

/** Rust on metal. */
export const RAMP_RUST: Ramp = {
  light: '#D47848',
  base: '#B5532A',
  shadow: '#8A3E20',
  deep: '#6B2A18',
}

/**
 * Ground / roads / sky.
 * Spec ground #CFC6D4, sky #8B90A8 / #D3C9D8 failed S — shifted in-family.
 */
export const RAMP_GROUND: Ramp = {
  light: '#C8A0D8',
  base: '#B890C8',
  shadow: '#8A648A',
  deep: '#5A4468',
}
export const ROAD_DEEP = '#3E2B3A'
export const ROAD_MID = '#5A3A4A'
export const ROAD_LIGHT = '#6E4858'
export const SKY_ZENITH = '#7A82B8'
export const SKY_HORIZON = '#B890C0'
export const LIGHT_KEY = '#F0D5B0'
export const LIGHT_HEMI_SKY = '#7A82B8'
export const LIGHT_HEMI_GROUND = '#7A4A5A'
export const SHADOW_WARM = '#7A1F0A'
export const FOG_COLOR = '#A87898'

/** Spec → fixed (saturation / value gate). */
export const PALETTE_FIXES: ReadonlyArray<{
  role: string
  spec: string
  fixed: string
  reason: string
}> = [
  { role: 'cream.light', spec: '#F8E6C8', fixed: '#F2D4A0', reason: 'S=19.4%<25%' },
  { role: 'slate.light', spec: '#7C88A3', fixed: '#6E7AB0', reason: 'S=23.9%<25%' },
  { role: 'slate.base', spec: '#5A6478', fixed: '#4E5A90', reason: 'S=25.0% borderline' },
  { role: 'glass.light', spec: '#CFCBEA', fixed: '#A8A0E0', reason: 'S=13.2%<25%' },
  { role: 'glass.base', spec: '#B7B3D6', fixed: '#8E86C8', reason: 'S=16.4%<25%' },
  { role: 'mauve.light', spec: '#C9B3C0', fixed: '#C890A0', reason: 'S=10.9%<25%' },
  { role: 'mauve.shadow', spec: '#8C6A7E', fixed: '#9A6080', reason: 'S=24.3%<25%' },
  { role: 'corrugated.base', spec: '#A89BC0', fixed: '#9A88C8', reason: 'S=19.3%<25%' },
  { role: 'ground.base', spec: '#CFC6D4', fixed: '#B890C8', reason: 'S=6.6%<25%' },
  { role: 'sky.zenith', spec: '#8B90A8', fixed: '#7A82B8', reason: 'S=17.3%<25%' },
  { role: 'sky.horizon', spec: '#D3C9D8', fixed: '#B890C0', reason: 'S=6.9%<25%' },
]

/** Flat list of every palette hex for saturation / value checks. */
export const ALL_PALETTE_HEX: readonly string[] = [
  ...Object.values(RAMP_BRICK),
  ...Object.values(RAMP_CREAM),
  ...Object.values(RAMP_INDUSTRY_BRICK),
  ...Object.values(RAMP_SLATE),
  ...Object.values(RAMP_GLASS),
  GLASS_LIT,
  GLASS_BLUE,
  GLASS_GREEN,
  GLASS_RED,
  ...Object.values(RAMP_OCHRE),
  ...Object.values(RAMP_AWNING_RED),
  ...Object.values(RAMP_MAUVE),
  ...Object.values(RAMP_CORRUGATED),
  ...Object.values(RAMP_RUST),
  ...Object.values(RAMP_GROUND),
  ROAD_DEEP,
  ROAD_MID,
  ROAD_LIGHT,
  SKY_ZENITH,
  SKY_HORIZON,
  LIGHT_KEY,
  LIGHT_HEMI_SKY,
  LIGHT_HEMI_GROUND,
  SHADOW_WARM,
  FOG_COLOR,
]

function hexToRgb01(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255,
  ]
}

/** HSV-ish: S and V in 0–1 from sRGB. */
export function hexSaturationValue(hex: string): { s: number; v: number } {
  const [r, g, b] = hexToRgb01(hex)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const v = max
  const d = max - min
  const s = max <= 1e-6 ? 0 : d / max
  return { s, v }
}

export type PaletteCheckFail = {
  hex: string
  sPct: number
  vPct: number
  reason: string
}

/** Assert no entry has S < 25% or V < 15%. */
export function runPaletteCheck(
  hexes: readonly string[] = ALL_PALETTE_HEX,
): PaletteCheckFail[] {
  const fails: PaletteCheckFail[] = []
  for (const hex of hexes) {
    const { s, v } = hexSaturationValue(hex)
    const sPct = s * 100
    const vPct = v * 100
    if (sPct < 25 || vPct < 15) {
      fails.push({
        hex,
        sPct,
        vPct,
        reason:
          sPct < 25 && vPct < 15
            ? 'S<25% and V<15%'
            : sPct < 25
              ? 'S<25%'
              : 'V<15%',
      })
    }
  }
  return fails
}

/** Unit RGB for shader uniforms from hex. */
export function hexToVec3(hex: string): [number, number, number] {
  return hexToRgb01(hex)
}

/** Self-check on import in dev — throws if any live swatch fails the gate. */
export function assertPaletteOk(): void {
  const fails = runPaletteCheck()
  if (fails.length === 0) return
  const lines = fails
    .map((f) => `${f.hex} ${f.reason} (S=${f.sPct.toFixed(1)}% V=${f.vPct.toFixed(1)}%)`)
    .join('\n')
  throw new Error(`[decayPalette] failed S≥25% / V≥15%:\n${lines}`)
}
