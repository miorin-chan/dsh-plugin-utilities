import type { Context } from '@deepseek-ai/cordis'
import type { PluginConfigViewProps } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { useSyncExternalStore, type ComponentType } from 'react'

const rows = ['entry', 'tab-order'] as const
type SettingsRow = typeof rows[number]
type Panel = ComponentType<PluginConfigViewProps>
export type RegisterSettings = (row: SettingsRow, panel: Panel) => () => void

/** One keyed slot per package. Stable keys keep the other editor mounted when a row is toggled. */
export function mountSettings(ctx: Pick<Context, 'slots' | 'effect'>): RegisterSettings {
  const listeners = new Set<() => void>()
  let panels = new Map<SettingsRow, Panel>()
  const subscribe = (notify: () => void) => {
    listeners.add(notify)
    return () => { listeners.delete(notify) }
  }
  const snapshot = () => panels
  const notify = () => { for (const listener of listeners) listener() }
  function Settings(props: PluginConfigViewProps) {
    const current = useSyncExternalStore(subscribe, snapshot)
    if (props.view !== 'page') return null
    return <>{rows.map(row => {
      const Section = current.get(row)
      return Section ? <Section key={row} {...props} /> : null
    })}</>
  }
  ctx.effect(() => ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
    name: 'plugins.bundle.config', key: '@miorin/dsh-plugin-utilities',
  }, Settings)), 'plugin utilities: settings')
  return (row, panel) => {
    panels = new Map(panels).set(row, panel)
    notify()
    return () => {
      if (panels.get(row) !== panel) return
      panels = new Map(panels)
      panels.delete(row)
      notify()
    }
  }
}
