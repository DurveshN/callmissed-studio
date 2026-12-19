import { i18n } from '../../i18n'
import type { ImageLayer, ShapeLayer, TextLayer } from '@shared/document/model'

import { DEFAULT_FONT } from '../fonts/catalog'

const base = (name: string) => ({
  id: crypto.randomUUID(),
  name,
  visible: true,
  locked: false,
  opacity: 1,
  rotation: 0
})

export function newTextLayer(x: number, y: number, fontSize: number): TextLayer {
  return {
    ...base(i18n.t('canvas.layerNames.text')),
    type: 'text',
    x,
    y,
    width: fontSize * 8,
    height: fontSize * 1.2,
    text: i18n.t('canvas.layerNames.text'),
    fontFamily: DEFAULT_FONT,
    fontSize,
    fontWeight: 400,
    italic: false,
    color: '#111111',
    align: 'left',
    lineHeight: 1.2,
    origin: 'user'
  }
}

export function newShapeLayer(
  shape: ShapeLayer['shape'],
  box: { x: number; y: number; width: number; height: number; rotation?: number },
  strokeWidth: number
): ShapeLayer {
  const names = {
    rect: i18n.t('canvas.layerNames.rect'),
    ellipse: i18n.t('canvas.layerNames.ellipse'),
    line: i18n.t('canvas.layerNames.line')
  }
  return {
    ...base(names[shape]),
    type: 'shape',
    shape,
    ...box,
    rotation: box.rotation ?? 0,
    fill: shape === 'line' ? null : '#5b8def',
    stroke: shape === 'line' ? '#111111' : null,
    strokeWidth
  }
}

export function newImageLayer(
  assetId: string,
  name: string,
  box: { x: number; y: number; width: number; height: number; rotation?: number },
  origin: ImageLayer['origin'] = 'import'
): ImageLayer {
  return { ...base(name), type: 'image', assetId, origin, ...box, rotation: box.rotation ?? 0 }
}

/** Fits a w×h box inside maxW×maxH (never upscales), centered in the page. */
export function fitCentered(w: number, h: number, pageW: number, pageH: number, ratio = 0.6) {
  const scale = Math.min(1, (pageW * ratio) / w, (pageH * ratio) / h)
  const width = w * scale
  const height = h * scale
  return { x: (pageW - width) / 2, y: (pageH - height) / 2, width, height }
}
