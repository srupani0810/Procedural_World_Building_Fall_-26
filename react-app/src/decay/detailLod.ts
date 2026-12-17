/**
 * Building detail LOD — cell grid bands by projected screen size (not camera
 * XZ distance). Ortho zoom and perspective dolly both promote detail.
 * Out-of-frustum cells are culled (not drawn). Deterministic; no Math.random.
 */

import type { Camera } from 'three'
import {
  Box3,
  Frustum,
  Matrix4,
  OrthographicCamera,
  PerspectiveCamera,
  Vector3,
} from 'three'

export type DetailLevel = 'low' | 'medium' | 'high'

export type LodBand = 'near' | 'mid' | 'far' | 'culled'

export type LodTierCounts = { near: number; mid: number; far: number }

/**
 * Capture-only override (welcome stills). Live app never sets this.
 * When true, every cell is forced to near and caps are skipped.
 */
export function captureForceNearLod(): boolean {
  try {
    return !!(
      window as unknown as { __decayForceNearLod?: boolean }
    ).__decayForceNearLod
  } catch {
    return false
  }
}

/** Near LOD when a cell’s representative height projects ≥ this many CSS pixels. */
export const LOD_NEAR_PX = 18
/** Mid LOD when projected height ≥ this (and below near). */
export const LOD_MID_PX = 8
/**
 * Leave a higher tier only after falling below enterThreshold × this ratio
 * (switch up at S, switch down at 0.85·S). Absolute floor still applies.
 */
/** 20% dead-band: switch up at S, leave only below 0.80·S. */
export const LOD_HYSTERESIS_RATIO = 0.8
/** Absolute px floor added to ratio hysteresis (anti-chatter). */
export const LOD_HYSTERESIS_PX = 2
/** EMA toward new projected size — snap when |delta| < epsilon. */
export const LOD_PX_SMOOTH = 0.35
/** Snap smoothed px when within this of raw (stops creep across thresholds). */
export const LOD_PX_SNAP_EPS = 0.35
/** Minimum dwell (ms) before a cell may change tier again. */
export const LOD_TIER_DWELL_MS = 400
/**
 * Soft cap on near-band instances (city-wide across all LodArchetypeMeshes).
 * Excess smallest projected cells demote to mid so FPS stays ≥ 60.
 */
/** Soft cap — demote smallest near cells if a single mesh exceeds this. */
export const LOD_NEAR_INSTANCE_CAP = 900
/** Soft cap — demote smallest mid cells to far if a single mesh exceeds this. */
export const LOD_MID_INSTANCE_CAP = 420

/** Eye-level camera (Jump In): below this height the camera is first-person. */
export const FP_MAX_EYE_Y = 20
/** First-person: cells within this distance (m) of the camera are near detail. */
export const FP_NEAR_R = 45
/** First-person: cells within this distance (m) are at least mid detail. */
export const FP_MID_R = 120

/** 8×8 cells over [−half, half]². */
export const LOD_CELL_DIV = 8

/** @deprecated distance thresholds — kept for any external callers; unused by LOD. */
export function lodBands(level: DetailLevel): { near: number; mid: number } {
  if (level === 'low') return { near: 25, mid: 80 }
  if (level === 'high') return { near: 70, mid: 180 }
  return { near: 45, mid: 130 }
}

/** Pixel thresholds; High pulls near sooner, Low delays it. */
export function lodPxThresholds(level: DetailLevel): {
  near: number
  mid: number
} {
  if (level === 'low') return { near: 36, mid: 14 }
  if (level === 'high') return { near: 18, mid: 8 }
  return { near: LOD_NEAR_PX, mid: LOD_MID_PX }
}

/**
 * Projected height in CSS pixels.
 * Perspective: distance + FOV. Orthographic: camera.zoom × frustum (drei pixel frustum).
 */
/**
 * Shared reference height for Illustration zoom→LOD (legacy / diagnostics).
 * Prefer zoomTFromCamera — one global scalar, identical for every building.
 */
export const LOD_ILLUSTRATION_REF_H = 12

/** Ortho zoom at fully-out (zoomT=0). Matches IllustrationCamera floor. */
export const ZOOM_T_OUT = 0.35
/** Ortho zoom at fully-in (zoomT=1). */
export const ZOOM_T_IN = 4
/** Band edges on zoomT: far < MID, mid until NEAR, near above. */
export const ZOOM_T_MID = 0.62
export const ZOOM_T_NEAR = 0.85
/** Soft cross-fade half-width on zoomT for band edges. */
export const ZOOM_T_XFADE = 0.08

/**
 * Global zoom scalar in [0,1] from the camera only.
 * Ortho: log-mapped camera.zoom. Perspective: inverse distance.
 * Identical for every building at a given camera state.
 */
export function zoomTFromCamera(camera: Camera): number {
  if ((camera as OrthographicCamera).isOrthographicCamera) {
    const z = Math.max(1e-4, (camera as OrthographicCamera).zoom)
    const t =
      (Math.log(z) - Math.log(ZOOM_T_OUT)) /
      (Math.log(ZOOM_T_IN) - Math.log(ZOOM_T_OUT))
    return Math.min(1, Math.max(0, t))
  }
  const cam = camera as PerspectiveCamera
  // Eye-level walker (Jump In): always full detail. Distance-from-origin below would
  // read 100+ m anywhere in town and leave the walls as flat blocks.
  if (cam.position.y < FP_MAX_EYE_Y) return 1
  const dist = Math.max(0.5, cam.position.length())
  // Map ~420 (out) → 0, ~40 (in) → 1 — Illustration uses ortho; this is 3D fallback.
  const t = 1 - (Math.log(dist) - Math.log(40)) / (Math.log(420) - Math.log(40))
  return Math.min(1, Math.max(0, t))
}

/** Discrete LOD band from global zoomT with hysteresis (leave after −XFADE). */
export function lodBandFromZoomT(
  zoomT: number,
  prev: LodBand | null,
): LodBand {
  const midEnter = ZOOM_T_MID
  const nearEnter = ZOOM_T_NEAR
  const midLeave = ZOOM_T_MID - ZOOM_T_XFADE
  const nearLeave = ZOOM_T_NEAR - ZOOM_T_XFADE
  if (prev === 'near') {
    if (zoomT >= nearLeave) return 'near'
    if (zoomT >= midLeave) return 'mid'
    return 'far'
  }
  if (prev === 'mid') {
    if (zoomT >= nearEnter) return 'near'
    if (zoomT >= midLeave) return 'mid'
    return 'far'
  }
  if (zoomT >= nearEnter) return 'near'
  if (zoomT >= midEnter) return 'mid'
  return 'far'
}

/** @deprecated prefer weatherDetailFromZoomT — band steps were stuck high at default. */
export function weatherDetailFromLodBand(band: LodBand): number {
  if (band === 'near') return 1
  if (band === 'mid') return 0.45
  return 0.12
}

/** Smooth monotonic detail uniform — pure function of zoomT. */
export function weatherDetailFromZoomT(zoomT: number): number {
  // Remap so the shader's fixed gates (mid ≈ 0.25, near ≈ 0.6) line up with
  // ZOOM_T_MID / ZOOM_T_NEAR: default view stays clean/flat, detail on zoom-in.
  const a = (0.6 - 0.25) / (ZOOM_T_NEAR - ZOOM_T_MID)
  const b = 0.25 - a * ZOOM_T_MID
  return Math.min(1, Math.max(0, a * zoomT + b))
}

/**
 * Illustration: every cell shares one band from global zoomT.
 * No per-building height/width, no near/mid caps — neighbours stay consistent.
 */
export function assignUniformZoomBands(opts: {
  camera: Camera
  canvasHeight: number
  detailLevel: DetailLevel
  prevBand: LodBand | null
  outPx?: Float32Array
  div?: number
}): { bands: LodBand[]; band: LodBand; px: number; zoomT: number } {
  const div = opts.div ?? LOD_CELL_DIV
  const zoomT = zoomTFromCamera(opts.camera)
  const band = lodBandFromZoomT(zoomT, opts.prevBand)
  // Diagnostic px: REF_H × ortho zoom (not used for banding).
  const px = projectedHeightPx(
    opts.camera,
    LOD_ILLUSTRATION_REF_H,
    1,
    opts.canvasHeight,
  )
  const n = div * div
  const bands: LodBand[] = new Array(n)
  for (let i = 0; i < n; i++) {
    bands[i] = band
    if (opts.outPx && i < opts.outPx.length) opts.outPx[i] = px
  }
  return { bands, band, px, zoomT }
}

/** Last Illustration zoom LOD snapshot (dev tests / FPS audits). */
let _lastZoomLod: {
  zoomT: number
  band: LodBand
  detail: number
  near: number
  mid: number
  far: number
} | null = null

export function recordZoomLodSnapshot(s: {
  zoomT: number
  band: LodBand
  detail: number
  near: number
  mid: number
  far: number
}): void {
  _lastZoomLod = s
  try {
    ;(
      window as unknown as { __decayZoomLod?: typeof s }
    ).__decayZoomLod = s
  } catch {
    /* ssr */
  }
}

export function getZoomLodSnapshot(): typeof _lastZoomLod {
  return _lastZoomLod
}

export function projectedHeightPx(
  camera: Camera,
  worldHeight: number,
  dist3: number,
  canvasHeight: number,
): number {
  const h = Math.max(0.05, worldHeight)
  if ((camera as OrthographicCamera).isOrthographicCamera) {
    const cam = camera as OrthographicCamera
    // drei OrthographicCamera: top/bottom ≈ ±canvasHeight/2; zoom scales.
    // visibleWorldH = (top - bottom) / zoom → screenPx = worldH * zoom
    // (when top-bottom ≈ canvasHeight). Fallback via frustum if zoom unset.
    const frustumH = Math.abs(cam.top - cam.bottom) / Math.max(1e-6, cam.zoom)
    if (frustumH > 1e-6 && Number.isFinite(frustumH)) {
      return (h / frustumH) * Math.max(1, canvasHeight)
    }
    return h * Math.max(0.01, cam.zoom)
  }
  const cam = camera as PerspectiveCamera
  const fov = ((cam.fov || 50) * Math.PI) / 180
  const dist = Math.max(0.25, dist3)
  return (h * Math.max(1, canvasHeight)) / (2 * dist * Math.tan(fov * 0.5))
}

export function classifyLod(
  dist: number,
  near: number,
  mid: number,
): LodBand {
  if (dist < near) return 'near'
  if (dist < mid) return 'mid'
  return 'far'
}

/**
 * Classify by projected px with hysteresis from the previous band.
 * Enter a higher tier at the threshold; leave only after falling below threshold − hyst
 * (avoids flicker without making it hard to gain detail when zooming in).
 */
export function classifyLodByPx(
  px: number,
  nearPx: number,
  midPx: number,
  prev: LodBand | null,
  hyst = LOD_HYSTERESIS_PX,
  hystRatio = LOD_HYSTERESIS_RATIO,
): LodBand {
  const nearLeave = Math.max(0, nearPx * hystRatio - hyst)
  const midLeave = Math.max(0, midPx * hystRatio - hyst)
  if (prev === 'near') {
    // Stay near until below 0.85·S (plus absolute floor).
    if (px >= nearLeave) return 'near'
    if (px >= midLeave) return 'mid'
    return 'far'
  }
  if (prev === 'mid') {
    if (px >= nearPx) return 'near'
    if (px >= midLeave) return 'mid'
    return 'far'
  }
  // prev far or null — enter at the named thresholds S
  if (px >= nearPx) return 'near'
  if (px >= midPx) return 'mid'
  return 'far'
}

export function lodCellIndex(
  x: number,
  z: number,
  halfExtent: number,
  div = LOD_CELL_DIV,
): number {
  const h = Math.max(1, halfExtent)
  const u = (x + h) / (h * 2)
  const v = (z + h) / (h * 2)
  const ix = Math.max(0, Math.min(div - 1, Math.floor(u * div)))
  const iz = Math.max(0, Math.min(div - 1, Math.floor(v * div)))
  return iz * div + ix
}

export function lodCellCenter(
  cell: number,
  halfExtent: number,
  div = LOD_CELL_DIV,
): { x: number; z: number } {
  const h = Math.max(1, halfExtent)
  const ix = cell % div
  const iz = Math.floor(cell / div)
  const cellW = (h * 2) / div
  return {
    x: -h + (ix + 0.5) * cellW,
    z: -h + (iz + 0.5) * cellW,
  }
}

export type AssignBandsOpts = {
  camera: Camera
  canvasHeight: number
  halfExtent: number
  detailLevel: DetailLevel
  /** Max world-space height of buildings in each cell (length div²). */
  cellHeights: ArrayLike<number>
  /** Instance counts per cell — used for near-cap demotion. */
  cellCounts?: ArrayLike<number>
  prevBands: LodBand[] | null
  /** Projected px scratch (length div²) — filled for callers / demotion. */
  outPx?: Float32Array
  div?: number
  /** Freeze smoothed px (camera still — no EMA creep). */
  freezeSmooth?: boolean
}

const _frustum = new Frustum()
const _projScreen = new Matrix4()
const _cellBox = new Box3()
const _cellMin = new Vector3()
const _cellMax = new Vector3()
const _lookDir = new Vector3()
/** Smoothed projected px per cell (EMA) — shared across assign calls. */
let _smoothPx = new Float32Array(LOD_CELL_DIV * LOD_CELL_DIV)
let _smoothPxDiv = LOD_CELL_DIV
/** Last tier-change timestamp (ms) per cell — dwell lock. */
let _tierChangeMs = new Float64Array(LOD_CELL_DIV * LOD_CELL_DIV)

/**
 * True when the cell’s world AABB intersects the camera frustum.
 * Margin expands the cell so edge buildings don’t pop.
 */
export function cellInFrustum(
  camera: Camera,
  cell: number,
  halfExtent: number,
  cellHeight: number,
  div = LOD_CELL_DIV,
  margin = 1.15,
): boolean {
  camera.updateMatrixWorld()
  _projScreen.multiplyMatrices(
    camera.projectionMatrix,
    camera.matrixWorldInverse,
  )
  _frustum.setFromProjectionMatrix(_projScreen)
  const c = lodCellCenter(cell, halfExtent, div)
  const cellW = (Math.max(1, halfExtent) * 2) / div
  const half = (cellW * 0.5) * margin
  const h = Math.max(1.2, cellHeight)
  _cellMin.set(c.x - half, -0.5, c.z - half)
  _cellMax.set(c.x + half, h + 1, c.z + half)
  _cellBox.set(_cellMin, _cellMax)
  return _frustum.intersectsBox(_cellBox)
}

/**
 * Assign each cell a band from projected building height on screen.
 * Cells outside the camera frustum are `'culled'` (not drawn).
 * Returns a length-div² array of LodBand.
 */
export function assignCellBandsProjected(opts: AssignBandsOpts): LodBand[] {
  const div = opts.div ?? LOD_CELL_DIV
  const out: LodBand[] = new Array(div * div)
  const pxOut = opts.outPx ?? new Float32Array(div * div)

  // Welcome / screenshot capture: force near for every cell (no cull/disk).
  if (captureForceNearLod()) {
    for (let i = 0; i < div * div; i++) {
      out[i] = 'near'
      pxOut[i] = 999
    }
    return out
  }

  const { near: nearPx, mid: midPx } = lodPxThresholds(opts.detailLevel)
  const cam = opts.camera
  const camX = cam.position.x
  const camY = cam.position.y
  const camZ = cam.position.z
  const nowMs = typeof performance !== 'undefined' ? performance.now() : 0
  /** When true, freeze EMA (caller already decided camera is still). */
  const freezeSmooth = opts.freezeSmooth === true

  cam.updateMatrixWorld()
  _projScreen.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
  _frustum.setFromProjectionMatrix(_projScreen)
  const cellW = (Math.max(1, opts.halfExtent) * 2) / div
  const half = cellW * 0.5 * 1.15
  // Eye-level perspective camera (Jump In walk) — see firstPerson band rule below.
  const firstPerson = !(cam as OrthographicCamera).isOrthographicCamera && camY < FP_MAX_EYE_Y

  // Plate focus + view radius. Ortho isometric frustums stay wide on XZ even
  // when zoomed; a disk around the look-at keeps mid/close from drawing the
  // whole city. Perspective uses the same disk from distance×FOV.
  let focusX = camX
  let focusZ = camZ
  let viewRadius = Number.POSITIVE_INFINITY
  cam.getWorldDirection(_lookDir)
  if (Math.abs(_lookDir.y) > 1e-4) {
    const t = -camY / _lookDir.y
    if (t > 0 && Number.isFinite(t)) {
      focusX = camX + _lookDir.x * t
      focusZ = camZ + _lookDir.z * t
    }
  }
  if ((cam as OrthographicCamera).isOrthographicCamera) {
    const ocam = cam as OrthographicCamera
    const viewH = Math.abs(ocam.top - ocam.bottom) / Math.max(1e-6, ocam.zoom)
    const viewW = Math.abs(ocam.right - ocam.left) / Math.max(1e-6, ocam.zoom)
    // Half-diagonal of the visible plate (+ one cell). Tight enough that
    // quarter-zoom drops off-screen far boxes.
    viewRadius = 0.5 * Math.hypot(viewW, viewH) + cellW
  } else {
    const pcam = cam as PerspectiveCamera
    const fov = ((pcam.fov || 50) * Math.PI) / 180
    const dist = Math.max(8, Math.hypot(camX - focusX, camY, camZ - focusZ))
    const viewH = 2 * dist * Math.tan(fov * 0.5)
    const viewW = viewH * Math.max(0.5, (pcam as PerspectiveCamera & { aspect?: number }).aspect || 1.4)
    viewRadius = 0.55 * Math.hypot(viewW, viewH) + cellW
  }

  for (let i = 0; i < div * div; i++) {
    const c = lodCellCenter(i, opts.halfExtent, div)
    const worldH = Math.max(1.2, opts.cellHeights[i] || 3)
    // View-disk first (cheap) — primary cull for isometric ortho.
    if (Math.hypot(c.x - focusX, c.z - focusZ) > viewRadius) {
      pxOut[i] = 0
      out[i] = 'culled'
      continue
    }
    _cellMin.set(c.x - half, -0.5, c.z - half)
    _cellMax.set(c.x + half, worldH + 1, c.z + half)
    _cellBox.set(_cellMin, _cellMax)
    if (!_frustum.intersectsBox(_cellBox)) {
      pxOut[i] = 0
      out[i] = 'culled'
      continue
    }
    const dist3 = Math.hypot(c.x - camX, worldH * 0.5 - camY, c.z - camZ)
    const pxRaw = projectedHeightPx(cam, worldH, dist3, opts.canvasHeight)
    if (div !== _smoothPxDiv || _smoothPx.length < div * div) {
      _smoothPx = new Float32Array(div * div)
      _smoothPxDiv = div
      _tierChangeMs = new Float64Array(div * div)
    }
    const prevPx = _smoothPx[i] ?? 0
    let px: number
    if (freezeSmooth && prevPx > 0) {
      // Camera still — freeze smoothed size (no creep across thresholds).
      px = prevPx
    } else if (prevPx > 0) {
      px = prevPx * (1 - LOD_PX_SMOOTH) + pxRaw * LOD_PX_SMOOTH
      if (Math.abs(px - pxRaw) < LOD_PX_SNAP_EPS) px = pxRaw
    } else {
      px = pxRaw
    }
    _smoothPx[i] = px
    pxOut[i] = px
    const prev = opts.prevBands?.[i] ?? null
    // Culled → treat as far for hysteresis so re-entry uses enter thresholds.
    const prevBand = prev === 'culled' ? null : prev
    let band = classifyLodByPx(px, nearPx, midPx, prevBand)
    // Keep near/mid kits in the plate center; ring of the view disk stays far
    // boxes so quarter-zoom triangle counts stay under budget.
    const distFocus = Math.hypot(c.x - focusX, c.z - focusZ)
    const nearDisk = viewRadius * 0.4
    const midDisk = viewRadius * 0.55
    if (firstPerson) {
      // Street level (Jump In): cells are 65 m wide, so "centre within a disk of the
      // look-at point" left the buildings beside you as far blocks. Use the real
      // distance from the camera to the cell's edge instead (0 inside the cell).
      const ddx = Math.max(0, Math.abs(camX - c.x) - half)
      const ddz = Math.max(0, Math.abs(camZ - c.z) - half)
      const dBox = Math.hypot(ddx, ddz)
      band = dBox < FP_NEAR_R ? 'near' : dBox < FP_MID_R ? 'mid' : 'far'
    } else if (band === 'near' && distFocus > nearDisk) band = distFocus > midDisk ? 'far' : 'mid'
    else if (band === 'mid' && distFocus > midDisk) band = 'far'
    // Dwell lock: refuse tier change until LOD_TIER_DWELL_MS after last change.
    if (
      prev &&
      prev !== 'culled' &&
      band !== prev &&
      nowMs - (_tierChangeMs[i] || 0) < LOD_TIER_DWELL_MS
    ) {
      band = prev
    } else if (prev && band !== prev) {
      _tierChangeMs[i] = nowMs
    }
    out[i] = band
  }
  return out
}

/**
 * Legacy distance-based bands (camera xz). Prefer assignCellBandsProjected.
 * Kept so older call sites / tests still compile.
 */
export function assignCellBands(
  camX: number,
  camZ: number,
  halfExtent: number,
  detailLevel: DetailLevel,
  div = LOD_CELL_DIV,
): LodBand[] {
  const { near, mid } = lodBands(detailLevel)
  const out: LodBand[] = new Array(div * div)
  for (let i = 0; i < div * div; i++) {
    const c = lodCellCenter(i, halfExtent, div)
    const dist = Math.hypot(c.x - camX, c.z - camZ)
    out[i] = classifyLod(dist, near, mid)
  }
  return out
}

/**
 * Demote smallest-projected near cells until instance count ≤ cap.
 * Mutates `bands` in place. Returns how many instances were demoted.
 */
export function applyNearInstanceCap(
  bands: LodBand[],
  cellPx: ArrayLike<number>,
  cellCounts: ArrayLike<number>,
  cap = LOD_NEAR_INSTANCE_CAP,
): number {
  if (captureForceNearLod()) return 0
  let nearN = 0
  const nearCells: number[] = []
  for (let i = 0; i < bands.length; i++) {
    if (bands[i] !== 'near') continue
    nearN += cellCounts[i] || 0
    nearCells.push(i)
  }
  if (nearN <= cap) return 0
  // Stable: tie-break by cell id so equal-size cells never swap order.
  nearCells.sort(
    (a, b) => (cellPx[a] || 0) - (cellPx[b] || 0) || a - b,
  )
  let demoted = 0
  for (const i of nearCells) {
    if (nearN <= cap) break
    const n = cellCounts[i] || 0
    bands[i] = 'mid'
    nearN -= n
    demoted += n
  }
  return demoted
}

/**
 * Demote smallest-projected mid cells to far until instance count ≤ cap.
 * Keeps on-screen near detail; trims mid kit cost at quarter zoom.
 */
export function applyMidInstanceCap(
  bands: LodBand[],
  cellPx: ArrayLike<number>,
  cellCounts: ArrayLike<number>,
  cap = LOD_MID_INSTANCE_CAP,
): number {
  if (captureForceNearLod()) return 0
  let midN = 0
  const midCells: number[] = []
  for (let i = 0; i < bands.length; i++) {
    if (bands[i] !== 'mid') continue
    midN += cellCounts[i] || 0
    midCells.push(i)
  }
  if (midN <= cap) return 0
  midCells.sort(
    (a, b) => (cellPx[a] || 0) - (cellPx[b] || 0) || a - b,
  )
  let demoted = 0
  for (const i of midCells) {
    if (midN <= cap) break
    const n = cellCounts[i] || 0
    bands[i] = 'far'
    midN -= n
    demoted += n
  }
  return demoted
}

/** True if band arrays differ. */
export function cellBandsChanged(a: LodBand[] | null, b: LodBand[]): boolean {
  if (!a || a.length !== b.length) return true
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return true
  return false
}

/* ── City-wide LOD tier counters (Debug → Performance) ─────────────────── */
/** Stored on window so HMR / dynamic import share one map with LodArchetypeMesh. */

type LodWindow = Window & {
  __decayLodContrib?: Map<string, LodTierCounts>
}

function lodContribMap(): Map<string, LodTierCounts> {
  const w = window as LodWindow
  if (!w.__decayLodContrib) w.__decayLodContrib = new Map()
  return w.__decayLodContrib
}

export function reportLodTier(id: string, counts: LodTierCounts): void {
  lodContribMap().set(id, counts)
}

export function getLodTierCounts(): LodTierCounts {
  let near = 0
  let mid = 0
  let far = 0
  for (const c of lodContribMap().values()) {
    near += c.near
    mid += c.mid
    far += c.far
  }
  return { near, mid, far }
}

export function clearLodTier(): void {
  lodContribMap().clear()
}
