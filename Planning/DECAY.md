# Decay

A living conceptual position paper and design brief for this project. Read this before implementing any new feature, visual change, or system. Align the work to the stance and method below. Where a section is marked **open**, ask before inventing a settled claim.

This is a position on what decay *means* here — not a description of on-screen effects.

---

## Stance (settled so far)

**Decay, in this project, is abandonment under deindustrialization — imagined as a future condition, not a period recreation of the twentieth-century Rust Belt.**

The absence that drives decay is not catastrophe and not neutral aging. It is industry — and the maintenance labor that traveled with it — withdrawing. What remains is the **building as leftover industrial shell**: evidence of what was extracted and discarded. The structure does not vanish when the work leaves. It stays legible as infrastructure long after its use has gone. Time then works on that leftover form.

**Temporal frame (settled):** this is **future deindustrialization** — not a documentary set in a known past industrial region. Historical and technical research still informs *how* neglect cascades through buildings; it does not lock costume, region, or “nostalgic ruin” as the world. Ask before tying the project to a specific past place or decade as the setting.

**Driver of the absence (settled):** **rapid automation and AI**, not the classic offshoring story.

Historical deindustrialization often meant factories relocating to lower-wage countries — capital moved, jobs and the maintenance labor that followed those jobs left with them. The future shift this project imagines is **heavily accelerated by robotics, machine learning, and smart manufacturing that require fewer human workers per unit of output**. The withdrawal is therefore less “the plant moved overseas” and more **human labor (including the people who kept buildings standing) becoming surplus to production**. Shells accumulate where a human-scaled industrial footprint is no longer needed — even if output elsewhere continues under automation.

That tightens the leftover-shell claim: evidence of extraction and discard under a regime that can produce **without** the workforce that once also meant continuous upkeep. Concurrent growth elsewhere can read as attention and capital concentrating into leaner, automated capacity while older stock is left to time.

**Vacancy pattern (settled):** buildings are **gradually being vacated** — not a single shutdown day, and not “still fully running with nobody left to sweep.” Workforce and use thin out over time as automation raises output per remaining human; upkeep thins with them. Stages on a cell can rhyme with that taper: still almost held together while some care remains, then clearly left as presence and maintenance drop, then impacted by prolonged absence — always with the shell still there. Across the town, gradual vacating + concurrent growth = some lots emptying while others still receive attention.

So the claim is triple:

1. **Legibility after use.** Architecture persists as readable built form after productive use and the care that came with it have left. The shell is proof of discard, not a blank ruin-mood.
2. **Time as process on the leftover.** Neglect is staged. The building remains infrastructure while time alters it. Decay is what happens to what capital left behind when no upkeep replaces the labor that left with the job.
3. **Never completely discarded.** Real decayed infrastructure is the reference: architecture is *impacted* by abandonment and time — stained, weakened, partly taken by weather and ground — but it is not wiped from the world. Even late stages should read as **altered infrastructure still present**, not erasure of evidence, not a clean return to empty land. “Reclaimed” is pressure and absorption working on the shell, not deletion of the shell.

The design reference is **real-life decaying infrastructure**: how mass, aperture, structure, and ground actually change when upkeep stops. Use that impact logic — what persists, what fails first, what still declares “this was built” — rather than fantasy collapse or total dissolve.

**Reference class (soft):** a **mix** is welcome — mills/plants, yards and sheds, housing tied to industrial labor, civil pieces (bridges, canals, rails). No single type is locked as primary yet. Prefer shared laws of neglect across types (what fails first, what stays legible) over picking one picturesque typology. When a feature needs a concrete referent, ask which type fits that change.

**How impact shows (settled as mix):** decay reads through **several modes together**, not one “failure type” winning:
- **surface** — paint wear and tear, staining
- **material** — rust and corrosion
- **structure** — partial collapse at times (lean, missing span, broken bay) while the shell **still stands**

**Sequencing must follow research, not invent a pretty order.** When material wear vs geometric failure appears relative to stage (settled / abandoned / reclaimed), base it on how post-industrial vacancy and deferred maintenance actually cascade — deindustrialization as withdrawal of use and upkeep, then building physics under neglect. Use past cases as **process evidence** for a **future** setting: same neglect physics, not the same period look. Do not invent a hierarchy for drama. Do not flatten everything to simultaneous “ruin look” if sources describe a causal chain.

**Provisional research reading (candidate; lock sources with the author before treating as doctrine):**

Across industrial-heritage and vacant-building literature, a recurring chain after closure is:

1. **Use and maintenance labor leave** (the deindustrialization absence).
2. **Enclosure fails** — roofs, glazing, and openings stop being kept; water and weather enter. Case evaluations of vacated mills often name *negligence of a sound enclosure after vacancy* as the primary driver of later damage — not a single catastrophic event.
3. **Surface and material decay accelerate** — paint failure, staining, corrosion, rot, mold — while much of the mass still stands.
4. **Structural members weaken and partially fail** — floors, roofs, bays — often unevenly; masonry shells frequently outlast timber or steel interiors. Partial collapse appears as a *consequence of prolonged neglect*, years into vacancy, not as the opening image of abandonment.
5. **The shell often remains** — damaged, partly open, still readable as industrial infrastructure — matching this project’s “never completely discarded.”

So across a town at one moment, lots look like a **mix** (different times since care withdrew). On a *single* cell over time, research leans toward **enclosure/surface/material leading, partial structural failure later** — not rubble first. Strip-out (“urban mining”), vandalism, and contamination show up in real sites as accelerants after vacancy; treat those as open design questions, not automatic spectacle.

**Working implication until sources are locked:** prefer paint/rust and failed enclosure cues earlier in the stage sequence; introduce partial geometric collapse later and sparsely; never total wipe. Revisable when the author settles a research canon.

**Weathering v3 visual rule (settled):** never dissolve solid wall mass into a wireframe/lattice or wash the shell into terrain. Mass stays mass — upper stories stay square/plumb; wear is surface (paint loss, staining) and metal rust streaks, not warped masonry. Settled/abandoned lead with water-driven staining, paint chalking, and rust dripping from metal edges; reclaimed adds *localized* failure (cladding void, broken panes on the fail bay; diagonal strut/lintel line geometry paused for now) plus sparse base scrap/debris — shell never erased.

**Weathering v3 settlement type mix (settled from references):** bulk stock reads as **wide 2–5 story mill / plant shells** in brown swatch tones (not neon). **Temporary wall material:** flat brown shades by cell swatch + existing wear (mottle / stain / rust) — brick coursing/mortar pattern paused for now. Height range stays gentle: at most **one or two** shells sit **one story above** that mill band as a distinct **metal landmark** type (slightly narrower footprint, rusted plate/corrugation, short smokestack or silo cap — not sci-fi antennas, not a single skyline-dominating tower). Exterior fire-escape silhouette geometry is **paused** for Weathering v3 (was reading as stray diagonal lines on facades).

**DECAY Before city detailing (settled Stage 1A):** walk-up and tenement façades may include **slab fire escapes** (platforms from the 2nd floor, stepped treads, rails, drop ladder — parts touch the wall, min thickness 0.03H, hidden at mid/far LOD). This is the lived-in Before look on the DECAY tab, not the Weathering v3 silhouette pass. **Office towers:** not yet — Stage 1A façades existing tall shells only; keep current height ranges.

**Concurrent growth** belongs in the same economy: capital and attention relocating. Some lots keep being claimed and stacked while others age into shells. That uneven field supports the leftover-shell claim — discard is selective; care moves elsewhere. In argument and in design emphasis, **lead with how decay unfolds on the abandoned cell**, then widen to growth relocating beside it. Do not open on bustling new construction and treat shells as backdrop.

---

## Against the clichés

This concept sits next to familiar traps. The position and the mechanics are meant to push against them — not decorate them.

| Cliché | Risk | Push (settled / partial) |
| --- | --- | --- |
| Ruins as spectacle | Photogenic empty factory; beauty of abandonment without claim | Shell as **evidence of extraction and discard**, not atmosphere. **Open:** how far visuals must refuse the picturesque. |
| Period cosplay | Future decay dressed as already-nostalgic Rust Belt / heritage ruin tourism | Frame is **future deindustrialization**. Past research teaches process; it does not set costume. |
| Offshoring rerun | Telling only the twentieth-century “factory left for cheaper labor abroad” story | Driver here is **automation/AI reducing workers per output**, not (primarily) geographic relocation of plants. |
| Decay as mood without consequence | Weathering as filter; nothing at stake | Decay is a **per-cell process with legible stages**, driven by absence of upkeep. Stages are consequences of neglect over time, not a look. Impact follows **real infrastructure under neglect**, not a style pass. |
| Abandonment as empty signifier for “loss” | Vague melancholy; no subject of what was lost | Loss is specific: **industrial use and its maintenance labor** withdrew; the shell is what that withdrawal left — and that shell **remains**. |
| Implied catastrophe | Storm, war, or sudden end that “explains” the ruin | No disaster event. Deindustrialization *is* the absence. The clock is upkeep not supplied — not a collapse. |
| Total wipe / romantic dissolve | Late decay as disappearing act; land “healed” clean | Architecture is **never completely discarded**. Late stage = impacted presence, not deletion. Partial collapse only — shell remains. |
| Single-channel “ruin look” | Only rust *or* only peeling paint *or* only rubble | Impact is a **mix**: paint wear, rust, and occasional partial collapse, uneven across lots. |

When a feature would make decay read as disaster theater, generic vibe, or pretty ruin, it conflicts with this brief.

---

## Method, tied to the position

The originality is not a feature list. It is how the system argues the stance.

### Decay as a systemic per-cell value

Each claimed cell carries age and derived stage (new → settled → abandoned → reclaimed). Wear is not a one-time art pass over a finished model. It is a **continuing value** that tracks absence of upkeep on that lot. That matches the claim that discard is process: the shell stays infrastructure while time and neglect rewrite it in place. Late stages must still argue **impacted presence** — ground and weather press on the form; the form does not finish disappearing.

### Absence of upkeep, not disaster

Nothing in the decay clock is a catastrophe trigger. Stages advance because care is not applied. That is the mechanical form of deindustrialization-as-absence: work and maintenance leave; the building remains and ages.

### Growth and decay running concurrently

The town can still claim new empty lots while other cells abandon and reclaim. That is capital/attention relocating — not a single end-state of ruin. Design should keep both readable, with **decay’s sequence primary** in how the concept is taught and how new systems are framed.

**Player agency (settled for Weathering v3):** the player may **claim empty lots** and, while a **player-owned** lot is still **new/held**, click it again to **add one story** at a time up to the panel `maxStories`. Seed and auto-growth shells cannot be stacked, cleared, demolished, restored, or otherwise intervened on — nor can a player lot once it has left the held/new stage. A new claim starts at 1 story, held (stage new), and enters the same gradual, staggered vacating as everything else. Growth is add-only into an already unevenly decaying field — not repairing or erasing leftovers.

### Uneven vacating, not a synchronized ruin clock

Vacating spreads at **per-cell offsets and rates from visible spatial position** (rim vs core, soft west→east bias) so a viewer can sense uneven automation adoption through the town — not one global countdown and not a hidden hash. A Phase 1 timeline intro may scrub history from an intact held city toward a **mixed** end state (held / thinning / vacated / impacted stages present together). That end is never “every cell impacted at once,” and no cell is wiped during the sequence; shells persist. Phase 2 continues aging from wherever each lot landed.

### Presence flicker (settled for Weathering v3)

Window-lamp flicker is a **legible presence signal**, not atmosphere noise. It appears **only on cells tagged `inhabited`**. Which lots are inhabited is a **central-share rule** (closest lots to origin fill up to the panel fraction) — not a per-cell hash. Timing of the on/off cycle is a **stable per-cell period/phase** (slow, duty from the panel) so the lamp reads as presence, not noise — evaluated from clock time, not re-randomized every frame. Vacated shells do not flutter. No barrel / candle / ground fires. State changes are logged as process events (`flicker on` / `flicker off`) so the behavior is demonstrable as designed.

### Architecture from neighbor rules, not hand-authored monuments

Houses emerge from grid, height, and adjacency (walls, arches, stairs, roofs). They are not authored ruin set-pieces. The leftover shell is therefore a **procedural industrial remainder** — form that came from settlement rules, then outlived the care that would have kept it “new.” That resists ruin-as-composition: the abandoned thing was produced by the same system that still grows elsewhere.

**Massing decisions are legible (settled for Weathering v3):** story count, swatch, roof kind, tarps, failure bay, inhabited tags, and idle-growth picks must come from **observable inputs** (neighbor configuration, height, distance/density rings, panel shares) — not per-cell hash rolls or `Math.random`. Every visual difference between two shells should be explainable in one sentence using something a viewer can see. Process-log lines state the rule used.

**Seed layout vacancies (settled for Weathering v3):** Phase 1 does **not** fill every disk cell. Corridors are **rule-based but uneven**: the same rim + west/north spatial signals as vacate clocks set per-line period and phase (tighter near the core, looser at the rim, shifted by direction) — not a fixed every-Nth graph-paper lattice. A **max-block floor** then forces a corridor at the midpoint of any axis-aligned claimed run longer than 3, so bias tightening cannot leave fused pockets larger than roughly 3×3. Empty seed lots stay claimable in Phase 2 (add-only). Tarps must not hang past one lot (`cellSize`) so they cannot visually bridge a street. Process log records each vacancy reason (bias vs max-block floor).

Background scenery and player lots both sit in this economy of attention; new work should not invent a separate “ruination aesthetic” that ignores the per-cell rule logic.

---

## Precedents and research — open

Critical engagement with games, architecture, photography, theory, **and empirical / technical accounts of post-industrial vacancy** is required. **Do not fill this with vague “inspired by” language.** For each entry we add: what it does; what this project takes, transforms, or argues against.

**Impact sequencing** (when paint, rust, and partial collapse appear) is gated on research the author accepts — not on taste alone.

Candidates to discuss before locking (examples only, not yet canon):

- Games that stage post-industrial or abandoned space as exploration reward or atmosphere
- Architectural / urban writing on maintenance, ruination, and shrinking cities
- Photography of industrial leftover (and the spectacle problem)
- Theory of infrastructure, care, and what must be continually worked on to keep existing
- Technical / heritage case work on vacated industrial buildings (enclosure failure → water → material decay → partial structural loss; e.g. mill and granary evaluations; vacant-building assessment guidance)

**Ask before locking any precedent or research source into this document.**

---

## DECAY tab (settled for this greenfield tab)

New app mode **DECAY** (`react-app/src/decay/`) — **no shared settlement code with Weathering / v2 / v3**.

**Current slice:** noise heightfield (fixed **520×520** square, not endless) + an **editable road graph** clipped to that field. Tilted lattices generate oversized then cut at the square so there are no empty corners; edge roads terminate on boundary nodes so edge plots close. Sliders replace the graph from scratch.

**City morphology:** rule-based road tiers (main / collector / local by lattice stride + thickness), sidewalks, front/side/back setbacks + building line, corner radius at junctions, block size/shape with oversized splits, plot frontage/depth facing roads, corner-plot tags, optional back lanes, open plots picked by steepest/largest rule. Morphology slider changes rebuild plots and log to the process log without faking settlement stages.

**Building layer (SimCity stack):** plain instanced boxes on every non-open plot (steep included). Height / Size / Slope are editable grid fields (deterministic noise + paint, heat map). Footprint sits inside the building line and faces the road edge; stories from Height, fill from Size. Floor from corner/center terrain samples (lowest / average / highest); dark foundation down to terrain; optional terrace steps; continuous steep-shrink (no hard skip). Hover label via grid lookup, throttled — never blocks camera. No windows or Math.random yet.

**Materiality (texture leads; geometry late):** shared wear shader on instances (material id + wear as instance attrs). Materials: brick / concrete / plaster / corrugated metal / mixed (readable height or distance rule). Muted tone swatches. Surface layers (grime, rain streaks, rust, chalk, salt on brick, moss) are procedural from world/local position — **no bitmaps, no UVs**; wear never moves vertices. Wear scrub 0–3 or distance-from-center (edges first) as stand-in until real stages. Geometry: one missing panel (shaded void), base debris, one tarp — high wear only, capped, one side max. Broken windows listed N/A. Panel preview shows wear 0/1/2/3; process log records material / wear mode / layer toggles.

**Chrome (visual pass):** DECAY shell uses Space Mono, black / red / bone, and stage legend colors (new bone, settled amber, abandoned rust, reclaimed moss; amber inhabited dot). Screens: entry, Phase 1 timeline, Phase 2 claim shell, road graph editor.

**Phase 1 timeline (settled for DECAY):** intro clock 0–48s (Play / Pause / Rewind / scrub; Skip → Phase 2 at end). Each building has stage new → settled → abandoned → reclaimed from age vs Absence Clock thresholds (decay speed + stage ages, same shape as Weathering v3 defaults 8 / 20 / 40). Onset is rule-based — rim, steep, and small plots vacate earlier; core lasts longest; rank spreads delays so flips are staggered. Buildings tint by stage legend color (color only). Dock chart + legend show live stage counts; hover shows stage/age; process log `[stage]` lines record each flip with plot id, old→new, and onset rule. No Math.random.

**Phase 2 claim / reuse (settled for DECAY):** **adoption only** of existing abandoned shells — **no new geometry** (no annexes, stalls, scaffolding, signs, plants, moss, or tarps; no open-plot spawn buildings). **Claim mode** (top-bar toggle): click a shell with **wear ≥ 2** to claim it; each further click stacks the next use on the next free floor band (ground → middle → top, max 3); a click on a full stack unclaims. Adoption is **shader-only** on claimed bands: warm windows (`#FFD98A` / `#FFC36B` / `#FF9F45`), boards off, grime ~30%, paint mixed toward base; unused bands stay abandoned; ground doors on warehouses / factories / plants read open and warm-lit. Reuse by form: factory → maker space / artist studios / community workshop; warehouse → market hall / storage co-op / loft housing; heavy plant → salvage yard / solar and energy hub; tenement & walk-up → shared housing / community kitchen; row → family home / home repair; corner shop & main block → pop-up market / clinic / school room; civic → community center; rail yard → market / freight depot. Default use from centrality + road access + size. Tooltip e.g. `Warehouse: market hall (ground), loft housing (middle)`. **Claim by rule** claims abandoned shells nearest center and already-lit buildings first (adoption spreads outward), stacking 1–3 uses by form. Pack claim data in existing `aClaimBands` (attrs ≤ 12). Seed vacate profiles stay frozen. Drawn-building count must not change when claiming.

**Land use (settled for DECAY):** every morphology plot gets one of Industry / Commerce / Housing / Civic / Park / Farm / Yard by a fixed rule order with **quota caps** toward a realistic mix (Housing ~55–60% remainder; Industry ~10–12%; Commerce ~8–10%; Park = open share ~6–8%; Civic ~2–3%; Yard ~1–2%; Farm ~5–8%). Rules: open→Park; relative-flat outer→Farm; main outside core→Industry; main+junction near center→Commerce; main-spine corridor outside core→Yard; spaced collectors→Civic; else Housing. Flat = steep ≤ median. **View switch (default Normal):** Normal = Before / material colors on parts-kit buildings (no land or stage wash); Land use / Stage / Both = analysis tints (legend colors on 3D boxes + plot map). Legend colors stay for the legend, top-down plot map, and Land use view only. Park/Farm = ground only. Stats show count + share %.

**Housing forms (settled for DECAY, peak city):** quota mix of housing **plot shells** — **row ~60%**, **walk-up ~20%**, **tenement ~20%**. Tenement = nearest Industry; walk-up = denser lots near center + main roads; row = remainder. Forms: row (narrow street-edge units, gaps, back yard), walk-up (4–5 stories, sidewalk wall), tenement (deeper 4–5 story block). No Math.random. Stats show the split.

**Housing parts kit (settled, in progress):** houses are built from small colored parts (wall, gable/flat roof+cornice+parapet, chimney, stoop, door+transom, window+frame+sill+lintel, bay, porch roof, fence, back extension, water tank, stone base band, stair bulkhead, entrance canopy) merged into one mesh per archetype via `mergeGeometries`. **Before** palette (brick / light brick–plaster walk-up tones / amber glass / accent doors). **Row houses** and **walk-ups** use the kit. Tenement detail meshes and After palette still to wire.

**Industry forms (settled for DECAY, peak city):** rule-picked — **heavy plant** (few; largest flat farthest from housing; stacks, pipes, tank), **warehouse** (main-road preference; long shed, end windows only, loading docks), **factory** (remainder; low brick/concrete hall, saw-tooth roof, tall chimney, fenced loading yard), **rail yard** on Yard land-use along the reserved main spine (flat pad, parallel tracks, water tower). **Before** city palette (brick / concrete / metal — not brown-only wear swatches). Process log `[industry]` + Stats counts. No Math.random.

**Commerce forms (settled for DECAY, peak city, low-rise):** **corner shop** (corner plots; 1–2 stories; 45° corner entrance, shopfront panes, 0.3H base, awning, cream sign band, cornice) and **main-street block** (other commerce; 2–4 stories from Height field; 1.3H ground shopfronts when ≥2 floors, stone band, upper window grid with lintels, cornice; tan / red-brown brick). Awning + brick tone by plot position. Soft edge taper on the field (does not flatten noise). Department store / bank / office towers still to wire. No Math.random.

**Height field (settled for DECAY):** FastNoiseLite (Perlin / Simplex / Value / fBm / Ridged / Cellular) with typed seed, octaves, contrast, offset. **Two scales:** District (large, ~6–10 blocks) + Plot (small, ~1–2 plots), mix default 65% district; heat map Combined / District / Plot. **Center blend:** center rise (default 0.35), edge falloff (0.5), center size (rim width of raised core) — moves field 0–1 only. Paint on combined. Forms map field into their ranges (row 2–4, walk-up/tenement 4–6, commerce low-rise, industry, civic 2–4 — no civic tower). Hover: district / plot / field / stories. Log `[height]` lists both scales, mix, center/edge. Reset restores defaults.

Open items in *Still open* still apply (precedents, primary typology, strip-out, etc.).

---

## Design brief rules

1. **Read this file first** before any new feature, visual change, or system.
2. **Align to stance and method.** If the work only adds “decay look,” it is incomplete.
3. **Lead with decay-as-process on the shell**, then with relocating growth — not the reverse.
4. **No catastrophe framing** unless the author explicitly revises this stance.
5. **Never fully discard architecture.** Prefer real decaying-infrastructure logic (what stays legible, what fails) over dissolve-to-nothing or empty-lot endpoints.
6. **Sequence impact from research** on deindustrialization / post-vacancy neglect (provisional chain above). Do not invent collapse timing for mood.
7. **Ask.** This paper is unfinished by design. Prefer a short question to the author over inventing settled theory, precedents, or visual doctrine for open sections.
8. **Update this file** when a design conversation settles a new claim, so the brief stays the source of truth.

---

## Still open (ask; do not invent)

- How strongly to refuse ruins-as-spectacle in materials, framing, and camera
- Whether “who/what gets cared for” needs an explicit cast (which uses, which lots) beyond relocating attention
- How far maintenance-as-invisible-labor should be named in systems the player can see or act on
- Settled precedents and what we take / transform / refuse from each
- How background neighborhoods participate in the leftover-shell claim vs reading as distant mood
- Whether the mixed infrastructure reference later needs a **primary** type for clarity, or stays deliberately plural
- Concrete referent sites or images the author wants treated as working references (ask; do not invent a canon)
- How current “reclaimed” visuals (ground tint, sag) should change if they still read as erasure rather than impacted presence
- Whether any future system should count as **upkeep** that interrupts gradual vacating (v3 settles: player claims empty lots and may stack stories on their own held/new lots only)
- Which industries or building types that future leaves behind as shells
- Author-approved research canon for impact *process* (past vacancy physics as evidence; automation literature as driver)
- Whether strip-out / vandalism after vacancy belongs in the system or stays outside scope
- Whether player-built lots and background shells should share the same research-led mix of impact modes

---

## References

Drop sources here as they’re found — games, articles, photography, case studies, anything relevant. Nothing here is locked as a precedent for the project until explicitly confirmed.

- ![[detail_focus-4-main_1-1200x630.jpg]]
- ![[3500.jpeg]]
- ![[9206a17d606ec96a13353bfeead5dedf.jpg]]
- ![[95fe3643e9d2e8e534484560e3ff62bb.jpg]]

![[d1ca44801518678b1aa256672a419c79.jpg]]

![[598f9d4a9847ac373ec0245445a04a0b.jpg]]

![[refs-industrial-mix-board.jpg]]
(board: brick mills + rusted silo/stack + zigzag fire escape + alley corridors; also graffiti / containers / gantries — not yet locked as features)



---

## Working summary

Future deindustrialization — driven by robotics, ML, and smart manufacturing that need fewer workers per output — withdraws human use and upkeep **gradually**. Buildings empty over time as labor thins; they are not deleted in a single event. The leftover shell is evidence of extraction and discard under that taper. Architecture is never completely discarded: real decaying infrastructure (studied as process, not period costume) shows impact (paint wear, rust, occasional partial collapse — a mix), not deletion. Growth elsewhere is attention and automated capacity relocating. The system encodes this as per-cell absence of care, not disaster; as concurrent growth and decay, not a final ruin tableau; as rule-built architecture that outlasts the labor that would have maintained it.
