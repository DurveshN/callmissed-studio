import { z } from 'zod'

export const UI_LANGUAGES = [
  'en',
  'zh-CN',
  'zh-TW',
  'ja',
  'ko',
  'es',
  'fr',
  'de',
  'pt-BR',
  'ru',
  'hi'
] as const
export const UiLanguage = z.enum(UI_LANGUAGES)
export type UiLanguage = z.infer<typeof UiLanguage>

/** Each language's name in its own script (shown so anyone can find theirs). */
export const LANGUAGE_NAMES: Record<UiLanguage, string> = {
  en: 'English',
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
  ja: '日本語',
  ko: '한국어',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  'pt-BR': 'Português (Brasil)',
  ru: 'Русский',
  hi: 'हिन्दी'
}

/** The UI language closest to a system locale (pre-selects the first-start choice only). */
export function resolveUiLanguage(locale: string): UiLanguage {
  const lower = locale.toLowerCase()
  if (lower.startsWith('zh')) return /^zh-(tw|hk|mo)\b|^zh-hant\b/.test(lower) ? 'zh-TW' : 'zh-CN'
  // Portuguese from Portugal also gets the Brazilian translation (the only Portuguese one).
  const base = lower.split('-')[0] === 'pt' ? 'pt-BR' : lower.split('-')[0]
  return UI_LANGUAGES.find((l) => l === base) ?? 'en'
}
