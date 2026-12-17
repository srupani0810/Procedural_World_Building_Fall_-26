/**
 * DECAY industry / yard parts kit — unit footprint space (same as house parts).
 * X = width, Z = depth (−Z street), Y = stories. No Math.random.
 * Illustration read: banded stacks, sawtooth glazing, ochre tanks, dock sheds.
 */

import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Matrix4,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { INDUSTRY_BEFORE } from './industryPalette.ts'

/** Lit cream pane — Stage 2b / Stage 4 window bake. */
export const IND_GLASS = INDUSTRY_BEFORE.glass

const _m = new Matrix4()
const _c = new Color()

function paint(geo: BufferGeometry, hex: string) {
  const n = geo.getAttribute('position').count
  const col = new Float32BufferAttribute(n * 3, 3)
  _c.set(hex)
  for (let i = 0; i < n; i++) col.setXYZ(i, _c.r, _c.g, _c.b)
  geo.setAttribute('color', col)
  return geo
}

export function indBox(
  sx: number,
  sy: number,
  sz: number,
  hex: string,
  tx: number,
  ty: number,
  tz: number,
): BufferGeometry {
  const g = new BoxGeometry(Math.max(0.03, sx), Math.max(0.03, sy), Math.max(0.03, sz))
  _m.makeTranslation(tx, ty, tz)
  g.applyMatrix4(_m)
  return paint(g, hex)
}

export function indWallMass(stories: number, hex: string): BufferGeometry {
  return indBox(1, stories, 0.72, hex, 0, stories * 0.5, -0.05)
}

/** Cream belt / cornice — storyboard trim on indBrick / lav shells. */
export function indBoxTrimBelt(stories: number): BufferGeometry {
  return indBox(1.04, 0.08, 0.76, INDUSTRY_BEFORE.trim, 0, stories * 0.55, -0.05)
}

/**
 * Saw-tooth roof — angled ribs + lit-cream glazing on the vertical faces.
 * Readable at Illustration mid zoom (half distance).
 */
export function indSawtoothRoof(stories: number, bays = 4): BufferGeometry[] {
  const out: BufferGeometry[] = []
  const bayW = 1 / bays
  const y0 = stories
  for (let i = 0; i < bays; i++) {
    const x = -0.5 + bayW * (i + 0.5)
    // Thick angled rib — slate.
    const slab = new BoxGeometry(bayW * 0.92, 0.1, 0.78)
    paint(slab, INDUSTRY_BEFORE.roof)
    slab.applyMatrix4(
      new Matrix4()
        .makeTranslation(x, y0 + 0.32, -0.02)
        .multiply(new Matrix4().makeRotationZ(0.62)),
    )
    out.push(slab)
    // Lit glazing on the near-vertical face of each tooth.
    const glass = new BoxGeometry(0.09, 0.48, 0.72)
    paint(glass, IND_GLASS)
    glass.applyMatrix4(
      new Matrix4()
        .makeTranslation(x - bayW * 0.4, y0 + 0.3, -0.02)
        .multiply(new Matrix4().makeRotationZ(0.05)),
    )
    out.push(glass)
  }
  return out
}

/** Plain shed / flat roof deck. */
export function indShedRoof(stories: number): BufferGeometry {
  return indBox(1.04, 0.08, 0.78, INDUSTRY_BEFORE.roof, 0, stories + 0.04, -0.05)
}

/** Flat roof + cream cornice / parapet (factory without sawtooth). */
export function indFlatCorniceRoof(stories: number): BufferGeometry[] {
  return [
    indBox(1.02, 0.06, 0.76, INDUSTRY_BEFORE.roofDeep, 0, stories + 0.03, -0.05),
    indBox(1.08, 0.1, 0.82, INDUSTRY_BEFORE.trim, 0, stories + 0.12, -0.05),
  ]
}

/** Paint stack ramp: New factory brick lit/shadow (same-hue, never gray). */
function paintIndBrickRamp(geo: BufferGeometry): BufferGeometry {
  const pos = geo.getAttribute('position')
  const nor = geo.getAttribute('normal')
  const n = pos.count
  const col = new Float32BufferAttribute(n * 3, 3)
  const lit = new Color(INDUSTRY_BEFORE.stack)
  const shadow = new Color(INDUSTRY_BEFORE.stackSh)
  const deep = new Color(INDUSTRY_BEFORE.stackSh)
  for (let i = 0; i < n; i++) {
    const nx = nor.getX(i)
    const nz = nor.getZ(i)
    const t = Math.max(0, Math.min(1, 0.5 + 0.5 * (nx * 0.75 + nz * 0.35)))
    _c.copy(shadow).lerp(lit, t)
    if (_c.r < deep.r) _c.r = deep.r
    if (_c.g < deep.g) _c.g = deep.g
    if (_c.b < deep.b) _c.b = deep.b
    col.setXYZ(i, _c.r, _c.g, _c.b)
  }
  geo.setAttribute('color', col)
  return geo
}

/**
 * Tall tapered banded smokestack — 3 shaft steps + 2–3 cream bands near the top.
 * Height in story units above the roof plane.
 */
export function indBandedStack(
  stories: number,
  x: number,
  z: number,
  height = 4.2,
  bands = 3,
): BufferGeometry {
  const parts: BufferGeometry[] = []
  const y0 = stories
  // Three tapered shaft segments (boxes) — tall illustration stack.
  const segs = [
    { h: height * 0.4, w: 0.2, y: y0 + height * 0.2 },
    { h: height * 0.32, w: 0.16, y: y0 + height * 0.56 },
    { h: height * 0.28, w: 0.12, y: y0 + height * 0.86 },
  ]
  for (const s of segs) {
    const g = new BoxGeometry(s.w, s.h, s.w)
    _m.makeTranslation(x, s.y, z)
    g.applyMatrix4(_m)
    parts.push(paintIndBrickRamp(g))
  }
  const nBands = Math.max(2, Math.min(3, bands))
  for (let i = 0; i < nBands; i++) {
    const t = 0.58 + i * 0.12
    const w = 0.22 - i * 0.018
    parts.push(indBox(w, 0.1, w, INDUSTRY_BEFORE.stackBand, x, y0 + height * t, z))
  }
  // Cap lip.
  parts.push(indBox(0.14, 0.06, 0.14, INDUSTRY_BEFORE.trim, x, y0 + height + 0.03, z))
  const merged = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  return merged ?? indBox(0.14, height, 0.14, INDUSTRY_BEFORE.stack, x, y0 + height * 0.5, z)
}

/** @deprecated alias — prefer indBandedStack. */
export function indStack(
  stories: number,
  x: number,
  z: number,
  height = 2.8,
): BufferGeometry {
  return indBandedStack(stories, x, z, Math.max(3.2, height), 3)
}

/**
 * Round storage tank — low-segment cylinder + flat or dome top.
 * Ochre / tank color from palette.
 */
export function indRoundTank(
  stories: number,
  x: number,
  z: number,
  opts?: { h?: number; r?: number; dome?: boolean; hex?: string },
): BufferGeometry {
  const h = opts?.h ?? 0.72
  const r = opts?.r ?? 0.22
  const hex = opts?.hex ?? INDUSTRY_BEFORE.tank
  const yBase = 0.1
  const body = new CylinderGeometry(r, r * 1.02, h, 8, 1, false)
  paint(body, hex)
  body.applyMatrix4(_m.makeTranslation(x, yBase + h * 0.5, z))
  const parts: BufferGeometry[] = [body]
  if (opts?.dome) {
    const dome = new CylinderGeometry(r * 0.55, r, 0.14, 8, 1, false)
    paint(dome, hex)
    dome.applyMatrix4(_m.makeTranslation(x, yBase + h + 0.06, z))
    parts.push(dome)
  } else {
    parts.push(indBox(r * 2.1, 0.04, r * 2.1, INDUSTRY_BEFORE.trim, x, yBase + h + 0.02, z))
  }
  // Short stilts so the tank reads as equipment, not a floating blob.
  parts.push(indBox(0.04, yBase + 0.02, 0.04, INDUSTRY_BEFORE.metalDark, x - r * 0.6, yBase * 0.5, z - r * 0.6))
  parts.push(indBox(0.04, yBase + 0.02, 0.04, INDUSTRY_BEFORE.metalDark, x + r * 0.6, yBase * 0.5, z + r * 0.6))
  void stories
  const merged = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  return merged ?? indBox(r * 2, h, r * 2, hex, x, yBase + h * 0.5, z)
}

/** Process tank — legacy box tank (kept for mid-LOD cheap stand-in). */
export function indTank(stories: number): BufferGeometry {
  return indRoundTank(stories, -0.28, 0.28, { h: 0.5, r: 0.16, dome: true })
}

/** Cluster of 2–3 round tanks (heavy plant) — ochre + rust from yard rule. */
export function indTankCluster(stories: number, count = 3): BufferGeometry[] {
  const n = Math.max(1, Math.min(3, count))
  const specs = [
    { x: -0.34, z: 0.3, h: 0.78, r: 0.2, dome: true, hex: INDUSTRY_BEFORE.tank },
    { x: -0.06, z: 0.36, h: 0.62, r: 0.16, dome: false, hex: INDUSTRY_BEFORE.tankRust },
    { x: 0.22, z: 0.28, h: 0.58, r: 0.15, dome: true, hex: INDUSTRY_BEFORE.tank },
  ]
  return specs.slice(0, n).map((s) =>
    indRoundTank(stories, s.x, s.z, { h: s.h, r: s.r, dome: s.dome, hex: s.hex }),
  )
}

/** Yard fence collision — matches the three fence boxes in indLoadingYard. */
export const INDUSTRY_YARD_FENCE = [
  { lx: 0, lz: 0.85, sx: 0.92, sz: 0.04 },
  { lx: -0.46, lz: 0.58, sx: 0.04, sz: 0.5 },
  { lx: 0.46, lz: 0.58, sx: 0.04, sz: 0.5 },
] as const

export function industryYardFenceSolids(): {
  lx: number
  lz: number
  sx: number
  sz: number
}[] {
  return INDUSTRY_YARD_FENCE.map((f) => ({ lx: f.lx, lz: f.lz, sx: f.sx, sz: f.sz }))
}

/** Fenced loading yard behind the hall (+Z). */
export function indLoadingYard(): BufferGeometry[] {
  const y = 0.12
  const fenceH = 0.28
  const [back, left, right] = INDUSTRY_YARD_FENCE
  return [
    indBox(0.95, 0.04, 0.95, INDUSTRY_BEFORE.ballast, 0, 0.02, 0.42),
    indBox(back!.sx, fenceH, back!.sz, INDUSTRY_BEFORE.fence, back!.lx, y + fenceH * 0.5, back!.lz),
    indBox(left!.sx, fenceH, left!.sz, INDUSTRY_BEFORE.fence, left!.lx, y + fenceH * 0.5, left!.lz),
    indBox(right!.sx, fenceH, right!.sz, INDUSTRY_BEFORE.fence, right!.lx, y + fenceH * 0.5, right!.lz),
  ]
}

/** Loading docks / dock doors along −Z. */
export function indLoadingDocks(count = 3): BufferGeometry[] {
  const out: BufferGeometry[] = []
  const span = 0.85
  const step = span / Math.max(1, count)
  for (let i = 0; i < count; i++) {
    const x = -span * 0.5 + step * (i + 0.5)
    out.push(indBox(0.2, 0.42, 0.04, INDUSTRY_BEFORE.dock, x, 0.28, -0.42))
    out.push(indBox(0.22, 0.06, 0.1, INDUSTRY_BEFORE.trim, x, 0.52, -0.4))
    out.push(indBox(0.24, 0.06, 0.14, INDUSTRY_BEFORE.concrete, x, 0.05, -0.48))
  }
  return out
}

/**
 * Low shed annex — attached low mass with 2–3 dock doors on the long side.
 * Sits toward +Z / side so the main hall still reads.
 */
export function indLowShed(
  bodyHex: string,
  docks = 3,
): BufferGeometry[] {
  const h = 0.85
  const parts: BufferGeometry[] = [
    indBox(0.95, h, 0.38, bodyHex, 0, h * 0.5, 0.42),
    indBox(0.98, 0.06, 0.42, INDUSTRY_BEFORE.roof, 0, h + 0.03, 0.42),
  ]
  const span = 0.78
  const n = Math.max(0, Math.min(3, docks))
  if (n > 0) {
    const step = span / n
    for (let i = 0; i < n; i++) {
      const x = -span * 0.5 + step * (i + 0.5)
      parts.push(indBox(0.18, 0.38, 0.04, INDUSTRY_BEFORE.dock, x, 0.28, 0.22))
    }
  }
  return parts
}

/** Horizontal / vertical pipes (heavy plant). */
export function indPipes(stories: number): BufferGeometry[] {
  return [
    indBox(0.7, 0.06, 0.06, INDUSTRY_BEFORE.pipe, 0.05, stories * 0.55, 0.28),
    indBox(0.06, stories * 0.7, 0.06, INDUSTRY_BEFORE.pipe, 0.35, stories * 0.4, 0.28),
    indBox(0.5, 0.05, 0.05, INDUSTRY_BEFORE.pipe, -0.1, stories * 0.75, 0.22),
  ]
}

/** Thin gantry / pipe bridge — cheap link (one box). */
export function indGantryBridge(stories: number): BufferGeometry {
  const y = Math.max(1.1, stories * 0.65)
  return indBox(0.55, 0.05, 0.05, INDUSTRY_BEFORE.pipe, 0.05, y, 0.38)
}

/** Flat rail pad. */
export function indRailPad(): BufferGeometry {
  return indBox(1.1, 0.08, 1.05, INDUSTRY_BEFORE.ballast, 0, 0.04, 0)
}

/** Parallel tracks along X. */
export function indTracks(n = 4): BufferGeometry[] {
  const out: BufferGeometry[] = []
  const span = 0.72
  const step = span / Math.max(1, n - 1)
  for (let i = 0; i < n; i++) {
    const z = -span * 0.5 + i * step
    out.push(indBox(1.05, 0.03, 0.06, INDUSTRY_BEFORE.track, 0, 0.1, z))
    out.push(indBox(1.05, 0.02, 0.02, INDUSTRY_BEFORE.metalDark, 0, 0.12, z - 0.02))
    out.push(indBox(1.05, 0.02, 0.02, INDUSTRY_BEFORE.metalDark, 0, 0.12, z + 0.02))
  }
  return out
}

/**
 * Water tower for rail yard — tank on four legs (ground or roof).
 */
export function indWaterTower(stories = 1, ground = false): BufferGeometry[] {
  const baseY = ground ? 0.02 : Math.max(1, stories)
  const x = ground ? 0.38 : 0.12
  const z = ground ? 0.28 : 0.05
  const legH = ground ? 0.55 : 0.28
  const tankH = 0.28
  const r = 0.08
  return [
    indBox(0.05, legH, 0.05, INDUSTRY_BEFORE.metalDark, x - r, baseY + legH * 0.5, z - r),
    indBox(0.05, legH, 0.05, INDUSTRY_BEFORE.metalDark, x + r, baseY + legH * 0.5, z - r),
    indBox(0.05, legH, 0.05, INDUSTRY_BEFORE.metalDark, x - r, baseY + legH * 0.5, z + r),
    indBox(0.05, legH, 0.05, INDUSTRY_BEFORE.metalDark, x + r, baseY + legH * 0.5, z + r),
    indBox(0.28, tankH, 0.28, INDUSTRY_BEFORE.waterTower, x, baseY + legH + tankH * 0.5, z),
    indBox(0.32, 0.04, 0.32, INDUSTRY_BEFORE.roofDeep, x, baseY + legH + tankH + 0.02, z),
  ]
}

/** Track bumpers / siding stops along ±X. */
export function indTrackBumpers(n = 2): BufferGeometry[] {
  const out: BufferGeometry[] = []
  const count = Math.max(1, Math.min(4, n))
  for (let i = 0; i < count; i++) {
    const z = -0.28 + i * (0.56 / Math.max(1, count - 1 || 1))
    out.push(indBox(0.08, 0.16, 0.1, INDUSTRY_BEFORE.metalDark, -0.52, 0.12, z))
    out.push(indBox(0.08, 0.16, 0.1, INDUSTRY_BEFORE.metalDark, 0.52, 0.12, z))
  }
  return out
}

/** Ground-level round tank for rail (instead of roof tower). */
export function indRailGroundTank(): BufferGeometry {
  return indRoundTank(1, 0.32, 0.2, {
    h: 0.48,
    r: 0.16,
    dome: true,
    hex: INDUSTRY_BEFORE.waterTower,
  })
}

/**
 * Rail equipment building — dominant mass so the yard reads as a shell.
 */
export function indRailShed(
  stories = 1,
  bodyHex: string = INDUSTRY_BEFORE.brick,
): BufferGeometry[] {
  const h = Math.max(1, stories)
  const wall = indBox(0.85, h, 0.7, bodyHex, 0, h * 0.5, 0)
  const roof = indBox(0.9, 0.07, 0.74, INDUSTRY_BEFORE.roof, 0, h + 0.035, 0)
  const door = indBox(0.22, 0.48, 0.04, INDUSTRY_BEFORE.trim, 0, 0.28, -0.36)
  return [wall, roof, door]
}

/** Sparse high windows (warehouse). */
export function indEndWindows(stories: number): BufferGeometry[] {
  const out: BufferGeometry[] = []
  const rows = Math.max(1, Math.min(3, Math.round(stories)))
  for (let r = 0; r < rows; r++) {
    const y = Math.max(0.55, stories * 0.55) + r * 0.35
    if (y > stories - 0.12) continue
    out.push(indBox(0.03, 0.22, 0.12, IND_GLASS, -0.51, y, -0.08))
    out.push(indBox(0.03, 0.22, 0.12, IND_GLASS, 0.51, y, -0.08))
    out.push(indBox(0.04, 0.03, 0.14, INDUSTRY_BEFORE.trim, -0.51, y - 0.13, -0.08))
    out.push(indBox(0.04, 0.03, 0.14, INDUSTRY_BEFORE.trim, 0.51, y - 0.13, -0.08))
  }
  return out
}

/**
 * Tall window grid on every wall face — Stage 2b rule bake:
 * columns from frontage÷bayWidth (capped), rows from stories.
 * Lit-cream glass + trim sills.
 */
export function indAllFaceWindows(
  stories: number,
  cols = 4,
  rowsPerStory = 1,
): BufferGeometry[] {
  const out: BufferGeometry[] = []
  const nCols = Math.max(2, Math.min(6, cols))
  const spanX = 0.82
  const spanZ = 0.58
  const stepX = spanX / nCols
  const stepZ = spanZ / Math.max(2, Math.min(4, nCols - 1))
  const w = 0.1
  const h = 0.32
  const faceZ = -0.42
  const backZ = 0.32
  for (let s = 0; s < stories; s++) {
    for (let r = 0; r < rowsPerStory; r++) {
      const y = 0.38 + s * 1 + r * 0.48
      if (y > stories - 0.12) continue
      for (let i = 0; i < nCols; i++) {
        const x = -spanX * 0.5 + stepX * (i + 0.5)
        // Front (−Z) and back (+Z)
        out.push(indBox(w, h, 0.03, IND_GLASS, x, y, faceZ))
        out.push(indBox(w + 0.02, 0.035, 0.04, INDUSTRY_BEFORE.trim, x, y - h * 0.52, faceZ - 0.01))
        out.push(indBox(w, h, 0.03, IND_GLASS, x, y, backZ))
        out.push(indBox(w + 0.02, 0.035, 0.04, INDUSTRY_BEFORE.trim, x, y - h * 0.52, backZ + 0.01))
      }
      // Ends (±X)
      const endCols = Math.max(2, Math.min(3, nCols - 1))
      for (let i = 0; i < endCols; i++) {
        const z = -spanZ * 0.5 + stepZ * (i + 0.5)
        out.push(indBox(0.03, h, w, IND_GLASS, -0.51, y, z))
        out.push(indBox(0.04, 0.035, w + 0.02, INDUSTRY_BEFORE.trim, -0.51, y - h * 0.52, z))
        out.push(indBox(0.03, h, w, IND_GLASS, 0.51, y, z))
        out.push(indBox(0.04, 0.035, w + 0.02, INDUSTRY_BEFORE.trim, 0.51, y - h * 0.52, z))
      }
    }
  }
  return out
}

/**
 * Regular tall façade window grid on −Z (factories) — alias kept for callers.
 */
export function indFacadeWindows(
  stories: number,
  cols = 5,
  rowsPerStory = 1,
): BufferGeometry[] {
  return indAllFaceWindows(stories, cols, rowsPerStory)
}

/** Small boiler house / loading bay on the road face (−Z). */
export function indBoilerHouse(bodyHex: string): BufferGeometry[] {
  const h = 0.72
  return [
    indBox(0.36, h, 0.28, bodyHex, 0.28, h * 0.5, -0.52),
    indBox(0.4, 0.06, 0.32, INDUSTRY_BEFORE.roof, 0.28, h + 0.03, -0.52),
    indBox(0.14, 0.36, 0.04, INDUSTRY_BEFORE.dock, 0.28, 0.28, -0.66),
    indBox(0.08, 0.55, 0.08, INDUSTRY_BEFORE.stack, 0.4, h + 0.28, -0.48),
    indBox(0.1, 0.05, 0.1, INDUSTRY_BEFORE.stackBand, 0.4, h + 0.48, -0.48),
  ]
}

export function mergeIndParts(parts: BufferGeometry[]): BufferGeometry {
  const usable = parts.filter(Boolean)
  const merged = mergeGeometries(usable, true)
  for (const p of usable) p.dispose()
  if (!merged) return paint(new BoxGeometry(1, 1, 1), INDUSTRY_BEFORE.brick)
  return merged
}

export function pickIndex(seed: number, n: number): number {
  const m = Math.max(1, n)
  let s = seed | 0
  if (s < 0) s = -s
  return s % m
}

export function triangleCountInd(geo: BufferGeometry): number {
  const idx = geo.getIndex()
  if (idx) return Math.floor(idx.count / 3)
  const pos = geo.getAttribute('position')
  return pos ? Math.floor(pos.count / 3) : 0
}
