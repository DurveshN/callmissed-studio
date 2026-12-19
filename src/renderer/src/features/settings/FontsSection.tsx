import { Plus, Trash2 } from 'lucide-react'
import type { LibraryFace } from '@shared/fonts/added'
import { addFontFile, removeLibraryFace, useAddedFonts } from '../fonts/added-fonts'
import { formatBytes } from '../models/models-store'
import { notify } from '../../ui/notify'
import ui from '../../ui/ui.module.css'
import rows from '../models/Models.module.css'
import styles from './SettingsDialog.module.css'

const style = (face: LibraryFace) => {
  const weight = Array.isArray(face.weight) ? `${face.weight[0]}–${face.weight[1]}` : String(face.weight)
  return `${weight}${face.italic ? ' italic' : ''}`
}

/** Settings → Fonts: the font library (projects keep their own copies of the fonts they use). */
export function FontsSection() {
  const library = useAddedFonts((s) => s.library)

  const add = () =>
    void addFontFile()
      .then((family) => family && notify.info(`Added “${family}”.`))
      .catch((error: unknown) => notify.error(error, 'Could not add the font'))
  const remove = (face: LibraryFace) =>
    void removeLibraryFace(face.id).catch((error: unknown) =>
      notify.error(error, 'Could not remove the font')
    )

  return (
    <section className={styles.section} data-testid="fonts-section">
      <h3 className={styles.heading}>Fonts</h3>
      <p className={styles.hint}>
        Fonts you add are available in every project. A project keeps its own copy of the fonts it uses, so it
        looks the same on another computer. Only add fonts you are allowed to use and embed.
      </p>
      {library.length > 0 && (
        <ul className={styles.list}>
          {library.map((face) => (
            <li key={face.id} className={rows.row} data-testid="added-font">
              <div className={rows.info}>
                <strong style={{ fontFamily: `"${face.family}"` }}>{face.family}</strong>
                <p className={rows.meta}>
                  {style(face)} · {formatBytes(face.bytes)}
                  {!face.embeddable && ' · Cannot be embedded in PDFs'}
                </p>
              </div>
              <div className={rows.actions}>
                <button
                  className={ui.iconButton}
                  aria-label={`Remove ${face.family} ${style(face)}`}
                  title="Remove"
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
          <Plus size={14} /> Add font file…
        </button>
      </div>
    </section>
  )
}
