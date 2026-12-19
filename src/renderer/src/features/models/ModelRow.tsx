import { useState } from 'react'
import { CheckCircle2, Download, FlaskConical, Loader2, Trash2, X } from 'lucide-react'
import type { ModelStatus } from '@shared/ml/models'
import { useTranslation } from 'react-i18next'
import { runJob } from '../ml/ml-client'
import { notify } from '../../ui/notify'
import ui from '../../ui/ui.module.css'
import { formatBytes, isBusy, modelActions, packDescription, packName } from './models-store'
import styles from './Models.module.css'

interface Props {
  status: ModelStatus
  /** Setup screen: a checkbox instead of per-row download buttons. */
  selectable?: { checked: boolean; onChange(checked: boolean): void }
}

export function ModelRow({ status, selectable }: Props) {
  const { t } = useTranslation()
  const name = packName(status)
  const [testing, setTesting] = useState(false)
  const busy = isBusy(status)
  const percent = status.totalBytes ? Math.floor((status.receivedBytes / status.totalBytes) * 100) : 0

  const test = async () => {
    setTesting(true)
    try {
      const result = await runJob('probe', { model: status.id })
      const device = result.provider === 'dml' ? t('models.row.deviceGpu') : t('models.row.deviceCpu')
      notify.info(t('models.row.testOk', { name, device, ms: result.loadMs }))
    } catch (error) {
      notify.error(error, t('models.row.testFailed', { name }))
    } finally {
      setTesting(false)
    }
  }

  return (
    <li className={styles.row} data-testid={`model-${status.id}`} data-state={status.state}>
      {selectable && status.state !== 'installed' && (
        <input
          type="checkbox"
          className={styles.check}
          aria-label={t('models.row.downloadNamed', { name })}
          checked={selectable.checked}
          disabled={busy}
          onChange={(e) => selectable.onChange(e.target.checked)}
        />
      )}
      {status.state === 'installed' && <CheckCircle2 size={18} className={styles.ok} />}
      <div className={styles.info}>
        <div className={styles.title}>
          <strong>{name}</strong>
          {status.group === 'optional' && <span className={styles.badge}>{t('models.row.optional')}</span>}
        </div>
        <p className={styles.description}>{packDescription(status)}</p>
        <p className={styles.meta}>
          {formatBytes(status.totalBytes)} · {status.license} ·{' '}
          <span data-testid="model-state">{t(`models.state.${status.state}`)}</span>
          {status.state === 'downloading' && ` ${percent}%`}
        </p>
        {busy && (
          <progress
            className={styles.progress}
            max={status.totalBytes}
            value={status.receivedBytes}
            aria-label={t('models.row.progress')}
          />
        )}
        {status.error && <p className={styles.error}>{status.error}</p>}
      </div>
      {!selectable && (
        <div className={styles.actions}>
          {busy && (
            <button className={ui.button} onClick={() => void modelActions.cancel(status.id)}>
              <X size={14} /> {t('common.cancel')}
            </button>
          )}
          {(status.state === 'missing' || status.state === 'error') && (
            <button className={ui.button} onClick={() => void modelActions.download([status.id])}>
              <Download size={14} /> {status.state === 'error' ? t('common.retry') : t('models.download')}
            </button>
          )}
          {status.state === 'installed' && (
            <>
              {/* Fonts have no model to load. */}
              {status.kind !== 'font' && (
                <button className={ui.button} disabled={testing} onClick={() => void test()}>
                  {testing ? <Loader2 size={14} className={styles.spin} /> : <FlaskConical size={14} />}{' '}
                  {t('models.row.test')}
                </button>
              )}
              <button
                className={ui.iconButton}
                aria-label={t('models.row.removeNamed', { name })}
                title={t('common.remove')}
                onClick={() => void modelActions.remove(status.id)}
              >
                <Trash2 size={16} />
              </button>
            </>
          )}
        </div>
      )}
    </li>
  )
}
