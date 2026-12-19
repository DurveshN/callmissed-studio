/* Locale files, one per area (so areas can be translated independently). Keep in step with AREAS. */
import en_common from './locales/en/common.json'
import en_app from './locales/en/app.json'
import en_start from './locales/en/start.json'
import en_editor from './locales/en/editor.json'
import en_canvas from './locales/en/canvas.json'
import en_inspector from './locales/en/inspector.json'
import en_layers from './locales/en/layers.json'
import en_pages from './locales/en/pages.json'
import en_text from './locales/en/text.json'
import en_detect from './locales/en/detect.json'
import en_objects from './locales/en/objects.json'
import en_export from './locales/en/export.json'
import en_ai from './locales/en/ai.json'
import en_models from './locales/en/models.json'
import en_settings from './locales/en/settings.json'
import en_fonts from './locales/en/fonts.json'
import en_main from './locales/en/main.json'
import en_ml from './locales/en/ml.json'
import zhCN_common from './locales/zh-CN/common.json'
import zhCN_app from './locales/zh-CN/app.json'
import zhCN_start from './locales/zh-CN/start.json'
import zhCN_editor from './locales/zh-CN/editor.json'
import zhCN_canvas from './locales/zh-CN/canvas.json'
import zhCN_inspector from './locales/zh-CN/inspector.json'
import zhCN_layers from './locales/zh-CN/layers.json'
import zhCN_pages from './locales/zh-CN/pages.json'
import zhCN_text from './locales/zh-CN/text.json'
import zhCN_detect from './locales/zh-CN/detect.json'
import zhCN_objects from './locales/zh-CN/objects.json'
import zhCN_export from './locales/zh-CN/export.json'
import zhCN_ai from './locales/zh-CN/ai.json'
import zhCN_models from './locales/zh-CN/models.json'
import zhCN_settings from './locales/zh-CN/settings.json'
import zhCN_fonts from './locales/zh-CN/fonts.json'
import zhCN_main from './locales/zh-CN/main.json'
import zhCN_ml from './locales/zh-CN/ml.json'
import zhTW_common from './locales/zh-TW/common.json'
import zhTW_app from './locales/zh-TW/app.json'
import zhTW_start from './locales/zh-TW/start.json'
import zhTW_editor from './locales/zh-TW/editor.json'
import zhTW_canvas from './locales/zh-TW/canvas.json'
import zhTW_inspector from './locales/zh-TW/inspector.json'
import zhTW_layers from './locales/zh-TW/layers.json'
import zhTW_pages from './locales/zh-TW/pages.json'
import zhTW_text from './locales/zh-TW/text.json'
import zhTW_detect from './locales/zh-TW/detect.json'
import zhTW_objects from './locales/zh-TW/objects.json'
import zhTW_export from './locales/zh-TW/export.json'
import zhTW_ai from './locales/zh-TW/ai.json'
import zhTW_models from './locales/zh-TW/models.json'
import zhTW_settings from './locales/zh-TW/settings.json'
import zhTW_fonts from './locales/zh-TW/fonts.json'
import zhTW_main from './locales/zh-TW/main.json'
import zhTW_ml from './locales/zh-TW/ml.json'
import type { UiLanguage } from './languages'

export const AREAS = [
  'common',
  'app',
  'start',
  'editor',
  'canvas',
  'inspector',
  'layers',
  'pages',
  'text',
  'detect',
  'objects',
  'export',
  'ai',
  'models',
  'settings',
  'fonts',
  'main',
  'ml'
] as const

const en = {
  common: en_common,
  app: en_app,
  start: en_start,
  editor: en_editor,
  canvas: en_canvas,
  inspector: en_inspector,
  layers: en_layers,
  pages: en_pages,
  text: en_text,
  detect: en_detect,
  objects: en_objects,
  export: en_export,
  ai: en_ai,
  models: en_models,
  settings: en_settings,
  fonts: en_fonts,
  main: en_main,
  ml: en_ml
}
const zhCN = {
  common: zhCN_common,
  app: zhCN_app,
  start: zhCN_start,
  editor: zhCN_editor,
  canvas: zhCN_canvas,
  inspector: zhCN_inspector,
  layers: zhCN_layers,
  pages: zhCN_pages,
  text: zhCN_text,
  detect: zhCN_detect,
  objects: zhCN_objects,
  export: zhCN_export,
  ai: zhCN_ai,
  models: zhCN_models,
  settings: zhCN_settings,
  fonts: zhCN_fonts,
  main: zhCN_main,
  ml: zhCN_ml
}
const zhTW = {
  common: zhTW_common,
  app: zhTW_app,
  start: zhTW_start,
  editor: zhTW_editor,
  canvas: zhTW_canvas,
  inspector: zhTW_inspector,
  layers: zhTW_layers,
  pages: zhTW_pages,
  text: zhTW_text,
  detect: zhTW_detect,
  objects: zhTW_objects,
  export: zhTW_export,
  ai: zhTW_ai,
  models: zhTW_models,
  settings: zhTW_settings,
  fonts: zhTW_fonts,
  main: zhTW_main,
  ml: zhTW_ml
}

/** English is the source: its shape is the type of every key. */
export type Translation = typeof en

/** Translations by language; other languages must have exactly the English keys (unit-tested). */
export const resources: Record<UiLanguage, { translation: Translation }> = {
  en: { translation: en },
  'zh-CN': { translation: zhCN as unknown as Translation },
  'zh-TW': { translation: zhTW as unknown as Translation }
}
