import type { Script } from '@shared/fonts/scripts'

/** Line height of text layers created from detected text (the matcher positions ink for it). */
export const TEXT_LINE_HEIGHT = 1.2

export interface FontMatchRequest {
  text: string
  /** Ink coverage of the upright line crop (0..255). */
  mask: Uint8Array
  width: number
  height: number
}

export interface FontCandidate {
  family: string
  weight: number
  /** Font size in crop pixels. */
  fontSize: number
  /** Overlap score in [-0.6, 1]; higher is better. */
  score: number
  /**
   * Where the text box's top-left must sit, relative to the crop's top-left, so the rendered ink
   * lands on the original ink (crop pixels).
   */
  inkLeft: number
  inkTop: number
}

/** The best candidate, plus the top candidates in score order (for consistency across lines). */
export interface FontMatchResult extends FontCandidate {
  alternatives: FontCandidate[]
}

/** An added font face for the worker to register and consider. */
export interface WorkerFace {
  family: string
  weight: number | [number, number]
  italic: boolean
  bytes: Uint8Array
  /** Font pack faces are for these scripts; added fonts have none (matched by coverage). */
  scripts?: Script[]
}

export type FontWorkerMessage =
  | { type: 'init'; baseUrl: string }
  | { type: 'add-face'; face: WorkerFace }
  | { type: 'match'; id: number; request: FontMatchRequest }

export type FontWorkerReply = { id: number; result: FontMatchResult | null } | { id: number; error: string }
