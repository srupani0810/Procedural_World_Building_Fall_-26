/**
 * DECAY city color ramps — light / base / shadow / deep per material family.
 * Soft light/base/sky/ground stay desaturated; only shadow/deep/rust are gated.
 * Deterministic. No Math.random.
 */

export type Ramp = {
  light: string
  base: string
  shadow: string
  deep: string
}

/** Brick (housing / accents) — oxblood family. Lit face ≈ base #D9622B. */
export const RAMP_BRICK: Ramp = {
  light: '#E27A3C',
  base: '#D9622B',
  shadow: '#A83A1A',
  deep: '#6E1F14',
}

/** Cream trim / stone — soft light/base restored to match Lille reference. */
export const RAMP_CREAM: Ramp = {
  light: '#F8E6C8',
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

/** Slate roofs — soft blue-grey base #5A6478 (not brown, not vivid indigo). */
export const RAMP_SLATE: Ramp = {
  light: '#7C88A3',
  base: '#5A6478',
  shadow: '#3A4468',
  deep: '#232A50',
}

/** Window glass — soft lilac at 0s. Lit = warm amber. */
export const RAMP_GLASS: Ramp = {
  light: '#CFCBEA',
  base: '#B7B3D6',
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

/** Shutters / doors — warm mauve → plum. Soft light restored. */
export const RAMP_MAUVE: Ramp = {
  light: '#C9B3C0',
  base: '#A8889A',
  shadow: '#9A6080',
  deep: '#4F3050',
}

/** Corrugated industry walls — dusty lavender (soft base restored). */
export const RAMP_CORRUGATED: Ramp = {
  light: '#C4B8D8',
  base: '#A89BC0',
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
 * Soft backdrop — exempt from saturation gate.
 * Sky #8B90A8 → #D3C9D8. Ground #CFC6D4. Roads lavender-grey #5A4A5A.
 */
export const RAMP_GROUND: Ramp = {
  light: '#E2D8E4',
  base: '#CFC6D4',
  shadow: '#9A8A9A',
  deep: '#6A5A6A',
}
export const ROAD_DEEP = '#5A4A5A'
export const ROAD_MID = '#6A5A6A'
export const ROAD_LIGHT = '#7A6A7A'
export const SKY_ZENITH = '#8B90A8'
export const SKY_HORIZON = '#D3C9D8'
export const LIGHT_KEY = '#FFF0D8'
export const LIGHT_HEMI_SKY = '#8B90A8'
/** Lighter warm lilac — fills shadows without brown mud. */
export const LIGHT_HEMI_GROUND = '#A88AA0'
export const SHADOW_WARM = '#7A1F0A'
export const FOG_COLOR = '#C8C0C8'

/**
 * Saturation / value gate applies ONLY to shadow, deep, and rust shades
 * of building materials. Sky, ground, roads, lights, and every light/base tint
 * are exempt (soft backdrop must stay soft).
 */
export const GATED_PALETTE_HEX: readonly string[] = [
  RAMP_BRICK.shadow,
  RAMP_BRICK.deep,
  RAMP_CREAM.shadow,
  RAMP_CREAM.deep,
  RAMP_INDUSTRY_BRICK.shadow,
  RAMP_INDUSTRY_BRICK.deep,
  RAMP_SLATE.shadow,
  RAMP_SLATE.deep,
  RAMP_GLASS.shadow,
  RAMP_GLASS.deep,
  RAMP_OCHRE.shadow,
  RAMP_OCHRE.deep,
  RAMP_AWNING_RED.shadow,
  RAMP_AWNING_RED.deep,
  RAMP_MAUVE.shadow,
  RAMP_MAUVE.deep,
  RAMP_CORRUGATED.shadow,
  RAMP_CORRUGATED.deep,
  RAMP_RUST.base,
  RAMP_RUST.shadow,
  RAMP_RUST.deep,
]

export type PaletteCheckFail = {
  hex: string
  sPct: number
  vPct: number
  reason: string
}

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

/** Assert gated entries only: S ≥ 25% and V ≥ 15%. */
export function runPaletteCheck(
  hexes: readonly string[] = GATED_PALETTE_HEX,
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

export function hexToVec3(hex: string): [number, number, number] {
  return hexToRgb01(hex)
}

export function assertPaletteOk(): void {
  const fails = runPaletteCheck()
  if (fails.length === 0) return
  const lines = fails
    .map((f) => `${f.hex} ${f.reason} (S=${f.sPct.toFixed(1)}% V=${f.vPct.toFixed(1)}%)`)
    .join('\n')
  throw new Error(`[decayPalette] gated shadow/deep/rust failed:\n${lines}`)
}
