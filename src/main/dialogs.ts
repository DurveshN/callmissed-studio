import { BrowserWindow, dialog, type FileFilter } from 'electron'
import { IMAGE_EXTENSIONS, OPENABLE_EXTENSIONS } from '@shared/file-types'
import { FONT_EXTENSIONS } from '@shared/fonts/added'
import { PROJECT_EXTENSION } from '@shared/project/format'
import { tMain } from './i18n'

function parent(): BrowserWindow | undefined {
  return BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
}

async function pickOne(filters: FileFilter[]): Promise<string | null> {
  const win = parent()
  const options = { properties: ['openFile' as const], filters }
  const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
  return result.canceled ? null : (result.filePaths[0] ?? null)
}

async function pickMany(filters: FileFilter[]): Promise<string[]> {
  const win = parent()
  const options = { properties: ['openFile' as const, 'multiSelections' as const], filters }
  const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
  return result.canceled ? [] : result.filePaths
}

async function pickSave(defaultPath: string, filters: FileFilter[]): Promise<string | null> {
  const win = parent()
  const options = { defaultPath, filters }
  const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
  return result.canceled || !result.filePath ? null : result.filePath
}

export const dialogs = {
  pickOpenFile: () =>
    pickOne([
      { name: tMain('main.filters.openable'), extensions: [...OPENABLE_EXTENSIONS] },
      { name: tMain('main.filters.project'), extensions: [PROJECT_EXTENSION] },
      { name: tMain('main.filters.images'), extensions: [...IMAGE_EXTENSIONS] },
      { name: tMain('main.filters.pdf'), extensions: ['pdf'] }
    ]),
  pickImage: () => pickOne([{ name: tMain('main.filters.images'), extensions: [...IMAGE_EXTENSIONS] }]),
  pickFont: () => pickOne([{ name: tMain('main.filters.fonts'), extensions: [...FONT_EXTENSIONS] }]),
  pickPages: () =>
    pickMany([
      { name: tMain('main.filters.pdfsAndImages'), extensions: ['pdf', ...IMAGE_EXTENSIONS] },
      { name: tMain('main.filters.pdf'), extensions: ['pdf'] },
      { name: tMain('main.filters.images'), extensions: [...IMAGE_EXTENSIONS] }
    ]),
  pickProjectSavePath: (suggestedName: string) =>
    pickSave(suggestedName, [{ name: tMain('main.filters.project'), extensions: [PROJECT_EXTENSION] }]),
  pickExportPath: (suggestedName: string, format: 'png' | 'jpeg' | 'webp' | 'pdf') => {
    const ext = format === 'jpeg' ? 'jpg' : format
    return pickSave(`${suggestedName}.${ext}`, [{ name: format.toUpperCase(), extensions: [ext] }])
  }
}
