import { Columns2, Download, ImagePlus, Trash2, Wallpaper } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Generation } from '@shared/document/model'
import ui from '../../ui/ui.module.css'
import { useAssetImage } from '../assets/asset-cache'
import { useDocumentStore } from '../document/store'
import { useModelName } from './ai-models'
import { ago, formatNumber } from './format'
import { compare } from './compare'
import { useGenerate } from './generate'
import { addAsLayer, deleteResult, exportResult, applyAsPage } from './results'
import { UsageView } from './UsageView'
import styles from './AiPanel.module.css'

function ModelName({ id }: { id: string }) {
  return <>{useModelName(id)}</>
}

function Thumbnail({ docId, assetId }: { docId: string; assetId: string }) {
  const image = useAssetImage(docId, assetId)
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || !image) return
    canvas.height = Math.round((canvas.width * image.naturalHeight) / image.naturalWidth)
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  }, [image])
  return <canvas ref={ref} className={styles.thumb} width={256} height={160} />
}

function ResultCard({
  docId,
  generation,
  pageNumber
}: {
  docId: string
  generation: Generation
  pageNumber: number | null
}) {
  const { t } = useTranslation()
  const latest = useGenerate((s) => s.latest === generation.id)
  return (
    <li className={styles.card} data-latest={latest} data-testid="ai-result">
      <Thumbnail docId={docId} assetId={generation.assetId} />
      <p className={styles.prompt} title={generation.revisedPrompt ?? generation.prompt}>
        {generation.prompt}
      </p>
      <p className={styles.meta}>
        <ModelName id={generation.model} /> · {ago(generation.createdAt)}
        {generation.credits
          ? ` · ${t('ai.credits', { count: generation.credits, credits: formatNumber(generation.credits) })}`
          : ''}
        {pageNumber ? ` · ${t('ai.results.page', { page: pageNumber })}` : ''}
      </p>
      <div className={styles.actions}>
        <button
          className={ui.iconButton}
          title={t('ai.results.compareTitle')}
          aria-label={t('ai.results.compare')}
          onClick={() => compare(generation.id)}
        >
          <Columns2 size={16} />
        </button>
        <button
          className={ui.iconButton}
          title={t('ai.results.useAsPage')}
          aria-label={t('ai.results.useAsPage')}
          onClick={() => void applyAsPage(generation)}
        >
          <Wallpaper size={16} />
        </button>
        <button
          className={ui.iconButton}
          title={t('ai.results.addAsLayer')}
          aria-label={t('ai.results.addAsLayer')}
          onClick={() => void addAsLayer(generation)}
        >
          <ImagePlus size={16} />
        </button>
        <button
          className={ui.iconButton}
          title={t('ai.results.export')}
          aria-label={t('ai.results.export')}
          onClick={() => void exportResult(generation)}
        >
          <Download size={16} />
        </button>
        <span className={styles.spacer} />
        <button
          className={ui.iconButton}
          title={t('common.delete')}
          aria-label={t('common.delete')}
          onClick={() => void deleteResult(generation)}
        >
          <Trash2 size={16} />
        </button>
      </div>
    </li>
  )
}

/** AI tab: this project's results (newest first) and, under Usage, spending and account history. */
export function AiPanel() {
  const { t } = useTranslation()
  const [view, setView] = useState<'results' | 'usage'>('results')
  const docId = useDocumentStore((s) => s.docId)
  const generations = useDocumentStore((s) => s.doc?.generations)
  const pages = useDocumentStore((s) => s.doc?.pages)
  if (!docId) return null
  const list = [...(generations ?? [])].reverse()
  const multiPage = (pages?.length ?? 0) > 1

  return (
    <div className={styles.panel}>
      <div className={styles.switch} role="tablist" aria-label={t('ai.panel.label')}>
        {(['results', 'usage'] as const).map((v) => (
          <button
            key={v}
            role="tab"
            aria-selected={view === v}
            className={styles.switchButton}
            onClick={() => setView(v)}
          >
            {v === 'results' ? t('ai.panel.results') : t('ai.panel.usage')}
          </button>
        ))}
      </div>
      {view === 'usage' ? (
        <UsageView />
      ) : list.length === 0 ? (
        <p className={styles.empty}>{t('ai.panel.empty')}</p>
      ) : (
        <ul className={styles.list}>
          {list.map((g) => {
            const index = pages?.findIndex((p) => p.id === g.pageId) ?? -1
            return (
              <ResultCard
                key={g.id}
                docId={docId}
                generation={g}
                pageNumber={multiPage && index >= 0 ? index + 1 : null}
              />
            )
          })}
        </ul>
      )}
    </div>
  )
}
