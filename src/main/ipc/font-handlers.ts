import { dialogs } from '../dialogs'
import type { FontLibrary } from '../services/font-library'
import type { PackFonts } from '../services/pack-fonts'
import { handle } from './router'

export function registerFontHandlers(library: FontLibrary, packs: PackFonts): void {
  handle('fonts:list', () => library.list())
  handle('fonts:add', async () => {
    // The path never comes from the renderer: main asks the user and reads the file itself.
    const path = await dialogs.pickFont()
    return path ? library.add(path) : null
  })
  handle('fonts:remove', ({ id }) => library.remove(id))
  handle('fonts:read', ({ id }) => library.read(id))
  // Paths stay in main; the renderer only names a pack and one of its manifest files.
  handle('fonts:packs', () => packs.list().map(({ path: _path, ...face }) => face))
  handle('fonts:read-pack', ({ pack, file }) => packs.read(pack, file))
}
