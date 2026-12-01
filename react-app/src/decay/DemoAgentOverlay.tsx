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
  const moving = !!target && cursorProgress < 0.995
  const idle = !!target && !moving && !clicking
  const cursorClass = [
    'demo-agent-cursor',
    clicking ? 'is-click' : '',
    moving ? 'is-moving' : '',
    idle ? 'is-idle' : '',
    target ? `is-${target.kind}` : 'is-claim',
  ]
    .filter(Boolean)
    .join(' ')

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
          style={{ left: cent.x + 36, top: cent.y - 52 }}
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
          className={cursorClass}
          style={{ left: cursor.x, top: cursor.y, ['--pulse' as string]: stroke }}
        >
          <span className="demo-agent-cursor-ring" aria-hidden />
          <svg
            className="demo-agent-manicule"
            width="56"
            height="40"
            viewBox="0 0 56 40"
            overflow="visible"
            aria-hidden
          >
            {/* Original manicule — editorial printer's fist; hotspot ≈ (6,4). */}
            <g
              filter="drop-shadow(2px 3px 0 rgba(10,10,10,0.35))"
              stroke="#1F1B1A"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              fill="#F2E8D5"
            >
              {/* Index finger (tip near 6,4) */}
              <path d="M6.2 4.2 C8.5 2.8 12.5 3.6 14.2 6.8 L18.5 16.2 C19.2 17.6 18.4 19.1 16.9 19.5 L13.2 20.6 C11.8 21 10.4 20.2 9.9 18.8 L6.5 9.2 C5.8 7.2 5.2 5.2 6.2 4.2 Z" />
              {/* Middle knuckle curl */}
              <path d="M16.8 19.8 C18.6 20.2 21.2 22.4 21.8 25.2 C22.2 27.1 20.9 28.6 19.1 28.4 L15.4 27.8 C13.8 27.5 12.9 25.8 13.4 24.2 L15.2 20.4 C15.5 19.8 16.2 19.7 16.8 19.8 Z" />
              {/* Ring curl */}
              <path d="M20.6 26.8 C22.4 27.6 24.2 30.1 24.1 32.4 C24 34.2 22.4 35.2 20.8 34.7 L17.6 33.6 C16.1 33.1 15.4 31.4 16.1 30 L18.2 26.9 C18.7 26.3 19.7 26.4 20.6 26.8 Z" />
              {/* Pinky curl */}
              <path d="M23.4 32.8 C24.8 33.6 25.9 35.6 25.6 37.2 C25.3 38.6 23.9 39.2 22.6 38.7 L20.2 37.7 C19 37.2 18.6 35.8 19.3 34.7 L21.1 32.4 C21.5 31.9 22.5 32.2 23.4 32.8 Z" />
              {/* Thumb over fingers */}
              <path d="M18.8 17.6 C22.2 15.8 27.4 16.6 29.6 19.8 C31.4 22.4 30.2 25.6 27.4 26.6 L22.8 28.2 C20.8 28.9 18.8 27.4 19.1 25.3 L19.8 20.6 C20 19.2 19.4 18.2 18.8 17.6 Z" />
              {/* Palm / wrist into cuff */}
              <path d="M13.6 20.2 C15.8 24.8 18.6 28.6 22.4 31.2 L28.8 30.4 C32.6 29.8 36.2 27.2 38.4 23.6 L41.2 19.2 C42.2 17.6 44.2 17.2 45.6 18.4 L49.2 21.2 C50.8 22.4 50.6 24.8 48.9 25.8 L42.4 29.4 C37.8 32 32.6 34.2 27.2 35.2 L20.4 36.4 C17.2 36.9 14.4 34.6 14.1 31.4 L13.2 23.2 C13 21.6 13.1 20.6 13.6 20.2 Z" />
              {/* Ruffled cuff */}
              <path d="M38.8 18.6 C41.6 16.2 46.8 15.8 50.2 18.4 C52.4 20.2 53.2 23.4 51.6 25.6 C49.8 28 45.8 28.8 42.6 27.2 C40.2 26 38.4 23.4 38.2 20.8 C38.1 19.9 38.3 19.2 38.8 18.6 Z" />
            </g>
            {/* Engraving hatch on knuckles + cuff */}
            <g stroke="#CDC0A0" strokeWidth="1.15" strokeLinecap="round" fill="none">
              <path d="M10.2 10.4 L12.6 9.2" />
              <path d="M11.4 13.6 L13.8 12.2" />
              <path d="M17.6 22.8 L20.1 21.6" />
              <path d="M42.2 21.2 L45.4 20.1" />
              <path d="M43.6 23.8 L46.6 22.6" />
            </g>
            {/* Thin red cuff band */}
            <path
              d="M40.2 20.8 C42.8 19.4 46.6 19.6 48.8 21.4"
              stroke="#D8321F"
              strokeWidth="1.8"
              strokeLinecap="round"
              fill="none"
            />
          </svg>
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
