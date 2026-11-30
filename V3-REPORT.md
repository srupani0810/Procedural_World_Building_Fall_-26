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
