import { Crop } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import ui from '../../ui/ui.module.css'
import { FloatingBar } from '../../ui/FloatingBar'
import { useToolStore } from '../tools/tool-store'
import { applyCrop, cancelCrop, useCropStore } from './crop'

/** Apply / Cancel while the Crop tool is active. */
export function CropBar() {
  const { t } = useTranslation()
  const tool = useToolStore((s) => s.tool)
  const target = useCropStore((s) => s.target)
  if (tool !== 'crop' || !target) return null
  return (
    <FloatingBar
      testId="crop-bar"
      status="ready"
      text={t(target.kind === 'page' ? 'objects.crop.hintPage' : 'objects.crop.hintImage')}
      icon={<Crop size={16} />}
      onClose={cancelCrop}
      closeLabel={t('objects.crop.cancel')}
    >
      <button className={ui.primaryButton} onClick={() => void applyCrop()}>
        {t('common.apply')}
      </button>
    </FloatingBar>
  )
}
