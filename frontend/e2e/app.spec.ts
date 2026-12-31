import { createServer, request } from 'node:http'
import type { AddressInfo } from 'node:net'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { signIn } from './helpers'

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' }
const costs = (page: Page) => page.locator('tbody td:nth-last-child(2)').allInnerTexts().then((all) => all.map((t) => Number(t.replaceAll(',', ''))))

test('column headings sort, and Back returns to the same filtered list', async ({ browser }) => {
  const page = await signIn(browser, 'officer', { viewport: { width: 1360, height: 850 } })
  await page.getByRole('group', { name: 'Status' }).getByRole('button', { name: /^Approved/ }).click()
  await page.getByRole('button', { name: 'Cost (RM)' }).click()
  const heading = page.getByRole('columnheader', { name: 'Cost (RM)' })
  await expect(heading).toHaveAttribute('aria-sort', 'descending')
  await expect(page).toHaveURL(/sort=cost$/)
  await expect(async () => { const c = await costs(page); expect(c.length).toBeGreaterThan(2); expect(c).toEqual([...c].sort((a, b) => b - a)) }).toPass()
  await page.getByRole('button', { name: 'Cost (RM)' }).click()
  await expect(heading).toHaveAttribute('aria-sort', 'ascending')
  await expect(async () => { const c = await costs(page); expect(c).toEqual([...c].sort((a, b) => a - b)) }).toPass()
  const list = page.url()
  await page.locator('tbody tr').nth(1).click()
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page).toHaveURL(list)
  expect(page.problems).toEqual([])
})

test('a priority keeps its rank when the list is sorted another way', async ({ browser }) => {
  const page = await signIn(browser, 'officer', { viewport: { width: 1360, height: 850 } })
  await page.goto('/priorities')
  const first = page.locator('tbody tr').first()
  await expect(first.locator('.rank')).toHaveText('1')
  const title = await first.getByRole('button').innerText()
  await first.getByRole('button').focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('tbody tr').nth(1)).toHaveClass('selected')
  await page.getByLabel('Sort by').selectOption('Lowest priority')
  await expect(first.locator('.rank')).not.toHaveText('1')
  await page.getByLabel('Search title or reference').fill(title)
  await expect(page.locator('tbody tr', { hasText: title }).locator('.rank', { hasText: /^1$/ })).toHaveCount(1)
})

test('the search box finds a request and opens it by keyboard', async ({ browser }) => {
  const page = await signIn(browser, 'officer', { viewport: { width: 1360, height: 850 }, reducedMotion: 'reduce' })
  await page.keyboard.press('ControlOrMeta+k')
  const search = page.getByRole('combobox', { name: 'Search for a page' })
  await search.fill('R-1001')
  await expect(page.getByRole('option', { name: /R-1001/ })).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
  await search.press('Enter')
  await expect(page.locator('h1 + div').getByText('R-1001')).toBeVisible()
})

test('a phone has tabs, sheets and a full-screen form', async ({ browser }) => {
  const page = await signIn(browser, 'officer', PHONE)
  const tabs = page.getByRole('navigation', { name: 'Main' })
  await tabs.getByRole('link', { name: 'Priorities' }).click()
  await page.getByRole('list', { name: 'Ranked requests' }).getByRole('button').first().click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.getByText('The system recommends')).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect(sheet).toBeHidden()
  await page.getByRole('button', { name: 'Filters' }).click()
  await sheet.getByLabel('Category').selectOption('Drainage')
  await sheet.getByRole('button', { name: 'Show results' }).click()
  await expect(page.getByRole('button', { name: 'Filters, 1 in use' })).toBeVisible()
  await tabs.getByRole('link', { name: 'More' }).click()
  await page.getByRole('link', { name: 'Report' }).click()
  await expect(page.getByRole('heading', { name: 'Allocation report' })).toBeVisible()

  const rep = await signIn(browser, 'representative', PHONE)
  await rep.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'New request' }).click()
  await expect(rep.getByRole('button', { name: 'Continue' })).toBeInViewport()
  await expect(rep.getByRole('navigation', { name: 'Main' })).toBeHidden()
  await rep.getByRole('button', { name: 'Back' }).click()
  await expect(rep.getByRole('heading', { name: 'My requests' })).toBeVisible()
  expect([...page.problems, ...rep.problems]).toEqual([])
})

test('the app can be installed and opens without a connection, storing nothing personal', async ({ browser, baseURL }) => {
  // A browser's own offline switch does not reach the service worker, so the page goes through a relay that can be cut.
  const target = new URL(baseURL!)
  let cut = false
  const relay = createServer((req, res) => {
    if (cut) return void req.socket.destroy()
    req.pipe(request({ host: target.hostname, port: target.port, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode!, r.headers); r.pipe(res) }))
  })
  await new Promise<void>((done) => relay.listen(0, 'localhost', done))
  try {
    const page = await signIn(browser, 'officer', { serviceWorkers: 'allow', baseURL: `http://localhost:${(relay.address() as AddressInfo).port}` })
    const manifest = await page.request.get('/manifest.webmanifest').then((r) => r.json())
    for (const icon of manifest.icons) expect((await page.request.get(icon.src)).headers()['content-type']).toBe('image/png')
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.goto('/queue')
    await expect(page.locator('tbody tr').first()).toBeVisible()
    const stored = await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (n) => (await (await caches.open(n)).keys()).map((r) => new URL(r.url).pathname)))).flat())
    expect(stored).toContain('/index.html')
    expect(stored.filter((p) => p.startsWith('/api'))).toEqual([])
    cut = true
    await page.goto('/priorities')
    await expect(page.getByText('We cannot reach Adillocate.')).toBeVisible()
    cut = false
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByRole('heading', { name: 'Priorities' })).toBeVisible()
  } finally { relay.close(); relay.closeAllConnections() }
})
