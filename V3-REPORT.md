# STAGE 3 READY

**Branch:** `typology-v3`  
**Hard rules:** attrs 12 · draws < 250 · FPS ≥ 60 · archetypes ≤ 120

## Stage 3 — commerce (dusty blue)

| # | Check | Result |
| ---: | --- | --- |
| 1 | Build (`npm run build`, loads, no console errors) | **pass** |
| 2 | Budgets at 0 s and 48 s | **pass** — Ill t=0 draws **119** FPS **~120**; t=48 draws **122** FPS **121**; attrs **12**; archetypes **114** |
| 3 | Awnings / signboards / corners / cornices vs Stage 2b mid | **pass** — dusty-blue walls vs s2b mid (MAD ≈ 48); striped awnings + sign bands + cornice/parapet on shop forms; corner vestibule on corner shops |
| 4 | Lab commerce grid + rule traces | **pass** — `lab-commerce-grid-s3.png`; corner / main / downtown traces (below) |
| 5 | Decay 24 / 48 + Claim on commerce | **pass** — t=24 Abandoned (S 968 · A 516); t=48 Reclaimed (R 787); Claim by rule → claimed **48** |
| 6 | Welcome flows | **pass** — Watch the timeline · 48s; Skip to Phase 2 |
| 7 | Rules + determinism | **pass** — `runDeterminismTest(): ok=true, compared=72, mismatches=[]` |

### Commerce palette table (Stage 3)

| Role | Hex | Notes |
| --- | --- | --- |
| Lit | `#7FA3B8` | Primary wall (lighter than teal roads `#4A6670`) |
| Mid | `#6A8DA3` | Second tone |
| Shade | `#4F7388` | Third tone |
| Deep | `#35526A` | Wear shadow (same-hue, not grey/black) |
| Pale | `#A9C1CC` | Downtown / office primary |
| Trim | `#EBD9B4` | Cream cornice / sign / trim |
| Roof | `#2E3E48` | Slate |
| Accent rust | `#A8453A` | Awning stripe / accent |
| Awning teal | `#3F8F8A` | Alternate stripe |
| Glass | lit cream (`HOUSE_BEFORE.glassDay`) | Upper + display panes |

Wear: `RAMP_COMMERCE` (lit blue → lavender/violet `AFTER.lavDeep`). Housing brick, industry, civic wall hexes **unchanged**. Ochre removed from commerce forms.

### Archetype budget (still 114)

Funded commerce awning pairs by dropping least-visible industry axes:

| Form | Was | Now | Change |
| --- | ---: | ---: | --- |
| cornerShop | 9 | **12** | + awning stripe (2) · floors bands 2 |
| mainBlock | 9 | **12** | + awning stripe (2) · floors bands 2 |
| warehouse | 6 | **3** | dropped massing (shed) — locked tall |
| railYard | 6 | **3** | dropped prop (tank) — locked shed |
| others | — | same | — |
| **total** | 114 | **114** | |

### Capture framing

- `s3-city.png` — full plate
- `s3-mid.png` — ½ distance, main-street commerce focus (`frameIllustration('mid','commerce')`)
- `s3-close.png` — ¼ distance, corner-shop focus (`frameIllustration('close','corner')`)

### Screenshots

- `react-app/public/typology-v3/s3-city.png`
- `react-app/public/typology-v3/s3-mid.png`
- `react-app/public/typology-v3/s3-close.png`
- `react-app/public/typology-v3/lab-commerce-grid-s3.png`

### Rules added / changed

| Rule | Change |
| --- | --- |
| `FORM_PALETTES` commerce + `COMMERCE_BEFORE` | Dusty-blue wall tones; cream trim; slate roof; no ochre |
| `DISTRICT_AWNING_TABLE` | Fixed district → cream/rust or cream/teal stripes + sign accent |
| `SHOPFRONT_FROM_ROAD` (via `PROPS_FROM_SITE` + `commerceForms`) | High roadAccess + main class → striped awning, signboard, recessed door, display glass |
| Corner entrance | Chamfered 45° vestibule on corner shops (higher road face) |
| Cornice + parapet | Every commercial mass — trim cornice + low parapet, span from frontage |
| Downtown arcade | Columns + lintels when roadAccess / centrality ≥ 0.45 |
| Office tower | Setback crown + rooftop mechanical (`rooftopBox`); pier + lit-cream window grid (2b kept) |
| `RAMP_COMMERCE` / wall family slot 3 | Commerce wear → lavender/violet; walk-up→brick family; civic→lav |
| Industry axes | Warehouse massing & rail prop locked (see budget) |

### Rule traces (3 buildings)

**#0 · CORNER SHOP** — massing block · roof flatCornice · bays 2 · props awning, signboard  
- tone 0 → `TONE_FROM_DISTRICT`  
- stories 1 → `STORIES_FROM_SITE`  
- props awning+signboard → `PROPS_FROM_SITE`  
- bays 2 · door left → `FACADE_FROM_BAYS`

**#0 · MAIN-STREET BLOCK** — massing block · roof flatCornice · bays 2 · props awning, signboard  
- tone 0 → `TONE_FROM_DISTRICT`  
- stories 2 → `STORIES_FROM_SITE`  
- props awning+signboard → `PROPS_FROM_SITE`  
- bays 2 · door center → `FACADE_FROM_BAYS`

**#0 · DOWNTOWN BLOCK** — massing block · roof flatCornice · bays 2 · props awning, signboard  
- tone 0 → `TONE_FROM_DISTRICT`  
- stories 3 → `STORIES_FROM_SITE`  
- props awning+signboard → `PROPS_FROM_SITE`  
- bays 2 · grid → `FACADE_FROM_BAYS`

### Determinism

`runDeterminismTest(): ok=true, compared=72, mismatches=[]`  
`FORM_PALETTE_REV` **n5-h3b** · archetypes **114**.

---

## Stage log

| Stage | Status | Notes |
| --- | --- | --- |
| 0 Lab + typologyRules | done | look unchanged |
| 1 City mix from rules | done | no new archetypes |
| 2 Bold housing | done | framing fix + housing kits |
| 2b Housing + mid-rise fixes | done | 4-face windows, street rhythm, roofs |
| 3 Commerce dusty blue | done | shopfronts, corners, cornice, arcade, tower |
| 4–7 | pending | wait for continue |

---

## Stage 2b (archive)

Four-face window grids; row street rhythm; cleaner roofs; see commit `6e97055`.
