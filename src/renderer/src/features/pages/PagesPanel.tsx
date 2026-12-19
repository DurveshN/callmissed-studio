import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Copy,
  FilePlus2,
  FileUp,
  MoreHorizontal,
  RotateCcw,
  RotateCw,
  Trash2
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { pdfAssetOf, type Page, type StudioDocument } from '@shared/document/model'
import { useAssetImage } from '../assets/asset-cache'
import { usePdfPage } from '../assets/pdf'
import { useDocumentStore } from '../document/store'
import { rotatePage } from '../page-geometry/page-ops'
import { openContextMenu } from '../../ui/context-menu'
import { i18n } from '../../i18n'
import ui from '../../ui/ui.module.css'
import { deletePage, duplicatePage, insertBlankPage, insertPagesFromFiles, movePage } from './page-ops'
import styles from './PagesPanel.module.css'

const THUMB_PX_PER_POINT = 0.25

function Thumbnail({ doc, page }: { doc: StudioDocument; page: Page }) {
  const bg = page.background
  const image = useAssetImage(doc.id, bg.kind === 'image' ? bg.assetId : null)
  const canvas = usePdfPage(
    doc.id,
    bg.kind === 'pdf' ? pdfAssetOf(doc, bg) : null,
    bg.kind === 'pdf' ? bg.pageIndex : null,
    THUMB_PX_PER_POINT
  )
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const target = ref.current
    const source = canvas ?? image
    const ctx = target?.getContext('2d')
    if (!target || !source || !ctx) return
    ctx.clearRect(0, 0, target.width, target.height)
    ctx.drawImage(source, 0, 0, target.width, target.height)
  }, [canvas, image])

  const width = 120
  return (
    <canvas
      ref={ref}
      className={styles.thumb}
      width={width}
      height={Math.round((width * page.height) / page.width)}
    />
  )
}

function openPageMenu(x: number, y: number, pageId: string, index: number, count: number): void {
  const activate = () => useDocumentStore.getState().setActivePage(pageId)
  openContextMenu(x, y, [
    {
      label: i18n.t('pages.menu.insertAfter'),
      icon: <FileUp size={16} />,
      onSelect: () => void insertPagesFromFiles(index + 1)
    },
    {
      label: i18n.t('pages.menu.blankAfter'),
      icon: <FilePlus2 size={16} />,
      onSelect: () => insertBlankPage(index)
    },
    {
      label: i18n.t('pages.menu.duplicate'),
      icon: <Copy size={16} />,
      onSelect: () => duplicatePage(pageId)
    },
    'separator',
    {
      label: i18n.t('pages.menu.moveToStart'),
      icon: <ArrowUpToLine size={16} />,
      disabled: index === 0,
      onSelect: () => movePage(pageId, 0)
    },
    {
      label: i18n.t('pages.menu.moveUp'),
      icon: <ArrowUp size={16} />,
      disabled: index === 0,
      onSelect: () => movePage(pageId, index - 1)
    },
    {
      label: i18n.t('pages.menu.moveDown'),
      icon: <ArrowDown size={16} />,
      disabled: index === count - 1,
      onSelect: () => movePage(pageId, index + 1)
    },
    {
      label: i18n.t('pages.menu.moveToEnd'),
      icon: <ArrowDownToLine size={16} />,
      disabled: index === count - 1,
      onSelect: () => movePage(pageId, count - 1)
    },
    'separator',
    {
      label: i18n.t('pages.menu.rotateLeft'),
      icon: <RotateCcw size={16} />,
      onSelect: () => {
        activate()
        void rotatePage(false)
      }
    },
    {
      label: i18n.t('pages.menu.rotateRight'),
      icon: <RotateCw size={16} />,
      onSelect: () => {
        activate()
        void rotatePage(true)
      }
    },
    'separator',
    {
      label: i18n.t('pages.menu.delete'),
      icon: <Trash2 size={16} />,
      danger: true,
      disabled: count <= 1,
      onSelect: () => deletePage(pageId)
    }
  ])
}

/** Page list: click to show a page, drag to reorder, right-click (or ⋯) for page actions. */
export function PagesPanel() {
  const { t } = useTranslation()
  const doc = useDocumentStore((s) => s.doc)
  const activePageId = useDocumentStore((s) => s.activePageId)
  const setActivePage = useDocumentStore((s) => s.setActivePage)
  const [dragged, setDragged] = useState<string | null>(null)
  const [dropAt, setDropAt] = useState<number | null>(null)
  if (!doc) return null
  const count = doc.pages.length
  const activeIndex = Math.max(
    0,
    doc.pages.findIndex((p) => p.id === activePageId)
  )

  return (
    <div className={styles.panel}>
      <div className={styles.toolbar}>
        <button
          className={ui.button}
          title={t('pages.panel.insertTitle')}
          onClick={() => void insertPagesFromFiles(activeIndex + 1)}
        >
          <FileUp size={14} /> {t('pages.panel.insert')}
        </button>
        <button
          className={ui.button}
          title={t('pages.panel.blankTitle')}
          onClick={() => insertBlankPage(activeIndex)}
        >
          <FilePlus2 size={14} /> {t('pages.panel.blank')}
        </button>
      </div>
      <p className={styles.hint}>{t('pages.panel.hint')}</p>
      <ol className={styles.list}>
        {doc.pages.map((page, i) => (
          <li
            key={page.id}
            data-testid="page-item"
            data-drop={
              dropAt === i
                ? dragged && doc.pages.findIndex((p) => p.id === dragged) < i
                  ? 'after'
                  : 'before'
                : undefined
            }
            className={styles.item}
            draggable
            onDragStart={(e) => {
              setDragged(page.id)
              e.dataTransfer.effectAllowed = 'move'
            }}
            onDragOver={(e) => {
              if (!dragged) return
              e.preventDefault()
              setDropAt(i)
            }}
            onDragEnd={() => {
              setDragged(null)
              setDropAt(null)
            }}
            onDrop={(e) => {
              e.preventDefault()
              if (dragged) movePage(dragged, i)
              setDragged(null)
              setDropAt(null)
            }}
          >
            <button
              className={styles.page}
              data-active={page.id === activePageId}
              onClick={() => setActivePage(page.id)}
              onContextMenu={(e) => {
                e.preventDefault()
                openPageMenu(e.clientX, e.clientY, page.id, i, count)
              }}
              aria-label={t('pages.panel.page', { page: i + 1 })}
            >
              <Thumbnail doc={doc} page={page} />
              <span className={styles.number}>{i + 1}</span>
            </button>
            <button
              className={styles.more}
              aria-label={t('pages.panel.actions', { page: i + 1 })}
              onClick={(e) => {
                const box = e.currentTarget.getBoundingClientRect()
                openPageMenu(box.left, box.bottom, page.id, i, count)
              }}
            >
              <MoreHorizontal size={16} />
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}
