import { create } from 'zustand'
import type { DocumentFace } from '@shared/document/model'
import type { AddedFace, LibraryFace } from '@shared/fonts/added'
import type { Script } from '@shared/fonts/scripts'
import { call } from '../../lib/ipc'
import { useDocumentStore } from '../document/store'

/** What a registered face draws (added fonts and font pack faces). */
export interface FaceInfo {
  family: string
  weight: number | [number, number]
  italic: boolean
  /** Font pack faces name their scripts; added fonts have none. */
  scripts?: Script[]
}

/** A face ready to draw, with its bytes (the font-match worker registers its own copy). */
export interface LoadedFace {
  face: FaceInfo
  bytes: Uint8Array
}

interface AddedFontsState {
  /** The user's font library. */
  library: LibraryFace[]
  /** Families of the installed font packs (e.g. Noto Sans SC). */
  packFamilies: string[]
  /** Bumped when faces finish loading, so text measured before them is laid out again. */
  fontsVersion: number
}

export const useAddedFonts = create<AddedFontsState>()(() => ({
  library: [],
  packFamilies: [],
  fontsVersion: 0
}))

const loaded = new Map<string, Promise<LoadedFace>>()
const listeners = new Set<(face: LoadedFace) => void>()

/** Called for every face registered from now on, and for those already registered. */
export function onFaceLoaded(listener: (face: LoadedFace) => void): () => void {
  listeners.add(listener)
  for (const pending of loaded.values()) void pending.then(listener, () => undefined)
  return () => listeners.delete(listener)
}

/** Settles once every face registered so far has loaded (or failed). */
export const facesSettled = (): Promise<unknown> => Promise.allSettled([...loaded.values()])

/** Registers a face with the page once (by `key`), so text can use its family. */
function register(key: string, face: FaceInfo, read: () => Promise<Uint8Array>): Promise<LoadedFace> {
  let pending = loaded.get(key)
  if (!pending) {
    pending = read().then(async (bytes) => {
      const weight = Array.isArray(face.weight) ? `${face.weight[0]} ${face.weight[1]}` : String(face.weight)
      // From bytes, not a URL: nothing to fetch, and the CSP stays as it is.
      const fontFace = new FontFace(face.family, bytes as Uint8Array<ArrayBuffer>, {
        weight,
        style: face.italic ? 'italic' : 'normal'
      })
      document.fonts.add(await fontFace.load())
      const result = { face, bytes }
      for (const listener of listeners) listener(result)
      useAddedFonts.setState((s) => ({ fontsVersion: s.fontsVersion + 1 }))
      return result
    })
    pending.catch(() => loaded.delete(key))
    loaded.set(key, pending)
  }
  return pending
}

/**
 * Registers the faces of installed font packs (Noto CJK and other scripts). Called at startup and
 * whenever packs change; faces already registered are kept.
 */
export async function loadPackFonts(): Promise<void> {
  const faces = await call('fonts:packs')
  useAddedFonts.setState({ packFamilies: [...new Set(faces.map((f) => f.family))].sort() })
  await Promise.all(
    faces.map((f) =>
      register(
        `pack:${f.pack}/${f.file}`,
        { family: f.family, weight: f.weight, italic: false, scripts: f.scripts as Script[] },
        () => call('fonts:read-pack', { pack: f.pack, file: f.file })
      ).catch((error: unknown) => console.error(error))
    )
  )
}

const fromLibrary = (face: LibraryFace) => register(face.id, face, () => call('fonts:read', { id: face.id }))

/** Reads the font library and registers its faces (in the background; failures are logged). */
export async function loadFontLibrary(): Promise<void> {
  const library = await call('fonts:list')
  useAddedFonts.setState({ library })
  for (const face of library) fromLibrary(face).catch((error: unknown) => console.error(error))
}

/**
 * Asks for a font file, adds it to the library and registers it. Returns its family, or null when
 * the dialog was cancelled.
 */
export async function addFontFile(): Promise<string | null> {
  const face = await call('fonts:add')
  if (!face) return null
  useAddedFonts.setState({ library: await call('fonts:list') })
  await fromLibrary(face)
  return face.family
}

export async function removeLibraryFace(id: string): Promise<void> {
  await call('fonts:remove', { id })
  useAddedFonts.setState({ library: await call('fonts:list') })
}

/** Registers the faces a project carries (before its text is drawn). */
export async function registerDocumentFonts(docId: string, faces: readonly DocumentFace[]): Promise<void> {
  await Promise.all(
    faces.map((face) => register(face.id, face, () => call('asset:read', { docId, assetId: face.assetId })))
  )
}

const copying = new Map<string, Promise<void>>()

/**
 * Copies every library face of `family` that the open project does not carry yet into it, so the
 * project shows the same text on a PC without that font. Recorded outside undo (like AI results):
 * undoing the font change keeps the copy, which costs only file size.
 */
export function ensureFamilyInDocument(family: string): Promise<void> {
  const { doc, docId } = useDocumentStore.getState()
  if (!doc || !docId) return Promise.resolve()
  const key = `${docId}\n${family}`
  const pending =
    copying.get(key) ??
    (async () => {
      const carried = new Set((doc.fonts ?? []).map((f) => f.id))
      const missing = useAddedFonts
        .getState()
        .library.filter((f) => f.family === family && !carried.has(f.id))
      const copies: DocumentFace[] = []
      for (const { bytes: _size, ...face } of missing) {
        const assetId = crypto.randomUUID()
        await call('asset:write', {
          docId,
          assetId,
          mime: face.mime,
          bytes: await call('fonts:read', { id: face.id })
        })
        copies.push({ ...face, assetId })
      }
      if (!copies.length || useDocumentStore.getState().docId !== docId) return
      useDocumentStore.getState().record((d) => {
        for (const face of copies) d.assets[face.assetId] = { mime: face.mime }
        d.fonts = [...(d.fonts ?? []), ...copies]
      })
    })().finally(() => copying.delete(key))
  copying.set(key, pending)
  return pending
}

/** Families of added fonts: the project's own and the library's, sorted. */
export function addedFamilies(
  library: readonly AddedFace[],
  documentFaces: readonly AddedFace[] = []
): string[] {
  return [...new Set([...documentFaces, ...library].map((f) => f.family))].sort((a, b) => a.localeCompare(b))
}

/** Weights the faces of `family` can draw (variable ranges in steps of 100). */
export function addedWeights(faces: readonly AddedFace[], family: string): number[] {
  const weights = new Set<number>()
  for (const face of faces) {
    if (face.family !== family) continue
    if (Array.isArray(face.weight)) {
      for (let w = Math.ceil(face.weight[0] / 100) * 100; w <= face.weight[1]; w += 100) weights.add(w)
    } else weights.add(face.weight)
  }
  return [...weights].sort((a, b) => a - b)
}
