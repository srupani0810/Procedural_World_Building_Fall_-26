/**
 * Building detail LOD — cell grid bands (not per-building).
 * Near / mid / far by distance to cell center. Detail level scales thresholds.
 * Deterministic; no Math.random.
 */

export type DetailLevel = 'low' | 'medium' | 'high'

export type LodBand = 'near' | 'mid' | 'far'

/** Settled Stage 1A bands (Medium). Low shortens; High extends. */
export function lodBands(level: DetailLevel): { near: number; mid: number } {
  if (level === 'low') return { near: 25, mid: 80 }
  if (level === 'high') return { near: 70, mid: 180 }
  return { near: 45, mid: 130 }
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

/** 8×8 cells over [−half, half]². */
export const LOD_CELL_DIV = 8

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

/**
 * Assign each cell a band from camera xz → cell center.
 * Returns a length-div² array of LodBand.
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

/** True if band arrays differ. */
export function cellBandsChanged(a: LodBand[] | null, b: LodBand[]): boolean {
  if (!a || a.length !== b.length) return true
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return true
  return false
}
