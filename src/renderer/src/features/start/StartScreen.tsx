import { FileImage, FolderOpen, History, Settings, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { RecentProject, Recoverable } from '@shared/ipc/contracts'
import { call } from '../../lib/ipc'
import { commands } from '../commands/commands'
import { useSettingsUi } from '../settings/settings-ui'
import ui from '../../ui/ui.module.css'
import styles from './StartScreen.module.css'

const formatDate = (iso: string, language: string) =>
  new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))

export function StartScreen() {
  const { t, i18n } = useTranslation()
  const [recent, setRecent] = useState<RecentProject[]>([])
  const [recoverable, setRecoverable] = useState<Recoverable[]>([])

  const refresh = useCallback(() => {
    call('library:recent').then(setRecent).catch(console.error)
    call('workspace:list-recoverable').then(setRecoverable).catch(console.error)
  }, [])

  useEffect(refresh, [refresh])

  return (
    <div className={styles.screen}>
      <div className={styles.content}>
        <header className={styles.hero}>
          <img className={styles.logo} src="./icon.png" alt="" />
          <div className={styles.heroText}>
            <h1 className={styles.title}>CallMissed Studio</h1>
            <p className={styles.subtitle}>{t('start.subtitle')}</p>
          </div>
          <button className={ui.button} onClick={() => useSettingsUi.getState().setOpen(true)}>
            <Settings size={16} /> {t('start.settings')}
          </button>
        </header>

        <button
          className={styles.dropZone}
          onClick={() => void commands.openDialog()}
          data-testid="open-file"
        >
          <FolderOpen size={28} />
          <strong>{t('start.open.title')}</strong>
          <span>{t('start.open.hint')}</span>
        </button>

        {recoverable.length > 0 && (
          <section className={styles.section}>
            <h2 className={styles.heading}>
              <History size={16} /> {t('start.recover.heading')}
            </h2>
            <ul className={styles.list}>
              {recoverable.map((r) => (
                <li key={r.docId} className={styles.item}>
                  <div className={styles.itemText}>
                    <strong>{r.name}</strong>
                    <span>
                      {t('start.recover.lastChange', { date: formatDate(r.updatedAt, i18n.language) })}
                    </span>
                  </div>
                  <button className={ui.primaryButton} onClick={() => void commands.recover(r.docId)}>
                    {t('start.recover.recover')}
                  </button>
                  <button
                    className={ui.button}
                    onClick={() => void commands.discardRecovery(r.docId).then(refresh)}
                  >
                    {t('start.recover.discard')}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {recent.length > 0 && (
          <section className={styles.section}>
            <h2 className={styles.heading}>{t('start.recent.heading')}</h2>
            <ul className={styles.grid}>
              {recent.map((p) => (
                <li key={p.path} className={styles.card}>
                  <button
                    className={styles.cardButton}
                    onClick={() => void commands.openPath(p.path)}
                    title={p.path}
                  >
                    {p.thumbnail ? (
                      <img className={styles.thumb} src={p.thumbnail} alt="" />
                    ) : (
                      <span className={styles.thumb}>
                        <FileImage size={28} />
                      </span>
                    )}
                    <strong className={styles.cardName}>{p.name}</strong>
                    <span className={styles.cardDate}>{formatDate(p.lastOpenedAt, i18n.language)}</span>
                  </button>
                  <button
                    className={`${ui.iconButton} ${styles.forget}`}
                    aria-label={t('start.recent.forgetNamed', { name: p.name })}
                    title={t('start.recent.forget')}
                    onClick={() => void call('library:forget', { path: p.path }).then(refresh)}
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}
