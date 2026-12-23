import { expect, type Browser, type Page } from '@playwright/test'

export const PASSWORD = process.env.DEMO_PASSWORD ?? ''
export type Who = 'representative' | 'representative2' | 'officer' | 'admin'

export async function fillSignIn(page: Page, who: Who) {
  await page.getByLabel('Email').fill(`${who}@demo.adillocate.example`)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

export async function signIn(browser: Browser, who: Who, options = {}) {
  const page = await (await browser.newContext(options)).newPage()
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(e.message))
  await page.goto('/')
  await fillSignIn(page, who)
  await expect(page.getByRole('navigation', { name: 'Main' }).or(page.getByRole('button', { name: 'Menu' })).first()).toBeVisible()
  return Object.assign(page, { problems })
}

export async function fillRequest(page: Page, title: string) {
  await page.getByLabel('Title').fill(title)
  await page.getByLabel('Description').fill('The drain overflows into four houses after heavy rain.')
  await page.getByLabel('Neighbourhood').selectOption('Taman Cahaya Rimba')
  await page.getByLabel('Category').selectOption('Drainage')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('radio', { name: /Critical/ }).check()
  await page.getByLabel('People affected').fill('900')
  await page.getByLabel('Estimated cost').fill('12,500.50')
}
