/**
 * Noise heightfield ground — same createNoise / streamed-plane approach as Weathering.
 * No buildings, no click-to-claim. Owned by the DECAY tab.
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  BackSide,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Fog,
  PlaneGeometry,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  type Mesh,
} from 'three'
import { createNoise, terrainAmplitude, type TerrainParams } from '../terrainParams.ts'
import {
  FOG_COLOR,
  FOG_COLOR_NEW,
  SKY_HORIZON,
  SKY_HORIZON_NEW,
  SKY_ZENITH,
  SKY_ZENITH_NEW,
} from './decayPalette.ts'
import {
  DECAY_FIELD_SIZE,
  ILLUSTRATION_CREAM,
  ILLUSTRATION_STONE,
  JUMP_FOG,
  JUMP_SKY,
  JUMP_SKY_ZENITH,
} from './params.ts'

import { getEndPaletteGrungy, GRUNGE } from './grungePalette.ts'

/** 0 at t=0 (warm New), 1 by ~20s (plum-lavender After). */
function skyBlend(t: number): number {
  return Math.max(0, Math.min(1, t / 20))
}

/** Extra dusky grade toward grunge haze by t=48 when end palette is on. */
function grungeHazeAmt(t: number): number {
  if (!getEndPaletteGrungy()) return 0
  return Math.max(0, Math.min(1, t / 48)) * 0.55
}

const GROUND_VERT = /* glsl */ `
attribute vec3 color;
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  vColor = color;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`

const GROUND_FRAG = /* glsl */ `
uniform vec3 uLit;
uniform vec3 uShade;
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorld;
#include <fog_pars_fragment>
void main() {
  vec3 n = normalize(vNormal);
  vec3 lightDir = normalize(vec3(0.45, 1.0, 0.2));
  float ndl = clamp(dot(n, lightDir) * 0.65 + 0.35, 0.0, 1.0);
  ndl = smoothstep(0.15, 0.85, ndl);
  gl_FragColor = vec4(mix(uShade, uLit, ndl), 1.0);
}
`

function createGroundMaterial() {
  return new ShaderMaterial({
    fog: true,
    toneMapped: false,
    side: DoubleSide,
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      {
        // Default lavender empty field (#B8B1B6 / #837C88).
        uLit: { value: new Color('#B8B1B6') },
        uShade: { value: new Color('#837C88') },
      },
    ]),
    vertexShader: GROUND_VERT,
    fragmentShader: GROUND_FRAG,
  })
}

function buildFollowGroundGeometry(
  ox: number,
  oz: number,
  size: number,
  sample: (x: number, z: number) => number,
  heightScale: number,
  segments: number,
): BufferGeometry {
  const geo = new PlaneGeometry(size, size, segments, segments)
  const positions = geo.attributes.position
  const colors = new Float32Array(positions.count * 3)

  for (let i = 0; i < positions.count; i++) {
    const lx = positions.getX(i)
    const ly = positions.getY(i)
    const wx = ox + lx
    const wz = oz - ly
    const n = sample(wx, wz)
    positions.setZ(i, n * heightScale + 0.25)
    // New-stage ground #B8B1B6 (pale grey-lilac) after fog/light.
    const t = (n + 1) * 0.5
    colors[i * 3] = 0.72 + t * 0.04 // R → ~#B8
    colors[i * 3 + 1] = 0.69 + t * 0.04 // G → ~#B1
    colors[i * 3 + 2] = 0.71 + t * 0.04 // B → ~#B6
  }

  positions.needsUpdate = true
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  geo.computeBoundingBox()
  geo.computeBoundingSphere()
  return geo
}

/** Continuous noise sheet anchored at origin while orbiting. */
export function StreamedNoiseGround({
  terrain,
  fogDensity,
  illustration = false,
  timelineT = 0,
}: {
  terrain: TerrainParams
  fogDensity: number
  illustration?: boolean
  timelineT?: number
}) {
  const geoRef = useRef<BufferGeometry | null>(null)
  const groundRef = useRef<{ geometry: BufferGeometry; ox: number; oz: number } | null>(null)
  const [ground, setGround] = useState<{
    geometry: BufferGeometry
    ox: number
    oz: number
  } | null>(null)
  const groundMat = useMemo(() => createGroundMaterial(), [])
  useEffect(() => () => groundMat.dispose(), [groundMat])
  const groundHex = useMemo(() => {
    const g = grungeHazeAmt(timelineT)
    if (illustration) {
      return new Color(ILLUSTRATION_STONE).lerp(new Color(GRUNGE.ground), g).getStyle()
    }
    return new Color('#B8B1B6').lerp(new Color(GRUNGE.ground), g * 0.85).getStyle()
  }, [illustration, timelineT])
  useEffect(() => {
    if (illustration) {
      groundMat.uniforms.uLit!.value.set(groundHex)
      groundMat.uniforms.uShade!.value.set(
        new Color(groundHex).multiplyScalar(0.82).getStyle(),
      )
    } else {
      groundMat.uniforms.uLit!.value.set(groundHex)
      groundMat.uniforms.uShade!.value.set('#837C88')
    }
  }, [illustration, groundMat, groundHex])

  const sample = useMemo(() => createNoise(terrain), [terrain])
  const heightScale = terrainAmplitude(terrain)
  const segments = Math.max(48, Math.round(terrain.detail * 1.25))
  const genKey = `${terrain.noiseId}|${terrain.frequency}|${terrain.amplitude}|${terrain.octaves}|${terrain.persistence}|${segments}|${heightScale}|${fogDensity}`

  const remesh = (ox: number, oz: number) => {
    const size = DECAY_FIELD_SIZE
    const segs = Math.max(48, Math.round(size / 2.7))
    const next = buildFollowGroundGeometry(ox, oz, size, sample, heightScale, segs)
    geoRef.current?.dispose()
    geoRef.current = next
    const payload = { geometry: next, ox, oz }
    groundRef.current = payload
    setGround(payload)
  }

  useEffect(() => {
    remesh(0, 0)
    return () => {
      geoRef.current?.dispose()
      geoRef.current = null
      groundRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- remesh when terrain/fog change
  }, [genKey, sample, heightScale, segments, fogDensity])

  if (!ground) return null

  return (
    <mesh
      geometry={ground.geometry}
      position={[ground.ox, 0, ground.oz]}
      rotation={[-Math.PI / 2, 0, 0]}
      frustumCulled={false}
      receiveShadow={illustration}
      castShadow={false}
    >
      {illustration ? (
        // MeshStandard so the soft shadow map can tint stone toward dark teal.
        <meshStandardMaterial
          color={groundHex}
          roughness={0.98}
          metalness={0}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
      ) : (
        <primitive object={groundMat} attach="material" />
      )}
    </mesh>
  )
}

export function DecaySky({
  jumpIn = false,
  timelineT = 0,
  illustration = false,
}: {
  jumpIn?: boolean
  timelineT?: number
  illustration?: boolean
}) {
  const meshRef = useRef<Mesh>(null)
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uHorizon: { value: new Color('#D3C9D8') },
          uZenith: { value: new Color('#8B90A8') },
        },
        vertexShader: /* glsl */ `
varying vec3 vDir;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vDir = world.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * world;
}`,
        fragmentShader: /* glsl */ `
uniform vec3 uHorizon;
uniform vec3 uZenith;
varying vec3 vDir;
void main() {
  float h = normalize(vDir).y;
  float up = smoothstep(0.0, 0.42, h);
  gl_FragColor = vec4(mix(uHorizon, uZenith, up), 1.0);
}`,
      }),
    [],
  )
  useEffect(() => () => mat.dispose(), [mat])

  useEffect(() => {
    const g = grungeHazeAmt(timelineT)
    const haze = new Color(GRUNGE.haze)
    if (illustration && !jumpIn) {
      const cream = new Color(ILLUSTRATION_CREAM)
      mat.uniforms.uHorizon!.value.copy(cream.clone().lerp(haze, g * 0.85))
      mat.uniforms.uZenith!.value.copy(cream.clone().lerp(haze, g * 0.65))
    } else if (jumpIn) {
      mat.uniforms.uHorizon!.value.set(JUMP_SKY)
      mat.uniforms.uZenith!.value.set(JUMP_SKY_ZENITH)
    } else {
      const u = skyBlend(timelineT)
      const hz = new Color(SKY_HORIZON_NEW).lerp(new Color(SKY_HORIZON), u)
      const zn = new Color(SKY_ZENITH_NEW).lerp(new Color(SKY_ZENITH), u)
      mat.uniforms.uHorizon!.value.copy(hz.lerp(haze, g))
      mat.uniforms.uZenith!.value.copy(zn.lerp(haze, g * 0.75))
    }
  }, [jumpIn, mat, timelineT, illustration])

  useFrame(({ camera }) => {
    const mesh = meshRef.current
    if (!mesh) return
    mesh.position.x = camera.position.x
    mesh.position.z = camera.position.z
  })
  return (
    <mesh ref={meshRef} frustumCulled={false} renderOrder={-20} raycast={() => null}>
      <sphereGeometry args={[2200, 28, 16]} />
      <primitive object={mat} attach="material" />
    </mesh>
  )
}

export function DecayFog({
  density,
  jumpIn = false,
  timelineT = 0,
  illustration = false,
}: {
  density: number
  jumpIn?: boolean
  timelineT?: number
  illustration?: boolean
}) {
  const { scene, camera } = useThree()
  const fogRef = useRef<Fog | null>(null)
  const densityRef = useRef(density)
  densityRef.current = density
  const jumpRef = useRef(jumpIn)
  jumpRef.current = jumpIn
  const tRef = useRef(timelineT)
  tRef.current = timelineT
  const illRef = useRef(illustration)
  illRef.current = illustration

  useEffect(() => {
    const fog = new Fog(new Color(FOG_COLOR_NEW), 40, 120)
    fogRef.current = fog
    scene.fog = fog
    return () => {
      if (scene.fog === fog) scene.fog = null
      fogRef.current = null
    }
  }, [scene])

  useFrame(() => {
    const fog = fogRef.current
    if (!fog) return
    if (scene.fog !== fog) scene.fog = fog
    const jp = jumpRef.current
    const ill = illRef.current
    const g = grungeHazeAmt(tRef.current)
    const haze = new Color(GRUNGE.haze)
    if (ill && !jp) {
      fog.color.copy(new Color(ILLUSTRATION_CREAM).lerp(haze, g * 0.8))
    } else if (jp) fog.color.set(JUMP_FOG)
    else {
      const u = skyBlend(tRef.current)
      fog.color.copy(new Color(FOG_COLOR_NEW).lerp(new Color(FOG_COLOR), u).lerp(haze, g))
    }
    const d = Math.max(0.01, densityRef.current)
    if (jp) {
      // Soft distance haze from eye level — nearby street stays clear.
      fog.near = 28
      fog.far = Math.max(fog.near + 90, 140 + (1 - Math.min(1, d / 0.08)) * 80)
    } else if (ill) {
      const dist = Math.hypot(camera.position.x, camera.position.y, camera.position.z)
      // Haze only the far edge of the field. (Was dist*0.55: a milky veil over
      // the whole city that washed Reclaimed buildings to pale grey.)
      fog.near = Math.max(40, dist + 100)
      fog.far = Math.max(fog.near + 280, dist + DECAY_FIELD_SIZE * 1.1)
    } else {
      const dist = Math.hypot(camera.position.x, camera.position.y, camera.position.z)
      const thicken = Math.min(1, Math.max(0, (d - 0.02) / 0.12))
      fog.near = Math.max(20, dist * (0.35 - thicken * 0.1))
      fog.far = Math.max(fog.near + 200, dist + DECAY_FIELD_SIZE * (0.75 - thicken * 0.15))
    }
  })

  return null
}
