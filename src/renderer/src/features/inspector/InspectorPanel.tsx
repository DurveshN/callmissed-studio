import { useShallow } from 'zustand/react/shallow'
import { useTranslation } from 'react-i18next'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Crop,
  ImageUp,
  Italic,
  RotateCcw,
  RotateCw,
  Wallpaper
} from 'lucide-react'
import type { Layer, ShapeLayer, TextLayer } from '@shared/document/model'
import { deleteLayers, renameDocument, updateLayer } from '../document/layer-ops'
import { ARRANGE_ACTIONS, arrange, arrangeLabel, canArrange } from '../arrange/arrange'
import { ArrangeIcon } from '../arrange/ArrangeIcon'
import { availableWeights, fontByFamily } from '../fonts/catalog'
import { FontSelect } from '../fonts/FontSelect'
import { addedWeights, useAddedFonts } from '../fonts/added-fonts'
import { fontSizeUnit } from '../text/text-style'
import { useDocumentColors } from '../document/document-colors'
import { ColorPicker } from '../../ui/ColorPicker'
import { selectActivePage, selectSelectedLayers, useDocumentStore } from '../document/store'
import { ColorField, Field, NumberField } from '../../ui/fields'
import ui from '../../ui/ui.module.css'
import { MAX_PAGE_SIDE, MIN_PAGE_SIDE, resizePage, rotatePage } from '../page-geometry/page-ops'
import { useToolStore } from '../tools/tool-store'
import { detachBackground, setAsBackground } from '../page-geometry/background'
import { AdjustSection } from './AdjustSection'
import styles from './InspectorPanel.module.css'

/** Weights offered in the menu, by their names' keys (`inspector.weights.<n>`). */
const WEIGHTS = [100, 300, 400, 500, 600, 700, 900] as const

function set(layer: Layer, patch: Record<string, unknown>, label: string, key: string) {
  updateLayer(layer.id, patch, label, `${key}:${layer.id}`)
}

function GeometrySection({ layer }: { layer: Layer }) {
  const { t } = useTranslation()
  const isLine = layer.type === 'shape' && layer.shape === 'line'
  return (
    <section className={styles.section}>
      <h3 className={styles.heading}>{t('inspector.geometry.heading')}</h3>
      <div className={styles.grid}>
        <NumberField
          label={t('inspector.geometry.x')}
          value={layer.x}
          onChange={(x) => set(layer, { x }, t('inspector.undo.move'), 'x')}
        />
        <NumberField
          label={t('inspector.geometry.y')}
          value={layer.y}
          onChange={(y) => set(layer, { y }, t('inspector.undo.move'), 'y')}
        />
        <NumberField
          label={isLine ? t('inspector.geometry.length') : t('inspector.geometry.width')}
          value={layer.width}
          min={1}
          onChange={(width) => set(layer, { width }, t('inspector.undo.resize'), 'w')}
        />
        {layer.type !== 'text' && !isLine && (
          <NumberField
            label={t('inspector.geometry.height')}
            value={layer.height}
            min={1}
            onChange={(height) => set(layer, { height }, t('inspector.undo.resize'), 'h')}
          />
        )}
        <NumberField
          label={t('inspector.geometry.rotation')}
          value={layer.rotation}
          suffix="°"
          min={-360}
          max={360}
          onChange={(rotation) => set(layer, { rotation }, t('inspector.undo.rotate'), 'rot')}
        />
        <NumberField
          label={t('inspector.geometry.opacity')}
          value={layer.opacity * 100}
          suffix="%"
          min={0}
          max={100}
          onChange={(v) => set(layer, { opacity: v / 100 }, t('inspector.geometry.opacity'), 'opacity')}
        />
      </div>
    </section>
  )
}

function TextSection({ layer }: { layer: TextLayer }) {
  const { t } = useTranslation()
  const doc = useDocumentStore((s) => s.doc)
  const library = useAddedFonts((s) => s.library)
  const page = useDocumentStore(selectActivePage)
  const known = fontByFamily(layer.fontFamily)
  const addedFaces = [...(doc?.fonts ?? []), ...library]
  const added = addedWeights(addedFaces, layer.fontFamily)
  const weights = known ? availableWeights(known) : added.length ? added : [...WEIGHTS]
  const unit = doc && page ? fontSizeUnit(doc, page) : { perUnit: 1, suffix: 'px' }
  const colors = useDocumentColors()
  return (
    <section className={styles.section}>
      <h3 className={styles.heading}>{t('inspector.text.heading')}</h3>
      <Field label={t('inspector.text.content')}>
        <textarea
          className={ui.textarea}
          value={layer.text}
          onChange={(e) => set(layer, { text: e.target.value }, t('inspector.undo.editText'), 'text')}
        />
      </Field>
      <Field label={t('inspector.text.font')}>
        <FontSelect
          value={layer.fontFamily}
          onChange={(fontFamily) => set(layer, { fontFamily }, t('inspector.undo.changeFont'), 'font')}
        />
      </Field>
      <div className={styles.grid}>
        <NumberField
          label={t('inspector.text.size')}
          value={layer.fontSize * unit.perUnit}
          suffix={unit.suffix}
          min={1}
          max={2000}
          precision={unit.perUnit === 1 ? 0 : 1}
          onChange={(size) =>
            set(layer, { fontSize: size / unit.perUnit }, t('inspector.undo.fontSize'), 'size')
          }
        />
        <Field label={t('inspector.text.weight')}>
          <select
            className={ui.select}
            value={layer.fontWeight}
            onChange={(e) =>
              set(layer, { fontWeight: Number(e.target.value) }, t('inspector.undo.fontWeight'), 'weight')
            }
          >
            {WEIGHTS.filter((w) => weights.includes(w) || w === layer.fontWeight).map((w) => (
              <option key={w} value={w}>
                {t(`inspector.weights.${w}`)}
              </option>
            ))}
          </select>
        </Field>
        <NumberField
          label={t('inspector.text.lineHeight')}
          value={layer.lineHeight}
          min={0.5}
          max={5}
          step={0.1}
          precision={2}
          onChange={(lineHeight) => set(layer, { lineHeight }, t('inspector.text.lineHeight'), 'lh')}
        />
        <ColorField
          label={t('inspector.text.color')}
          suggestions={colors}
          value={layer.color}
          onChange={(color) => set(layer, { color }, t('inspector.undo.textColor'), 'color')}
        />
      </div>
      <div className={styles.row}>
        {(
          [
            ['left', AlignLeft],
            ['center', AlignCenter],
            ['right', AlignRight]
          ] as const
        ).map(([align, Icon]) => (
          <button
            key={align}
            className={ui.iconButton}
            aria-label={t(`inspector.text.align.${align}`)}
            aria-pressed={layer.align === align}
            onClick={() => set(layer, { align }, t('inspector.undo.alignText'), 'align')}
          >
            <Icon size={16} />
          </button>
        ))}
        <span className={styles.spacer} />
        <button
          className={ui.iconButton}
          aria-label={t('inspector.text.italic')}
          aria-pressed={layer.italic}
          onClick={() => set(layer, { italic: !layer.italic }, t('inspector.text.italic'), 'italic')}
        >
          <Italic size={16} />
        </button>
      </div>
    </section>
  )
}

function ShapeSection({ layer }: { layer: ShapeLayer }) {
  const { t } = useTranslation()
  const isLine = layer.shape === 'line'
  const colors = useDocumentColors()
  return (
    <section className={styles.section}>
      <h3 className={styles.heading}>{t('inspector.shape.heading')}</h3>
      <div className={styles.grid}>
        {!isLine && (
          <Field label={t('inspector.shape.fill')}>
            <span className={styles.row}>
              <input
                type="checkbox"
                aria-label={t('inspector.shape.hasFill')}
                checked={layer.fill !== null}
                onChange={(e) =>
                  set(
                    layer,
                    { fill: e.target.checked ? '#5b8def' : null },
                    t('inspector.shape.fill'),
                    'fillOn'
                  )
                }
              />
              {layer.fill !== null && (
                <ColorPicker
                  label={t('inspector.shape.fillColor')}
                  value={layer.fill}
                  suggestions={colors}
                  onChange={(fill) => set(layer, { fill }, t('inspector.shape.fillColor'), 'fill')}
                />
              )}
            </span>
          </Field>
        )}
        <Field label={t('inspector.shape.stroke')}>
          <span className={styles.row}>
            {!isLine && (
              <input
                type="checkbox"
                aria-label={t('inspector.shape.hasStroke')}
                checked={layer.stroke !== null}
                onChange={(e) =>
                  set(
                    layer,
                    { stroke: e.target.checked ? '#111111' : null },
                    t('inspector.shape.stroke'),
                    'strokeOn'
                  )
                }
              />
            )}
            {(layer.stroke !== null || isLine) && (
              <ColorPicker
                label={t('inspector.shape.strokeColor')}
                value={layer.stroke ?? '#111111'}
                suggestions={colors}
                onChange={(stroke) => set(layer, { stroke }, t('inspector.shape.strokeColor'), 'stroke')}
              />
            )}
          </span>
        </Field>
        <NumberField
          label={t('inspector.shape.strokeWidth')}
          value={layer.strokeWidth}
          min={0}
          max={500}
          onChange={(strokeWidth) => set(layer, { strokeWidth }, t('inspector.shape.strokeWidth'), 'sw')}
        />
      </div>
    </section>
  )
}

function DocumentSection() {
  const { t } = useTranslation()
  const doc = useDocumentStore((s) => s.doc)
  const page = useDocumentStore(selectActivePage)
  if (!doc || !page) return null
  return (
    <section className={styles.section}>
      <h3 className={styles.heading}>{t('inspector.document.heading')}</h3>
      <Field label={t('inspector.document.name')}>
        <input
          key={doc.name}
          className={ui.input}
          defaultValue={doc.name}
          onBlur={(e) => e.target.value.trim() !== doc.name && renameDocument(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
      </Field>
      <dl className={styles.facts}>
        <dt>{t('inspector.document.source')}</dt>
        <dd title={doc.source.fileName}>{doc.source.fileName}</dd>
        <dt>{t('inspector.document.pageSize')}</dt>
        <dd>
          {Math.round(page.width)} × {Math.round(page.height)} px
        </dd>
        <dt>{t('inspector.document.pages')}</dt>
        <dd>{doc.pages.length}</dd>
      </dl>
    </section>
  )
}

function ArrangeSection({ ids }: { ids: string[] }) {
  const { t } = useTranslation()
  const layers = useDocumentStore((s) => selectActivePage(s)?.layers) ?? []
  return (
    <section className={styles.section}>
      <h3 className={styles.heading}>{t('inspector.arrange.heading')}</h3>
      <div className={styles.row}>
        {ARRANGE_ACTIONS.map(({ action, shortcut }) => (
          <button
            key={action}
            className={ui.iconButton}
            aria-label={arrangeLabel(action)}
            title={t('editor.topBar.withKey', { label: arrangeLabel(action), key: shortcut })}
            disabled={!canArrange(layers, ids, action)}
            onClick={() => arrange(ids, action)}
          >
            <ArrangeIcon action={action} />
          </button>
        ))}
      </div>
    </section>
  )
}

/** Page geometry: turn, crop and resize (aspect ratio kept) the page with everything on it. */
function PageSection() {
  const { t } = useTranslation()
  const page = useDocumentStore(selectActivePage)
  if (!page) return null
  return (
    <section className={styles.section} data-testid="page-section">
      <h3 className={styles.heading}>{t('inspector.page.heading')}</h3>
      <div className={styles.row}>
        <button
          className={ui.iconButton}
          aria-label={t('inspector.page.rotateLeft')}
          title={t('inspector.page.rotateLeft')}
          onClick={() => void rotatePage(false)}
        >
          <RotateCcw size={16} />
        </button>
        <button
          className={ui.iconButton}
          aria-label={t('inspector.page.rotateRight')}
          title={t('inspector.page.rotateRight')}
          onClick={() => void rotatePage(true)}
        >
          <RotateCw size={16} />
        </button>
        <button className={ui.button} onClick={() => useToolStore.getState().setTool('crop')}>
          <Crop size={14} /> {t('inspector.page.crop')}
        </button>
      </div>
      <div className={styles.row}>
        <button
          className={ui.button}
          title={t('inspector.page.detachHint')}
          onClick={() => void detachBackground()}
        >
          <ImageUp size={14} /> {t('inspector.page.detach')}
        </button>
      </div>
      <div className={styles.grid}>
        <NumberField
          label={t('inspector.geometry.width')}
          value={page.width}
          suffix="px"
          min={MIN_PAGE_SIDE}
          max={MAX_PAGE_SIDE}
          onChange={(width) => void resizePage({ width })}
        />
        <NumberField
          label={t('inspector.geometry.height')}
          value={page.height}
          suffix="px"
          min={MIN_PAGE_SIDE}
          max={MAX_PAGE_SIDE}
          onChange={(height) => void resizePage({ height })}
        />
      </div>
    </section>
  )
}

function PageAdjustSection() {
  const page = useDocumentStore(selectActivePage)
  if (!page) return null
  return <AdjustSection target={{ kind: 'page', pageId: page.id }} adjustments={page.adjustments} />
}

export function InspectorPanel() {
  const { t } = useTranslation()
  const selected = useDocumentStore(useShallow(selectSelectedLayers))
  const pageId = useDocumentStore((s) => selectActivePage(s)?.id ?? '')
  const layer = selected.length === 1 ? selected[0] : undefined

  if (selected.length > 1) {
    return (
      <div className={styles.panel}>
        <section className={styles.section}>
          <h3 className={styles.heading}>{t('inspector.multi.selected', { count: selected.length })}</h3>
          <button className={ui.button} onClick={() => deleteLayers(selected.map((l) => l.id))}>
            {t('inspector.multi.delete')}
          </button>
        </section>
        <ArrangeSection ids={selected.map((l) => l.id)} />
      </div>
    )
  }

  return (
    <div className={styles.panel} data-testid="inspector">
      {!layer && <DocumentSection />}
      {!layer && <PageSection />}
      {!layer && <PageAdjustSection />}
      {layer && <GeometrySection layer={layer} />}
      {layer && <ArrangeSection ids={[layer.id]} />}
      {layer?.type === 'text' && <TextSection layer={layer} />}
      {layer?.type === 'shape' && <ShapeSection layer={layer} />}
      {layer?.type === 'image' && (
        <section className={styles.section}>
          <h3 className={styles.heading}>{t('inspector.image.heading')}</h3>
          <div className={styles.row}>
            <button className={ui.button} onClick={() => useToolStore.getState().setTool('crop')}>
              <Crop size={14} /> {t('inspector.image.crop')}
            </button>
            <button
              className={ui.button}
              title={t('inspector.image.setAsBackgroundHint')}
              onClick={() => void setAsBackground(layer.id)}
            >
              <Wallpaper size={14} /> {t('inspector.image.setAsBackground')}
            </button>
          </div>
        </section>
      )}
      {layer?.type === 'image' && (
        <AdjustSection
          target={{ kind: 'layer', pageId, layerId: layer.id }}
          adjustments={layer.adjustments}
        />
      )}
    </div>
  )
}
