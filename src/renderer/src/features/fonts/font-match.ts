import { facesSettled, onFaceLoaded } from './added-fonts'
import type {
  FontMatchRequest,
  FontMatchResult,
  FontWorkerMessage,
  FontWorkerReply
} from './font-match-protocol'

let worker: Worker | null = null
/** Faces loaded before the worker started have been posted to it (replays are asynchronous). */
let facesPosted: Promise<unknown> = Promise.resolve()
let nextId = 1
const pending = new Map<number, { resolve(r: FontMatchResult | null): void; reject(e: Error): void }>()

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./font-match.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (event: MessageEvent<FontWorkerReply>) => {
    const reply = event.data
    const entry = pending.get(reply.id)
    if (!entry) return
    pending.delete(reply.id)
    if ('error' in reply) entry.reject(new Error(reply.error))
    else entry.resolve(reply.result)
  }
  worker.postMessage({ type: 'init', baseUrl: document.baseURI } satisfies FontWorkerMessage)
  // Added fonts (library and project copies) are candidates too, including ones added later.
  onFaceLoaded(({ face, bytes }) =>
    worker?.postMessage({
      type: 'add-face',
      face: {
        family: face.family,
        weight: face.weight,
        italic: face.italic,
        bytes,
        ...(face.scripts ? { scripts: face.scripts } : {})
      }
    } satisfies FontWorkerMessage)
  )
  // Replayed faces are posted as their promises settle; matches must not overtake them.
  facesPosted = facesSettled()
  return worker
}

/** Finds the bundled, system, pack or added font that best reproduces the ink of a text line (null if none fits). */
export async function matchFont(request: FontMatchRequest): Promise<FontMatchResult | null> {
  const id = nextId++
  const target = getWorker()
  await facesPosted
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    target.postMessage({ type: 'match', id, request } satisfies FontWorkerMessage)
  })
}
