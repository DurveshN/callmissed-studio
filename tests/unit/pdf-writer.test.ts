import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { degrees, PDFDict, PDFDocument, PDFName, StandardFonts } from '@cantoo/pdf-lib'
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { beforeAll, describe, expect, it } from 'vitest'
import { FontFiles } from '../../src/main/services/font-files'
import { writePdf } from '../../src/main/services/pdf-writer'
import type { PdfPlan } from '../../src/shared/pdf/plan'
import { viewToPdf } from '../../src/shared/pdf/view-matrix'
import { ensureModelPack } from '../fixtures/models'

const IMAGE = '00000000-0000-4000-8000-0000000000a1'
const SOURCE = '00000000-0000-4000-8000-0000000000b1'
const OTHER = '00000000-0000-4000-8000-0000000000b2'
const poster = readFileSync('tests/fixtures/ocr-poster.png')
const fonts = new FontFiles([join(process.cwd(), 'src', 'renderer', 'public')])

const text = (over: Partial<Extract<PdfPlan['pages'][number]['layers'][number], { type: 'text' }>>) => ({
  type: 'text' as const,
  x: 40,
  y: 40,
  width: 400,
  height: 40,
  rotation: 0,
  opacity: 1,
  family: 'Inter',
  weight: 400,
  italic: false,
  color: '#112233',
  fontSize: 24,
  align: 'left' as const,
  lineAdvance: 28,
  baseline: 22,
  lines: [{ text: 'Hello', width: 60 }],
  ...over
})

async function source(): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const page = doc.addPage([400, 300])
  page.drawText('Original vector text', {
    x: 30,
    y: 250,
    size: 18,
    font: await doc.embedFont(StandardFonts.Helvetica)
  })
  page.setRotation(degrees(90))
  return doc.save()
}

/** A second PDF, inserted into the document. */
async function other(): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.addPage([200, 100]).drawText('Inserted document', {
    x: 10,
    y: 50,
    size: 12,
    font: await doc.embedFont(StandardFonts.Helvetica)
  })
  return doc.save()
}

async function read(bytes: Uint8Array) {
  const pdf = await getDocument({ data: bytes.slice(), useSystemFonts: false }).promise
  const pages = []
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i)
    const content = await page.getTextContent()
    pages.push({
      size: [page.view[2], page.view[3]],
      rotate: page.rotate,
      text: content.items.map((item) => ('str' in item ? item.str : '')).join(' ')
    })
  }
  return pages
}

let out: Awaited<ReturnType<typeof read>> = []
let bytes: Uint8Array = new Uint8Array()

beforeAll(async () => {
  const original = await source()
  // As in the app: pdf.js's viewport of the source page gives the view → PDF mapping.
  const sourceViewport = (
    await (await getDocument({ data: original.slice() }).promise).getPage(1)
  ).getViewport({
    scale: 1
  }).transform
  const plan: PdfPlan = {
    title: 'Test',
    images: { [IMAGE]: poster },
    pages: [
      {
        width: 800,
        height: 600,
        unit: 0.75,
        base: { kind: 'new' },
        background: null,
        patches: [],
        layers: [
          text({ lines: [{ text: 'Regular Inter', width: 150 }] }),
          text({ y: 100, weight: 700, lines: [{ text: 'Bold Inter outlines', width: 230 }] }),
          text({
            y: 160,
            family: 'Arial',
            weight: 700,
            italic: true,
            lines: [{ text: 'Arial Bold Italic', width: 200 }]
          }),
          text({
            y: 220,
            family: 'Anton',
            weight: 700,
            rotation: 30,
            lines: [{ text: 'Synthetic bold', width: 200 }]
          }),
          {
            type: 'image',
            x: 450,
            y: 300,
            width: 300,
            height: 225,
            rotation: -10,
            opacity: 0.8,
            assetId: IMAGE
          },
          {
            type: 'shape',
            shape: 'rect',
            x: 40,
            y: 400,
            width: 120,
            height: 80,
            rotation: 0,
            opacity: 1,
            fill: '#5b8def',
            stroke: '#111111',
            strokeWidth: 3
          },
          {
            type: 'shape',
            shape: 'ellipse',
            x: 200,
            y: 400,
            width: 120,
            height: 80,
            rotation: 15,
            opacity: 0.5,
            fill: '#ff000080',
            stroke: null,
            strokeWidth: 0
          },
          {
            type: 'shape',
            shape: 'line',
            x: 40,
            y: 520,
            width: 300,
            height: 0,
            rotation: 5,
            opacity: 1,
            fill: null,
            stroke: '#000000',
            strokeWidth: 4
          }
        ],
        ocr: [{ text: 'Scanned words here', cx: 400, cy: 570, width: 300, height: 30, angle: 0 }]
      },
      {
        // The rotated source page as displayed: 300 × 400 pt at 2 page units per point.
        width: 600,
        height: 800,
        unit: 0.5,
        base: { kind: 'copy', assetId: SOURCE, index: 0, toPdf: viewToPdf(sourceViewport, 400) },
        background: null,
        patches: [{ assetId: IMAGE, x: 10, y: 10, width: 100, height: 75 }],
        layers: [text({ lines: [{ text: 'Added on the copy', width: 200 }] })],
        ocr: []
      },
      {
        width: 400,
        height: 200,
        unit: 0.5,
        base: { kind: 'copy', assetId: OTHER, index: 0, toPdf: [1, 0, 0, 1, 0, 0] },
        background: null,
        patches: [],
        layers: [],
        ocr: []
      }
    ]
  }
  bytes = await writePdf(plan, {
    readAsset: async (id) => {
      const pdfs: Record<string, Uint8Array> = { [SOURCE]: original, [OTHER]: await other() }
      const found = pdfs[id]
      if (!found) throw new Error(`unexpected asset ${id}`)
      return found
    },
    fonts
  })
  if (process.env['PDF_OUT']) (await import('node:fs')).writeFileSync(process.env['PDF_OUT'], bytes)
  out = await read(bytes)
}, 60_000)

describe('PDF writer', () => {
  it('writes every page with its size, keeping copied pages as they were', () => {
    expect(out).toHaveLength(3)
    expect(out[0]?.size).toEqual([600, 450])
    expect(out[1]?.size).toEqual([400, 300])
    expect(out[1]?.rotate).toBe(90)
    // Pages can come from several PDFs.
    expect(out[2]?.size).toEqual([200, 100])
    expect(out[2]?.text).toContain('Inserted document')
  })

  it('writes text as searchable text: real fonts, outlined weights and invisible OCR text', () => {
    for (const s of [
      'Regular Inter',
      'Bold Inter outlines',
      'Arial Bold Italic',
      'Synthetic bold',
      'Scanned words here'
    ]) {
      expect(out[0]?.text).toContain(s)
    }
    expect(out[1]?.text).toContain('Original vector text')
    expect(out[1]?.text).toContain('Added on the copy')
  })

  it('embeds subset fonts rather than whole font files', () => {
    expect(bytes.byteLength).toBeLessThan(600_000)
  })
})

describe('PDF writer with added fonts', () => {
  const FONT_ASSET = '00000000-0000-4000-8000-0000000000f1'
  const lato = readFileSync(join(process.cwd(), 'src/renderer/public/fonts/lato/Lato-Regular.ttf'))
  const plan = (embeddable: boolean): PdfPlan => ({
    title: 'Added font',
    images: {},
    fonts: [
      {
        id: 'f'.repeat(64),
        family: 'My Added Font',
        weight: 400,
        italic: false,
        embeddable,
        mime: 'font/ttf',
        assetId: FONT_ASSET
      }
    ],
    pages: [
      {
        width: 400,
        height: 200,
        unit: 0.75,
        base: { kind: 'new' },
        background: null,
        patches: [],
        layers: [
          text({ family: 'My Added Font', lines: [{ text: 'From an added font', width: 200 }] }),
          text({ y: 100, family: 'My Added Font', lines: [{ text: 'Same font again', width: 200 }] })
        ],
        ocr: []
      }
    ]
  })
  const readAsset = async (id: string) => {
    if (id !== FONT_ASSET) throw new Error(`unexpected asset ${id}`)
    return new Uint8Array(lato)
  }

  /** BaseFont names of the PDF's top-level fonts (a Type0 font's descendant is not counted). */
  async function fontNames(pdf: Uint8Array): Promise<string[]> {
    const doc = await PDFDocument.load(pdf)
    const names: string[] = []
    for (const [, object] of doc.context.enumerateIndirectObjects()) {
      if (!(object instanceof PDFDict)) continue
      if (object.get(PDFName.of('Type'))?.toString() !== '/Font') continue
      if (object.get(PDFName.of('Subtype'))?.toString() === '/CIDFontType2') continue
      const base = object.get(PDFName.of('BaseFont'))
      if (base) names.push(base.toString())
    }
    return names
  }

  it('embeds the project font once and writes its text', async () => {
    const pdf = await writePdf(plan(true), { readAsset, fonts })
    expect((await read(pdf))[0]?.text).toContain('From an added font')
    const lato = (await fontNames(pdf)).filter((n) => n.includes('Lato'))
    // Both layers share one embedded font.
    expect(lato).toHaveLength(1)
  })

  it('refuses a font whose licence forbids embedding', async () => {
    await expect(writePdf(plan(false), { readAsset, fonts })).rejects.toThrow(/does not allow embedding/)
  })
})

describe('PDF writer with other scripts', () => {
  const pack = join(process.cwd(), '.cache/models/font-sc/NotoSansSC[wght].ttf')
  const withPack = new FontFiles(
    [join(process.cwd(), 'src', 'renderer', 'public')],
    undefined,
    undefined,
    () => [{ family: 'Noto Sans SC', path: pack, weight: [100, 900] }]
  )
  const plan: PdfPlan = {
    title: 'Chinese',
    images: {},
    pages: [
      {
        width: 400,
        height: 200,
        unit: 0.75,
        base: { kind: 'new' },
        background: null,
        patches: [],
        layers: [
          text({
            family: 'Inter',
            lines: [{ text: 'Hello 你好，世界', width: 200 }],
            fallbacks: ['Noto Sans SC', 'Lato']
          })
        ],
        ocr: [
          {
            text: '扫描的文字',
            cx: 200,
            cy: 150,
            width: 200,
            height: 30,
            angle: 0,
            fallbacks: ['Noto Sans SC']
          }
        ]
      }
    ]
  }

  beforeAll(async () => {
    await ensureModelPack('font-sc')
  }, 120_000)

  it('draws characters the family lacks with its fallback, and keeps them searchable', async () => {
    const pdf = await writePdf(plan, { readAsset: async () => new Uint8Array(), fonts: withPack })
    const page = (await read(pdf))[0]
    expect(page?.text).toContain('Hello')
    expect(page?.text).toContain('你好，世界')
    // Invisible OCR text in a font that has the characters.
    expect(page?.text).toContain('扫描的文字')
  }, 60_000)

  it('splits a line into runs by font only where needed', async () => {
    const pdf = await writePdf(
      { ...plan, pages: [{ ...(plan.pages[0] as PdfPlan['pages'][number]), ocr: [] }] },
      { readAsset: async () => new Uint8Array(), fonts: withPack }
    )
    const doc = await PDFDocument.load(pdf)
    const names: string[] = []
    for (const [, object] of doc.context.enumerateIndirectObjects()) {
      if (!(object instanceof PDFDict) || object.get(PDFName.of('Type'))?.toString() !== '/Font') continue
      if (object.get(PDFName.of('Subtype'))?.toString() === '/CIDFontType2') continue
      names.push(object.get(PDFName.of('BaseFont'))?.toString() ?? '')
    }
    expect(names.some((n) => n.includes('Inter'))).toBe(true)
    expect(names.some((n) => n.includes('NotoSansSC'))).toBe(true)
  }, 60_000)
})

describe('PDF writer with complex scripts', () => {
  const deva = join(process.cwd(), '.cache/models/font-deva/NotoSansDevanagari[wdth,wght].ttf')
  const fonts = new FontFiles(
    [join(process.cwd(), 'src', 'renderer', 'public')],
    undefined,
    undefined,
    () => [{ family: 'Noto Sans Devanagari', path: deva, weight: [100, 900] }]
  )

  beforeAll(async () => {
    await ensureModelPack('font-deva')
  }, 120_000)

  it('draws text with vowel signs as positioned outlines and keeps it searchable', async () => {
    const plan: PdfPlan = {
      title: 'Hindi',
      images: {},
      pages: [
        {
          width: 400,
          height: 200,
          unit: 0.75,
          base: { kind: 'new' },
          background: null,
          patches: [],
          layers: [text({ family: 'Noto Sans Devanagari', lines: [{ text: 'नमस्ते दुनिया', width: 200 }] })],
          ocr: []
        }
      ]
    }
    const pdf = await writePdf(plan, { readAsset: async () => new Uint8Array(), fonts })
    expect((await read(pdf))[0]?.text).toContain('नमस्ते दुनिया')
    // Outlines are vector paths in the page content, not glyphs of the embedded font.
    const page = await (await getDocument({ data: pdf.slice(), useSystemFonts: false }).promise).getPage(1)
    expect((await page.getOperatorList()).fnArray).toContain(OPS.constructPath)
  }, 60_000)
})
