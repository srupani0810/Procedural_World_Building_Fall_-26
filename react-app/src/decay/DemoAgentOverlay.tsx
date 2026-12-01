/**
 * Demo Agent DOM overlay — cursor, lot highlight, action chip, ticker.
 * pointer-events: none except the Show-cursor toggle. Demo-only.
 */

import { useEffect, useRef, useState } from 'react'
import { Vector3 } from 'three'
import type { Camera } from 'three'
import type { AgentVisualKind } from './demoAgent.ts'
import './DemoAgentOverlay.css'

export type AgentOverlayTarget = {
  kind: AgentVisualKind
  plotId: number
  x: number
  z: number
  ring: { x: number; z: number }[]
  district: number
  field: number
  /** Short action line under the lot chip. */
  actionLabel: string
  /** Lot status chip body. */
  lotLabel: string
  t0: number
}

export type AgentTickerLine = {
  id: number
  tSec: number
  text: string
}

export type DemoAgentOverlayProps = {
  active: boolean
  target: AgentOverlayTarget | null
  /** 0..1 while cursor eases; 1 = at target. */
  cursorProgress: number
  clicking: boolean
  ticker: AgentTickerLine[]
  showCursor: boolean
  onShowCursor: (on: boolean) => void
  paused: boolean
  claimStats?: { claimed: number; stacks: number; open: number }
}

const _v = new Vector3()

function projectWorld(
  camera: Camera,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
): { x: number; y: number; ok: boolean } {
  _v.set(x, y, z)
  _v.project(camera)
  if (!Number.isFinite(_v.x) || !Number.isFinite(_v.y)) {
    return { x: width * 0.5, y: height * 0.5, ok: false }
  }
  return {
    x: (_v.x * 0.5 + 0.5) * width,
    y: (-_v.y * 0.5 + 0.5) * height,
    ok: Math.abs(_v.z) <= 1.05,
  }
}

function easeInOut(t: number): number {
  const u = Math.min(1, Math.max(0, t))
  return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2
}

function outlineColor(kind: AgentVisualKind): string {
  if (kind === 'adopt') return '#E8A84A'
  if (kind === 'add') return '#E8D9B8'
  return '#E23B2F'
}

export function DemoAgentOverlay({
  active,
  target,
  cursorProgress,
  clicking,
  ticker,
  showCursor,
  onShowCursor,
  paused,
  claimStats,
}: DemoAgentOverlayProps) {
  const [pts, setPts] = useState<{ x: number; y: number }[]>([])
  const [cent, setCent] = useState({ x: 0, y: 0 })
  const [cursor, setCursor] = useState({ x: 80, y: 120 })
  const fromRef = useRef({ x: 80, y: 120 })
  const toRef = useRef({ x: 80, y: 120 })
  const prevTargetId = useRef<number | null>(null)
  const prevStats = useRef(claimStats)
  const [bump, setBump] = useState<'claimed' | 'stacks' | 'open' | null>(null)

  useEffect(() => {
    if (!claimStats || !prevStats.current) {
      prevStats.current = claimStats
      return
    }
    const p = prevStats.current
    if (claimStats.claimed > p.claimed) setBump('claimed')
    else if (claimStats.stacks > p.stacks) setBump('stacks')
    else if (claimStats.open !== p.open) setBump('open')
    prevStats.current = claimStats
    const t = window.setTimeout(() => setBump(null), 480)
    return () => window.clearTimeout(t)
  }, [claimStats])

  useEffect(() => {
    if (!active || !target) return
    if (prevTargetId.current !== target.plotId) {
      fromRef.current = { ...cursor }
      prevTargetId.current = target.plotId
    }
  }, [active, target, cursor])

  useEffect(() => {
    if (!active) return
    let raf = 0
    const tick = () => {
      const view = (
        window as unknown as {
          __decayView?: { camera?: Camera; gl?: { domElement: HTMLCanvasElement } }
        }
      ).__decayView
      const cam = view?.camera
      const canvas = view?.gl?.domElement
      const w = canvas?.clientWidth || window.innerWidth
      const h = canvas?.clientHeight || window.innerHeight
      if (cam && target) {
        const rect = canvas?.getBoundingClientRect()
        const ox = rect?.left ?? 0
        const oy = rect?.top ?? 0
        const ring = target.ring.length ? target.ring : [{ x: target.x, z: target.z }]
        const projected = ring.map((q) => {
          const p = projectWorld(cam, q.x, 0.15, q.z, w, h)
          return { x: p.x + ox, y: p.y + oy }
        })
        setPts(projected)
        const c = projectWorld(cam, target.x, 1.2, target.z, w, h)
        const cx = c.x + ox
        const cy = c.y + oy
        setCent({ x: cx, y: cy })
        toRef.current = { x: cx, y: cy }
        const e = easeInOut(cursorProgress)
        setCursor({
          x: fromRef.current.x + (toRef.current.x - fromRef.current.x) * e,
          y: fromRef.current.y + (toRef.current.y - fromRef.current.y) * e,
        })
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [active, target, cursorProgress])

  if (!active) return null

  const poly =
    pts.length >= 3
      ? pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
      : ''
  const stroke = target ? outlineColor(target.kind) : '#E23B2F'

  return (
    <div className="demo-agent-overlay" aria-hidden>
      <svg className="demo-agent-svg" width="100%" height="100%">
        {poly ? (
          <polygon
            className="demo-agent-lot"
            points={poly}
            fill="none"
            stroke={stroke}
            strokeWidth={3}
            style={{ filter: `drop-shadow(0 0 6px ${stroke})` }}
          />
        ) : null}
      </svg>

      {target ? (
        <div
          className="demo-agent-chip"
          style={{ left: cent.x + 14, top: cent.y - 28 }}
        >
          <div className="demo-agent-chip-lot">{target.lotLabel}</div>
          <div
            className={`demo-agent-chip-action is-${target.kind}`}
            style={{ borderColor: stroke, color: stroke }}
          >
            {target.actionLabel}
          </div>
        </div>
      ) : null}

      {showCursor ? (
        <div
          className={`demo-agent-cursor${clicking ? ' is-click' : ''}`}
          style={{ left: cursor.x, top: cursor.y }}
        >
          <span className="demo-agent-cursor-ring" />
          <span className="demo-agent-cursor-ptr" />
          <span className="demo-agent-cursor-tag">AGENT</span>
        </div>
      ) : null}

      <div className="demo-agent-ticker">
        {ticker.slice(-3).map((line) => (
          <div key={line.id} className="demo-agent-ticker-line">
            <span className="demo-agent-ticker-t">{line.tSec.toFixed(1)}s</span>
            {line.text}
          </div>
        ))}
        {paused ? (
          <div className="demo-agent-paused">PAUSED · Space to resume</div>
        ) : null}
      </div>

      {claimStats ? (
        <div className="demo-agent-counters" aria-live="polite">
          <span className={bump === 'claimed' ? 'is-bump' : undefined}>
            claimed {claimStats.claimed}
          </span>
          <span className={bump === 'stacks' ? 'is-bump' : undefined}>
            uses {claimStats.stacks}
          </span>
          <span className={bump === 'open' ? 'is-bump' : undefined}>
            open {claimStats.open}
          </span>
        </div>
      ) : null}

      <label className="demo-agent-toggle">
        <input
          type="checkbox"
          checked={showCursor}
          onChange={(e) => onShowCursor(e.target.checked)}
        />
        Show agent cursor
      </label>
    </div>
  )
}
