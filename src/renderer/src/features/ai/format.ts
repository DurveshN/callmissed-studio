import { i18n } from '../../i18n'

/** A number (credits, counts) in the interface language, with at most two decimals. */
export const formatNumber = (n: number): string =>
  new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 }).format(n)

/** A date in the interface language. */
export const formatDate = (date: Date): string => date.toLocaleDateString(i18n.language)

/** "just now", "5 min ago", "3 h ago", then the date. */
export function ago(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return i18n.t('ai.time.justNow')
  if (minutes < 60) return i18n.t('ai.time.minutesAgo', { count: minutes })
  const hours = Math.round(minutes / 60)
  if (hours < 24) return i18n.t('ai.time.hoursAgo', { count: hours })
  return formatDate(new Date(iso))
}
