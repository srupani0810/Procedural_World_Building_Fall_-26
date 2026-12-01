/**
 * Production-preview verify for welcome → loading → timeline.
 * Usage: node scripts/verify-loading-flow.mjs [baseUrl]
 * Expects vite preview already running (default http://127.0.0.1:4173/?mode hints via tab).
 */
import { chromium } from 'playwright'

const BASE = process.argv[2] || 'http://127.0.0.1:4173/'

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()
  const logs = []
  page.on('console', (msg) => {
    const t = msg.text()
    if (t.includes('[decay-load]')) logs.push(t)
  })

  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  // Switch to DECAY tab
  const decayTab = page.locator('button, [role="tab"], a').filter({ hasText: /^DECAY$/i }).first()
  if (await decayTab.count()) {
    await decayTab.click()
  } else {
    // fallback: AppChrome mode button
    await page.evaluate(() => {
      const btns = [...document.querySelectorAll('button')]
      const b = btns.find((x) => /decay/i.test(x.textContent || ''))
      b?.click()
    })
  }

  await page.waitForSelector('[data-tour="welcome-watch"]', { timeout: 15000 })
  const paint = await page.evaluate(() => performance.now())
  await page.waitForTimeout(100)
  const clickAt = await page.evaluate(() => performance.now())
  const btn = page.locator('[data-tour="welcome-watch"]')
  const boxBefore = await btn.boundingBox()
  await btn.hover()
  await page.waitForTimeout(200)
  const boxAfter = await btn.boundingBox()
  const transform = await btn.evaluate((el) => getComputedStyle(el).transform)
  await btn.click()

  await page.waitForSelector('[data-testid="decay-loading"]', { timeout: 5000 })
  const firstPct = await page.locator('[data-testid="decay-loading"]').getAttribute('data-progress')
  await page.waitForFunction(
    () => {
      const el = document.querySelector('[data-testid="decay-loading"]')
      return el && Number(el.getAttribute('data-progress')) >= 100
    },
    { timeout: 180000 },
  )
  await page.waitForSelector('[data-tour="timeline-panel"]', { timeout: 30000 })

  const layoutShift =
    boxBefore && boxAfter
      ? Math.abs(boxBefore.width - boxAfter.width) < 1 &&
        Math.abs(boxBefore.height - boxAfter.height) < 1
      : false

  console.log(
    JSON.stringify(
      {
        ok: true,
        clickDeltaMs: Math.round(clickAt - paint),
        firstPct: Number(firstPct),
        hoverTransform: transform,
        noLayoutShift: layoutShift,
        logs,
      },
      null,
      2,
    ),
  )
  await browser.close()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
