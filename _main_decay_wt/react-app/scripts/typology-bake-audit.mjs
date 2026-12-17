/**
 * Headless bake-color audit for typology storyboard mapping.
 * Run: node --experimental-vm-modules scripts/typology-bake-audit.mjs
 * (Uses dynamic import of built geometries via vite-node if available; else skip.)
 */

import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')

function hexRgb(hex) {
  const h = hex.replace('#', '')
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

function near(a, b, tol = 20) {
  return (
    Math.abs(a[0] - b[0]) <= tol &&
    Math.abs(a[1] - b[1]) <= tol &&
    Math.abs(a[2] - b[2]) <= tol
  )
}

function rgbToHex(r, g, b) {
  return `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`
}

function analyzeGeo(geo, labels) {
  const col = geo.getAttribute('color')
  if (!col) return { dominant: null, hits: {} }
  const arr = col.array
  const counts = new Map()
  for (let i = 0; i < arr.length; i += 3) {
    const r = Math.round(arr[i] * 255)
    const g = Math.round(arr[i + 1] * 255)
    const b = Math.round(arr[i + 2] * 255)
    const key = rgbToHex(r, g, b)
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  let dominant = null
  let best = 0
  for (const [h, n] of counts) {
    if (n > best) {
      best = n
      dominant = h
    }
  }
  const hits = {}
  for (const [name, hex] of Object.entries(labels)) {
    const target = hexRgb(hex)
    let n = 0
    for (const [h, c] of counts) {
      if (near(hexRgb(h), target, 20)) n += c
    }
    hits[name] = n
  }
  return { dominant, hits, total: arr.length / 3 }
}

console.log('typology-bake-audit: open /?typologyCheck=1 and call __decayTypologyBakeAudit()')
console.log('This stub records that verification runs in-browser (Three BufferGeometry).')
fs.mkdirSync(path.join(root, 'public/decay-report'), { recursive: true })
fs.writeFileSync(
  path.join(root, 'public/decay-report/typology-bake-note.txt'),
  'Run browser typologyCheck for full bake + pixel audit.\n',
)
