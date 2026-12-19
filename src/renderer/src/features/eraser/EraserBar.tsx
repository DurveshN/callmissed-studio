import { Eraser } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import ui from '../../ui/ui.module.css'
import { FloatingBar, floatingBarStyles as styles } from '../../ui/FloatingBar'
import { useToolStore } from '../tools/tool-store'
import { BRUSH_SIZES, useEraserStore } from './eraser'

/** Brush size and fill quality while the Eraser tool is active. */
export function EraserBar() {
  const { t } = useTranslation()
  const tool = useToolStore((s) => s.tool)
  const { size, quality, status, progress } = useEraserStore()
  if (tool !== 'erase') return null
  const busy = status === 'working'
  return (
    <FloatingBar
      testId="eraser-bar"
      status={status}
      text={busy ? t('objects.eraser.erasing') : t('objects.eraser.hint')}
      icon={<Eraser size={16} />}
      busy={busy}
      progress={progress}
      onClose={() => useToolStore.getState().setTool('select')}
      closeLabel={t('objects.eraser.close')}
    >
      <span className={styles.divider} />
      <label className={styles.label} htmlFor="brush-size">
        {t('objects.eraser.size')}
      </label>
      <input
        id="brush-size"
        className={styles.range}
        type="range"
        min={BRUSH_SIZES.min}
        max={BRUSH_SIZES.max}
        value={size}
        onChange={(e) => useEraserStore.setState({ size: Number(e.target.value) })}
      />
      <span className={styles.divider} />
      {(['auto', 'fast'] as const).map((q) => (
        <button
          key={q}
          className={`${ui.button} ${styles.segment}`}
          aria-pressed={quality === q}
          title={q === 'auto' ? t('objects.eraser.bestTitle') : t('objects.eraser.fastTitle')}
          onClick={() => useEraserStore.setState({ quality: q })}
        >
          {q === 'auto' ? t('objects.eraser.best') : t('objects.eraser.fast')}
        </button>
      ))}
    </FloatingBar>
  )
}
