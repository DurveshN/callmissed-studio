import fontkit from '@cantoo/fontkit'
import {
  beginText,
  concatTransformationMatrix,
  degrees,
  endText,
  LineCapStyle,
  PDFDocument,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setCharacterSqueeze,
  setFontAndSize,
  setTextMatrix,
  setTextRenderingMode,
  showText,
  TextRenderingMode,
  type Color,
  PDFHexString,
  type PDFFont,
  type PDFImage,
  type PDFPage
} from '@cantoo/pdf-lib'
import type { PdfLayer, PdfOcrLine, PdfPage, PdfPlan, PdfText } from '@shared/pdf/plan'
import { resolveAddedFace, type FontFiles, type ResolvedFont } from './font-files'

export interface WriterDeps {
  /** Bytes of a workspace asset (PNG or JPEG pictures, and the PDFs pages are copied from). */
  readAsset(assetId: string): Promise<Uint8Array>
  fonts: FontFiles
}

/** Used when a layer's family is not available on this machine, and for invisible OCR text. */
const FALLBACK_FAMILY = 'Lato'
/** Chromium slants text by about this much when a family has no italic face. */
const SYNTHETIC_ITALIC_DEG = 14
/** Stroke width (× font size) approximating Chromium's synthetic bold. */
const SYNTHETIC_BOLD = 1 / 30

/** #rrggbb or #rrggbbaa → colour and its own opacity. */
function parseColor(hex: string): { color: Color; alpha: number } {
  const v = (i: number) => parseInt(hex.slice(i, i + 2), 16) / 255
  return { color: rgb(v(1), v(3), v(5)), alpha: hex.length === 9 ? v(7) : 1 }
}

type Fontkit = {
  unitsPerEm: number
  hasGlyphForCodePoint(codePoint: number): boolean
  getVariation(settings: Record<string, number>): Fontkit
  layout(text: string): {
    glyphs: { path: { commands: { command: string; args: number[] }[] } }[]
    positions: { xAdvance: number; xOffset: number; yOffset: number }[]
  }
}

/** One page of the plan, drawn into `page` (whose view space is `toPdf` of its user space). */
class PageWriter {
  private readonly k: number
  private readonly height: number

  constructor(
    private readonly writer: Writer,
    private readonly page: PDFPage,
    private readonly plan: PdfPage
  ) {
    this.k = plan.unit
    this.height = plan.height * plan.unit
  }

  async draw(): Promise<void> {
    const { page, plan } = this
    const [a, b, c, d, e, f] = plan.base.kind === 'copy' ? plan.base.toPdf : [1, 0, 0, 1, 0, 0]
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(a, b, c, d, e, f))
    if (plan.background) {
      page.drawImage(await this.writer.image(plan.background), {
        x: 0,
        y: 0,
        width: plan.width * this.k,
        height: this.height
      })
    }
    for (const patch of plan.patches) {
      page.drawImage(await this.writer.image(patch.assetId), {
        x: patch.x * this.k,
        y: this.height - (patch.y + patch.height) * this.k,
        width: patch.width * this.k,
        height: patch.height * this.k
      })
    }
    for (const layer of plan.layers) await this.layer(layer)
    for (const line of plan.ocr) await this.ocrLine(line)
    page.pushOperators(popGraphicsState())
  }

  /**
   * Runs `draw` in the layer's own frame: origin at its top-left corner, turned with it, in page
   * units with y up (so its box spans x 0..width, y −height..0).
   */
  private async inFrame(x: number, y: number, rotation: number, draw: () => Promise<void> | void) {
    const r = (rotation * Math.PI) / 180
    const k = this.k
    this.page.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(
        k * Math.cos(r),
        -k * Math.sin(r),
        k * Math.sin(r),
        k * Math.cos(r),
        x * k,
        this.height - y * k
      )
    )
    await draw()
    this.page.pushOperators(popGraphicsState())
  }

  private async layer(layer: PdfLayer): Promise<void> {
    const { page } = this
    await this.inFrame(layer.x, layer.y, layer.rotation, async () => {
      const { width: w, height: h, opacity } = layer
      if (layer.type === 'image') {
        page.drawImage(await this.writer.image(layer.assetId), { x: 0, y: -h, width: w, height: h, opacity })
        return
      }
      if (layer.type === 'text') {
        await this.text(layer)
        return
      }
      const fill = layer.fill ? parseColor(layer.fill) : null
      const stroke = layer.stroke ? parseColor(layer.stroke) : null
      const paint = {
        ...(fill ? { color: fill.color, opacity: opacity * fill.alpha } : {}),
        ...(stroke && layer.strokeWidth > 0
          ? {
              borderColor: stroke.color,
              borderOpacity: opacity * stroke.alpha,
              borderWidth: layer.strokeWidth
            }
          : {})
      }
      if (layer.shape === 'line') {
        const color = stroke ?? parseColor('#000000')
        page.drawLine({
          start: { x: 0, y: 0 },
          end: { x: w, y: 0 },
          thickness: layer.strokeWidth,
          color: color.color,
          opacity: opacity * color.alpha,
          lineCap: LineCapStyle.Round
        })
      } else if (fill || stroke) {
        if (layer.shape === 'rect') page.drawRectangle({ x: 0, y: -h, width: w, height: h, ...paint })
        else page.drawEllipse({ x: w / 2, y: -h / 2, xScale: w / 2, yScale: h / 2, ...paint })
      }
    })
  }

  /**
   * A text layer as laid out on screen: real text in an embedded font, or exact outlines plus invisible
   * text. Characters the family lacks are drawn with its fallbacks, as on screen, one run per face.
   */
  private async text(layer: PdfText): Promise<void> {
    const faces = await this.writer.faceStack(
      [layer.family, ...(layer.fallbacks ?? [])],
      layer.weight,
      layer.italic
    )
    const { color, alpha } = parseColor(layer.color)
    const opacity = layer.opacity * alpha
    for (const [i, line] of layer.lines.entries()) {
      if (!line.text) continue
      const y = -(layer.baseline + i * layer.lineAdvance)
      let x =
        layer.align === 'left'
          ? 0
          : layer.align === 'center'
            ? (layer.width - line.width) / 2
            : layer.width - line.width
      for (const run of this.writer.runs(line.text, faces)) {
        x += await this.run(run.text, run.face, layer, x, y, color, opacity)
      }
    }
  }

  /** Draws `text` in one face at (x, y); returns its advance. */
  private async run(
    text: string,
    face: ResolvedFont,
    layer: PdfText,
    x: number,
    y: number,
    color: Color,
    opacity: number
  ): Promise<number> {
    const font = await this.writer.font(face)
    // A variable font embeds as its default instance; any other weight is drawn from its outlines.
    // Text with combining marks (Thai, Devanagari, Tamil, Telugu vowel signs) is drawn as outlines too:
    // embedded text keeps only glyph advances, and the marks need their positioned offsets.
    const outlines =
      (face.variable !== null && face.variable.defaultWeight !== face.weight) || /\p{M}/u.test(text)
    const skew = face.syntheticItalic ? SYNTHETIC_ITALIC_DEG : 0
    const options = { x, y, size: layer.fontSize, font, xSkew: degrees(skew) }
    if (outlines) {
      const shape = this.writer.outlines(face, face.weight, text, layer.fontSize, skew)
      if (shape.path) this.page.drawSvgPath(shape.path, { x, y, color, opacity, borderWidth: 0 })
      // Invisible text on top keeps the line searchable and copyable.
      if (/\p{M}/u.test(text)) this.logicalText(text, font, x, y, layer.fontSize)
      else this.page.drawText(text, { ...options, renderMode: TextRenderingMode.Invisible })
      return shape.advance
    }
    this.page.drawText(text, {
      ...options,
      color,
      opacity,
      ...(face.syntheticBold
        ? {
            renderMode: TextRenderingMode.FillAndOutline,
            strokeColor: color,
            strokeWidth: layer.fontSize * SYNTHETIC_BOLD
          }
        : {})
    })
    return font.widthOfTextAtSize(text, layer.fontSize)
  }

  /**
   * Invisible text in reading order, one character at a time. Shaped text puts some vowel signs before
   * their consonant (Devanagari ि), so text extracted from shaped glyphs comes out reordered; each
   * character encoded alone keeps the order it is written in (the outlines show the shaped form).
   */
  private logicalText(text: string, font: PDFFont, x: number, y: number, size: number): void {
    // Glyph ids are 4 hex digits. A mark shaped on its own gets a dotted circle (U+25CC) as its base;
    // that placeholder glyph is left out.
    const glyphs = (s: string) => font.encodeText(s).toString().slice(1, -1).match(/.{4}/g) ?? []
    const placeholder = new Set(glyphs('\u25CC'))
    const hex = [...text]
      .flatMap((ch) => (/\p{M}/u.test(ch) ? glyphs(ch).filter((g) => !placeholder.has(g)) : glyphs(ch)))
      .join('')
    const key = this.page.node.newFontDictionary(font.name, font.ref)
    this.page.pushOperators(
      pushGraphicsState(),
      beginText(),
      setFontAndSize(key, size),
      setTextRenderingMode(TextRenderingMode.Invisible),
      setTextMatrix(1, 0, 0, 1, x, y),
      showText(PDFHexString.of(hex)),
      endText(),
      popGraphicsState()
    )
  }

  /** Recognized text of a scanned page: invisible, stretched over its line so selection matches the scan. */
  private async ocrLine(line: PdfOcrLine): Promise<void> {
    // One face for the whole line (invisible text is squeezed to the line as a single run): the first
    // of the script's fonts that has every character, else the last resort.
    const faces = await this.writer.faceStack([...(line.fallbacks ?? []), FALLBACK_FAMILY], 400, false)
    const face = faces.find((f) => this.writer.covers(f, line.text)) ?? (faces.at(-1) as ResolvedFont)
    const font = await this.writer.font(face)
    const r = (line.angle * Math.PI) / 180
    // Top-left corner of the rotated line box.
    const x = line.cx - (line.width / 2) * Math.cos(r) + (line.height / 2) * Math.sin(r)
    const y = line.cy - (line.width / 2) * Math.sin(r) - (line.height / 2) * Math.cos(r)
    const size = line.height * 0.8
    const natural = font.widthOfTextAtSize(line.text, size)
    if (natural <= 0) return
    const key = this.page.node.newFontDictionary(font.name, font.ref)
    await this.inFrame(x, y, line.angle, () => {
      this.page.pushOperators(
        beginText(),
        setFontAndSize(key, size),
        setTextRenderingMode(TextRenderingMode.Invisible),
        setCharacterSqueeze((line.width / natural) * 100),
        setTextMatrix(1, 0, 0, 1, 0, -line.height * 0.8),
        showText(font.encodeText(line.text)),
        endText()
      )
    })
  }
}

/** Shared resources of one export: embedded images and fonts are reused across pages. */
class Writer {
  private readonly images = new Map<string, Promise<PDFImage>>()
  private readonly fonts = new Map<Uint8Array, Map<string, Promise<PDFFont>>>()
  private readonly instances = new Map<string, Fontkit>()
  private readonly fontAssets = new Map<string, Promise<Uint8Array>>()

  constructor(
    readonly doc: PDFDocument,
    private readonly plan: PdfPlan,
    private readonly deps: WriterDeps
  ) {}

  image(assetId: string): Promise<PDFImage> {
    let pending = this.images.get(assetId)
    if (!pending) {
      pending = (async () => {
        const bytes = this.plan.images[assetId] ?? (await this.deps.readAsset(assetId))
        if (bytes[0] === 0x89 && bytes[1] === 0x50) return this.doc.embedPng(bytes)
        if (bytes[0] === 0xff && bytes[1] === 0xd8) return this.doc.embedJpg(bytes)
        throw new Error('Only PNG and JPEG pictures can be written to a PDF')
      })()
      this.images.set(assetId, pending)
    }
    return pending
  }

  /** Bytes of an added font's asset, read once (embedded fonts are cached by these bytes). */
  private addedBytes(assetId: string): Promise<Uint8Array> {
    let pending = this.fontAssets.get(assetId)
    if (!pending) {
      pending = this.deps.readAsset(assetId)
      this.fontAssets.set(assetId, pending)
    }
    return pending
  }

  /**
   * The faces of `families` that are available, first to last, ending with the last-resort font, so a
   * stack always has at least one face.
   */
  async faceStack(families: string[], weight: number, italic: boolean): Promise<ResolvedFont[]> {
    const faces: ResolvedFont[] = []
    for (const family of [...new Set([...families, FALLBACK_FAMILY])]) {
      const face =
        (await resolveAddedFace(this.plan.fonts ?? [], family, weight, italic, (id) =>
          this.addedBytes(id)
        )) ?? (await this.deps.fonts.resolve(family, weight, italic))
      if (face && !faces.some((f) => f.bytes === face.bytes && f.postscriptName === face.postscriptName))
        faces.push(face)
    }
    if (faces.length === 0) throw new Error(`No font available for "${families[0] ?? ''}"`)
    return faces
  }

  /** fontkit view of a face (for glyph coverage), parsed once. */
  private parsed(face: ResolvedFont): Fontkit {
    const key = `cover:${face.bytes.byteLength}:${face.bytes[100]}:${face.postscriptName ?? ''}`
    let font = this.instances.get(key)
    if (!font) {
      // A collection (.ttc) is opened at the named face.
      font = (face.postscriptName
        ? fontkit.create(face.bytes as Buffer, face.postscriptName)
        : fontkit.create(face.bytes as Buffer)) as unknown as Fontkit
      this.instances.set(key, font)
    }
    return font
  }

  /** Whether `face` has a glyph for every character of `text` (spaces aside). */
  covers(face: ResolvedFont, text: string): boolean {
    const font = this.parsed(face)
    return [...text].every((ch) => /\s/.test(ch) || font.hasGlyphForCodePoint(ch.codePointAt(0) as number))
  }

  /**
   * Splits `text` into runs by face: each character takes the first face that has it (spaces and
   * marks stay with the run they are in); characters no face has stay with the first face.
   */
  runs(text: string, faces: ResolvedFont[]): { text: string; face: ResolvedFont }[] {
    const runs: { text: string; face: ResolvedFont }[] = []
    for (const ch of text) {
      const last = runs.at(-1)
      const code = ch.codePointAt(0) as number
      const keep = last && (/[\s\p{M}]/u.test(ch) || this.parsed(last.face).hasGlyphForCodePoint(code))
      const face = keep
        ? last.face
        : (faces.find((f) => this.parsed(f).hasGlyphForCodePoint(code)) ?? (faces[0] as ResolvedFont))
      if (last && last.face === face) last.text += ch
      else runs.push({ text: ch, face })
    }
    return runs
  }

  font(face: ResolvedFont): Promise<PDFFont> {
    let byName = this.fonts.get(face.bytes)
    if (!byName) this.fonts.set(face.bytes, (byName = new Map()))
    const name = face.postscriptName ?? ''
    let pending = byName.get(name)
    if (!pending) {
      pending = this.doc.embedFont(face.bytes, {
        subset: true,
        ...(face.postscriptName ? { postscriptName: face.postscriptName } : {})
      })
      byName.set(name, pending)
    }
    return pending
  }

  /** SVG path (y down, origin at the baseline start) of `text` in a variable font at `weight`. */
  outlines(
    face: ResolvedFont,
    weight: number,
    text: string,
    size: number,
    skewDeg: number
  ): { path: string | null; advance: number } {
    const key = `${face.bytes.byteLength}:${face.bytes[100]}:${face.postscriptName ?? ''}:${weight}`
    let font = this.instances.get(key)
    if (!font) {
      // Static faces have no variations; they are drawn as they are.
      font = face.variable ? this.parsed(face).getVariation({ wght: weight }) : this.parsed(face)
      this.instances.set(key, font)
    }
    const s = size / font.unitsPerEm
    const slant = Math.tan((skewDeg * Math.PI) / 180)
    const run = font.layout(text)
    const parts: string[] = []
    let pen = 0
    run.glyphs.forEach((glyph, i) => {
      const position = run.positions[i] ?? { xAdvance: 0, xOffset: 0, yOffset: 0 }
      const ox = pen + position.xOffset
      const oy = position.yOffset
      // Font units (y up) → path units (y down), slanted for synthetic italics.
      const pt = (gx: number, gy: number) => {
        const up = (gy + oy) * s
        return `${((gx + ox) * s + up * slant).toFixed(3)} ${(-up).toFixed(3)}`
      }
      for (const { command, args } of glyph.path.commands) {
        const points = []
        for (let j = 0; j + 1 < args.length; j += 2) points.push(pt(args[j] as number, args[j + 1] as number))
        if (command === 'moveTo') parts.push(`M${points[0]}`)
        else if (command === 'lineTo') parts.push(`L${points[0]}`)
        else if (command === 'quadraticCurveTo') parts.push(`Q${points.join(' ')}`)
        else if (command === 'bezierCurveTo') parts.push(`C${points.join(' ')}`)
        else if (command === 'closePath') parts.push('Z')
      }
      pen += position.xAdvance
    })
    return { path: parts.length ? parts.join('') : null, advance: pen * s }
  }
}

/** Writes the plan as a PDF: source pages copied (vectors and text kept) with edits drawn over them. */
export async function writePdf(plan: PdfPlan, deps: WriterDeps): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  doc.setTitle(plan.title)
  doc.setProducer('CallMissed Studio')
  doc.setCreator('CallMissed Studio')
  // Each source PDF is parsed once, however many of its pages are used.
  const sources = new Map<string, Promise<PDFDocument>>()
  const sourceOf = (assetId: string) => {
    let source = sources.get(assetId)
    if (!source) {
      source = deps.readAsset(assetId).then((bytes) => PDFDocument.load(bytes))
      sources.set(assetId, source)
    }
    return source
  }
  const writer = new Writer(doc, plan, deps)
  for (const pagePlan of plan.pages) {
    let page: PDFPage
    if (pagePlan.base.kind === 'copy') {
      const [copied] = await doc.copyPages(await sourceOf(pagePlan.base.assetId), [pagePlan.base.index])
      if (!copied) throw new Error(`Page ${pagePlan.base.index + 1} of its PDF is missing`)
      page = doc.addPage(copied)
    } else {
      page = doc.addPage([pagePlan.width * pagePlan.unit, pagePlan.height * pagePlan.unit])
    }
    await new PageWriter(writer, page, pagePlan).draw()
  }
  return doc.save()
}
