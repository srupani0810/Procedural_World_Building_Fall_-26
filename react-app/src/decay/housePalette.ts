/**
 * DECAY peak-city (“Before”) palette for detailed house parts.
 * Lille reference: terracotta brick, cream trim, slate roof, lilac glass.
 * After = same slots, deep/shadow of the same hue family.
 */

import {
  GLASS_LIT,
  RAMP_BRICK,
  RAMP_CREAM,
  RAMP_GLASS,
  RAMP_MAUVE,
  RAMP_OCHRE,
  RAMP_SLATE,
} from './decayPalette.ts'

export const HOUSE_BEFORE = {
  brick: RAMP_BRICK.base,
  plaster: RAMP_CREAM.base,
  concrete: RAMP_CREAM.shadow,
  stone: RAMP_CREAM.shadow,
  glassAmber: GLASS_LIT,
  glassDay: RAMP_GLASS.base,
  roof: RAMP_SLATE.base,
  cornice: RAMP_CREAM.base,
  parapet: RAMP_CREAM.light,
  stoop: RAMP_CREAM.base,
  trim: RAMP_CREAM.base,
  fence: RAMP_MAUVE.shadow,
  chimney: RAMP_BRICK.shadow,
  waterTank: RAMP_SLATE.light,
  /** Light brick / plaster body tones for walk-ups (pick by position). */
  walkupBodies: [
    RAMP_BRICK.light,
    RAMP_BRICK.base,
    RAMP_CREAM.base,
    RAMP_CREAM.shadow,
  ] as const,
  /** Accent door colors — pick by block position (no Math.random). */
  doors: [
    RAMP_MAUVE.base,
    RAMP_BRICK.shadow,
    RAMP_OCHRE.deep,
    RAMP_MAUVE.deep,
  ] as const,
} as const

/** After palette — same roles, deep / shadow of the same hue (no desat gray). */
export const HOUSE_AFTER = {
  brick: RAMP_BRICK.shadow,
  plaster: RAMP_CREAM.shadow,
  concrete: RAMP_CREAM.deep,
  stone: RAMP_CREAM.deep,
  glassAmber: RAMP_OCHRE.base,
  glassDay: RAMP_GLASS.deep,
  roof: RAMP_SLATE.deep,
  cornice: RAMP_CREAM.shadow,
  parapet: RAMP_CREAM.base,
  stoop: RAMP_CREAM.shadow,
  trim: RAMP_CREAM.shadow,
  fence: RAMP_MAUVE.deep,
  chimney: RAMP_BRICK.deep,
  waterTank: RAMP_SLATE.shadow,
  walkupBodies: [
    RAMP_BRICK.shadow,
    RAMP_BRICK.deep,
    RAMP_CREAM.shadow,
    RAMP_CREAM.deep,
  ] as const,
  doors: [
    RAMP_MAUVE.shadow,
    RAMP_BRICK.deep,
    RAMP_OCHRE.deep,
    RAMP_MAUVE.deep,
  ] as const,
} as const

export type HouseDoorColor = (typeof HOUSE_BEFORE.doors)[number]

/** Before → After pairs for deterministic Era blend (no Math.random). */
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
  [HOUSE_BEFORE.walkupBodies[0], HOUSE_AFTER.walkupBodies[0]],
  [HOUSE_BEFORE.walkupBodies[1], HOUSE_AFTER.walkupBodies[1]],
  [HOUSE_BEFORE.walkupBodies[2], HOUSE_AFTER.walkupBodies[2]],
  [HOUSE_BEFORE.walkupBodies[3], HOUSE_AFTER.walkupBodies[3]],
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

/**
 * Map a Lab vertex color from Before → After by nearest palette role, then
 * lerp by era (0 = exact Before, 1 = After). Unmatched custom tones shift
 * by the nearest pair's delta so Era still reads.
 */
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
