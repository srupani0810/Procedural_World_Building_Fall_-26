/**
 * Housing Before / After — storyboard typology bake hexes into vertex color.
 * Per-form wall tones live in formPalette.ts; this file holds shared extras.
 */

import {
  GLASS_LIT,
  RAMP_BRICK,
  RAMP_CREAM,
  RAMP_GLASS,
  RAMP_IND_BRICK,
  RAMP_MAUVE,
  RAMP_RUST,
  RAMP_SLATE,
} from './decayPalette.ts'
import { FORM_PALETTES } from './formPalette.ts'

export const HOUSE_BEFORE = {
  brick: FORM_PALETTES.row.lit,
  brickDeep: FORM_PALETTES.tenement.lit,
  plaster: FORM_PALETTES.civic.lit,
  concrete: FORM_PALETTES.civic.shadow,
  stone: FORM_PALETTES.civic.trim,
  glassAmber: GLASS_LIT,
  /** Lit cream — reads as a pane at mid distance. */
  glassDay: '#E8D4C0',
  /** Dark-teal glass for mid-rise / office grids. */
  glassTeal: '#4A7A88',
  roof: FORM_PALETTES.row.roof,
  cornice: FORM_PALETTES.row.trim,
  parapet: FORM_PALETTES.row.trim,
  stoop: FORM_PALETTES.row.trim,
  trim: FORM_PALETTES.row.trim,
  fence: FORM_PALETTES.row.extras.door!,
  chimney: FORM_PALETTES.tenement.extras.chimney!,
  waterTank: FORM_PALETTES.walkup.extras.tank!,
  /** Fire escape / iron — plum. */
  iron: FORM_PALETTES.walkup.extras.fireEscape!,
  walkupBodies: FORM_PALETTES.walkup.wallTones,
  rowBodies: FORM_PALETTES.row.wallTones,
  tenementBodies: FORM_PALETTES.tenement.wallTones,
  doors: [
    FORM_PALETTES.row.extras.door!,
    RAMP_MAUVE.base,
    RAMP_BRICK.shadow,
    RAMP_MAUVE.deep,
  ] as const,
} as const

export const HOUSE_AFTER = {
  brick: FORM_PALETTES.row.shadow,
  brickDeep: FORM_PALETTES.tenement.shadow,
  plaster: FORM_PALETTES.civic.shadow,
  concrete: RAMP_CREAM.deep,
  stone: RAMP_CREAM.deep,
  glassAmber: RAMP_GLASS.deep,
  glassDay: RAMP_GLASS.deep,
  roof: RAMP_SLATE.deep,
  cornice: RAMP_CREAM.shadow,
  parapet: RAMP_CREAM.base,
  stoop: RAMP_CREAM.shadow,
  trim: RAMP_CREAM.shadow,
  fence: RAMP_MAUVE.deep,
  chimney: RAMP_IND_BRICK.shadow,
  waterTank: RAMP_RUST.deep,
  iron: RAMP_RUST.base,
  walkupBodies: [
    FORM_PALETTES.walkup.shadow,
    FORM_PALETTES.row.shadow,
    RAMP_RUST.shadow,
  ] as const,
  doors: [
    RAMP_MAUVE.shadow,
    RAMP_MAUVE.deep,
    RAMP_BRICK.deep,
    RAMP_MAUVE.deep,
  ] as const,
} as const

export type HouseDoorColor = (typeof HOUSE_BEFORE.doors)[number]

const HOUSE_ERA_PAIRS: ReadonlyArray<readonly [string, string]> = [
  [HOUSE_BEFORE.brick, HOUSE_AFTER.brick],
  [HOUSE_BEFORE.plaster, HOUSE_AFTER.plaster],
  [HOUSE_BEFORE.concrete, HOUSE_AFTER.concrete],
  [HOUSE_BEFORE.stone, HOUSE_AFTER.stone],
  [HOUSE_BEFORE.glassAmber, HOUSE_AFTER.glassAmber],
  [HOUSE_BEFORE.glassDay, HOUSE_AFTER.glassDay],
  [HOUSE_BEFORE.roof, HOUSE_AFTER.roof],
  [HOUSE_BEFORE.cornice, HOUSE_AFTER.cornice],
  [HOUSE_BEFORE.parapet, HOUSE_AFTER.parapet],
  [HOUSE_BEFORE.stoop, HOUSE_AFTER.stoop],
  [HOUSE_BEFORE.trim, HOUSE_AFTER.trim],
  [HOUSE_BEFORE.fence, HOUSE_AFTER.fence],
  [HOUSE_BEFORE.chimney, HOUSE_AFTER.chimney],
  [HOUSE_BEFORE.waterTank, HOUSE_AFTER.waterTank],
  [HOUSE_BEFORE.iron, HOUSE_AFTER.iron],
  [HOUSE_BEFORE.walkupBodies[0], HOUSE_AFTER.walkupBodies[0]],
  [HOUSE_BEFORE.walkupBodies[1], HOUSE_AFTER.walkupBodies[1]],
  [HOUSE_BEFORE.walkupBodies[2], HOUSE_AFTER.walkupBodies[2]],
  [HOUSE_BEFORE.doors[0], HOUSE_AFTER.doors[0]],
  [HOUSE_BEFORE.doors[1], HOUSE_AFTER.doors[1]],
  [HOUSE_BEFORE.doors[2], HOUSE_AFTER.doors[2]],
  [HOUSE_BEFORE.doors[3], HOUSE_AFTER.doors[3]],
]

function hexToUnitRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255,
  ]
}

export function blendHouseRgbByEra(
  r: number,
  g: number,
  b: number,
  era: number,
): [number, number, number] {
  const t = era <= 0 ? 0 : era >= 1 ? 1 : era
  if (t === 0) return [r, g, b]
  let best = 0
  let bestD = Infinity
  for (let i = 0; i < HOUSE_ERA_PAIRS.length; i++) {
    const [br, bg, bb] = hexToUnitRgb(HOUSE_ERA_PAIRS[i]![0])
    const d = (r - br) * (r - br) + (g - bg) * (g - bg) + (b - bb) * (b - bb)
    if (d < bestD) {
      bestD = d
      best = i
    }
  }
  const pair = HOUSE_ERA_PAIRS[best]!
  const before = hexToUnitRgb(pair[0])
  const after = hexToUnitRgb(pair[1])
  const outR = r + (after[0] - before[0]) * t
  const outG = g + (after[1] - before[1]) * t
  const outB = b + (after[2] - before[2]) * t
  return [
    outR < 0 ? 0 : outR > 1 ? 1 : outR,
    outG < 0 ? 0 : outG > 1 ? 1 : outG,
    outB < 0 ? 0 : outB > 1 ? 1 : outB,
  ]
}
