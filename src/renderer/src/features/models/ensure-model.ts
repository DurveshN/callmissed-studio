import type { ModelId } from '@shared/ml/models'
import { confirm } from '../../ui/confirm'
import { i18n, midSentence } from '../../i18n'
import { formatBytes, modelActions, packName, useModelsStore } from './models-store'

/**
 * Resolves true once model `id` is installed, offering to download it first (`purpose`, already
 * translated, completes "… needs the X model", e.g. "Detecting text"). `onDownload` receives download progress 0..1.
 * False if the user declines or the download fails.
 */
export async function ensureModel(
  id: ModelId,
  purpose: string,
  onDownload?: (progress: number) => void
): Promise<boolean> {
  const status = () => useModelsStore.getState().statuses.find((s) => s.id === id)
  const current = status()
  if (current?.state === 'installed') return true
  const name = current ? packName(current) : i18n.t('models.ensure.anyModel')
  const choice = await confirm({
    // Pack names read mid-sentence; the fallback ("AI") is an acronym and stays as written.
    title: i18n.t('models.ensure.title', { name: current ? midSentence(name) : name }),
    message: i18n.t('models.ensure.message', {
      purpose,
      name,
      size: formatBytes(current?.totalBytes ?? 0)
    }),
    choices: [
      { id: 'download', label: i18n.t('models.download') },
      { id: 'cancel', label: i18n.t('common.cancel') }
    ] as const,
    cancel: 'cancel'
  })
  if (choice === 'cancel') return false
  await modelActions.download([id])
  onDownload?.(0)
  return new Promise((resolve) => {
    const unsubscribe = useModelsStore.subscribe((state) => {
      const s = state.statuses.find((x) => x.id === id)
      if (!s) return
      onDownload?.(s.totalBytes ? s.receivedBytes / s.totalBytes : 0)
      if (s.state === 'installed' || s.state === 'error' || s.state === 'missing') {
        unsubscribe()
        resolve(s.state === 'installed')
      }
    })
  })
}
