/**
 * Stage 6 — build deterministic land-use detail instance lists.
 * Rule placement from plot geometry / land use / road class / fields.
 * No Math.random. No seed / % N as rule inputs.
 */

import type { BuildingInstance } from './buildings.ts'
import type { PlotCityFields } from './cityFields.ts'
import type { HeightFn } from './directionField.ts'
import type { LandUse, PlotLandUse } from './landUse.ts'
import {
  CRATE_BAY_M,
  CROSSING_BAND_M,
  CURB_W,
  FENCE_SEG_M,
  LANE_DASH_M,
  LANE_GAP_M,
  LU_GROUND,
  LU_MAX_CRATE,
  LU_MAX_FENCE,
  LU_MAX_LAMP,
  LU_MAX_MARK,
  LU_MAX_PAD,
  LU_MAX_RAIL,
  LU_MAX_STRIP,
  LU_MAX_TREE,
  LU_TANK_YARD_M2,
  SIDEWALK_W,
  TREE_AREA_M2,
  crateCountFromFrontage,
  lampSpacingForTier,
  landUseDetailSummary,
  treeCountFromArea,
  type LuKind,
} from './landUseDetailRules.ts'
import type { MorphPlot } from './morphology.ts'
import type { RoadNetworkParams, RoadTier } from './params.ts'
import type { RoadGraph } from './roadGraph.ts'
import { lodCellIndex } from './detailLod.ts'

export type LuInstance = {
  kind: LuKind
  x: number
  y: number
  z: number
  sx: number
  sy: number
  sz: number
  yaw: number
  /** Extra Z rotation for tipped crates under wear (applied in layer). */
  tip: number
  hex: string
  plotId: number
  cell: number
  /** 0 pad / green, 1 scrub, 2 earth — wear remaps color. */
  tone: 0 | 1 | 2
  /** Tree scale boost under wear. */
  grow: number
  /** Fence index for gap rule. */
  fenceIndex: number
  /** Industry crate — tip when abandoned. */
  tippable: boolean
}

export type LuTrace = {
  plotId: number
  use: LandUse
  summary: string
  steps: { rule: string; inputs: string; output: string; reason: string }[]
}

function ringCentroid(ring: { x: number; z: number }[]): { x: number; z: number } {
  let sx = 0
  let sz = 0
  const n = Math.max(1, ring.length)
  for (const p of ring) {
    sx += p.x
    sz += p.z
  }
  return { x: sx / n, z: sz / n }
}

function push(
  out: LuInstance[],
  cap: number,
  inst: Omit<LuInstance, 'cell'> & { cell?: number },
  half: number,
) {
  if (out.length >= cap) return
  const cell = lodCellIndex(inst.x, inst.z, half)
  out.push({ ...inst, cell, tip: inst.tip ?? 0, grow: inst.grow ?? 1, fenceIndex: inst.fenceIndex ?? 0, tippable: !!inst.tippable, tone: inst.tone ?? 0 })
}

function localToWorld(
  bx: number,
  bz: number,
  yaw: number,
  lx: number,
  lz: number,
): { x: number; z: number } {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  return {
    x: bx + lx * c + lz * s,
    z: bz - lx * s + lz * c,
  }
}

function edgeHalfWidth(tier: RoadTier, roads: RoadNetworkParams): number {
  if (tier === 'main') return roads.mainWidth
  if (tier === 'collector') return roads.collectorWidth
  return roads.localWidth
}

/** Build all land-use detail instances (capped). Street marks included. */
export function buildLandUseDetail(opts: {
  plots: MorphPlot[]
  instances: BuildingInstance[]
  landUseById?: ReadonlyMap<number, PlotLandUse>
  cityFieldsById?: ReadonlyMap<number, PlotCityFields>
  graph?: RoadGraph
  roads: RoadNetworkParams
  heightAt: HeightFn
  halfExtent: number
}): { byKind: Record<LuKind, LuInstance[]>; traces: LuTrace[] } {
  const {
    plots,
    instances,
    landUseById,
    cityFieldsById,
    graph,
    roads,
    heightAt,
    halfExtent,
  } = opts
  const byKind: Record<LuKind, LuInstance[]> = {
    pad: [],
    fence: [],
    tree: [],
    lamp: [],
    strip: [],
    mark: [],
    crate: [],
    rail: [],
  }
  const traces: LuTrace[] = []
  const shells = instances.filter((b) => !b.part || b.part === 'shell')
  const byPlot = new Map<number, BuildingInstance>()
  for (const b of shells) {
    if (!byPlot.has(b.plotId)) byPlot.set(b.plotId, b)
  }

  for (const plot of plots) {
    const lu = landUseById?.get(plot.id)?.use
    if (!lu) continue
    const fields = cityFieldsById?.get(plot.id)
    const b = byPlot.get(plot.id)
    const y0 = (b ? b.floorY : heightAt(ringCentroid(plot.ring).x, ringCentroid(plot.ring).z)) + 0.06
    const steps: LuTrace['steps'] = []

    if (lu === 'housing' && b) {
      placeHousing(byKind, plot, b, y0, halfExtent, steps)
    } else if (lu === 'commerce' && b) {
      placeCommerce(byKind, plot, b, y0, halfExtent, fields, steps)
    } else if ((lu === 'industry' || lu === 'yard') && b) {
      placeIndustry(byKind, plot, b, y0, halfExtent, steps)
    } else if (lu === 'civic' && b) {
      placeCivic(byKind, plot, b, y0, halfExtent, steps)
    } else if (lu === 'park' || lu === 'farm' || lu === 'backYard') {
      placeOpen(byKind, plot, y0, halfExtent, lu, fields, steps)
    }

    if (steps.length > 0 && traces.length < 24) {
      traces.push({
        plotId: plot.id,
        use: lu,
        summary: landUseDetailSummary(lu),
        steps,
      })
    }
  }

  if (graph) {
    placeStreets(byKind, graph, roads, heightAt, halfExtent)
  }

  return { byKind, traces }
}

function placeHousing(
  byKind: Record<LuKind, LuInstance[]>,
  plot: MorphPlot,
  b: BuildingInstance,
  y0: number,
  half: number,
  steps: LuTrace['steps'],
) {
  const yardD = Math.max(1.2, Math.min(b.depth * 0.55, 4.2))
  const yardW = Math.max(1.4, b.width * 0.92)
  const back = localToWorld(b.x, b.z, b.yaw, 0, b.depth * 0.5 + yardD * 0.5 + 0.15)
  push(
    byKind.pad,
    LU_MAX_PAD,
    {
      kind: 'pad',
      x: back.x,
      y: y0,
      z: back.z,
      sx: yardW,
      sy: 0.05,
      sz: yardD,
      yaw: b.yaw,
      tip: 0,
      hex: LU_GROUND.greenLit,
      plotId: plot.id,
      tone: 0,
      grow: 1,
      fenceIndex: 0,
      tippable: false,
    },
    half,
  )
  // Rear + two sides in local space — skip street front (−Z).
  let fi = 0
  const segs: { lx: number; lz: number; yawOff: number; len: number }[] = []
  {
    const n = Math.max(1, Math.round(yardW / FENCE_SEG_M))
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n - 0.5
      segs.push({
        lx: t * yardW,
        lz: b.depth * 0.5 + yardD + 0.08,
        yawOff: 0,
        len: FENCE_SEG_M * 0.92,
      })
    }
    const nS = Math.max(1, Math.round(yardD / FENCE_SEG_M))
    for (let i = 0; i < nS; i++) {
      const t = (i + 0.5) / nS
      segs.push({
        lx: -yardW * 0.5,
        lz: b.depth * 0.5 + t * yardD,
        yawOff: Math.PI * 0.5,
        len: FENCE_SEG_M * 0.92,
      })
      segs.push({
        lx: yardW * 0.5,
        lz: b.depth * 0.5 + t * yardD,
        yawOff: Math.PI * 0.5,
        len: FENCE_SEG_M * 0.92,
      })
    }
  }
  for (const s of segs) {
    const w = localToWorld(b.x, b.z, b.yaw, s.lx, s.lz)
    push(
      byKind.fence,
      LU_MAX_FENCE,
      {
        kind: 'fence',
        x: w.x,
        y: y0 + 0.18,
        z: w.z,
        sx: s.len,
        sy: 0.36,
        sz: 0.07,
        yaw: b.yaw + s.yawOff,
        tip: 0,
        hex: LU_GROUND.fence,
        plotId: plot.id,
        tone: 0,
        grow: 1,
        fenceIndex: fi++,
        tippable: false,
      },
      half,
    )
  }
  // Green patches beside the house.
  for (const side of [-1, 1] as const) {
    const g = localToWorld(b.x, b.z, b.yaw, side * (b.width * 0.55 + 0.6), 0.2)
    push(
      byKind.pad,
      LU_MAX_PAD,
      {
        kind: 'pad',
        x: g.x,
        y: y0 + 0.01,
        z: g.z,
        sx: 1.1,
        sy: 0.04,
        sz: Math.max(1.2, b.depth * 0.55),
        yaw: b.yaw,
        tip: 0,
        hex: LU_GROUND.greenDeep,
        plotId: plot.id,
        tone: 0,
        grow: 1,
        fenceIndex: 0,
        tippable: false,
      },
      half,
    )
  }
  const yardArea = yardW * yardD
  const trees = treeCountFromArea(yardArea)
  const cols = Math.max(1, Math.min(3, Math.ceil(Math.sqrt(trees))))
  let placed = 0
  for (let r = 0; r < cols && placed < trees; r++) {
    for (let c = 0; c < cols && placed < trees; c++) {
      const lx = (c + 0.5) / cols - 0.5
      const lz = (r + 0.5) / cols
      const w = localToWorld(
        b.x,
        b.z,
        b.yaw,
        lx * yardW * 0.7,
        b.depth * 0.5 + 0.4 + lz * (yardD - 0.5),
      )
      push(
        byKind.tree,
        LU_MAX_TREE,
        {
          kind: 'tree',
          x: w.x,
          y: y0,
          z: w.z,
          sx: 0.7,
          sy: 1,
          sz: 0.7,
          yaw: b.yaw,
          tip: 0,
          hex: LU_GROUND.crown,
          plotId: plot.id,
          tone: 0,
          grow: 1,
          fenceIndex: 0,
          tippable: false,
        },
        half,
      )
      placed++
    }
  }
  steps.push({
    rule: 'HOUSING_YARD',
    inputs: `front ${b.width.toFixed(1)} depth ${b.depth.toFixed(1)} yard ${yardArea.toFixed(0)}`,
    output: `pad+fence${fi}+trees${trees}`,
    reason: `yard behind house · trees=floor(area/${TREE_AREA_M2}) · fence skips frontage`,
  })
}

function placeCommerce(
  byKind: Record<LuKind, LuInstance[]>,
  plot: MorphPlot,
  b: BuildingInstance,
  y0: number,
  half: number,
  fields: PlotCityFields | undefined,
  steps: LuTrace['steps'],
) {
  const courtD = Math.max(1.0, Math.min(2.8, b.depth * 0.35))
  const front = localToWorld(b.x, b.z, b.yaw, 0, -(b.depth * 0.5 + courtD * 0.5 + 0.1))
  push(
    byKind.pad,
    LU_MAX_PAD,
    {
      kind: 'pad',
      x: front.x,
      y: y0,
      z: front.z,
      sx: b.width * 0.95,
      sy: 0.05,
      sz: courtD,
      yaw: b.yaw,
      tip: 0,
      hex: LU_GROUND.stoneLit,
      plotId: plot.id,
      tone: 0,
      grow: 1,
      fenceIndex: 0,
      tippable: false,
    },
    half,
  )
  const walk = localToWorld(b.x, b.z, b.yaw, 0, -(b.depth * 0.5 + courtD + 0.55))
  push(
    byKind.strip,
    LU_MAX_STRIP,
    {
      kind: 'strip',
      x: walk.x,
      y: y0 + 0.02,
      z: walk.z,
      sx: b.width * 1.05,
      sy: 0.04,
      sz: 0.9,
      yaw: b.yaw,
      tip: 0,
      hex: LU_GROUND.walk,
      plotId: plot.id,
      tone: 0,
      grow: 1,
      fenceIndex: 0,
      tippable: false,
    },
    half,
  )
  const road = fields?.roadAccess ?? 0.4
  steps.push({
    rule: 'COMMERCE_FORECOURT',
    inputs: `roadAccess ${road.toFixed(2)} width ${b.width.toFixed(1)}`,
    output: 'stone forecourt + sidewalk strip',
    reason: 'paved forecourt on street face · sidewalk along edge',
  })
}

function placeIndustry(
  byKind: Record<LuKind, LuInstance[]>,
  plot: MorphPlot,
  b: BuildingInstance,
  y0: number,
  half: number,
  steps: LuTrace['steps'],
) {
  const yardD = Math.max(1.6, Math.min(5.5, b.depth * 0.7))
  const back = localToWorld(b.x, b.z, b.yaw, 0, b.depth * 0.5 + yardD * 0.45)
  push(
    byKind.pad,
    LU_MAX_PAD,
    {
      kind: 'pad',
      x: back.x,
      y: y0,
      z: back.z,
      sx: Math.max(b.width * 1.05, 4),
      sy: 0.05,
      sz: yardD,
      yaw: b.yaw,
      tip: 0,
      hex: LU_GROUND.stoneDeep,
      plotId: plot.id,
      tone: 0,
      grow: 1,
      fenceIndex: 0,
      tippable: false,
    },
    half,
  )
  // Loading dock on street face.
  const dock = localToWorld(b.x, b.z, b.yaw, 0, -(b.depth * 0.5 + 0.35))
  push(
    byKind.crate,
    LU_MAX_CRATE,
    {
      kind: 'crate',
      x: dock.x,
      y: y0 + 0.2,
      z: dock.z,
      sx: Math.min(b.width * 0.7, 4.5),
      sy: 0.45,
      sz: 0.55,
      yaw: b.yaw,
      tip: 0,
      hex: LU_GROUND.stoneLit,
      plotId: plot.id,
      tone: 0,
      grow: 1,
      fenceIndex: 0,
      tippable: false,
    },
    half,
  )
  const crates = crateCountFromFrontage(b.width)
  for (let i = 0; i < crates; i++) {
    const t = (i + 0.5) / Math.max(1, crates) - 0.5
    const p = localToWorld(b.x, b.z, b.yaw, t * b.width * 0.7, -(b.depth * 0.5 + 1.0))
    const drum = i % 2 === 1
    push(
      byKind.crate,
      LU_MAX_CRATE,
      {
        kind: 'crate',
        x: p.x,
        y: y0 + (drum ? 0.28 : 0.22),
        z: p.z,
        sx: drum ? 0.35 : 0.45,
        sy: drum ? 0.55 : 0.4,
        sz: drum ? 0.35 : 0.45,
        yaw: b.yaw,
        tip: 0,
        hex: drum ? LU_GROUND.drum : LU_GROUND.crate,
        plotId: plot.id,
        tone: 0,
        grow: 1,
        fenceIndex: 0,
        tippable: true,
      },
      half,
    )
  }
  if (plot.area >= LU_TANK_YARD_M2) {
    const tank = localToWorld(b.x, b.z, b.yaw, b.width * 0.35, b.depth * 0.5 + yardD * 0.7)
    push(
      byKind.crate,
      LU_MAX_CRATE,
      {
        kind: 'crate',
        x: tank.x,
        y: y0 + 0.55,
        z: tank.z,
        sx: 1.1,
        sy: 1.1,
        sz: 1.1,
        yaw: b.yaw,
        tip: 0,
        hex: LU_GROUND.drum,
        plotId: plot.id,
        tone: 0,
        grow: 1,
        fenceIndex: 0,
        tippable: false,
      },
      half,
    )
  }
  if (b.industryKind === 'rail' || b.landUse === 'yard') {
    for (let i = 0; i < 5; i++) {
      const p = localToWorld(b.x, b.z, b.yaw, 0, b.depth * 0.5 + 0.8 + i * 1.1)
      push(
        byKind.rail,
        LU_MAX_RAIL,
        {
          kind: 'rail',
          x: p.x,
          y: y0 + 0.04,
          z: p.z,
          sx: 0.9,
          sy: 0.06,
          sz: 0.22,
          yaw: b.yaw,
          tip: 0,
          hex: LU_GROUND.rail,
          plotId: plot.id,
          tone: 0,
          grow: 1,
          fenceIndex: 0,
          tippable: false,
        },
        half,
      )
      push(
        byKind.rail,
        LU_MAX_RAIL,
        {
          kind: 'rail',
          x: p.x,
          y: y0 + 0.02,
          z: p.z,
          sx: 1.2,
          sy: 0.04,
          sz: 0.12,
          yaw: b.yaw + Math.PI * 0.5,
          tip: 0,
          hex: LU_GROUND.stoneDeep,
          plotId: plot.id,
          tone: 0,
          grow: 1,
          fenceIndex: 0,
          tippable: false,
        },
        half,
      )
    }
  }
  steps.push({
    rule: 'INDUSTRY_YARD',
    inputs: `area ${plot.area.toFixed(0)} front ${b.width.toFixed(1)} kind ${b.industryKind ?? 'factory'}`,
    output: `paved+dock+crates${crates}${plot.area >= LU_TANK_YARD_M2 ? '+tank' : ''}${b.industryKind === 'rail' || b.landUse === 'yard' ? '+rail' : ''}`,
    reason: `crates from frontage÷${CRATE_BAY_M} · tank if area≥${LU_TANK_YARD_M2}`,
  })
}

function placeCivic(
  byKind: Record<LuKind, LuInstance[]>,
  plot: MorphPlot,
  b: BuildingInstance,
  y0: number,
  half: number,
  steps: LuTrace['steps'],
) {
  const plazaD = Math.max(1.4, Math.min(3.5, b.depth * 0.4))
  const front = localToWorld(b.x, b.z, b.yaw, 0, -(b.depth * 0.5 + plazaD * 0.5 + 0.15))
  push(
    byKind.pad,
    LU_MAX_PAD,
    {
      kind: 'pad',
      x: front.x,
      y: y0,
      z: front.z,
      sx: b.width * 1.05,
      sy: 0.05,
      sz: plazaD,
      yaw: b.yaw,
      tip: 0,
      hex: LU_GROUND.plaza,
      plotId: plot.id,
      tone: 0,
      grow: 1,
      fenceIndex: 0,
      tippable: false,
    },
    half,
  )
  // Steps to entrance.
  for (let i = 0; i < 3; i++) {
    const p = localToWorld(b.x, b.z, b.yaw, 0, -(b.depth * 0.5 + 0.15 + i * 0.22))
    push(
      byKind.pad,
      LU_MAX_PAD,
      {
        kind: 'pad',
        x: p.x,
        y: y0 + 0.04 + i * 0.05,
        z: p.z,
        sx: Math.min(b.width * 0.45, 3.2),
        sy: 0.06,
        sz: 0.28,
        yaw: b.yaw,
        tip: 0,
        hex: LU_GROUND.stoneDeep,
        plotId: plot.id,
        tone: 0,
        grow: 1,
        fenceIndex: 0,
        tippable: false,
      },
      half,
    )
  }
  const trees = Math.max(2, Math.min(5, Math.round(b.width / 4)))
  for (let i = 0; i < trees; i++) {
    const t = (i + 0.5) / trees - 0.5
    const p = localToWorld(b.x, b.z, b.yaw, t * b.width * 0.85, -(b.depth * 0.5 + plazaD * 0.75))
    push(
      byKind.tree,
      LU_MAX_TREE,
      {
        kind: 'tree',
        x: p.x,
        y: y0,
        z: p.z,
        sx: 0.75,
        sy: 1.05,
        sz: 0.75,
        yaw: b.yaw,
        tip: 0,
        hex: LU_GROUND.crown,
        plotId: plot.id,
        tone: 0,
        grow: 1,
        fenceIndex: 0,
        tippable: false,
      },
      half,
    )
  }
  steps.push({
    rule: 'CIVIC_PLAZA',
    inputs: `width ${b.width.toFixed(1)}`,
    output: `plaza + steps3 + treeRow${trees}`,
    reason: 'plaza on entrance face · trees in a row · steps to door',
  })
}

function placeOpen(
  byKind: Record<LuKind, LuInstance[]>,
  plot: MorphPlot,
  y0: number,
  half: number,
  use: LandUse,
  fields: PlotCityFields | undefined,
  steps: LuTrace['steps'],
) {
  const c = ringCentroid(plot.ring)
  const flat = fields?.flatness ?? 0.5
  const span = Math.sqrt(Math.max(16, plot.area))
  const patches = Math.max(2, Math.min(6, Math.round(span / 6)))
  for (let i = 0; i < patches; i++) {
    const ang = (i / patches) * Math.PI * 2
    const r = span * 0.22
    const x = c.x + Math.cos(ang) * r
    const z = c.z + Math.sin(ang) * r
    const earth = flat < 0.35 || use === 'farm'
    push(
      byKind.pad,
      LU_MAX_PAD,
      {
        kind: 'pad',
        x,
        y: y0,
        z,
        sx: span * 0.28,
        sy: 0.04,
        sz: span * 0.22,
        yaw: ang * 0.25,
        tip: 0,
        hex: earth ? LU_GROUND.earth : LU_GROUND.greenLit,
        plotId: plot.id,
        tone: earth ? 2 : 0,
        grow: 1,
        fenceIndex: 0,
        tippable: false,
      },
      half,
    )
  }
  const trees = treeCountFromArea(plot.area * (use === 'park' ? 0.55 : 0.25))
  const n = Math.min(trees, 6)
  for (let i = 0; i < n; i++) {
    const ang = (i / Math.max(1, n)) * Math.PI * 2 + 0.4
    const r = span * 0.18
    push(
      byKind.tree,
      LU_MAX_TREE,
      {
        kind: 'tree',
        x: c.x + Math.cos(ang) * r,
        y: y0,
        z: c.z + Math.sin(ang) * r,
        sx: 0.85,
        sy: 1.1,
        sz: 0.85,
        yaw: ang,
        tip: 0,
        hex: LU_GROUND.crown,
        plotId: plot.id,
        tone: 0,
        grow: 1,
        fenceIndex: 0,
        tippable: false,
      },
      half,
    )
  }
  steps.push({
    rule: 'OPEN_GROUND',
    inputs: `use ${use} area ${plot.area.toFixed(0)} flat ${flat.toFixed(2)}`,
    output: `patches${patches}+trees${n}`,
    reason: 'grass/scrub density from area · earth when low flatness',
  })
}

function placeStreets(
  byKind: Record<LuKind, LuInstance[]>,
  graph: RoadGraph,
  roads: RoadNetworkParams,
  heightAt: HeightFn,
  half: number,
) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const deg = new Map<number, number>()
  for (const n of graph.nodes) deg.set(n.id, 0)
  for (const e of graph.edges) {
    deg.set(e.nodeA, (deg.get(e.nodeA) ?? 0) + 1)
    deg.set(e.nodeB, (deg.get(e.nodeB) ?? 0) + 1)
  }
  const mainsAt = new Map<number, number>()
  for (const e of graph.edges) {
    if (e.tier !== 'main') continue
    mainsAt.set(e.nodeA, (mainsAt.get(e.nodeA) ?? 0) + 1)
    mainsAt.set(e.nodeB, (mainsAt.get(e.nodeB) ?? 0) + 1)
  }

  for (const e of graph.edges) {
    const a = byId.get(e.nodeA)
    const b = byId.get(e.nodeB)
    if (!a || !b) continue
    const dx = b.x - a.x
    const dz = b.z - a.z
    const len = Math.hypot(dx, dz)
    if (len < 1) continue
    const ux = dx / len
    const uz = dz / len
    const px = -uz
    const pz = ux
    const yaw = Math.atan2(ux, uz)
    const halfW = edgeHalfWidth(e.tier, roads)
    const walkW = SIDEWALK_W[e.tier]
    const y = (heightAt(a.x, a.z) + heightAt(b.x, b.z)) * 0.5 + 0.55

    // Curb + sidewalk accents — mains/collectors both sides; locals one side only.
    const sides = e.tier === 'local' ? ([1] as const) : ([-1, 1] as const)
    for (const side of sides) {
      const cx = (a.x + b.x) * 0.5 + px * (halfW + CURB_W * 0.5) * side
      const cz = (a.z + b.z) * 0.5 + pz * (halfW + CURB_W * 0.5) * side
      push(
        byKind.strip,
        LU_MAX_STRIP,
        {
          kind: 'strip',
          x: cx,
          y: y + 0.02,
          z: cz,
          sx: CURB_W,
          sy: 0.05,
          sz: len * 0.98,
          yaw,
          tip: 0,
          hex: LU_GROUND.curb,
          plotId: -1,
          tone: 0,
          grow: 1,
          fenceIndex: 0,
          tippable: false,
        },
        half,
      )
      if (e.tier === 'local') continue
      const wx = (a.x + b.x) * 0.5 + px * (halfW + CURB_W + walkW * 0.5) * side
      const wz = (a.z + b.z) * 0.5 + pz * (halfW + CURB_W + walkW * 0.5) * side
      push(
        byKind.strip,
        LU_MAX_STRIP,
        {
          kind: 'strip',
          x: wx,
          y: y + 0.015,
          z: wz,
          sx: walkW,
          sy: 0.04,
          sz: len * 0.98,
          yaw,
          tip: 0,
          hex: LU_GROUND.walk,
          plotId: -1,
          tone: 0,
          grow: 1,
          fenceIndex: 0,
          tippable: false,
        },
        half,
      )
    }

    // Lane dashes on mains.
    if (e.tier === 'main') {
      const step = LANE_DASH_M + LANE_GAP_M
      const n = Math.max(1, Math.floor(len / step))
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n
        const x = a.x + dx * t
        const z = a.z + dz * t
        push(
          byKind.mark,
          LU_MAX_MARK,
          {
            kind: 'mark',
            x,
            y: y + 0.03,
            z,
            sx: 0.18,
            sy: 0.03,
            sz: LANE_DASH_M,
            yaw,
            tip: 0,
            hex: LU_GROUND.dash,
            plotId: -1,
            tone: 0,
            grow: 1,
            fenceIndex: 0,
            tippable: false,
          },
          half,
        )
      }
    }

    // Lamps along mains / collectors.
    const spacing = lampSpacingForTier(e.tier)
    if (spacing > 0) {
      const n = Math.max(1, Math.floor(len / spacing))
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n
        const x = a.x + dx * t + px * (halfW + walkW + 0.35)
        const z = a.z + dz * t + pz * (halfW + walkW + 0.35)
        push(
          byKind.lamp,
          LU_MAX_LAMP,
          {
            kind: 'lamp',
            x,
            y: heightAt(x, z) + 0.5,
            z,
            sx: 1,
            sy: 1,
            sz: 1,
            yaw,
            tip: 0,
            hex: LU_GROUND.lamp,
            plotId: -1,
            tone: 0,
            grow: 1,
            fenceIndex: 0,
            tippable: false,
          },
          half,
        )
      }
    }
  }

  // Crossings where two mains meet (degree ≥ 3 and ≥2 main edges).
  for (const n of graph.nodes) {
    if ((deg.get(n.id) ?? 0) < 3) continue
    if ((mainsAt.get(n.id) ?? 0) < 2) continue
    const y = heightAt(n.x, n.z) + 0.56
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2
      push(
        byKind.mark,
        LU_MAX_MARK,
        {
          kind: 'mark',
          x: n.x + Math.cos(ang) * 2.2,
          y,
          z: n.z + Math.sin(ang) * 2.2,
          sx: CROSSING_BAND_M * 4,
          sy: 0.03,
          sz: CROSSING_BAND_M,
          yaw: ang,
          tip: 0,
          hex: LU_GROUND.zebra,
          plotId: -1,
          tone: 0,
          grow: 1,
          fenceIndex: 0,
          tippable: false,
        },
        half,
      )
    }
  }
}

/** Compact rule trace for audits — prefer distinct land uses. */
export function formatLuTraces(traces: LuTrace[], limit = 3): string {
  const pick: LuTrace[] = []
  const want = ['housing', 'commerce', 'industry', 'civic', 'park', 'yard'] as const
  for (const u of want) {
    const hit = traces.find((t) => t.use === u || (u === 'industry' && t.use === 'yard'))
    if (hit && !pick.includes(hit)) pick.push(hit)
    if (pick.length >= limit) break
  }
  for (const t of traces) {
    if (pick.length >= limit) break
    if (!pick.includes(t)) pick.push(t)
  }
  return pick
    .map((t) => {
      const body = t.steps
        .map((s) => `${s.output}: ${s.reason} → ${s.rule}`)
        .join('\n')
      return `#${t.plotId} · ${t.use} · ${t.summary}\n${body}`
    })
    .join('\n\n')
}
