import { PDF_RENDER_SCALE, type Page, type StudioDocument } from '@shared/document/model'
import type { OpenedProject, OpenedSource } from '@shared/ipc/contracts'
import { call } from '../../lib/ipc'
import { i18n } from '../../i18n'
import { clearAssetCache, loadAssetImage } from '../assets/asset-cache'
import { clearPdfCache, openPdf, pdfPageSizes } from '../assets/pdf'
import { getHistory, useDocumentStore } from '../document/store'
import { renderThumbnail } from '../export/render-page'
import { cancelDetect } from '../text-detect/detect'
import { flushAutosave } from './autosave'
import { registerDocumentFonts } from '../fonts/added-fonts'

async function documentFromSource(opened: OpenedSource): Promise<StudioDocument> {
  const name = opened.fileName.replace(/\.[^.]+$/, '') || i18n.t('app.untitled')
  const blankPage = (width: number, height: number): Omit<Page, 'background'> => ({
    id: crypto.randomUUID(),
    width,
    height,
    patches: [],
    layers: []
  })

  let pages: Page[]
  if (opened.mime === 'application/pdf') {
    const bytes = await call('asset:read', { docId: opened.docId, assetId: opened.sourceAssetId })
    const pdf = await openPdf(bytes)
    try {
      const sizes = await pdfPageSizes(pdf)
      pages = sizes.map((s, pageIndex) => ({
        ...blankPage(s.width * PDF_RENDER_SCALE, s.height * PDF_RENDER_SCALE),
        background: { kind: 'pdf', pageIndex }
      }))
    } finally {
      await pdf.loadingTask.destroy()
    }
  } else {
    const img = await loadAssetImage(opened.docId, opened.sourceAssetId)
    pages = [
      {
        ...blankPage(img.naturalWidth, img.naturalHeight),
        background: { kind: 'image', assetId: opened.sourceAssetId }
      }
    ]
  }

  return {
    id: opened.docId,
    name,
    source: {
      kind: opened.mime === 'application/pdf' ? 'pdf' : 'image',
      fileName: opened.fileName,
      assetId: opened.sourceAssetId
    },
    assets: { [opened.sourceAssetId]: { mime: opened.mime } },
    pages,
    createdAt: new Date().toISOString()
  }
}

/** Closes whatever is open (without saving). */
export async function closeDocument(): Promise<void> {
  cancelDetect()
  const { docId } = useDocumentStore.getState()
  useDocumentStore.getState().unload()
  clearAssetCache()
  clearPdfCache()
  if (docId) await call('workspace:close', { docId })
  await call('window:set-dirty', { dirty: false })
}

async function loadProject(opened: OpenedProject, dirty: boolean): Promise<void> {
  // Text is measured when it is first drawn, so the project's own fonts must be usable before that.
  await registerDocumentFonts(opened.docId, opened.document.fonts ?? []).catch((error: unknown) =>
    console.error('Failed to load the project fonts', error)
  )
  useDocumentStore.getState().load({
    docId: opened.docId,
    doc: opened.document,
    history: opened.history,
    projectPath: opened.projectPath,
    dirty
  })
}

/** Opens an image, PDF or .cmsp, replacing the current document. */
export async function openPath(path: string): Promise<void> {
  const opened = await call('workspace:open-path', { path })
  await closeDocument()
  if (opened.kind === 'project') {
    await loadProject(opened, false)
    return
  }
  try {
    const doc = await documentFromSource(opened)
    useDocumentStore.getState().load({
      docId: opened.docId,
      doc,
      history: { undo: [], redo: [] },
      projectPath: null,
      dirty: false
    })
    await call('workspace:autosave', { docId: opened.docId, document: doc, history: getHistory() })
  } catch (error) {
    await call('workspace:close', { docId: opened.docId })
    throw error
  }
}

export async function recoverDocument(docId: string): Promise<void> {
  await closeDocument()
  // Recovered work was never saved to its project file, so it starts dirty.
  await loadProject(await call('workspace:recover', { docId }), true)
}

/** Saves to the project file (asking for a path when needed). Returns false if cancelled. */
export async function saveDocument(saveAs = false): Promise<boolean> {
  const state = useDocumentStore.getState()
  if (!state.doc || !state.docId) return false
  await flushAutosave()
  const revision = state.revision
  const thumbnail = await renderThumbnail()
  const path = await call('project:save', {
    docId: state.docId,
    document: state.doc,
    history: getHistory(),
    thumbnail,
    saveAs
  })
  if (!path) return false
  // Only clean if nothing changed while the save was in flight.
  if (useDocumentStore.getState().revision === revision) useDocumentStore.getState().markSaved(path)
  else useDocumentStore.setState({ projectPath: path })
  return true
}
