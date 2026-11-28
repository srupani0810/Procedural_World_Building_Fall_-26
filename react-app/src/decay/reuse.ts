/**
 * Phase 2 claim-and-adopt — stacked uses on floor bands (shader only).
 * Deterministic. Never removes the shell. No Math.random.
 */

import type { BuildingInstance } from './buildings.ts'
import type { PlotCityFields } from './cityFields.ts'
import { vacateNoise01 } from './timeline.ts'

export type ShellForm =
  | 'factory'
  | 'warehouse'
  | 'heavy'
  | 'rail'
  | 'tenement'
  | 'walkup'
  | 'row'
  | 'cornerShop'
  | 'mainBlock'
  | 'downtownBlock'
  | 'officeTower'
  | 'civic'
  | 'other'

export type ReuseUse =
  | 'makerSpace'
  | 'artistStudios'
  | 'communityWorkshop'
  | 'marketHall'
  | 'storageCoop'
  | 'loftHousing'
  | 'salvageYard'
  | 'solarHub'
  | 'sharedHousing'
  | 'communityKitchen'
  | 'homeRepair'
  | 'familyHome'
  | 'popupMarket'
  | 'clinicRoom'
  | 'communityCenter'
  | 'railMarket'
  | 'freightDepot'

/** Ground / middle / top of the leftover shell. */
export type FloorBand = 'ground' | 'middle' | 'top'

export const BAND_ORDER: FloorBand[] = ['ground', 'middle', 'top']

export const MAX_STACKS = 3

export const USE_LABEL: Record<ReuseUse, string> = {
  makerSpace: 'Maker space',
  artistStudios: 'Studios',
  communityWorkshop: 'Workshop',
  marketHall: 'Market hall',
  storageCoop: 'Storage co-op',
  loftHousing: 'Loft housing',
  salvageYard: 'Salvage yard',
  solarHub: 'Solar hub',
  sharedHousing: 'Shared housing',
  communityKitchen: 'Community kitchen',
  homeRepair: 'Home repair',
  familyHome: 'Family home',
  popupMarket: 'Pop-up market',
  clinicRoom: 'Clinic / school',
  communityCenter: 'Community center',
  railMarket: 'Market',
  freightDepot: 'Freight depot',
}

export const BAND_LABEL: Record<FloorBand, string> = {
  ground: 'ground',
  middle: 'middle',
  top: 'top',
}

export const FORM_LABEL: Record<ShellForm, string> = {
  factory: 'Factory',
  warehouse: 'Warehouse',
  heavy: 'Heavy plant',
  rail: 'Rail yard',
  tenement: 'Tenement',
  walkup: 'Walk-up',
  row: 'Row house',
  cornerShop: 'Corner shop',
  mainBlock: 'Main block',
  downtownBlock: 'Downtown block',
  officeTower: 'Office tower',
  civic: 'Civic',
  other: 'Building',
}

export const USES_FOR_FORM: Record<ShellForm, ReuseUse[]> = {
  factory: ['makerSpace', 'artistStudios', 'communityWorkshop'],
  warehouse: ['marketHall', 'storageCoop', 'loftHousing'],
  heavy: ['salvageYard', 'solarHub'],
  rail: ['railMarket', 'freightDepot'],
  tenement: ['sharedHousing', 'communityKitchen'],
  walkup: ['sharedHousing', 'communityKitchen'],
  row: ['homeRepair', 'familyHome'],
  cornerShop: ['popupMarket', 'clinicRoom'],
  mainBlock: ['popupMarket', 'clinicRoom'],
  downtownBlock: ['popupMarket', 'clinicRoom'],
  officeTower: ['sharedHousing', 'communityCenter'],
  civic: ['communityCenter'],
  other: ['makerSpace', 'popupMarket', 'sharedHousing'],
}

/** Shader tint class: 1 amber housing · 2 cool workshop · 3 orange market. */
export type UseTintClass = 1 | 2 | 3

export function useTintClass(use: ReuseUse): UseTintClass {
  if (
    use === 'loftHousing' ||
    use === 'sharedHousing' ||
    use === 'familyHome' ||
    use === 'homeRepair'
  ) {
    return 1
  }
  if (
    use === 'marketHall' ||
    use === 'popupMarket' ||
    use === 'railMarket' ||
    use === 'communityKitchen' ||
    use === 'clinicRoom' ||
    use === 'communityCenter'
  ) {
    return 3
  }
  return 2
}

export function shellFormOf(b: BuildingInstance): ShellForm {
  if (b.industryKind === 'factory') return 'factory'
  if (b.industryKind === 'warehouse') return 'warehouse'
  if (b.industryKind === 'heavy') return 'heavy'
  if (b.industryKind === 'rail') return 'rail'
  if (b.housingKind === 'tenement') return 'tenement'
  if (b.housingKind === 'walkup') return 'walkup'
  if (b.housingKind === 'row') return 'row'
  if (b.commerceKind === 'cornerShop') return 'cornerShop'
  if (b.commerceKind === 'mainBlock') return 'mainBlock'
  if (b.commerceKind === 'downtownBlock') return 'downtownBlock'
  if (b.commerceKind === 'officeTower') return 'officeTower'
  if (b.landUse === 'civic') return 'civic'
  if (b.landUse === 'industry') return 'factory'
  if (b.landUse === 'commerce') return 'mainBlock'
  if (b.landUse === 'housing') return 'row'
  return 'other'
}

export function defaultUseFor(
  form: ShellForm,
  fields?: PlotCityFields | null,
  sizeField = 0.5,
): ReuseUse {
  const opts = USES_FOR_FORM[form]
  if (opts.length === 1) return opts[0]!
  const c = fields?.centrality ?? 0.5
  const r = fields?.roadAccess ?? 0.5
  const s = Math.max(0, Math.min(1, sizeField))
  const score = c * 0.45 + r * 0.35 + (1 - s) * 0.2
  if (opts.length === 2) return score >= 0.48 ? opts[0]! : opts[1]!
  if (score >= 0.58) return opts[0]!
  if (score >= 0.38) return opts[1]!
  return opts[2] ?? opts[1]!
}

export function nextStackUse(form: ShellForm, used: ReuseUse[]): ReuseUse {
  const opts = USES_FOR_FORM[form]
  for (const u of opts) {
    if (!used.includes(u)) return u
  }
  return opts[used.length % opts.length]!
}

export type BandUse = {
  band: FloorBand
  use: ReuseUse
}

export type ShellClaim = {
  plotId: number
  form: ShellForm
  /** Up to 3 uses, each on its own floor band. */
  bands: BandUse[]
  claimTime: number
}

/** Add one use on the next free band (ground → middle → top). */
export function addBandUse(
  form: ShellForm,
  existing: BandUse[],
  fields?: PlotCityFields | null,
  sizeField = 0.5,
): BandUse | null {
  if (existing.length >= MAX_STACKS) return null
  const taken = new Set(existing.map((e) => e.band))
  const band = BAND_ORDER.find((b) => !taken.has(b))
  if (!band) return null
  const used = existing.map((e) => e.use)
  const use =
    existing.length === 0
      ? defaultUseFor(form, fields, sizeField)
      : nextStackUse(form, used)
  return { band, use }
}

export function formatReuseTooltip(form: ShellForm, bands: BandUse[]): string {
  if (bands.length === 0) return FORM_LABEL[form]
  const parts = bands.map(
    (b, i) =>
      `${i === 0 ? '' : ''}${USE_LABEL[b.use]} (${BAND_LABEL[b.band]})`,
  )
  return `${FORM_LABEL[form]} → ${parts.join(', ')}`
}

/** Per-instance shader attrs: tint class 0–3 for ground/middle/top. */
export function claimBandAttrs(claim: ShellClaim | undefined): {
  g: number
  m: number
  t: number
} {
  const o = { g: 0, m: 0, t: 0 }
  if (!claim) return o
  for (const b of claim.bands) {
    const tint = useTintClass(b.use)
    if (b.band === 'ground') o.g = tint
    else if (b.band === 'middle') o.m = tint
    else o.t = tint
  }
  return o
}

/** Map relative height 0–1 to floor band. */
export function bandAtRelY(relY: number): FloorBand {
  if (relY < 0.34) return 'ground'
  if (relY < 0.67) return 'middle'
  return 'top'
}

export function isBandClaimed(
  claim: ShellClaim | undefined,
  band: FloorBand,
): boolean {
  if (!claim) return false
  return claim.bands.some((b) => b.band === band)
}

export type ClaimStats = {
  claimed: number
  with1: number
  with2: number
  with3: number
  byBand: { ground: number; middle: number; top: number }
}

export function claimStatsOf(claims: ShellClaim[]): ClaimStats {
  const byBand = { ground: 0, middle: 0, top: 0 }
  let with1 = 0
  let with2 = 0
  let with3 = 0
  for (const c of claims) {
    const n = c.bands.length
    if (n === 1) with1 += 1
    else if (n === 2) with2 += 1
    else if (n >= 3) with3 += 1
    for (const b of c.bands) byBand[b.band] += 1
  }
  return { claimed: claims.length, with1, with2, with3, byBand }
}

export function pickClaimsByRule(
  candidates: {
    plotId: number
    form: ShellForm
    x: number
    z: number
    centrality: number
    roadAccess: number
  }[],
  halfExtent: number,
  count = 48,
): number[] {
  if (candidates.length === 0) return []
  const ranked = candidates.map((c) => {
    const rim = Math.min(1, Math.hypot(c.x, c.z) / Math.max(1, halfExtent))
    const noise = vacateNoise01(c.plotId, 91)
    const score =
      c.centrality * 0.4 +
      c.roadAccess * 0.35 +
      (1 - rim) * 0.18 +
      noise * 0.07
    return { plotId: c.plotId, score }
  })
  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    return a.plotId - b.plotId
  })
  const n = Math.min(count, ranked.length)
  const out: number[] = []
  for (let i = 0; i < n; i++) out.push(ranked[i]!.plotId)
  return out
}
