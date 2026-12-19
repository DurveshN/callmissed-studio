import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { closeApp, launchApp, openViaMain, seedModels, stubSaveDialog, tempDir } from './helpers'

test.describe.configure({ mode: 'serial' })
test.setTimeout(180_000)

const dir = tempDir('scripts-e2e')
let app: ElectronApplication
let window: Page

test.beforeAll(async () => {
  test.setTimeout(300_000)
  const userData = tempDir('scripts-profile')
  await seedModels(userData, ['ocr', 'ocr-ko', 'ocr-devanagari', 'font-sc', 'font-kr', 'font-deva'])
  ;({ app, window } = await launchApp({ userData }))
})

test.afterAll(async () => {
  await closeApp(app)
})

const bar = () => window.getByTestId('detect-bar')

/** Detects and converts every line, then returns the text layers' rows. */
async function convertAll(expected: number) {
  await expect(bar()).toHaveAttribute('data-status', 'ready', { timeout: 90_000 })
  await expect(bar()).toContainText(`${expected} text lines found on this page`)
  await bar().getByRole('button', { name: 'Convert all' }).click()
  await expect(bar()).toBeHidden({ timeout: 90_000 })
  await window.getByRole('tab', { name: 'Layers' }).click()
  return window.getByTestId('layer-row')
}

async function fontOf(text: string): Promise<string> {
  await window.getByTestId('layer-row').filter({ hasText: text }).click()
  await window.getByRole('tab', { name: 'Inspector' }).click()
  return window.getByTestId('inspector').getByLabel('Font').inputValue()
}

/** Exports a PDF and returns its first page's text, read back with pdf.js. */
async function exportedText(name: string): Promise<string> {
  const out = join(dir, `${name}.pdf`)
  await stubSaveDialog(app, out)
  await window.keyboard.press('Control+e')
  const dialog = window.getByRole('dialog')
  await dialog.getByLabel('Format').selectOption('pdf')
  await dialog.getByRole('button', { name: 'Export' }).click()
  await expect.poll(() => existsSync(out), { timeout: 120_000 }).toBe(true)
  await expect(window.getByTestId('task-bar')).toBeHidden({ timeout: 120_000 })
  const pdf = await getDocument({ data: new Uint8Array(readFileSync(out)) }).promise
  const content = await (await pdf.getPage(1)).getTextContent()
  return content.items.map((item) => ('str' in item ? item.str : '')).join('')
}

const CHINESE = [
  '欢迎使用图片编辑器',
  '你好，世界！这是测试。',
  '支持 PDF 和图片（PNG、JPEG）',
  '限时优惠：每天营业'
]

test('converts Chinese text into a Chinese font and exports it with every character', async () => {
  await openViaMain(app, resolve('tests/fixtures/cjk-poster.png'))
  await expect(window.getByTestId('doc-name')).toHaveText('cjk-poster')
  await window.keyboard.press('d')
  const rows = await convertAll(4)
  for (const text of CHINESE) await expect(rows.filter({ hasText: text })).toHaveCount(1)
  expect(await fontOf('欢迎使用图片编辑器')).toBe('Noto Sans SC')

  const text = await exportedText('chinese')
  for (const line of CHINESE) expect(text).toContain(line)
})

const KOREAN = ['안녕하세요, 세계!', '한국어 텍스트 인식', 'PDF 편집기 2026', '매일 영업합니다']

test('reads Korean after choosing the Korean language pack', async () => {
  await openViaMain(app, resolve('tests/fixtures/korean-poster.png'))
  // The Chinese poster has unsaved changes.
  await window.getByRole('button', { name: 'Don’t save' }).click()
  await expect(window.getByTestId('doc-name')).toHaveText('korean-poster')
  await window.keyboard.press('d')
  await expect(bar()).toHaveAttribute('data-status', 'ready', { timeout: 90_000 })
  // The default recognizer has no Hangul; reading again in Korean replaces the results.
  await bar().getByLabel('Text language').selectOption('ocr-ko')
  const rows = await convertAll(4)
  for (const text of KOREAN) await expect(rows.filter({ hasText: text })).toHaveCount(1)
  expect(await fontOf('한국어 텍스트 인식')).toBe('Noto Sans KR')

  const text = await exportedText('korean')
  for (const line of KOREAN) expect(text.replace(/\s+/g, ' ')).toContain(line)
})

const HINDI = ['नमस्ते दुनिया', 'चित्र संपादक']

test('reads Hindi and exports it shaped and searchable', async () => {
  await openViaMain(app, resolve('tests/fixtures/devanagari-poster.png'))
  await window.getByRole('button', { name: 'Don’t save' }).click()
  await expect(window.getByTestId('doc-name')).toHaveText('devanagari-poster')
  await window.keyboard.press('d')
  await expect(bar()).toHaveAttribute('data-status', 'ready', { timeout: 90_000 })
  await bar().getByLabel('Text language').selectOption('ocr-devanagari')
  const rows = await convertAll(2)
  for (const text of HINDI) await expect(rows.filter({ hasText: text })).toHaveCount(1)
  // Either Devanagari font fits the ink (Windows ships Nirmala UI); both draw every character.
  expect(['Noto Sans Devanagari', 'Nirmala UI']).toContain(await fontOf('चित्र संपादक'))

  const text = await exportedText('hindi')
  for (const line of HINDI) expect(text.replace(/\s+/g, ' ')).toContain(line)
})
