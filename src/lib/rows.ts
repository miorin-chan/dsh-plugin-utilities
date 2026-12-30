import type { Context } from '@deepseek-ai/cordis'

export const ROWS = ['panel-toggle', 'entry', 'tab-order'] as const
export type Row = typeof ROWS[number]
export const ROWS_PATH = '/api/dsh-plugin-utilities.rows'

declare module '@deepseek-ai/cordis' {
  interface Context {
    pluginUtilities: { activate(row: Row): () => void }
  }
}

export function parseRows(value: unknown): Row[] {
  if (!Array.isArray(value) || !value.every(item => ROWS.includes(item))) {
    throw new TypeError('Invalid plugin utilities row list')
  }
  return value
}

export function activate(ctx: Pick<Context, 'pluginUtilities' | 'effect'>, row: Row): void {
  ctx.effect(() => ctx.pluginUtilities.activate(row), `plugin utilities: ${row}`)
}
