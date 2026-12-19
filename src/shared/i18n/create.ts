import i18next, { type i18n, type Module } from 'i18next'
import type { UiLanguage } from './languages'
import { resources } from './resources'

/**
 * An i18next instance over the bundled translations. The resources are in memory, so it is ready
 * as soon as this returns (`initAsync: false`).
 */
export function createI18n(lng: UiLanguage, plugins: Module[] = []): i18n {
  const instance = i18next.createInstance()
  for (const plugin of plugins) instance.use(plugin)
  void instance.init({
    resources,
    lng,
    fallbackLng: 'en',
    initAsync: false,
    // React escapes what it renders; main only puts these strings in dialogs and error messages.
    interpolation: { escapeValue: false }
  })
  return instance
}
