/**
 * Industry Before — factory / warehouse / heavy / rail (see formPalette).
 */

import { RAMP_GLASS } from './decayPalette.ts'
import { FORM_PALETTES } from './formPalette.ts'

export const INDUSTRY_BEFORE = {
  brick: FORM_PALETTES.factory.lit,
  brickLight: FORM_PALETTES.factory.wallTones[1],
  concrete: FORM_PALETTES.warehouse.wallTones[2],
  concreteDark: FORM_PALETTES.warehouse.lit,
  metal: FORM_PALETTES.railYard.lit,
  metalDark: FORM_PALETTES.railYard.shadow,
  roof: FORM_PALETTES.warehouse.roof,
  sawtooth: FORM_PALETTES.factory.roof,
  trim: FORM_PALETTES.factory.trim,
  fence: FORM_PALETTES.railYard.shadow,
  track: FORM_PALETTES.railYard.extras.rail!,
  ballast: FORM_PALETTES.warehouse.roof,
  pipe: FORM_PALETTES.railYard.shadow,
  tank: FORM_PALETTES.heavyPlant.extras.tank!,
  waterTower: FORM_PALETTES.railYard.extras.tank!,
  dock: FORM_PALETTES.railYard.extras.rail!,
  glass: RAMP_GLASS.base,
  stack: FORM_PALETTES.factory.extras.stackLit!,
  stackSh: FORM_PALETTES.factory.extras.stackSh!,
  stackBand: FORM_PALETTES.factory.extras.stackBand!,
  bodies: FORM_PALETTES.factory.wallTones,
  warehouseBodies: FORM_PALETTES.warehouse.wallTones,
  heavyBodies: FORM_PALETTES.heavyPlant.wallTones,
  railBodies: FORM_PALETTES.railYard.wallTones,
} as const
