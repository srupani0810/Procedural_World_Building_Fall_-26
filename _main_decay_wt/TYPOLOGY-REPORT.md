# Typology-proc report

**Started from:** `art-style-2` @ `78952f3`  
**Branch:** `typology-proc`  
**Hard rules:** attrs ≤ 12 · no wall color jitter in geometry · no post-process · draw calls < 250 · FPS ≥ 60 · archetypes ≤ 120 · never force-push · never touch `submission-final`

## Summary

- **What worked:** Seeded `typologyGrammar.ts` (**114** discrete archetypes ≤ 120); form variants sample recipes from existing kits (2–4 options/slot); housing mix ~55/35/10 row/walkup/tenement with towers capped downtown; industry `preferIndustrialProps` for stack/tank bias; debounced live regen (old city stays until prebuild ready, cancel-on-new-change, archetype cache reuse); Typology lab 12 variants + recipe captions; `npm run build` passes; Skip to Phase 2 + Claim by rule work; decay stages progress at 0 / 24 / 48 s; vertex attrs stay at **12**; idle FPS **≥ 120**.
- **What was reverted:** none
- **What was skipped (safe choice):** Brand-new part meshes beyond existing kits — grammar selects among roofs/windows/trim/props already in `houseParts` / `commerceParts` / `industryParts` / `civicParts` instead of rewriting kits. Dedicated “Watch the timeline” 8-card walkthrough not re-timed in this wrap-up (Phase-2 skip path verified).
- **Archetype table:** Part 1 below — **total 114**
- **Regeneration times (warm caches, after hook fix):** Spacing 14 / 28 / 20 → **~9.3 / 9.1 / 14.8 s** prebuild (`last.ms`); Angle 40 / 5 / 25 → **~12.2 / 14.7 / 14.8 s**. **Misses &lt;3 s target.** Cause: full road-graph + morph + building seed rebuild on `spacing` / `angleDeg` (cache miss every distinct value); chunked prebuild still spends multi-second slices when swapping the city. RAF worst during those runs **~0.7–1.2 s** (also over **250 ms**). Same path for other generation sliders that change `decayCityGenKey` / morph key.
- **Performance:** Idle 3D ~**160** draw calls, **~996k** tris, **~121 FPS**; Illustration View ~**250** draws (at budget), **~1.12M** tris. Attrs **12**. 3D at dense angles earlier touched **~250–252** draws — borderline.
- **Final commit:** `671e18b` (substantive tip `d81f498`). **Push blocked:** no GitHub HTTPS credentials / SSH publickey (`git push origin typology-proc` failed). Branch is local only until credentials are available.

---

## Step log

| Step | Status | Commit | Notes |
| --- | --- | --- | --- |
| Setup: branch typology-proc | done | (branch) | from art-style-2 @ 78952f3 |
| Part 1: typologyGrammar.ts | done | `2ad1e14` | axes table below; budget 114 |
| Part 2: detail via grammar→kits | done | `8a32848` | selection among existing parts; no kit rewrite |
| Part 3: mix/layout | done | `8a32848` | housing 55/35/10; industry preferIndustrialProps |
| Part 4: regenerate on sliders | done | `94d8fcc` + Part 6 App fix | liveRegen debounce 250ms + ensureCityPrebuild; fixed `__decayPatchRoads` race |
| Part 5: Typology lab | done | `94d8fcc` | 12 variants + recipe labels |
| Part 6: checks + screenshots | done | `d81f498` | build OK; shots in `react-app/public/typology-proc/` |

## Part 1 — archetype axes (count = product)

| Form | Axes | Count | Budget |
| --- | --- | ---: | ---: |
| row | tone(3) × roof(2) × entry(2) | 12 | 12 |
| walkup | tone(3) × stories(2) × front(2) | 12 | 12 |
| tenement | tone(3) × stories(2) × roofProp(2) | 12 | 12 |
| cornerShop | tone(3) × floors(3) | 9 | 9 |
| mainBlock | tone(3) × floors(3) | 9 | 9 |
| downtownBlock | tone(3) × floors(3) | 9 | 9 |
| officeTower | tone(3) × crown(3) | 9 | 9 |
| factory | tone(3) × roof(2) × stack(2) | 12 | 12 |
| warehouse | tone(3) × massing(2) | 6 | 6 |
| heavyPlant | tone(3) × stacks(2) × tank(2) | 12 | 12 |
| railYard | tone(3) × prop(2) | 6 | 6 |
| civic | kind(6) | 6 | 6 |
| **Total** | | **114** | **114** |

Continuous variety (width/depth/height multipliers, small yaw) is per-instance scale only — never new geometry / attrs.

Constraints locked in grammar: sawtooth ∈ {factory, warehouse}; stacks ∈ {factory, heavyPlant}; portico/cupola/dome ∈ civic; waterTank ∈ tenement; etc.

## Part 4 — regeneration check detail

| Slider change | Prebuild ms | Worst slice ms (liveRegen) | Meets &lt;3s / &lt;250ms? |
| --- | ---: | ---: | --- |
| spacing → 14 | 9267 | 8290 | no |
| spacing → 28 | 9117 | 8350 | no |
| spacing → 20 | 14753 | 13426 | no |
| angleDeg → 40 | 12212 | 11033 | no |
| angleDeg → 5 | 14681 | 13291 | no |
| angleDeg → 25 | 14786 | 13472 | no |

**Why:** Graph lattice + morph land + seed buildings are rebuilt for each new spacing/angle; warm archetype meshes help but do not avoid the city-wide graph/morph cost. UI still non-frozen via time-sliced prebuild + keep-old-until-swap, but frame budget during swap exceeds 250 ms.

## Part 6 — checks

| Check | Result |
| --- | --- |
| `npm run build` | pass |
| Welcome: Skip to Phase 2 | pass (city loads, Phase 2 UI) |
| Claim by rule | pass (48 claimed / stacks recorded) |
| Decay 0 / 24 / 48 s | pass (stages + wear mean 0 → ~0.87 → ~2.10; reclaimed at 48 s) |
| Attrs | 12 |
| Idle FPS | ~121 |
| Draw calls idle 3D / Ill | ~160 / ~250 |
| Screenshots | `react-app/public/typology-proc/` — lab 12× housing/commerce/industry/civic; city 3D+Ill @ 0s/48s; seed7 3D+Ill @ 0s/48s; before/after spacing & angle |

## Screenshots index

- `lab-housing-12.png`, `lab-commerce-12.png`, `lab-industry-12.png`, `lab-civic-12.png`
- `city-3d-t00.png`, `city-3d-t48.png`, `city-ill-t00.png`, `city-ill-t48.png`
- `city-3d-t00-seed7.png`, `city-3d-t48-seed7.png`, `city-ill-t00-seed7.png`, `city-ill-t48-seed7.png`
- `city-before-spacing.png`, `city-after-spacing.png`, `city-after-angle.png`
