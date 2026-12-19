import { z } from 'zod'

export const UI_LANGUAGES = ['en', 'zh-CN', 'zh-TW'] as const
export const UiLanguage = z.enum(UI_LANGUAGES)
export type UiLanguage = z.infer<typeof UiLanguage>

/** Each language's name in its own script (shown so anyone can find theirs). */
export const LANGUAGE_NAMES: Record<UiLanguage, string> = {
  en: 'English',
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文'
}

/** The UI language closest to a system locale (pre-selects the first-start choice only). */
export function resolveUiLanguage(locale: string): UiLanguage {
  const lower = locale.toLowerCase()
  if (!lower.startsWith('zh')) return 'en'
  return /^zh-(tw|hk|mo)\b|^zh-hant\b/.test(lower) ? 'zh-TW' : 'zh-CN'
}
