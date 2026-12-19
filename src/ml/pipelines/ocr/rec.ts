import { ModelLoadError } from '../../session-pool'
import { rectCorners, type RotatedRect } from '../../image/geometry'
import { resize, rotate90ccw, warpQuad, type Rgba } from '../../image/raster'

export const REC = {
  height: 48,
  minWidth: 16,
  maxWidth: 3200,
  batchSize: 8
}

/** Crops a detected line upright; tall crops are treated as vertical text and rotated. */
export function cropLine(src: Rgba, rect: RotatedRect): Rgba {
  const crop = warpQuad(
    src,
    rectCorners(rect),
    Math.max(1, Math.round(rect.width)),
    Math.max(1, Math.round(rect.height))
  )
  return crop.height / crop.width >= 1.5 ? rotate90ccw(crop) : crop
}

/** Width a crop occupies once scaled to the recognizer height. */
export function recWidth(crop: Rgba): number {
  return Math.min(REC.maxWidth, Math.max(REC.minWidth, Math.ceil((REC.height * crop.width) / crop.height)))
}

/** Builds an NCHW BGR batch normalized to [-1, 1], right-padded with zeros to the widest crop. */
export function buildRecBatch(crops: Rgba[]): {
  tensor: Float32Array
  dims: [number, number, number, number]
} {
  const width = Math.max(...crops.map(recWidth))
  const plane = REC.height * width
  const tensor = new Float32Array(crops.length * 3 * plane)
  crops.forEach((crop, n) => {
    const w = recWidth(crop)
    const img = resize(crop, w, REC.height)
    const base = n * 3 * plane
    for (let y = 0; y < REC.height; y++) {
      for (let x = 0; x < w; x++) {
        const s = (y * w + x) * 4
        const d = y * width + x
        tensor[base + d] = ((img.data[s + 2] as number) / 255 - 0.5) / 0.5
        tensor[base + plane + d] = ((img.data[s + 1] as number) / 255 - 0.5) / 0.5
        tensor[base + 2 * plane + d] = ((img.data[s] as number) / 255 - 0.5) / 0.5
      }
    }
  })
  return { tensor, dims: [crops.length, 3, REC.height, width] }
}

export interface Recognized {
  text: string
  confidence: number
  /** Decoded characters (before normalization) with the output time step that produced each. */
  chars: { ch: string; step: number }[]
  /** Number of output time steps (spans the batch's padded input width). */
  steps: number
}

/**
 * Greedy CTC decode of [batch, time, classes] probabilities.
 * Class 0 is the blank, 1..dict.length map to the dictionary, and the last class is a space.
 */
export function ctcDecode(probs: Float32Array, dims: readonly number[], dict: string[]): Recognized[] {
  const [batch, steps, classes] = dims as [number, number, number]
  // A recognizer paired with another model's dictionary would decode into wrong characters.
  if (classes !== dict.length + 2) {
    throw new ModelLoadError(
      `The text recognizer has ${classes} classes but its dictionary ${dict.length} characters`
    )
  }
  const out: Recognized[] = []
  for (let n = 0; n < batch; n++) {
    const chars: { ch: string; step: number }[] = []
    let confidence = 0
    let previous = -1
    for (let t = 0; t < steps; t++) {
      const base = (n * steps + t) * classes
      let best = 0
      let bestP = -Infinity
      for (let c = 0; c < classes; c++) {
        const p = probs[base + c] as number
        if (p > bestP) {
          bestP = p
          best = c
        }
      }
      if (best !== 0 && best !== previous) {
        chars.push({ ch: best <= dict.length ? (dict[best - 1] as string) : ' ', step: t })
        confidence += bestP
      }
      previous = best
    }
    out.push({
      text: normalizeText(chars.map((c) => c.ch).join('')),
      confidence: chars.length ? confidence / chars.length : 0,
      chars,
      steps
    })
  }
  return out
}

/** Chinese and Japanese characters: written without spaces between them. */
const SPACELESS =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u3000-\u303F\uFF01-\uFF0F\uFF1A-\uFF20\uFF3B-\uFF40\uFF5B-\uFF65]/u
const HAN_KANA = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u
/** CJK punctuation and full-width punctuation, kept as written in Chinese and Japanese text. */
const WIDE_PUNCTUATION = /[\u3000-\u303F\uFF01-\uFF0F\uFF1A-\uFF20\uFF3B-\uFF40\uFF5B-\uFF65]/u

const WIDE: Record<string, string> = {
  ',': '，',
  ':': '：',
  ';': '；',
  '!': '！',
  '?': '？',
  '(': '（',
  ')': '）'
}

/**
 * Chinese and Japanese typesetting uses full-width punctuation next to Han and kana; the recognizer
 * often reads it as ASCII. ASCII `,:;!?(` touching a Han/kana character (spaces aside) becomes
 * full-width, and a widened `(` takes its closing `)` with it. A heuristic: ASCII punctuation between
 * Latin words is left alone.
 */
function widenPunctuation(text: string): string {
  const chars = [...text]
  const touchesHan = (i: number, dir: -1 | 1) => {
    let j = i + dir
    while (chars[j] === ' ') j += dir
    return HAN_KANA.test(chars[j] ?? '')
  }
  let open = 0
  return chars
    .map((ch, i) => {
      if (ch === ')' && open > 0) {
        open--
        return WIDE[ch] as string
      }
      if (!(ch in WIDE) || ch === ')') return ch
      if (ch === '(' ? !touchesHan(i, -1) && !touchesHan(i, 1) : !touchesHan(i, -1)) return ch
      if (ch === '(') open++
      return WIDE[ch] as string
    })
    .join('')
}

/** Whether no space belongs between `a` and `b` (both Chinese/Japanese characters or punctuation). */
export const joinsWithoutSpace = (a: string, b: string): boolean => SPACELESS.test(a) && SPACELESS.test(b)

/**
 * NFKC turns presentation forms (ligatures such as 'ﬂ', full-width letters) into plain text. In
 * Chinese and Japanese lines, full-width punctuation (，。！？：（）) is kept and spaces between their
 * characters are dropped; Korean uses ASCII punctuation and spaces, so it normalizes as before.
 */
export function normalizeText(text: string): string {
  const cjk = HAN_KANA.test(text)
  const normalized = cjk
    ? widenPunctuation(
        [...text].map((ch) => (WIDE_PUNCTUATION.test(ch) ? ch : ch.normalize('NFKC'))).join('')
      )
    : text.normalize('NFKC')
  const chars = [...normalized.replace(/ {2,}/g, ' ')]
  const kept = cjk
    ? chars.filter((ch, i) => ch !== ' ' || !joinsWithoutSpace(chars[i - 1] ?? '', chars[i + 1] ?? ''))
    : chars
  return kept.join('').trim()
}

/** A space needs an empty gap in the ink at least this wide (fraction of the ink height). */
const MIN_SPACE_GAP = 0.12
/** A column with less than this share of a typical letter column's ink counts as empty. */
const EMPTY_COLUMN = 0.15

/**
 * Removes recognized spaces that have no visible gap in the ink around them (e.g. the recognizer
 * splitting a ligature: "fl ags"). `inkPerColumn` is ink coverage per column of the line crop.
 */
export function dropFalseSpaces(
  read: Recognized,
  layout: { batchWidth: number; scaledWidth: number; cropWidth: number; inkHeight: number },
  inkPerColumn: Float32Array
): string {
  const toCrop = (step: number) =>
    (((step + 0.5) / read.steps) * layout.batchWidth * layout.cropWidth) / layout.scaledWidth
  const need = Math.max(1, layout.inkHeight * MIN_SPACE_GAP)
  // "Empty" is relative to how much ink a letter column holds, so paper texture and camera noise in
  // photos (a little ink in every gap) don't hide real spaces.
  const inked = [...inkPerColumn].filter((v) => v >= 0.5).sort((x, y) => x - y)
  const typical = inked[Math.floor(inked.length / 2)] ?? 0
  const empty = Math.max(0.5, typical * EMPTY_COLUMN)
  const longestGap = (from: number, to: number) => {
    let run = 0
    let best = 0
    for (let c = Math.max(0, Math.floor(from)); c <= Math.min(inkPerColumn.length - 1, Math.ceil(to)); c++) {
      run = (inkPerColumn[c] as number) < empty ? run + 1 : 0
      best = Math.max(best, run)
    }
    return best
  }
  const kept = read.chars.filter(({ ch, step }) => {
    if (ch !== ' ') return true
    const x = toCrop(step)
    return longestGap(x - layout.inkHeight * 0.6, x + layout.inkHeight * 0.6) >= need
  })

  // The CJK and Korean recognizers leave out spaces where the script changes ("支持 PDF", "PDF 편집기
  // 2026") and after ASCII punctuation ("세요, 세계"). Put one back where the ink shows a word gap.
  const out: { ch: string; step: number }[] = []
  const insert = SPACED_SCRIPT.test(read.text)
  kept.forEach((c, i) => {
    const previous = kept[i - 1]
    if (insert && previous && c.ch !== ' ' && previous.ch !== ' ' && wordBoundary(previous.ch, c.ch)) {
      if (longestGap(toCrop(previous.step), toCrop(c.step)) >= layout.inkHeight * MIN_INSERTED_GAP)
        out.push({ ch: ' ', step: c.step })
    }
    out.push(c)
  })
  return normalizeText(out.map((c) => c.ch).join(''))
}

/** Lines in these scripts get missing spaces restored; Latin-only lines are left as recognized. */
const SPACED_SCRIPT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u
/** An inserted space needs a wider gap than a kept one: a quarter of the ink height (about a space). */
const MIN_INSERTED_GAP = 0.25

/** Letter classes whose meeting may hide a space: Latin/digits, Hangul, Han/kana. */
function letterClass(ch: string): 'latin' | 'hangul' | 'han' | null {
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(ch)) return 'han'
  if (/\p{Script=Hangul}/u.test(ch)) return 'hangul'
  if (/[\p{L}\p{N}]/u.test(ch)) return 'latin'
  return null
}

/** Where a space may be missing: a change of letter class (not Han to Han), or after , . ! ? ; : %. */
function wordBoundary(a: string, b: string): boolean {
  const to = letterClass(b)
  if (!to) return false
  if (/[,.!?;:%]/.test(a)) return true
  const from = letterClass(a)
  return from !== null && from !== to
}
