# STAGE 2B READY

**Branch:** `typology-v3`  
**Hard rules:** attrs 12 · draws < 250 · FPS ≥ 60 · archetypes ≤ 120

## Stage 2b — housing + mid-rise fixes (by rule)

| # | Check | Result |
| ---: | --- | --- |
| 1 | Build (`npm run build`, loads, no console errors) | **pass** |
| 2 | Budgets (draws / FPS / attrs / archetypes) at 0 s and 48 s | **pass** — Ill t=0 draws **109** FPS **120**; t=48 draws **112** FPS **121**; attrs **12**; archetypes **114** |
| 3 | Windows + roofs visible in `s2b-mid.png` vs Stage 2 baseline | **pass** — 4-face bay×story grids (cream / teal glass + trim sill/lintel); muted slate / rust / ochre roofs with overhang; ≤1 roof prop |
| 4 | Lab housing grid variety + rule traces | **pass** — `lab-housing-grid-s2b.png`; row / walk-up / tenement traces (below) |
| 5 | Decay at 24 s / 48 s + Claim on housing | **pass** — t=24 Frontier Abandoned (N 1978 · S 968 · A 516); t=48 Reclaimed (R 787); Claim by rule → claimed **48** |
| 6 | Welcome flows | **pass** — Watch the timeline · 48s; Skip to Phase 2 |
| 7 | Rules + determinism | **pass** — `runDeterminismTest(): ok=true, compared=72, mismatches=[]` |

### Capture framing

- `s2b-city.png` — full plate (origin)
- `s2b-mid.png` — ½ distance + 2× ortho zoom, residential focus
- `s2b-close.png` — ¼ distance + 4× ortho zoom, same focus  
City / mid / close MAD ≈ 50 / 49 / 56 (three distinct zooms).

### Screenshots

- `react-app/public/typology-v3/s2b-city.png`
- `react-app/public/typology-v3/s2b-mid.png`
- `react-app/public/typology-v3/s2b-close.png`
- `react-app/public/typology-v3/lab-housing-grid-s2b.png`

### Rules added / changed (Stage 2b)

| Rule / bake | Change |
| --- | --- |
| `partWindowGrid4Faces` (+ commerce `comWindowGrid4Faces`) | Window columns = bay count; rows = stories; all four façades; cream / teal glass + trim sill/lintel; mid panes oversized for half-distance |
| `ROW_STREET_ROOF` (via `ROOF_FROM_SITE` + `rowVariantFromSeed`) | Adjacent row units share roof family / cornice; corners may break |
| `ROW_RIDGE_FROM_ASPECT` | Ridge along vs across from plot long axis |
| `ROW_TONE_FROM_STREET` | District brick tone (2–3) from position along street |
| `STORIES_FROM_SITE` | Row stories 2 or 3 from plot rule (unchanged path; instance scale) |
| `PROPS_FROM_SITE` | ≤1 roof prop (single chimney / rooftopBox) |
| `FORM_PALETTE_REV` `n5-h2d` | Muted slate `#5A6E78` / rust `#A85840` / ochre `#B88848` roofs; larger mid window bake |

### Rule traces (3 buildings)

**#0 · ROW HOUSE** — massing block · roof gableFront · bays 2 · trim corniceBand · props porch, chimney  
- tone 0: district → palette band lookup → `TONE_FROM_DISTRICT`  
- stories 2 / band 3: centrality 0.15, area 60 → 2 → `STORIES_FROM_SITE`  
- roof gableFront: `ROW_STREET_ROOF` narrow w≤8.5 → gable → `ROOF_FROM_SITE`  
- bays 2 · even · door left: frontage÷bayWidth → 2 → `FACADE_FROM_BAYS`  
- props porch+chimney: porch + single chimney (street rhythm) → `PROPS_FROM_SITE`

**#0 · WALK-UP** — massing L · roof flatCornice · bays 2 · trim floorBand · props bayWindow, chimney  
- tone 0 → `TONE_FROM_DISTRICT`  
- stories 4 / band 4: outer/small → `STORIES_WALKUP_LO` → `STORIES_FROM_SITE`  
- props bayWindow + single chimney → `PROPS_FROM_SITE`  
- bays 2 · paired · door center: frontage÷bayWidth → 2 → `FACADE_FROM_BAYS`

**#0 · TENEMENT** — massing L · roof flatCornice · bays 2 · trim corniceBand · props rooftopBox, fireEscape  
- tone 0 → `TONE_FROM_DISTRICT`  
- stories 4 / band 4: `STORIES_TENEMENT_LO` → `STORIES_FROM_SITE`  
- props rooftopBox (single roof prop) + fireEscape → `PROPS_FROM_SITE`  
- bays 2 · grid · door center: frontage÷bayWidth → 2 → `FACADE_FROM_BAYS`

### Determinism

`runDeterminismTest(): ok=true, compared=72, mismatches=[]`  
Archetype budget total **114**.

---

## Stage log

| Stage | Status | Notes |
| --- | --- | --- |
| 0 Lab + typologyRules | done | look unchanged |
| 1 City mix from rules | done | no new archetypes |
| 2 Bold housing | done | framing fix + housing kits |
| 2b Housing + mid-rise fixes | done | 4-face windows, street rhythm, cleaner roofs |
| 3–7 | pending | wait for continue |

---

## Stage 2 (archive)

Bold housing kits; residential mid/close framing; see commit `f71adfe`.
