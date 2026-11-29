/**
 * Industry Before — indBrick / lav walls, cream trim, slate roofs, rust docks.
 */

import {
  RAMP_CREAM,
  RAMP_GLASS,
  RAMP_IND_BRICK,
  RAMP_LAV,
  RAMP_RUST,
  RAMP_SLATE,
} from './decayPalette.ts'

export const INDUSTRY_BEFORE = {
  brick: RAMP_IND_BRICK.base,
  brickLight: RAMP_IND_BRICK.light,
  concrete: RAMP_LAV.light,
  concreteDark: RAMP_LAV.base,
  metal: RAMP_LAV.base,
  metalDark: RAMP_LAV.deep,
  roof: RAMP_SLATE.base,
  sawtooth: RAMP_LAV.light,
  trim: RAMP_CREAM.base,
  fence: RAMP_LAV.shadow,
  track: RAMP_RUST.base,
  ballast: RAMP_SLATE.shadow,
  pipe: RAMP_LAV.shadow,
  tank: RAMP_LAV.base,
  waterTower: RAMP_RUST.base,
  dock: RAMP_RUST.base,
  glass: RAMP_GLASS.base,
  bodies: [
    RAMP_IND_BRICK.base,
    RAMP_IND_BRICK.light,
    RAMP_LAV.base,
    RAMP_LAV.light,
  ] as const,
} as const
