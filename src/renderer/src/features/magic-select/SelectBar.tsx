import { Copy, Scissors, Trash2, WandSparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import ui from '../../ui/ui.module.css'
import { FloatingBar } from '../../ui/FloatingBar'
import { useToolStore } from '../tools/tool-store'
import { applySelection, clearSelection } from './magic-select'
import { useSelectStore } from './select-store'

/** Hint, progress and object actions while the Magic Select tool is active. */
export function SelectBar() {
  const { t } = useTranslation()
  const tool = useToolStore((s) => s.tool)
  const { status, mask, message, progress } = useSelectStore()
  if (tool !== 'magic') return null
  const busy = status === 'preparing' || status === 'selecting' || status === 'applying'
  const text =
    message ??
    (status === 'applying'
      ? t('objects.select.applying')
      : status === 'selecting'
        ? t('objects.select.selecting')
        : mask
          ? t('objects.select.refineHint')
          : t('objects.select.hint'))

  return (
    <FloatingBar
      testId="select-bar"
      status={status}
      text={text}
      icon={<WandSparkles size={16} />}
      busy={busy}
      progress={progress}
      onClose={() => (mask ? clearSelection() : useToolStore.getState().setTool('select'))}
      closeLabel={mask ? t('objects.select.clear') : t('objects.select.close')}
    >
      {mask && status === 'ready' && (
        <>
          <button className={ui.button} onClick={() => applySelection('cut')}>
            <Scissors size={14} /> {t('objects.select.cut')}
          </button>
          <button className={ui.button} onClick={() => applySelection('copy')}>
            <Copy size={14} /> {t('objects.select.copy')}
          </button>
          <button className={ui.primaryButton} onClick={() => applySelection('delete')}>
            <Trash2 size={14} /> {t('common.remove')}
          </button>
        </>
      )}
    </FloatingBar>
  )
}
