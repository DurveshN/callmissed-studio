import { Plus, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { i18n } from '../../i18n'
import type { LibraryFace } from '@shared/fonts/added'
import { addFontFile, removeLibraryFace, useAddedFonts } from '../fonts/added-fonts'
import { formatBytes } from '../models/models-store'
import { notify } from '../../ui/notify'
import ui from '../../ui/ui.module.css'
import rows from '../models/Models.module.css'
import styles from './SettingsDialog.module.css'

/** "400", "100–900", "700 italic" (the weight numbers are the same in every language). */
const style = (face: LibraryFace) => {
  const weight = Array.isArray(face.weight) ? `${face.weight[0]}–${face.weight[1]}` : String(face.weight)
  return face.italic ? i18n.t('fonts.settings.italicStyle', { weight }) : weight
}

/** Settings → Fonts: the font library (projects keep their own copies of the fonts they use). */
export function FontsSection() {
  const { t } = useTranslation()
  const library = useAddedFonts((s) => s.library)

  const add = () =>
    void addFontFile()
      .then((family) => family && notify.info(t('fonts.settings.added', { family })))
      .catch((error: unknown) => notify.error(error, t('fonts.errors.add')))
  const remove = (face: LibraryFace) =>
    void removeLibraryFace(face.id).catch((error: unknown) => notify.error(error, t('fonts.errors.remove')))

  return (
    <section className={styles.section} data-testid="fonts-section">
      <h3 className={styles.heading}>{t('fonts.settings.heading')}</h3>
      <p className={styles.hint}>{t('fonts.settings.hint')}</p>
      {library.length > 0 && (
        <ul className={styles.list}>
          {library.map((face) => (
            <li key={face.id} className={rows.row} data-testid="added-font">
              <div className={rows.info}>
                <strong style={{ fontFamily: `"${face.family}"` }}>{face.family}</strong>
                <p className={rows.meta}>
                  {style(face)} · {formatBytes(face.bytes)}
                  {!face.embeddable && ` · ${t('fonts.settings.notEmbeddable')}`}
                </p>
              </div>
              <div className={rows.actions}>
                <button
                  className={ui.iconButton}
                  aria-label={t('fonts.settings.removeNamed', { family: face.family, style: style(face) })}
                  title={t('common.remove')}
                  onClick={() => remove(face)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div>
        <button className={ui.button} onClick={add}>
          <Plus size={14} /> {t('fonts.addFile')}
        </button>
      </div>
    </section>
  )
}
