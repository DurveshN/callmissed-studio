import { describe, expect, it } from 'vitest'
import { createI18n } from '../../src/shared/i18n/create'
import { resolveUiLanguage, UI_LANGUAGES } from '../../src/shared/i18n/languages'
import { AREAS, resources } from '../../src/shared/i18n/resources'

type Tree = { [key: string]: string | Tree }

/** Flattens nested keys ("a.b.c") to their strings. */
function flatten(tree: Tree, prefix = ''): Map<string, string> {
  const out = new Map<string, string>()
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') out.set(path, value)
    else for (const [k, v] of flatten(value, path)) out.set(k, v)
  }
  return out
}

const placeholders = (text: string) => [...text.matchAll(/\{\{\s*-?\s*(\w+)\s*\}\}/g)].map((m) => m[1]).sort()
/** Plural forms collapse to their base key: Chinese only has "_other", English "_one" and "_other". */
const base = (key: string) => key.replace(/_(zero|one|two|few|many|other)$/, '')

const english = flatten(resources.en.translation as unknown as Tree)

describe('locales', () => {
  it('has a file per area in every language', () => {
    for (const lang of UI_LANGUAGES) {
      expect(Object.keys(resources[lang].translation).sort()).toEqual([...AREAS].sort())
    }
  })

  for (const lang of UI_LANGUAGES.filter((l) => l !== 'en')) {
    describe(lang, () => {
      const strings = flatten(resources[lang].translation as unknown as Tree)

      it('has exactly the English keys', () => {
        expect([...new Set([...strings.keys()].map(base))].sort()).toEqual(
          [...new Set([...english.keys()].map(base))].sort()
        )
      })

      it('has every plural form the language uses, and no others', () => {
        const categories = new Intl.PluralRules(lang).resolvedOptions().pluralCategories
        const plural = [...english.keys()].filter((k) => /_(one|other)$/.test(k)).map(base)
        for (const key of new Set(plural)) {
          const forms = [...strings.keys()]
            .filter((k) => base(k) === key && k !== key)
            .map((k) => k.slice(key.length + 1))
          expect({ key, forms: forms.sort() }).toEqual({ key, forms: [...categories].sort() })
        }
      })

      it('uses the same placeholders', () => {
        for (const [key, text] of strings) {
          const source = english.get(key) ?? english.get(`${base(key)}_other`)
          expect({ key, placeholders: placeholders(text) }).toEqual({
            key,
            placeholders: placeholders(source ?? '')
          })
        }
      })
    })
  }

  it('has no empty strings', () => {
    for (const lang of UI_LANGUAGES) {
      for (const [key, text] of flatten(resources[lang].translation as unknown as Tree)) {
        expect({ lang, key, empty: text.trim() === '' }).toEqual({ lang, key, empty: false })
      }
    }
  })

  it('translates and falls back to English', () => {
    const i18n = createI18n('zh-CN')
    expect(i18n.t('common.continue')).not.toBe(createI18n('en').t('common.continue'))
  })
})

describe('resolveUiLanguage', () => {
  it('maps system locales to interface languages', () => {
    expect(resolveUiLanguage('en-US')).toBe('en')
    expect(resolveUiLanguage('de-DE')).toBe('de')
    expect(resolveUiLanguage('pt-PT')).toBe('pt-BR')
    expect(resolveUiLanguage('ja')).toBe('ja')
    expect(resolveUiLanguage('it-IT')).toBe('en')
    expect(resolveUiLanguage('zh-CN')).toBe('zh-CN')
    expect(resolveUiLanguage('zh-SG')).toBe('zh-CN')
    expect(resolveUiLanguage('zh-Hans-CN')).toBe('zh-CN')
    expect(resolveUiLanguage('zh-TW')).toBe('zh-TW')
    expect(resolveUiLanguage('zh-HK')).toBe('zh-TW')
    expect(resolveUiLanguage('zh-Hant-TW')).toBe('zh-TW')
  })
})
