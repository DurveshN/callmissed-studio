import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { packProject, unpackProject, type ProjectContents } from '../../src/main/services/project-file'
import type { DocumentFace } from '../../src/shared/document/model'
import { SCHEMA_VERSION, schemaFor } from '../../src/shared/project/format'
import { makeDocument, PNG_1PX } from './fixtures'

const face = (assetId: string): DocumentFace => ({
  id: 'a'.repeat(64),
  family: 'My Font',
  weight: 400,
  italic: false,
  embeddable: true,
  mime: 'font/ttf',
  assetId
})

function contents(): ProjectContents {
  const document = makeDocument()
  return {
    manifest: {
      format: 'cmsp',
      schemaVersion: SCHEMA_VERSION,
      appVersion: '0.1.0',
      createdAt: '2026-10-11T00:00:00.000Z',
      updatedAt: '2026-10-11T00:00:00.000Z'
    },
    document,
    history: { undo: [{ label: 'Add text', patches: [], inverse: [] }], redo: [] },
    thumbnail: PNG_1PX,
    assets: { [`${document.source.assetId}.png`]: PNG_1PX }
  }
}

describe('project file', () => {
  it('round-trips without loss', () => {
    const original = contents()
    const restored = unpackProject(packProject(original))
    expect(restored).toEqual(original)
  })

  it('rejects files that are not zips', () => {
    expect(() => unpackProject(strToU8('hello'))).toThrow(/Not a valid/)
  })

  it('rejects projects from a newer schema', () => {
    const c = contents()
    const bytes = packProject({ ...c, manifest: { ...c.manifest, schemaVersion: SCHEMA_VERSION + 1 } })
    expect(() => unpackProject(bytes)).toThrow(/newer version/)
  })

  it('rejects an invalid document', () => {
    const c = contents()
    const bytes = zipSync({
      'manifest.json': strToU8(JSON.stringify(c.manifest)),
      'document.json': strToU8(JSON.stringify({ ...c.document, pages: [] }))
    })
    expect(() => unpackProject(bytes)).toThrow(/document is invalid/)
  })

  it('saves schema 1 without added fonts and schema 2 with them', () => {
    const document = makeDocument()
    expect(schemaFor(document)).toBe(1)
    expect(schemaFor({ ...document, fonts: [] })).toBe(1)
    expect(schemaFor({ ...document, fonts: [face(document.source.assetId)] })).toBe(2)
  })

  it('round-trips a project with an added font', () => {
    const c = contents()
    const fontAsset = '11111111-1111-4111-8111-111111111111'
    const original: ProjectContents = {
      ...c,
      manifest: { ...c.manifest, schemaVersion: 2 },
      document: {
        ...c.document,
        assets: { ...c.document.assets, [fontAsset]: { mime: 'font/ttf' } },
        fonts: [face(fontAsset)]
      },
      assets: { ...c.assets, [`${fontAsset}.ttf`]: strToU8('font bytes') }
    }
    expect(unpackProject(packProject(original))).toEqual(original)
  })

  it('opens schema 1 projects', () => {
    const c = contents()
    const restored = unpackProject(packProject({ ...c, manifest: { ...c.manifest, schemaVersion: 1 } }))
    expect(restored.document).toEqual(c.document)
  })

  it('ignores unexpected and path-traversal entries', () => {
    const c = contents()
    const bytes = zipSync({
      'manifest.json': strToU8(JSON.stringify(c.manifest)),
      'document.json': strToU8(JSON.stringify(c.document)),
      '../evil.exe': strToU8('x'),
      'assets/../../evil.png': strToU8('x')
    })
    const restored = unpackProject(bytes)
    expect(restored.assets).toEqual({})
    expect(restored.history).toEqual({ undo: [], redo: [] })
  })
})
