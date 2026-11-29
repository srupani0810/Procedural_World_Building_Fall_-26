/**
 * Commerce Before — cream wall, brick trim, slate roof, rust/ochre awnings.
 */

import {
  RAMP_BRICK,
  RAMP_CREAM,
  RAMP_GLASS,
  RAMP_LAV,
  RAMP_OCHRE,
  RAMP_RUST,
  RAMP_SLATE,
} from './decayPalette.ts'

export const COMMERCE_BEFORE = {
  brickTan: RAMP_CREAM.shadow,
  brickRedBrown: RAMP_BRICK.base,
  bricks: [
    RAMP_CREAM.base,
    RAMP_CREAM.shadow,
    RAMP_BRICK.base,
    RAMP_BRICK.shadow,
  ] as const,
  cream: RAMP_CREAM.base,
  stone: RAMP_CREAM.base,
  glass: RAMP_GLASS.base,
  glassBright: RAMP_GLASS.light,
  glassBlue: RAMP_GLASS.shadow,
  glassGreen: '#5A8A68',
  glassRed: RAMP_RUST.base,
  roof: RAMP_SLATE.base,
  cornice: RAMP_CREAM.base,
  /** Brick accents on cream commerce walls. */
  trim: RAMP_BRICK.base,
  base: RAMP_CREAM.deep,
  lav: RAMP_LAV.base,
  awnings: [
    RAMP_RUST.base,
    RAMP_OCHRE.base,
    RAMP_RUST.deep,
    RAMP_OCHRE.deep,
    RAMP_RUST.shadow,
  ] as const,
} as const
