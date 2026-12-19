import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { ModelRow } from '../models/ModelRow'
import { modelActions, packGroups, useModelsStore } from '../models/models-store'
import ui from '../../ui/ui.module.css'
import { CallMissedSection } from './CallMissedSection'
import { FontsSection } from './FontsSection'
import { GeneralSection } from './GeneralSection'
import styles from './SettingsDialog.module.css'

export function SettingsDialog({ onClose }: { onClose(): void }) {
  const { t } = useTranslation()
  const statuses = useModelsStore((s) => s.statuses)
  const settings = useModelsStore((s) => s.settings)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className={ui.backdrop} onMouseDown={onClose}>
      <div
        className={`${ui.dialog} ${styles.dialog}`}
        role="dialog"
        aria-labelledby="settings-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 id="settings-title" className={ui.dialogTitle}>
          {t('settings.title')}
        </h2>

        <GeneralSection />

        <section className={styles.section}>
          <h3 className={styles.heading}>{t('settings.models.heading')}</h3>
          <p className={styles.hint}>{t('settings.models.hint')}</p>
          {packGroups(statuses).map((group) => (
            <div key={group.kind}>
              <h4 className={styles.subheading}>{t(`models.groups.${group.kind}`)}</h4>
              <ul className={styles.list}>
                {group.packs.map((status) => (
                  <ModelRow key={status.id} status={status} />
                ))}
              </ul>
            </div>
          ))}
        </section>

        <FontsSection />

        <CallMissedSection />

        <section className={styles.section}>
          <h3 className={styles.heading}>{t('settings.performance.heading')}</h3>
          <label className={styles.option}>
            <input
              type="checkbox"
              checked={settings?.gpu !== 'off'}
              onChange={(e) => void modelActions.updateSettings({ gpu: e.target.checked ? 'auto' : 'off' })}
            />
            <span>
              <strong>{t('settings.performance.gpu')}</strong>
              <span className={styles.hint}>{t('settings.performance.gpuHint')}</span>
            </span>
          </label>
        </section>

        <div className={ui.dialogActions}>
          <button className={ui.primaryButton} onClick={onClose}>
            {t('common.done')}
          </button>
        </div>
      </div>
    </div>
  )
}
