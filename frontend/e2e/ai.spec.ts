import { expect, test } from '@playwright/test'
import { signIn } from './helpers'

// The answers are played back here, so nothing is sent to OpenRouter and no key is saved.
test('an administrator can choose a listed model or type one, and save a key', async ({ browser }) => {
  const page = await signIn(browser, 'admin')
  let saved = { has_key: false, key_end: null as string | null, key_unreadable: false, model: 'deepseek/deepseek-v4.1-flash-1214', send_text: true, score_with: 'ai',
    suggested: [{ id: 'deepseek/deepseek-v4.1-flash-1214', name: 'DeepSeek V4.1 Flash (recommended)' }] }
  const sent: Record<string, unknown>[] = []
  await page.route('**/api/admin/ai-settings', (route) => {
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON()
      sent.push(body)
      saved = { ...saved, model: body.model, send_text: body.send_text, score_with: body.score_with, ...(body.api_key && { has_key: true, key_end: 'WXYZ' }) }
    }
    return route.fulfill({ json: saved })
  })
  await page.route('**/api/admin/ai-settings/models', (route) => route.fulfill({ json: [{ id: 'a/listed', name: 'Listed model' }] }))
  await page.route('**/api/admin/ai-settings/test', (route) => route.fulfill({ json: { model: saved.model, score: 70, reason: 'Homes flood.' } }))
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByLabel('Model', { exact: true }).selectOption('Listed model')
  await page.getByLabel('OpenRouter API key').fill('sk-or-v1-0123456789abcdefWXYZ')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByText('A key ending in WXYZ is saved.')).toBeVisible()
  await expect(page.getByLabel('OpenRouter API key')).toHaveValue('')
  await page.getByRole('button', { name: 'Test the connection' }).click()
  await expect(page.getByText('suggested 70 out of 100')).toBeVisible()
  await page.getByLabel('Model', { exact: true }).selectOption('Type a model name')
  await page.getByRole('radio', { name: /^Formula/ }).check()
  await page.getByLabel('Model name').fill('some/other-model')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByText('Settings saved.')).toBeVisible()
  expect(sent).toEqual([
    { model: 'a/listed', send_text: true, score_with: 'ai', api_key: 'sk-or-v1-0123456789abcdefWXYZ' }, { model: 'some/other-model', send_text: true, score_with: 'formula' }])
  expect(page.problems).toEqual([])
})
