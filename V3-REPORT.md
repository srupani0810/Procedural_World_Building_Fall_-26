# STAGE 1 READY

**Branch:** `typology-v3`  
**Stage 1 commit:** `a48cfe7` (report pin `21068b2`)  
**Push:** failed — no GitHub HTTPS credentials (`git push origin typology-v3`). Local branch only until auth works.  
**Hard rules:** attrs 12 · draws < 250 · FPS ≥ 60 · archetypes ≤ 120

## Stage 1 — checklist

| # | Check | Result |
| ---: | --- | --- |
| 1 | Build (`npm run build`, loads, no black screen) | **pass** |
| 2 | Budgets (draws / FPS / attrs / archetypes) | **pass** — Ill t=0 draws **105** FPS **~123**; t=48 draws **108** FPS **~120**; attrs **12**; archetypes **114** |
| 3 | Visible at city distance | **pass** — `s1-city.png` / `s1-close.png` (core taller / edge lower; district tone bands) |
| 4 | Variety (lab 4×3 + rule traces) | **pass** — site-varied lab inputs; traces name site rules |
| 5 | No regressions (decay, claim, other types) | **pass** — Claim by rule → 48 claimed; wear/stages OK |
| 6 | Welcome flows | **pass** — Skip to Phase 2 verified |
| 7 | Rules + determinism (no seed-only inputs) | **pass** — 72/72 identical |

### Screenshots

- `react-app/public/typology-v3/s1-city.png`
- `react-app/public/typology-v3/s1-close.png`
- `react-app/public/typology-v3/s1-done.png`

### Seed-only rules audited (Stage 0 → Stage 1)

| Was | Now |
| --- | --- |
| `TONE_FROM_SEED` | `TONE_FROM_DISTRICT` |
| `STORIES_BAND` | `STORIES_FROM_SITE` (centrality + plot area; tower/industry caps) |
| `MASSING` warehouse seed pick | depth/width aspect → wing/block |
| `ROOF_TYPE` seed picks | `ROOF_FROM_SITE` |
| `FACADE_RHYTHM` bay seed | `FACADE_FROM_BAYS` (frontage ÷ `BAY_WIDTH_M`) |
| `PROPS` seed / bias flips | `PROPS_FROM_SITE` |
| `INSTANCE_SCALE` from seed | `INSTANCE_SCALE_FROM_PLOT` (+ centroid yaw only) |
| `CIVIC_KIND` (`seed % 6`) | provisional `CIVIC_KIND_FROM_SITE` (Stage 5 refines look) |

### Median stories

**Before (Stage 0 / table midpoints):** row 3 · walkup 5 · tenement 5 · factory 2 · warehouse ~1.5 · heavy 3 · cornerShop 2 · mainBlock 3 · downtown 4 · office 6 · civic ~2.5  

**After (rules × city field samples @ seed 42 form counts):** row **2** · walkup **4** · tenement **4** · factory **1** · warehouse **1** · heavyPlant **2** · cornerShop **3** · mainBlock **4** · downtownBlock **5** · officeTower **6** · civic **2** · railYard **1**

### Example traces

1. **Row:** district tone; stories from c+area; gable if narrow; stoop/porch from corner; bays from frontage.
2. **Factory:** sawtooth if depth≥28; stack if area≥420; 1–3 stories from footprint.
3. **Office outer:** band 6 (≤8 outside core); roof from districtNoise; tone from district.

### Determinism

`runDeterminismTest(): ok=true, compared=72, mismatches=[]`

---

## Stage log

| Stage | Status | Commit | Notes |
| --- | --- | --- | --- |
| 0 Lab + typologyRules | done | `f5950d0` | look unchanged |
| 1 City mix from rules | done | `a48cfe7` | no new archetypes |
| 2–7 | pending | | wait for continue |

---

## Stage 0 (archive)

Lab shots: `lab-*-{grid,cityzoom}.png`. Determinism 72/72. Budget 114. See commits `f5950d0` / `5094665`.
