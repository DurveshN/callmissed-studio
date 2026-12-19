import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { PDFDict, PDFDocument, PDFName } from '@cantoo/pdf-lib'
import { strFromU8, unzipSync } from 'fflate'
import { closeApp, launchApp, makePdf, openViaMain, stubOpenDialog, stubSaveDialog, tempDir } from './helpers'

test.describe.configure({ mode: 'serial' })
test.setTimeout(180_000)

const dir = tempDir('fonts-e2e')
const FAMILY = 'Qato'

/**
 * A font no PC has: the bundled Lato with "Lato" renamed to "Qato" in its name table (same length,
 * so offsets stay valid; fontkit does not check table checksums).
 */
function makeTestFont(): string {
  const bytes = readFileSync('src/renderer/public/fonts/lato/Lato-Regular.ttf')
  const tables = bytes.readUInt16BE(4)
  for (let i = 0; i < tables; i++) {
    const record = 12 + i * 16
    if (bytes.toString('latin1', record, record + 4) !== 'name') continue
    const start = bytes.readUInt32BE(record + 8)
    const end = start + bytes.readUInt32BE(record + 12)
    for (const [from, to] of [
      ['Lato', FAMILY],
      ['\0L\0a\0t\0o', `\0${[...FAMILY].join('\0')}`]
    ] as const) {
      const needle = Buffer.from(from, 'latin1')
      for (let at = bytes.indexOf(needle, start); at >= 0 && at < end; at = bytes.indexOf(needle, at + 1))
        bytes.write(to, at, 'latin1')
    }
  }
  const path = join(dir, 'Qato-Regular.ttf')
  writeFileSync(path, bytes)
  return path
}

/** BaseFont names of a PDF's top-level fonts. */
async function pdfFontNames(path: string): Promise<string[]> {
  const doc = await PDFDocument.load(readFileSync(path))
  const names: string[] = []
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFDict) || object.get(PDFName.of('Type'))?.toString() !== '/Font') continue
    if (object.get(PDFName.of('Subtype'))?.toString() === '/CIDFontType2') continue
    const base = object.get(PDFName.of('BaseFont'))
    if (base) names.push(base.toString())
  }
  return names
}

async function exportPdf(app: ElectronApplication, window: Page, out: string): Promise<void> {
  await stubSaveDialog(app, out)
  await window.keyboard.press('Control+e')
  const dialog = window.getByRole('dialog')
  await dialog.getByLabel('Format').selectOption('pdf')
  // The fresh profile has no OCR model; searchable export would stop to offer its download.
  await dialog.getByLabel(/Make scanned pages searchable/).uncheck()
  await dialog.getByRole('button', { name: 'Export' }).click()
  await expect.poll(() => existsSync(out), { timeout: 120_000 }).toBe(true)
  await expect(window.getByTestId('task-bar')).toBeHidden({ timeout: 120_000 })
}

const project = join(dir, 'with-font.cmsp')

test('adds a font file, uses it, and keeps it with the project and the PDF', async () => {
  const { app, window } = await launchApp()
  try {
    const source = join(dir, 'letter.pdf')
    writeFileSync(source, makePdf(['A letter']))
    await openViaMain(app, source)
    await expect(window.getByTestId('doc-name')).toHaveText('letter')

    const box = await window.getByTestId('canvas').boundingBox()
    if (!box) throw new Error('canvas not visible')
    await window.keyboard.press('t')
    await window.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect(window.locator('textarea').first()).toBeFocused()
    await window.keyboard.type('Written in an added font')
    await window.keyboard.press('Escape')

    await stubOpenDialog(app, makeTestFont())
    const font = window.getByTestId('text-bar').getByLabel('Font', { exact: true })
    await font.selectOption('Add font file…')
    await expect(font).toHaveValue(FAMILY)
    expect(
      await window.evaluate(
        (f) =>
          [...document.fonts].some((face) => face.family.replace(/"/g, '') === f && face.status === 'loaded'),
        FAMILY
      )
    ).toBe(true)

    // Settings lists it in the font library.
    await window.getByRole('button', { name: 'Settings' }).click()
    await expect(window.getByTestId('added-font')).toContainText(FAMILY)
    await window.getByRole('button', { name: 'Done' }).click()

    await stubSaveDialog(app, project)
    await window.keyboard.press('Control+Shift+s')
    await expect.poll(() => existsSync(project)).toBe(true)
    const zip = unzipSync(readFileSync(project))
    const manifest = JSON.parse(strFromU8(zip['manifest.json'] as Uint8Array)) as { schemaVersion: number }
    const doc = JSON.parse(strFromU8(zip['document.json'] as Uint8Array)) as {
      fonts: { family: string; assetId: string }[]
      pages: { layers: Record<string, unknown>[] }[]
    }
    expect(manifest.schemaVersion).toBe(2)
    expect(doc.fonts).toHaveLength(1)
    expect(doc.fonts[0]?.family).toBe(FAMILY)
    expect(zip[`assets/${doc.fonts[0]?.assetId}.ttf`]).toBeDefined()
    expect(doc.pages[0]?.layers.find((l) => l['text'] === 'Written in an added font')).toMatchObject({
      fontFamily: FAMILY
    })
  } finally {
    await closeApp(app)
  }
})

test('opens the project on a PC without the font and exports it embedded', async () => {
  // A fresh profile: its font library is empty, so the font can only come from the project.
  const { app, window } = await launchApp()
  try {
    await openViaMain(app, project)
    await expect(window.getByTestId('doc-name')).toHaveText('letter')
    expect(
      await window.evaluate(
        (f) =>
          [...document.fonts].some((face) => face.family.replace(/"/g, '') === f && face.status === 'loaded'),
        FAMILY
      )
    ).toBe(true)

    const out = join(dir, 'with-font.pdf')
    await exportPdf(app, window, out)
    expect((await pdfFontNames(out)).some((name) => name.includes(FAMILY))).toBe(true)
  } finally {
    await closeApp(app)
  }
})
