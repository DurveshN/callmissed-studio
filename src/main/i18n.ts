import type { TFunction } from 'i18next'
import { createI18n } from '@shared/i18n/create'
import type { UiLanguage } from '@shared/i18n/languages'

const i18n = createI18n('en')

/** Follows the interface language chosen in Settings. */
export function setMainLanguage(language: UiLanguage | undefined): void {
  void i18n.changeLanguage(language ?? 'en')
}

/** Translates a main-process message (error messages, native dialogs) into the interface language. */
export const tMain: TFunction = i18n.t.bind(i18n)
