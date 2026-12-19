import { Check, ChevronUp, RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AiModel } from '@shared/ai/models'
import { useSettingsUi } from '../settings/settings-ui'
import { useAiKey } from './ai-key'
import { loadAiModels, useAiModels } from './ai-models'
import { useGenerate } from './generate'
import { ago, formatNumber } from './format'
import styles from './PromptBar.module.css'

function ModelOption({ model, selected, onPick }: { model: AiModel; selected: boolean; onPick(): void }) {
  const { t } = useTranslation()
  return (
    <li>
      <button
        type="button"
        role="option"
        aria-selected={selected}
        aria-disabled={!model.available}
        className={styles.option}
        disabled={!model.available}
        onClick={onPick}
        data-testid="model-option"
      >
        <span className={styles.optionHead}>
          <strong>{model.name}</strong>
          <span className={styles.optionPrice}>
            {t('ai.picker.perImage', { count: model.credits, credits: formatNumber(model.credits) })}
          </span>
          {selected && <Check size={16} className={styles.check} />}
        </span>
        <span className={styles.optionMeta}>
          <span>{model.provider}</span>
          {model.minPlan && (
            <span className={styles.badge} data-plan={model.minPlan}>
              {t(`ai.plans.${model.minPlan}`)}
            </span>
          )}
          {!model.available && (
            <span className={styles.badgeWarn}>{model.note ?? t('ai.picker.unavailable')}</span>
          )}
        </span>
        {model.description && <span className={styles.optionText}>{model.description}</span>}
      </button>
    </li>
  )
}

/** The model button and its list: the image models CallMissed offers for this key, with prices. */
export function ModelPicker({ disabled }: { disabled: boolean }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const configured = useAiKey((s) => s.configured)
  const { list, loading } = useAiModels()
  const modelId = useGenerate((s) => s.model)
  const current = list?.models.find((m) => m.id === modelId)

  // Close when clicking elsewhere or pressing Escape.
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  return (
    <div className={styles.picker} ref={ref}>
      <button
        type="button"
        className={styles.pickerButton}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('ai.picker.label')}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
      >
        <span className={styles.pickerName}>
          {current?.name ?? (loading ? t('ai.picker.loading') : t('ai.picker.choose'))}
        </span>
        <ChevronUp size={14} className={styles.chevron} data-open={open} />
      </button>
      {open && (
        <div className={styles.popover} data-testid="model-picker">
          <div className={styles.popoverHead}>
            <span>{t('ai.picker.heading')}</span>
            <button
              type="button"
              className={styles.refresh}
              title={t('ai.picker.refreshTitle')}
              aria-label={t('ai.picker.refresh')}
              disabled={loading}
              onClick={() => void loadAiModels(true)}
            >
              <RefreshCw size={14} className={loading ? styles.spin : undefined} />
            </button>
          </div>
          {!configured ? (
            <div className={styles.popoverEmpty}>
              <p>{t('ai.picker.noKey')}</p>
              <button
                type="button"
                className={styles.linkButton}
                onClick={() => {
                  setOpen(false)
                  useSettingsUi.getState().setOpen(true)
                }}
              >
                {t('ai.picker.openSettings')}
              </button>
            </div>
          ) : !list || list.models.length === 0 ? (
            <p className={styles.popoverEmpty}>{loading ? t('ai.picker.loading') : t('ai.picker.none')}</p>
          ) : (
            <ul role="listbox" aria-label={t('ai.picker.listLabel')} className={styles.options}>
              {list.models.map((m) => (
                <ModelOption
                  key={m.id}
                  model={m}
                  selected={m.id === modelId}
                  onPick={() => {
                    useGenerate.setState({ model: m.id })
                    setOpen(false)
                  }}
                />
              ))}
            </ul>
          )}
          {list && (
            <p className={styles.popoverFoot}>
              {t('ai.picker.updated', { when: ago(list.fetchedAt) })}
              {list.keyChecked ? '' : ` · ${t('ai.picker.notChecked')}`}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
