import { useTranslation } from 'react-i18next'
import { LANGUAGE_NAMES, UI_LANGUAGES, UiLanguage } from '@shared/i18n/languages'
import { modelActions, useModelsStore } from '../models/models-store'
import ui from '../../ui/ui.module.css'
import styles from './SettingsDialog.module.css'

/** Settings → General: the interface language (applies at once). */
export function GeneralSection() {
  const { t, i18n } = useTranslation()
  const language =
    useModelsStore((s) => s.settings?.uiLanguage) ?? UiLanguage.catch('en').parse(i18n.language)

  return (
    <section className={styles.section}>
      <h3 className={styles.heading}>{t('settings.general.heading')}</h3>
      <label className={styles.field}>
        <span>{t('settings.general.language')}</span>
        <select
          className={ui.select}
          value={language}
          onChange={(e) => void modelActions.updateSettings({ uiLanguage: UiLanguage.parse(e.target.value) })}
        >
          {UI_LANGUAGES.map((lang) => (
            <option key={lang} value={lang} lang={lang}>
              {LANGUAGE_NAMES[lang]}
            </option>
          ))}
        </select>
      </label>
    </section>
  )
}
