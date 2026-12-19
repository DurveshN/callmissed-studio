import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { applyUiLanguage } from './i18n'
import { call } from './lib/ipc'
import { ensurePageFonts } from './features/fonts/load-fonts'
import { loadFontLibrary, loadPackFonts } from './features/fonts/added-fonts'
import { useModelsStore } from './features/models/models-store'
import './app/global.css'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

// Added fonts register in the background; a project's own copies are registered when it opens.
void loadFontLibrary().catch((error: unknown) => console.error('Failed to load added fonts', error))

// Font packs (Noto CJK and others) draw text in other scripts: load them before the first drawing,
// and again when a pack is installed or removed.
const packFonts = loadPackFonts().catch((error: unknown) => console.error('Failed to load font packs', error))
let installedFontPacks = ''
useModelsStore.subscribe((s) => {
  const ids = s.statuses
    .filter((p) => p.kind === 'font' && p.state === 'installed')
    .map((p) => p.id)
    .join()
  if (ids === installedFontPacks) return
  installedFontPacks = ids
  void loadPackFonts().catch((error: unknown) => console.error('Failed to load font packs', error))
})

// Settings changes (the language select, or another window) switch the language live.
useModelsStore.subscribe((s) => applyUiLanguage(s.settings?.uiLanguage))

// The first screen must already be in the chosen language.
const language = call('settings:get')
  .then((settings) => applyUiLanguage(settings.uiLanguage))
  .catch((error: unknown) => console.error('Failed to read the interface language', error))

// Bundled fonts load from local files in milliseconds; text layout must not be measured before them.
const fonts = ensurePageFonts().catch((error: unknown) =>
  console.error('Failed to load bundled fonts', error)
)

void Promise.all([language, fonts, packFonts]).finally(() =>
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>
  )
)
