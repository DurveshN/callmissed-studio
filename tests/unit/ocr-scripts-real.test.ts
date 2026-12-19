import { InferenceSession } from 'onnxruntime-node'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseCharacterDict } from '../../src/ml/pipelines/ocr/dict'
import { runOcr, sessionInfer } from '../../src/ml/pipelines/ocr/ocr'
import { ensureModelPack } from '../fixtures/models'
import { readPng } from '../fixtures/png'

/**
 * Real recognizers on the non-Latin fixtures (rendered by tools/fixtures/make-script-fixtures.py).
 * Detection is always the default pack's; recognition comes from the language pack.
 */
async function read(fixture: string, recognizer: string): Promise<string[]> {
  const root = await ensureModelPack('ocr')
  await ensureModelPack(recognizer)
  const options = { executionProviders: ['cpu'], logSeverityLevel: 3 } as const
  const [det, rec] = await Promise.all([
    InferenceSession.create(join(root, 'ocr', 'det.onnx'), options),
    InferenceSession.create(join(root, recognizer, 'rec.onnx'), options)
  ])
  const dict = parseCharacterDict(readFileSync(join(root, recognizer, 'rec.yml'), 'utf8'))
  const lines = await runOcr(
    readPng(`tests/fixtures/${fixture}`),
    { det: sessionInfer(det), rec: sessionInfer(rec), dict },
    { progress: () => undefined, checkCancelled: () => undefined }
  )
  return lines.map((l) => l.text)
}

describe('OCR in other scripts (real models)', { timeout: 120_000 }, () => {
  it('reads Simplified Chinese with full-width punctuation and no stray spaces', async () => {
    expect((await read('cjk-poster.png', 'ocr')).sort()).toEqual(
      [
        '欢迎使用图片编辑器',
        '你好，世界！这是测试。',
        '支持 PDF 和图片（PNG、JPEG）',
        '限时优惠：每天营业'
      ].sort()
    )
  })

  it('reads Korean with the Korean language pack', async () => {
    expect((await read('korean-poster.png', 'ocr-ko')).sort()).toEqual(
      ['안녕하세요, 세계!', '한국어 텍스트 인식', 'PDF 편집기 2026', '매일 영업합니다'].sort()
    )
  })

  // One fixture per language pack (two lines each), read with that pack's recognizer.
  const packs: [string, string, string[]][] = [
    ['cyrillic-poster.png', 'ocr-cyrillic', ['Привет, мир!', 'Редактор изображений']],
    ['greek-poster.png', 'ocr-el', ['Καλημέρα κόσμε', 'Επεξεργασία εικόνας']],
    // The Latin recognizer reads the typographic apostrophe (’, drawn in the image) as ASCII '.
    ['latin-poster.png', 'ocr-latin', ["Éditeur d'images", 'Größe ändern, Übersicht']],
    ['devanagari-poster.png', 'ocr-devanagari', ['नमस्ते दुनिया', 'चित्र संपादक']],
    ['thai-poster.png', 'ocr-th', ['สวัสดีชาวโลก', 'โปรแกรมแก้ไขรูปภาพ']],
    ['tamil-poster.png', 'ocr-ta', ['வணக்கம் உலகம்', 'படத் திருத்தி']],
    ['telugu-poster.png', 'ocr-te', ['నమస్కారం ప్రపంచం', 'చిత్ర సవరణ']]
  ]
  for (const [fixture, pack, expected] of packs) {
    it(`reads ${fixture} with ${pack}`, async () => {
      expect((await read(fixture, pack)).sort()).toEqual([...expected].sort())
    })
  }
})
