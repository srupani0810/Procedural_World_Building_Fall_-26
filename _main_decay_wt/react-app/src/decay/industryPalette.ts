/**
 * Industry Before — factory / warehouse / heavy / rail (see formPalette).
 */

import { FORM_PALETTES } from './formPalette.ts'

export const INDUSTRY_BEFORE = {
  brick: FORM_PALETTES.factory.lit,
  brickLight: FORM_PALETTES.factory.wallTones[1],
  concrete: FORM_PALETTES.factory.wallTones[2],
  concreteDark: FORM_PALETTES.factory.shadow,
  metal: FORM_PALETTES.railYard.shadow,
  metalDark: FORM_PALETTES.factory.shadow,
  roof: FORM_PALETTES.factory.roof,
  roofDeep: FORM_PALETTES.factory.extras.roofDeep ?? '#2E3E48',
  sawtooth: FORM_PALETTES.factory.roof,
  trim: FORM_PALETTES.factory.trim,
  fence: FORM_PALETTES.factory.shadow,
  track: FORM_PALETTES.railYard.extras.rail!,
  ballast: FORM_PALETTES.factory.roof,
  pipe: FORM_PALETTES.factory.shadow,
  tank: FORM_PALETTES.heavyPlant.extras.tank!,
  tankRust: FORM_PALETTES.heavyPlant.extras.tankRust ?? '#C9622E',
  waterTower: FORM_PALETTES.railYard.extras.tank!,
  dock: FORM_PALETTES.factory.shadow,
  /** Lit-cream glass (Stage 2b window tone). */
  glass: '#E8D4C0',
  smoke: FORM_PALETTES.factory.extras.smoke ?? '#E8DDC0',
  stack: FORM_PALETTES.factory.extras.stackLit!,
  stackSh: FORM_PALETTES.factory.extras.stackSh!,
  stackBand: FORM_PALETTES.factory.extras.stackBand!,
  bodies: FORM_PALETTES.factory.wallTones,
  warehouseBodies: FORM_PALETTES.warehouse.wallTones,
  heavyBodies: FORM_PALETTES.heavyPlant.wallTones,
  railBodies: FORM_PALETTES.railYard.wallTones,
} as const
