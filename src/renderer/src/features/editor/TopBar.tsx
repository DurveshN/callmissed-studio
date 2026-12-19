import {
  Circle,
  Crop,
  Download,
  Eraser,
  FolderOpen,
  Hand,
  ImageMinus,
  ImagePlus,
  Maximize,
  Minus,
  MousePointer2,
  Plus,
  Redo2,
  ScanText,
  Save,
  Slash,
  Square,
  Type,
  Settings,
  Undo2,
  WandSparkles,
  X
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { useShallow } from 'zustand/react/shallow'
import { commands } from '../commands/commands'
import { selectIsDirty, useDocumentStore } from '../document/store'
import { useToolStore, type Tool } from '../tools/tool-store'
import { useViewportStore } from '../canvas/viewport-store'
import { useSettingsUi } from '../settings/settings-ui'
import { detectText } from '../text-detect/detect'
import { removeBackground } from '../remove-bg/remove-bg'
import { useDetectStore } from '../text-detect/detect-store'
import ui from '../../ui/ui.module.css'
import styles from './Editor.module.css'

type ToolButton = { tool: Tool; label: (t: TFunction) => string; key: string; icon: ReactNode }

const TOOLS: ToolButton[] = [
  { tool: 'select', label: (t) => t('editor.tools.select'), key: 'V', icon: <MousePointer2 size={18} /> },
  { tool: 'hand', label: (t) => t('editor.tools.hand'), key: 'H', icon: <Hand size={18} /> },
  { tool: 'text', label: (t) => t('editor.tools.text'), key: 'T', icon: <Type size={18} /> },
  { tool: 'rect', label: (t) => t('editor.tools.rect'), key: 'R', icon: <Square size={18} /> },
  { tool: 'ellipse', label: (t) => t('editor.tools.ellipse'), key: 'E', icon: <Circle size={18} /> },
  { tool: 'line', label: (t) => t('editor.tools.line'), key: 'L', icon: <Slash size={18} /> }
]

/** Tools that edit the pixels of the page or of an image layer. */
const PIXEL_TOOLS: ToolButton[] = [
  { tool: 'magic', label: (t) => t('editor.tools.magic'), key: 'W', icon: <WandSparkles size={18} /> },
  { tool: 'erase', label: (t) => t('editor.tools.erase'), key: 'B', icon: <Eraser size={18} /> },
  { tool: 'crop', label: (t) => t('editor.tools.crop'), key: 'C', icon: <Crop size={18} /> }
]

function IconButton(props: {
  label: string
  onClick(): void
  children: ReactNode
  pressed?: boolean
  disabled?: boolean
}) {
  return (
    <button
      className={ui.iconButton}
      title={props.label}
      aria-label={props.label}
      aria-pressed={props.pressed}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  )
}

export function TopBar({ onExport }: { onExport(): void }) {
  const { t } = useTranslation()
  const { name, dirty, canUndo, canRedo, undoLabel, redoLabel } = useDocumentStore(
    useShallow((s) => ({
      name: s.doc?.name ?? '',
      dirty: selectIsDirty(s),
      canUndo: s.undoStack.length > 0,
      canRedo: s.redoStack.length > 0,
      undoLabel: s.undoStack.at(-1)?.label,
      redoLabel: s.redoStack.at(-1)?.label
    }))
  )
  const tool = useToolStore((s) => s.tool)
  const setTool = useToolStore((s) => s.setTool)
  const zoom = useViewportStore((s) => s.scale)
  const detecting = useDetectStore((s) => s.status !== 'idle')

  return (
    <header className={styles.topBar}>
      <div className={styles.group}>
        <div className={styles.brandMark} aria-hidden />
        <IconButton label={t('editor.topBar.open')} onClick={() => void commands.openDialog()}>
          <FolderOpen size={18} />
        </IconButton>
        <IconButton label={t('editor.topBar.save')} onClick={() => void commands.save()}>
          <Save size={18} />
        </IconButton>
        <IconButton label={t('editor.topBar.export')} onClick={onExport}>
          <Download size={18} />
        </IconButton>
        <span className={styles.docName} title={name} data-testid="doc-name">
          {name}
          {dirty && <span className={styles.dirtyDot} aria-label={t('editor.topBar.unsaved')} />}
        </span>
      </div>

      <div className={styles.group} role="toolbar" aria-label={t('editor.topBar.tools')}>
        {TOOLS.map((b) => (
          <IconButton
            key={b.tool}
            label={t('editor.topBar.withKey', { label: b.label(t), key: b.key })}
            pressed={tool === b.tool}
            onClick={() => setTool(b.tool)}
          >
            {b.icon}
          </IconButton>
        ))}
        <span className={styles.divider} />
        <IconButton label={t('editor.topBar.insertImage')} onClick={() => void commands.insertImage()}>
          <ImagePlus size={18} />
        </IconButton>
        <span className={styles.divider} />
        <IconButton
          label={t('editor.topBar.detectText')}
          pressed={detecting}
          onClick={() => void detectText()}
        >
          <ScanText size={18} />
        </IconButton>
        {PIXEL_TOOLS.map((b) => (
          <IconButton
            key={b.tool}
            label={t('editor.topBar.withKey', { label: b.label(t), key: b.key })}
            pressed={tool === b.tool}
            onClick={() => setTool(b.tool)}
          >
            {b.icon}
          </IconButton>
        ))}
        <IconButton label={t('editor.topBar.removeBackground')} onClick={() => void removeBackground()}>
          <ImageMinus size={18} />
        </IconButton>
      </div>

      <div className={styles.group}>
        <IconButton
          label={t('editor.topBar.undo', { label: undoLabel ?? '' })}
          disabled={!canUndo}
          onClick={commands.undo}
        >
          <Undo2 size={18} />
        </IconButton>
        <IconButton
          label={t('editor.topBar.redo', { label: redoLabel ?? '' })}
          disabled={!canRedo}
          onClick={commands.redo}
        >
          <Redo2 size={18} />
        </IconButton>
        <span className={styles.divider} />
        <IconButton label={t('editor.topBar.zoomOut')} onClick={commands.zoomOut}>
          <Minus size={16} />
        </IconButton>
        <button
          className={styles.zoomValue}
          title={t('editor.topBar.actualSize')}
          onClick={commands.actualSize}
        >
          {Math.round(zoom * 100)}%
        </button>
        <IconButton label={t('editor.topBar.zoomIn')} onClick={commands.zoomIn}>
          <Plus size={16} />
        </IconButton>
        <IconButton label={t('editor.topBar.fit')} onClick={commands.fit}>
          <Maximize size={16} />
        </IconButton>
        <span className={styles.divider} />
        <IconButton
          label={t('editor.topBar.settings')}
          onClick={() => useSettingsUi.getState().setOpen(true)}
        >
          <Settings size={18} />
        </IconButton>
        <IconButton label={t('editor.topBar.close')} onClick={() => void commands.close()}>
          <X size={18} />
        </IconButton>
      </div>
    </header>
  )
}
