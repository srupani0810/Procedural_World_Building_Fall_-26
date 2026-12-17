/**
 * DECAY civic parts kit — unit footprint space (same as house / industry).
 * X = width, Z = depth (−Z street), Y = stories. No Math.random.
 * Cream / stone body; lavender or cream roof — not maroon.
 * Features sized to read on wide civic plots (lab + city).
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
import { FORM_PALETTES } from './formPalette.ts'

const CIVIC = FORM_PALETTES.civic

/** Civic Before bake hexes — stone / cream / lavender (never brick red). */
export const CIVIC_BEFORE = {
  stone: CIVIC.wallTones[0],
  cream: CIVIC.wallTones[1],
  stoneDeep: CIVIC.wallTones[2],
  trim: CIVIC.trim,
  column: CIVIC.extras.column ?? CIVIC.trim,
  /** Lavender roofs / domes / cupolas. */
  roof: '#6F6296',
  roofLav: '#6F6296',
  roofSlate: '#4A5E68',
  roofCream: '#E8D4B8',
  /** Lit-cream glass (Stage 2b). */
  glass: '#E8D4C0',
  glassLit: '#E8D4C0',
  glassDeep: '#C8B8A0',
  dome: '#6F6296',
  clock: '#3A3A48',
} as const

export const CIVIC_MIN = 0.03
export const CIVIC_FLUSH = 0.01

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

export function civBox(
  sx: number,
  sy: number,
  sz: number,
  hex: string,
  tx: number,
  ty: number,
  tz: number,
): BufferGeometry {
  const g = new BoxGeometry(
    Math.max(CIVIC_MIN, sx),
    Math.max(CIVIC_MIN, sy),
    Math.max(CIVIC_MIN, sz),
  )
  _m.makeTranslation(tx, ty, tz)
  g.applyMatrix4(_m)
  return paint(g, hex)
}

export function mergeCivParts(parts: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  return merged ?? civBox(1, 1, 1, CIVIC_BEFORE.stone, 0, 0.5, 0)
}

/** Stepped plinth / base under the shell. */
export function civPlinth(bodyHex: string = CIVIC_BEFORE.stoneDeep): BufferGeometry[] {
  return [
    civBox(1.12, 0.14, 1.12, bodyHex, 0, 0.07, 0),
    civBox(1.04, 0.12, 1.04, CIVIC_BEFORE.trim, 0, 0.2, 0),
  ]
}

/** Entrance steps from the street (−Z), count scales with frontage bake. */
export function civSteps(count = 3): BufferGeometry[] {
  const out: BufferGeometry[] = []
  const n = Math.max(2, Math.min(5, count))
  for (let i = 0; i < n; i++) {
    const t = (i + 1) / (n + 1)
    const w = 0.42 + t * 0.2
    out.push(
      civBox(w, 0.06, 0.1, CIVIC_BEFORE.stoneDeep, 0, 0.04 + i * 0.055, -0.58 - i * 0.06),
    )
  }
  return out
}

/** Flagpole on roof or plinth (town hall / courthouse / school). */
export function civFlagpole(
  stories: number,
  x = 0.4,
  z = -0.15,
): BufferGeometry[] {
  const y0 = stories
  return [
    civBox(0.035, 0.85, 0.035, CIVIC_BEFORE.trim, x, y0 + 0.45, z),
    civBox(0.12, 0.08, 0.02, CIVIC_BEFORE.roofLav, x + 0.08, y0 + 0.78, z),
  ]
}

/** Market ridge lantern (small raised bay on the ridge). */
export function civRidgeLantern(stories: number): BufferGeometry[] {
  const y0 = stories
  return [
    civBox(0.22, 0.28, 0.18, CIVIC_BEFORE.cream, 0, y0 + 0.55, 0.02),
    civBox(0.28, 0.06, 0.24, CIVIC_BEFORE.roofLav, 0, y0 + 0.72, 0.02),
    civBox(0.08, 0.14, 0.04, CIVIC_BEFORE.glass, 0, y0 + 0.55, -0.08),
  ]
}

/** Main wall mass (stories tall, slightly recessed from plinth). */
export function civWallMass(stories: number, hex: string): BufferGeometry {
  const h = Math.max(0.5, stories - 0.26)
  return civBox(0.94, h, 0.88, hex, 0, 0.26 + h * 0.5, 0.02)
}

/** Flat roof deck + projecting cornice. */
export function civCorniceRoof(
  stories: number,
  roofHex: string = CIVIC_BEFORE.roof,
): BufferGeometry[] {
  const y = stories
  return [
    civBox(1.0, 0.05, 0.94, roofHex, 0, y + 0.03, 0.02),
    civBox(1.12, 0.1, 1.04, CIVIC_BEFORE.trim, 0, y + 0.1, 0.02),
  ]
}

/** Portico: thick columns + flat roof proud of the street face (−Z). */
export function civPortico(
  stories: number,
  columns = 4,
  colHex: string = CIVIC_BEFORE.column,
): BufferGeometry[] {
  const out: BufferGeometry[] = []
  const colH = Math.min(stories * 0.62, 1.85)
  const y0 = 0.26
  const span = 0.78
  const step = span / Math.max(1, columns - 1)
  const z = -0.58
  for (let i = 0; i < columns; i++) {
    const x = -span * 0.5 + i * step
    out.push(civBox(0.1, colH, 0.1, colHex, x, y0 + colH * 0.5, z))
  }
  const entY = y0 + colH + 0.05
  out.push(civBox(0.9, 0.1, 0.28, CIVIC_BEFORE.trim, 0, entY, z))
  out.push(civBox(0.94, 0.07, 0.32, CIVIC_BEFORE.roofCream, 0, entY + 0.09, z))
  return out
}

/** Triangular pediment over the portico. */
export function civPediment(stories: number): BufferGeometry[] {
  const y = Math.min(stories * 0.62, 1.85) + 0.42
  const z = -0.64
  const tympanum = civBox(0.86, 0.36, 0.08, CIVIC_BEFORE.cream, 0, y + 0.14, z)
  const left = new BoxGeometry(0.5, 0.08, 0.1)
  paint(left, CIVIC_BEFORE.trim)
  left.applyMatrix4(
    new Matrix4()
      .makeTranslation(-0.22, y + 0.34, z)
      .multiply(new Matrix4().makeRotationZ(0.55)),
  )
  const right = new BoxGeometry(0.5, 0.08, 0.1)
  paint(right, CIVIC_BEFORE.trim)
  right.applyMatrix4(
    new Matrix4()
      .makeTranslation(0.22, y + 0.34, z)
      .multiply(new Matrix4().makeRotationZ(-0.55)),
  )
  return [tympanum, left, right]
}

/** Clock tower on the roof — tall enough to read on wide plots. */
export function civClockTower(stories: number): BufferGeometry[] {
  const y0 = stories
  return [
    civBox(0.32, 1.05, 0.32, CIVIC_BEFORE.stone, 0, y0 + 0.55, 0.05),
    civBox(0.4, 0.28, 0.4, CIVIC_BEFORE.trim, 0, y0 + 1.18, 0.05),
    civBox(0.2, 0.2, CIVIC_MIN, CIVIC_BEFORE.clock, 0, y0 + 1.18, -0.16),
    civBox(0.2, 0.2, CIVIC_MIN, CIVIC_BEFORE.clock, 0, y0 + 1.18, 0.26),
    civBox(0.24, 0.22, 0.24, CIVIC_BEFORE.roof, 0, y0 + 1.42, 0.05),
    civBox(0.06, 0.22, 0.06, CIVIC_BEFORE.trim, 0, y0 + 1.6, 0.05),
  ]
}

/** School bell cupola. */
export function civBellCupola(stories: number): BufferGeometry[] {
  const y0 = stories
  return [
    civBox(0.28, 0.35, 0.28, CIVIC_BEFORE.cream, 0, y0 + 0.2, 0),
    civBox(0.38, 0.12, 0.38, CIVIC_BEFORE.trim, 0, y0 + 0.42, 0),
    civBox(0.2, 0.28, 0.2, CIVIC_BEFORE.roof, 0, y0 + 0.62, 0),
    civBox(0.05, 0.2, 0.05, CIVIC_BEFORE.trim, 0, y0 + 0.82, 0),
  ]
}

/** Hose / stair tower (fire station). */
export function civHoseTower(stories: number): BufferGeometry[] {
  const h = stories + 1.4
  return [
    civBox(0.28, h, 0.28, CIVIC_BEFORE.stoneDeep, 0.4, h * 0.5, 0.18),
    civBox(0.34, 0.14, 0.34, CIVIC_BEFORE.trim, 0.4, h + 0.04, 0.18),
    civBox(0.22, 0.2, 0.22, CIVIC_BEFORE.roof, 0.4, h + 0.22, 0.18),
  ]
}

/** Courthouse dome — low-segment drum + stacked cap (lavender). */
export function civDome(stories: number): BufferGeometry[] {
  const y0 = stories
  const drum = new CylinderGeometry(0.28, 0.3, 0.22, 8, 1, false)
  paint(drum, CIVIC_BEFORE.cream)
  drum.applyMatrix4(_m.makeTranslation(0, y0 + 0.2, 0))
  const dome = new CylinderGeometry(0.08, 0.26, 0.28, 8, 1, false)
  paint(dome, CIVIC_BEFORE.dome)
  dome.applyMatrix4(_m.makeTranslation(0, y0 + 0.44, 0))
  return [
    civBox(0.55, 0.1, 0.55, CIVIC_BEFORE.trim, 0, y0 + 0.06, 0),
    drum,
    dome,
    civBox(0.06, 0.14, 0.06, CIVIC_BEFORE.trim, 0, y0 + 0.68, 0),
  ]
}

/** Small chimney. */
export function civChimney(stories: number, x = 0.32, z = 0.2): BufferGeometry {
  return civBox(0.12, 0.5, 0.12, CIVIC_BEFORE.stoneDeep, x, stories + 0.28, z)
}

/** Tall arched window row on the street face (−Z) + matching side strip. */
export function civArchedWindowRow(
  stories: number,
  count = 4,
  y = 1.15,
  h = 0.9,
): BufferGeometry[] {
  const out: BufferGeometry[] = []
  const span = 0.78
  const bayW = span / count
  for (let i = 0; i < count; i++) {
    const x = -span * 0.5 + bayW * (i + 0.5)
    const w = bayW * 0.7
    out.push(civBox(w, h, 0.04, CIVIC_BEFORE.glassDeep, x, y, -0.44))
    out.push(civBox(w + 0.05, 0.08, 0.05, CIVIC_BEFORE.trim, x, y + h * 0.5 + 0.02, -0.46))
    out.push(civBox(0.05, h, 0.05, CIVIC_BEFORE.trim, x - w * 0.52, y, -0.46))
    out.push(civBox(0.05, h, 0.05, CIVIC_BEFORE.trim, x + w * 0.52, y, -0.46))
  }
  // Side (+X) strip so 3/4 view still shows glass.
  const sideN = Math.min(3, count)
  for (let i = 0; i < sideN; i++) {
    const z = -0.28 + i * 0.28
    out.push(civBox(0.04, h * 0.85, 0.14, CIVIC_BEFORE.glass, 0.48, y, z))
  }
  void stories
  return out
}

/** Ground-floor tall arched bays (fire station). */
export function civArchedBays(count = 3, h = 1.25): BufferGeometry[] {
  const out: BufferGeometry[] = []
  const span = 0.84
  const bayW = span / count
  const y = 0.3 + h * 0.5
  for (let i = 0; i < count; i++) {
    const x = -span * 0.5 + bayW * (i + 0.5)
    const w = bayW * 0.78
    out.push(civBox(w, h, 0.05, CIVIC_BEFORE.glassDeep, x, y, -0.44))
    out.push(civBox(w + 0.06, 0.1, 0.06, CIVIC_BEFORE.trim, x, y + h * 0.5, -0.47))
    out.push(civBox(0.06, h, 0.06, CIVIC_BEFORE.trim, x - w * 0.52, y, -0.47))
    out.push(civBox(0.06, h, 0.06, CIVIC_BEFORE.trim, x + w * 0.52, y, -0.47))
  }
  return out
}

/** Market open arches (dark inset voids). */
export function civOpenArches(count = 5, h = 1.1): BufferGeometry[] {
  const out: BufferGeometry[] = []
  const span = 0.9
  const bayW = span / count
  const y = 0.3 + h * 0.5
  for (let i = 0; i < count; i++) {
    const x = -span * 0.5 + bayW * (i + 0.5)
    const w = bayW * 0.72
    out.push(civBox(w, h, 0.12, CIVIC_BEFORE.clock, x, y, -0.38))
    out.push(civBox(w + 0.05, 0.09, 0.06, CIVIC_BEFORE.trim, x, y + h * 0.5, -0.48))
  }
  // Side arches for 3/4.
  out.push(civBox(0.1, h * 0.9, 0.35, CIVIC_BEFORE.clock, 0.48, y, -0.05))
  out.push(civBox(0.1, h * 0.9, 0.35, CIVIC_BEFORE.clock, 0.48, y, 0.32))
  return out
}

/** Central entrance recess + door. */
export function civCentralEntrance(doorHex: string = CIVIC_BEFORE.stoneDeep): BufferGeometry[] {
  return [
    civBox(0.28, 0.85, 0.12, doorHex, 0, 0.62, -0.48),
    civBox(0.34, 0.1, 0.08, CIVIC_BEFORE.trim, 0, 1.1, -0.5),
    civBox(0.2, 0.18, 0.04, CIVIC_BEFORE.glassLit, 0, 0.85, -0.55),
  ]
}

/** Rectangular window grid (+ front and +X side). */
export function civWindowGrid(
  stories: number,
  cols = 5,
  rows = 2,
): BufferGeometry[] {
  const out: BufferGeometry[] = []
  const y0 = 1.05
  const y1 = Math.max(y0 + 0.65, stories * 0.58)
  const ys = rows <= 1 ? [y0] : [y0, y1]
  const span = 0.8
  const step = span / cols
  for (const y of ys) {
    for (let i = 0; i < cols; i++) {
      const x = -span * 0.5 + step * (i + 0.5)
      out.push(civBox(0.11, 0.26, 0.04, CIVIC_BEFORE.glass, x, y, -0.44))
      out.push(civBox(0.13, 0.04, 0.05, CIVIC_BEFORE.trim, x, y - 0.16, -0.46))
    }
    for (let i = 0; i < Math.min(3, cols); i++) {
      const z = -0.25 + i * 0.28
      out.push(civBox(0.04, 0.22, 0.12, CIVIC_BEFORE.glass, 0.48, y, z))
    }
  }
  return out
}

/** Big pitched market roof. */
export function civMarketRoof(stories: number): BufferGeometry[] {
  const y0 = stories
  const left = new BoxGeometry(1.12, 0.09, 0.62)
  paint(left, CIVIC_BEFORE.roofCream)
  left.applyMatrix4(
    new Matrix4()
      .makeTranslation(0, y0 + 0.28, -0.16)
      .multiply(new Matrix4().makeRotationX(0.48)),
  )
  const right = new BoxGeometry(1.12, 0.09, 0.62)
  paint(right, CIVIC_BEFORE.roof)
  right.applyMatrix4(
    new Matrix4()
      .makeTranslation(0, y0 + 0.28, 0.2)
      .multiply(new Matrix4().makeRotationX(-0.48)),
  )
  return [
    left,
    right,
    civBox(1.08, 0.1, 0.14, CIVIC_BEFORE.trim, 0, y0 + 0.48, 0.02),
  ]
}
