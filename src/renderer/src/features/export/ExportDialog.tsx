import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { commands } from '../commands/commands'
import { selectActivePage, useDocumentStore } from '../document/store'
import { parsePageRange } from '../pages/page-range'
import type { ExportFormat } from './render-page'
import { Field } from '../../ui/fields'
import ui from '../../ui/ui.module.css'
import styles from './ExportDialog.module.css'

const SCALES = [0.5, 1, 2, 3]

export function ExportDialog({ onClose }: { onClose(): void }) {
  const { t } = useTranslation()
  const page = useDocumentStore(selectActivePage)
  const [format, setFormat] = useState<ExportFormat | 'pdf'>('png')
  const [searchable, setSearchable] = useState(true)
  const [flatten, setFlatten] = useState(true)
  const fromPdf = useDocumentStore((s) => s.doc?.pages.some((p) => p.background.kind === 'pdf') ?? false)
  const pageCount = useDocumentStore((s) => s.doc?.pages.length ?? 0)
  const pageIndex = useDocumentStore((s) => s.doc?.pages.findIndex((p) => p.id === s.activePageId) ?? 0)
  const [which, setWhich] = useState<'all' | 'current' | 'range'>('all')
  const [range, setRange] = useState('')
  const [scale, setScale] = useState(1)
  const [quality, setQuality] = useState(92)
  const [busy, setBusy] = useState(false)
  if (!page) return null
  const pages =
    which === 'all' ? undefined : which === 'current' ? [pageIndex] : parsePageRange(range, pageCount)
  const invalid = format === 'pdf' && pages === null

  const run = async () => {
    if (format === 'pdf') {
      if (pages === null) return
      // The PDF export shows its own progress (and can take a while with text recognition).
      onClose()
      await commands.exportPdf(searchable, flatten, pages)
      return
    }
    setBusy(true)
    await commands.exportPage(format, scale, quality / 100)
    setBusy(false)
    onClose()
  }

  return (
    <div className={ui.backdrop} onMouseDown={onClose}>
      <div
        className={ui.dialog}
        role="dialog"
        aria-labelledby="export-title"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Escape') onClose()
        }}
      >
        <h2 id="export-title" className={ui.dialogTitle}>
          {format === 'pdf' ? t('export.dialog.titleDocument') : t('export.dialog.titlePage')}
        </h2>
        <div className={styles.form}>
          <Field label={t('export.dialog.format')}>
            <select
              className={ui.select}
              value={format}
              onChange={(e) => setFormat(e.target.value as ExportFormat | 'pdf')}
            >
              <option value="pdf">{t('export.dialog.formatPdf')}</option>
              <option value="png">{t('export.dialog.formatPng')}</option>
              <option value="jpeg">JPEG</option>
              <option value="webp">WebP</option>
            </select>
          </Field>
          {format === 'pdf' && pageCount > 1 && (
            <Field label={t('export.dialog.pages')}>
              <select
                className={ui.select}
                value={which}
                onChange={(e) => setWhich(e.target.value as typeof which)}
              >
                <option value="all">{t('export.dialog.allPages', { count: pageCount })}</option>
                <option value="current">{t('export.dialog.currentPage', { page: pageIndex + 1 })}</option>
                <option value="range">{t('export.dialog.choosePages')}</option>
              </select>
            </Field>
          )}
          {format === 'pdf' && pageCount > 1 && which === 'range' && (
            <Field label={t('export.dialog.pageNumbers', { count: pageCount })}>
              <input
                className={ui.input}
                value={range}
                placeholder={t('export.dialog.rangePlaceholder')}
                aria-invalid={invalid && range.trim() !== ''}
                autoFocus
                onChange={(e) => setRange(e.target.value)}
              />
            </Field>
          )}
          {format === 'pdf' && (
            <label className={styles.check}>
              <input type="checkbox" checked={searchable} onChange={(e) => setSearchable(e.target.checked)} />
              {t('export.dialog.searchable')}
            </label>
          )}
          {format === 'pdf' && fromPdf && (
            <label className={styles.check} title={t('export.dialog.removeReplacedTitle')}>
              <input type="checkbox" checked={flatten} onChange={(e) => setFlatten(e.target.checked)} />
              {t('export.dialog.removeReplaced')}
            </label>
          )}
          {format !== 'pdf' && (
            <Field label={t('export.dialog.size')}>
              <select className={ui.select} value={scale} onChange={(e) => setScale(Number(e.target.value))}>
                {SCALES.map((s) => (
                  <option key={s} value={s}>
                    {s}× — {Math.round(page.width * s)} × {Math.round(page.height * s)} px
                  </option>
                ))}
              </select>
            </Field>
          )}
          {format !== 'png' && format !== 'pdf' && (
            <Field label={t('export.dialog.quality', { quality })}>
              <input
                type="range"
                min={40}
                max={100}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
              />
            </Field>
          )}
        </div>
        <div className={ui.dialogActions}>
          <button className={ui.button} onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button className={ui.primaryButton} disabled={busy || invalid} onClick={() => void run()}>
            {t('export.dialog.export')}
          </button>
        </div>
      </div>
    </div>
  )
}
