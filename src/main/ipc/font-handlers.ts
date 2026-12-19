import { dialogs } from '../dialogs'
import type { FontLibrary } from '../services/font-library'
import { handle } from './router'

export function registerFontHandlers(library: FontLibrary): void {
  handle('fonts:list', () => library.list())
  handle('fonts:add', async () => {
    // The path never comes from the renderer: main asks the user and reads the file itself.
    const path = await dialogs.pickFont()
    return path ? library.add(path) : null
  })
  handle('fonts:remove', ({ id }) => library.remove(id))
  handle('fonts:read', ({ id }) => library.read(id))
}
