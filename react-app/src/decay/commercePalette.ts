/**
 * Commerce Before — cream / tan / lav walls per form (see formPalette).
 */

import { RAMP_GLASS } from './decayPalette.ts'
import { FORM_PALETTES } from './formPalette.ts'

export const COMMERCE_BEFORE = {
  brickTan: FORM_PALETTES.mainBlock.shadow,
  brickRedBrown: FORM_PALETTES.cornerShop.trim,
  bricks: [
    FORM_PALETTES.cornerShop.lit,
    FORM_PALETTES.mainBlock.lit,
    FORM_PALETTES.cornerShop.trim,
    FORM_PALETTES.row.lit,
  ] as const,
  cream: FORM_PALETTES.cornerShop.lit,
  stone: FORM_PALETTES.mainBlock.lit,
  glass: FORM_PALETTES.cornerShop.extras.glass!,
  glassBright: RAMP_GLASS.light,
  glassBlue: RAMP_GLASS.shadow,
  glassGreen: '#5A8A68',
  glassRed: FORM_PALETTES.cornerShop.extras.awning!,
  roof: FORM_PALETTES.mainBlock.roof,
  cornice: FORM_PALETTES.cornerShop.trim,
  /** Brick accents on cream commerce walls. */
  trim: FORM_PALETTES.cornerShop.trim,
  base: FORM_PALETTES.mainBlock.shadow,
  lav: FORM_PALETTES.downtownBlock.lit,
  awnings: [
    FORM_PALETTES.cornerShop.extras.awning!,
    FORM_PALETTES.mainBlock.extras.awning!,
    '#8A3A1E',
    '#7A4F25',
    '#9A7040',
  ] as const,
  downtownRoof: FORM_PALETTES.downtownBlock.roof,
  pier: FORM_PALETTES.downtownBlock.trim,
} as const
