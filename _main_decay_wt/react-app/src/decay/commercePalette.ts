/**
 * Commerce Before — dusty blue walls (Stage 3). No ochre on commerce.
 * Awning stripe pairs from a fixed district lookup (not random).
 */

import { RAMP_GLASS } from './decayPalette.ts'
import { FORM_PALETTES, NEW } from './formPalette.ts'

export const COMMERCE_BEFORE = {
  brickTan: NEW.comMid,
  brickRedBrown: NEW.comShade,
  bricks: [
    NEW.comLit,
    NEW.comMid,
    NEW.comShade,
    NEW.comPale,
  ] as const,
  cream: NEW.comTrim,
  stone: NEW.comLit,
  glass: NEW.glassLit,
  glassBright: NEW.glassLit,
  glassBlue: RAMP_GLASS.shadow,
  glassGreen: NEW.glassLit,
  glassRed: NEW.roofRust,
  roof: NEW.comRoof,
  cornice: NEW.comTrim,
  trim: NEW.comTrim,
  base: NEW.comShade,
  lav: NEW.comPale,
  deep: NEW.comDeep,
  accentRust: NEW.roofRust,
  accentTeal: NEW.awningTeal,
  awnings: [
    NEW.roofRust,
    NEW.awningTeal,
    NEW.comTrim,
    NEW.roofRust,
    NEW.awningTeal,
  ] as const,
  downtownRoof: NEW.comRoof,
  pier: NEW.comTrim,
} as const

/** Fixed district → awning stripe pair + signboard accent (no Math.random). */
export type DistrictAwningStyle = {
  /** 0 = cream/rust stripes; 1 = cream/teal stripes. */
  stripe: 0 | 1
  accentHex: string
  signHex: string
}

/**
 * District lookup — coherent main-street look per district id 0–5.
 * Even districts: cream + rust; odd: cream + teal.
 */
export const DISTRICT_AWNING_TABLE: readonly DistrictAwningStyle[] = [
  { stripe: 0, accentHex: NEW.roofRust, signHex: NEW.comTrim },
  { stripe: 1, accentHex: NEW.awningTeal, signHex: NEW.comTrim },
  { stripe: 0, accentHex: NEW.roofRust, signHex: NEW.roofRust },
  { stripe: 1, accentHex: NEW.awningTeal, signHex: NEW.awningTeal },
  { stripe: 0, accentHex: NEW.roofRust, signHex: NEW.comTrim },
  { stripe: 1, accentHex: NEW.awningTeal, signHex: NEW.comTrim },
] as const

export function districtAwningStyle(districtId: number): DistrictAwningStyle {
  const i = ((districtId | 0) % DISTRICT_AWNING_TABLE.length + DISTRICT_AWNING_TABLE.length) %
    DISTRICT_AWNING_TABLE.length
  return DISTRICT_AWNING_TABLE[i]!
}

/** Palette table for Stage 3 report. */
export const COMMERCE_PALETTE_TABLE = {
  family: 'dusty blue',
  lit: NEW.comLit,
  mid: NEW.comMid,
  shade: NEW.comShade,
  deep: NEW.comDeep,
  pale: NEW.comPale,
  trim: NEW.comTrim,
  roof: NEW.comRoof,
  accentRust: NEW.roofRust,
  awningTeal: NEW.awningTeal,
  glass: NEW.glassLit,
  forms: {
    cornerShop: FORM_PALETTES.cornerShop.wallTones,
    mainBlock: FORM_PALETTES.mainBlock.wallTones,
    downtownBlock: FORM_PALETTES.downtownBlock.wallTones,
    officeTower: FORM_PALETTES.officeTower.wallTones,
  },
} as const
