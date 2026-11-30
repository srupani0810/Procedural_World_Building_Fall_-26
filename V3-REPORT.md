# STAGE 0 READY

**Branch:** `typology-v3` (from `typology-proc` @ `71ac817`)  
**Started from tip:** `typology-proc`  
**Hard rules:** attrs ≤ 12 · 3 discrete tones · no post-process · draws < 250 · FPS ≥ 60 · archetypes ≤ 120

## Stage 0 — check results

| Check | Result |
| --- | --- |
| `npm run build` | **pass** |
| Lab 4×3 grid (≥1.5× spacing), framed | **pass** |
| Labels toggle default off | **pass** |
| Debug collapsed in lab | **pass** |
| City-distance view | **pass** |
| Rule trace for selected building | **pass** |
| `typologyRules.ts` table + named rules (look unchanged) | **pass** |
| Determinism (same inputs → identical recipes) | **pass** — 72 / 72 compared, 0 mismatches |
| Archetype budget | **114 ≤ 120** |
| Lab FPS (observed) | **120** |

### Screenshots

- `react-app/public/typology-v3/lab-housing-grid.png`
- `react-app/public/typology-v3/lab-housing-cityzoom.png`
- `react-app/public/typology-v3/lab-commerce-grid.png`
- `react-app/public/typology-v3/lab-commerce-cityzoom.png`
- `react-app/public/typology-v3/lab-industry-grid.png`
- `react-app/public/typology-v3/lab-industry-cityzoom.png`
- `react-app/public/typology-v3/lab-civic-grid.png`
- `react-app/public/typology-v3/lab-civic-cityzoom.png`

### Rules added (Stage 0 — wrap existing choices, same look)

| Rule | Inputs | Output |
| --- | --- | --- |
| `TONE_FROM_SEED` | seed | toneIndex |
| `MASSING` | form, corner, seed | massing |
| `PROPS` | form, seed, preferIndustrialProps | props (+ civic kind) |
| `ROOF_TYPE` | form, seed | roof |
| `FACADE_RHYTHM` | form, seed, props | facade |
| `TRIM_SET` | form | trim |
| `STORIES_BAND` | form, heightField, massing | storiesBand |
| `INSTANCE_SCALE` | seed | scaleW/D/Y, yawJitter |

Constants: `BAY_WIDTH_M`, story bands, industry stack/tank bias thresholds.

### Example rule traces (lab, seed 42)

1. **Row #0:** roof gableFront (row seed pick); props porch+chimney; bays 4 · door right from porch; trim corniceBand.
2. **Corner shop #0:** props awning+signboard; roof flatCornice; bays 3 grid; trim corniceBand.
3. **Factory #0:** props stack+dockDoor (industry bias); roof flatCornice; bays 4 grid; trim plinthBand.

### Determinism test

```
runDeterminismTest(): ok=true, compared=72, mismatches=[]
```

Same plotId + form + context twice → byte-identical recipes. (Plot-spacing change test deferred to Stage 1+ when city mix rules land.)

---

## Stage log

| Stage | Status | Commit | Notes |
| --- | --- | --- | --- |
| 0 Lab + typologyRules | done | (this commit) | look unchanged; lab judgeable |
| 1 City mix from rules | pending | | wait for continue |
| 2 Housing | pending | | |
| 3 Commerce | pending | | |
| 4 Industry | pending | | |
| 5 Civic | pending | | |
| 6 Land-use detail | pending | | |
| 7 Integration | pending | | |
