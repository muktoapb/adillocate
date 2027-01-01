import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { signIn, type Who } from './helpers'

const SCREENS: Record<string, string[]> = {
  representative: ['/requests', '/requests/new/edit', '/password', '/more'],
  officer: ['/queue', '/queue?q=nothing-matches', '/queue?status=in_review', '/priorities', '/priorities?view=list', '/scenarios', '/scenarios/3', '/dashboard', '/report', '/more', '/requests'],
  admin: ['/admin/users', '/admin/neighbourhoods', '/admin/categories', '/admin/scoring', '/admin/settings', '/admin/history'],
}

for (const [who, addresses] of Object.entries(SCREENS)) {
  for (const width of [375, 1360]) {
    test(`${who} screens at ${width}px pass the accessibility rules and fit the page`, async ({ browser }) => {
      const page = await signIn(browser, who as Who, { viewport: { width, height: 850 }, reducedMotion: 'reduce' })
      const check = async (name: string) => {
        await page.waitForLoadState('networkidle')
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
        expect.soft(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`), name).toEqual([])
        expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), name).toBeLessThanOrEqual(0)
      }
      for (const address of addresses) {
        await page.goto(address)
        await expect(page.locator('main h1')).toBeVisible()
        await check(address)
      }
      if (who === 'officer') {
        await page.goto('/queue?status=in_review')
        await page.locator('main a.title-link, main a.cell').first().click()
        await page.getByRole('link', { name: 'Continue review' }).click()
        await expect(page.getByLabel('Feasibility')).toBeVisible()
        await check('review')
        await page.getByRole('button', { name: 'Ask a question' }).click()
        await check('dialog')
      }
      expect(page.problems).toEqual([])
    })
  }
}

test('sign-in works by keyboard and explains mistakes', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Email').focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Enter your email address.')).toBeVisible()
  await page.getByLabel('Email').fill('nobody@example.com')
  await page.keyboard.press('Tab')
  await page.keyboard.type('wrong password')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alert')).toContainText('The email or password is not correct.')
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
})
