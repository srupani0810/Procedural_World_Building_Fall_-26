/**
 * DECAY commerce parts — unit footprint; Y in story heights (H = 1).
 * Min thickness 0.03H. Flush faces offset 0.01H. Parts must touch.
 * No Math.random.
 */

import {
  BoxGeometry,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Matrix4,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { COMMERCE_BEFORE } from './commercePalette.ts'

/** Minimum part thickness (H). */
export const COM_MIN = 0.03
/** Flush-face offset (H). */
export const COM_FLUSH = 0.01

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

export function comBox(
  sx: number,
  sy: number,
  sz: number,
  hex: string,
  tx: number,
  ty: number,
  tz: number,
): BufferGeometry {
  const g = new BoxGeometry(
    Math.max(COM_MIN, sx),
    Math.max(COM_MIN, sy),
    Math.max(COM_MIN, sz),
  )
  _m.makeTranslation(tx, ty, tz)
  g.applyMatrix4(_m)
  return paint(g, hex)
}

/** Low solid base band (0.3H). */
export function comBaseBand(hex: string = COMMERCE_BEFORE.base): BufferGeometry {
  return comBox(1.02, 0.3, 1.02, hex, 0, 0.15, 0)
}

/**
 * Flat roof deck + projecting cornice (trim) + low parapet.
 * Cornice/parapet scale slightly with frontage span (plot width cue).
 */
export function comCorniceRoof(
  topY: number,
  opts?: { span?: number; trimHex?: string; roofHex?: string },
): BufferGeometry[] {
  const span = Math.max(1.02, Math.min(1.2, opts?.span ?? 1.1))
  const trim = opts?.trimHex ?? COMMERCE_BEFORE.cornice
  const roof = opts?.roofHex ?? COMMERCE_BEFORE.roof
  const deck = comBox(1.02, COM_MIN, 1.02, roof, 0, topY + COM_MIN * 0.5, 0)
  const cornice = comBox(
    span,
    Math.max(COM_MIN, 0.1),
    span,
    trim,
    0,
    topY + 0.1 + COM_FLUSH,
    0,
  )
  // Low parapet above cornice — readable at mid distance.
  const parapet = comBox(
    span * 0.96,
    Math.max(COM_MIN, 0.12),
    span * 0.96,
    trim,
    0,
    topY + 0.22,
    0,
  )
  return [deck, cornice, parapet]
}

/** Stone band between ground and upper floors. */
export function comStoneBand(y: number): BufferGeometry {
  return comBox(1.04, Math.max(COM_MIN, 0.08), 1.04, COMMERCE_BEFORE.stone, 0, y, 0)
}

/** Colored awning slab proud of a face. face: 'front' (−Z) | 'side' (−X). */
export function comAwning(
  face: 'front' | 'side',
  y: number,
  hex: string,
  span = 0.7,
): BufferGeometry {
  if (face === 'front') {
    return comBox(span, Math.max(COM_MIN, 0.05), 0.22, hex, 0, y, -0.55)
  }
  return comBox(0.22, Math.max(COM_MIN, 0.05), span, hex, -0.55, y, 0)
}

/**
 * Striped awning — cream + accent (rust or teal) from district table.
 * Width from plot frontage span. Bold at mid distance.
 */
export function comStripedAwning(
  face: 'front' | 'side',
  y: number,
  span: number,
  accentHex: string,
  creamHex: string = COMMERCE_BEFORE.cream,
): BufferGeometry[] {
  const out: BufferGeometry[] = []
  const s = Math.max(0.5, Math.min(1.05, span))
  const stripes = 5
  const stripeW = s / stripes
  for (let i = 0; i < stripes; i++) {
    const hex = i % 2 === 0 ? creamHex : accentHex
    const o = -s * 0.5 + stripeW * (i + 0.5)
    // Oversized depth/height so stripes read at half-distance mid LOD.
    if (face === 'front') {
      out.push(comBox(stripeW * 0.92, Math.max(COM_MIN, 0.12), 0.38, hex, o, y, -0.6))
    } else {
      out.push(comBox(0.38, Math.max(COM_MIN, 0.12), stripeW * 0.92, hex, -0.6, y, o))
    }
  }
  return out
}

/** Cream / accent sign band above awning / shopfront. Width from frontage. */
export function comSignBand(
  face: 'front' | 'side',
  y: number,
  span = 0.85,
  hex: string = COMMERCE_BEFORE.cream,
): BufferGeometry {
  const s = Math.max(0.55, Math.min(1.05, span))
  if (face === 'front') {
    return comBox(s, Math.max(COM_MIN, 0.2), 0.06, hex, 0, y, -0.54)
  }
  return comBox(0.06, Math.max(COM_MIN, 0.2), s, hex, -0.54, y, 0)
}

/** Recessed shop door on front (−Z), inset from the facade plane. */
export function comRecessedDoor(
  x: number,
  height: number,
  doorHex: string,
): BufferGeometry[] {
  const h = Math.max(0.55, height)
  const niche = comBox(0.28, h, 0.12, COMMERCE_BEFORE.base, x, 0.3 + h * 0.35, -0.44)
  const door = comBox(0.18, h * 0.85, COM_MIN, doorHex, x, 0.28 + h * 0.4, -0.5)
  const glass = comBox(0.1, h * 0.35, COM_MIN, COMMERCE_BEFORE.glassBright, x, 0.55 + h * 0.35, -0.505)
  return [niche, door, glass]
}

/**
 * Arcaded ground floor — columns + arch lintels along street frontage.
 * Count from bay/frontage span.
 */
export function comArcadeFront(
  yTop: number,
  bays: number,
  pierHex: string = COMMERCE_BEFORE.pier,
  trimHex: string = COMMERCE_BEFORE.trim,
): BufferGeometry[] {
  const out: BufferGeometry[] = []
  const n = Math.max(3, Math.min(6, Math.floor(bays)))
  const margin = 0.1
  const span = 1 - margin * 2
  const step = span / (n - 1)
  const colH = Math.max(0.85, yTop - 0.2)
  for (let i = 0; i < n; i++) {
    const u = -0.5 + margin + i * step
    out.push(comBox(0.08, colH, 0.08, pierHex, u, 0.15 + colH * 0.5, -0.52))
  }
  // Arch / lintel band
  out.push(comBox(0.92, 0.12, 0.1, trimHex, 0, yTop - 0.06, -0.52))
  // Soft arch caps between columns
  for (let i = 0; i < n - 1; i++) {
    const u0 = -0.5 + margin + i * step
    const u1 = -0.5 + margin + (i + 1) * step
    const mid = (u0 + u1) * 0.5
    out.push(comBox(Math.abs(u1 - u0) * 0.7, 0.08, 0.06, trimHex, mid, yTop - 0.16, -0.53))
  }
  return out
}

/**
 * Shopfront glass panes with thin dividers on one face.
 * Pane depth ≥ 0.03H; dividers ≥ 0.03H.
 */
export function comShopfrontPanes(
  face: 'front' | 'side',
  yCenter: number,
  height: number,
  cols = 3,
): BufferGeometry[] {
  const out: BufferGeometry[] = []
  const h = Math.max(COM_MIN, height)
  const paneW = 0.22
  const gap = 0.04
  const total = cols * paneW + (cols - 1) * gap
  const start = -total * 0.5 + paneW * 0.5
  for (let i = 0; i < cols; i++) {
    const o = start + i * (paneW + gap)
    // Lit-cream display glass (Stage 3) — no ochre / tinted panes.
    const glassHex = COMMERCE_BEFORE.glassBright
    if (face === 'front') {
      out.push(
        comBox(paneW, h, COM_MIN, glassHex, o, yCenter, -0.51 - COM_FLUSH),
      )
      if (i < cols - 1) {
        out.push(
          comBox(COM_MIN, h, COM_MIN, COMMERCE_BEFORE.trim, o + paneW * 0.5 + gap * 0.5, yCenter, -0.51 - COM_FLUSH),
        )
      }
    } else {
      out.push(
        comBox(COM_MIN, h, paneW, glassHex, -0.51 - COM_FLUSH, yCenter, o),
      )
      if (i < cols - 1) {
        out.push(
          comBox(COM_MIN, h, COM_MIN, COMMERCE_BEFORE.trim, -0.51 - COM_FLUSH, yCenter, o + paneW * 0.5 + gap * 0.5),
        )
      }
    }
  }
  // Frame touching panes
  if (face === 'front') {
    out.push(comBox(total + 0.06, COM_MIN, COM_MIN, COMMERCE_BEFORE.trim, 0, yCenter + h * 0.5 + COM_MIN * 0.5, -0.51 - COM_FLUSH))
    out.push(comBox(total + 0.06, COM_MIN, COM_MIN, COMMERCE_BEFORE.trim, 0, yCenter - h * 0.5 - COM_MIN * 0.5, -0.51 - COM_FLUSH))
  } else {
    out.push(comBox(COM_MIN, COM_MIN, total + 0.06, COMMERCE_BEFORE.trim, -0.51 - COM_FLUSH, yCenter + h * 0.5 + COM_MIN * 0.5, 0))
    out.push(comBox(COM_MIN, COM_MIN, total + 0.06, COMMERCE_BEFORE.trim, -0.51 - COM_FLUSH, yCenter - h * 0.5 - COM_MIN * 0.5, 0))
  }
  return out
}

/**
 * 45° corner entrance vestibule at (−X, −Z) street corner.
 * Touches both shopfront faces.
 */
export function comCornerEntrance45(
  doorHex: string,
  height: number,
): BufferGeometry[] {
  const h = Math.max(0.55, height)
  const vestibule = new BoxGeometry(0.28, h, 0.28)
  paint(vestibule, COMMERCE_BEFORE.cream)
  vestibule.applyMatrix4(
    new Matrix4()
      .makeTranslation(-0.42, 0.3 + h * 0.35, -0.42)
      .multiply(new Matrix4().makeRotationY(Math.PI / 4)),
  )
  const glass = new BoxGeometry(0.18, h * 0.7, COM_MIN)
  paint(glass, COMMERCE_BEFORE.glassBright)
  glass.applyMatrix4(
    new Matrix4()
      .makeTranslation(-0.5, 0.35 + h * 0.35, -0.5)
      .multiply(new Matrix4().makeRotationY(Math.PI / 4)),
  )
  const door = new BoxGeometry(0.14, h * 0.55, COM_MIN)
  paint(door, doorHex)
  door.applyMatrix4(
    new Matrix4()
      .makeTranslation(-0.52, 0.28 + h * 0.28, -0.52)
      .multiply(new Matrix4().makeRotationY(Math.PI / 4)),
  )
  return [vestibule, glass, door]
}

/** Tall upper window with lintel on front (−Z). */
export function comUpperWindow(x: number, y: number): BufferGeometry[] {
  return comFaceWindow('front', x, y)
}

export type ComFace = 'front' | 'back' | 'left' | 'right'

/** Window pane on any façade — lit cream or teal glass + trim sill/lintel. */
export function comFaceWindow(
  face: ComFace,
  u: number,
  y: number,
  opts?: { w?: number; h?: number; glassHex?: string; trimHex?: string },
): BufferGeometry[] {
  const w = opts?.w ?? 0.16
  const h = opts?.h ?? 0.3
  const glassHex = opts?.glassHex ?? COMMERCE_BEFORE.glassBright
  const trimHex = opts?.trimHex ?? COMMERCE_BEFORE.trim
  const flush = 0.51 + COM_FLUSH
  if (face === 'front' || face === 'back') {
    const z = face === 'front' ? -flush : flush
    const zs = face === 'front' ? -0.52 : 0.52
    return [
      comBox(w + 0.04, h + 0.04, COM_MIN, trimHex, u, y, z * 0.99),
      comBox(w, h, COM_MIN, glassHex, u, y, z),
      comBox(w + 0.08, Math.max(COM_MIN, 0.04), 0.05, trimHex, u, y + h * 0.5 + 0.03, zs),
      comBox(w + 0.06, COM_MIN, 0.04, trimHex, u, y - h * 0.5 - 0.02, zs),
    ]
  }
  const x = face === 'left' ? -flush : flush
  const xs = face === 'left' ? -0.52 : 0.52
  return [
    comBox(COM_MIN, h + 0.04, w + 0.04, trimHex, x * 0.99, y, u),
    comBox(COM_MIN, h, w, glassHex, x, y, u),
    comBox(0.05, Math.max(COM_MIN, 0.04), w + 0.08, trimHex, xs, y + h * 0.5 + 0.03, u),
    comBox(0.04, COM_MIN, w + 0.06, trimHex, xs, y - h * 0.5 - 0.02, u),
  ]
}

/** Bay-rule window grid on all four faces (rows = story bands). */
export function comWindowGrid4Faces(
  floors: number,
  cols: number,
  y0: number,
  storyH = 1,
  opts?: { glassHex?: string; trimHex?: string; mid?: boolean },
): BufferGeometry[] {
  const nCols = Math.max(2, Math.min(6, Math.floor(cols)))
  const margin = opts?.mid ? 0.1 : 0.12
  const span = 1 - margin * 2
  const step = span / Math.max(1, nCols - 1)
  const us: number[] = []
  for (let i = 0; i < nCols; i++) us.push(-0.5 + margin + i * step)
  const w = opts?.mid ? 0.28 : 0.16
  const h = opts?.mid ? 0.4 : 0.28
  const faces: ComFace[] = ['front', 'back', 'left', 'right']
  const out: BufferGeometry[] = []
  const bands = Math.max(1, Math.floor(floors))
  for (let f = 0; f < bands; f++) {
    const y = y0 + f * storyH
    for (const face of faces) {
      for (const u of us) {
        out.push(...comFaceWindow(face, u, y, { w, h, ...opts }))
      }
    }
  }
  return out
}

/** Main wall mass from y0 to y1 (inclusive height). */
export function comWallMass(
  y0: number,
  y1: number,
  hex: string,
  inset = 0,
): BufferGeometry {
  const h = Math.max(COM_MIN, y1 - y0)
  const s = 1 - inset * 2
  return comBox(s, h, s, hex, 0, y0 + h * 0.5, 0)
}

export function mergeComParts(parts: BufferGeometry[]): BufferGeometry {
  const usable = parts.filter(Boolean)
  const merged = mergeGeometries(usable, true)
  for (const p of usable) p.dispose()
  if (!merged) return paint(new BoxGeometry(1, 1, 1), COMMERCE_BEFORE.brickTan)
  return merged
}

export function pickIndex(seed: number, n: number): number {
  const m = Math.max(1, n)
  let s = seed | 0
  if (s < 0) s = -s
  return s % m
}
