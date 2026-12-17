# STAGE 7 READY

**Branch:** `typology-v3` (not merged) · tip after Stage 7 commit  
**Hard rules:** attrs 12 · draws < 250 · FPS ≥ 60 · archetypes ≤ 120  
**Palette rev:** `n5-h5c`  
**Dev server:** `http://127.0.0.1:5173/`

## Stage 7 — integration checklist

| # | Item | Result |
| ---: | --- | --- |
| 1 | Performance | **PASS** — before quarter **16,474,324** tris / avg **12.0** ms / worst **17.6** ms / draws **99** / FPS **83**; after view-radius cull + near-only shadows + mid-disk demote: Ill full tris **1,208,044** draws **60** FPS **120** avg **8.33** ms worst **9.3** ms; Ill half **2,161,876** / **67** / **120** / **8.31** / **9.4**; Ill quarter **2,292,616** / **68** / **120** / **8.33** / **9.4**; 3D near **1,464,942** / **64** / **120** / **8.34** / **9.3**. Lab FPS Housing/Commerce/Industry/Civic all **120** (Industry was 15 after Stage 4). LOD shots differ (ill full/half/quarter MAD ≈51–55; 3D far/near MAD ≈60). |
| 2 | Decay vs main @ 48 s | **PASS** — stage counts N **407** · S **1019** · A **1249** · R **787**. Ill + 3D t00/t24/t48 differ; 3D violet cue **0% → 12.5%** at t48; maroon rises on Illustration. Compared with `main` @ `78952f3` (`decay-main-ill-t00/t24/t48.png`). |
| 3 | Palettes / land-use colors | **PASS** — commerce walls only `#7FA3B8` `#6A8DA3` `#4F7388` `#A9C1CC` + cream trim `#EBD9B4` + slate/rust roofs; housing brick / walk-up ochre / tenement stone; industry dark brick + ochre/rust tanks; civic stone/cream/lavender. No grey/black shadow hexes in `FORM_PALETTES`. |
| 4 | Integration | **PASS** — seeds **42** vs **7** rebuild different (housing focus / inventory). Welcome: Watch **8**/8 cards; Skip to Phase 2 **5**/5. Claim by rule **0 → 48**. Regenerate city is a manual button + overlay (sliders draft-only; 3 spacing/angle runs; double-press blocked). Determinism `ok=true, compared=72`. Budgets draws **<250**, attrs **12**, archetypes **120**. `npm run build` pass; `npm run preview` (:4173) loads with no console errors. |

### Perf fix (attempt 2)

- `detailLod.ts`: frustum + ortho/persp **view-radius** cull (`culled` band); near/mid kits limited to plate-center disks.
- `LodArchetypeMesh.tsx`: mid/far **no** shadow casts; near shadows off when ortho zoom ≥ 4; mid soft-cap.
- `App.tsx` / `DecayShell.tsx`: **Regenerate city** manual button + progress overlay; `patchRoadsUi` no longer auto-rebuilds.

### Screenshots

- `lod-ill-full.png` · `lod-ill-half.png` · `lod-ill-quarter.png` · `lod-3d-far.png` · `lod-3d-near.png`
- `decay-v3-ill-t00.png` · `decay-v3-ill-t24.png` · `decay-v3-ill-t48.png`
- `decay-v3-3d-t00.png` · `decay-v3-3d-t24.png` · `decay-v3-3d-t48.png`
- `decay-main-ill-t00.png` · `decay-main-ill-t24.png` · `decay-main-ill-t48.png`
- `final-welcome.png` · `final-ill-t00.png` · `final-ill-t24.png` · `final-ill-t48.png` · `final-3d-t00.png` · `final-3d-t48.png` · `final-claim.png` · `final-lab-industry.png` · `final-lab-civic.png`

---

# STAGE 5 READY

**Branch:** `typology-v3`  
**Hard rules:** attrs 12 · draws < 250 · FPS ≥ 60 · archetypes ≤ 120  
**Palette rev:** `n5-h5c`

## Stage 5 — civic (stone / cream / lavender)

| # | Check | Result |
| ---: | --- | --- |
| 1 | Build (`npm run build`, loads, no console errors) | **pass** |
| 2 | Budgets at 0 s and 48 s | **pass** — Ill t=0 draws **95** FPS **120**; t=48 draws **98** FPS **120**; mid civic draws **99** FPS **120**; attrs max **12**; archetypes **120** |
| 3 | Porticos / towers / domes vs Stage 4 mid | **pass** — lab grid + city mid MAD≈**99** vs `s4-mid.png`; clock tower / dome / hose tower / ridge lantern / portico+pediment at mid |
| 4 | Lab civic grid + rule traces | **pass** — `lab-civic-grid-s5.png` (12 tiles = 6 kinds × 2); traces via `CIVIC_KIND_FROM_SITE` (no seed) |
| 5 | Decay 24 / 48 + Claim on civic | **pass** — t=24 Abandoned (N 1978 · S 968 · A 516); t=48 Reclaimed (R 787); Claim by rule → claimed **48** |
| 6 | Welcome flows | **pass** — Watch the timeline · 48s; Skip to Phase 2 / Skip tutorial |
| 7 | Rules + determinism | **pass** — `runDeterminismTest(): ok=true, compared=72, mismatches=[]` |

### Civic palette (Stage 5)

| Role | Hex | Notes |
| --- | --- | --- |
| Stone lit | `#D9C4B0` | Primary wall |
| Cream | `#EBD9B4` | Trim / cornice / second tone |
| Stone shade | `#9A8478` | Deep wall / plinth |
| Lavender | `#6F6296` | Domes / cupolas / flag / ridge accents |
| Roof slate | `#4A5E68` | Flat / shallow roofs |
| Glass | `#E8D4C0` | Lit-cream panes (Stage 2b) |

Never brick red. Distinct from housing (brick), commerce (dusty blue), industry (dark brick).

### Named constants (rules)

| Constant | Value | Use |
| --- | ---: | --- |
| `CIVIC_TOWN_HALL_CENTRALITY` | 0.72 | Core threshold (site rule / traces) |
| `CIVIC_TOWN_HALL_AREA` | 450 | Large core plot |
| `CIVIC_COURT_CENTRALITY` | 0.58 | Near-core |
| `CIVIC_COURT_AREA` | 380 | Large near-core |
| `CIVIC_MARKET_ROAD` | 0.55 | Road access for market |
| `CIVIC_MARKET_WIDTH` | 18 | Wide frontage |
| `CIVIC_LIBRARY_AREA_MIN/MAX` | 180 / 480 | Mid-size commerce/mixed |
| `CIVIC_SCHOOL_AREA` | 360 | Large housing-district school |
| `CIVIC_SCHOOL_CENTRALITY_MAX` | 0.42 | Away from core |
| `CIVIC_FIRE_ROAD` | 0.6 | Corner + truck frontage |
| `BAY_WIDTH_M` | 3.2 | Window cols = frontage ÷ bay |

### Archetype budget (120)

Civic stays at **6** (one per kind). Total remains **120**. Nothing dropped this stage.

| Form | Budget | Notes |
| --- | ---: | --- |
| civic | **6** | townHall · library · school · fireStation · courthouse · marketHall |
| warehouse / railYard | 6 / 6 | Stage 4 restored |
| **total** | **120** | |

Near-LOD tris (all < 900): townHall 720 · library 720 · school 888 · fireStation 396 · courthouse 772 · marketHall 528.

### LOD (projected-size bands)

| Band | Civic content |
| --- | --- |
| Near | Full recipe — plinth+steps, arched window grid (cols from frontage÷bay), cornice, kind silhouette, flagpole where required |
| Mid | Plinth + body + roof + main feature (portico / tower / dome / cupola / bays / pitched hall) |
| Far | Box |

### Capture framing

- `s5-city.png` — full plate
- `s5-mid.png` — ½ distance, town-hall focus (`frameIllustration('mid','civic')`)
- `s5-close.png` — ¼ distance, town-hall focus
- `lab-civic-grid-s5.png` — Typology lab · Civic · 12 variants (6 kinds × 2)

### Screenshots

- `react-app/public/typology-v3/s5-city.png`
- `react-app/public/typology-v3/s5-mid.png`
- `react-app/public/typology-v3/s5-close.png`
- `react-app/public/typology-v3/lab-civic-grid-s5.png`

### Rules added / changed

| Rule | Change |
| --- | --- |
| `CIVIC_KIND_FROM_SITE` | Replaces seed `% 6`; reads district / area / centrality / road / corner |
| `assignCivicKinds` | Unique town hall (highest centrality, then area) + courthouse; remainder by site rule; ensure ≥1 of each kind when sites allow |
| `FORM_PALETTES.civic` | Stone / cream / lavender; slate roof |
| `FORM_PALETTE_REV` | **`n5-h5c`** |
| Window cols | Typical frontage per kind ÷ `BAY_WIDTH_M` (Stage 2b) |
| Geometry | Portico 4/6 + pediment; clock tower; dome on drum; hose tower; bell cupola; market pitched roof + ridge lantern + open arches; flagpoles |

### Rule traces (3 buildings)

**Town hall** (c 0.85 · area 840 · 28×30) — props portico+pediment+clockTower  
- kind 0 → `CIVIC_KIND_FROM_SITE` (`c≥0.72 + area≥450 → townHall`)  
- bays 4 · grid → `FACADE_FROM_BAYS` (`frontage÷bayWidth`)  
- no seed in trace

**Fire station** (corner · road 0.75 · 20×22) — kind 3  
- kind 3 → `CIVIC_KIND_FROM_SITE` (`corner + roadAccess≥0.6 → fireStation`)  
- props none (hose tower + arched bays are geometry)  
- no seed in trace

**School** (c 0.28 · area 896 · housing district · off-main) — props cupola  
- kind 2 → `CIVIC_KIND_FROM_SITE` (`area≥360 + c≤0.42 + housing + off-main → school`)  
- no seed in trace

### Determinism

`runDeterminismTest(): ok=true, compared=72, mismatches=[]`  
`FORM_PALETTE_REV` **n5-h5c** · archetypes **120**.

---

# STAGE 4 READY (prior)

**Branch:** `typology-v3`  
**Hard rules:** attrs 12 · draws < 250 · FPS ≥ 60 · archetypes ≤ 120  
**Palette rev:** `n5-h4i`

## Stage 4 — industry (factories, warehouses, heavy plants, rail yards)

| # | Check | Result |
| ---: | --- | --- |
| 1 | Build (`npm run build`, loads, no console errors) | **pass** |
| 2 | Budgets at 0 s and 48 s | **pass** — Ill t=0 draws **95** FPS **121**; t=24 draws **96** FPS **121**; t=48 draws **98** FPS **121**; mid industry draws **100** FPS **122**; attrs **12**; archetypes **120** |
| 3 | Sawtooth / stacks / tanks / docks vs Stage 3 mid | **pass** — lab grid + city mid MAD≈**84** vs `s3-mid.png`; brick `#A8453A` family; banded stacks; sawtooth glazing; ochre/rust tanks; dock doors |
| 4 | Lab industry grid + rule traces | **pass** — `lab-industry-grid-s4.png` (12 factory variants); traces below |
| 5 | Decay 24 / 48 + Claim on industry | **pass** — t=24 Abandoned (N 1978 · S 968 · A 516); t=48 Reclaimed (R 787); Claim by rule → claimed **48** |
| 6 | Welcome flows | **pass** — Watch the timeline · 48s; Skip to Phase 2 |
| 7 | Rules + determinism | **pass** — `runDeterminismTest(): ok=true, compared=72, mismatches=[]` |

### Screenshots

- `react-app/public/typology-v3/s4-city.png`
- `react-app/public/typology-v3/s4-mid.png`
- `react-app/public/typology-v3/s4-close.png`
- `react-app/public/typology-v3/lab-industry-grid-s4.png`

---

## Stage log

| Stage | Status | Notes |
| --- | --- | --- |
| 0 Lab + typologyRules | done | look unchanged |
| 1 City mix from rules | done | no new archetypes |
| 2 Bold housing | done | framing fix + housing kits |
| 2b Housing + mid-rise fixes | done | 4-face windows, street rhythm, roofs |
| 3 Commerce dusty blue | done | shopfronts, corners, cornice, arcade, tower |
| 4 Industry brick | done | sawtooth, stacks, tanks, docks, rail tower |
| 5 Civic stone/lavender | done | rule kinds, porticos/towers/domes |
| 6–7 | pending | wait for continue |
