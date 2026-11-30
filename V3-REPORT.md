# STAGE 2 READY

**Branch:** `typology-v3`  
**Stage 2 commit:** `f71adfe`  
**Hard rules:** attrs 12 · draws < 250 · FPS ≥ 60 · archetypes ≤ 120

## Stage 2 — housing (bold)

| # | Check | Result |
| ---: | --- | --- |
| 1 | Build (`npm run build`, loads, no black screen) | **pass** |
| 2 | Budgets (draws / FPS / attrs / archetypes) | **pass** — Ill t=0 draws **149** FPS **~105**; t=48 draws **108** FPS **~101**; attrs **12**; archetypes **114** |
| 3 | Visible at mid/close vs Stage 1 | **pass** — `s2-mid.png` / `s2-close.png` vs `s1-mid.png` / `s1-close.png` (same residential framing); pitched gables, fat cornices, turrets, stoops, wall/trim/roof contrast |
| 4 | Variety (lab / city housing kits) | **pass** — row gable vs flat; walkup bay→turret; tenement stepped parapet + turret |
| 5 | No regressions | **pass** — Skip to Phase 2; claim UI present; wear t=0/48 OK |
| 6 | Welcome flows | **pass** — Skip to Phase 2 verified this stage |
| 7 | Rules + determinism | **pass** — 72/72 identical; no new seed-only rules |

### Capture framing (fixed this stage)

- `sN-city.png` — Illustration default plate (origin)
- `sN-mid.png` — ½ default distance + 2× ortho zoom, residential focus (not downtown)
- `sN-close.png` — ¼ default distance + 4× ortho zoom, same focus; camera xz pulled toward focus so near LOD engages
- Helper: `window.__decayView.frameIllustration('city'|'mid'|'close')` + `__decayHousingFocus`

### Screenshots

- `react-app/public/typology-v3/s1-city.png` (kept)
- `react-app/public/typology-v3/s1-mid.png` (**retaken** — residential mid baseline)
- `react-app/public/typology-v3/s1-close.png` (**retaken** — residential close baseline)
- `react-app/public/typology-v3/s2-city.png`
- `react-app/public/typology-v3/s2-mid.png`
- `react-app/public/typology-v3/s2-close.png`
- `react-app/public/typology-v3/s2-done.png`

### Housing changes

- Full pitched gable (steep pitch, real overhang) vs fat cream cornice / tall parapet
- Walk-up / tenement: wider trim bands, corner turrets, stepped parapet
- Mid LOD keeps roof kind + stoop + turret silhouette
- Housing palette contrast: wall ↔ cream trim ↔ dark/rust roof (`FORM_PALETTE_REV` `n5-h2b`)

### Determinism

`runDeterminismTest(): ok=true, compared=72, mismatches=[]`  
Archetype budget total **114** (unchanged cap structure).

---

## Stage log

| Stage | Status | Notes |
| --- | --- | --- |
| 0 Lab + typologyRules | done | look unchanged |
| 1 City mix from rules | done | no new archetypes |
| 2 Bold housing | done | framing fix + housing kits |
| 3–7 | pending | wait for continue |

---

## Stage 1 (archive)

Site rules from city fields; median stories shifted; see prior STAGE 1 section commits. Retaken `s1-mid` / `s1-close` under new residential framing for Check 3 baseline.
