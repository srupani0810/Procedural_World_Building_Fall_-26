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

/** Bump when Before bake hexes change so archetype caches rebuild. */
export const PALETTE_BAKE_REV = 'b5h'

/** Brick (housing) — deep red-maroon (ref lit #8F3028 / shadow #5A1F1C). */
export const RAMP_BRICK: Ramp = {
  light: '#A84838',
  base: '#8F3028',
  shadow: '#5A1F1C',
  deep: '#3E1512',
}

/** Deep brick (tenement) — slightly darker maroon. */
export const RAMP_BRICK_DEEP: Ramp = {
  light: '#8F3028',
  base: '#7A2820',
  shadow: '#4A1A18',
  deep: '#2E100E',
}

/** Industry brick / smokestacks — dark brown (lit #3A2420 / shadow #2A1A18). */
export const RAMP_IND_BRICK: Ramp = {
  light: '#4A3028',
  base: '#3A2420',
  shadow: '#2A1A18',
  deep: '#281812',
}
/** @deprecated alias */
export const RAMP_INDUSTRY_BRICK = RAMP_IND_BRICK

/** Cream trim / stone / civic walls (#C9A06A–#D9B98A). */
export const RAMP_CREAM: Ramp = {
  light: '#FFE8C0',
  base: '#E8C898',
  shadow: '#A87848',
  deep: '#7A5530',
}

/** Roofs — deep plum-brown (#4A3028) with tan edge from cream trim. */
export const RAMP_SLATE: Ramp = {
  light: '#6A4840',
  base: '#4A3028',
  shadow: '#3A2420',
  deep: '#2A1A18',
}

/** Lavender stone (warehouse / downtown / rail) — dusty indigo. */
export const RAMP_LAV: Ramp = {
  light: '#9A8EC0',
  base: '#6F6296',
  shadow: '#4A3F7A',
  deep: '#3A2F6E',
}
/** @deprecated alias */
export const RAMP_CORRUGATED = RAMP_LAV

/** Window glass — soft lilac. Lit = warm amber. */
export const RAMP_GLASS: Ramp = {
  light: '#CFCBEA',
  base: '#B7B3D6',
  shadow: '#6F6BA8',
  deep: '#3A2F6E',
}
export const GLASS_LIT = '#FFC36B'
export const GLASS_LIT_LIGHT = '#FFD98A'
export const GLASS_LIT_DEEP = '#FF9F45'

export const GLASS_BLUE = '#6F6BA8'
export const GLASS_GREEN = '#5A8A68'
export const GLASS_RED = '#B34A2E'

/** Awnings. */
export const RAMP_OCHRE: Ramp = {
  light: '#E0BB84',
  base: '#C9A06A',
  shadow: '#9A7040',
  deep: '#7A4F25',
}
export const RAMP_AWNING_RED: Ramp = {
  light: '#D0703E',
  base: '#B5532A',
  shadow: '#8A3A1E',
  deep: '#6B2A18',
}

/** Doors / shutters — mauve. */
export const RAMP_MAUVE: Ramp = {
  light: '#DDC6D2',
  base: '#C9B3C0',
  shadow: '#8C6A7E',
  deep: '#4F3050',
}

/** Rust on metal / tanks / rails. */
export const RAMP_RUST: Ramp = {
  light: '#D0703E',
  base: '#B5532A',
  shadow: '#8A3A1E',
  deep: '#6B2A18',
}

/** Ground / roads — lavender-white. */
export const RAMP_PLUM: Ramp = {
  light: '#E4DCE8',
  base: '#CFC6D4',
  shadow: '#A898B0',
  deep: '#7A6A88',
}
export const RAMP_GROUND = RAMP_PLUM

export const ROAD_LIGHT = RAMP_PLUM.light
export const ROAD_MID = RAMP_PLUM.base
export const ROAD_DEEP = RAMP_PLUM.shadow
export const SKY_ZENITH = '#8B90A8'
export const SKY_HORIZON = '#D3C9D8'
export const LIGHT_KEY = '#FFF0D8'
export const LIGHT_HEMI_SKY = '#B8B0C8'
export const LIGHT_HEMI_GROUND = '#A898B0'
export const LIGHT_AMBIENT = '#E8E0EC'
export const LIGHT_FILL = '#C8B8D8'
export const SHADOW_WARM = '#C8B8D8'
export const FOG_COLOR = '#C8C0C8'

/** Stage dust / grime (New / Settled / Abandoned / Adopted). */
export const STAGE_DUST = [0, 0.22, 0.35, 0.25] as const
export const STAGE_GRIME = [0, 0.18, 0.55, 0.35] as const
export const STAGE_GRIME_SCALE = 0.7

/**
 * Saturation / value gate applies ONLY to shadow, deep, and rust shades
 * of building materials. Soft backdrop / light / base are exempt.
 */
export const GATED_PALETTE_HEX: readonly string[] = [
  RAMP_BRICK.shadow,
  RAMP_BRICK.deep,
  RAMP_BRICK_DEEP.shadow,
  RAMP_BRICK_DEEP.deep,
  RAMP_IND_BRICK.shadow,
  RAMP_IND_BRICK.deep,
  RAMP_CREAM.shadow,
  RAMP_CREAM.deep,
  RAMP_SLATE.shadow,
  RAMP_SLATE.deep,
  RAMP_LAV.shadow,
  RAMP_LAV.deep,
  RAMP_GLASS.shadow,
  RAMP_GLASS.deep,
  RAMP_OCHRE.shadow,
  RAMP_OCHRE.deep,
  RAMP_AWNING_RED.shadow,
  RAMP_AWNING_RED.deep,
  RAMP_MAUVE.shadow,
  RAMP_MAUVE.deep,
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

export function hexSaturationValue(hex: string): { s: number; v: number } {
  const [r, g, b] = hexToRgb01(hex)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const v = max
  const d = max - min
  const s = max <= 1e-6 ? 0 : d / max
  return { s, v }
}

/** Assert gated entries: S ≥ 24% and V ≥ 15% (mauve.shadow sits ~24.3%). */
export function runPaletteCheck(
  hexes: readonly string[] = GATED_PALETTE_HEX,
): PaletteCheckFail[] {
  const fails: PaletteCheckFail[] = []
  for (const hex of hexes) {
    const { s, v } = hexSaturationValue(hex)
    const sPct = s * 100
    const vPct = v * 100
    if (sPct < 24 || vPct < 15) {
      fails.push({
        hex,
        sPct,
        vPct,
        reason:
          sPct < 24 && vPct < 15
            ? 'S<24% and V<15%'
            : sPct < 24
              ? 'S<24%'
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

/**
 * Wall-family id written to existing aMatId (no new attribute).
 * 0 brick · 1 brickDeep · 2 indBrick · 3 cream · 4 lav
 */
export const WallFamily = {
  brick: 0,
  brickDeep: 1,
  indBrick: 2,
  cream: 3,
  lav: 4,
} as const
export type WallFamilyId = (typeof WallFamily)[keyof typeof WallFamily]

/** Typology → wall family (storyboard mapping). */
export const FORM_WALL_FAMILY: Record<string, WallFamilyId> = {
  row: WallFamily.brick,
  walkup: WallFamily.brick,
  tenement: WallFamily.brickDeep,
  cornerShop: WallFamily.cream,
  mainBlock: WallFamily.cream,
  downtownBlock: WallFamily.lav,
  officeTower: WallFamily.lav,
  factory: WallFamily.indBrick,
  warehouse: WallFamily.lav,
  heavyPlant: WallFamily.indBrick,
  heavy: WallFamily.indBrick,
  railYard: WallFamily.lav,
  rail: WallFamily.lav,
  civic: WallFamily.cream,
  housing: WallFamily.brick,
  commerce: WallFamily.cream,
  industry: WallFamily.indBrick,
}

export function wallFamilyFromForm(form: string | undefined | null): WallFamilyId {
  if (!form) return WallFamily.brick
  return FORM_WALL_FAMILY[form] ?? WallFamily.brick
}

/** Base wall hex for a wall family (orbit / box / far bake). */
export function wallBaseHex(family: WallFamilyId): string {
  if (family === WallFamily.brickDeep) return RAMP_BRICK_DEEP.base
  if (family === WallFamily.indBrick) return RAMP_IND_BRICK.base
  if (family === WallFamily.cream) return RAMP_CREAM.base
  if (family === WallFamily.lav) return RAMP_LAV.base
  return RAMP_BRICK.base
}

/** Trim hex: cream on brick walls; brick accents on cream walls; cream on lav. */
export function trimBaseHex(family: WallFamilyId): string {
  if (family === WallFamily.cream) return RAMP_BRICK.base
  return RAMP_CREAM.base
}
