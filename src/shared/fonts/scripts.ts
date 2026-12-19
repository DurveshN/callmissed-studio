/** Writing systems the app treats differently (fonts, matching, spacing). ISO 15924 codes. */
export type Script = 'Latn' | 'Hani' | 'Jpan' | 'Kore' | 'Deva' | 'Thai' | 'Taml' | 'Telu' | 'Grek' | 'Cyrl'

const PATTERNS: [Script, RegExp][] = [
  ['Jpan', /[\p{Script=Hiragana}\p{Script=Katakana}]/u],
  ['Hani', /\p{Script=Han}/u],
  ['Kore', /\p{Script=Hangul}/u],
  ['Deva', /\p{Script=Devanagari}/u],
  ['Thai', /\p{Script=Thai}/u],
  ['Taml', /\p{Script=Tamil}/u],
  ['Telu', /\p{Script=Telugu}/u],
  ['Grek', /\p{Script=Greek}/u],
  ['Cyrl', /\p{Script=Cyrillic}/u]
]

/** Every non-Latin script `text` uses (Japanese counts when it has kana; Han alone is Hani). */
export function scriptsIn(text: string): Script[] {
  return PATTERNS.filter(([, re]) => re.test(text)).map(([script]) => script)
}

/** The script a line is matched in: its first non-Latin script, else Latin. */
export function lineScript(text: string): Script {
  return scriptsIn(text)[0] ?? 'Latn'
}

/**
 * Fonts that can draw each script, best first: the downloadable Noto packs, then fonts that ship with
 * Windows. Names that are not available are skipped wherever the stack is used.
 */
export const SCRIPT_FONTS: Record<Exclude<Script, 'Latn'>, string[]> = {
  Hani: ['Noto Sans SC', 'Noto Sans TC', 'Microsoft YaHei', 'Microsoft JhengHei', 'SimSun'],
  Jpan: ['Noto Sans JP', 'Yu Gothic', 'Meiryo', 'Noto Sans SC'],
  Kore: ['Noto Sans KR', 'Malgun Gothic'],
  Deva: ['Noto Sans Devanagari', 'Nirmala UI'],
  Thai: ['Noto Sans Thai', 'Leelawadee UI'],
  Taml: ['Noto Sans Tamil', 'Nirmala UI'],
  Telu: ['Noto Sans Telugu', 'Nirmala UI'],
  Grek: ['Inter', 'Segoe UI'],
  Cyrl: ['Inter', 'Segoe UI']
}

/** The last resort, which every install has (bundled). */
export const LAST_RESORT_FONT = 'Lato'

/**
 * The fonts that draw `text` in `family`: the family first, then fonts for the other scripts in the
 * text, so characters the family lacks are drawn the same way on screen and in exported PDFs.
 */
export function fontStack(family: string, text: string): string[] {
  const stack = [
    family,
    ...scriptsIn(text).flatMap((s) => SCRIPT_FONTS[s as Exclude<Script, 'Latn'>]),
    LAST_RESORT_FONT
  ]
  return [...new Set(stack)]
}

/** The stack as a CSS / Konva `font-family` value (each name quoted). */
export const cssFontStack = (stack: readonly string[]): string =>
  stack.map((name) => `"${name.replace(/"/g, '')}"`).join(', ')
