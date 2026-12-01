/**
 * Cell-grid LOD instanced meshes (3 bands per archetype, city-wide).
 * Band chosen by projected screen size (perspective distance+FOV, ortho zoom).
 * Matrices rewritten only when cell bands change. Wear attrs update separately.
 */

import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Object3D,
  type BufferGeometry,
  type Material,
} from 'three'
import { wallFamilyIdForBuilding } from './buildingWearMaterial.ts'
import {
  applyMidInstanceCap,
  applyNearInstanceCap,
  assignCellBandsProjected,
  assignUniformZoomBands,
  cellBandsChanged,
  lodCellIndex,
  lodPxThresholds,
  LOD_CELL_DIV,
  recordZoomLodSnapshot,
  reportLodTier,
  weatherDetailFromZoomT,
  type DetailLevel,
  type LodBand,
} from './detailLod.ts'
import {
  lodTraceBeginFrame,
  lodTraceEnabled,
  lodTraceEndFrame,
  lodTraceMeshCounts,
} from './lodTrace.ts'

type PlaceLike = {
  form?: string | null
  inst: {
    plotId: number
    x: number
    z: number
    floorY: number
    yaw: number
    width: number
    depth: number
    storyHeight: number
    /** Present on city BuildingInstance — used by row scaleY stretch. */
    stories?: number
    landUse?: string | null
  }
}

function landIdx(lu: string | null | undefined): number {
  if (lu === 'industry') return 0
  if (lu === 'commerce') return 1
  if (lu === 'housing') return 2
  if (lu === 'civic') return 3
  if (lu === 'park') return 4
  if (lu === 'farm') return 5
  if (lu === 'yard') return 6
  if (lu === 'backYard') return 7
  return 2
}

let meshSeq = 0

export function LodArchetypeMeshes({
  places,
  detailLevel,
  halfExtent,
  geoNear,
  geoMid,
  geoFar,
  scaleY,
  wearMaterial,
  wearOf,
  stageOf,
  reclaimLitOf,
  claimBandsOf,
  wearRevision = 0,
  wallForm,
  castShadows = false,
  /**
   * One LOD band from ortho zoom for every building (no per-footprint px).
   * Defaults on when castShadows (Illustration city).
   */
  uniformZoomLod,
}: {
  places: PlaceLike[]
  detailLevel: DetailLevel
  halfExtent: number
  geoNear: BufferGeometry
  geoMid: BufferGeometry
  geoFar: BufferGeometry
  scaleY?: (inst: PlaceLike['inst']) => number
  /** Shared wear shader (vertex-color base). */
  wearMaterial?: Material
  wearOf?: (plotId: number) => number
  stageOf?: (plotId: number) => number
  reclaimLitOf?: (plotId: number) => number
  claimBandsOf?: (plotId: number) => { g: number; m: number; t: number }
  /** Bumps when timeline wear changes — attrs only. */
  wearRevision?: number
  /** Storyboard wall family for aMatId (kits keep vertex colors; boxes use this). */
  wallForm?: string
  /** Illustration view: near+mid bands cast soft shadows onto ground/roads. */
  castShadows?: boolean
  uniformZoomLod?: boolean
}) {
  const useUniformZoom = uniformZoomLod ?? castShadows
  const nearRef = useRef<InstancedMesh>(null)
  const midRef = useRef<InstancedMesh>(null)
  const farRef = useRef<InstancedMesh>(null)
  const dummy = useMemo(() => new Object3D(), [])
  const cap = Math.max(4, places.length)
  const lastBands = useRef<LodBand[] | null>(null)
  const cellPxRef = useRef(new Float32Array(LOD_CELL_DIV * LOD_CELL_DIV))
  const scaleYFn = scaleY
  const bandIndexRef = useRef<{ near: number[]; mid: number[]; far: number[] }>({
    near: [],
    mid: [],
    far: [],
  })
  const meshIdRef = useRef(`lod-${++meshSeq}`)

  const matrices = useMemo(() => {
    const out: Matrix4[] = new Array(places.length)
    for (let i = 0; i < places.length; i++) {
      const { inst } = places[i]!
      // Lift 0.01 above ground to avoid z-fight with roads/ground.
      dummy.position.set(inst.x, inst.floorY + 0.01, inst.z)
      dummy.rotation.set(0, inst.yaw, 0)
      const sy = scaleYFn ? scaleYFn(inst) : inst.storyHeight
      dummy.scale.set(inst.width, sy, inst.depth)
      dummy.updateMatrix()
      out[i] = dummy.matrix.clone()
    }
    return out
  }, [places, dummy, scaleYFn])

  const cellOf = useMemo(() => {
    return places.map((p) => lodCellIndex(p.inst.x, p.inst.z, halfExtent))
  }, [places, halfExtent])

  /** Max world height + instance count per cell (match instance Y scale). */
  const { cellHeights, cellCounts } = useMemo(() => {
    const n = LOD_CELL_DIV * LOD_CELL_DIV
    const heights = new Float32Array(n)
    const counts = new Float32Array(n)
    for (let i = 0; i < places.length; i++) {
      const { inst } = places[i]!
      const cell = cellOf[i]!
      const sy = scaleYFn
        ? scaleYFn(inst)
        : Math.max(inst.storyHeight || 0, inst.stories || 0, 1.2)
      const h = Math.max(sy, 1.2)
      if (h > heights[cell]!) heights[cell] = h
      counts[cell]! += 1
    }
    for (let i = 0; i < n; i++) {
      if (heights[i]! < 0.1) heights[i] = 4
    }
    return { cellHeights: heights, cellCounts: counts }
  }, [places, cellOf, scaleYFn])

  const writeWearAttrs = (
    mesh: InstancedMesh,
    indices: number[],
  ) => {
    if (!wearOf || !wearMaterial) return
    const n = Math.max(indices.length, 1)
    const wears = new Float32Array(n)
    const stages = new Float32Array(n)
    const lands = new Float32Array(n)
    const seeds = new Float32Array(n)
    const fails = new Float32Array(n)
    const matIds = new Float32Array(n)
    const lit = new Float32Array(n)
    const claimBands = new Float32Array(n * 3)
    for (let i = 0; i < indices.length; i++) {
      const p = places[indices[i]!]!
      const pid = p.inst.plotId
      const bands = claimBandsOf?.(pid) ?? { g: 0, m: 0, t: 0 }
      const isC = bands.g + bands.m + bands.t > 0
      wears[i] = isC ? Math.min(wearOf(pid), 1.35) : wearOf(pid)
      stages[i] = stageOf?.(pid) ?? 0
      lands[i] = landIdx(p.inst.landUse)
      seeds[i] = ((pid * 2654435761) >>> 0) / 4294967295
      fails[i] = 0
      matIds[i] = wallFamilyIdForBuilding(places[indices[i]!]!.form ?? wallForm)
      lit[i] = isC ? 1 : reclaimLitOf?.(pid) ?? 0
      const o = i * 3
      claimBands[o] = bands.g
      claimBands[o + 1] = bands.m
      claimBands[o + 2] = bands.t
    }
    const g = mesh.geometry
    g.setAttribute('aWear', new InstancedBufferAttribute(wears, 1))
    g.setAttribute('aStage', new InstancedBufferAttribute(stages, 1))
    g.setAttribute('aLandUse', new InstancedBufferAttribute(lands, 1))
    g.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 1))
    g.setAttribute('aFailSide', new InstancedBufferAttribute(fails, 1))
    g.setAttribute('aMatId', new InstancedBufferAttribute(matIds, 1))
    g.setAttribute('aReclaimLit', new InstancedBufferAttribute(lit, 1))
    g.setAttribute('aClaimBands', new InstancedBufferAttribute(claimBands, 3))
  }

  const applyBands = (bands: LodBand[]) => {
    const near = nearRef.current
    const mid = midRef.current
    const far = farRef.current
    if (!near || !mid || !far) return
    const ni: number[] = []
    const mi: number[] = []
    const fi: number[] = []
    for (let i = 0; i < places.length; i++) {
      const band = bands[cellOf[i]!] ?? 'far'
      // Frustum-culled cells are omitted from every band (not drawn).
      if (band === 'culled') continue
      const m = matrices[i]!
      if (band === 'near') {
        near.setMatrixAt(ni.length, m)
        ni.push(i)
      } else if (band === 'mid') {
        mid.setMatrixAt(mi.length, m)
        mi.push(i)
      } else {
        far.setMatrixAt(fi.length, m)
        fi.push(i)
      }
    }
    near.count = ni.length
    mid.count = mi.length
    far.count = fi.length
    near.instanceMatrix.needsUpdate = true
    mid.instanceMatrix.needsUpdate = true
    far.instanceMatrix.needsUpdate = true
    near.visible = ni.length > 0
    mid.visible = mi.length > 0
    far.visible = fi.length > 0
    bandIndexRef.current = { near: ni, mid: mi, far: fi }
    writeWearAttrs(near, ni)
    writeWearAttrs(mid, mi)
    writeWearAttrs(far, fi)
    reportLodTier(meshIdRef.current, {
      near: ni.length,
      mid: mi.length,
      far: fi.length,
    })
  }

  useLayoutEffect(() => {
    lastBands.current = null
    lastCamKey.current = ''
    lodDirty.current = true
    // Start mid so first frame isn’t all far boxes before useFrame runs.
    const midFill: LodBand[] = new Array(LOD_CELL_DIV * LOD_CELL_DIV).fill('mid')
    applyBands(midFill)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matrices, cellOf, detailLevel, wearMaterial, cellHeights])

  // Wear-only refresh — reuse last band assignment (attrs only; never rewrite matrices).
  useLayoutEffect(() => {
    const { near, mid, far } = bandIndexRef.current
    const nMesh = nearRef.current
    const mMesh = midRef.current
    const fMesh = farRef.current
    if (!nMesh || !mMesh || !fMesh) return
    if (!wearOf || !wearMaterial) return
    writeWearAttrs(nMesh, near)
    writeWearAttrs(mMesh, mid)
    writeWearAttrs(fMesh, far)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wearRevision, wearOf, stageOf, reclaimLitOf, claimBandsOf, wearMaterial])

  const lastCamKey = useRef('')
  /** Single writer: only this path may rewrite tier matrices (dirty flag). */
  const lodDirty = useRef(true)
  /** Illustration uniform-zoom: one shared previous band (not per-cell). */
  const lastUniformBand = useRef<LodBand | null>(null)
  useFrame(({ camera, size }) => {
    if (typeof document !== 'undefined' && document.hidden) return
    // At tight ortho zoom, skip near-band shadow casts — color pass already has
    // the detail; the shadow map was pushing quarter-zoom over 2.5M tris.
    const nearMesh = nearRef.current
    if (nearMesh) {
      const orthoZoom = (camera as { isOrthographicCamera?: boolean; zoom?: number })
        .isOrthographicCamera
        ? (camera as { zoom: number }).zoom
        : 0
      nearMesh.castShadow = !!castShadows && orthoZoom < 4
    }

    // Camera fingerprint from matrix + zoom (quantized) — pure function input.
    const zoom =
      (camera as { isOrthographicCamera?: boolean; zoom?: number })
        .isOrthographicCamera
        ? (camera as { zoom: number }).zoom
        : 1
    const e = camera.matrixWorld.elements
    const camKey = `${e[12].toFixed(3)}|${e[13].toFixed(3)}|${e[14].toFixed(3)}|${e[0].toFixed(4)}|${e[5].toFixed(4)}|${e[10].toFixed(4)}|${zoom.toFixed(4)}|${size.height}|uz${useUniformZoom ? 1 : 0}`
    const camStill = camKey === lastCamKey.current && !lodDirty.current

    if (camStill) {
      // (a) Camera + timeline unchanged → DO NOTHING: no re-sort, no count/matrix rewrite.
      const { near, mid, far } = bandIndexRef.current
      const counts = { near: near.length, mid: mid.length, far: far.length }
      reportLodTier(meshIdRef.current, counts)
      if (lodTraceEnabled()) {
        lodTraceBeginFrame(true)
        lodTraceMeshCounts(meshIdRef.current, counts, true)
        const thr = lodPxThresholds(detailLevel)
        const samples = []
        const bands = lastBands.current
        if (bands) {
          for (let c = 0; c < bands.length; c++) {
            samples.push({
              meshId: meshIdRef.current,
              cell: c,
              tier: bands[c]!,
              px: cellPxRef.current[c] || 0,
              nearPx: thr.near,
              midPx: thr.mid,
            })
          }
        }
        lodTraceEndFrame(
          true,
          samples,
          [],
          [],
          new Map([[meshIdRef.current, counts]]),
        )
      }
      return
    }

    lastCamKey.current = camKey
    lodDirty.current = false
    lodTraceBeginFrame(false)

    let raw: LodBand[]
    let uniZoomT = 0
    if (useUniformZoom) {
      // One band from global zoomT — same for every building.
      const uni = assignUniformZoomBands({
        camera,
        canvasHeight: size.height,
        detailLevel,
        prevBand: lastUniformBand.current,
        outPx: cellPxRef.current,
      })
      lastUniformBand.current = uni.band
      uniZoomT = uni.zoomT
      raw = uni.bands
    } else {
      // Hysteresis uses pre-cap bands so the soft near-cap cannot fight the threshold.
      raw = assignCellBandsProjected({
        camera,
        canvasHeight: size.height,
        halfExtent,
        detailLevel,
        cellHeights,
        cellCounts,
        prevBands: lastBands.current,
        outPx: cellPxRef.current,
        freezeSmooth: false,
      })
    }
    if (!cellBandsChanged(lastBands.current, raw)) {
      const { near, mid, far } = bandIndexRef.current
      const counts = {
        near: near.length,
        mid: mid.length,
        far: far.length,
      }
      reportLodTier(meshIdRef.current, counts)
      if (useUniformZoom) {
        recordZoomLodSnapshot({
          zoomT: uniZoomT,
          band: lastUniformBand.current ?? 'far',
          detail: weatherDetailFromZoomT(uniZoomT),
          ...counts,
        })
      }
      return
    }
    lastBands.current = raw.slice() as LodBand[]
    const bands = raw.slice() as LodBand[]
    // Caps demote some cells → random flat neighbours. Skip in Illustration.
    if (!useUniformZoom) {
      applyNearInstanceCap(bands, cellPxRef.current, cellCounts)
      applyMidInstanceCap(bands, cellPxRef.current, cellCounts)
    }
    applyBands(bands)
    if (useUniformZoom) {
      const { near, mid, far } = bandIndexRef.current
      recordZoomLodSnapshot({
        zoomT: uniZoomT,
        band: lastUniformBand.current ?? 'far',
        detail: weatherDetailFromZoomT(uniZoomT),
        near: near.length,
        mid: mid.length,
        far: far.length,
      })
    }

    if (lodTraceEnabled()) {
      const thr = lodPxThresholds(detailLevel)
      const seen = new Map<number, number>()
      const doubleDrawn: number[] = []
      for (let i = 0; i < places.length; i++) {
        const cell = cellOf[i]!
        const b = bands[cell]
        if (!b || b === 'culled') continue
        const n = (seen.get(cell) || 0) + 1
        seen.set(cell, n)
        if (n > 1) doubleDrawn.push(cell)
      }
      const { near, mid, far } = bandIndexRef.current
      const counts = { near: near.length, mid: mid.length, far: far.length }
      lodTraceMeshCounts(meshIdRef.current, counts, false)
      const samples = bands.map((tier, cell) => ({
        meshId: meshIdRef.current,
        cell,
        tier,
        px: cellPxRef.current[cell] || 0,
        nearPx: thr.near,
        midPx: thr.mid,
      }))
      lodTraceEndFrame(
        false,
        samples,
        doubleDrawn,
        [],
        new Map([[meshIdRef.current, counts]]),
      )
    }
  })

  const mat = wearMaterial ?? undefined

  return (
    <group>
      <instancedMesh
        ref={nearRef}
        args={[geoNear, mat, cap]}
        frustumCulled={false}
        raycast={() => null}
        /* Only near-band casts — shadow pass must not redraw mid/far detail. */
        castShadow={castShadows}
        receiveShadow={false}
      >
        {!wearMaterial ? (
          <meshStandardMaterial vertexColors roughness={0.8} metalness={0.04} />
        ) : null}
      </instancedMesh>
      <instancedMesh
        ref={midRef}
        args={[geoMid, mat, cap]}
        frustumCulled={false}
        raycast={() => null}
        castShadow={false}
        receiveShadow={false}
      >
        {!wearMaterial ? (
          <meshStandardMaterial vertexColors roughness={0.8} metalness={0.04} />
        ) : null}
      </instancedMesh>
      <instancedMesh
        ref={farRef}
        args={[geoFar, mat, cap]}
        frustumCulled={false}
        raycast={() => null}
        castShadow={false}
        receiveShadow={false}
      >
        {!wearMaterial ? (
          <meshStandardMaterial vertexColors roughness={0.82} metalness={0.04} />
        ) : null}
      </instancedMesh>
    </group>
  )
}
