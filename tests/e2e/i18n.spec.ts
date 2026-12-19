import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { closeApp, launchApp, tempDir } from './helpers'

test.setTimeout(120_000)

test('asks for the language at first start and switches it live from Settings', async () => {
  const userData = tempDir('i18n-profile')
  let { app, window } = await launchApp({ userData, uiLanguage: null })
  try {
    await expect(window.getByTestId('language-setup')).toBeVisible()
    // Choosing previews the language at once.
    await window.getByRole('radio', { name: '简体中文' }).click()
    await expect(window.getByRole('heading', { name: '选择语言' })).toBeVisible()
    await window.getByRole('button', { name: '继续' }).click()
    await expect(window.getByTestId('language-setup')).toBeHidden()
    await expect(window.locator('html')).toHaveAttribute('lang', 'zh-CN')
    await expect
      .poll(() => JSON.parse(readFileSync(join(userData, 'settings.json'), 'utf8')).uiLanguage)
      .toBe('zh-CN')

    // Settings → General → language, applied without a restart.
    await window.getByRole('button', { name: '设置' }).first().click()
    await window.getByLabel('语言').selectOption('zh-TW')
    await expect(window.getByRole('heading', { name: '設定' })).toBeVisible()
    await expect(window.locator('html')).toHaveAttribute('lang', 'zh-TW')
  } finally {
    await closeApp(app)
  }

  // The choice is kept: no language step, and the UI starts in Traditional Chinese.
  ;({ app, window } = await launchApp({ userData, keepSettings: true }))
  try {
    await expect(window.locator('html')).toHaveAttribute('lang', 'zh-TW')
    await expect(window.getByTestId('language-setup')).toBeHidden()
  } finally {
    await closeApp(app)
  }
})
