import type { Context } from '@deepseek-ai/cordis'
import { activate } from './rows.js'

export const inject = ['pluginUtilities'] satisfies (keyof Context)[]
type PluginContext = Pick<Context, (typeof inject)[number] | 'effect'>
export function apply(ctx: PluginContext): void { activate(ctx, 'panel-toggle') }
