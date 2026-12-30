import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-plugin-manager/types'
import { requestJson } from '@miorin/dsh-http-bridge/client'
import { parseRows, ROWS, ROWS_PATH, type Row } from '../lib/rows.js'
import * as panelToggle from './panel-toggle/index.js'
import * as entry from './entry/index.js'
import * as tabOrder from './tab-order/index.js'
import { mountSettings } from './settings.js'

declare module '@deepseek-ai/cordis' {
  interface Events { 'connection/reset'(): void }
}

const tools = { 'panel-toggle': panelToggle, entry, 'tab-order': tabOrder } satisfies Record<Row, unknown>

export const inject = ['slots', 'remote'] satisfies (keyof Context)[]
type PluginContext = Pick<Context, (typeof inject)[number] | 'effect' | 'inject' | 'on'>

/** Each active tool has its own Cordis lifetime and service dependencies. */
export function mountTools(ctx: PluginContext) {
  const register = mountSettings(ctx)
  const mounted = new Map<Row, () => void>()
  return (enabled: readonly Row[]) => {
    for (const row of ROWS) {
      const dispose = mounted.get(row)
      if (!enabled.includes(row)) {
        dispose?.()
        mounted.delete(row)
      } else if (!dispose) {
        const tool = tools[row]
        const fiber = ctx.inject(tool.inject, scope => tool.apply(scope, register))
        mounted.set(row, () => { void fiber.dispose() })
      }
    }
  }
}

export function apply(ctx: PluginContext): void {
  const reconcile = mountTools(ctx)
  ctx.effect(() => {
    let pending: AbortController | undefined
    const sync = () => {
      pending?.abort()
      pending = new AbortController()
      const { signal } = pending
      void requestJson(ROWS_PATH, { signal, parse: parseRows }).then(rows => {
        if (!signal.aborted) reconcile(rows)
      }).catch(error => {
        if (!signal.aborted) console.warn('Plugin utilities could not read active rows', error)
      })
    }
    const off = ctx.remote.$on('plugin-manager/changed', sync)
    const reset = ctx.on('connection/reset', sync)
    sync()
    return () => {
      pending?.abort()
      off()
      reset()
    }
  }, 'plugin utilities: watch rows')
}
