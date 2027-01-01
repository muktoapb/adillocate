import { expect, test } from '@playwright/test'
import { fillRequest, signIn } from './helpers'

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

test('a request goes from draft to an approved scenario', async ({ browser }) => {
  test.setTimeout(90_000)
  const title = `Repair the drain ${Date.now()}`
  const rep = await signIn(browser, 'representative')
  const officer = await signIn(browser, 'officer')

  // Officer pages are blocked for representatives.
  await rep.goto('/priorities')
  await expect(rep.getByText('You do not have access to this page').first()).toBeVisible()

  // Submit, with a wrong file refused and a real one accepted.
  await rep.goto('/requests/new/edit')
  await rep.getByRole('button', { name: 'Continue' }).click()
  await expect(rep.getByText('Enter a short title.')).toBeVisible()
  await fillRequest(rep, title)
  await rep.getByRole('button', { name: 'Continue' }).click()
  await rep.locator('input[type=file]').setInputFiles({ name: 'fake.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') })
  await expect(rep.getByText('Choose a PDF, JPG or PNG file that opens correctly.')).toBeVisible()
  await rep.locator('input[type=file]').setInputFiles({ name: 'drain.png', mimeType: 'image/png', buffer: PNG })
  await expect(rep.getByRole('link', { name: /drain.png/ })).toBeVisible()
  await rep.getByRole('button', { name: 'Continue' }).click()
  await expect(rep.locator('form').getByText('RM 12,500.50')).toBeVisible()
  await rep.getByRole('button', { name: 'Send request' }).click()
  await expect(rep.getByText('Your request has been sent')).toBeVisible()
  const reference = (await rep.locator('.notice strong').innerText()).trim()
  expect(reference).toMatch(/^R-\d+$/)
  const url = rep.url()

  // Review with one question and its reply.
  await officer.goto('/queue')
  await officer.getByLabel('Search title or reference').fill(reference)
  await officer.getByRole('link', { name: title }).click()
  await officer.getByRole('button', { name: 'Start review' }).click()
  await officer.getByRole('button', { name: 'Ask a question' }).click()
  await officer.getByLabel('Question').fill('Which houses flood first?')
  await officer.getByRole('button', { name: 'Send question' }).click()
  await expect(officer.locator('h1 + div').getByText('Clarification requested')).toBeVisible()
  await rep.goto(url)
  await rep.getByLabel('Your reply').fill('Numbers 12 to 18.')
  await rep.getByRole('button', { name: 'Send reply' }).click()
  await expect(rep.getByText('Your reply has been sent.')).toBeVisible()

  // Validate and score.
  await officer.reload()
  await officer.getByRole('button', { name: 'Start review' }).click()
  await officer.getByRole('button', { name: 'Validate request' }).click()
  await expect(officer.getByText('Rate how feasible this is.')).toBeVisible()
  await officer.getByLabel('Feasibility').selectOption('4')
  await officer.getByRole('button', { name: 'Validate request' }).click()
  await expect(officer.locator('h1 + div').getByText('Validated')).toBeVisible()
  await officer.goto(`/queue?q=${reference}`)
  await officer.getByLabel(`Select ${reference}`).check()
  await officer.getByRole('button', { name: 'Score 1 request' }).click()
  await officer.getByRole('link', { name: 'See the priorities' }).click()
  await officer.getByRole('button', { name: 'List', exact: true }).click()

  // 30 + 20 + 15.5 + 15, as in the worked example (need index 62).
  await officer.getByRole('button', { name: title }).click()
  const explanation = officer.getByRole('region', { name: 'Explanation' })
  await expect(explanation.getByText('80.50', { exact: true })).toBeVisible()
  await explanation.getByRole('button', { name: 'Record your decision' }).click()
  await explanation.getByRole('radio', { name: /Adjust it/ }).check()
  await explanation.getByLabel('Your priority').fill('99.5')
  await explanation.getByRole('button', { name: 'Save decision' }).click()
  await expect(explanation.getByText('Enter a reason. It is kept in the history.')).toBeVisible()
  await explanation.getByLabel('Reason').fill('Rain is forecast for the whole week.')
  await explanation.getByRole('button', { name: 'Save decision' }).click()
  await officer.getByRole('button', { name: title }).click()
  await expect(explanation.getByText('Adjusted the priority: 80.50 to 99.50')).toBeVisible()

  // Compare and approve.
  await officer.goto('/scenarios')
  await officer.getByLabel('Budget').fill('400,000')
  await officer.getByRole('button', { name: 'Compare options' }).click()
  await expect(officer.getByRole('heading', { name: 'Urgent-first' })).toBeVisible()
  await officer.getByRole('link', { name: 'Review balanced for approval' }).click()
  await officer.getByRole('button', { name: 'Approve scenario' }).click()
  await expect(officer.getByText('Enter a reason for the decision.')).toBeVisible()
  await officer.getByRole('textbox', { name: 'Reason for this decision' }).fill('Covers the most urgent needs in more areas.')
  await officer.getByRole('button', { name: 'Approve scenario' }).click()
  await expect(officer.getByText('The decision has been recorded')).toBeVisible()
  await officer.getByRole('link', { name: 'Open the report for this round' }).click()
  await expect(officer.getByText(title)).toBeVisible()
  const download = officer.waitForEvent('download')
  await officer.getByRole('link', { name: 'Download CSV' }).click()
  expect((await download).suggestedFilename()).toMatch(/^adillocate-allocations-round-\d+\.csv$/)

  // The representative sees the outcome and the reason, but no officer name.
  await rep.reload()
  await expect(rep.getByText('Approved for funding')).toBeVisible()
  await expect(rep.getByText('Nurul Hakim')).toHaveCount(0)
  expect([...rep.problems, ...officer.problems]).toEqual([])
})
