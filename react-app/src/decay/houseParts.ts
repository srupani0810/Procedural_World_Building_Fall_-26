/**
 * DECAY house parts kit — small colored boxes in unit footprint space.
 * Local: X = street width (−0.5…0.5), Z = depth (−0.5 street … +0.5 back),
 * Y = up from floor (0 = floor, 1 = one story). Merge with mergeGeometries.
 * Deterministic. No Math.random.
 */

import {
  BoxGeometry,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Matrix4,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { HOUSE_BEFORE } from './housePalette.ts'

const _m = new Matrix4()
const _c = new Color()

function paint(geo: BufferGeometry, hex: string) {
  const n = geo.getAttribute('position').count
  const col = new Float32BufferAttribute(n * 3, 3)
  _c.set(hex)
  for (let i = 0; i < n; i++) {
    col.setXYZ(i, _c.r, _c.g, _c.b)
  }
  geo.setAttribute('color', col)
  return geo
}

/** Box centered at origin, then transformed. */
export function partBox(
  sx: number,
  sy: number,
  sz: number,
  hex: string,
  tx: number,
  ty: number,
  tz: number,
): BufferGeometry {
  const g = new BoxGeometry(sx, sy, sz)
  _m.makeTranslation(tx, ty, tz)
  g.applyMatrix4(_m)
  return paint(g, hex)
}

/** Wall mass: full footprint × stories (unit: story height = 1). */
export function partWallMass(
  stories: number,
  hex: string = HOUSE_BEFORE.brick,
): BufferGeometry {
  return partBox(1, stories, 1, hex, 0, stories * 0.5, 0)
}

/**
 * Large simple pitched gable with visible overhang.
 * `ridgeAxis` 'x' = ridge parallel to street (±X); 'z' = ridge across the lot.
 */
export function partPitchedGable(
  stories: number,
  overhang = 0.18,
  roofHex: string = HOUSE_BEFORE.roof,
  wallHex: string = HOUSE_BEFORE.brick,
  pitch = 0.72,
  ridgeAxis: 'x' | 'z' = 'x',
): BufferGeometry[] {
  const y0 = stories
  const rise = Math.max(0.36, pitch)
  const span = 1 + overhang * 2
  if (ridgeAxis === 'z') {
    const slabL = new BoxGeometry(0.85, 0.12, span)
    paint(slabL, roofHex)
    slabL.applyMatrix4(
      new Matrix4()
        .makeTranslation(-0.3, y0 + rise * 0.55, 0)
        .multiply(new Matrix4().makeRotationZ(-0.68)),
    )
    const slabR = new BoxGeometry(0.85, 0.12, span)
    paint(slabR, roofHex)
    slabR.applyMatrix4(
      new Matrix4()
        .makeTranslation(0.3, y0 + rise * 0.55, 0)
        .multiply(new Matrix4().makeRotationZ(0.68)),
    )
    const gableF = partBox(1.08, rise, 0.1, wallHex, 0, y0 + rise * 0.5, -0.5)
    const gableB = partBox(1.08, rise, 0.1, wallHex, 0, y0 + rise * 0.5, 0.5)
    const ridge = partBox(0.12, 0.07, span * 0.98, roofHex, 0, y0 + rise + 0.03, 0)
    return [slabL, slabR, gableF, gableB, ridge]
  }
  const slabL = new BoxGeometry(span, 0.12, 0.85)
  paint(slabL, roofHex)
  slabL.applyMatrix4(
    new Matrix4()
      .makeTranslation(0, y0 + rise * 0.55, -0.3)
      .multiply(new Matrix4().makeRotationX(0.68)),
  )
  const slabR = new BoxGeometry(span, 0.12, 0.85)
  paint(slabR, roofHex)
  slabR.applyMatrix4(
    new Matrix4()
      .makeTranslation(0, y0 + rise * 0.55, 0.3)
      .multiply(new Matrix4().makeRotationX(-0.68)),
  )
  const gableF = partBox(0.1, rise, 1.08, wallHex, 0.5, y0 + rise * 0.5, 0)
  const gableB = partBox(0.1, rise, 1.08, wallHex, -0.5, y0 + rise * 0.5, 0)
  const ridge = partBox(span * 0.98, 0.07, 0.12, roofHex, 0, y0 + rise + 0.03, 0)
  return [slabL, slabR, gableF, gableB, ridge]
}

/** Flat roof with cornice ring + parapet. Stage-2: fat cream band, tall parapet. */
export function partFlatRoofCornice(
  stories: number,
  parapetHeight = 0.36,
  corniceHex: string = HOUSE_BEFORE.cornice,
  parapetHex: string = HOUSE_BEFORE.parapet,
): BufferGeometry[] {
  const y = stories
  const ph = Math.max(0.2, parapetHeight)
  const deck = partBox(1.06, 0.08, 1.06, HOUSE_BEFORE.roof, 0, y + 0.04, 0)
  const cornice = partBox(1.4, 0.22, 1.4, corniceHex, 0, y + 0.18, 0)
  const parapetN = partBox(1.28, ph, 0.1, parapetHex, 0, y + 0.18 + ph * 0.5, -0.58)
  const parapetS = partBox(1.28, ph, 0.1, parapetHex, 0, y + 0.18 + ph * 0.5, 0.58)
  const parapetE = partBox(0.1, ph, 1.08, parapetHex, 0.58, y + 0.18 + ph * 0.5, 0)
  const parapetW = partBox(0.1, ph, 1.08, parapetHex, -0.58, y + 0.18 + ph * 0.5, 0)
  return [deck, cornice, parapetN, parapetS, parapetE, parapetW]
}

/**
 * Stepped street parapet — reads as cornice walk-up / tenement silhouette at mid.
 */
export function partSteppedParapet(
  stories: number,
  trimHex: string = HOUSE_BEFORE.cornice,
  roofHex: string = HOUSE_BEFORE.roof,
): BufferGeometry[] {
  const y = stories
  return [
    partBox(1.22, 0.14, 1.22, trimHex, 0, y + 0.12, 0),
    partBox(0.95, 0.22, 0.1, roofHex, 0, y + 0.28, -0.52),
    partBox(0.7, 0.16, 0.1, roofHex, 0, y + 0.42, -0.52),
    partBox(0.42, 0.14, 0.1, trimHex, 0, y + 0.54, -0.52),
  ]
}

/**
 * Corner turret / bay tower — chunky cylinder-of-boxes for mid-distance read.
 */
export function partCornerTurret(
  stories: number,
  side: -1 | 1 = 1,
  wallHex: string = HOUSE_BEFORE.brick,
  roofHex: string = HOUSE_BEFORE.roof,
  trimHex: string = HOUSE_BEFORE.trim,
): BufferGeometry[] {
  const x = side * 0.48
  const z = -0.48
  const shaft = partBox(0.28, stories + 0.35, 0.28, wallHex, x, (stories + 0.35) * 0.5, z)
  const band = partBox(0.34, 0.12, 0.34, trimHex, x, stories * 0.55, z)
  const cap = partBox(0.36, 0.1, 0.36, trimHex, x, stories + 0.42, z)
  const cone = partBox(0.22, 0.32, 0.22, roofHex, x, stories + 0.68, z)
  const tip = partBox(0.1, 0.18, 0.1, roofHex, x, stories + 0.92, z)
  return [shaft, band, cap, cone, tip]
}

/**
 * Small gabled front on a flat roof — street pediment only (−Z), not a full ridge.
 * Stage-2: taller pediment + thicker shelf so it reads at mid distance.
 */
export function partSmallFrontGable(
  stories: number,
  wallHex: string = HOUSE_BEFORE.brick,
  roofHex: string = HOUSE_BEFORE.roof,
  trimHex: string = HOUSE_BEFORE.cornice,
): BufferGeometry[] {
  const y0 = stories
  const rise = 0.48
  const tympanum = partBox(0.88, rise, 0.08, wallHex, 0, y0 + rise * 0.45, -0.52)
  const left = new BoxGeometry(0.55, 0.09, 0.12)
  paint(left, roofHex)
  left.applyMatrix4(
    new Matrix4()
      .makeTranslation(-0.22, y0 + rise * 0.78, -0.52)
      .multiply(new Matrix4().makeRotationZ(0.58)),
  )
  const right = new BoxGeometry(0.55, 0.09, 0.12)
  paint(right, roofHex)
  right.applyMatrix4(
    new Matrix4()
      .makeTranslation(0.22, y0 + rise * 0.78, -0.52)
      .multiply(new Matrix4().makeRotationZ(-0.58)),
  )
  const shelf = partBox(0.96, 0.1, 0.2, trimHex, 0, y0 + 0.06, -0.5)
  return [tympanum, left, right, shelf]
}

/** Chimney on a shared side wall (sx = −1 left / +1 right). */
export function partChimney(stories: number, side: -1 | 1): BufferGeometry {
  return partBox(
    0.12,
    0.55,
    0.12,
    HOUSE_BEFORE.chimney,
    side * 0.42,
    stories + 0.55,
    0.15,
  )
}

/**
 * Stoop collision (unit space) — covers the three step boxes below.
 * Keep sx/sz in sync with partStoop.
 */
export const STOOP_COLLISION = {
  sx: 0.36,
  /** Depth spanning step 0…2 centers ± half step depth. */
  sz: 0.14 + 2 * 0.1,
  lz: -0.52 - 0.1,
} as const

/** Porch roof / canopy footprint — matches partPorchRoof xz. */
export const PORCH_COLLISION = {
  sx: 0.42,
  sz: 0.28,
  lz: -0.62,
} as const

/** Low back fence — matches partLowFence. */
export const FENCE_COLLISION = {
  lx: 0,
  lz: 0.72,
  sx: 0.92,
  sz: 0.04,
} as const

/** Iron tone for fire escapes (Before) — mauve deep; ages via dust/grime. */
export const FIRE_ESCAPE_IRON = HOUSE_BEFORE.iron

/**
 * Fire-escape collision — platforms + ladder on the street face.
 * Keep in sync with partFireEscape. Min thickness 0.03H.
 */
export function fireEscapeUnitSolids(): {
  lx: number
  lz: number
  sx: number
  sz: number
}[] {
  // Coarse OBB covering the stack on the left front corner.
  return [{ lx: -0.42, lz: -0.42, sx: 0.28, sz: 0.22 }]
}

/**
 * Fire escape on the street façade (−Z), flush to the wall.
 * Platforms from floor 2 up, stepped treads between floors, rails, drop ladder.
 * Nothing thinner than 0.03H. side −1 = left of front, +1 = right.
 */
export function partFireEscape(
  stories: number,
  side: -1 | 1 = -1,
): BufferGeometry[] {
  const MIN = 0.03
  const iron = FIRE_ESCAPE_IRON
  const x = side * 0.38
  const zWall = -0.5 + MIN * 0.5
  const out: BufferGeometry[] = []
  const top = Math.max(2, Math.floor(stories))
  for (let s = 2; s <= top; s++) {
    const y = s - 0.05
    // Platform slab touching the wall.
    out.push(partBox(0.22, MIN, 0.16, iron, x, y, zWall - 0.08))
    // Front rail + side rails.
    out.push(partBox(0.22, 0.1, MIN, iron, x, y + 0.08, zWall - 0.16))
    out.push(partBox(MIN, 0.1, 0.14, iron, x - 0.1, y + 0.08, zWall - 0.08))
    out.push(partBox(MIN, 0.1, 0.14, iron, x + 0.1, y + 0.08, zWall - 0.08))
    // Zigzag stepped treads up to the next platform (not on the top floor).
    if (s < top) {
      const steps = 5
      for (let i = 0; i < steps; i++) {
        const t = (i + 0.5) / steps
        const sx = x + side * (0.04 * (i % 2 === 0 ? 1 : -1))
        out.push(
          partBox(
            0.1,
            MIN,
            0.05,
            iron,
            sx,
            s + t,
            zWall - 0.06 - t * 0.04,
          ),
        )
      }
    }
  }
  // Drop ladder from 2nd floor toward the sidewalk.
  out.push(partBox(MIN, 1.15, MIN, iron, x, 1.05, zWall - 0.12))
  out.push(partBox(0.08, MIN, MIN, iron, x, 0.48, zWall - 0.12))
  return out
}

/** Stone / belt course at a given story height. Stage-2: wider cream band. */
export function partStoneBandAt(
  y: number,
  hex: string = HOUSE_BEFORE.stone,
): BufferGeometry {
  return partBox(1.1, 0.16, 1.1, hex, 0, y, 0)
}

/** Floor-line bands every `every` stories (skip ground and roof). */
export function partFloorBands(
  stories: number,
  every = 2,
  hex: string = HOUSE_BEFORE.stone,
): BufferGeometry[] {
  const out: BufferGeometry[] = []
  const step = Math.max(2, Math.floor(every))
  for (let s = step; s < stories; s += step) {
    out.push(partBox(1.08, 0.08, 1.08, hex, 0, s, 0))
  }
  return out
}

/** Side light notch on deep tenements — inset vertical slot. */
export function partSideLightNotch(
  stories: number,
  side: -1 | 1,
  hex: string = HOUSE_BEFORE.trim,
): BufferGeometry {
  return partBox(0.06, stories * 0.88, 0.22, hex, side * 0.47, stories * 0.48, 0.05)
}

/** Corner chamfer mass (reads as cut corner). */
export function partCornerChamfer(
  stories: number,
  side: -1 | 1,
  hex: string,
): BufferGeometry {
  return partBox(0.14, stories, 0.14, hex, side * 0.46, stories * 0.5, -0.46)
}

/** Rooftop mechanical box. */
export function partMechBox(stories: number, seed: number): BufferGeometry {
  const side = pickIndex(seed, 2) === 0 ? -1 : 1
  return partBox(
    0.22,
    0.2,
    0.18,
    HOUSE_BEFORE.concrete,
    side * 0.22,
    stories + 0.22,
    0.18,
  )
}

/** Mid-LOD strip window — single glass band, no frame/sill. */
export function partStripWindow(y: number, w = 0.88, h = 0.18): BufferGeometry {
  return partBox(w, h, 0.04, HOUSE_BEFORE.glassDay, 0, y, -0.51)
}

/** Far LOD two-tone shell: wall mass + slate roof cap (top face reads slate from orbit). */
export function partFarTwoTone(
  stories: number,
  wallHex: string,
  roofHex: string = HOUSE_BEFORE.roof,
): BufferGeometry[] {
  return [
    partWallMass(stories, wallHex),
    partBox(1.04, 0.08, 1.04, roofHex, 0, stories + 0.04, 0),
  ]
}

/** Mid LOD: wall + cream bands + 4-face window grid + bold roof silhouette. */
export function partMidFacade(
  stories: number,
  wallHex: string,
  opts?: {
    flatRoof?: boolean
    roofHex?: string
    trimHex?: string
    glassHex?: string
    stoop?: boolean
    turretSide?: -1 | 1 | 0
    ridgeAxis?: 'x' | 'z'
    windowCols?: number
  },
): BufferGeometry[] {
  const roofHex = opts?.roofHex ?? HOUSE_BEFORE.roof
  const trimHex = opts?.trimHex ?? HOUSE_BEFORE.cornice
  const parts: BufferGeometry[] = [
    partWallMass(stories, wallHex),
    partBaseBand(HOUSE_BEFORE.stone),
    /** Cream band between ground and first floor. */
    partStoneBandAt(1.05, trimHex),
  ]
  if (opts?.flatRoof !== false) {
    parts.push(...partFlatRoofCornice(stories, 0.32, trimHex, trimHex))
  } else {
    parts.push(
      ...partPitchedGable(
        stories,
        0.18,
        roofHex,
        wallHex,
        0.72,
        opts?.ridgeAxis ?? 'x',
      ),
    )
  }
  parts.push(
    ...partWindowGrid4Faces({
      stories,
      cols: opts?.windowCols ?? 3,
      glassHex: opts?.glassHex ?? HOUSE_BEFORE.glassDay,
      trimHex,
      mid: true,
    }),
  )
  if (opts?.stoop) {
    parts.push(...partStoop(0.18, 3))
  }
  if (opts?.turretSide === -1 || opts?.turretSide === 1) {
    parts.push(
      ...partCornerTurret(stories, opts.turretSide, wallHex, roofHex, trimHex),
    )
  }
  return parts
}

/** Stoop with N steps toward street (−Z). Stage-2: taller / deeper for mid read. */
export function partStoop(doorX: number, stepCount = 3): BufferGeometry[] {
  const steps: BufferGeometry[] = []
  const n = Math.max(0, Math.min(5, Math.floor(stepCount)))
  const stepW = Math.max(STOOP_COLLISION.sx, 0.42)
  const stepD = 0.16
  for (let i = 0; i < n; i++) {
    steps.push(
      partBox(
        stepW,
        0.1,
        stepD,
        HOUSE_BEFORE.stoop,
        doorX,
        0.05 + i * 0.1,
        -0.54 - i * 0.12,
      ),
    )
  }
  return steps
}

/** Door + small window above (accent door color). */
export function partDoorWithTransom(
  doorX: number,
  doorHex: string,
  trimHex: string = HOUSE_BEFORE.trim,
): BufferGeometry[] {
  const door = partBox(0.2, 0.55, 0.04, doorHex, doorX, 0.35, -0.51)
  const transom = partBox(0.16, 0.12, 0.03, HOUSE_BEFORE.glassDay, doorX, 0.72, -0.51)
  const frame = partBox(0.24, 0.72, 0.02, trimHex, doorX, 0.4, -0.505)
  return [frame, door, transom]
}

export type WinFace = 'front' | 'back' | 'left' | 'right'

export type WindowOpts = {
  trimHex?: string
  glassHex?: string
  frameDepth?: number
  sillDepth?: number
  lintel?: boolean
}

/** Single window on one face (glass + frame + sill + lintel). */
export function partFaceWindow(
  face: WinFace,
  u: number,
  y: number,
  w = 0.16,
  h = 0.22,
  opts?: WindowOpts,
): BufferGeometry[] {
  const trimHex = opts?.trimHex ?? HOUSE_BEFORE.trim
  const glassHex = opts?.glassHex ?? HOUSE_BEFORE.glassDay
  const frameD = opts?.frameDepth ?? 0.025
  const sillD = Math.max(0.03, opts?.sillDepth ?? 0.05)
  const withLintel = opts?.lintel !== false
  const flush = 0.51
  const out: BufferGeometry[] = []
  if (face === 'front' || face === 'back') {
    const z = face === 'front' ? -flush : flush
    const zs = face === 'front' ? -0.52 : 0.52
    out.push(partBox(w, h, 0.035, glassHex, u, y, z))
    out.push(partBox(w + 0.045, h + 0.045, frameD, trimHex, u, y, z * 0.99))
    out.push(partBox(w + 0.07, 0.035, sillD, trimHex, u, y - h * 0.5 - 0.025, zs))
    if (withLintel) {
      out.push(partBox(w + 0.07, 0.035, 0.045, trimHex, u, y + h * 0.5 + 0.025, zs * 0.99))
    }
    return out
  }
  const x = face === 'left' ? -flush : flush
  const xs = face === 'left' ? -0.52 : 0.52
  out.push(partBox(0.035, h, w, glassHex, x, y, u))
  out.push(partBox(frameD, h + 0.045, w + 0.045, trimHex, x * 0.99, y, u))
  out.push(partBox(sillD, 0.035, w + 0.07, trimHex, xs, y - h * 0.5 - 0.025, u))
  if (withLintel) {
    out.push(partBox(0.045, 0.035, w + 0.07, trimHex, xs * 0.99, y + h * 0.5 + 0.025, u))
  }
  return out
}

/** Single window: glass + frame + sill + lintel on front (−Z). */
export function partWindow(
  x: number,
  y: number,
  w = 0.16,
  h = 0.22,
  opts?: WindowOpts,
): BufferGeometry[] {
  return partFaceWindow('front', x, y, w, h, opts)
}

function columnUs(n: number, margin = 0.14): number[] {
  const cols = Math.max(1, Math.min(6, Math.floor(n)))
  if (cols <= 1) return [0]
  const span = 1 - margin * 2
  const step = span / (cols - 1)
  const out: number[] = []
  for (let i = 0; i < cols; i++) out.push(-0.5 + margin + i * step)
  return out
}

/**
 * Window grid on all four façades — columns from bay count, rows from stories.
 * Readable at mid distance (chunky panes + trim sill/lintel).
 */
export function partWindowGrid4Faces(opts: {
  stories: number
  cols: number
  rows?: number
  sizeW?: number
  sizeH?: number
  glassHex?: string
  trimHex?: string
  /** Skip a ground-floor front column near the door. */
  skipFrontU?: number | null
  mid?: boolean
}): BufferGeometry[] {
  const stories = Math.max(1, Math.floor(opts.stories))
  const rows = Math.max(1, Math.min(stories, Math.floor(opts.rows ?? stories)))
  const cols = Math.max(2, Math.min(5, Math.floor(opts.cols)))
  const mid = !!opts.mid
  // Mid panes oversized so the grid reads at half-distance capture.
  const w = opts.sizeW ?? (mid ? 0.30 : 0.18)
  const h = opts.sizeH ?? (mid ? 0.42 : 0.26)
  const winOpts: WindowOpts = {
    glassHex: opts.glassHex ?? HOUSE_BEFORE.glassDay,
    trimHex: opts.trimHex ?? HOUSE_BEFORE.trim,
    sillDepth: mid ? 0.07 : 0.05,
    frameDepth: mid ? 0.03 : 0.025,
    lintel: true,
  }
  const us = columnUs(cols, mid ? 0.12 : 0.14)
  const out: BufferGeometry[] = []
  const faces: WinFace[] = ['front', 'back', 'left', 'right']
  for (let s = 1; s <= rows; s++) {
    const y = s - 0.42
    for (const face of faces) {
      for (const u of us) {
        if (
          face === 'front' &&
          s === 1 &&
          opts.skipFrontU != null &&
          Math.abs(u - opts.skipFrontU) < 0.12
        ) {
          continue
        }
        out.push(...partFaceWindow(face, u, y, w, h, winOpts))
      }
    }
  }
  return out
}

/** Bay window — shallow protruding box on front. */
export function partBayWindow(x: number, y: number): BufferGeometry[] {
  const bay = partBox(0.28, 0.4, 0.14, HOUSE_BEFORE.plaster, x, y, -0.57)
  const glass = partBox(0.22, 0.28, 0.03, HOUSE_BEFORE.glassDay, x, y, -0.64)
  return [bay, glass]
}

/** Small porch roof over stoop. */
export function partPorchRoof(
  doorX: number,
  roofHex: string = HOUSE_BEFORE.roof,
): BufferGeometry {
  return partBox(
    PORCH_COLLISION.sx,
    0.05,
    PORCH_COLLISION.sz,
    roofHex,
    doorX,
    0.95,
    PORCH_COLLISION.lz,
  )
}

/** Low fence along back yard edge (+Z). */
export function partLowFence(): BufferGeometry {
  return partBox(
    FENCE_COLLISION.sx,
    0.22,
    FENCE_COLLISION.sz,
    HOUSE_BEFORE.fence,
    FENCE_COLLISION.lx,
    0.14,
    FENCE_COLLISION.lz,
  )
}

/** Back extension (1 story, rear of footprint). */
export function partBackExtension(wallHex: string = HOUSE_BEFORE.brick): BufferGeometry {
  return partBox(0.7, 0.85, 0.35, wallHex, 0, 0.45, 0.55)
}

/** Rooftop water tank (tenement). */
export function partWaterTank(stories: number): BufferGeometry[] {
  const y = stories + 0.35
  const tank = partBox(0.28, 0.35, 0.28, HOUSE_BEFORE.waterTank, 0.15, y, 0.1)
  const leg = partBox(0.06, 0.25, 0.06, HOUSE_BEFORE.trim, 0.15, stories + 0.12, 0.1)
  return [leg, tank]
}

/** Side-face window (corner houses). side −1/+1 on X. */
export function partSideWindow(
  side: -1 | 1,
  y: number,
  z: number,
): BufferGeometry[] {
  const x = side * 0.51
  const glass = partBox(0.03, 0.2, 0.14, HOUSE_BEFORE.glassDay, x, y, z)
  const frame = partBox(0.02, 0.24, 0.18, HOUSE_BEFORE.trim, x * 0.99, y, z)
  return [frame, glass]
}

/** Side door for corner houses. */
export function partSideDoor(side: -1 | 1, doorHex: string): BufferGeometry[] {
  const x = side * 0.51
  const door = partBox(0.03, 0.5, 0.18, doorHex, x, 0.35, -0.15)
  return [door]
}

/** Stone / concrete base band (walk-up). */
export function partBaseBand(hex: string = HOUSE_BEFORE.stone): BufferGeometry {
  return partBox(1.1, 0.42, 1.1, hex, 0, 0.21, 0)
}

/** Roof stair-access bulkhead (walk-up). */
export function partStairBulkhead(stories: number): BufferGeometry[] {
  const y = stories + 0.28
  const box = partBox(0.28, 0.42, 0.36, HOUSE_BEFORE.plaster, -0.22, y, 0.12)
  const lid = partBox(0.32, 0.05, 0.4, HOUSE_BEFORE.roof, -0.22, y + 0.24, 0.12)
  return [box, lid]
}

/** Centered canopy over walk-up entrance. */
export function partEntranceCanopy(): BufferGeometry {
  return partBox(0.48, 0.06, 0.32, HOUSE_BEFORE.roof, 0, 1.05, PORCH_COLLISION.lz)
}

export function mergeParts(parts: BufferGeometry[]): BufferGeometry {
  const usable = parts.filter((p) => p !== null)
  const merged = mergeGeometries(usable, true)
  for (const p of usable) p.dispose()
  if (!merged) {
    return paint(new BoxGeometry(1, 1, 1), HOUSE_BEFORE.brick)
  }
  return merged
}

/** Stable 0…n-1 pick from integers (no Math.random). */
export function pickIndex(seed: number, n: number): number {
  const m = Math.max(1, n)
  let s = seed | 0
  if (s < 0) s = -s
  return s % m
}
