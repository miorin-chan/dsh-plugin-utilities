import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-settings'
// Bundled from @deepseek-ai/schemastery 3.21.1-alpha.1, src/index.ts.
import z from '@deepseek-ai/schemastery'
import { activate } from '../lib/rows.js'

export const Config = z.object({
  // An empty value follows Universe availability. Explicit Installed is a separate choice.
  defaultTab: z.string().default('').volatile(),
})

export const inject = ['pluginUtilities'] satisfies (keyof Context)[]
type PluginContext = Pick<Context, (typeof inject)[number] | 'effect' | 'fiber' | 'inject'>
export function apply(ctx: PluginContext): void {
  activate(ctx, 'entry')
  ctx.inject(['settings'], scope => {
    scope.effect(() => scope.settings.configure({ auto: false }, ctx.fiber))
  })
}
