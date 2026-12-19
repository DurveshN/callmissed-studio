import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FontLibrary, inspectFont } from '../../src/main/services/font-library'

const FONTS = join(__dirname, '../../src/renderer/public/fonts')
const LATO = join(FONTS, 'lato/Lato-Regular.ttf')
const LATO_BOLD = join(FONTS, 'lato/Lato-Bold.ttf')
const CAVEAT = join(FONTS, 'caveat/Caveat[wght].ttf')

/** A copy of `src` whose OS/2 fsType says "restricted licence embedding". */
function restrictedCopy(src: string, dest: string): void {
  const bytes = readFileSync(src)
  const tables = bytes.readUInt16BE(4)
  for (let i = 0; i < tables; i++) {
    const record = 12 + i * 16
    if (bytes.toString('latin1', record, record + 4) === 'OS/2') {
      const fsType = bytes.readUInt32BE(record + 8) + 8
      bytes.writeUInt16BE(0x0002, fsType)
    }
  }
  writeFileSync(dest, bytes)
}

describe('inspectFont', () => {
  it('reads a static face', () => {
    expect(inspectFont(readFileSync(LATO))).toEqual({
      family: 'Lato',
      weight: 400,
      italic: false,
      embeddable: true,
      mime: 'font/ttf'
    })
    expect(inspectFont(readFileSync(LATO_BOLD)).weight).toBe(700)
  })

  it('reads a variable face as a weight range', () => {
    expect(inspectFont(readFileSync(CAVEAT))).toMatchObject({ family: 'Caveat', weight: [400, 700] })
  })

  it('refuses files that are not single fonts', () => {
    expect(() => inspectFont(new TextEncoder().encode('hello world'))).toThrow(/not a TrueType/)
    expect(() => inspectFont(new TextEncoder().encode('ttcf....'))).toThrow(/collections/)
    expect(() => inspectFont(new TextEncoder().encode('wOF2....'))).toThrow(/Web fonts/)
  })
})

// fontkit's first use is slow when every test file runs at once.
describe('FontLibrary', { timeout: 20_000 }, () => {
  let dir: string
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'studio-fonts-'))
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  const library = (known: (family: string) => boolean = () => false) =>
    new FontLibrary(join(dir, 'lib'), known)

  it('adds, lists, reads and removes faces', async () => {
    const lib = library()
    const face = await lib.add(LATO)
    expect(face).toMatchObject({ family: 'Lato', weight: 400, bytes: readFileSync(LATO).byteLength })
    expect(face.id).toMatch(/^[0-9a-f]{64}$/)
    expect(await lib.read(face.id)).toEqual(new Uint8Array(readFileSync(LATO)))

    // A fresh instance reads the saved index.
    expect(await library().list()).toEqual([face])

    await lib.remove(face.id)
    expect(await lib.list()).toEqual([])
    expect(await library().list()).toEqual([])
    await expect(lib.read(face.id)).rejects.toThrow(/not in the font library/)
  })

  it('adds the same file once', async () => {
    const lib = library()
    const a = await lib.add(LATO)
    const b = await lib.add(LATO)
    expect(b).toEqual(a)
    expect(await lib.list()).toHaveLength(1)
  })

  it('keeps several faces of one family', async () => {
    const lib = library()
    await lib.add(LATO)
    await lib.add(LATO_BOLD)
    expect((await lib.list()).map((f) => f.weight)).toEqual([400, 700])
  })

  it('refuses a family the app already offers', async () => {
    await expect(library((f) => f === 'Lato').add(LATO)).rejects.toThrow(/already available/)
  })

  it('marks fonts that forbid embedding', async () => {
    const restricted = join(dir, 'restricted.ttf')
    restrictedCopy(LATO, restricted)
    expect((await library().add(restricted)).embeddable).toBe(false)
  })

  it('reports unreadable paths', async () => {
    await expect(library().add(join(dir, 'missing.ttf'))).rejects.toThrow(/could not be read/)
  })
})
