/**
 * Orthographic isometric camera for the illustration view toggle.
 * Classic 45° yaw + ~35° down; frames the built field. Orbit/zoom stay on.
 * Screenshot framing: city (default), mid (½ dist), close (¼ dist) on a focus.
 */

import { OrthographicCamera, PerspectiveCamera } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef, useState, useEffect } from 'react'
import type { OrthographicCamera as OrthoCam, PerspectiveCamera as PerspCam } from 'three'
import { DECAY_FIELD_HALF } from './params.ts'

const YAW = Math.PI / 4
const ELEV = (35 * Math.PI) / 180
const TARGET_Y = 2

export type IllustrationFrameKind = 'city' | 'mid' | 'close'

/** Distance scale vs default plate (`half * 1.85`). */
const DIST_SCALE: Record<IllustrationFrameKind, number> = {
  city: 1,
  mid: 0.5,
  close: 0.25,
}

/** Ortho zoom scale — pairs with distance so framing matches perspective intent. */
const ZOOM_SCALE: Record<IllustrationFrameKind, number> = {
  city: 1,
  mid: 2,
  close: 4,
}

type FrameState = {
  kind: IllustrationFrameKind
  tx: number
  tz: number
  rev: number
}

let frameState: FrameState = { kind: 'city', tx: 0, tz: 0, rev: 0 }
const frameListeners = new Set<() => void>()

function notifyFrame() {
  for (const l of frameListeners) l()
}

export function getIllustrationFrame(): FrameState {
  return frameState
}

/**
 * Set Illustration View framing for screenshots / audits.
 * `mid` / `close` orbit a world xz focus (residential district); `city` uses origin.
 */
export function setIllustrationFrame(
  kind: IllustrationFrameKind,
  target?: { x: number; z: number },
): FrameState {
  const tx = kind === 'city' ? 0 : (target?.x ?? frameState.tx)
  const tz = kind === 'city' ? 0 : (target?.z ?? frameState.tz)
  frameState = { kind, tx, tz, rev: frameState.rev + 1 }
  // Cancel any in-flight agent ease so audits/snaps stay exact.
  focusAnim = null
  notifyFrame()
  return frameState
}

/** Smooth Illustration focus for Demo Agent director (ease in/out). */
type FocusAnim = {
  fromX: number
  fromZ: number
  toX: number
  toZ: number
  fromKind: IllustrationFrameKind
  toKind: IllustrationFrameKind
  t0: number
  dur: number
}
let focusAnim: FocusAnim | null = null

function easeInOutCubic(t: number): number {
  const u = Math.max(0, Math.min(1, t))
  return u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2
}

/**
 * Ease pan/zoom to a lot. Default ~1.1s move; caller holds ~1.5s before next.
 */
export function easeIllustrationFocus(
  target: { x: number; z: number },
  kind: IllustrationFrameKind = 'mid',
  durationMs = 1100,
): void {
  focusAnim = {
    fromX: frameState.tx,
    fromZ: frameState.tz,
    toX: target.x,
    toZ: target.z,
    fromKind: frameState.kind,
    toKind: kind,
    t0: performance.now(),
    dur: Math.max(200, durationMs),
  }
}

/** Tick smooth focus — call from R3F useFrame while Demo Agent runs. */
export function tickIllustrationFocusAnim(now = performance.now()): boolean {
  if (!focusAnim) return false
  const u = easeInOutCubic((now - focusAnim.t0) / focusAnim.dur)
  const tx = focusAnim.fromX + (focusAnim.toX - focusAnim.fromX) * u
  const tz = focusAnim.fromZ + (focusAnim.toZ - focusAnim.fromZ) * u
  const nextKind =
    focusAnim.fromKind === focusAnim.toKind
      ? focusAnim.toKind
      : u < 0.45
        ? focusAnim.fromKind
        : focusAnim.toKind
  frameState = {
    kind: nextKind,
    tx,
    tz,
    rev: frameState.rev + 1,
  }
  notifyFrame()
  if (u >= 1) {
    frameState = {
      kind: focusAnim.toKind,
      tx: focusAnim.toX,
      tz: focusAnim.toZ,
      rev: frameState.rev + 1,
    }
    focusAnim = null
    notifyFrame()
    return false
  }
  return true
}

/** Prefer published housing focus; else a ring offset away from downtown. */
export function residentialFocusOrFallback(): { x: number; z: number } {
  const w = window as unknown as {
    __decayHousingFocus?: { x: number; z: number; n?: number }
  }
  const f = w.__decayHousingFocus
  if (
    f &&
    Number.isFinite(f.x) &&
    Number.isFinite(f.z) &&
    (f.n ?? 1) > 0 &&
    Math.hypot(f.x, f.z) >= 40
  ) {
    return { x: f.x, z: f.z }
  }
  // Typical housing ring — not the downtown core at origin.
  return { x: 52, z: -38 }
}

/** Main-street commerce cluster for Stage 3 mid captures. */
export function commerceFocusOrFallback(): { x: number; z: number } {
  const w = window as unknown as {
    __decayCommerceFocus?: { x: number; z: number; n?: number }
  }
  const f = w.__decayCommerceFocus
  if (f && Number.isFinite(f.x) && Number.isFinite(f.z) && (f.n ?? 1) > 0) {
    return { x: f.x, z: f.z }
  }
  return { x: 28, z: 18 }
}

/** Corner shop focus for Stage 3 close captures. */
export function cornerShopFocusOrFallback(): { x: number; z: number } {
  const w = window as unknown as {
    __decayCornerShopFocus?: { x: number; z: number; n?: number }
  }
  const f = w.__decayCornerShopFocus
  if (f && Number.isFinite(f.x) && Number.isFinite(f.z) && (f.n ?? 1) > 0) {
    return { x: f.x, z: f.z }
  }
  return { x: 36, z: -22 }
}

/** Industrial district focus for Stage 4 mid/close captures. */
export function industryFocusOrFallback(): { x: number; z: number } {
  const w = window as unknown as {
    __decayIndustryFocus?: { x: number; z: number; n?: number }
  }
  const f = w.__decayIndustryFocus
  if (f && Number.isFinite(f.x) && Number.isFinite(f.z) && (f.n ?? 1) > 0) {
    return { x: f.x, z: f.z }
  }
  return { x: -48, z: 42 }
}

/** Town hall / largest civic for Stage 5 mid/close captures. */
export function civicFocusOrFallback(): { x: number; z: number } {
  const w = window as unknown as {
    __decayCivicFocus?: { x: number; z: number; n?: number }
  }
  const f = w.__decayCivicFocus
  if (f && Number.isFinite(f.x) && Number.isFinite(f.z) && (f.n ?? 1) > 0) {
    return { x: f.x, z: f.z }
  }
  return { x: 12, z: 8 }
}

export function isometricPosition(dist: number): [number, number, number] {
  return [
    Math.cos(ELEV) * Math.sin(YAW) * dist,
    TARGET_Y + Math.sin(ELEV) * dist,
    Math.cos(ELEV) * Math.cos(YAW) * dist,
  ]
}

function isometricAround(
  dist: number,
  tx: number,
  tz: number,
  /** Pull camera xz toward focus so LOD near/mid bands engage on the district. */
  xzPull = 0,
): [number, number, number] {
  const [dx, dy, dz] = isometricPosition(dist)
  const pull = Math.max(0, Math.min(0.85, xzPull))
  return [tx + dx * (1 - pull), dy, tz + dz * (1 - pull)]
}

export function IllustrationCamera({
  active,
  jumpIn = false,
}: {
  active: boolean
  jumpIn?: boolean
}) {
  const illustration = active && !jumpIn
  const { size, controls } = useThree()
  const orthoRef = useRef<OrthoCam>(null)
  const perspRef = useRef<PerspCam>(null)
  const half = DECAY_FIELD_HALF
  const [frameRev, setFrameRev] = useState(frameState.rev)

  useEffect(() => {
    const onFrame = () => setFrameRev(frameState.rev)
    frameListeners.add(onFrame)
    return () => {
      frameListeners.delete(onFrame)
    }
  }, [])

  useFrame(() => {
    if (illustration) tickIllustrationFocusAnim()
  })

  const kind = frameState.kind
  const dist = half * 1.85 * DIST_SCALE[kind]
  const tx = kind === 'city' ? 0 : frameState.tx
  const tz = kind === 'city' ? 0 : frameState.tz
  // Mid/close: keep plate zoom, but sit nearer in xz so roofs/trim use near LOD.
  const xzPull = kind === 'close' ? 0.62 : kind === 'mid' ? 0.4 : 0
  const isoPos = isometricAround(dist, tx, tz, xzPull)

  useLayoutEffect(() => {
    const c = controls as {
      target: { set: (x: number, y: number, z: number) => void }
      update: () => void
    } | null
    const pos = isometricAround(dist, tx, tz, xzPull)

    if (illustration) {
      const cam = orthoRef.current
      if (!cam) return
      cam.position.set(pos[0], pos[1], pos[2])
      cam.lookAt(tx, TARGET_Y, tz)
      cam.near = 0.5
      cam.far = 5000
      const viewH = (half * 2.48) / ZOOM_SCALE[kind]
      cam.zoom = Math.max(0.28, size.height / Math.max(1, viewH))
      cam.updateProjectionMatrix()
      if (c) {
        c.target.set(tx, TARGET_Y, tz)
        c.update()
      }
      return
    }

    const cam = perspRef.current
    if (!cam || jumpIn) return
    cam.position.set(0, 340, 12)
    cam.lookAt(0, TARGET_Y, 0)
    cam.near = 0.05
    cam.far = 4000
    cam.updateProjectionMatrix()
    if (c) {
      c.target.set(0, TARGET_Y, 0)
      c.update()
    }
  }, [illustration, jumpIn, size.height, half, dist, tx, tz, kind, xzPull, frameRev, controls])

  return (
    <>
      <PerspectiveCamera
        ref={perspRef}
        makeDefault={!illustration}
        position={[0, 340, 12]}
        fov={62}
        near={0.05}
        far={4000}
      />
      <OrthographicCamera
        ref={orthoRef}
        makeDefault={illustration}
        position={isoPos}
        near={0.5}
        far={5000}
        zoom={1}
      />
    </>
  )
}
