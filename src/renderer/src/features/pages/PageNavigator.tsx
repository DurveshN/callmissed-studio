import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useDocumentStore } from '../document/store'
import ui from '../../ui/ui.module.css'
import { stepPage } from './page-ops'
import styles from './PageNavigator.module.css'

/** "‹ Page 2 of 6 ›" at the bottom of the canvas for documents with several pages. */
export function PageNavigator() {
  const { t } = useTranslation()
  const count = useDocumentStore((s) => s.doc?.pages.length ?? 0)
  const index = useDocumentStore((s) => s.doc?.pages.findIndex((p) => p.id === s.activePageId) ?? -1)
  if (count < 2) return null
  const current = Math.max(0, index)
  return (
    <nav className={styles.nav} aria-label={t('pages.navigator.label')} data-testid="page-navigator">
      <button
        className={ui.iconButton}
        aria-label={t('pages.navigator.previous')}
        title={t('pages.navigator.previous')}
        disabled={current === 0}
        onClick={() => stepPage(-1)}
      >
        <ChevronLeft size={16} />
      </button>
      <span className={styles.label}>{t('pages.navigator.position', { page: current + 1, count })}</span>
      <button
        className={ui.iconButton}
        aria-label={t('pages.navigator.next')}
        title={t('pages.navigator.next')}
        disabled={current === count - 1}
        onClick={() => stepPage(1)}
      >
        <ChevronRight size={16} />
      </button>
    </nav>
  )
}
