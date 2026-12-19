import { z } from 'zod'
import { UiLanguage } from './i18n/languages'
import { ModelId } from './ml/models'

export const Settings = z.object({
  /** 'auto' uses the GPU (DirectML) when it works and falls back to CPU; 'off' always uses CPU. */
  gpu: z.enum(['auto', 'off']),
  /** The user finished or skipped the first-run "Set up AI features" screen. */
  modelSetupDone: z.boolean(),
  /**
   * Model files ("pack/file") that failed while running on this device's GPU; they run on CPU from then
   * on. Cleared when GPU acceleration is turned back on (e.g. after a driver update).
   */
  gpuIncompatible: z.array(z.string().max(200)).max(64),
  /** The interface language; absent until the user chooses one on the first-start language step. */
  uiLanguage: UiLanguage.optional(),
  /** The text recognizer new documents use (`ocr` or a language pack); absent means `ocr`. */
  ocrPack: ModelId.optional()
})
export type Settings = z.infer<typeof Settings>

export const DEFAULT_SETTINGS: Settings = { gpu: 'auto', modelSetupDone: false, gpuIncompatible: [] }

export const SettingsPatch = Settings.partial()
export type SettingsPatch = z.infer<typeof SettingsPatch>
