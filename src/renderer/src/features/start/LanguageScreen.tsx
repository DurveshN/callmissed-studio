import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LANGUAGE_NAMES, resolveUiLanguage, UI_LANGUAGES, type UiLanguage } from '@shared/i18n/languages'
import { applyUiLanguage } from '../../i18n'
import { modelActions } from '../models/models-store'
import ui from '../../ui/ui.module.css'
import styles from './LanguageScreen.module.css'

/** First start (and once for users of versions without languages): choose the interface language. */
export function LanguageScreen() {
  const { t } = useTranslation()
  const [choice, setChoice] = useState<UiLanguage>(() => resolveUiLanguage(navigator.language))

  const pick = (language: UiLanguage) => {
    setChoice(language)
    // Preview: the screen itself switches, so people can read what they chose.
    applyUiLanguage(language)
  }

  return (
    <div className={styles.screen} data-testid="language-setup">
      <div className={styles.card}>
        <h1 className={styles.title}>{t('start.language.title')}</h1>
        <p className={styles.text}>{t('start.language.text')}</p>
        <div className={styles.choices} role="radiogroup" aria-label={t('start.language.title')}>
          {UI_LANGUAGES.map((language) => (
            <button
              key={language}
              role="radio"
              aria-checked={choice === language}
              lang={language}
              className={styles.choice}
              onClick={() => pick(language)}
            >
              {LANGUAGE_NAMES[language]}
            </button>
          ))}
        </div>
        <div className={styles.actions}>
          <button
            className={ui.primaryButton}
            onClick={() => void modelActions.updateSettings({ uiLanguage: choice })}
          >
            {t('common.continue')}
          </button>
        </div>
      </div>
    </div>
  )
}
