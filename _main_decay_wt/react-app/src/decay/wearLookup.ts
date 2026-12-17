/** Shared wear lookup props for parts-kit detail layers. */

import type { Material } from 'three'

export type ClaimBandAttrs = { g: number; m: number; t: number }

export type WearLookupProps = {
  wearMaterial?: Material
  wearOf?: (plotId: number) => number
  stageOf?: (plotId: number) => number
  reclaimLitOf?: (plotId: number) => number
  /** Per-band adopt tint class 0–3 for ground / middle / top. */
  claimBandsOf?: (plotId: number) => ClaimBandAttrs
  wearRevision?: number
  /** Illustration view: near/mid LOD bands cast soft shadows. */
  castShadows?: boolean
}
