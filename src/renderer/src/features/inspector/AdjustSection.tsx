import { useTranslation } from 'react-i18next'
import type { Adjustments } from '@shared/document/model'
import { NEUTRAL, isNeutral } from '../adjust/adjust'
import { setAdjustments } from '../adjust/adjust-ops'
import type { RasterTarget } from '../raster/raster-target'
import ui from '../../ui/ui.module.css'
import styles from './InspectorPanel.module.css'

const CONTROLS = ['brightness', 'contrast', 'saturation'] as const

/** Brightness / contrast / saturation of an image layer or of the page picture. */
export function AdjustSection({
  target,
  adjustments
}: {
  target: RasterTarget
  adjustments: Adjustments | undefined
}) {
  const { t } = useTranslation()
  const current = adjustments ?? NEUTRAL
  const id = target.kind === 'page' ? target.pageId : target.layerId
  return (
    <section className={styles.section} data-testid="adjust-section">
      <h3 className={styles.heading}>{t('inspector.adjust.heading')}</h3>
      {CONTROLS.map((key) => (
        <label key={key} className={styles.slider}>
          <span>{t(`inspector.adjust.${key}`)}</span>
          <input
            type="range"
            min={-100}
            max={100}
            value={Math.round(current[key] * 100)}
            aria-label={t(`inspector.adjust.${key}`)}
            onChange={(e) =>
              setAdjustments(
                target,
                { ...current, [key]: Number(e.target.value) / 100 },
                `adjust:${key}:${id}`
              )
            }
          />
          <output>{Math.round(current[key] * 100)}</output>
        </label>
      ))}
      <div className={styles.row}>
        <button
          className={ui.button}
          disabled={isNeutral(adjustments)}
          onClick={() => setAdjustments(target, NEUTRAL)}
        >
          {t('inspector.adjust.reset')}
        </button>
      </div>
    </section>
  )
}
