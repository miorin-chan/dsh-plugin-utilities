import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-connection'
import { jsonResponse, registerFetchRoute } from '@miorin/dsh-http-bridge/host'
import { ROWS_PATH, type Row } from '../lib/rows.js'
import type {} from '../lib/panel-toggle.js'
import type {} from '../lib/entry.js'
import type {} from '../lib/tab-order.js'

export const inject = ['connection'] satisfies (keyof Context)[]
type PluginContext = Pick<Context, (typeof inject)[number] | 'effect' | 'provide'>

/** A subpath row has no client module. Expose only its actual runtime state to the package client. */
export function apply(ctx: PluginContext): void {
  const active = new Map<symbol, Row>()
  ctx.provide('pluginUtilities', {
    activate(row) {
      const token = Symbol(row)
      active.set(token, row)
      return () => { active.delete(token) }
    },
  })
  registerFetchRoute(ctx, {
    path: ROWS_PATH,
    methods: ['GET'],
    requestBody: 'buffered',
    handle: () => jsonResponse([...new Set(active.values())]),
  })
}
