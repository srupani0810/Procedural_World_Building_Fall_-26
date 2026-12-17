/**
 * Illustration-view only: one soft directional shadow map from upper-left.
 * Shadow darkens toward road/ground teal, not pure black (via intensity + fill).
 */

import { useEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import {
  DirectionalLight,
  PCFSoftShadowMap,
  type OrthographicCamera as OrthoCam,
} from 'three'
import { DECAY_FIELD_HALF, ILLUSTRATION_SHADOW_TEAL } from './params.ts'

const MAP = 2048
/** Wide ortho frustum so the whole 520 field stays in the shadow camera. */
const HALF = DECAY_FIELD_HALF * 1.65

export function IllustrationKeyLight({ active }: { active: boolean }) {
  const lightRef = useRef<DirectionalLight>(null)
  const { gl, scene } = useThree()

  useEffect(() => {
    const prevEnabled = gl.shadowMap.enabled
    const prevType = gl.shadowMap.type
    if (active) {
      gl.shadowMap.enabled = true
      gl.shadowMap.type = PCFSoftShadowMap
      gl.shadowMap.needsUpdate = true
    } else {
      gl.shadowMap.enabled = false
    }
    return () => {
      gl.shadowMap.enabled = prevEnabled
      gl.shadowMap.type = prevType
    }
  }, [active, gl])

  useEffect(() => {
    const light = lightRef.current
    if (!light || !active) return
    light.target.position.set(0, 0, 0)
    scene.add(light.target)
    const cam = light.shadow.camera as OrthoCam
    cam.left = -HALF
    cam.right = HALF
    cam.top = HALF
    cam.bottom = -HALF
    cam.near = 40
    cam.far = 1400
    cam.updateProjectionMatrix()
    light.shadow.mapSize.set(MAP, MAP)
    light.shadow.bias = -0.0004
    light.shadow.normalBias = 0.02
    // Darken toward teal family, not pure black (keep fill lights for tint).
    const sh = light.shadow as DirectionalLight['shadow'] & { intensity?: number }
    if (typeof sh.intensity === 'number') sh.intensity = 0.72
    light.shadow.autoUpdate = true
    light.shadow.needsUpdate = true
    return () => {
      scene.remove(light.target)
    }
  }, [active, scene])

  if (!active) return null

  return (
    <directionalLight
      ref={lightRef}
      // Upper-left key matching the reference plate.
      position={[180, 260, 140]}
      intensity={1.55}
      color="#FFF0D8"
      castShadow
      userData={{ shadowTint: ILLUSTRATION_SHADOW_TEAL }}
    />
  )
}
