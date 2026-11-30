/**
 * Orthographic isometric camera for the illustration view toggle.
 * Classic 45° yaw + ~35° down; frames the built field. Orbit/zoom stay on.
 */

import { OrthographicCamera, PerspectiveCamera } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef } from 'react'
import type { OrthographicCamera as OrthoCam, PerspectiveCamera as PerspCam } from 'three'
import { DECAY_FIELD_HALF } from './params.ts'

const YAW = Math.PI / 4
const ELEV = (35 * Math.PI) / 180
const TARGET_Y = 2

function isometricPosition(dist: number): [number, number, number] {
  return [
    Math.cos(ELEV) * Math.sin(YAW) * dist,
    TARGET_Y + Math.sin(ELEV) * dist,
    Math.cos(ELEV) * Math.cos(YAW) * dist,
  ]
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
  const dist = half * 1.85
  const isoPos = isometricPosition(dist)

  useLayoutEffect(() => {
    const c = controls as {
      target: { set: (x: number, y: number, z: number) => void }
      update: () => void
    } | null
    const pos = isometricPosition(dist)

    if (illustration) {
      const cam = orthoRef.current
      if (!cam) return
      cam.position.set(pos[0], pos[1], pos[2])
      cam.lookAt(0, TARGET_Y, 0)
      cam.near = 0.5
      cam.far = 5000
      // Zoom out so the whole built field fills the frame with a little margin.
      const viewH = half * 2.85
      cam.zoom = Math.max(0.28, size.height / Math.max(1, viewH))
      cam.updateProjectionMatrix()
      if (c) {
        c.target.set(0, TARGET_Y, 0)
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
  }, [illustration, jumpIn, size.height, half, dist, controls])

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
