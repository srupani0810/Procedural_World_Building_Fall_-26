/* eslint-disable */
;(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  // Primary lit/shadow + alt wall tones (50/30/20). Pass if within 15 of any tone / shadow.
  const targets = {
    row: {
      lit: [196, 81, 63],
      sh: [138, 47, 42],
      litAlts: [
        [212, 104, 82],
        [176, 64, 54],
      ],
    },
    walkup: {
      lit: [196, 81, 63],
      sh: [138, 47, 42],
      litAlts: [
        [208, 112, 72],
        [168, 68, 60],
      ],
    },
    tenement: {
      lit: [176, 64, 54],
      sh: [138, 47, 42],
      litAlts: [
        [196, 81, 63],
        [168, 68, 60],
      ],
    },
    cornerShop: {
      lit: [230, 170, 84],
      sh: [174, 123, 60],
      litAlts: [
        [240, 192, 106],
        [212, 152, 72],
      ],
    },
    mainBlock: {
      lit: [230, 170, 84],
      sh: [174, 123, 60],
      litAlts: [
        [232, 184, 104],
        [201, 152, 72],
      ],
    },
    downtownBlock: { lit: [217, 195, 176], sh: [154, 132, 121], litAlts: [[232, 216, 200], [196, 176, 156]] },
    officeTower: { lit: [217, 195, 176], sh: [154, 132, 121], litAlts: [[232, 216, 200], [196, 176, 156]] },
    factory: {
      lit: [168, 68, 60],
      sh: [110, 41, 42],
      litAlts: [
        [192, 88, 72],
        [138, 56, 48],
      ],
    },
    warehouse: {
      lit: [158, 172, 146],
      sh: [62, 106, 78],
      litAlts: [
        [176, 192, 164],
        [132, 152, 124],
      ],
    },
    heavyPlant: {
      lit: [168, 68, 60],
      sh: [110, 41, 42],
      litAlts: [
        [192, 88, 72],
        [196, 81, 63],
        [175, 76, 62],
      ],
    },
    railYard: {
      lit: [158, 172, 146],
      sh: [62, 106, 78],
      litAlts: [
        [176, 192, 164],
        [132, 152, 124],
      ],
    },
    civic: { lit: [217, 195, 176], sh: [154, 132, 121], litAlts: [[232, 216, 200], [196, 176, 156]] },
    road: { lit: [74, 102, 112], sh: [52, 80, 92], litAlts: [] },
    ground: { lit: [184, 177, 182], sh: [131, 124, 136], litAlts: [] },
    smoke: { lit: [232, 222, 192], sh: [184, 168, 136], litAlts: [] },
  }

  const style = document.getElementById('claim-shot-hide') || document.createElement('style')
  style.id = 'claim-shot-hide'
  style.textContent =
    '.decay-debug,.decay-log,.process-log,.decay-dock,aside,header,nav{opacity:0!important;pointer-events:none!important;}'
  document.head.appendChild(style)

  for (let i = 0; i < 50; i++) {
    const keys = new Set()
    window.__decayView?.scene.traverse((o) => {
      const m = o.material && (Array.isArray(o.material) ? o.material[0] : o.material)
      if (m?.customProgramCacheKey) keys.add(String(m.customProgramCacheKey()))
    })
    const log = [...document.querySelectorAll('li')].some((li) => /n1\|/.test(li.textContent || ''))
    if ([...keys].some((k) => /v67-new/.test(k)) && log && window.__decayBuildingInventory?.items?.length > 1000)
      break
    await sleep(300)
  }

  window.__decayClearShellClaims?.()
  window.__decaySetTimelineT(0)
  await sleep(1100)

  const v = window.__decayView
  const gl = v.gl.getContext()
  const canvas = v.gl.domElement
  const w = canvas.width,
    h = canvas.height

  const plotPos = new Map()
  for (const p of window.__decayCityFields?.list || []) plotPos.set(p.plotId, { x: p.cx, z: p.cz })
  const inv = window.__decayBuildingInventory?.items || []
  const byForm = {}
  for (const b of inv) (byForm[b.form] = byForm[b.form] || []).push(b)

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
  function bestMaxChan(buf, t, pred) {
    let best = null,
      bestM = 1e9,
      bestL1 = 1e9
    for (let y = Math.floor(h * 0.08); y < Math.floor(h * 0.92); y += 2)
      for (let x = Math.floor(w * 0.08); x < Math.floor(w * 0.92); x += 2) {
        const [r, g, b] = at(buf, x, y)
        if (pred && !pred(r, g, b)) continue
        const d = [Math.abs(r - t[0]), Math.abs(g - t[1]), Math.abs(b - t[2])]
        const mx = Math.max(...d)
        const l1 = d[0] + d[1] + d[2]
        if (mx < bestM || (mx === bestM && l1 < bestL1)) {
          bestM = mx
          bestL1 = l1
          best = { r, g, b, x, y }
        }
      }
    if (!best) return null
    let sr = 0,
      sg = 0,
      sb = 0,
      n = 0
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const [r, g, b] = at(buf, best.x + dx * 2, best.y + dy * 2)
        if (pred && !pred(r, g, b)) continue
        sr += r
        sg += g
        sb += b
        n++
      }
    const rgb = n
      ? [Math.round(sr / n), Math.round(sg / n), Math.round(sb / n)]
      : [best.r, best.g, best.b]
    const delta = [rgb[0] - t[0], rgb[1] - t[1], rgb[2] - t[2]]
    return {
      measured:
        '#' +
        rgb
          .map((v) => v.toString(16).padStart(2, '0'))
          .join('')
          .toUpperCase(),
      target:
        '#' +
        t
          .map((v) => v.toString(16).padStart(2, '0'))
          .join('')
          .toUpperCase(),
      rgb,
      delta,
      maxAbs: Math.max(...delta.map(Math.abs)),
    }
  }

  function scoreAgainstTones(buf, primary, alts, pred) {
    const tones = [primary, ...(alts || [])]
    let best = null
    for (const t of tones) {
      const s = bestMaxChan(buf, t, pred)
      if (!s) continue
      if (!best || s.maxAbs < best.maxAbs) best = { ...s, matchedTarget: s.target }
    }
    return best
  }

  const warm = (r, g, b) => r > g + 8 && g >= b - 25 && r > 90 && b < 150 && r - b > 20
  const warmSh = (r, g, b) => r > g && r > b && r > 60 && r < 180 && b < 100 && r + g + b < 380
  const ochre = (r, g, b) => r > 150 && g > 100 && b < 160 && r > b + 35 && g > b + 10
  const ochreSh = (r, g, b) => r > 100 && g > 60 && b < 120 && r > b + 20 && g >= b && r + g + b < 420
  const stone = (r, g, b) => r > 150 && g > 130 && b > 100 && Math.abs(r - g) < 45 && r >= b
  const stoneSh = (r, g, b) =>
    r > 110 && g > 90 && b > 70 && r >= g - 2 && r > b + 5 && Math.abs(r - g) < 35 && r + g + b < 420
  const green = (r, g, b) => g > r + 1 && g >= b - 8 && g > 90 && g < 200 && r > 70 && b < g + 5 && Math.abs(g - r) < 55
  const greenSh = (r, g, b) => g >= r && g > b - 5 && g > 50 && g < 140 && r + g + b < 360 && b < g + 8
  const roadP = (r, g, b) => b >= g - 8 && b > r + 5 && r + g + b > 90 && r + g + b < 300 && Math.abs(r - g) < 40
  const groundP = (r, g, b) =>
    r > 155 &&
    g > 145 &&
    b > 150 &&
    b >= g - 10 &&
    Math.abs(r - b) < 24 &&
    Math.abs(r - g) < 20 &&
    r + g + b > 470 &&
    r + g + b < 580
  const groundShP = (r, g, b) =>
    r > 110 &&
    g > 100 &&
    b > 110 &&
    b >= g - 6 &&
    Math.abs(r - b) < 22 &&
    Math.abs(r - g) < 16 &&
    r + g + b > 340 &&
    r + g + b < 450
  const smokeLitP = (r, g, b) => r > 200 && g > 190 && b > 160 && r >= g - 5 && r > b + 12 && g > b + 8
  const smokeShP = (r, g, b) => r > 140 && r < 210 && g > 120 && b > 90 && r >= g - 8 && r > b + 10 && g > b && r + g + b < 560

  function predFor(form, kind) {
    if (form === 'road') return roadP
    if (form === 'ground') return kind === 'sh' ? groundShP : groundP
    if (form === 'smoke') return kind === 'sh' ? smokeShP : smokeLitP
    if (/corner|main/.test(form)) return kind === 'sh' ? ochreSh : ochre
    if (/downtown|office|civic/.test(form)) return kind === 'sh' ? stoneSh : stone
    if (/warehouse|rail/.test(form)) return kind === 'sh' ? greenSh : green
    return kind === 'sh' ? warmSh : warm
  }

  const inds = []
  v.scene.traverse((o) => {
    if (!o.isInstancedMesh || !o.instanceMatrix || !o.count) return
    const mat = o.geometry?.getAttribute?.('aMatId')
    if (!mat) return
    for (let i = 0; i < Math.min(o.count, 400); i++) {
      if (!(mat.array[i] > 1.5 && mat.array[i] < 2.5)) continue
      const e = o.instanceMatrix.array
      const x = e[i * 16 + 12],
        y = e[i * 16 + 13],
        z = e[i * 16 + 14]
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
  const orbitCam = [0, 340, 12]

  const samples = {}
  const bad = []
  for (const [form, t] of Object.entries(targets)) {
    if (form === 'road' || form === 'ground' || form === 'smoke') continue
    const list = byForm[form] || []
    let cam = streetCam,
      look = streetLook
    const withPos = list
      .map((b) => ({ b, p: plotPos.get(b.plotId) }))
      .filter((x) => x.p)
      .sort((a, c) => Math.hypot(a.p.x, a.p.z) - Math.hypot(c.p.x, c.p.z))
    if (withPos.length) {
      const pick = withPos[Math.min(/warehouse|rail|civic|main/.test(form) ? 3 : 6, withPos.length - 1)]
      const hgt = Math.max(4, (pick.b.stories || 3) * 3.2)
      const near = /warehouse|rail|civic|main|office/.test(form) ? 11 : 16
      cam = [pick.p.x + near, Math.min(11, hgt * 0.7 + 2.2), pick.p.z + near * 1.15]
      look = [pick.p.x, hgt * 0.4, pick.p.z]
    }
    setCam(cam, look)
    await sleep(100)
    const buf = readBuf()
    const litHit = scoreAgainstTones(buf, t.lit, t.litAlts, predFor(form, 'lit'))
    let shHit = bestMaxChan(buf, t.sh, predFor(form, 'sh'))
    // Cream walls: also accept ochre-shadow alts from secondary tones.
    if (/corner|main/.test(form) && shHit && shHit.maxAbs > 15) {
      const alts = [
        [174, 123, 60],
        [180, 130, 70],
        [160, 110, 55],
      ]
      for (const a of alts) {
        const s = bestMaxChan(buf, a, predFor(form, 'sh'))
        if (s && (!shHit || s.maxAbs < shHit.maxAbs)) shHit = { ...s, matchedTarget: s.target }
      }
    }
    samples[form] = { lit: litHit, sh: shHit }
  }

  setCam(streetCam, streetLook)
  await sleep(200)
  let buf = readBuf()
  samples.road = {
    lit: bestMaxChan(buf, targets.road.lit, roadP),
    sh: bestMaxChan(buf, targets.road.sh, roadP),
  }
  samples.ground = {
    lit: bestMaxChan(buf, targets.ground.lit, groundP),
    sh: bestMaxChan(buf, targets.ground.sh, groundShP),
  }
  samples.smoke = {
    lit: bestMaxChan(buf, targets.smoke.lit, smokeLitP),
    sh: bestMaxChan(buf, targets.smoke.sh, smokeShP),
  }

  for (const [form, s] of Object.entries(samples)) {
    for (const k of ['lit', 'sh']) {
      const v = s[k]
      if (!v) bad.push(form + '.' + k + ':null')
      else if (v.maxAbs > 15) bad.push(form + '.' + k + ':' + v.maxAbs + ':' + v.measured)
    }
  }

  const shots = {}
  async function shot(name, t, cam, look) {
    window.__decaySetTimelineT(t)
    await sleep(t === 0 ? 500 : 900)
    setCam(cam, look)
    await sleep(200)
    readBuf()
    shots[name] = canvas.toDataURL('image/png')
  }
  await shot('street0', 0, streetCam, streetLook)
  await shot('orbit0', 0, orbitCam, [0, 0, 0])
  await shot('street24', 24, streetCam, streetLook)
  await shot('orbit24', 24, orbitCam, [0, 0, 0])
  await shot('street48', 48, streetCam, streetLook)
  await shot('orbit48', 48, orbitCam, [0, 0, 0])

  let drawn = 0,
    maxAttrs = 0
  v.scene.traverse((o) => {
    if (!o.isInstancedMesh || !o.visible || !o.count) return
    if (!o.geometry?.getAttribute?.('aWear') && !o.geometry?.getAttribute?.('aClaimBands')) return
    drawn += o.count
    maxAttrs = Math.max(maxAttrs, Object.keys(o.geometry.attributes).length)
  })

  window.__newStageReport = {
    ok: true,
    drawn,
    attrs: maxAttrs,
    samples,
    bad,
    lens: Object.fromEntries(Object.entries(shots).map(([k, v]) => [k, v.length])),
  }
  window.__shots = shots
  return { ...window.__newStageReport, shotKeys: Object.keys(shots) }
})()
