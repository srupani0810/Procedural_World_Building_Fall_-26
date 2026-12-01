/**
 * DECAY Debug panel — mounts only when Debug is on.
 * Compact, draggable, collapsible. Polls live store ~4 Hz.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { BuildingHoverInfo } from '../buildings.ts'
import type { JumpDebugInfo } from '../DecayFirstPerson.tsx'
import type { DecayViewTab } from '../params.ts'
import type { StageCounts, WearStats } from '../timeline.ts'
import type { ClaimStats } from '../reuse.ts'
import {
  DEBUG_TICK_MS,
  readDebugLive,
  type DebugLive,
  type RebuildEntry,
} from './debugRuntime.ts'

export type DebugPanelProps = {
  viewTab: DecayViewTab
  timelineT: number
  timelinePlaying: boolean
  stageCounts: StageCounts
  wearStats?: WearStats
  claimStats?: ClaimStats
  /** materiality.wear — global era / wear scrub. */
  era: number
  hover: BuildingHoverInfo | null
  typologyLabOpen?: boolean
  onOpenTypologyLab?: () => void
  onCloseTypologyLab?: () => void
}

function modeLabel(tab: DecayViewTab): string {
  if (tab === 'jump') return 'Jump in'
  if (tab === 'lab') return 'Lab'
  if (tab === '2d') return '2D'
  return 'orbit'
}

function fmtMs(ms: number): string {
  if (ms < 10) return `${ms.toFixed(2)}ms`
  return `${ms.toFixed(1)}ms`
}

function fmtTime(at: number): string {
  const s = at / 1000
  return `${s.toFixed(1)}s`
}

function collisionLabel(j: JumpDebugInfo): string {
  const want = Math.hypot(j.wantDx, j.wantDz)
  const got = Math.hypot(j.gotDx, j.gotDz)
  if (want < 1e-6) return 'idle'
  if (got < 1e-6) return 'blocked'
  if (got < want * 0.85) return 'slid'
  return 'clear'
}

function formLabel(h: BuildingHoverInfo): string {
  if (h.form) return h.form
  if (h.landUse) return h.landUse
  return '—'
}

function Section({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(true)
  return (
    <section className="decay-debug-section">
      <button
        type="button"
        className="decay-debug-section-head"
        onClick={() => setOpen((o) => !o)}
      >
        <span>{title}</span>
        <span aria-hidden>{open ? '−' : '+'}</span>
      </button>
      {open ? <div className="decay-debug-section-body">{children}</div> : null}
    </section>
  )
}

function Row({
  k,
  v,
  warn,
}: {
  k: string
  v: string | number
  warn?: boolean
}) {
  return (
    <div className={warn ? 'decay-debug-row is-warn' : 'decay-debug-row'}>
      <span>{k}</span>
      <span>{v}</span>
    </div>
  )
}

function RebuildList({ items }: { items: RebuildEntry[] }) {
  if (items.length === 0) {
    return <p className="decay-debug-empty">no rebuilds yet</p>
  }
  return (
    <ul className="decay-debug-rebuilds">
      {items.map((r, i) => (
        <li key={`${r.at}-${i}`}>
          <strong>{r.kind}</strong> {fmtMs(r.ms)}
          <span className="decay-debug-muted"> · {r.cause}</span>
          <span className="decay-debug-muted"> · t={fmtTime(r.at)}</span>
        </li>
      ))}
    </ul>
  )
}

export function DecayDebugPanel({
  viewTab,
  timelineT,
  timelinePlaying,
  stageCounts,
  wearStats,
  claimStats,
  era,
  hover,
  typologyLabOpen = false,
  onOpenTypologyLab,
  onCloseTypologyLab,
}: DebugPanelProps) {
  const [live, setLive] = useState<DebugLive>(() => readDebugLive())
  const [collapsed, setCollapsed] = useState(false)
  /** null = docked bottom-left above legend; set after user drags. */
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const drag = useRef<{ ox: number; oy: number; px: number; py: number } | null>(
    null,
  )

  useEffect(() => {
    if (typologyLabOpen) setCollapsed(true)
  }, [typologyLabOpen])

  useEffect(() => {
    const id = window.setInterval(() => {
      setLive(readDebugLive())
    }, DEBUG_TICK_MS)
    return () => window.clearInterval(id)
  }, [])

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button, input, a')) return
    const el = e.currentTarget.parentElement
    const r = el?.getBoundingClientRect()
    const px = pos?.x ?? r?.left ?? 12
    const py = pos?.y ?? r?.top ?? 120
    drag.current = {
      ox: e.clientX,
      oy: e.clientY,
      px,
      py,
    }
    ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    setPos({
      x: Math.max(0, d.px + (e.clientX - d.ox)),
      y: Math.max(0, d.py + (e.clientY - d.oy)),
    })
  }
  const onPointerUp = () => {
    drag.current = null
  }

  const perf = live.perf
  const jump = live.jump
  const forms = live.forms

  const docked = pos == null
  return (
    <div
      className={
        collapsed
          ? `decay-debug-panel is-collapsed${docked ? ' is-docked' : ''}`
          : `decay-debug-panel${docked ? ' is-docked' : ''}`
      }
      style={
        docked
          ? undefined
          : { left: pos.x, top: pos.y, bottom: 'auto', right: 'auto' }
      }
      role="complementary"
      aria-label="Debug"
    >
      <header
        className="decay-debug-head"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        <span className="decay-debug-title">Debug</span>
        <button
          type="button"
          className="decay-debug-collapse"
          onClick={() => setCollapsed((c) => !c)}
          aria-expanded={!collapsed}
        >
          {collapsed ? 'Expand' : 'Collapse'}
        </button>
      </header>

      {!collapsed ? (
        <div className="decay-debug-body">
          <Section title="Plot cutter">
            <Row k="Active" v={live.plotCutter?.cutter ?? '—'} />
            <Row k="Plots" v={live.plotCutter?.plots ?? '—'} />
            <Row k="Buildings" v={live.plotCutter?.buildings ?? '—'} />
            <Row k="Corners" v={live.plotCutter?.corners ?? '—'} />
            <Row k="Failed plots" v={live.plotCutter?.failedPlots ?? '—'} />
          </Section>

          <Section title="Street districts">
            <Row
              k="Seed / D·W·B"
              v={
                live.streetVariation
                  ? `${live.streetVariation.seed} · ${live.streetVariation.districtsStrength.toFixed(2)}/${live.streetVariation.warp.toFixed(2)}/${live.streetVariation.breaks.toFixed(2)}`
                  : '—'
              }
            />
            {(live.streetVariation?.districts ?? []).map((d) => (
              <Row
                key={d.id}
                k={`d${d.id}`}
                v={`×${d.spacingFactor.toFixed(2)} · Δ${d.angleOffsetDeg >= 0 ? '+' : ''}${d.angleOffsetDeg.toFixed(1)}°`}
              />
            ))}
            {!live.streetVariation?.districts.length ? <Row k="Districts" v="—" /> : null}
          </Section>

          <Section title="City fields">
            {live.cityFields ? (
              <>
                <Row k="Seed / plots" v={`${live.cityFields.seed} · ${live.cityFields.plotCount}`} />
                <Row
                  k="In range [0,1]"
                  v={live.cityFields.inRange ? 'yes' : 'NO'}
                />
                {(
                  [
                    ['Centrality', live.cityFields.centrality],
                    ['Road access', live.cityFields.roadAccess],
                    ['Flatness', live.cityFields.flatness],
                    ['District noise', live.cityFields.districtNoise],
                  ] as const
                ).map(([label, s]) => (
                  <Row
                    key={label}
                    k={label}
                    v={`${s.min.toFixed(3)} / ${s.mean.toFixed(3)} / ${s.max.toFixed(3)}`}
                  />
                ))}
                <p className="decay-debug-sub">min · mean · max</p>
              </>
            ) : (
              <Row k="Fields" v="—" />
            )}
          </Section>

          <Section title="Performance">
            <Row k="FPS" v={perf ? perf.fps.toFixed(0) : '—'} />
            <Row
              k="Frame avg / worst"
              v={
                perf
                  ? `${perf.frameAvgMs.toFixed(2)} / ${perf.frameWorstMs.toFixed(2)} ms`
                  : '—'
              }
            />
            <Row k="Draw calls" v={perf ? perf.drawCalls : '—'} />
            <Row k="Triangles" v={perf ? perf.triangles.toLocaleString() : '—'} />
            <Row
              k="Geometries / textures"
              v={perf ? `${perf.geometries} / ${perf.textures}` : '—'}
            />
            <Row
              k="Drawn buildings"
              v={
                perf
                  ? `${perf.visibleInstances.toLocaleString()} · ${perf.visibleMeshes} layers`
                  : '—'
              }
            />
            <Row
              k="LOD near / mid / far"
              v={
                perf
                  ? `${perf.lodNear} / ${perf.lodMid} / ${perf.lodFar}`
                  : '—'
              }
            />
            <Row
              k="Attrs max"
              v={perf ? perf.maxAttrs : '—'}
              warn={!!perf && perf.maxAttrs > 12}
            />
            {perf?.attrLines?.map((line) => (
              <Row
                key={line.label}
                k={`· ${line.label.slice(0, 28)}`}
                v={line.count}
                warn={line.count > 12}
              />
            ))}
            {perf && perf.maxAttrs > 12 ? (
              <p className="decay-debug-warn">Attribute total above 12 — risk of missing draws</p>
            ) : null}
            <p className="decay-debug-sub">Instances by form (data)</p>
            <Row k="row" v={forms.row} />
            <Row k="walk-up" v={forms.walkup} />
            <Row k="tenement" v={forms.tenement} />
            <Row k="factory" v={forms.factory} />
            <Row k="warehouse" v={forms.warehouse} />
            <Row k="heavy" v={forms.heavy} />
            <Row k="rail" v={forms.rail} />
            <Row k="corner shop" v={forms.cornerShop} />
            <Row k="main block" v={forms.mainBlock} />
            <Row k="civic" v={forms.civic} />
          </Section>

          <Section title="Typology lab">
            <p className="decay-debug-sub">
              12 forms × 6 seeded near-LOD variants · New palette · flat ground
            </p>
            <Row k="Status" v={typologyLabOpen ? 'open' : 'closed'} />
            {typologyLabOpen ? (
              <button
                type="button"
                className="decay-debug-collapse"
                style={{ width: '100%', marginTop: 6 }}
                onClick={() => onCloseTypologyLab?.()}
              >
                Close Typology lab
              </button>
            ) : (
              <button
                type="button"
                className="decay-debug-collapse"
                style={{ width: '100%', marginTop: 6 }}
                onClick={() => onOpenTypologyLab?.()}
                data-testid="open-typology-lab"
              >
                Open Typology lab
              </button>
            )}
          </Section>

          <Section title="Mode and input">
            <Row k="Mode" v={modeLabel(viewTab)} />
            <Row
              k="Keys"
              v={live.keysDown.length ? live.keysDown.join('+') : '(none)'}
            />
            <Row
              k="Camera"
              v={
                perf
                  ? `${perf.camPos[0].toFixed(1)}, ${perf.camPos[1].toFixed(1)}, ${perf.camPos[2].toFixed(1)}`
                  : '—'
              }
            />
            <Row
              k="Look"
              v={
                perf
                  ? `${perf.camDir[0].toFixed(2)}, ${perf.camDir[1].toFixed(2)}, ${perf.camDir[2].toFixed(2)}`
                  : '—'
              }
            />
            <Row
              k="OrbitControls"
              v={
                perf?.orbitEnabled == null
                  ? '—'
                  : perf.orbitEnabled
                    ? 'on'
                    : 'off'
              }
            />
          </Section>

          <Section title="Jump in">
            {jump ? (
              <>
                <Row k="Player xz" v={`${jump.x.toFixed(2)}, ${jump.z.toFixed(2)}`} />
                <Row k="Walkable" v={jump.walkable ? 'yes' : 'no'} />
                <Row k="Move" v={`${jump.moveX}, ${jump.moveZ}`} />
                <Row
                  k="Want Δ"
                  v={`${jump.wantDx.toFixed(3)}, ${jump.wantDz.toFixed(3)}`}
                />
                <Row
                  k="Got Δ"
                  v={`${jump.gotDx.toFixed(3)}, ${jump.gotDz.toFixed(3)}`}
                />
                <Row k="Collision" v={collisionLabel(jump)} />
                <Row k="Keys (jump)" v={jump.keys} />
              </>
            ) : (
              <p className="decay-debug-empty">not in Jump in</p>
            )}
            <Row
              k="Walk map"
              v={
                live.walkMap
                  ? `${live.walkMap.n}×${live.walkMap.n} (${live.walkMap.cells} cells) · ${fmtMs(live.walkMap.buildMs)}`
                  : '—'
              }
            />
          </Section>

          <Section title="Clocks">
            <Row
              k="Timeline"
              v={`${timelineT.toFixed(2)}s · ${timelinePlaying ? 'playing' : 'paused'}`}
            />
            <Row k="new" v={stageCounts.new} />
            <Row k="settled" v={stageCounts.settled} />
            <Row k="abandoned" v={stageCounts.abandoned} />
            <Row k="reclaimed" v={stageCounts.reclaimed} />
            <Row k="Era (wear)" v={era.toFixed(2)} />
          </Section>

          <Section title="Wear">
            {wearStats ? (
              <>
                <Row
                  k="mean / min / max"
                  v={`${wearStats.mean.toFixed(2)} / ${wearStats.min.toFixed(2)} / ${wearStats.max.toFixed(2)}`}
                />
                <Row k="boarded (≥2.5)" v={wearStats.boarded} />
                <Row k="roof/debris (≥3)" v={wearStats.roofGone} />
                <Row k="reoccupied" v={wearStats.reoccupied} />
              </>
            ) : (
              <Row k="Wear" v="—" />
            )}
          </Section>

          <Section title="Claims">
            {claimStats ? (
              <>
                <Row k="claimed buildings" v={claimStats.claimed} />
                <Row k="uses total" v={claimStats.stacks} />
                <Row
                  k="uses / band"
                  v={`G ${claimStats.byBand.ground} · M ${claimStats.byBand.middle} · T ${claimStats.byBand.top}`}
                />
                <Row
                  k="stacks"
                  v={`1×${claimStats.with1} · 2×${claimStats.with2} · 3×${claimStats.with3}`}
                />
                <Row
                  k="abandoned unclaimed"
                  v={claimStats.abandonedUnclaimed}
                />
              </>
            ) : (
              <Row k="Claims" v="—" />
            )}
          </Section>

          <Section title="Under the cursor">
            {hover ? (
              <>
                <Row k="Plot" v={`p${hover.plotId}`} />
                <Row k="Land use" v={hover.landUse ?? '—'} />
                <Row k="Form" v={formLabel(hover)} />
                <Row k="Stories" v={hover.stories} />
                <Row
                  k="District"
                  v={(hover.districtField ?? 0).toFixed(3)}
                />
                <Row k="Plot field" v={(hover.plotField ?? 0).toFixed(3)} />
                <Row k="Final" v={hover.heightField.toFixed(3)} />
                <Row k="Stage" v={hover.stage ?? '—'} />
                <Row k="Reuse" v={hover.reuseLabel ?? '—'} />
                <Row
                  k="Rule"
                  v={hover.stageRule ?? hover.landUseRule ?? '—'}
                />
              </>
            ) : (
              <p className="decay-debug-empty">nothing under cursor</p>
            )}
          </Section>

          <Section title="Rebuilds">
            <RebuildList items={live.rebuilds} />
          </Section>
        </div>
      ) : null}
    </div>
  )
}
