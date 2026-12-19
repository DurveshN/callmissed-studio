import { describe, expect, it } from 'vitest'
import { cssFontStack, fontStack, lineScript, scriptsIn } from '../../src/shared/fonts/scripts'

describe('scripts', () => {
  it('finds the scripts of a line', () => {
    expect(lineScript('Hello world')).toBe('Latn')
    expect(lineScript('你好，世界')).toBe('Hani')
    expect(lineScript('こんにちは世界')).toBe('Jpan')
    expect(lineScript('안녕하세요')).toBe('Kore')
    expect(lineScript('Привет')).toBe('Cyrl')
    expect(scriptsIn('PDF 和图片')).toEqual(['Hani'])
  })

  it('builds the font stack: family, fonts for other scripts, last resort', () => {
    expect(fontStack('Inter', 'Hello')).toEqual(['Inter', 'Lato'])
    expect(fontStack('Inter', 'Hello 你好')[1]).toBe('Noto Sans SC')
    expect(fontStack('Noto Sans KR', '안녕')).toEqual(['Noto Sans KR', 'Malgun Gothic', 'Lato'])
    expect(cssFontStack(['Open Sans', 'Lato'])).toBe('"Open Sans", "Lato"')
  })
})
