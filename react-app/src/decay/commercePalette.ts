/**
 * DECAY peak-city (“Before”) palette for commerce low-rise parts.
 * Cream stone with brick accents, ochre / rust awnings, soft lilac glass.
 */

import {
  GLASS_BLUE,
  GLASS_GREEN,
  GLASS_RED,
  RAMP_AWNING_RED,
  RAMP_BRICK,
  RAMP_CREAM,
  RAMP_GLASS,
  RAMP_MAUVE,
  RAMP_OCHRE,
  RAMP_SLATE,
} from './decayPalette.ts'

export const COMMERCE_BEFORE = {
  brickTan: RAMP_CREAM.shadow,
  brickRedBrown: RAMP_BRICK.base,
  bricks: [
    RAMP_CREAM.shadow,
    RAMP_CREAM.base,
    RAMP_BRICK.base,
    RAMP_BRICK.shadow,
  ] as const,
  cream: RAMP_CREAM.base,
  stone: RAMP_CREAM.shadow,
  glass: RAMP_GLASS.base,
  glassBright: RAMP_GLASS.light,
  glassBlue: GLASS_BLUE,
  glassGreen: GLASS_GREEN,
  glassRed: GLASS_RED,
  roof: RAMP_SLATE.base,
  cornice: RAMP_CREAM.base,
  trim: RAMP_CREAM.base,
  base: RAMP_CREAM.deep,
  /** Awning colors — pick by block position (no Math.random). */
  awnings: [
    RAMP_AWNING_RED.base,
    RAMP_OCHRE.base,
    RAMP_AWNING_RED.deep,
    RAMP_OCHRE.deep,
    RAMP_MAUVE.shadow,
  ] as const,
} as const
