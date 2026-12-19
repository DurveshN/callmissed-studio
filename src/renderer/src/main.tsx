import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { ensurePageFonts } from './features/fonts/load-fonts'
import { loadFontLibrary } from './features/fonts/added-fonts'
import './app/global.css'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

// Added fonts register in the background; a project's own copies are registered when it opens.
void loadFontLibrary().catch((error: unknown) => console.error('Failed to load added fonts', error))

// Bundled fonts load from local files in milliseconds; text layout must not be measured before them.
void ensurePageFonts()
  .catch((error: unknown) => console.error('Failed to load bundled fonts', error))
  .finally(() =>
    createRoot(root).render(
      <StrictMode>
        <App />
      </StrictMode>
    )
  )
