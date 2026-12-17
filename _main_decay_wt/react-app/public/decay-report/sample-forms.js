/* eslint-disable */
;(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const targets = {
    row: { lit: [143, 48, 40], sh: [90, 31, 28] },
    walkup: { lit: [160, 74, 50], sh: [107, 42, 30] },
    tenement: { lit: [110, 42, 36], sh: [74, 26, 26] },
    cornerShop: { lit: [224, 187, 132], sh: [154, 112, 64] },
    mainBlock: { lit: [201, 160, 106], sh: [143, 94, 62] },
    downtownBlock: { lit: [111, 98, 150], sh: [58, 47, 110] },
    officeTower: { lit: [111, 98, 150], sh: [58, 47, 110] },
    factory: { lit: [115, 53, 36], sh: [78, 30, 28] },
    warehouse: { lit: [140, 127, 168], sh: [74, 63, 110] },
    heavyPlant: { lit: [107, 58, 44], sh: [74, 36, 24] },
    railYard: { lit: [140, 106, 126], sh: [79, 48, 80] },
    civic: { lit: [217, 185, 138], sh: [143, 94, 62] },
  }
  const FORM_TONES = {
    row: ['#8F3028', '#A04A32', '#7A2A30'],
    walkup: ['#A04A32', '#8F3028', '#B5532A'],
    tenement: ['#6E2A24', '#8F3028', '#5A1F1C'],
    cornerShop: ['#E0BB84', '#D9B98A', '#C9A06A'],
    mainBlock: ['#C9A06A', '#D9B98A', '#B08A5A'],
    downtownBlock: ['#6F6296', '#8C7FA8', '#5A4F82'],
    officeTower: ['#6F6296', '#8C7FA8', '#5A4F82'],
    factory: ['#733524', '#6B3A2C', '#8A3A1E'],
    warehouse: ['#8C7FA8', '#6F6296', '#9A8EC0'],
    heavyPlant: ['#6B3A2C', '#733524', '#8A3A1E'],
    railYard: ['#8C6A7E', '#9A7A8E', '#6B4A5E'],
    civic: ['#D9B98A', '#E0BB84', '#C9A06A'],
  }
  function hash01(seed) {
    let s = seed | 0
    s = Math.imul(s ^ (s >>> 16), 0x45d9f3b)
    s = Math.imul(s ^ (s >>> 16), 0x45d9f3b)
    s = s ^ (s >>> 16)
    return ((s >>> 0) % 10000) / 10000
  }
  function pickTone(seed) {
    const bucket = Math.floor(hash01(seed * 17 + 91) * 10)
    if (bucket < 4) return 0
    if (bucket < 7) return 1
    return 2
  }
  function jitterHex(hex, seed, amt = 0.06) {
    const h = hex.replace('#', '')
    const r = parseInt(h.slice(0, 2), 16) / 255
    const g = parseInt(h.slice(2, 4), 16) / 255
    const b = parseInt(h.slice(4, 6), 16) / 255
    const f = 1 + (hash01(seed * 31 + 7) * 2 - 1) * amt
    const to = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')
    return ('#' + to(r * f) + to(g * f) + to(b * f)).toUpperCase()
  }
  function seedFor(form, plotId, stories) {
    // Match form files: most use seed+3; row uses toneSeed from plot
    if (form === 'row') return plotId * 17
    return plotId * 19 + 3
  }

  const style = document.getElementById('claim-shot-hide') || document.createElement('style')
  style.id = 'claim-shot-hide'
  style.textContent =
    '.decay-debug,.decay-log,.process-log,.decay-dock,aside,header,nav{opacity:0!important;pointer-events:none!important;}'
  document.head.appendChild(style)

  window.__decayClearShellClaims?.()
  window.__decaySetTimelineT(0)
  await sleep(900)

  const v = window.__decayView
  const gl = v.gl.getContext()
  const canvas = v.gl.domElement
  const w = canvas.width, h = canvas.height

  const plotPos = new Map()
  for (const p of window.__decayCityFields?.list || []) {
    plotPos.set(p.plotId, { x: p.cx, z: p.cz })
  }
  const inv = window.__decayBuildingInventory?.items || []
  const byForm = {}
  for (const b of inv) {
    if (!byForm[b.form]) byForm[b.form] = []
    byForm[b.form].push(b)
  }

  const brickForms = new Set(['row', 'walkup', 'tenement', 'factory', 'heavyPlant'])
  let brickN = 0
  const shares = {}
  for (const [form, list] of Object.entries(byForm)) {
    const hexCount = {}
    const counts = [0, 0, 0]
    for (const b of list) {
      const s = seedFor(form, b.plotId, b.stories)
      const ti = pickTone(s)
      counts[ti]++
      const tones = FORM_TONES[form] || FORM_TONES.row
      const hex = jitterHex(tones[ti], s + ti * 13)
      // also count base tone without jitter for share of intended hex family
      const base = tones[ti]
      hexCount[base] = (hexCount[base] || 0) + 1
      if (brickForms.has(form)) brickN++
    }
    const n = list.length || 1
    const hexes = Object.entries(hexCount)
      .map(([h, c]) => ({ h, pct: Math.round((c / n) * 1000) / 10, c }))
      .sort((a, b) => b.c - a.c)
    shares[form] = {
      n: list.length,
      tonePct: counts.map((c) => Math.round((c / n) * 1000) / 10),
      maxTonePct: Math.round(Math.max(...counts.map((c) => (c / n) * 100)) * 10) / 10,
      maxHexPct: hexes[0] ? hexes[0].pct : 0,
      topHexes: hexes.slice(0, 3),
    }
  }

  function setCam(cam, look) {
    v.camera.position.set(...cam)
    v.camera.lookAt(...look)
    if (v.controls) {
      v.controls.target.set(...look)
      v.controls.update()
    }
  }
  function readBuf() {
    v.gl.render(v.scene, v.camera)
    const buf = new Uint8Array(w * h * 4)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf)
    return buf
  }
  function at(buf, x, y) {
    const gy = h - 1 - y
    const o = (gy * w + x) * 4
    return [buf[o], buf[o + 1], buf[o + 2]]
  }
  function nearest(buf, t, pred) {
    let best = null, bestD = 1e9
    for (let y = Math.floor(h * 0.08); y < Math.floor(h * 0.92); y += 2)
      for (let x = Math.floor(w * 0.08); x < Math.floor(w * 0.92); x += 2) {
        const [r, g, b] = at(buf, x, y)
        if (pred && !pred(r, g, b)) continue
        const d = Math.abs(r - t[0]) + Math.abs(g - t[1]) + Math.abs(b - t[2])
        if (d < bestD) { bestD = d; best = { r, g, b, x, y } }
      }
    if (!best) return null
    let sr = 0, sg = 0, sb = 0, n = 0
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 3; dx++) {
        const xx = best.x + dx * 2, yy = best.y + dy * 2
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
        const [r, g, b] = at(buf, xx, yy)
        if (pred && !pred(r, g, b)) continue
        sr += r; sg += g; sb += b; n++
      }
    if (!n) return null
    const rgb = [Math.round(sr / n), Math.round(sg / n), Math.round(sb / n)]
    const delta = [rgb[0] - t[0], rgb[1] - t[1], rgb[2] - t[2]]
    return {
      measured: '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase(),
      rgb, target: '#' + t.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase(),
      delta, maxAbs: Math.max(...delta.map(Math.abs)), n, bestD,
    }
  }

  const warmPred = (r, g, b) => r > g + 8 && g >= b - 25 && r + g + b > 45 && b < 130
  const coolPred = (r, g, b) => b > r && b >= g - 8 && r + g + b > 45
  const creamPred = (r, g, b) => r > 130 && g > 95 && b > 45 && r > b + 12 && g > b + 5
  const mauvePred = (r, g, b) => r > 70 && r < 210 && g > 55 && g < 170 && b > 70 && b < 180 && Math.abs(r - b) < 55

  function predFor(form) {
    if (/downtown|office|warehouse/.test(form)) return coolPred
    if (/corner|main|civic/.test(form)) return creamPred
    if (/rail/.test(form)) return mauvePred
    return warmPred
  }

  const samples = {}
  const bad = []
  for (const [form, t] of Object.entries(targets)) {
    const list = byForm[form] || []
    let cam = [0, 340, 12], look = [0, 0, 0]
    const withPos = list
      .map((b) => ({ b, p: plotPos.get(b.plotId) }))
      .filter((x) => x.p)
      .sort((a, c) => Math.hypot(a.p.x, a.p.z) - Math.hypot(c.p.x, c.p.z))
    if (withPos.length) {
      const pick = withPos[Math.min(6, withPos.length - 1)]
      const hgt = Math.max(4, (pick.b.stories || 3) * 3.2)
      cam = [pick.p.x + 16, Math.min(12, hgt * 0.85 + 2.5), pick.p.z + 20]
      look = [pick.p.x, hgt * 0.45, pick.p.z]
    }
    setCam(cam, look)
    await sleep(140)
    const buf = readBuf()
    const pred = predFor(form)
    const lit = nearest(buf, t.lit, pred)
    const sh = nearest(buf, t.sh, (r, g, b) => {
      const sum = r + g + b
      return sum > 18 && sum < (t.lit[0] + t.lit[1] + t.lit[2]) * 0.92
    })
    samples[form] = { lit, sh, n: list.length, cam, look }
    if (!lit) bad.push(form + '.lit:null')
    else if (lit.maxAbs > 15) bad.push(form + '.lit:' + lit.maxAbs + ':' + lit.measured)
    if (!sh) bad.push(form + '.sh:null')
    else if (sh.maxAbs > 15) bad.push(form + '.sh:' + sh.maxAbs + ':' + sh.measured)
  }

  // Orbit overview samples (user-requested camera)
  const orbitCam = [0, 340, 12], orbitLook = [0, 0, 0]
  setCam(orbitCam, orbitLook)
  await sleep(200)
  const orbitBuf = readBuf()
  const orbitSamples = {}
  const orbitBad = []
  for (const [form, t] of Object.entries(targets)) {
    const pred = predFor(form)
    const lit = nearest(orbitBuf, t.lit, pred)
    const sh = nearest(orbitBuf, t.sh, (r, g, b) => r + g + b > 18 && r + g + b < 210)
    orbitSamples[form] = { lit, sh }
    if (!lit) orbitBad.push(form + '.lit:null')
    else if (lit.maxAbs > 15) orbitBad.push(form + '.lit:' + lit.maxAbs + ':' + lit.measured)
    if (!sh) orbitBad.push(form + '.sh:null')
    else if (sh.maxAbs > 15) orbitBad.push(form + '.sh:' + sh.maxAbs + ':' + sh.measured)
  }

  // Screenshots
  const inds = []
  v.scene.traverse((o) => {
    if (!o.isInstancedMesh || !o.instanceMatrix || !o.count) return
    const mat = o.geometry?.getAttribute?.('aMatId')
    if (!mat) return
    for (let i = 0; i < Math.min(o.count, 400); i++) {
      const mid = mat.array[i]
      if (!(mid > 1.5 && mid < 2.5)) continue
      const e = o.instanceMatrix.array
      const x = e[i * 16 + 12], y = e[i * 16 + 13], z = e[i * 16 + 14]
      const sy = Math.hypot(e[i * 16 + 4], e[i * 16 + 5], e[i * 16 + 6])
      const d = Math.hypot(x, z)
      if (d < 40 || d > 220) continue
      inds.push({ x, y, z, sy, d })
    }
  })
  inds.sort((a, b) => a.d - b.d)
  const plant = inds[Math.min(12, inds.length - 1)] || { x: 25.8, y: 0.3, z: 105.8, sy: 3.1 }
  const streetCam = [plant.x + 28, 6.5, plant.z + 36]
  const streetLook = [plant.x - 8, plant.y + plant.sy * 0.9 + 4, plant.z - 6]

  window.__decaySetTimelineT(0)
  await sleep(600)
  setCam(streetCam, streetLook)
  await sleep(220)
  readBuf()
  window.__shotStreet0 = canvas.toDataURL('image/png')
  setCam(orbitCam, orbitLook)
  await sleep(180)
  readBuf()
  window.__shotOrbit0 = canvas.toDataURL('image/png')

  window.__decaySetTimelineT(48)
  await sleep(1100)
  setCam(streetCam, streetLook)
  await sleep(220)
  readBuf()
  window.__shotStreet48 = canvas.toDataURL('image/png')
  setCam(orbitCam, orbitLook)
  await sleep(180)
  readBuf()
  window.__shotOrbit48 = canvas.toDataURL('image/png')

  let drawn = 0, maxAttrs = 0
  v.scene.traverse((o) => {
    if (!o.isInstancedMesh || !o.visible || !o.count) return
    if (!o.geometry?.getAttribute?.('aWear') && !o.geometry?.getAttribute?.('aClaimBands')) return
    drawn += o.count
    maxAttrs = Math.max(maxAttrs, Object.keys(o.geometry.attributes).length)
  })

  window.__formPaletteReport = {
    ok: true,
    drawn,
    attrs: maxAttrs,
    brickShare: inv.length ? Math.round((brickN / inv.length) * 1000) / 10 : null,
    totalN: inv.length,
    shares,
    samples,
    orbitSamples,
    bad,
    orbitBad,
    lens: {
      s0: window.__shotStreet0.length,
      o0: window.__shotOrbit0.length,
      s48: window.__shotStreet48.length,
      o48: window.__shotOrbit48.length,
    },
  }
  return window.__formPaletteReport
})()
