import { create } from 'zustand'
import type { ModelId, ModelStatus } from '@shared/ml/models'
import type { Settings } from '@shared/settings'
import { call } from '../../lib/ipc'
import { i18n } from '../../i18n'
import { attempt, notify } from '../../ui/notify'

interface ModelsState {
  statuses: ModelStatus[]
  settings: Settings | null
  loaded: boolean
}

export const useModelsStore = create<ModelsState>()(() => ({ statuses: [], settings: null, loaded: false }))

/** Settles when the latest settings change has been applied by main (and the ML worker). */
let settingsApplied: Promise<unknown> = Promise.resolve()
export const whenSettingsApplied = (): Promise<unknown> => settingsApplied

/** Loads model statuses + settings and keeps them in sync with main; returns an unsubscribe function. */
export function startModelSync(): () => void {
  void Promise.all([call('models:list'), call('settings:get')])
    .then(([statuses, settings]) => useModelsStore.setState({ statuses, settings, loaded: true }))
    .catch((error: unknown) => notify.error(error, i18n.t('models.errors.status')))
  const offModels = window.studio.on('models:changed', (statuses) => useModelsStore.setState({ statuses }))
  const offSettings = window.studio.on('settings:changed', (settings) =>
    useModelsStore.setState({ settings })
  )
  const offGpu = window.studio.on('ml:gpu-failed', () => notify.info(i18n.t('models.gpuUnavailable')))
  return () => {
    offModels()
    offSettings()
    offGpu()
  }
}

export const modelActions = {
  download: (ids: ModelId[]) =>
    attempt(() => call('models:download', { ids }), i18n.t('models.errors.download')),
  cancel: (id: ModelId) => attempt(() => call('models:cancel', { id })),
  remove: (id: ModelId) => attempt(() => call('models:remove', { id }), i18n.t('models.errors.remove')),
  /** Applies the change immediately (so controls respond instantly) and reverts if saving fails. */
  updateSettings: async (patch: Partial<Settings>) => {
    const previous = useModelsStore.getState().settings
    if (previous) useModelsStore.setState({ settings: { ...previous, ...patch } })
    const applying = call('settings:update', patch)
    settingsApplied = applying.catch(() => undefined)
    try {
      useModelsStore.setState({ settings: await applying })
    } catch (error) {
      useModelsStore.setState({ settings: previous })
      notify.error(error, i18n.t('models.errors.settings'))
    }
  }
}

/** A file size in the interface language's number format ("1.5 GB", "240 MB", "12 KB"). */
export function formatBytes(bytes: number): string {
  const number = (value: number, digits: number) =>
    new Intl.NumberFormat(i18n.language, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    }).format(value)
  if (bytes >= 1024 ** 3) return `${number(bytes / 1024 ** 3, 1)} GB`
  if (bytes >= 1024 ** 2) return `${number(Math.round(bytes / 1024 ** 2), 0)} MB`
  return `${number(Math.max(1, Math.round(bytes / 1024)), 0)} KB`
}

/** A model pack's name in the interface language (packs this build has no translation for keep their own). */
export function packName(status: Pick<ModelStatus, 'id' | 'name'>): string {
  const key = `models.packs.${status.id}.name`
  return i18n.exists(key) ? i18n.t(key as 'models.packs.ocr.name') : status.name
}

export function packDescription(status: Pick<ModelStatus, 'id' | 'description'>): string {
  const key = `models.packs.${status.id}.description`
  return i18n.exists(key) ? i18n.t(key as 'models.packs.ocr.description') : status.description
}

/** What a text recognizer reads, e.g. "Chinese, English, Japanese" (its pack name if untranslated). */
export function languageName(status: Pick<ModelStatus, 'id' | 'name'>): string {
  const key = `models.languages.${status.id}`
  return i18n.exists(key) ? i18n.t(key as 'models.languages.ocr') : packName(status)
}

/** Packs grouped as the setup screen and Settings show them. */
export function packGroups(
  statuses: readonly ModelStatus[]
): { kind: ModelStatus['kind']; packs: ModelStatus[] }[] {
  return (['tool', 'ocr-language', 'font'] as const)
    .map((kind) => ({ kind, packs: statuses.filter((s) => s.kind === kind) }))
    .filter((g) => g.packs.length > 0)
}

export const isBusy = (s: ModelStatus) =>
  s.state === 'queued' || s.state === 'downloading' || s.state === 'verifying'
