/**
 * Shared DECAY building wear material — one MeshStandardMaterial for all instances.
 * Wear layers discrete wall tones with a procedural weathering atlas (one DataTexture).
 * Small roof sag only at high wear; shell mass stays legible.
 */

import {
  Color,
  DoubleSide,
  MeshStandardMaterial,
  Vector4,
  type IUniform,
} from 'three'
import { getWeatheringAtlas } from './weatheringAtlas.ts'
import {
  GLASS_LIT,
  RAMP_BRICK,
  RAMP_BRICK_DEEP,
  RAMP_COMMERCE,
  RAMP_GLASS,
  RAMP_IND_BRICK,
  RAMP_LAV,
  RAMP_RUST,
  RAMP_SLATE,
  assertPaletteOk,
  wallFamilyFromForm,
} from './decayPalette.ts'
import { getEndPaletteGrungy } from './grungePalette.ts'
import { LAND_USE_COLORS, type LandUseViewMode } from './landUse.ts'
import {
  assignMixedMaterial,
  materialId,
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
  /** 1 = illustration view: 3-band N·L shade + base AO (no new attrs). */
  uIllustration: IUniform
  /** Procedural weathering atlas (R fbm · G ridged · B voronoi · A streak). */
  uWeatherAtlas: IUniform
  /**
   * LOD weathering gate: 1 = near (fine cracks/spall/lichen),
   * ~0.45 = mid (damp band, streaks, roof patina, rust), 0 = far (desat only).
   * Illustration city defaults to mid so large-scale cues read at orbit zoom.
   */
  uWeatherDetail: IUniform
  /** 1 = grungy end palette (Lab / city toggle); 0 = current ramps. */
  uGrunge: IUniform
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
varying vec3 vBakeColor;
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
// Partial structural: roof sag/dips + sparse balcony/awning tilt — shell remains.
{
  float relY0 = clamp(position.y + 0.5, 0.0, 1.0);
  float roofZone = smoothstep(0.82, 0.98, relY0);
  float yearsV = clamp(aWear, 0.0, 3.0) * 20.0;
  float failV = smoothstep(1.45, 2.05, aStage);
  float sagAmt = smoothstep(15.0, 30.0, yearsV) * roofZone * failV;
  float n = fract(sin(dot(position.xz + aSeed * 7.1, vec2(127.1, 311.7))) * 43758.5453);
  float n2 = fract(sin(dot(position.xz + aSeed * 11.3, vec2(269.5, 183.3))) * 43758.5453);
  float dip = smoothstep(30.0, 48.0, yearsV) * step(0.58, n) * roofZone * failV;
  transformed.y -= sagAmt * (0.025 + 0.04 * n) + dip * 0.09 * n;
  // STRUCTURAL_FAILURE: balcony / awning tilt — upper mid band, one corner only.
  float balcBand = smoothstep(0.38, 0.48, relY0) * (1.0 - smoothstep(0.58, 0.7, relY0));
  float balcPick = step(0.72, n2) * step(1.2, aWear) * failV;
  float tilt = balcBand * balcPick * (0.12 + 0.18 * n) * clamp((aWear - 1.0) / 2.0, 0.0, 1.0);
  // Hang from +X local edge: rotate around Z.
  float hang = step(0.15, position.x);
  transformed.y -= tilt * hang * (0.5 + position.x);
  transformed.x += tilt * hang * 0.08;
}
vLocal = transformed;
// Bind bake color ourselves — shared InstancedMesh + replaced color_fragment
// was dropping Three's vColor path.
#ifdef USE_COLOR
  vBakeColor = color;
#else
  vBakeColor = vec3(1.0);
#endif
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
varying vec3 vBakeColor;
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
uniform float uIllustration;
uniform sampler2D uWeatherAtlas;
uniform float uWeatherDetail;
uniform float uGrunge;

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

// Cel helpers — fwidth AA so hard patches do not shimmer when orbiting.
float celAa(float v) {
  return max(fwidth(v) * 1.35, 0.018);
}
float celStep(float v, float edge) {
  float aa = celAa(v);
  return smoothstep(edge - aa, edge + aa, v);
}
// 0 / 1 gate with anti-aliased edge.
float celGate(float v, float thresh) {
  return celStep(v, thresh);
}
// Posterize to 0 · 0.55 · 1.0 (base / stain / deep).
float celTone3(float v, float t0, float t1) {
  float a = celStep(v, t0);
  float b = celStep(v, t1);
  return a * 0.55 + b * 0.45;
}
// Flat strip mask: abs distance from center, hard edge.
float celStrip(float d, float halfW) {
  float aa = max(fwidth(d) * 1.35, 0.01);
  return 1.0 - smoothstep(halfW - aa, halfW + aa, abs(d));
}
// Fade to mean only when pattern period is truly sub-pixel (< ~1.5 screen px).
float aaFadeAmt(float coord) {
  float periodPx = 1.0 / max(fwidth(coord), 1e-5);
  return 1.0 - smoothstep(1.0, 1.5, periodPx);
}
float aaPattern(float pattern, float avg, float coord) {
  return mix(pattern, avg, aaFadeAmt(coord));
}
// Skip AA mean-mix when the pattern is still readable (>= 2 screen px).
float aaPatternIfSubPx(float pattern, float avg, float coord) {
  float periodPx = 1.0 / max(fwidth(coord), 1e-5);
  return periodPx >= 2.0 ? pattern : aaPattern(pattern, avg, coord);
}
// Quantise 0–1 hash to 16 steps (world-stable; finer than 8-step flatten).
float toneJitter16(float h) {
  return floor(clamp(h, 0.0, 0.999) * 16.0) / 15.0;
}

// Claim warm-window emissive (set in color_fragment; consumed in emissive_fragment).
vec3 claimEmitCol = vec3(0.0);
float claimEmitAmt = 0.0;
// Post-fog / post-tonemap restore for claimed windows (display-space #FFC36B).
vec3 claimWinOut = vec3(0.0);
float claimWinMask = 0.0;
// Brick family gates for post-light floor (opaque_fragment).
float brickFamG = 0.0;
float isIndBrickG = 0.0;
float isLavG = 0.0;
float isCreamG = 0.0;
float wallKeepMask = 0.0;
vec3 wallKeepOut = vec3(0.0);
float wallKeepShade = 1.0;
vec3 wallKeepDeep = vec3(0.0);
float wallKeepDust = 0.0;
float wallKeepGrime = 0.0;
`

const FRAG_CHUNK = /* glsl */ `
#include <color_fragment>

float wear = clamp(vWear, 0.0, 3.0);
float stage = floor(vStage + 0.5);
// Stage New (wear≈0) → no weathering. Ramp only with age.
float wearAlive = smoothstep(0.0, 0.1, wear);
float stageNew = 1.0 - smoothstep(0.05, 0.55, stage);
// Big failures follow stage; continuous wear drives base soot / fade / dust / light streaks.
float abandoned = smoothstep(1.45, 2.05, stage) * wearAlive;
float reclaim = smoothstep(2.45, 2.95, stage) * wearAlive;
float settledGate = smoothstep(0.45, 1.05, stage) * wearAlive;
float failGate = clamp(abandoned + reclaim, 0.0, 1.0);
float isIndustry = 1.0 - step(0.5, vLandUse);

float rustS = uWearLayers.z;
float saltS = uWearLayers2.x;
float mossS = uWearLayers2.y;
float panelAmt = uWearLayers2.z;
float panesAmt = uWearLayers2.w;
float panelStart = uGeoGate.x;
float panelCap = uGeoGate.y;
float gutterAmt = uGeoGate.z;
float gutterStart = uGeoGate.w;

// Dust/grime: zero at New (wear 0); ramp with age only.
float dustAmt = mix(0.0, 0.34, clamp(wear / 2.2, 0.0, 1.0)) * wearAlive;
float grimeAmt = mix(0.0, 0.42, clamp(wear / 2.4, 0.0, 1.0)) * 0.7 * wearAlive;
// Housing mildest: less dust/grime/rust than industry / commerce.
float isHousing = step(1.5, vLandUse) * (1.0 - step(2.5, vLandUse));
float isCommerce = step(0.5, vLandUse) * (1.0 - step(1.5, vLandUse));
float isCivic = step(2.5, vLandUse);
float mildHouse = mix(1.0, 0.42, isHousing);
float mildCommerce = mix(1.0, 0.78, isCommerce);
float useMild = mildHouse * mildCommerce;

float relY = clamp(vLocal.y + 0.5, 0.0, 1.0);
float ax = abs(vLocal.x);
float az = abs(vLocal.z);
float edge = max(smoothstep(0.42, 0.5, ax), smoothstep(0.42, 0.5, az));
float face = 1.0 - edge;

float side = ax > az
  ? (vLocal.x >= 0.0 ? 1.0 : 3.0)
  : (vLocal.z >= 0.0 ? 2.0 : 0.0);
float onFail = step(0.5, 1.0 - abs(side - vFailSide));

// aMatId = wall family: 0 brick · 1 brickDeep · 2 indBrick · 3 cream · 4 lav
vec3 baseTone = uToneBrick;
vec3 lightTone = uLightBrick;
vec3 deepTone = uDeepBrick;
if (vMatId > 0.5 && vMatId < 1.5) {
  baseTone = uToneConcrete; lightTone = uLightConcrete; deepTone = uDeepConcrete; // brickDeep
} else if (vMatId > 1.5 && vMatId < 2.5) {
  baseTone = uTonePlaster; lightTone = uLightPlaster; deepTone = uDeepPlaster; // indBrick
} else if (vMatId > 2.5 && vMatId < 3.5) {
  baseTone = uToneMetal; lightTone = uLightMetal; deepTone = uDeepMetal; // cream
} else if (vMatId > 3.5) {
  baseTone = uToneClapboard; lightTone = uLightClapboard; deepTone = uDeepClapboard; // lav
}

float isIndBrick = step(1.5, vMatId) * (1.0 - step(2.5, vMatId));
float creamWall = step(2.5, vMatId) * (1.0 - step(3.5, vMatId));

// Kit: baked Before vertex colors. City boxes / far shells: wall-family tone.
vec3 vertBase = diffuseColor.rgb * vBakeColor;
// Brick-family boxes: 16-step world hash picks clean new-wall vs aged base (not reclaimed deep).
float isBrick0 = 1.0 - step(0.5, vMatId);
float seed8 = toneJitter16(vSeed);
// Clean New = light ramp only (never deepTone / reclaimed oxblood base).
vec3 newWallTone = lightTone;
vec3 agedBoxTone = mix(baseTone, lightTone, isBrick0 * step(0.5, seed8));
vec3 boxTone = mix(newWallTone, agedBoxTone, wearAlive);
vec3 col = mix(boxTone, vertBase, step(0.5, uUseVertexBase));
col *= 1.0 + 0.0 * uEra;

// Far-tier flatten (3D): full detail when projected height >= 60 px; fade below ~14 px.
// Illustration: ignore projected fade — default orbit keeps mid facade cues (pre-1547).
float projectedBuildingPx = 1.0 / max(fwidth(relY), 1e-5);
float screenDetail = smoothstep(14.0, 60.0, projectedBuildingPx);
float detailFade = clamp(uWeatherDetail, 0.0, 1.0) *
  mix(screenDetail, 1.0, step(0.5, uIllustration));
// Hard gates (pre-fade style): mid on once past far band; near when clearly large.
float midGate = step(0.2, detailFade);
float nearGate = step(0.7, detailFade);
float farOnly = 1.0 - midGate;

// City boxes: slate roof, storyboard trim, lilac glass (no new attrs).
float isBox = 1.0 - step(0.5, uUseVertexBase);
float roofCap = smoothstep(0.9, 0.98, relY);
float corniceBand = smoothstep(0.84, 0.88, relY) * (1.0 - smoothstep(0.9, 0.94, relY));
float stoopBand = (1.0 - smoothstep(0.0, 0.06, relY));
float beltBand = smoothstep(0.28, 0.32, relY) * (1.0 - smoothstep(0.34, 0.38, relY));
// Cream trim on brick and dusty-blue commerce (Stage 3); no brick accents on commerce.
vec3 trimTone = uToneCream;
col = mix(col, uToneSlate, isBox * roofCap);
float trimAmt = isBox * max(max(corniceBand, stoopBand * 0.55), beltBand) * midGate;
col = mix(col, trimTone, trimAmt);
// Illustration rims — only when weathered + near/mid detail (no New halos / far shimmer).
if (uIllustration > 0.5) {
  float roofRim = smoothstep(0.86, 0.92, relY) * (1.0 - smoothstep(0.96, 0.995, relY));
  float baseRim = 1.0 - smoothstep(0.0, 0.045, relY);
  float edgeRim = max(roofRim, baseRim) * wearAlive * midGate;
  col = mix(col, mix(col, deepTone, 0.78), edgeRim * 0.92);
}
float winAlong0 = side == 1.0 || side == 3.0 ? vLocal.z : vLocal.x;
float winCell0Raw = 1.0 - smoothstep(0.12, 0.32, abs(fract(winAlong0 * 1.55 + seed8) - 0.5));
// Keep window bands when >= 2 px; only mean-mix true sub-pixel stripes.
float winCell0 = aaPatternIfSubPx(winCell0Raw, 0.55, winAlong0 * 1.55);
float winBand0 = smoothstep(0.12, 0.28, relY) * (1.0 - smoothstep(0.72, 0.92, relY));
// Facade bay windows stay on whenever we are not in the far band.
float winMask0 = face * winBand0 * winCell0 * max(midGate, step(60.0, projectedBuildingPx));
col = mix(col, uGlassSoft, isBox * winMask0 * (1.0 - step(1.5, stage)) * 0.85);

// Large-scale blotches — off at New and far; fade only when truly sub-pixel.
float blotch = aaPatternIfSubPx(
  celTone3(decayValueNoise(vWorld.xz * 0.12 + vSeed * 3.1), 0.4, 0.68),
  0.55,
  vWorld.x * 0.12 + vWorld.z * 0.12
) * wearAlive * midGate;
float blotch2 = aaPatternIfSubPx(
  celTone3(decayValueNoise(vWorld.xz * 0.22 + vSeed * 7.7), 0.42, 0.7),
  0.55,
  vWorld.x * 0.22 + vWorld.z * 0.22
) * wearAlive * midGate;

float bandTint = relY < 0.34 ? vClaimG : (relY < 0.67 ? vClaimM : vClaimT);
float bandClaimed = step(0.5, bandTint);
float anyClaimed = step(0.5, max(vClaimG, max(vClaimM, vClaimT)));

// —— Dust / grime: abandoned walls fade toward #9A5A4C (deepTone for brick) ——
vec3 lighter = mix(col, vec3(1.0), 0.55);
vec3 deeper = mix(col, deepTone, 0.82);
vec3 abandonWall = mix(col, vec3(0.604, 0.353, 0.298), 0.72); // #9A5A4C
// Quantize dust/grime strength to 2–3 flat tones.
float dustTone = celTone3(dustAmt * useMild, 0.12, 0.24);
col = mix(col, lighter, dustTone * 0.55 * midGate);
col = mix(col, abandonWall, abandoned * (0.35 + 0.45 * isIndustry + 0.2 * isIndBrick) * useMild * (1.0 - bandClaimed));
float baseGrime = 1.0 - celStep(relY, 0.42);
float grimeMask = baseGrime * mix(0.55, 1.0, step(0.4, blotch2));
// Claimed bands keep ~30% grime; brick families keep more of base (no maroon at wear 3).
float grimeScale = mix(1.0, 0.3, bandClaimed);
float brickFam = 1.0 - step(2.5, vMatId);
float isLav = step(3.5, vMatId);
brickFamG = brickFam;
isIndBrickG = isIndBrick;
isLavG = isLav;
isCreamG = creamWall;
float grimeBrick = mix(1.0, 0.42, brickFam);
float grimeTone = celTone3(grimeAmt * grimeMask * grimeScale * grimeBrick * useMild, 0.1, 0.28);
col = mix(col, deeper, grimeTone * 0.7);

// Brick / industry floors BEFORE weathering — post-weather floors wipe damp/streaks.
{
  vec3 brickShadowFloor0 = mix(uToneConcrete, uDeepConcrete, 0.55);
  float brickL0 = dot(col, vec3(0.299, 0.587, 0.114));
  float brickFloorL0 = dot(brickShadowFloor0, vec3(0.299, 0.587, 0.114));
  col = mix(col, max(col, brickShadowFloor0), brickFam * step(brickL0, brickFloorL0) * 0.92);
  col = mix(col, max(col, uDeepPlaster), isIndBrick);
}

// —— Procedural weathering atlas (MATERIALS V3 + WEATHERING_PERSONALITY) ——
float alongFace = side == 1.0 || side == 3.0 ? vLocal.z : vLocal.x;
// Per-building hash from instance world xz + aSeed (plot proxy). No new attrs.
// (GLSL ES 1.0: no nested functions — inline hash.)
// Few base hashes; derive the rest (cheaper than 14× sin per fragment).
float bh0 = toneJitter16(fract(sin(dot(vec2(vWorld.x, vWorld.z) * 0.137 + vSeed * 19.1 + 0.11, vec2(127.1, 311.7))) * 43758.5453));
float bh1 = toneJitter16(fract(sin(dot(vec2(vWorld.x, vWorld.z) * 0.137 + vSeed * 19.1 + 1.73, vec2(127.1, 311.7))) * 43758.5453));
float bh2 = toneJitter16(fract(bh0 * 17.13 + bh1 * 9.71));
float bh3 = toneJitter16(fract(bh1 * 13.27 + bh0 * 5.93));
float bh4 = toneJitter16(fract(bh0 * 23.01 + 0.37));
float bh5 = toneJitter16(fract(bh1 * 19.47 + 0.61));
float bhSideA = fract(bh2 + side * 0.17);
float bhSideB = fract(bh3 + side * 0.29);
float bhMoss = fract(bh0 * 11.0 + 0.19);
float bhGlass = fract(bh1 * 12.0 + 0.23);
float bhMort = fract(bh2 * 13.0 + 0.29);
float bhSpall = fract(bh3 * 14.0 + 0.31);
float bhIvy = fract(bh4 * 15.0 + 0.37);
float bhSap = fract(bh5 * 16.0 + 0.41);
// Atlas: large patches (~4× lower UV freq) + per-building transform.
vec2 weatherUv0 = vec2(alongFace * 0.22, relY * 0.3);
weatherUv0 += vec2(bh0, bh1) * 1.1;
float rotQ = floor(bh2 * 4.0);
vec2 weatherUv = weatherUv0;
if (rotQ > 2.5) weatherUv = vec2(-weatherUv0.x, -weatherUv0.y);
else if (rotQ > 1.5) weatherUv = vec2(-weatherUv0.y, weatherUv0.x);
else if (rotQ > 0.5) weatherUv = vec2(weatherUv0.y, -weatherUv0.x);
weatherUv.x = mix(weatherUv.x, 1.0 - weatherUv.x, step(0.5, bh3));
weatherUv += vec2(side * 0.07 + bhSideA * 0.35, bhSideB * 0.25);
// Single atlas tap (mipmapped texture2D — no textureLod). Fade when sub-pixel.
vec4 weather = texture2D(uWeatherAtlas, weatherUv);
// Atlas AA only when UV period is < ~1.5 px (keep mid/near weathering readable).
float atlasPeriodPx = 1.0 / max(fwidth(weatherUv.x) + fwidth(weatherUv.y), 1e-5);
float atlasAa = 1.0 - smoothstep(1.0, 1.5, atlasPeriodPx);
float fbmW = mix(celTone3(weather.r, 0.35, 0.65), 0.55, atlasAa);
float crackW = mix(celTone3(weather.g, 0.4, 0.7), 0.55, atlasAa);
float cellW = mix(celTone3(weather.b, 0.35, 0.62), 0.55, atlasAa);
float streakW = mix(celTone3(weather.a, 0.45, 0.72), 0.55, atlasAa);
// midGate / nearGate / farOnly / detailFade set above from projected px + uWeatherDetail.
float detail = detailFade;
// Absence age A in years (wear 0–3 ↔ 0–60y). Onset table matches weatheringYears.ts.
float years = clamp(wear, 0.0, 3.0) * 20.0;
// Housing mild / industry leads — maintenance lag proxy without new attrs.
float maintLag = isHousing * 8.0 + isCommerce * 3.0 - isIndustry * 4.0;
float A = max(0.0, years - maintLag * useMild);
// Per-mechanism onset offsets ±25% (hash-driven).
float oDamp = mix(0.75, 1.25, bh0);
float oRust = mix(0.75, 1.25, bh1);
float oCrack = mix(0.75, 1.25, bh2);
float oSalt = mix(0.75, 1.25, bh3);
float oPaint = mix(0.75, 1.25, bh4);
float oStreak = mix(0.75, 1.25, bh5);
float oMoss = mix(0.75, 1.25, bhMoss);
float oGlass = mix(0.75, 1.25, bhGlass);
float oMort = mix(0.75, 1.25, bhMort);
float oSpall = mix(0.75, 1.25, bhSpall);
float oIvy = mix(0.75, 1.25, bhIvy);
float oSap = mix(0.75, 1.25, bhSap);
float sootM = smoothstep(0.0, 6.0, years);
float dampM = smoothstep(2.0 * oDamp, 10.0 * oDamp, A);
float rustM = smoothstep(3.0 * oRust, 13.0 * oRust, A);
float crackM = smoothstep(5.0 * oCrack, 15.0 * oCrack, A);
float saltM = smoothstep(6.0 * oSalt, 14.0 * oSalt, A);
float paintM = smoothstep(8.0 * oPaint, 20.0 * oPaint, A);
float streakM = smoothstep(8.0 * oStreak, 18.0 * oStreak, A);
float mossM = smoothstep(8.0 * oMoss, 20.0 * oMoss, A);
float glassM = smoothstep(10.0 * oGlass, 22.0 * oGlass, A);
float mortarM = smoothstep(12.0 * oMort, 24.0 * oMort, A);
float spallM = smoothstep(14.0 * oSpall, 28.0 * oSpall, A);
float ivyM = smoothstep(15.0 * oIvy, 35.0 * oIvy, A);
float saplingM = smoothstep(20.0 * oSap, 40.0 * oSap, A);

float northFace = step(2.5, side) * (1.0 - step(3.5, side));
// EXPOSURE proxy: prevailing SW rain ≈ −Z front + −X west faces (local).
float rainFace = max(
  1.0 - step(0.5, side), // side 0 (−Z)
  step(2.5, side) * (1.0 - step(3.5, side)) // side 3 (−X)
);
float rainExp = clamp(rainFace + isIndustry * 0.25 + (1.0 - isHousing) * 0.1, 0.0, 1.0);
float moisture = clamp(
  (1.0 - smoothstep(0.0, 0.55, relY)) * 0.35
    + northFace * 0.3
    + isIndustry * 0.12
    + (1.0 - isHousing) * 0.08
    + vSeed * 0.1
    + bh0 * 0.08,
  0.0,
  1.0
);
// WEATHERING_PERSONALITY weights (shader mirror of the named rule; hash as tie-break).
float pDamp = clamp(moisture * 0.7 + (1.0 - rainExp) * 0.2 + bh0 * 0.12, 0.0, 1.0) * (1.0 - isCivic * 0.15);
float pLeak = clamp((1.0 - isHousing * 0.2) * 0.35 + moisture * 0.25 + bh1 * 0.2 + roofCap * 0.25, 0.0, 1.0) * (1.0 - isCivic);
float pRust = clamp(isIndustry * 0.65 + isIndBrick * 0.2 + rainExp * 0.15 + bh2 * 0.12 + isHousing * 0.12, 0.0, 1.0) * (1.0 - isCivic) * (1.0 - isCommerce * 0.85);
float pPeel = clamp(isCommerce * 0.7 + creamWall * 0.25 + bh3 * 0.15, 0.0, 1.0) * (1.0 - isIndustry) * (1.0 - isCivic);
float pStruct = clamp(wear * 0.28 + (1.0 - isHousing) * 0.15 + bh4 * 0.2 + abandoned * 0.25, 0.0, 1.0);
float pClean = clamp(isHousing * 0.45 + isCivic * 0.25 + (1.0 - moisture) * 0.25 + (1.0 - abandoned) * 0.2 + bh5 * 0.1, 0.0, 1.0);
float pStone = clamp(isCivic * (moisture * 0.55 + (1.0 - rainExp) * 0.25 + wear * 0.12 + bh0 * 0.12), 0.0, 1.0);
float pVerd = clamp(isCivic * (0.35 + rainExp * 0.2 + wear * 0.15 + bh1 * 0.15), 0.0, 1.0);
float pSum = max(0.001, pDamp + pLeak + pRust + pPeel + pStruct + pClean + pStone + pVerd);
pDamp /= pSum; pLeak /= pSum; pRust /= pSum; pPeel /= pSum; pStruct /= pSum; pClean /= pSum; pStone /= pSum; pVerd /= pSum;
// Uneven facade wear — posterized corner bias (flat bands, not soft noise).
float facadeWear = mix(
  0.35,
  1.0,
  aaPatternIfSubPx(
    celTone3(decayValueNoise(vWorld.xz * 0.05 + side * 2.1 + vSeed * 1.7 + bh0), 0.38, 0.62),
    0.55,
    vWorld.x * 0.05 + vWorld.z * 0.05
  )
);
float claimGate = 1.0 - bandClaimed;
vec3 fadeBrick = vec3(0.604, 0.353, 0.298); // #9A5A4C
vec3 chalkPlaster = vec3(0.796, 0.722, 0.604); // #CBB89A
vec3 rustBleed = vec3(0.710, 0.384, 0.180); // #B5622E
vec3 mossMid = vec3(0.498, 0.561, 0.353); // #7F8F5A
vec3 ivyDeep = vec3(0.310, 0.420, 0.271); // #4F6B45
vec3 sageM = vec3(0.604, 0.655, 0.478); // #9AA77A
vec3 lichenC = vec3(0.788, 0.824, 0.659); // #C9D2A8
// ±4% value shift — 8-step world hash; muted at New / far.
float valShift = mix(0.96, 1.04, bh0);
valShift = mix(1.0, valShift, wearAlive * midGate);
fadeBrick *= valShift;
chalkPlaster *= mix(1.0, mix(0.96, 1.04, bh1), wearAlive * midGate);
rustBleed *= mix(1.0, mix(0.96, 1.04, bh2), wearAlive * midGate);
mossMid *= mix(1.0, mix(0.96, 1.04, bh3), wearAlive * midGate);

// Far: colour ramp only — mild desat / darken + roof tone.
{
  float farWear = clamp(A / 60.0, 0.0, 1.0) * farOnly * useMild * claimGate;
  float farL = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, vec3(farL), farWear * 0.32);
  col *= 1.0 - farWear * 0.2;
  col = mix(col, fadeBrick, farWear * abandoned * brickFam * 0.22);
  col = mix(col, uToneSlate, farOnly * roofCap * (0.35 + 0.4 * abandoned));
}

// —— P1 MID (default Illustration zoom) — cel patches, cheap masks ——
// Personality gain: amplify matching failure modes; clean-neglect stays soot/dust-led.
float gDamp = mix(0.35, 1.55, pDamp) * facadeWear;
float gLeak = mix(0.35, 1.55, pLeak) * facadeWear;
float gRust = mix(0.35, 1.6, pRust) * facadeWear;
float gPeel = mix(0.35, 1.55, pPeel) * facadeWear;
float gStruct = mix(0.35, 1.6, pStruct) * facadeWear;
float gClean = mix(0.55, 1.25, pClean);
float gStone = mix(0.35, 1.55, pStone) * facadeWear;
float gVerd = mix(0.35, 1.5, pVerd) * facadeWear;
// Defaults for symbols used outside the mid/near blocks.
float dampMask = 0.0;
float winAlong = alongFace;
float winBand = 0.0;
float winCell = 0.0;
float winMask = 0.0;
vec3 rustCol = max(mix(rustBleed, mix(uRustBase, uRustDeep, 0.4), 0.35), uDeepPlaster * 0.85);

if (midGate > 0.5) {

// Soot under cornices / stacks — flat band (2 tones).
float sootBand = max(celStep(relY, 0.86) * (1.0 - celStep(relY, 0.97)), isIndBrick * face * 0.35);
float sootTone = celTone3(sootM * (0.35 + 0.25 * gClean) * useMild, 0.15, 0.4);
col = mix(col, mix(col, deepTone, 0.62), sootTone * sootBand * midGate * claimGate);

// Rising damp ≤25% height — stepped upper edge (no continuous noise frill).
float dampH = mix(0.1, 0.26, dampM * (0.45 + 0.3 * moisture + 0.25 * bh1)) * mix(0.75, 1.2, gDamp);
// Sparse side-to-side shelf steps (few tones), not grainy fbm fringe.
float dampStep = mix(-0.03, 0.04, step(0.5, blotch));
float dampEdge = dampH + dampStep;
float dampAa = max(fwidth(relY) * 2.0, 0.02);
dampMask = face * (1.0 - smoothstep(dampEdge - dampAa, dampEdge + dampAa, relY));
vec3 wetCol = mix(mix(col, deepTone, 0.85), fadeBrick, 0.5 * brickFam);
float dampTone = celTone3(dampM * failGate * gDamp * (0.9 + 0.25 * moisture) * useMild, 0.2, 0.55);
col = mix(col, wetCol, dampMask * dampTone * midGate * claimGate);
// Efflorescence — flat salt strip at damp top (2 tones).
vec3 saltCol = mix(chalkPlaster, vec3(0.847, 0.812, 0.753), 0.35);
float saltBand = face * celStep(relY, dampEdge - 0.035) * (1.0 - celStep(relY, dampEdge + mix(0.05, 0.09, bh3)));
float saltTone = celGate(saltM * gDamp * max(saltS, 0.6) * useMild, 0.25) * step(0.4, fbmW);
col = mix(col, mix(col, saltCol, 0.9), saltBand * saltTone * failGate * midGate * claimGate);

// Per-window state — discrete dusty / cracked / missing (no soft glass noise).
float winFreq = mix(1.25, 1.85, bh4);
float winIdx = floor(fract(winAlong * winFreq + vSeed + bh0) * 6.0);
float winHash = fract(sin((vSeed * 45.1 + winIdx * 19.7 + bh1 * 11.0) * 43758.5453));
// Original 0.22 half-width; only widen for true sub-pixel stripes.
float winPeriodPx = 1.0 / max(fwidth(winAlong * winFreq), 1e-5);
float winHalf = winPeriodPx >= 2.0 ? 0.22 : max(0.22, fwidth(winAlong * winFreq) * 2.0);
winCell = aaPatternIfSubPx(
  celStrip(fract(winAlong * winFreq + vSeed + bh2) - 0.5, winHalf),
  0.5,
  winAlong * winFreq
);
float winBandLo = mix(0.08, 0.2, bh3);
float winBandHi = mix(0.68, 0.95, bh5);
winBand = celStep(relY, winBandLo) * (1.0 - celStep(relY, winBandHi));
winMask = face * winBand * winCell;
float upperWin = celStep(relY, 0.55);
float dusty = celTone3(sootM * 0.25 + wear * 0.12 + abandoned * 0.2, 0.2, 0.45) * gClean;
float cracked = step(mix(0.45, 0.62, bh0), winHash) * glassM * failGate * (0.5 + 0.5 * rainExp);
float missing = step(mix(0.62, 0.82, bh1), winHash) * glassM * failGate * (0.35 + 0.65 * upperWin) * (0.5 + 0.5 * rainExp);
col = mix(col, mix(col, uGlassSoft, 0.4), winMask * dusty * midGate * claimGate * (1.0 - missing));
col = mix(col, mix(col, deepTone, 0.55), winMask * cracked * midGate * 0.35 * claimGate);
col = mix(col, uGlassDeep, winMask * missing * midGate * claimGate);
col = mix(col, uGlassDeep, failGate * winMask * (1.0 - bandClaimed) * 0.55 * midGate);

// Paint chalk / peel — flat cream tones.
col = mix(col, mix(col, chalkPlaster, 0.5), creamWall * celGate(sootM * gClean, 0.2) * midGate * 0.35 * useMild * claimGate);
col = mix(col, mix(col, chalkPlaster, 0.72), creamWall * celGate(paintM * gPeel, 0.25) * settledGate * midGate * 0.45 * useMild * claimGate);

// Roofs — large flat cel patches only (no per-pixel speckle).
float roofLow = celTone3(decayValueNoise(vWorld.xz * 0.045 + bh2 * 2.0 + vSeed), 0.4, 0.68);
float roofMidN = celTone3(decayValueNoise(vWorld.xz * 0.08 + bh3 * 1.6 + side * 0.5), 0.42, 0.7);
float isSlateRoof = roofCap * max(isHousing, isCivic) * (1.0 - isIndustry);
float isFlatRoof = roofCap * max(isCommerce, step(0.5, 1.0 - isHousing) * (1.0 - isCivic) * 0.35 + isIndustry * 0.25);
float isMetalRoof = roofCap * max(isIndustry, isIndBrick * 0.65);
vec3 roofDark = mix(uToneSlate, deepTone, 0.55);
vec3 roofLiteC = mix(uToneSlate, chalkPlaster, 0.4);
// Slate: few moss / lighter patches.
float slateMoss = isSlateRoof * (1.0 - rainFace) * celGate(roofLow, 0.55) * celGate(gDamp, 0.35);
float slippedSlate = isSlateRoof * celGate(roofMidN, 0.62) * celGate(roofLow, 0.45);
col = mix(col, mix(uToneSlate, mossMid, 0.7), slateMoss * midGate * 0.75 * useMild * claimGate);
col = mix(col, roofLiteC, slippedSlate * midGate * 0.7 * useMild * claimGate);
// Flat: 1–3 ponding stains (posterized roofLow/Mid → few islands).
float pondPatch = isFlatRoof * celGate(roofLow, 0.58) * mix(0.7, 1.0, step(0.5, roofMidN));
float blister = isFlatRoof * celGate(roofMidN, 0.72) * celGate(roofLow, 0.5);
col = mix(col, roofDark, abandoned * pondPatch * midGate * 0.88 * useMild);
col = mix(col, mix(roofLiteC, chalkPlaster, 0.35), abandoned * blister * midGate * 0.55 * useMild);
// Metal: flat rust islands.
float metalRust = isMetalRoof * celGate(roofLow, 0.52) * mix(0.65, 1.15, gRust);
col = mix(col, mix(uToneSlate, rustBleed, 0.7), metalRust * midGate * 0.78 * useMild * claimGate);
col = mix(col, mix(col, mossMid, 0.8), roofCap * celGate(saplingM, 0.35) * failGate * celGate(roofLow, 0.62) * midGate * 0.4 * useMild * gDamp);
// Overflow drips — sparse flat slots under roof edge.
float overflowSlot = step(0.82, fract(alongFace * mix(0.25, 0.4, bh5) + bh1));
float overflow = face * celStep(relY, 0.9) * (1.0 - celStep(relY, 0.99)) * overflowSlot * celGate(gLeak * failGate, 0.3);
col = mix(col, mix(col, deepTone, 0.72), overflow * midGate * 0.55 * claimGate);

// Sparse rain/rust streaks — under sills / parapets / gutters / stack bases only.
// Flat-edged tapered strips, 2-tone core+edge; ~15% facade cap; ~4× lower slot freq.
float sillBand = celStep(relY, 0.1) * (1.0 - celStep(relY, 0.3));
float parapetBand = celStep(relY, 0.78) * (1.0 - celStep(relY, 0.9)) * (1.0 - roofCap);
float dripGutter = celStep(relY, 0.9) * (1.0 - celStep(relY, 0.98)) * (1.0 - roofCap * 0.35);
float stackBase = max(isIndustry, isIndBrick) * (1.0 - celStep(relY, 0.12)) * celGate(roofLow, 0.55);
// ~4× lower frequency than prior hairline slots.
float slotFreq = mix(0.18, 0.32, bh5);
float streakU = alongFace * slotFreq + bh0 * 1.7;
float streakSlot = fract(streakU);
float coverCap = mix(0.06, 0.15, clamp(wear / 3.0, 0.0, 1.0));
float activeCol = step(1.0 - coverCap, streakSlot);
float dripAnchor = max(
  sillBand * step(0.45, bh4),
  max(parapetBand * step(0.4, bh3), max(dripGutter * step(0.35, bh2), stackBase))
);
float streakLen = mix(0.14, 0.42, bh1);
// Restore original stripe widths; only suppress when streak period is < 1.5 px.
float halfW = mix(0.035, 0.07, bh2);
float coreW = halfW * 0.45;
float cx = streakSlot - (1.0 - coverCap * 0.5);
float streakPeriodPx = 1.0 / max(fwidth(streakU), 1e-5);
float streakFade = 1.0 - smoothstep(1.0, 1.5, streakPeriodPx);
float edgeStrip = activeCol * dripAnchor * celStrip(cx, halfW) * (1.0 - streakFade);
float coreStrip = activeCol * dripAnchor * celStrip(cx, coreW) * (1.0 - streakFade);
float anchorY = max(max(0.2 * step(0.01, sillBand), 0.85 * step(0.01, parapetBand)), max(0.94 * step(0.01, dripGutter), 0.08 * step(0.01, stackBase)));
float below = celStep(relY, anchorY - streakLen) * (1.0 - celStep(relY, anchorY + 0.02));
// Taper: wider near anchor, narrower toward tip (flat step, not noise).
float taper = mix(0.45, 1.0, celStep(relY, anchorY - streakLen * 0.55));
float streakMask = face * below * taper * facadeWear * mix(0.7, 1.0, step(0.35, rainExp));
float streakEdgeAmt = edgeStrip * streakMask * midGate * claimGate * useMild;
float streakCoreAmt = coreStrip * streakMask * midGate * claimGate * useMild;
float streakOn = celGate(streakM * failGate * max(rustS, 0.8) * mix(0.65, 1.2, gRust + gLeak), 0.2);
float sootOn = celGate(sootM * 0.35 * gClean, 0.15);
col = mix(col, mix(col, deepTone, 0.5), streakEdgeAmt * sootOn * 0.55);
col = mix(col, mix(col, deepTone, 0.78), streakEdgeAmt * streakOn * 0.7);
col = mix(col, mix(col, deepTone, 0.9), streakCoreAmt * streakOn);
col = mix(col, rustCol, streakCoreAmt * celGate(rustM * failGate * gRust * (0.5 + 0.5 * isIndustry), 0.25));
col = mix(
  col,
  mix(rustCol, rustBleed, 0.65),
  reclaim * max(isIndBrick, isIndustry * 0.75) * streakCoreAmt * 0.55 * useMild * celGate(gRust, 0.3)
);
// Civic: flat stone soiling + verdigris on trim (no grain).
vec3 soilBlack = vec3(0.12, 0.11, 0.1);
float soilPatch = face * celGate(gStone, 0.35) * celGate(roofLow, 0.5) * mix(0.45, 1.0, 1.0 - rainFace);
col = mix(col, mix(col, soilBlack, 0.78), isCivic * soilPatch * midGate * 0.55 * useMild * claimGate);
vec3 verdCol = vec3(0.35, 0.55, 0.48);
float verdMask = isCivic * celGate(gVerd, 0.35) * max(corniceBand, beltBand * 0.6 + roofCap * 0.35) * celGate(roofMidN, 0.45);
col = mix(col, mix(col, verdCol, 0.82), verdMask * midGate * 0.65 * useMild * claimGate);
// Commerce awning belt — flat wash.
float awningBand = isCommerce * face * celStep(relY, 0.36) * (1.0 - celStep(relY, 0.52));
col = mix(col, mix(col, chalkPlaster, 0.55), awningBand * celGate(paintM * gPeel, 0.25) * midGate * 0.55 * claimGate);
col = mix(col, mix(col, deepTone, 0.6), awningBand * settledGate * celGate(gPeel, 0.3) * midGate * 0.25 * claimGate);

// Moss / biofilm — discrete blobs (posterized atlas), not soft wash.
float ledge = celStep(relY, 0.08) * (1.0 - celStep(relY, 0.2));
float mossSiteMid = max(max(dampMask * 0.65, northFace * 0.4), max(ledge * 0.55, (1.0 - rainFace) * 0.35));
float mossBlob = celGate(fbmW, mix(0.4, 0.55, bh0)) * celGate(cellW, 0.35);
float mossMidMask = face * mossSiteMid * mossBlob * celGate(mossM * failGate * max(mossS, 0.7) * moisture * gDamp * useMild, 0.25) * midGate * claimGate;
col = mix(col, mix(col, mossMid, 0.9), mossMidMask);
col = mix(col, mix(col, vec3(0.22, 0.28, 0.2), 0.72), northFace * dampMask * celGate(mossM * moisture * gDamp, 0.3) * failGate * midGate * 0.35 * claimGate);
} // midGate

// —— P2 NEAR only: cracks, spall, mortar, lichen, ivy (skipped when detail < 0.7) ——
if (nearGate > 0.02) {
float ivyH = mix(0.18, 0.85, ivyM * mix(0.7, 1.15, bhIvy));
float ivyColU = fract(alongFace * mix(0.35, 0.55, bh2) + bh3);
float ivyCol = step(0.82, ivyColU) * celStrip(ivyColU - 0.91, 0.04);
float ivyVert = ivyCol * celGate(fbmW, mix(0.4, 0.55, bh1));
float nearWin = winMask0 * 0.55 + winMask * 0.45;
float crackGate = celGate(crackW, 0.55 - 0.12 * crackM);
float crackMask = face * crackGate * (0.25 + nearWin * 0.5 + edge * 0.3) * celGate(crackM * failGate * gStruct, 0.25) * claimGate;
col = mix(col, mix(col, deepTone, 0.9), crackMask * 0.78);
col *= 1.0 - crackMask * 0.12;

float spallGate = celGate(cellW, 0.55 - 0.1 * spallM);
float spallMask = face * spallGate * celGate(spallM * failGate * gStruct * (0.4 + 0.6 * moisture), 0.25) * (1.0 - isHousing * 0.4) * claimGate;
vec3 under = mix(uDeepBrick, mix(uRustDeep, rustBleed, 0.55), isIndBrick * 0.55);
col = mix(col, under, spallMask * 0.72);
col = mix(col, mix(col, deepTone, 0.85), spallMask * celGate(cellW, 0.7) * 0.35);
float mortar = 1.0 - celGate(cellW, 0.4);
col = mix(col, mix(col, deepTone, 0.55), mortar * celGate(mortarM * failGate, 0.25) * face * 0.28 * claimGate);

float lichen = celGate(fbmW, 0.78) * face * celGate(mossM * failGate * moisture, 0.3) * 0.4 * useMild * claimGate;
col = mix(col, lichenC, lichen);
float ivyMaskNear = face * ivyVert * (1.0 - rainFace * 0.65) * (1.0 - celStep(relY, ivyH))
  * celGate(ivyM * failGate * gDamp * (0.45 + 0.55 * isIndustry) * useMild, 0.25)
  * claimGate * (1.0 - isHousing * 0.45);
col = mix(col, mix(col, mix(ivyDeep, sageM, 0.35), 0.9), ivyMaskNear);
} // nearGate

// Cool lavender wet shade — flat band, never a global green wash.
vec3 lavShadow = vec3(0.549, 0.498, 0.651); // #8C7FA6
float shadowBand = max(1.0 - celStep(relY, 0.14), (1.0 - face) * 0.35);
col = mix(col, mix(col, lavShadow, 0.4), reclaim * shadowBand * celGate(moisture, 0.35) * 0.25 * useMild * midGate * claimGate);

float litGate = step(0.5, vReclaimLit) * reclaim * (1.0 - anyClaimed);
float litWinMask = face * winBand * winCell;
col = mix(col, mix(col, uGlassLit, 0.9), litGate * litWinMask);

// Adopted claimed floors: cleaner paint toward base + warm windows (#FFD98A / #FFC36B / #FF9F45).
vec3 cleanTarget = mix(baseTone, vertBase, step(0.5, uUseVertexBase));
vec3 cleanCol = mix(col, cleanTarget, 0.55);
col = mix(col, cleanCol, bandClaimed * (0.68 + 0.22 * face));
vec3 adoptWin = vec3(1.0, 0.851, 0.541); // #FFD98A
adoptWin = mix(adoptWin, vec3(1.0, 0.765, 0.420), step(1.5, bandTint)); // #FFC36B
adoptWin = mix(adoptWin, vec3(1.0, 0.624, 0.271), step(2.5, bandTint)); // #FF9F45
// Claimed windows ~1.5× lit area (wider cells + taller band) so they read from orbit.
float winCellClaim = 1.0 - smoothstep(0.18, 0.48, abs(fract(winAlong * 1.35 + vSeed) - 0.5));
float winBandClaim = smoothstep(0.06, 0.22, relY) * (1.0 - smoothstep(0.78, 0.96, relY));
float litWinMaskClaim = face * winBandClaim * winCellClaim;
float kitGlass = step(0.5, uUseVertexBase) * face * winBandClaim
  * (1.0 - smoothstep(0.18, 0.4, dot(vertBase, vec3(0.3, 0.5, 0.2))));
float adoptWinMask = max(litWinMaskClaim, kitGlass);
col = mix(col, adoptWin, bandClaimed * adoptWinMask);
col = mix(col, mix(col, adoptWin, 0.55), bandClaimed * face * winBandClaim * 0.55);
claimEmitCol = adoptWin;
claimEmitAmt = bandClaimed * max(adoptWinMask, face * winBandClaim * 0.45) * 1.85;
// Orbit-readable window: restore after fog + tonemap to New-stage warm glass lit.
claimWinOut = vec3(0.945, 0.812, 0.545); // #F1CF8B
claimWinMask = bandClaimed * step(0.45, adoptWinMask);

// Ground doors on claimed industry / warehouse / plant — open, warm lit (readable from orbit).
float doorMask = face * smoothstep(0.0, 0.08, relY) * (1.0 - smoothstep(0.34, 0.48, relY))
  * (1.0 - smoothstep(0.12, 0.32, abs(winAlong - (vSeed - 0.5) * 0.25)));
float industryDoor = step(0.5, vClaimG) * max(isIndustry, isIndBrick);
float doorLit = max(industryDoor * doorMask, step(0.5, vClaimG) * doorMask * 0.85);
col = mix(col, adoptWin, doorLit);
claimEmitAmt = max(claimEmitAmt, doorLit * 1.65);
claimEmitCol = mix(claimEmitCol, adoptWin, doorLit);

float along = winAlong;
float bay = 1.0 - smoothstep(0.12, 0.32, abs(along));
float storyBand = smoothstep(0.12, 0.22, relY) * (1.0 - smoothstep(0.38, 0.5, relY));
float panelMask = onFail * bay * storyBand;
float holeGate = smoothstep(panelStart, panelStart + 0.25, wear);
float hole = panelAmt * min(panelCap, holeGate) * panelMask * (1.0 - bandClaimed);
col = mix(col, uVoidDeep, hole * 0.9);
col = mix(col, rustCol, hole * edge * 0.4);

float paneBand = smoothstep(0.28, 0.35, relY) * (1.0 - smoothstep(0.55, 0.62, relY));
float paneCell = 1.0 - smoothstep(0.08, 0.16, abs(fract(along * 3.2 + vSeed) - 0.5));
float paneGate = smoothstep(panelStart, panelStart + 0.3, wear);
float paneHole = panesAmt * paneGate * onFail * paneBand * paneCell * face * (1.0 - bandClaimed);
col = mix(col, uVoidDeep, paneHole * 0.85);

float gutterEdgeBand = smoothstep(0.88, 0.98, relY) * edge;
float gutterGate = smoothstep(gutterStart, gutterStart + 0.3, wear);
col = mix(col, deeper, gutterAmt * gutterGate * gutterEdgeBand * 0.85);

// —— STRUCTURAL_FAILURE_FROM_SITE: hash-placed bites (mid+near); ≤~12% volume ——
// Qualify ~30–40%: industry/outer bias + high wear. Far: roof tone only (below).
{
  float rimQ = clamp(length(vWorld.xz) / 240.0, 0.0, 1.0);
  float qualify = 0.32 + isIndustry * 0.2 + rimQ * 0.18 + wear * 0.08 - isHousing * 0.1;
  float damaged = step(1.0 - clamp(qualify, 0.2, 0.55), bh0) * celGate(wear, 1.15) * midGate * wearAlive;
  // Bite 1: parapet / cornice chunk.
  vec3 b1c = vec3(mix(-0.35, 0.35, bh1), 0.88, mix(-0.35, 0.35, bh2));
  vec3 b1h = vec3(mix(0.12, 0.22, bh3), mix(0.08, 0.16, bh4), mix(0.12, 0.22, bh5));
  vec3 d1 = abs(vLocal - b1c) - b1h;
  float sdf1 = max(d1.x, max(d1.y, d1.z));
  // Bite 2: upper wall corner / roof corner.
  vec3 b2c = vec3(mix(0.25, 0.42, bh2) * (step(0.5, bh3) * 2.0 - 1.0), mix(0.55, 0.85, bh4), mix(0.25, 0.42, bh5) * (step(0.5, bh1) * 2.0 - 1.0));
  vec3 b2h = vec3(mix(0.1, 0.18, bh0), mix(0.1, 0.2, bh1), mix(0.1, 0.18, bh2));
  vec3 d2 = abs(vLocal - b2c) - b2h;
  float sdf2 = max(d2.x, max(d2.y, d2.z));
  // Bite 3 (sparse): mid facade / stack top.
  vec3 b3c = vec3(mix(-0.2, 0.2, bh4), mix(0.7, 0.95, bh5), mix(-0.2, 0.2, bh3));
  vec3 b3h = vec3(0.1, mix(0.06, 0.14, bh0), 0.1);
  vec3 d3 = abs(vLocal - b3c) - b3h;
  float sdf3 = max(d3.x, max(d3.y, d3.z));
  float use2 = step(0.45, bh1);
  float use3 = step(0.72, bh2);
  float sdf = sdf1;
  sdf = mix(sdf, min(sdf, sdf2), use2);
  sdf = mix(sdf, min(sdf, sdf3), use3);
  // Jagged edge from posterized noise (cel, not grain) — stable, fwidth-softened.
  float jag = (celTone3(fbmW, 0.4, 0.65) - 0.55) * 0.04;
  sdf += jag * damaged;
  float biteAa = max(fwidth(sdf) * 1.5, 0.012);
  float biteIn = damaged * (1.0 - smoothstep(-biteAa, biteAa, sdf));
  // Smooth discard threshold (no hard per-frame edge flicker).
  if (biteIn > 0.85) {
    discard;
  }
  // Interior rim — flat soot with lighter edge (~15px readable at default zoom).
  float rimBite = damaged * celStep(sdf, 0.0) * (1.0 - celStep(sdf, 0.06));
  vec3 interior = vec3(0.122, 0.106, 0.102); // #1F1B1A
  vec3 innerEdge = mix(interior, vec3(0.28, 0.24, 0.22), 0.55);
  col = mix(col, mix(interior, innerEdge, celGate(sdf, 0.03)), rimBite);
  // Exposed floor slab cue + thin rust rebar at large bites.
  float slab = damaged * celGate(wear, 1.8) * celStep(sdf, 0.0) * (1.0 - celStep(sdf, 0.1))
    * step(0.35, abs(vLocal.y - b1c.y));
  col = mix(col, vec3(0.35, 0.32, 0.3), slab * 0.55);
  float rebar = slab * step(0.85, fract(alongFace * 8.0 + bh3)) * face;
  col = mix(col, vec3(0.478, 0.247, 0.133), rebar * 0.7); // rust umber
  // Far LOD: roof tone darkens only (no bites when midGate=0).
  col = mix(col, vec3(0.165, 0.184, 0.200), roofCap * farOnly * celGate(wear, 1.5) * step(1.0 - clamp(qualify, 0.2, 0.55), bh0) * 0.55);
}

// —— Grungy end palette (PART A): continuous wear ramp, typology end mapping ——
if (uGrunge > 0.5) {
  // Grungy end palette must stay 0 at New (wear 0 / STAGE New).
  float gAmt = clamp(wear / 3.0, 0.0, 1.0) * wearAlive;
  // Settled: slight dim / warm soot film before full abandon.
  float settledDim = smoothstep(0.4, 1.15, wear) * (1.0 - smoothstep(1.6, 2.2, wear));
  col *= 1.0 - settledDim * 0.12;
  col = mix(col, mix(col, vec3(0.227, 0.184, 0.169), 0.55), settledDim * 0.22); // soot #3A2F2B
  // Typology end wall bases (discrete).
  vec3 endWall = vec3(0.290, 0.200, 0.180); // housing oxblood-brown #4A332E-ish
  if (isHousing > 0.5) endWall = vec3(0.361, 0.180, 0.157); // #5C2E28
  else if (isCommerce > 0.5) endWall = vec3(0.290, 0.333, 0.376); // #4A5560
  else if (isIndustry > 0.5 || isIndBrick > 0.5) endWall = vec3(0.353, 0.204, 0.157); // #5A3428
  else if (isCivic > 0.5) endWall = vec3(0.165, 0.149, 0.141); // #2A2624
  else if (creamWall > 0.5) endWall = vec3(0.420, 0.392, 0.353); // dirty plaster #6B645A
  // Abandoned mid stop.
  vec3 abdBrick = vec3(0.478, 0.290, 0.243); // #7A4A3E
  vec3 abdPlaster = vec3(0.604, 0.557, 0.482); // #9A8E7B
  float abdAmt = smoothstep(1.2, 2.1, wear) * (1.0 - smoothstep(2.4, 2.95, wear));
  vec3 abdWall = mix(abdBrick, abdPlaster, max(creamWall, isCivic * 0.5));
  col = mix(col, abdWall, abdAmt * 0.72 * claimGate);
  // Reclaimed / high-wear end.
  float recAmt = smoothstep(1.8, 3.0, wear);
  col = mix(col, endWall, recAmt * 0.82 * claimGate);
  // Soot under cornices / stacks — flat black.
  float sootBandG = max(smoothstep(0.82, 0.94, relY), isIndBrick * face * 0.4);
  col = mix(col, vec3(0.122, 0.106, 0.102), sootBandG * gAmt * 0.55 * claimGate); // #1F1B1A
  // Damp stain band (base).
  float dampG = face * (1.0 - smoothstep(0.0, 0.22, relY));
  col = mix(col, vec3(0.169, 0.149, 0.137), dampG * gAmt * 0.4 * claimGate); // #2B2623
  // Rust umber + sparse bright accents.
  vec3 rustU = vec3(0.478, 0.247, 0.133); // #7A3F22
  vec3 rustB = vec3(0.647, 0.322, 0.165); // #A5522A
  float rustPick = aaPatternIfSubPx(
    step(0.72, fract(vSeed * 17.1 + alongFace * 0.3)),
    0.35,
    alongFace * 0.3
  );
  col = mix(col, mix(rustU, rustB, rustPick), edge * gAmt * max(isIndustry, isIndBrick) * 0.45 * claimGate);
  // Mildew / muted moss only on ledges + damp.
  float ledgeG = smoothstep(0.06, 0.14, relY) * (1.0 - smoothstep(0.16, 0.24, relY));
  col = mix(col, vec3(0.184, 0.227, 0.173), dampG * gAmt * 0.28 * claimGate); // mildew #2F3A2C
  col = mix(col, vec3(0.333, 0.388, 0.247), ledgeG * gAmt * 0.35 * claimGate); // moss #55633F
  // Roofs / glass end.
  col = mix(col, vec3(0.165, 0.184, 0.200), roofCap * gAmt * max(isHousing, isCivic)); // slate #2A2F33
  col = mix(col, vec3(0.227, 0.212, 0.200), roofCap * gAmt * max(isCommerce, isIndustry)); // flat #3A3633
  col = mix(col, vec3(0.078, 0.090, 0.098), winMask0 * gAmt * 0.85); // glass #141719
  // Faint lavender in shadow bands only.
  float shBand = max(1.0 - smoothstep(0.0, 0.14, relY), (1.0 - face) * 0.4);
  col = mix(col, vec3(0.294, 0.259, 0.345), reclaim * shBand * gAmt * 0.22 * claimGate); // #4B4258
  // Global grade ~−25% sat, ~−20% value (keep roof rim readable).
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, vec3(luma), gAmt * 0.25);
  col *= 1.0 - gAmt * 0.2;
  // Warm rust/moss accents so not monochrome.
  col = mix(col, rustB, edge * gAmt * 0.08 * max(isIndustry, isIndBrick));
  col = mix(col, vec3(0.333, 0.388, 0.247), ledgeG * gAmt * 0.1);
  // Roof rim keep separability.
  float roofRimG = smoothstep(0.86, 0.92, relY) * (1.0 - smoothstep(0.96, 0.995, relY));
  col = mix(col, max(col, vec3(luma + 0.08)), roofRimG * gAmt * 0.55);
}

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

// Remember WEATHERED wall albedo for post-fog restore (must not wipe atlas mid cues).
// Keep window-band pixels in wallKeep so Illustration restore retains facade bays.
{
  float kitWall = step(0.5, uUseVertexBase) * (1.0 - claimWinMask);
  float boxWall = isBox * face * (1.0 - claimWinMask);
  wallKeepMask = max(kitWall, boxWall);
  wallKeepOut = col;
  wallKeepDeep = deepTone;
  wallKeepDust = dustAmt;
  wallKeepGrime = grimeAmt * grimeMask * grimeScale * grimeBrick;
}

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
    // Uniform slots: brick · brickDeep · indBrick · commerceBlue · lav (via aMatId 0–4).
    uToneBrick: { value: new Color(RAMP_BRICK.base) },
    uToneConcrete: { value: new Color(RAMP_BRICK_DEEP.base) },
    uTonePlaster: { value: new Color(RAMP_IND_BRICK.base) },
    uToneMetal: { value: new Color(RAMP_COMMERCE.base) },
    uToneClapboard: { value: new Color(RAMP_LAV.base) },
    uLightBrick: { value: new Color(RAMP_BRICK.light) },
    uDeepBrick: { value: new Color(RAMP_BRICK.deep) },
    uLightConcrete: { value: new Color(RAMP_BRICK_DEEP.light) },
    uDeepConcrete: { value: new Color(RAMP_BRICK_DEEP.deep) },
    uLightPlaster: { value: new Color(RAMP_IND_BRICK.light) },
    uDeepPlaster: { value: new Color(RAMP_IND_BRICK.deep) },
    uLightMetal: { value: new Color(RAMP_COMMERCE.light) },
    uDeepMetal: { value: new Color(RAMP_COMMERCE.deep) },
    uLightClapboard: { value: new Color(RAMP_LAV.light) },
    uDeepClapboard: { value: new Color(RAMP_LAV.deep) },
    uGlassDeep: { value: new Color(RAMP_GLASS.deep) },
    uGlassLit: { value: new Color(GLASS_LIT) },
    uGlassSoft: { value: new Color(RAMP_GLASS.base) },
    uToneSlate: { value: new Color(RAMP_SLATE.base) },
    uToneCream: { value: new Color('#EBD9B4') },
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
    uStageNew: { value: new Color(RAMP_COMMERCE.base) },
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
    uIllustration: { value: 0 },
    uWeatherAtlas: { value: getWeatheringAtlas() },
    uWeatherDetail: { value: 1 },
    uGrunge: { value: getEndPaletteGrungy() ? 1 : 0 },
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
  illustration = false,
  grunge = getEndPaletteGrungy(),
) {
  Object.assign(u.uWearLayers.value, layerVec4(mat))
  Object.assign(u.uWearLayers2.value, layerVec4b(mat))
  Object.assign(u.uGeoGate.value, geoGateVec(mat))
  ;(u.uToneBrick.value as Color).set(RAMP_BRICK.base)
  ;(u.uToneConcrete.value as Color).set(RAMP_BRICK_DEEP.base)
  ;(u.uTonePlaster.value as Color).set(RAMP_IND_BRICK.base)
  ;(u.uToneMetal.value as Color).set(RAMP_COMMERCE.base)
  ;(u.uToneClapboard.value as Color).set(RAMP_LAV.base)
  ;(u.uLightBrick.value as Color).set(RAMP_BRICK.light)
  ;(u.uDeepBrick.value as Color).set(RAMP_BRICK.deep)
  ;(u.uLightConcrete.value as Color).set(RAMP_BRICK_DEEP.light)
  ;(u.uDeepConcrete.value as Color).set(RAMP_BRICK_DEEP.deep)
  ;(u.uLightPlaster.value as Color).set(RAMP_IND_BRICK.light)
  ;(u.uDeepPlaster.value as Color).set(RAMP_IND_BRICK.deep)
  ;(u.uLightMetal.value as Color).set(RAMP_COMMERCE.light)
  ;(u.uDeepMetal.value as Color).set(RAMP_COMMERCE.deep)
  ;(u.uLightClapboard.value as Color).set(RAMP_LAV.light)
  ;(u.uDeepClapboard.value as Color).set(RAMP_LAV.deep)
  ;(u.uGlassDeep.value as Color).set(RAMP_GLASS.deep)
  ;(u.uGlassLit.value as Color).set(GLASS_LIT)
  ;(u.uGlassSoft.value as Color).set(RAMP_GLASS.base)
  ;(u.uToneSlate.value as Color).set(RAMP_SLATE.base)
  ;(u.uToneCream.value as Color).set('#EBD9B4')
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
  u.uIllustration.value = illustration ? 1 : 0
  u.uWeatherAtlas.value = getWeatheringAtlas()
  u.uGrunge.value = grunge ? 1 : 0
  // Illustration: mid-tier cues (windows/streaks/trim) like pre-1c56777.
  // 3D kits: near budget; far shells bump off 0 via screenDetail in-shader.
  if (illustration) {
    u.uWeatherDetail.value = 0.45
  } else if (u.uUseVertexBase.value > 0.5) {
    u.uWeatherDetail.value = 1
  } else if (u.uWeatherDetail.value < 0.05) {
    u.uWeatherDetail.value = 0.85
  }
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
    // Back faces show bite interiors (#1F1B1A) after discard.
    side: DoubleSide,
  })
  // fwidth() cel edges — enable derivatives on WebGL1.
  const matExt = material as MeshStandardMaterial & {
    extensions?: { derivatives?: boolean }
  }
  matExt.extensions = { ...(matExt.extensions ?? {}), derivatives: true }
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
    shader.uniforms.uIllustration = uniforms.uIllustration
    shader.uniforms.uWeatherAtlas = uniforms.uWeatherAtlas
    shader.uniforms.uWeatherDetail = uniforms.uWeatherDetail
    shader.uniforms.uGrunge = uniforms.uGrunge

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
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissive_fragment>',
      /* glsl */ `
#include <emissive_fragment>
totalEmissiveRadiance += claimEmitCol * claimEmitAmt;
`,
    )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      /* glsl */ `
// Soft same-hue shadow floors + capture lit factor for wall restore.
{
  float outL = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
  if (isIndBrickG > 0.5) {
    outgoingLight = max(outgoingLight, uDeepPlaster);
  }
  vec3 bakeFloor = diffuseColor.rgb * vBakeColor * 0.55;
  if (outL < 0.08) outgoingLight = max(outgoingLight, bakeFloor);
  if (wallKeepMask > 0.35) {
    float outLs = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
    // Higher lit bar — fill light was marking shadow faces as lit (cream/ochre miss).
    wallKeepShade = smoothstep(0.055, 0.085, outLs);
  }
}
#include <opaque_fragment>
`,
    )
    // After tonemap + fog — claim windows + per-form wall bake restore.
    // vBakeColor is linear working-space; write display sRGB so New hexes match.
    const claimRestore = /* glsl */ `
if (claimWinMask > 0.5) gl_FragColor.rgb = claimWinOut;
else if (uIllustration > 0.5) {
  // Illustration: N·L shade bands. At New (wearAlive=0) keep clean albedo — no maroon AO/halos.
  vec3 lin = max(wallKeepMask > 0.35 ? wallKeepOut : diffuseColor.rgb, vec3(0.0));
  vec3 srgb = mix(lin * 12.92, 1.055 * pow(lin, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), lin));
  vec3 deepLin = max(wallKeepDeep, vec3(0.0));
  vec3 deepS = mix(deepLin * 12.92, 1.055 * pow(deepLin, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), deepLin));
  float greenBake = step(srgb.r + 0.02, srgb.g) * step(srgb.b * 0.88, srgb.g);
  float stoneBake = step(0.55, srgb.r) * step(0.45, srgb.g) * step(abs(srgb.r - srgb.g), 0.12);
  vec3 shHue = srgb * mix(0.88, 0.72, wearAlive);
  shHue = mix(shHue, vec3(0.541, 0.184, 0.165), brickFamG * (1.0 - isIndBrickG) * 0.55 * wearAlive);
  shHue = mix(shHue, vec3(0.431, 0.161, 0.165), isIndBrickG * 0.55 * wearAlive);
  shHue = mix(shHue, vec3(0.682, 0.482, 0.235), isCreamG * 0.45 * wearAlive);
  shHue = mix(shHue, vec3(0.243, 0.416, 0.306), greenBake * 0.4 * wearAlive);
  shHue = mix(shHue, vec3(0.604, 0.518, 0.475), stoneBake * (1.0 - greenBake) * (1.0 - isCreamG) * 0.35 * wearAlive);
  shHue = mix(shHue, deepS, 0.22 * wearAlive);
  vec3 litC = srgb;
  vec3 midC = mix(srgb, shHue, 0.32 * mix(0.35, 1.0, wearAlive));
  vec3 shadeC = mix(shHue, deepS, 0.18 * wearAlive);
#if NUM_DIR_LIGHTS > 0
  float ndl = clamp(dot(normalize(normal), directionalLights[0].direction), 0.0, 1.0);
#else
  float ndl = clamp(normalize(normal).y * 0.55 + 0.45, 0.0, 1.0);
#endif
  vec3 shown = ndl > 0.55 ? litC : (ndl > 0.22 ? midC : shadeC);
  float baseAo = 1.0 - smoothstep(0.0, 0.06, relY);
  shown = mix(shown, mix(shown, deepS, 0.4), baseAo * 0.7 * wearAlive * midGate);
  // Flat extra grime tone only when weathered.
  float wearBlend = step(0.22, wallKeepDust * 0.5 + wallKeepGrime * 0.55) * 0.28 * wearAlive;
  shown = mix(shown, mix(shown, deepS, 0.5), wearBlend);
  float anyClaimedIll = step(0.5, max(vClaimG, max(vClaimM, vClaimT)));
  float winDarkIll = step(1.5, stage) * (1.0 - anyClaimedIll);
  vec3 glassDeepLin = max(uGlassDeep, vec3(0.0));
  vec3 glassDeepS = mix(
    glassDeepLin * 12.92,
    1.055 * pow(glassDeepLin, vec3(1.0 / 2.4)) - 0.055,
    step(vec3(0.0031308), glassDeepLin)
  );
  shown = mix(shown, glassDeepS, clamp(winDarkIll * winMask * 0.92, 0.0, 0.95));
  // New / Settled: re-assert soft glass bay bands (readable at default Illustration zoom).
  vec3 glassSoftLin = max(uGlassSoft, vec3(0.0));
  vec3 glassSoftS = mix(
    glassSoftLin * 12.92,
    1.055 * pow(glassSoftLin, vec3(1.0 / 2.4)) - 0.055,
    step(vec3(0.0031308), glassSoftLin)
  );
  float winNewIll = (1.0 - step(1.5, stage)) * winMask0 * midGate;
  shown = mix(shown, glassSoftS, clamp(winNewIll * 0.82, 0.0, 0.9));
  gl_FragColor.rgb = shown;
}
else if (wallKeepMask > 0.35) {
  // Orbit: shade from weathered albedo (same as illustration — keep atlas cues).
  vec3 lin = max(wallKeepOut, vec3(0.0));
  vec3 srgb = mix(lin * 12.92, 1.055 * pow(lin, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), lin));
  float greenBake = step(srgb.r + 0.02, srgb.g) * step(srgb.b * 0.88, srgb.g);
  float stoneBake = step(0.55, srgb.r) * step(0.45, srgb.g) * step(abs(srgb.r - srgb.g), 0.12);
  vec3 sh = srgb * mix(0.9, 0.78, wearAlive);
  sh = mix(sh, vec3(0.541, 0.184, 0.165), brickFamG * (1.0 - isIndBrickG) * 0.45 * wearAlive);
  sh = mix(sh, vec3(0.431, 0.161, 0.165), isIndBrickG * 0.45 * wearAlive);
  sh = mix(sh, vec3(0.682, 0.482, 0.235), isCreamG * 0.4 * wearAlive);
  sh = mix(sh, vec3(0.243, 0.416, 0.306), greenBake * 0.35 * wearAlive);
  sh = mix(sh, vec3(0.604, 0.518, 0.475), stoneBake * (1.0 - greenBake) * (1.0 - isCreamG) * 0.3 * wearAlive);
  vec3 lit = srgb;
  vec3 shown = mix(sh, lit, wallKeepShade);
  vec3 deepLin = max(wallKeepDeep, vec3(0.0));
  vec3 deepS = mix(deepLin * 12.92, 1.055 * pow(deepLin, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), deepLin));
  float wearBlend = step(0.22, wallKeepDust * 0.5 + wallKeepGrime * 0.55) * 0.28 * wearAlive;
  gl_FragColor.rgb = mix(shown, mix(shown, deepS, 0.5), wearBlend);
}
`
    if (shader.fragmentShader.includes('#include <dithering_fragment>')) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>\n${claimRestore}`,
      )
    } else if (shader.fragmentShader.includes('#include <fog_fragment>')) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <fog_fragment>',
        `#include <fog_fragment>\n${claimRestore}`,
      )
    } else {
      shader.fragmentShader += `\n${claimRestore}\n`
    }
  }
  material.customProgramCacheKey = () => 'decay-building-wear-v82-new-far'
  material.needsUpdate = true
  return { material, uniforms }
}

/**
 * Lab / parts-kit wear material — starts from baked Before vertex colors.
 * No extra attributes beyond the city wear set + vertex color.
 */
export function createLabBuildingWearMaterial(mat: MaterialityParams): {
  material: MeshStandardMaterial
  uniforms: WearUniformBag
} {
  const bundle = createBuildingWearMaterial(mat)
  bundle.uniforms.uUseVertexBase.value = 1
  bundle.material.vertexColors = true
  // Force USE_COLOR so Three binds the bake `color` attr on shared InstancedMesh programs.
  bundle.material.defines = { ...(bundle.material.defines ?? {}), USE_COLOR: '' }
  // White base — MeshStandard multiplies vertex color by material.color;
  // a brick tint here washes cream/lav/slate into terracotta.
  bundle.material.color.set('#ffffff')
  const prevCompile = bundle.material.onBeforeCompile
  bundle.material.onBeforeCompile = (shader, renderer) => {
    prevCompile(shader, renderer)
    // Kits always use baked verts — don't depend on uUseVertexBase upload.
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'vec3 col = mix(baseTone, vertBase, step(0.5, uUseVertexBase));',
        'vec3 col = vertBase;',
      )
      .replace(
        'float isBox = 1.0 - step(0.5, uUseVertexBase);',
        'float isBox = 0.0;',
      )
  }
  bundle.material.roughness = 0.72
  bundle.material.metalness = 0.02
  bundle.material.side = DoubleSide
  bundle.material.customProgramCacheKey = () => 'decay-building-wear-v36-lab-maroon'
  bundle.material.roughness = 0.7
  bundle.material.needsUpdate = true
  return bundle
}

/** Resolve per-instance mat id from materiality + building stats (Lab / mixed). */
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

/** City-box / orbit wall family from building form (existing aMatId). */
export function wallFamilyIdForBuilding(form: string | undefined | null): number {
  return wallFamilyFromForm(form)
}

export { wallFamilyFromForm }

/** Deterministic 0–1 seed from plot id (no Math.random). */
export function seedFromPlot(plotId: number): number {
  let n = plotId * 374761393 + 668265263
  n = (n ^ (n >>> 13)) * 1274126177
  return ((n >>> 0) % 10000) / 10000
}
