import { i18n } from '../../i18n'
import type { Layer } from '@shared/document/model'
import { shiftLayers } from '../document/layer-ops'

export type ArrangeAction = 'front' | 'forward' | 'backward' | 'back'

const DELTA: Record<ArrangeAction, number> = { front: Infinity, forward: 1, backward: -1, back: -Infinity }

export const ARRANGE_ACTIONS: { action: ArrangeAction; shortcut: string }[] = [
  { action: 'front', shortcut: 'Ctrl+Shift+]' },
  { action: 'forward', shortcut: 'Ctrl+]' },
  { action: 'backward', shortcut: 'Ctrl+[' },
  { action: 'back', shortcut: 'Ctrl+Shift+[' }
]

/** The action's name in the interface language. */
export const arrangeLabel = (action: ArrangeAction): string => i18n.t(`editor.arrange.${action}`)

/**
 * Whether the action would change anything: upward moves are no-ops when the selection already
 * occupies the top slots, downward moves when it occupies the bottom slots (just above the background).
 */
export function canArrange(layers: Layer[], ids: string[], action: ArrangeAction): boolean {
  const indices = layers.flatMap((l, i) => (ids.includes(l.id) ? [i] : []))
  if (indices.length === 0) return false
  const upward = action === 'front' || action === 'forward'
  const offset = upward ? layers.length - indices.length : 0
  return !indices.every((index, j) => index === offset + j)
}

export function arrange(ids: string[], action: ArrangeAction): void {
  shiftLayers(ids, DELTA[action])
}
