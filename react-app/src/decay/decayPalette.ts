/**
 * DECAY city color ramps — light / base = New-stage (illustration);
 * deep = maroon / lavender decay destination for wear dust+grime blend.
 * Deterministic. No Math.random.
 */

import { NEW } from './formPalette.ts'

export type Ramp = {
  light: string
  base: string
  shadow: string
  deep: string
}

/** Bump when Before bake hexes change so archetype caches rebuild. */
export const PALETTE_BAKE_REV = 'n3-materials'

/** Prior maroon / lav After targets — wear ramps blend toward these. */
export const AFTER = {
  brick: '#9A5A4C',
  brickSh: '#7A453A',
  brickDeep: '#5E322C',
  lav: '#8C7FA6',
  lavSh: '#6F6296',
  lavDeep: '#4A3F6E',
  creamSh: '#8F5E3E',
  windowViolet: '#3A2F6E',
} as const

/** Deindustrialization stage tones (discrete; no jitter). */
export const ABANDONED_WALL = '#9A5A4C'
export const SALT_BLOOM = '#D8CFC0'
export const RUST_STREAK = '#B5622E'
export const MOSS_DARK = '#7F8F5A'
export const MOSS_MID = '#9AA77A'
export const MOSS_LIGHT = '#C9D2A8'
export const SHADOW_LAV = '#8C7FA6'
export const MEADOW_GROUND = '#6B8F4E'
export const ROOF_GREEN_MAT = '#7A9A5C'

/** Brick (row / walkup) — New terracotta; deep → maroon After. */
export const RAMP_BRICK: Ramp = {
  light: '#D46852',
  base: NEW.brickLit,
  shadow: NEW.brickSh,
  deep: AFTER.brickSh,
}

/** Deep brick (tenement) — New oxblood terracotta; deep → maroon After. */
export const RAMP_BRICK_DEEP: Ramp = {
  light: NEW.brickLit,
  base: '#B04036',
  shadow: NEW.brickSh,
  deep: AFTER.brickDeep,
}

/** Industry brick / stacks — Stage 4 factory brick; deep → maroon After. */
export const RAMP_IND_BRICK: Ramp = {
  light: NEW.facMid ?? '#8A3430',
  base: NEW.facLit,
  shadow: NEW.facSh,
  deep: AFTER.brickDeep,
}
/** @deprecated alias */
export const RAMP_INDUSTRY_BRICK = RAMP_IND_BRICK

/**
 * Cream / ochre family — walk-up after helpers + legacy ochre accents.
 * Commerce no longer uses this ramp (see RAMP_COMMERCE).
 */
export const RAMP_CREAM: Ramp = {
  light: '#F0C06A',
  base: NEW.ochreLit,
  shadow: NEW.ochreSh,
  deep: AFTER.creamSh,
}

/**
 * Commerce dusty blue — New lit/mid blue; abandoned/reclaimed → lavender / violet.
 * No grey or black in the wear path.
 */
export const RAMP_COMMERCE: Ramp = {
  light: NEW.comPale,
  base: NEW.comLit,
  shadow: NEW.comShade,
  deep: AFTER.lavDeep,
}

/** Roofs — New slate-teal. */
export const RAMP_SLATE: Ramp = {
  light: '#6A7E88',
  base: NEW.roof,
  shadow: NEW.roofSh,
  deep: '#1E2A32',
}

/**
 * Lav family (downtown boxes + warehouse/rail):
 * New grey-green base (warehouse majority); deep → lavender After window violet.
 */
export const RAMP_LAV: Ramp = {
  light: '#B0C0A4',
  base: NEW.greenLit,
  shadow: NEW.greenSh,
  deep: AFTER.lavDeep,
}
/** @deprecated alias */
export const RAMP_CORRUGATED = RAMP_LAV

/** Window glass — New teal soft; lit = warm gold. Abandoned violet kept in deep. */
export const RAMP_GLASS: Ramp = {
  light: '#A8C4D0',
  base: NEW.glass,
  shadow: NEW.glassSh,
  deep: AFTER.windowViolet,
}
export const GLASS_LIT = NEW.glassLit
export const GLASS_LIT_LIGHT = '#F8E0A8'
export const GLASS_LIT_DEEP = '#E0B060'

export const GLASS_BLUE = NEW.glass
export const GLASS_GREEN = NEW.park
export const GLASS_RED = NEW.awningRed

/** Awnings. */
export const RAMP_OCHRE: Ramp = {
  light: '#F0C06A',
  base: NEW.ochreLit,
  shadow: NEW.ochreSh,
  deep: '#8A5A28',
}
export const RAMP_AWNING_RED: Ramp = {
  light: '#E07060',
  base: NEW.awningRed,
  shadow: '#9A3830',
  deep: '#6E2820',
}
export const RAMP_AWNING_TEAL: Ramp = {
  light: '#58A8A0',
  base: NEW.awningTeal,
  shadow: '#2E6A66',
  deep: '#1E4844',
}

/** Doors / shutters. */
export const RAMP_MAUVE: Ramp = {
  light: '#D0B0A8',
  base: '#B08078',
  shadow: NEW.facSh,
  deep: AFTER.brickDeep,
}

/** Rust on metal / tanks / rails — abandoned streaks + deep reclaim. */
export const RAMP_RUST: Ramp = {
  light: '#D0703E',
  base: RUST_STREAK,
  shadow: '#8A3A1E',
  deep: '#6B2A18',
}

/** Ground / sidewalk — New pale grey-lilac; deep eases toward plum After. */
export const RAMP_PLUM: Ramp = {
  light: '#D0C8D0',
  base: NEW.ground,
  shadow: NEW.groundSh,
  deep: '#6A5A78',
}
export const RAMP_GROUND = RAMP_PLUM

/** Roads — New teal-slate. */
export const ROAD_LIGHT = '#5A7880'
export const ROAD_MID = NEW.road
export const ROAD_DEEP = NEW.roadSh

/** Sky / fog — New warm; After plum-lavender (lerped in DecaySky/Fog by t). */
export const SKY_ZENITH = '#8B90A8'
export const SKY_HORIZON = '#D3C9D8'
export const SKY_ZENITH_NEW = '#A89888'
export const SKY_HORIZON_NEW = '#E8D5C0'
export const FOG_COLOR = '#C8C0C8'
export const FOG_COLOR_NEW = '#E0D4C8'

export const LIGHT_KEY = '#FFF0D8'
export const LIGHT_HEMI_SKY = '#D8C8B8'
export const LIGHT_HEMI_GROUND = NEW.ground
export const LIGHT_AMBIENT = '#F0E8E0'
export const LIGHT_FILL = '#C8B8D8'
export const SHADOW_WARM = '#C8B8D8'

export const SMOKE_COLOR = NEW.smoke

/** Stage dust / grime (New / Settled / Abandoned / Reclaimed) — keep in sync with wear shader. */
export const STAGE_DUST = [0, 0.22, 0.38, 0.22] as const
export const STAGE_GRIME = [0, 0.18, 0.58, 0.32] as const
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
  RAMP_COMMERCE.shadow,
  RAMP_COMMERCE.deep,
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

/** Assert gated entries: S ≥ 24% and V ≥ 15%. */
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
 * 0 brick · 1 brickDeep · 2 indBrick · 3 commerceBlue · 4 lav
 * Slot 3 formerly ochre "cream"; Stage 3 remaps it to dusty-blue commerce wear.
 */
export const WallFamily = {
  brick: 0,
  brickDeep: 1,
  indBrick: 2,
  cream: 3,
  lav: 4,
} as const
export type WallFamilyId = (typeof WallFamily)[keyof typeof WallFamily]

/**
 * Typology → wall family.
 * Commerce → slot 3 (RAMP_COMMERCE). Walk-up → brick (ochre walls wear toward maroon).
 * Civic → lav (stone → lavender). Housing brick / industry unchanged.
 */
export const FORM_WALL_FAMILY: Record<string, WallFamilyId> = {
  row: WallFamily.brick,
  walkup: WallFamily.brick,
  tenement: WallFamily.lav,
  cornerShop: WallFamily.cream,
  mainBlock: WallFamily.cream,
  downtownBlock: WallFamily.cream,
  officeTower: WallFamily.cream,
  factory: WallFamily.indBrick,
  warehouse: WallFamily.indBrick,
  heavyPlant: WallFamily.indBrick,
  heavy: WallFamily.indBrick,
  railYard: WallFamily.indBrick,
  rail: WallFamily.indBrick,
  civic: WallFamily.lav,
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
  if (family === WallFamily.cream) return RAMP_COMMERCE.base
  if (family === WallFamily.lav) return RAMP_LAV.base
  return RAMP_BRICK.base
}

/** Trim hex: cream trim on commerce blue; cream on brick/lav. */
export function trimBaseHex(family: WallFamilyId): string {
  if (family === WallFamily.cream) return NEW.comTrim
  return NEW.trim
}
