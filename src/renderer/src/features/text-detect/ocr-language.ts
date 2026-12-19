import type { StudioDocument } from '@shared/document/model'
import { isTextLanguagePack, type ModelId, type ModelStatus } from '@shared/ml/models'
import { useDocumentStore } from '../document/store'
import { modelActions, useModelsStore } from '../models/models-store'

/** The default recognizer (Chinese, English, Japanese) and the language packs, default first. */
export function textLanguages(statuses: readonly ModelStatus[]): ModelStatus[] {
  return statuses.filter(isTextLanguagePack).sort((a, b) => (a.id === 'ocr' ? -1 : b.id === 'ocr' ? 1 : 0))
}

/** The recognizer for `doc`: its own choice, else the last one chosen, else the default. */
export function ocrPackFor(doc: StudioDocument | null): ModelId {
  const { statuses, settings } = useModelsStore.getState()
  const known = (id: string | undefined) =>
    id !== undefined && statuses.some((s) => s.id === id && isTextLanguagePack(s))
  if (known(doc?.ocrPack)) return doc?.ocrPack as ModelId
  if (known(settings?.ocrPack)) return settings?.ocrPack as ModelId
  return 'ocr'
}

/** The recognizer to use when it must already be installed (e.g. searchable PDF export). */
export function installedOcrPackFor(doc: StudioDocument | null): ModelId {
  const pack = ocrPackFor(doc)
  return useModelsStore.getState().statuses.some((s) => s.id === pack && s.state === 'installed')
    ? pack
    : 'ocr'
}

/** Remembers the recognizer for the open document (outside undo) and as the default for new ones. */
export function chooseOcrPack(id: ModelId): void {
  useDocumentStore.getState().record((d) => {
    d.ocrPack = id
  })
  void modelActions.updateSettings({ ocrPack: id })
}
