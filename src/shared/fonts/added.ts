import { z } from 'zod'

/** Font files a user can add (collections and web formats are not accepted). */
export const FONT_MIMES = ['font/ttf', 'font/otf'] as const
export const FontMime = z.enum(FONT_MIMES)
export type FontMime = z.infer<typeof FontMime>

/** The font format from the file's first four bytes (single TrueType / OpenType fonts only). */
export function sniffFontMime(bytes: Uint8Array): FontMime | null {
  const tag = String.fromCharCode(...bytes.subarray(0, 4))
  if (tag === 'OTTO') return 'font/otf'
  if (tag === '\0\x01\0\0' || tag === 'true') return 'font/ttf'
  return null
}

export const FONT_EXTENSIONS = ['ttf', 'otf'] as const
export const MAX_FONT_BYTES = 64 * 1024 ** 2

/** SHA-256 of the font file: one face, wherever it is stored. */
export const FaceId = z.string().regex(/^[0-9a-f]{64}$/)

/** A face of an added font: one file, one family. */
export const AddedFace = z.object({
  id: FaceId,
  family: z.string().min(1).max(200),
  /** A static face's weight, or the [min, max] range of a variable `wght` axis. */
  weight: z.union([z.number().int().min(1).max(1000), z.tuple([z.number(), z.number()])]),
  italic: z.boolean(),
  /** false when the font's licence (OS/2 fsType) forbids embedding it in documents. */
  embeddable: z.boolean(),
  mime: FontMime
})
export type AddedFace = z.infer<typeof AddedFace>

/** A face in the user's font library (`userData/fonts`). */
export const LibraryFace = AddedFace.extend({ bytes: z.number().int().positive() })
export type LibraryFace = z.infer<typeof LibraryFace>

/** Whether a face can draw `weight` (variable faces cover their whole range). */
export function faceCovers(face: Pick<AddedFace, 'weight'>, weight: number): boolean {
  return Array.isArray(face.weight)
    ? face.weight[0] <= weight && weight <= face.weight[1]
    : face.weight === weight
}
