import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Response as IpcResponse } from '@shared/ipc/contracts'
import { call } from '../../lib/ipc'
import { attempt, notify } from '../../ui/notify'
import ui from '../../ui/ui.module.css'
import { selectActivePage, useDocumentStore } from '../document/store'
import { useAiKey } from './ai-key'
import { useModelName } from './ai-models'
import { formatDate, formatNumber } from './format'
import { i18n } from '../../i18n'
import styles from './AiPanel.module.css'

type Usage = IpcResponse<'ai:usage'>
type HistoryItem = IpcResponse<'ai:history'>['items'][number]

function ModelName({ id }: { id: string }) {
  return <>{useModelName(id)}</>
}

/** Brings an image from the CallMissed account history into this project's results. */
async function importItem(item: HistoryItem): Promise<void> {
  await attempt(async () => {
    const { docId } = useDocumentStore.getState()
    const page = selectActivePage(useDocumentStore.getState())
    if (!docId || !page) return
    const { assetId, mime } = await call('ai:import', { docId, url: item.url })
    useDocumentStore.getState().record((d) => {
      d.assets[assetId] = { mime }
      d.generations = [
        ...(d.generations ?? []),
        {
          id: crypto.randomUUID(),
          assetId,
          prompt: item.prompt,
          model: item.model,
          size: item.size,
          revisedPrompt: item.revisedPrompt,
          credits: 0,
          pageId: page.id,
          createdAt: new Date(item.created ? item.created * 1000 : Date.now()).toISOString(),
          source: 'imported'
        }
      ]
    })
    notify.info(i18n.t('ai.usage.imported'))
  }, i18n.t('ai.usage.importError'))
}

/** What this app spent on CallMissed, and the images on the account (from any app) to import. */
export function UsageView() {
  const { t } = useTranslation()
  const configured = useAiKey((s) => s.configured)
  const [usage, setUsage] = useState<Usage | null>(null)
  const [history, setHistory] = useState<{ items: HistoryItem[]; next: string | null } | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    void call('ai:usage')
      .then(setUsage)
      .catch((e: unknown) => notify.error(e, i18n.t('ai.usage.readError')))
  }, [])

  const loadHistory = async (before: string | null) => {
    setLoading(true)
    try {
      const page = await call('ai:history', { before })
      setHistory((h) => ({
        items: [...(before ? (h?.items ?? []) : []), ...page.items],
        next: page.nextCursor
      }))
    } catch (error) {
      notify.error(error, t('ai.usage.historyError'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className={styles.panel} data-testid="ai-usage">
      <section className={styles.section}>
        <h3 className={styles.heading}>{t('ai.usage.spent')}</h3>
        {usage && (
          <div className={styles.stats}>
            <span className={styles.stat}>
              <strong>{formatNumber(usage.credits)}</strong>{' '}
              {t('ai.usage.creditsUnit', { count: usage.credits })}
            </span>
            <span className={styles.stat}>
              <strong>{formatNumber(usage.images)}</strong>{' '}
              {t('ai.usage.imagesUnit', { count: usage.images })}
            </span>
            <span className={styles.stat}>
              <strong>{formatNumber(usage.generations)}</strong>{' '}
              {t('ai.usage.generationsUnit', { count: usage.generations })}
            </span>
            <span className={styles.stat}>
              <strong>{formatNumber(usage.failures)}</strong>{' '}
              {t('ai.usage.failedUnit', { count: usage.failures })}
            </span>
          </div>
        )}
        {usage && usage.byModel.length > 0 && (
          <ul className={styles.rows}>
            {usage.byModel.map((m) => (
              <li key={m.model}>
                <span>
                  <ModelName id={m.model} />
                </span>
                <span>
                  {t('ai.usage.byModel', {
                    images: t('ai.prompt.images', { count: m.images }),
                    credits: t('ai.credits', { count: m.credits, credits: formatNumber(m.credits) })
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className={styles.meta}>{t('ai.usage.estimateNote')}</p>
      </section>

      <section className={styles.section}>
        <h3 className={styles.heading}>{t('ai.usage.accountImages')}</h3>
        {!configured ? (
          <p className={styles.meta}>{t('ai.usage.noKey')}</p>
        ) : history === null ? (
          <button className={ui.button} disabled={loading} onClick={() => void loadHistory(null)}>
            {loading ? t('common.loading') : t('ai.usage.show')}
          </button>
        ) : (
          <>
            {history.items.length === 0 && <p className={styles.meta}>{t('ai.usage.empty')}</p>}
            <ul className={styles.rows}>
              {history.items.map((item) => (
                <li key={item.id}>
                  <span title={item.revisedPrompt ?? item.prompt}>
                    {item.prompt || t('ai.usage.noPrompt')}
                    <br />
                    <span className={styles.meta}>
                      <ModelName id={item.model} />
                      {item.created ? ` · ${formatDate(new Date(item.created * 1000))}` : ''}
                    </span>
                  </span>
                  <button className={ui.button} onClick={() => void importItem(item)}>
                    {t('ai.usage.import')}
                  </button>
                </li>
              ))}
            </ul>
            {history.next && (
              <button className={ui.button} disabled={loading} onClick={() => void loadHistory(history.next)}>
                {loading ? t('common.loading') : t('ai.usage.loadMore')}
              </button>
            )}
          </>
        )}
      </section>
    </div>
  )
}
