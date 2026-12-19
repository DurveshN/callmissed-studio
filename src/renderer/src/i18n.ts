import { initReactI18next } from 'react-i18next'
import { createI18n } from '@shared/i18n/create'
import type { UiLanguage } from '@shared/i18n/languages'

/** The renderer's translations. Components use `useTranslation()`; other code uses `i18n.t`. */
export const i18n = createI18n('en', [initReactI18next])

/** Switches the interface language at once (components re-render through react-i18next). */
export function applyUiLanguage(language: UiLanguage | undefined): void {
  const lng = language ?? 'en'
  document.documentElement.lang = lng
  if (i18n.language !== lng) void i18n.changeLanguage(lng)
}
