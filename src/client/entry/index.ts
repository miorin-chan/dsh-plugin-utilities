import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import { LABELS } from './labels.js'
import { listenForLanding, readPreference } from './landing.js'
import { makeSettings } from './settings.js'
import type { RegisterSettings } from '../settings.js'

const NS = 'dsh-plugin-entry'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    'dsh-plugin-entry': keyof typeof LABELS.en
  }
}

export const inject = ['locale', 'slots', 'layout'] satisfies (keyof Context)[]
type PluginContext = Pick<Context, (typeof inject)[number] | 'effect'>

export function apply(ctx: PluginContext, register: RegisterSettings): void {
  ctx.effect(() => ctx.locale.register(NS, LABELS), `${NS}: dictionaries`)
  const t = ctx.locale.bind(NS)
  const plugins = ctx.locale.bind('pluginManager')
  const sidebar = ctx.locale.bind('sidebar')
  ctx.effect(() => register('entry', makeSettings(ctx.locale, ctx.slots, t, () => plugins('installedTab'))), `${NS}: settings`)
  ctx.effect(() => listenForLanding(window, {
    panelInfo: ctx.layout.panelInfo,
    pluginLabel: () => plugins('panel'),
    navigationLabel: () => sidebar('panels.label'),
    targetTab: () => readPreference(() => window.localStorage),
  }), `${NS}: landing`)
}
