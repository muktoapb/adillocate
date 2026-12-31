import { expect, test } from '@playwright/test'
import { fillRequest, fillSignIn, signIn } from './helpers'

test('a lost connection loses no draft and makes no duplicate', async ({ browser }) => {
  const title = `Offline draft ${Date.now()}`
  const page = await signIn(browser, 'representative2')
  await page.goto('/requests/new/edit')
  await expect(page.getByLabel('Title')).toBeVisible()
  await page.context().setOffline(true)
  await fillRequest(page, title)
  await expect(page.getByText('Your draft is not saved to the server yet')).toBeVisible()
  await page.context().setOffline(false)
  await expect(page.getByText(/Draft saved at/)).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Title')).toHaveValue(title)
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByLabel('Estimated cost')).toHaveValue('12500.50')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()

  // The server receives the request, but its answer never arrives. Sending again must not make a second one.
  let lost = false
  await page.route('**/submit', async (route) => {
    if (lost) return route.continue()
    lost = true
    await route.fetch()
    await route.abort()
  })
  await page.getByRole('button', { name: 'Send request' }).click()
  await expect(page.getByText('We cannot reach Adillocate.')).toBeVisible()
  await page.getByRole('button', { name: 'Send request' }).click()
  await expect(page.getByText('Your request has been sent')).toBeVisible()
  await page.goto('/requests')
  await page.getByLabel('Search').fill(title)
  await expect(page.getByText('1 request', { exact: true })).toBeVisible()
})

test('an ended session returns to the same page with the same words', async ({ browser }) => {
  const page = await signIn(browser, 'representative2')
  await page.goto('/requests/new/edit')
  await page.getByLabel('Title').fill('First words')
  await expect(page.getByText(/Draft saved at/)).toBeVisible()
  const url = page.url()
  await page.context().clearCookies()
  await page.getByLabel('Title').fill('Words typed after the session ended')
  await expect(page.getByText('Your session has ended.')).toBeVisible()
  await fillSignIn(page, 'representative2')
  await expect(page.getByLabel('Title')).toHaveValue('Words typed after the session ended')
  expect(page.url()).toBe(url)
  await expect(page.getByText(/Draft saved at/)).toBeVisible()
  await page.getByRole('button', { name: 'Delete draft' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete draft' }).click()
  await expect(page).toHaveURL(/\/requests$/)
})

test('someone else’s request looks like it does not exist', async ({ browser }) => {
  const [one, two] = await Promise.all([signIn(browser, 'representative'), signIn(browser, 'representative2')])
  await one.goto('/requests')
  await one.getByRole('list', { name: 'Requests' }).getByRole('link').last().click()
  await expect(one.getByRole('heading', { name: 'History' })).toBeVisible()
  await two.goto(new URL(one.url()).pathname)
  await expect(two.getByText('We could not find this')).toBeVisible()
})
