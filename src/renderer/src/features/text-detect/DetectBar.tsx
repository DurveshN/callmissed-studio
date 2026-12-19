import { ScanText } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import ui from '../../ui/ui.module.css'
import { FloatingBar } from '../../ui/FloatingBar'
import { cancelDetect, convertLines, liftLines } from './detect'
import { useDetectStore } from './detect-store'

/** Floating status bar over the canvas while Detect Text is active. */
export function DetectBar() {
  const { t } = useTranslation()
  const { status, progress, lines, message, target } = useDetectStore()
  if (status === 'idle') return null
  const printed = lines.filter((l) => !l.handwriting)
  const handwritten = lines.filter((l) => l.handwriting)
  const busy = status === 'preparing' || status === 'detecting' || status === 'converting'
  const inLayer = target?.kind === 'layer'

  let text: string
  if (status === 'preparing') text = message ?? t('detect.bar.preparing')
  else if (status === 'detecting')
    text = message ?? (inLayer ? t('detect.bar.findingLayer') : t('detect.bar.findingPage'))
  else if (status === 'converting') text = t('detect.bar.converting')
  else if (status === 'error') text = message ?? t('detect.bar.failed')
  else if (lines.length === 0) text = message ?? t('detect.bar.noText')
  else {
    const count = lines.length
    const found = inLayer ? t('detect.bar.foundLayer', { count }) : t('detect.bar.foundPage', { count })
    text = handwritten.length
      ? t('detect.bar.foundHandwritten', { found, count: handwritten.length })
      : t('detect.bar.foundClick', { found })
  }

  return (
    <FloatingBar
      testId="detect-bar"
      status={status}
      text={text}
      icon={<ScanText size={16} />}
      busy={busy}
      progress={progress}
      onClose={cancelDetect}
      closeLabel={t('detect.bar.close')}
    >
      {status === 'ready' && handwritten.length > 0 && (
        <button
          className={ui.button}
          title={t('detect.bar.liftTitle')}
          onClick={() => void liftLines(handwritten.map((l) => l.id))}
        >
          {t('detect.bar.lift')}
        </button>
      )}
      {status === 'ready' && printed.length > 0 && (
        <button className={ui.primaryButton} onClick={() => void convertLines(printed.map((l) => l.id))}>
          {t('detect.bar.convertAll')}
        </button>
      )}
    </FloatingBar>
  )
}
