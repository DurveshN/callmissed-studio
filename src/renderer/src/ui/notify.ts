import { create } from 'zustand'
import { StudioError } from '@shared/ipc/result'
import { i18n } from '../i18n'

export interface Toast {
  id: number
  kind: 'info' | 'error'
  message: string
}

interface ToastState {
  toasts: Toast[]
  push(kind: Toast['kind'], message: string): void
  dismiss(id: number): void
}

let nextId = 1
const TOAST_MS = 5000

export const useToastStore = create<ToastState>()((set, get) => ({
  toasts: [],
  push: (kind, message) => {
    const id = nextId++
    set({ toasts: [...get().toasts, { id, kind, message }] })
    setTimeout(() => get().dismiss(id), TOAST_MS)
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) })
}))

/**
 * The text of a coded error (ML worker errors): the worker writes English, so other languages show
 * the translation for its code when there is one.
 */
function codedMessage(error: Error & { code: string }): string {
  const key = `ml.errors.${error.code}`
  return i18n.language !== 'en' && i18n.exists(key) ? i18n.t(key as 'ml.errors.INTERNAL') : error.message
}

export const notify = {
  info: (message: string) => useToastStore.getState().push('info', message),
  error: (error: unknown, fallback?: string) => {
    console.error(error)
    const lead = fallback ?? i18n.t('common.somethingWentWrong')
    // Errors carrying a code (IPC and ML errors) have messages written for users; show them.
    const coded = error instanceof Error && typeof (error as { code?: unknown }).code === 'string'
    const message =
      error instanceof StudioError
        ? error.message
        : coded
          ? i18n.t('app.errorWithReason', {
              message: lead,
              reason: codedMessage(error as Error & { code: string })
            })
          : lead
    useToastStore.getState().push('error', message)
  }
}

/** Runs an async UI action, reporting failures as a toast. */
export async function attempt(action: () => Promise<unknown>, fallback?: string): Promise<void> {
  try {
    await action()
  } catch (error) {
    notify.error(error, fallback)
  }
}
