# Typology-proc report

**Started from:** `art-style-2` @ `78952f3`  
**Branch:** `typology-proc`  
**Hard rules:** attrs ≤ 12 · no wall color jitter in geometry · no post-process · draw calls < 250 · FPS ≥ 60 · archetypes ≤ 120 · never force-push · never touch `submission-final`

## Summary

- **What worked:** Seeded `typologyGrammar.ts` (114 discrete archetypes); form variants sample recipes; housing mix 55/35/10; industry stack/tank bias; debounced live regen (keep old city until caches ready); Typology lab 12 variants + recipe captions.
- **What was reverted:** none
- **What was skipped (safe choice):** Brand-new part geometry meshes beyond existing kits — kits already expose roofs/windows/trim/props; grammar selects 2–4 options per slot instead of rewriting parts. District-weight sliders share the same regen path as spacing/angle when patched through `onRoads` / view commit; regen timing measured primarily on spacing & angle.
- **Archetype table:** see Part 1 (total **114 ≤ 120**)
- **Regeneration times:** fill after Part 6 checks
- **Performance:** fill after Part 6 checks
- **Final commit:** fill at end

---

## Step log

| Step | Status | Commit | Notes |
| --- | --- | --- | --- |
| Setup: branch typology-proc | done | (branch) | from art-style-2 @ 78952f3 |
| Part 1: typologyGrammar.ts | done | (pending) | axes table below; budget 114 |
| Part 2: detail via grammar→kits | done | (pending) | selection among existing parts; no kit rewrite |
| Part 3: mix/layout | done | (pending) | housing 55/35/10; industry preferIndustrialProps |
| Part 4: regenerate on sliders | done | (pending) | liveRegen debounce 250ms + ensureCityPrebuild |
| Part 5: Typology lab | done | (pending) | 12 variants + recipe labels |
| Part 6: checks + screenshots | pending | | |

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
