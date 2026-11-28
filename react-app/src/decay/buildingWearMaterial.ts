/**
 * Shared DECAY building wear material — one MeshStandardMaterial for all instances.
 * Wear is procedural from world/local position (no bitmaps, no UVs).
 * Vertex path never displaces mass; missing panel is a shaded void only.
 */

import {
  Color,
  DoubleSide,
  MeshStandardMaterial,
  Vector4,
  type IUniform,
} from 'three'
import {
  GLASS_LIT,
  RAMP_BRICK,
  RAMP_CORRUGATED,
  RAMP_CREAM,
  RAMP_GLASS,
  RAMP_MAUVE,
  RAMP_RUST,
  RAMP_SLATE,
  assertPaletteOk,
} from './decayPalette.ts'
import { LAND_USE_COLORS, type LandUseViewMode } from './landUse.ts'
import {
  assignMixedMaterial,
  materialId,
  toneHex,
  type MaterialityParams,
  type ShellMaterial,
} from './materiality.ts'

assertPaletteOk()

export type WearUniformBag = {
  uWearLayers: IUniform // xyzw: grime, rain, rust, chalk (strength * on)
  uWearLayers2: IUniform // xy: salt, moss; z: missingPanel strength*on; w: brokenPanes
  uToneBrick: IUniform
  uToneConcrete: IUniform
  uTonePlaster: IUniform
  uToneMetal: IUniform
  uToneClapboard: IUniform
  /** Per-material light / deep for chalk & grime (same hue family). */
  uLightBrick: IUniform
  uDeepBrick: IUniform
  uLightConcrete: IUniform
  uDeepConcrete: IUniform
  uLightPlaster: IUniform
  uDeepPlaster: IUniform
  uLightMetal: IUniform
  uDeepMetal: IUniform
  uLightClapboard: IUniform
  uDeepClapboard: IUniform
  uGlassDeep: IUniform
  uGlassLit: IUniform
  uGlassSoft: IUniform
  uToneSlate: IUniform
  uToneCream: IUniform
  uRustBase: IUniform
  uRustDeep: IUniform
  uVoidDeep: IUniform
  uGeoGate: IUniform // xy: panel startWear, panel cap; zw: gutter on*strength, gutter start
  /** 1 = Lab parts kit: start from vertex colors (wear 0 = Architecture look). */
  uUseVertexBase: IUniform
  /** 0 = Before palette, 1 = After palette (Lab vertex-color blend). */
  uEra: IUniform
  /** 0 = land use, 1 = stage, 2 = both (type shape + light stage). */
  uTintMode: IUniform
  uStageNew: IUniform
  uStageSettled: IUniform
  uStageAbandoned: IUniform
  uStageReclaimed: IUniform
  uLandIndustry: IUniform
  uLandCommerce: IUniform
  uLandHousing: IUniform
  uLandCivic: IUniform
  uLandPark: IUniform
  uLandFarm: IUniform
  uLandYard: IUniform
  uLandBackYard: IUniform
}

const ATTR_BLOCK = /* glsl */ `
attribute float aMatId;
attribute float aWear;
attribute float aFailSide;
attribute float aSeed;
attribute float aStage;
attribute float aLandUse;
attribute float aReclaimLit;
/** Packed ground/middle/top claim tint class — one attr (WebGL max-attribute limit). */
attribute vec3 aClaimBands;
varying float vMatId;
varying float vWear;
varying float vFailSide;
varying float vSeed;
varying float vStage;
varying float vLandUse;
varying float vReclaimLit;
varying float vClaimG;
varying float vClaimM;
varying float vClaimT;
varying vec3 vLocal;
varying vec3 vWorld;
`

const VERTEX_CHUNK = /* glsl */ `
#include <begin_vertex>
vMatId = aMatId;
vWear = aWear;
vFailSide = aFailSide;
vSeed = aSeed;
vStage = aStage;
vLandUse = aLandUse;
vReclaimLit = aReclaimLit;
vClaimG = aClaimBands.x;
vClaimM = aClaimBands.y;
vClaimT = aClaimBands.z;
vLocal = position;
#ifdef USE_INSTANCING
  vec4 decayWorld = instanceMatrix * vec4(transformed, 1.0);
  decayWorld = modelMatrix * decayWorld;
  vWorld = decayWorld.xyz;
#else
  vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif
`

const FRAG_HEADER = /* glsl */ `
varying float vMatId;
varying float vWear;
varying float vFailSide;
varying float vSeed;
varying float vStage;
varying float vLandUse;
varying float vReclaimLit;
varying float vClaimG;
varying float vClaimM;
varying float vClaimT;
varying vec3 vLocal;
varying vec3 vWorld;
uniform vec4 uWearLayers;
uniform vec4 uWearLayers2;
uniform vec3 uToneBrick;
uniform vec3 uToneConcrete;
uniform vec3 uTonePlaster;
uniform vec3 uToneMetal;
uniform vec3 uToneClapboard;
uniform vec3 uLightBrick;
uniform vec3 uDeepBrick;
uniform vec3 uLightConcrete;
uniform vec3 uDeepConcrete;
uniform vec3 uLightPlaster;
uniform vec3 uDeepPlaster;
uniform vec3 uLightMetal;
uniform vec3 uDeepMetal;
uniform vec3 uLightClapboard;
uniform vec3 uDeepClapboard;
uniform vec3 uGlassDeep;
uniform vec3 uGlassLit;
uniform vec3 uGlassSoft;
uniform vec3 uToneSlate;
uniform vec3 uToneCream;
uniform vec3 uRustBase;
uniform vec3 uRustDeep;
uniform vec3 uVoidDeep;
uniform vec4 uGeoGate;
uniform float uUseVertexBase;
uniform float uEra;
uniform float uTintMode;
uniform vec3 uStageNew;
uniform vec3 uStageSettled;
uniform vec3 uStageAbandoned;
uniform vec3 uStageReclaimed;
uniform vec3 uLandIndustry;
uniform vec3 uLandCommerce;
uniform vec3 uLandHousing;
uniform vec3 uLandCivic;
uniform vec3 uLandPark;
uniform vec3 uLandFarm;
uniform vec3 uLandYard;
uniform vec3 uLandBackYard;

float decayHash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float decayValueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = decayHash21(i);
  float b = decayHash21(i + vec2(1.0, 0.0));
  float c = decayHash21(i + vec2(0.0, 1.0));
  float d = decayHash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
`

const FRAG_CHUNK = /* glsl */ `
#include <color_fragment>

float wear = clamp(vWear, 0.0, 3.0);
float settled = smoothstep(0.15, 1.0, wear);
float abandoned = smoothstep(0.95, 2.05, wear);
float reclaim = smoothstep(2.1, 2.95, wear);
float isIndustry = 1.0 - step(0.5, vLandUse);

float grimeS = uWearLayers.x;
float rainS = 0.0; // no black streaks
float rustS = uWearLayers.z;
float chalkS = uWearLayers.w;
float saltS = uWearLayers2.x;
float mossS = 0.0; // no plants / moss / vegetation
float panelAmt = uWearLayers2.z;
float panesAmt = uWearLayers2.w;
float panelStart = uGeoGate.x;
float panelCap = uGeoGate.y;
float gutterAmt = uGeoGate.z;
float gutterStart = uGeoGate.w;

// Local box: y in [-0.5, 0.5] → relY 0 at floor, 1 at roof.
float relY = clamp(vLocal.y + 0.5, 0.0, 1.0);
float ax = abs(vLocal.x);
float az = abs(vLocal.z);
float edge = max(smoothstep(0.42, 0.5, ax), smoothstep(0.42, 0.5, az));
float face = 1.0 - edge;

// Which local face (same encoding as fail side).
float side = ax > az
  ? (vLocal.x >= 0.0 ? 1.0 : 3.0)
  : (vLocal.z >= 0.0 ? 2.0 : 0.0);
float onFail = step(0.5, 1.0 - abs(side - vFailSide));

vec3 baseTone = uToneBrick;
vec3 lightTone = uLightBrick;
vec3 deepTone = uDeepBrick;
if (vMatId > 0.5 && vMatId < 1.5) {
  baseTone = uToneConcrete; lightTone = uLightConcrete; deepTone = uDeepConcrete;
} else if (vMatId > 1.5 && vMatId < 2.5) {
  baseTone = uTonePlaster; lightTone = uLightPlaster; deepTone = uDeepPlaster;
} else if (vMatId > 2.5 && vMatId < 3.5) {
  baseTone = uToneMetal; lightTone = uLightMetal; deepTone = uDeepMetal;
} else if (vMatId > 3.5) {
  baseTone = uToneClapboard; lightTone = uLightClapboard; deepTone = uDeepClapboard;
}

float isBrick = 1.0 - step(0.5, abs(vMatId - 0.0));
float isMetal = 1.0 - step(0.5, abs(vMatId - 3.0));
float isPlaster = 1.0 - step(0.5, abs(vMatId - 2.0));
float isConcrete = 1.0 - step(0.5, abs(vMatId - 1.0));
float isClap = step(3.5, vMatId);

// City boxes: material tone (era already baked into uTone* via toneHex).
// Lab parts kit: per-part vertex colors (Before→After remapped on the attribute).
// uEra is declared for API parity; Lab applies era on the color attribute.
vec3 col = mix(baseTone, diffuseColor.rgb, step(0.5, uUseVertexBase));
col *= 1.0 + 0.0 * uEra;

// City boxes (no parts kit): slate roof cap + cream cornice so orbit reads Lille trim/roof.
float isBox = 1.0 - step(0.5, uUseVertexBase);
float roofCap = smoothstep(0.9, 0.98, relY);
float corniceBand = smoothstep(0.84, 0.88, relY) * (1.0 - smoothstep(0.9, 0.94, relY));
float stoopBand = (1.0 - smoothstep(0.0, 0.06, relY));
col = mix(col, uToneSlate, isBox * roofCap);
col = mix(col, uToneCream, isBox * max(corniceBand, stoopBand * 0.55));
// Soft lilac window cells at New (wear low); abandoned still goes deep violet later.
float winAlong0 = side == 1.0 || side == 3.0 ? vLocal.z : vLocal.x;
float winCell0 = 1.0 - smoothstep(0.12, 0.32, abs(fract(winAlong0 * 1.55 + vSeed) - 0.5));
float winBand0 = smoothstep(0.12, 0.28, relY) * (1.0 - smoothstep(0.72, 0.92, relY));
float winMask0 = face * winBand0 * winCell0;
float winNew = (1.0 - smoothstep(0.35, 0.85, wear));
col = mix(col, uGlassSoft, isBox * winMask0 * winNew * 0.85);

// Corrugation cue on metal — deepen in-hue, never gray.
float plate = abs(fract(vLocal.y * 14.0 + vSeed * 0.1) - 0.5);
col = mix(col, deepTone, isMetal * smoothstep(0.3, 0.48, plate) * 0.35);

// Painted clapboard: flat body + very subtle horizontal lines (not wood grain).
float clapLine = abs(fract(vLocal.y * 22.0) - 0.5);
col = mix(col, deepTone, isClap * smoothstep(0.42, 0.48, clapLine) * 0.18);

// World-space mottling (no UVs).
float blotch = decayValueNoise(vWorld.xz * 0.35 + vSeed * 3.1);
float blotch2 = decayValueNoise(vWorld.xz * 0.9 + vSeed * 7.7);

// Texture weathering — city-scale readable Before→After (0s vs 48s).
float texGain = 2.35;
float labBoost = 0.2 * step(0.5, uUseVertexBase);
// Floor-band claim tint class (0 none · 1 amber · 2 cool · 3 orange).
float bandTint = relY < 0.34 ? vClaimG : (relY < 0.67 ? vClaimM : vClaimT);
float bandClaimed = step(0.5, bandTint);
float anyClaimed = step(0.5, max(vClaimG, max(vClaimM, vClaimT)));

// —— Dust / chalking (settled+): lighten toward material light shade ——
vec3 chalkCol = mix(col, lightTone, 0.78);
float chalkMask = face * (0.3 + 0.6 * blotch) * (1.0 - isMetal * 0.45);
col = mix(col, chalkCol, clamp(settled * chalkS * chalkMask * (1.25 + labBoost) * texGain, 0.0, 0.96));

// —— Grime at base + under cornices / around windows — toward material deep ——
float baseGrime = (1.0 - smoothstep(0.0, 0.42, relY));
float roofGrime = smoothstep(0.7, 0.98, relY);
float winOccl = face * smoothstep(0.12, 0.28, relY) * (1.0 - smoothstep(0.72, 0.92, relY)) * 0.35;
float grimeMask = max(max(baseGrime, roofGrime * 0.95), winOccl) * (0.5 + 0.5 * blotch2);
vec3 grimeCol = mix(col, deepTone, 0.88);
col = mix(col, grimeCol, clamp(settled * grimeS * grimeMask * (1.45 + labBoost) * texGain, 0.0, 0.97));

// —— Rain disabled (no black streaks) ——
float streakId = floor((vWorld.x * cos(vSeed) + vWorld.z * sin(vSeed)) * 1.8 + vSeed * 11.0);
col = mix(col, col, abandoned * rainS * 0.0);

// —— Wear deepens in-hue (gentle; New stays bright terracotta) ——
float afterAmt = smoothstep(0.35, 2.35, wear);
col = mix(col, deepTone, afterAmt * 0.42);
col = mix(col, mix(col, deepTone, 0.35), afterAmt * face * 0.22);

// —— Abandoned windows → deep violet (never black) ——
float winAlong = side == 1.0 || side == 3.0 ? vLocal.z : vLocal.x;
float winCell = 1.0 - smoothstep(0.12, 0.32, abs(fract(winAlong * 1.55 + vSeed) - 0.5));
float winBand = smoothstep(0.12, 0.28, relY) * (1.0 - smoothstep(0.72, 0.92, relY));
float winMask = face * winBand * winCell;
vec3 winDark = uGlassDeep;
float winDarkAmt = smoothstep(0.7, 1.9, wear) * (1.0 - bandClaimed);
col = mix(col, winDark, clamp(winDarkAmt * winMask * 0.95, 0.0, 0.95));

// —— Rust (industry + metal) — orange-brown → deep rust ——
vec3 rustCol = mix(uRustBase, uRustDeep, 0.35 + 0.45 * blotch);
float rustFace = step(0.5, uUseVertexBase) * face * (0.2 + 0.35 * blotch);
float rustMask = max(edge, max(isMetal * (0.45 + 0.5 * blotch), rustFace));
rustMask = max(rustMask, isIndustry * face * (0.4 + 0.45 * blotch));
float drip = step(0.78, decayHash21(vec2(streakId, vSeed + 2.3)))
  * smoothstep(0.95, 0.25, relY)
  * max(edge, max(isMetal * 0.55, rustFace * 0.7));
float rustGain = (0.75 + 0.5 * isIndustry) * texGain;
col = mix(col, rustCol, clamp(abandoned * rustS * rustMask * (0.7 + 0.4 * blotch) * rustGain, 0.0, 0.97));
col = mix(col, uRustDeep, clamp(abandoned * rustS * drip * 0.8 * rustGain, 0.0, 0.88));

// —— Salt stains (brick) — chalky light of cream, still colored ——
float saltPatch = smoothstep(0.42, 0.85, blotch2) * face;
vec3 saltCol = mix(col, lightTone, 0.72);
float saltBrick = max(isBrick, step(0.5, uUseVertexBase) * face);
col = mix(col, saltCol, clamp(abandoned * saltS * saltBrick * saltPatch * (0.95 + labBoost) * texGain, 0.0, 0.92));

// Soft deepen into reclaim — mass stays readable (no moss). Unclaimed bands only.
col = mix(col, deepTone, reclaim * face * 0.45 * (1.0 - bandClaimed));
col = mix(col, col, mossS * 0.0);

// —— Sparse reoccupied lit (non-player) ——
float litGate = step(0.5, vReclaimLit) * reclaim * (1.0 - anyClaimed);
vec3 warmWin = uGlassLit;
float litWinMask = face * winBand * winCell;
col = mix(col, mix(col, warmWin, 0.9), litGate * litWinMask);

// —— Claim-and-adopt (shader only): clean band + tinted warm windows ——
vec3 cleanCol = mix(col, lightTone, 0.55);
col = mix(col, cleanCol, bandClaimed * (0.62 + 0.28 * face));
// Per-use window tint: 1 amber housing · 2 violet workshop · 3 orange market.
vec3 adoptWin = uGlassLit;
adoptWin = mix(adoptWin, uGlassDeep * 1.35 + vec3(0.15, 0.12, 0.28), step(1.5, bandTint) * (1.0 - step(2.5, bandTint)));
adoptWin = mix(adoptWin, vec3(1.0, 0.55, 0.18), step(2.5, bandTint));
col = mix(col, mix(col, adoptWin, 0.95), bandClaimed * litWinMask);

// —— Lit open door on ground when ground band claimed ——
float doorMask = face * (1.0 - step(0.5, abs(winAlong - (vSeed - 0.5) * 0.3)))
  * smoothstep(0.0, 0.05, relY) * (1.0 - smoothstep(0.28, 0.36, relY))
  * step(0.42, 1.0 - abs(side - 0.0));
doorMask = face * smoothstep(0.0, 0.06, relY) * (1.0 - smoothstep(0.3, 0.4, relY))
  * (1.0 - smoothstep(0.08, 0.22, abs(winAlong - (vSeed - 0.5) * 0.25)));
vec3 doorLit = uGlassLit;
col = mix(col, mix(col, doorLit, 0.9), step(0.5, vClaimG) * doorMask);

// —— Missing wall panel — suppressed on claimed bands (boards → open). ——
float along = winAlong;
float bay = 1.0 - smoothstep(0.12, 0.32, abs(along));
float storyBand = smoothstep(0.12, 0.22, relY) * (1.0 - smoothstep(0.38, 0.5, relY));
float panelMask = onFail * bay * storyBand;
float holeGate = smoothstep(panelStart, panelStart + 0.25, wear);
float hole = panelAmt * min(panelCap, holeGate) * panelMask * (1.0 - bandClaimed);
vec3 voidCol = uVoidDeep;
col = mix(col, voidCol, hole * 0.9);
col = mix(col, rustCol, hole * edge * 0.4);

// —— Broken panes — open (no void) on claimed bands. ——
float paneBand = smoothstep(0.28, 0.35, relY) * (1.0 - smoothstep(0.55, 0.62, relY));
float paneCell = 1.0 - smoothstep(0.08, 0.16, abs(fract(along * 3.2 + vSeed) - 0.5));
float paneGate = smoothstep(panelStart, panelStart + 0.3, wear);
float paneHole = panesAmt * paneGate * onFail * paneBand * paneCell * face * (1.0 - bandClaimed);
col = mix(col, voidCol, paneHole * 0.85);

// —— Gutter damage (roof-edge deepen in-hue, shader only). ——
float gutterBand = smoothstep(0.88, 0.98, relY) * edge;
float gutterGate = smoothstep(gutterStart, gutterStart + 0.3, wear);
col = mix(col, deepTone, gutterAmt * gutterGate * gutterBand * 0.85);

// —— Land use / stage tint (color only — no vertex move). ——
vec3 landCol = uLandHousing;
if (vLandUse < 0.5) landCol = uLandIndustry;
else if (vLandUse < 1.5) landCol = uLandCommerce;
else if (vLandUse < 2.5) landCol = uLandHousing;
else if (vLandUse < 3.5) landCol = uLandCivic;
else if (vLandUse < 4.5) landCol = uLandPark;
else if (vLandUse < 5.5) landCol = uLandFarm;
else if (vLandUse < 6.5) landCol = uLandYard;
else landCol = uLandBackYard;

vec3 stageCol = uStageNew;
if (vStage > 0.5 && vStage < 1.5) stageCol = uStageSettled;
else if (vStage > 1.5 && vStage < 2.5) stageCol = uStageAbandoned;
else if (vStage > 2.5) stageCol = uStageReclaimed;

// uTintMode: 0 normal · 1 landUse · 2 stage · 3 both
if (uTintMode > 0.5 && uTintMode < 1.5) {
  col = mix(col, landCol, 0.88);
} else if (uTintMode > 1.5 && uTintMode < 2.5) {
  col = mix(col, stageCol, 0.82);
} else if (uTintMode > 2.5) {
  col = mix(col, landCol, 0.72);
  col = mix(col, stageCol, 0.28);
}
// normal (≤ 0.5): keep material / wear color — no land or stage wash

diffuseColor.rgb = col;
`

function tintModeValue(mode: LandUseViewMode): number {
  if (mode === 'normal') return 0
  if (mode === 'landUse') return 1
  if (mode === 'stage') return 2
  return 3
}

export function createWearUniforms(mat: MaterialityParams): WearUniformBag {
  return {
    uWearLayers: {
      value: layerVec4(mat),
    },
    uWearLayers2: {
      value: layerVec4b(mat),
    },
    uToneBrick: { value: new Color(toneHex(mat, 'brick')) },
    uToneConcrete: { value: new Color(toneHex(mat, 'concrete')) },
    uTonePlaster: { value: new Color(toneHex(mat, 'plaster')) },
    uToneMetal: { value: new Color(toneHex(mat, 'metal')) },
    uToneClapboard: { value: new Color(toneHex(mat, 'clapboard')) },
    uLightBrick: { value: new Color(RAMP_BRICK.light) },
    uDeepBrick: { value: new Color(RAMP_BRICK.deep) },
    uLightConcrete: { value: new Color(RAMP_CREAM.light) },
    uDeepConcrete: { value: new Color(RAMP_CREAM.deep) },
    uLightPlaster: { value: new Color(RAMP_CREAM.light) },
    uDeepPlaster: { value: new Color(RAMP_CREAM.deep) },
    uLightMetal: { value: new Color(RAMP_CORRUGATED.light) },
    uDeepMetal: { value: new Color(RAMP_CORRUGATED.deep) },
    uLightClapboard: { value: new Color(RAMP_CREAM.light) },
    uDeepClapboard: { value: new Color(RAMP_MAUVE.deep) },
    uGlassDeep: { value: new Color(RAMP_GLASS.deep) },
    uGlassLit: { value: new Color(GLASS_LIT) },
    uGlassSoft: { value: new Color(RAMP_GLASS.base) },
    uToneSlate: { value: new Color(RAMP_SLATE.base) },
    uToneCream: { value: new Color(RAMP_CREAM.base) },
    uRustBase: { value: new Color(RAMP_RUST.base) },
    uRustDeep: { value: new Color(RAMP_RUST.deep) },
    uVoidDeep: { value: new Color(RAMP_SLATE.deep) },
    uGeoGate: {
      value: new Vector4(
        geoGateVec(mat).x,
        geoGateVec(mat).y,
        geoGateVec(mat).z,
        geoGateVec(mat).w,
      ),
    },
    uUseVertexBase: { value: 0 },
    uEra: { value: mat.era },
    uTintMode: { value: 0 },
    uStageNew: { value: new Color(RAMP_CREAM.base) },
    uStageSettled: { value: new Color('#C9A06A') },
    uStageAbandoned: { value: new Color('#A84828') },
    uStageReclaimed: { value: new Color('#8A4A78') },
    uLandIndustry: { value: new Color(LAND_USE_COLORS.industry) },
    uLandCommerce: { value: new Color(LAND_USE_COLORS.commerce) },
    uLandHousing: { value: new Color(LAND_USE_COLORS.housing) },
    uLandCivic: { value: new Color(LAND_USE_COLORS.civic) },
    uLandPark: { value: new Color(LAND_USE_COLORS.park) },
    uLandFarm: { value: new Color(LAND_USE_COLORS.farm) },
    uLandYard: { value: new Color(LAND_USE_COLORS.yard) },
    uLandBackYard: { value: new Color(LAND_USE_COLORS.backYard) },
  }
}

function layerVec4(mat: MaterialityParams) {
  return {
    x: mat.grime.on ? mat.grime.strength : 0,
    y: mat.rainStreaks.on ? mat.rainStreaks.strength : 0,
    z: mat.rust.on ? mat.rust.strength : 0,
    w: mat.chalk.on ? mat.chalk.strength : 0,
  }
}

function layerVec4b(mat: MaterialityParams) {
  return {
    x: mat.salt.on ? mat.salt.strength : 0,
    y: mat.moss.on ? mat.moss.strength : 0,
    z: mat.missingPanel.on ? mat.missingPanel.strength : 0,
    w: mat.brokenPanes.on ? mat.brokenPanes.strength : 0,
  }
}

function geoGateVec(mat: MaterialityParams) {
  return {
    x: Math.max(2, mat.missingPanel.startWear),
    y: Math.max(0, Math.min(1, mat.missingPanel.cap)),
    z: mat.gutterDamage.on ? mat.gutterDamage.strength : 0,
    w: Math.max(2, mat.gutterDamage.startWear),
  }
}

export function syncWearUniforms(
  u: WearUniformBag,
  mat: MaterialityParams,
  tintMode: LandUseViewMode = 'normal',
) {
  Object.assign(u.uWearLayers.value, layerVec4(mat))
  Object.assign(u.uWearLayers2.value, layerVec4b(mat))
  Object.assign(u.uGeoGate.value, geoGateVec(mat))
  ;(u.uToneBrick.value as Color).set(toneHex(mat, 'brick'))
  ;(u.uToneConcrete.value as Color).set(toneHex(mat, 'concrete'))
  ;(u.uTonePlaster.value as Color).set(toneHex(mat, 'plaster'))
  ;(u.uToneMetal.value as Color).set(toneHex(mat, 'metal'))
  ;(u.uToneClapboard.value as Color).set(toneHex(mat, 'clapboard'))
  ;(u.uLightBrick.value as Color).set(RAMP_BRICK.light)
  ;(u.uDeepBrick.value as Color).set(RAMP_BRICK.deep)
  ;(u.uLightConcrete.value as Color).set(RAMP_CREAM.light)
  ;(u.uDeepConcrete.value as Color).set(RAMP_CREAM.deep)
  ;(u.uLightPlaster.value as Color).set(RAMP_CREAM.light)
  ;(u.uDeepPlaster.value as Color).set(RAMP_CREAM.deep)
  ;(u.uLightMetal.value as Color).set(RAMP_CORRUGATED.light)
  ;(u.uDeepMetal.value as Color).set(RAMP_CORRUGATED.deep)
  ;(u.uLightClapboard.value as Color).set(RAMP_CREAM.light)
  ;(u.uDeepClapboard.value as Color).set(RAMP_MAUVE.deep)
  ;(u.uGlassDeep.value as Color).set(RAMP_GLASS.deep)
  ;(u.uGlassLit.value as Color).set(GLASS_LIT)
  ;(u.uGlassSoft.value as Color).set(RAMP_GLASS.base)
  ;(u.uToneSlate.value as Color).set(RAMP_SLATE.base)
  ;(u.uToneCream.value as Color).set(RAMP_CREAM.base)
  ;(u.uRustBase.value as Color).set(RAMP_RUST.base)
  ;(u.uRustDeep.value as Color).set(RAMP_RUST.deep)
  ;(u.uVoidDeep.value as Color).set(RAMP_SLATE.deep)
  u.uEra.value = mat.era
  u.uTintMode.value = tintModeValue(tintMode)
  ;(u.uLandIndustry.value as Color).set(LAND_USE_COLORS.industry)
  ;(u.uLandCommerce.value as Color).set(LAND_USE_COLORS.commerce)
  ;(u.uLandHousing.value as Color).set(LAND_USE_COLORS.housing)
  ;(u.uLandCivic.value as Color).set(LAND_USE_COLORS.civic)
  ;(u.uLandPark.value as Color).set(LAND_USE_COLORS.park)
  ;(u.uLandFarm.value as Color).set(LAND_USE_COLORS.farm)
  ;(u.uLandYard.value as Color).set(LAND_USE_COLORS.yard)
  ;(u.uLandBackYard.value as Color).set(LAND_USE_COLORS.backYard)
}

export function createBuildingWearMaterial(mat: MaterialityParams): {
  material: MeshStandardMaterial
  uniforms: WearUniformBag
} {
  const uniforms = createWearUniforms(mat)
  const material = new MeshStandardMaterial({
    color: RAMP_BRICK.base,
    roughness: 0.78,
    metalness: 0.02,
  })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWearLayers = uniforms.uWearLayers
    shader.uniforms.uWearLayers2 = uniforms.uWearLayers2
    shader.uniforms.uToneBrick = uniforms.uToneBrick
    shader.uniforms.uToneConcrete = uniforms.uToneConcrete
    shader.uniforms.uTonePlaster = uniforms.uTonePlaster
    shader.uniforms.uToneMetal = uniforms.uToneMetal
    shader.uniforms.uToneClapboard = uniforms.uToneClapboard
    shader.uniforms.uLightBrick = uniforms.uLightBrick
    shader.uniforms.uDeepBrick = uniforms.uDeepBrick
    shader.uniforms.uLightConcrete = uniforms.uLightConcrete
    shader.uniforms.uDeepConcrete = uniforms.uDeepConcrete
    shader.uniforms.uLightPlaster = uniforms.uLightPlaster
    shader.uniforms.uDeepPlaster = uniforms.uDeepPlaster
    shader.uniforms.uLightMetal = uniforms.uLightMetal
    shader.uniforms.uDeepMetal = uniforms.uDeepMetal
    shader.uniforms.uLightClapboard = uniforms.uLightClapboard
    shader.uniforms.uDeepClapboard = uniforms.uDeepClapboard
    shader.uniforms.uGlassDeep = uniforms.uGlassDeep
    shader.uniforms.uGlassLit = uniforms.uGlassLit
    shader.uniforms.uGlassSoft = uniforms.uGlassSoft
    shader.uniforms.uToneSlate = uniforms.uToneSlate
    shader.uniforms.uToneCream = uniforms.uToneCream
    shader.uniforms.uRustBase = uniforms.uRustBase
    shader.uniforms.uRustDeep = uniforms.uRustDeep
    shader.uniforms.uVoidDeep = uniforms.uVoidDeep
    shader.uniforms.uGeoGate = uniforms.uGeoGate
    shader.uniforms.uUseVertexBase = uniforms.uUseVertexBase
    shader.uniforms.uEra = uniforms.uEra
    shader.uniforms.uTintMode = uniforms.uTintMode
    shader.uniforms.uStageNew = uniforms.uStageNew
    shader.uniforms.uStageSettled = uniforms.uStageSettled
    shader.uniforms.uStageAbandoned = uniforms.uStageAbandoned
    shader.uniforms.uStageReclaimed = uniforms.uStageReclaimed
    shader.uniforms.uLandIndustry = uniforms.uLandIndustry
    shader.uniforms.uLandCommerce = uniforms.uLandCommerce
    shader.uniforms.uLandHousing = uniforms.uLandHousing
    shader.uniforms.uLandCivic = uniforms.uLandCivic
    shader.uniforms.uLandPark = uniforms.uLandPark
    shader.uniforms.uLandFarm = uniforms.uLandFarm
    shader.uniforms.uLandYard = uniforms.uLandYard
    shader.uniforms.uLandBackYard = uniforms.uLandBackYard

    shader.vertexShader = ATTR_BLOCK + shader.vertexShader
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      VERTEX_CHUNK,
    )

    shader.fragmentShader = FRAG_HEADER + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      FRAG_CHUNK,
    )
  }
  material.customProgramCacheKey = () => 'decay-building-wear-v19-lille-soft'
  material.needsUpdate = true
  return { material, uniforms }
}

/**
 * Lab Materiality wear material — same shader as the city, but starts from
 * parts-kit vertex colors so wear 0 matches Architecture lighting + detail.
 */
export function createLabBuildingWearMaterial(mat: MaterialityParams): {
  material: MeshStandardMaterial
  uniforms: WearUniformBag
} {
  const bundle = createBuildingWearMaterial(mat)
  bundle.uniforms.uUseVertexBase.value = 1
  bundle.material.vertexColors = true
  bundle.material.roughness = 0.72
  bundle.material.metalness = 0.02
  bundle.material.side = DoubleSide
  bundle.material.customProgramCacheKey = () => 'decay-building-wear-v19-lab-lille-soft'
  bundle.material.roughness = 0.7
  bundle.material.needsUpdate = true
  return bundle
}

/** Resolve per-instance mat id from materiality + building stats. */
export function resolveMatId(
  mat: MaterialityParams,
  stories: number,
  maxStories: number,
  x: number,
  z: number,
  halfExtent: number,
): number {
  const kind: ShellMaterial =
    mat.material === 'mixed'
      ? assignMixedMaterial(stories, maxStories, x, z, halfExtent, mat.mixedRule)
      : mat.material
  return materialId(kind)
}

/** Deterministic 0–1 seed from plot id (no Math.random). */
export function seedFromPlot(plotId: number): number {
  let n = plotId * 374761393 + 668265263
  n = (n ^ (n >>> 13)) * 1274126177
  return ((n >>> 0) % 10000) / 10000
}
