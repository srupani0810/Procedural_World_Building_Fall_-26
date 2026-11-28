/**
 * DECAY peak-city (“Before”) palette for industry / yard forms.
 * Dark brick + lavender corrugated walls, slate roofs.
 */

import {
  RAMP_CORRUGATED,
  RAMP_CREAM,
  RAMP_GLASS,
  RAMP_INDUSTRY_BRICK,
  RAMP_MAUVE,
  RAMP_RUST,
  RAMP_SLATE,
} from './decayPalette.ts'

export const INDUSTRY_BEFORE = {
  brick: RAMP_INDUSTRY_BRICK.base,
  brickLight: RAMP_INDUSTRY_BRICK.light,
  concrete: RAMP_CORRUGATED.light,
  concreteDark: RAMP_CORRUGATED.base,
  metal: RAMP_CORRUGATED.base,
  metalDark: RAMP_CORRUGATED.deep,
  roof: RAMP_SLATE.base,
  sawtooth: RAMP_CORRUGATED.light,
  trim: RAMP_CREAM.base,
  fence: RAMP_CORRUGATED.shadow,
  track: RAMP_SLATE.deep,
  ballast: RAMP_SLATE.shadow,
  pipe: RAMP_CORRUGATED.shadow,
  tank: RAMP_CORRUGATED.base,
  waterTower: RAMP_CORRUGATED.shadow,
  dock: RAMP_RUST.base,
  glass: RAMP_GLASS.base,
  bodies: [
    RAMP_INDUSTRY_BRICK.base,
    RAMP_INDUSTRY_BRICK.light,
    RAMP_CORRUGATED.base,
    RAMP_CORRUGATED.light,
  ] as const,
} as const
