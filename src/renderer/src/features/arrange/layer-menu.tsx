import { i18n } from '../../i18n'
import { Copy, Eye, EyeOff, Lock, Trash2, Unlock, Wallpaper } from 'lucide-react'
import { openContextMenu, type MenuItem } from '../../ui/context-menu'
import { deleteLayers, duplicateLayers, updateLayers } from '../document/layer-ops'
import { selectActivePage, useDocumentStore } from '../document/store'
import { ARRANGE_ACTIONS, arrange, arrangeLabel, canArrange } from './arrange'
import { ArrangeIcon } from './ArrangeIcon'
import { setAsBackground } from '../page-geometry/background'

/** Selects `layerId` (unless already part of the selection) and opens the layer context menu there. */
export function openLayerMenu(x: number, y: number, layerId: string): void {
  const state = useDocumentStore.getState()
  const ids = state.selection.includes(layerId) ? state.selection : [layerId]
  if (ids !== state.selection) state.select(ids)
  const layers = selectActivePage(state)?.layers ?? []
  const selected = layers.filter((l) => ids.includes(l.id))
  const allLocked = selected.every((l) => l.locked)
  const allHidden = selected.every((l) => !l.visible)

  const items: MenuItem[] = [
    ...ARRANGE_ACTIONS.map(({ action, shortcut }) => ({
      label: arrangeLabel(action),
      shortcut,
      icon: <ArrangeIcon action={action} />,
      disabled: !canArrange(layers, ids, action),
      onSelect: () => arrange(ids, action)
    })),
    'separator',
    ...(selected.length === 1 && selected[0]?.type === 'image'
      ? [
          {
            label: i18n.t('layers.menu.setAsBackground'),
            icon: <Wallpaper size={16} />,
            onSelect: () => void setAsBackground(layerId)
          },
          'separator' as const
        ]
      : []),
    {
      label: i18n.t('common.duplicate'),
      shortcut: 'Ctrl+D',
      icon: <Copy size={16} />,
      onSelect: () => duplicateLayers(ids)
    },
    {
      label: allLocked ? i18n.t('layers.menu.unlock') : i18n.t('layers.menu.lock'),
      icon: allLocked ? <Unlock size={16} /> : <Lock size={16} />,
      onSelect: () =>
        updateLayers(
          ids.map((id) => [id, { locked: !allLocked }]),
          allLocked ? i18n.t('layers.menu.unlock') : i18n.t('layers.menu.lock')
        )
    },
    {
      label: allHidden ? i18n.t('layers.menu.show') : i18n.t('layers.menu.hide'),
      icon: allHidden ? <Eye size={16} /> : <EyeOff size={16} />,
      onSelect: () =>
        updateLayers(
          ids.map((id) => [id, { visible: allHidden }]),
          allHidden ? i18n.t('layers.menu.show') : i18n.t('layers.menu.hide')
        )
    },
    'separator',
    {
      label: i18n.t('common.delete'),
      shortcut: 'Del',
      icon: <Trash2 size={16} />,
      danger: true,
      onSelect: () => deleteLayers(ids)
    }
  ]
  openContextMenu(x, y, items)
}
