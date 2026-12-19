import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import fontkit from '@cantoo/fontkit'
import { z } from 'zod'
import { LibraryFace, MAX_FONT_BYTES, type AddedFace, type FontMime } from '@shared/fonts/added'
import { StudioError } from '@shared/ipc/result'
import { writeFileAtomic } from './fs-utils'

const INDEX = 'fonts.json'
const Index = z.array(LibraryFace)

interface ParsedFont {
  familyName: string | null
  characterSet: number[]
  italicAngle: number
  variationAxes: Record<string, { min: number; max: number }>
  getName(key: string): string | null
  'OS/2'?: { usWeightClass: number; fsType: { noEmbedding: boolean }; fsSelection: { italic: boolean } }
}

const invalid = (message: string) => new StudioError('INVALID_INPUT', message)

/** The font format from the file's first four bytes; collections and web fonts are refused. */
function fontMime(bytes: Uint8Array): FontMime {
  const tag = String.fromCharCode(...bytes.subarray(0, 4))
  if (tag === 'OTTO') return 'font/otf'
  if (tag === '\0\x01\0\0' || tag === 'true') return 'font/ttf'
  if (tag === 'ttcf')
    throw invalid('Font collections (.ttc) are not supported yet. Use a single .ttf or .otf file.')
  if (tag === 'wOFF' || tag === 'wOF2')
    throw invalid('Web fonts (.woff, .woff2) are not supported. Use a .ttf or .otf file.')
  throw invalid('This file is not a TrueType or OpenType font.')
}

/** Reads what the app needs from a font file; throws a user-facing error for anything unusable. */
export function inspectFont(bytes: Uint8Array): Omit<AddedFace, 'id'> {
  const mime = fontMime(bytes)
  let font: ParsedFont
  try {
    font = fontkit.create(bytes as Buffer) as unknown as ParsedFont
  } catch {
    throw invalid('This font file is damaged and cannot be read.')
  }
  // The typographic family groups weights that the legacy family name splits ("Font SemiBold").
  const family = (font.getName('preferredFamily') ?? font.familyName ?? '').trim()
  if (!family) throw invalid('This font has no family name.')
  if (font.characterSet.length === 0) throw invalid('This font has no characters it can draw.')
  const os2 = font['OS/2']
  const axis = font.variationAxes['wght']
  const weight: AddedFace['weight'] = axis
    ? [Math.round(axis.min), Math.round(axis.max)]
    : Math.min(1000, Math.max(1, os2?.usWeightClass || 400))
  return {
    family: family.slice(0, 200),
    weight,
    italic: Boolean(os2?.fsSelection.italic) || font.italicAngle !== 0,
    // fsType bit 1 is "Restricted License embedding": the font must not be embedded in documents.
    embeddable: !os2?.fsType.noEmbedding,
    mime
  }
}

/**
 * The user's added fonts: `<dir>/<sha256>.<ttf|otf>` plus an index. A face is identified by its
 * file's SHA-256, so the same file added twice is one face.
 */
export class FontLibrary {
  private index: Promise<LibraryFace[]> | null = null

  constructor(
    private readonly dir: string,
    /** Families the app already offers (included and Windows fonts); an added font may not shadow them. */
    private readonly isKnownFamily: (family: string) => boolean
  ) {}

  list(): Promise<LibraryFace[]> {
    this.index ??= this.load()
    return this.index
  }

  async add(path: string): Promise<LibraryFace> {
    const size = (await stat(path).catch(() => null))?.size
    if (size === undefined) throw invalid('The font file could not be read.')
    if (size > MAX_FONT_BYTES) throw invalid('This font file is larger than 64 MB.')
    const bytes = new Uint8Array(await readFile(path))
    const info = inspectFont(bytes)
    if (this.isKnownFamily(info.family))
      throw invalid(`“${info.family}” is already available in the font list.`)

    const id = createHash('sha256').update(bytes).digest('hex')
    const faces = await this.list()
    const existing = faces.find((f) => f.id === id)
    if (existing) return existing
    const face: LibraryFace = { id, ...info, bytes: bytes.byteLength }
    await mkdir(this.dir, { recursive: true })
    await writeFileAtomic(this.file(face), bytes)
    await this.save([...faces, face])
    return face
  }

  async remove(id: string): Promise<void> {
    const faces = await this.list()
    const face = faces.find((f) => f.id === id)
    if (!face) return
    await this.save(faces.filter((f) => f.id !== id))
    await rm(this.file(face), { force: true })
  }

  async read(id: string): Promise<Uint8Array> {
    const face = (await this.list()).find((f) => f.id === id)
    if (!face) throw invalid('That font is not in the font library.')
    return new Uint8Array(await readFile(this.file(face)))
  }

  private file(face: Pick<LibraryFace, 'id' | 'mime'>): string {
    return join(this.dir, `${face.id}.${face.mime === 'font/otf' ? 'otf' : 'ttf'}`)
  }

  private async load(): Promise<LibraryFace[]> {
    const path = join(this.dir, INDEX)
    if (!existsSync(path)) return []
    try {
      // Faces whose file went missing are dropped rather than failing the whole list.
      return Index.parse(JSON.parse(await readFile(path, 'utf8'))).filter((f) => existsSync(this.file(f)))
    } catch {
      return []
    }
  }

  private async save(faces: LibraryFace[]): Promise<void> {
    this.index = Promise.resolve(faces)
    await writeFileAtomic(join(this.dir, INDEX), JSON.stringify(faces))
  }
}
