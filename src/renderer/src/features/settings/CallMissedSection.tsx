import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { i18n } from '../../i18n'
import { call } from '../../lib/ipc'
import { notify } from '../../ui/notify'
import ui from '../../ui/ui.module.css'
import { refreshKeyStatus, removeKey, saveKey, useAiKey } from '../ai/ai-key'
import { loadAiModels } from '../ai/ai-models'
import styles from './SettingsDialog.module.css'

/** The shape of a CallMissed key (the same in every language). */
const KEY_PLACEHOLDER = 'cm_…'

type Check = { state: 'idle' | 'busy' } | { state: 'ok' } | { state: 'failed'; message: string }

/** CallMissed API key: set, test, remove. The key is stored encrypted by main and never shown again. */
export function CallMissedSection() {
  const { t } = useTranslation()
  const { configured, hint, secureStorage } = useAiKey()
  const [draft, setDraft] = useState('')
  const [check, setCheck] = useState<Check>({ state: 'idle' })

  useEffect(
    () =>
      void refreshKeyStatus().catch((e: unknown) =>
        notify.error(e, i18n.t('settings.callmissed.errors.read'))
      ),
    []
  )

  const test = async () => {
    setCheck({ state: 'busy' })
    try {
      await call('ai:test-key')
      setCheck({ state: 'ok' })
    } catch (error) {
      setCheck({ state: 'failed', message: error instanceof Error ? error.message : String(error) })
    }
  }

  const save = async () => {
    try {
      await saveKey(draft)
      setDraft('')
      await test()
      // A new key may see different models (plan, key restrictions): fetch its list.
      void loadAiModels()
    } catch (error) {
      notify.error(error, t('settings.callmissed.errors.save'))
    }
  }

  return (
    <section className={styles.section} data-testid="callmissed-settings">
      <h3 className={styles.heading}>{t('settings.callmissed.heading')}</h3>
      <p className={styles.hint}>{t('settings.callmissed.hint')}</p>
      {configured ? (
        <div className={styles.keyRow}>
          <span>
            {t('settings.callmissed.key')} <code className={ui.mono}>{hint}</code>
          </span>
          <button className={ui.button} disabled={check.state === 'busy'} onClick={() => void test()}>
            {t('settings.callmissed.test')}
          </button>
          <button
            className={ui.button}
            onClick={() => {
              setCheck({ state: 'idle' })
              void removeKey()
                .then(() => loadAiModels())
                .catch((e: unknown) => notify.error(e, t('settings.callmissed.errors.remove')))
            }}
          >
            {t('common.remove')}
          </button>
        </div>
      ) : (
        <form
          className={styles.keyRow}
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <input
            className={ui.input}
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder={KEY_PLACEHOLDER}
            aria-label={t('settings.callmissed.keyLabel')}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button className={ui.primaryButton} type="submit" disabled={!draft.trim() || !secureStorage}>
            {t('settings.callmissed.saveKey')}
          </button>
        </form>
      )}
      {!secureStorage && <p className={styles.error}>{t('settings.callmissed.noSecureStorage')}</p>}
      {check.state === 'busy' && <p className={styles.hint}>{t('settings.callmissed.checking')}</p>}
      {check.state === 'ok' && <p className={styles.success}>{t('settings.callmissed.works')}</p>}
      {check.state === 'failed' && <p className={styles.error}>{check.message}</p>}
    </section>
  )
}
