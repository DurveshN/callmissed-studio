import { call } from '../../lib/ipc'
import { i18n } from '../../i18n'
import { confirm } from '../../ui/confirm'
import { attempt, notify } from '../../ui/notify'
import { loadAssetImage } from '../assets/asset-cache'
import { fitCentered, newImageLayer } from '../document/factories'
import { addLayer } from '../document/layer-ops'
import { selectActivePage, selectIsDirty, useDocumentStore } from '../document/store'
import { buildPdfPlan } from '../export/pdf-plan'
import { encodeActivePage, type ExportFormat } from '../export/render-page'
import { ensureModel } from '../models/ensure-model'
import { runTask } from '../tasks/task'
import { closeDocument, openPath, recoverDocument, saveDocument } from '../session/session'
import { useViewportStore } from '../canvas/viewport-store'

/** Asks to save unsaved work. Resolves false if the user cancelled. */
async function resolveUnsaved(): Promise<boolean> {
  if (!selectIsDirty(useDocumentStore.getState())) return true
  const choice = await confirm({
    title: i18n.t('editor.unsaved.title'),
    message: i18n.t('editor.unsaved.message', {
      name: useDocumentStore.getState().doc?.name ?? i18n.t('editor.unsaved.document')
    }),
    choices: [
      { id: 'save', label: i18n.t('common.save') },
      { id: 'discard', label: i18n.t('editor.unsaved.discard') },
      { id: 'cancel', label: i18n.t('common.cancel') }
    ] as const,
    cancel: 'cancel'
  })
  if (choice === 'cancel') return false
  if (choice === 'save') return saveDocument()
  return true
}

export const commands = {
  async openDialog(): Promise<void> {
    await attempt(async () => {
      const path = await call('file:pick-open')
      if (path) await commands.openPath(path)
    })
  },

  async openPath(path: string): Promise<void> {
    await attempt(async () => {
      if (!(await resolveUnsaved())) return
      await openPath(path)
    }, i18n.t('editor.commands.openFailed'))
  },

  async recover(docId: string): Promise<void> {
    await attempt(() => recoverDocument(docId), i18n.t('editor.commands.recoverFailed'))
  },

  async discardRecovery(docId: string): Promise<void> {
    await attempt(() => call('workspace:discard', { docId }))
  },

  async save(saveAs = false): Promise<boolean> {
    let saved = false
    await attempt(async () => {
      saved = await saveDocument(saveAs)
      if (saved) notify.info(i18n.t('editor.commands.saved'))
    }, i18n.t('editor.commands.saveFailed'))
    return saved
  },

  async close(): Promise<void> {
    await attempt(async () => {
      if (await resolveUnsaved()) await closeDocument()
    })
  },

  /** Main asked to save before the window closes. */
  async saveAndClose(): Promise<void> {
    if (await commands.save()) await call('window:close-confirmed')
  },

  async insertImage(): Promise<void> {
    await attempt(async () => {
      const { docId } = useDocumentStore.getState()
      const page = selectActivePage(useDocumentStore.getState())
      if (!docId || !page) return
      const path = await call('file:pick-image')
      if (!path) return
      const imported = await call('workspace:import-image', { docId, path })
      const img = await loadAssetImage(docId, imported.assetId)
      const layer = newImageLayer(
        imported.assetId,
        imported.fileName.replace(/\.[^.]+$/, ''),
        fitCentered(img.naturalWidth, img.naturalHeight, page.width, page.height)
      )
      addLayer(layer, i18n.t('editor.commands.insertImage'), (d) => {
        d.assets[imported.assetId] = { mime: imported.mime }
      })
    }, i18n.t('editor.commands.insertImageFailed'))
  },

  async exportPage(format: ExportFormat, scale: number, quality: number): Promise<void> {
    await attempt(async () => {
      const { doc } = useDocumentStore.getState()
      if (!doc) return
      const bytes = await encodeActivePage(format, scale, quality)
      const page = doc.pages.findIndex((p) => p.id === useDocumentStore.getState().activePageId)
      const suffix = doc.pages.length > 1 ? `-page-${page + 1}` : ''
      const path = await call('export:save-image', { bytes, suggestedName: `${doc.name}${suffix}`, format })
      if (path) notify.info(i18n.t('editor.commands.exported'))
    }, i18n.t('editor.commands.exportFailed'))
  },

  /**
   * Exports the pages (all, or the 0-based `pages` in that order) as one PDF: original PDF pages keep
   * their vectors and text, edits are drawn over them, and (when `searchable`) pages without real
   * text get invisible recognized text.
   */
  async exportPdf(searchable: boolean, flattenEdited: boolean, pages?: number[]): Promise<void> {
    const { doc } = useDocumentStore.getState()
    if (!doc) return
    const path = await call('export:choose-pdf-path', { suggestedName: doc.name })
    if (!path) return
    const ocr = searchable && (await ensureModel('ocr', i18n.t('editor.commands.searchablePurpose')))
    await runTask(i18n.t('editor.commands.exportingPdf'), async (signal, report) => {
      const plan = await buildPdfPlan(doc, {
        searchable: ocr,
        flattenEdited,
        ...(pages ? { pages } : {}),
        signal,
        progress: (done, total) =>
          report((done / total) * 0.8, i18n.t('editor.commands.preparingPage', { done, total }))
      })
      report(0.85, i18n.t('editor.commands.writingPdf'))
      await call('export:write-pdf', {
        path,
        docId: doc.id,
        plan
      })
      notify.info(i18n.t('editor.commands.exported'))
    })
  },

  undo: () => useDocumentStore.getState().undo(),
  redo: () => useDocumentStore.getState().redo(),

  fit(): void {
    const page = selectActivePage(useDocumentStore.getState())
    if (page) useViewportStore.getState().fit(page.width, page.height)
  },
  zoomIn: () => useViewportStore.getState().zoomBy(1.25),
  zoomOut: () => useViewportStore.getState().zoomBy(0.8),
  actualSize: () => useViewportStore.getState().zoomTo(1)
}
