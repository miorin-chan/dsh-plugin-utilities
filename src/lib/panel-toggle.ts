import type { Context } from '@deepseek-ai/cordis'
import { activate } from './rows.js'

export const inject = ['pluginUtilities']
export function apply(ctx: Context): void { activate(ctx, 'panel-toggle') }
