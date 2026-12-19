import { z } from 'zod'

/** Built-in tool packs; language and font packs add more ids through the manifest. */
export const TOOL_IDS = ['ocr', 'segment', 'inpaint', 'remove-bg'] as const
/** A pack id from the manifest (tools, OCR languages, fonts). */
export const ModelId = z.string().regex(/^[a-z0-9-]{1,32}$/)
export type ModelId = z.infer<typeof ModelId>

/** tool: an AI model for a feature; ocr-language: a text recognizer; font: fonts for a script. */
export const PackKind = z.enum(['tool', 'ocr-language', 'font'])
export type PackKind = z.infer<typeof PackKind>

/** A face inside a font pack. */
export const PackFont = z.object({
  file: z.string().regex(/^[\w.,[\]-]+$/),
  family: z.string().min(1).max(200),
  weight: z.tuple([z.number(), z.number()])
})
export type PackFont = z.infer<typeof PackFont>

export const ModelFile = z.object({
  /** File name inside models/<id>/ (ONNX external-data files must keep their original names). */
  name: z.string().regex(/^[\w.,[\]-]+$/),
  /** Tried in order; the first is the primary source, the rest are mirrors. */
  urls: z.array(z.url({ protocol: /^https?$/ })).min(1),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  bytes: z.number().int().positive()
})

export const ModelPack = z.object({
  id: ModelId,
  name: z.string(),
  description: z.string(),
  group: z.enum(['essential', 'optional']),
  license: z.string(),
  /** Upstream page, for attribution. */
  source: z.url(),
  /** Bumped when files change, so installed packs are re-downloaded. */
  version: z.string(),
  /** false: always run on CPU (the model fails or gains nothing on DirectML). Default true. */
  gpu: z.boolean().optional(),
  /** Default 'tool'. */
  kind: PackKind.optional(),
  /** Languages a text recognizer reads (BCP 47); the `ocr` tool pack is the default recognizer. */
  languages: z.array(z.string()).optional(),
  /** Scripts a font pack covers (ISO 15924, e.g. Hans, Kore). */
  scripts: z.array(z.string()).optional(),
  /** Faces of a font pack. */
  fonts: z.array(PackFont).optional(),
  files: z.array(ModelFile).min(1)
})

export const ModelManifest = z.object({
  /** 2 adds language and font packs; 1 is still read. */
  schema: z.union([z.literal(1), z.literal(2)]),
  packs: z.array(ModelPack).min(1)
})

export type ModelFile = z.infer<typeof ModelFile>
export type ModelPack = z.infer<typeof ModelPack>
export type ModelManifest = z.infer<typeof ModelManifest>

export const ModelState = z.enum(['missing', 'queued', 'downloading', 'verifying', 'installed', 'error'])

export const ModelStatus = z.object({
  id: ModelId,
  name: z.string(),
  description: z.string(),
  group: ModelPack.shape.group,
  kind: PackKind,
  languages: z.array(z.string()),
  scripts: z.array(z.string()),
  license: z.string(),
  totalBytes: z.number(),
  state: ModelState,
  receivedBytes: z.number(),
  error: z.string().nullable()
})
export type ModelStatus = z.infer<typeof ModelStatus>

export const packBytes = (pack: ModelPack): number => pack.files.reduce((sum, f) => sum + f.bytes, 0)

export const packKind = (pack: Pick<ModelPack, 'kind'>): PackKind => pack.kind ?? 'tool'

/** Packs that recognize text: the default `ocr` tool and the language packs. */
export const isTextLanguagePack = (pack: Pick<ModelPack, 'id' | 'kind'>): boolean =>
  pack.id === 'ocr' || pack.kind === 'ocr-language'
