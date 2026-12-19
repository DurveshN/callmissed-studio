import { useDocumentStore } from '../document/store'
import { useTranslation } from 'react-i18next'
import { notify } from '../../ui/notify'
import { addedFamilies, addFontFile, ensureFamilyInDocument, useAddedFonts } from './added-fonts'
import { ALL_FONTS, fontByFamily } from './catalog'
import ui from '../../ui/ui.module.css'

const ADD_FONT = '\u0000add-font'

/**
 * Font family picker: the included fonts, Windows fonts and added fonts (each shown in its own face),
 * then "Add font file…". An added family is copied into the project before it is applied.
 */
export function FontSelect({
  value,
  onChange,
  className = ui.select
}: {
  value: string
  onChange(family: string): void
  className?: string
}) {
  const { t } = useTranslation()
  const library = useAddedFonts((s) => s.library)
  const packFamilies = useAddedFonts((s) => s.packFamilies)
  const documentFaces = useDocumentStore((s) => s.doc?.fonts)
  const added = addedFamilies(library, documentFaces)

  const choose = (family: string) => {
    const pick = family === ADD_FONT ? addFontFile() : Promise.resolve(family)
    void pick
      .then(async (chosen) => {
        if (!chosen) return
        if (!fontByFamily(chosen)) await ensureFamilyInDocument(chosen)
        onChange(chosen)
      })
      .catch((error: unknown) => notify.error(error, t('fonts.errors.add')))
  }

  return (
    <select
      className={className}
      aria-label={t('fonts.picker.label')}
      value={value}
      onChange={(e) => choose(e.target.value)}
    >
      {!fontByFamily(value) && !added.includes(value) && !packFamilies.includes(value) && (
        <option value={value}>{value}</option>
      )}
      <optgroup label={t('fonts.picker.included')}>
        {ALL_FONTS.filter((f) => f.source === 'bundled').map((f) => (
          <option key={f.family} value={f.family} style={{ fontFamily: f.family }}>
            {f.family}
          </option>
        ))}
      </optgroup>
      <optgroup label={t('fonts.picker.windows')}>
        {ALL_FONTS.filter((f) => f.source === 'system').map((f) => (
          <option key={f.family} value={f.family} style={{ fontFamily: f.family }}>
            {f.family}
          </option>
        ))}
      </optgroup>
      {packFamilies.length > 0 && (
        <optgroup label={t('fonts.picker.packs')}>
          {packFamilies.map((family) => (
            <option key={family} value={family} style={{ fontFamily: `"${family}"` }}>
              {family}
            </option>
          ))}
        </optgroup>
      )}
      {added.length > 0 && (
        <optgroup label={t('fonts.picker.added')}>
          {added.map((family) => (
            <option key={family} value={family} style={{ fontFamily: `"${family}"` }}>
              {family}
            </option>
          ))}
        </optgroup>
      )}
      <option value={ADD_FONT}>{t('fonts.addFile')}</option>
    </select>
  )
}
