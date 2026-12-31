import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import { createProfilePreferences } from '@miorin/dsh-client-preferences/profile'
import { LABELS } from './labels.js'
import { listenForLanding, type EntrySettings } from './landing.js'
import { makeSettings } from './settings.js'
import type { RegisterSettings } from '../settings.js'

const NS = 'dsh-plugin-entry'
const STORAGE_KEY = '@miorin/dsh-plugin-entry/default-tab'

function isTab(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    'dsh-plugin-entry': keyof typeof LABELS.en
  }
}

export const inject = ['locale', 'slots', 'layout', 'configForms'] satisfies (keyof Context)[]
type PluginContext = Pick<Context, (typeof inject)[number] | 'effect'>

export function apply(ctx: PluginContext, register: RegisterSettings): void {
  ctx.effect(() => ctx.locale.register(NS, LABELS), `${NS}: dictionaries`)
  const preference = createProfilePreferences<EntrySettings>(ctx.configForms.get<EntrySettings>(NS), {
    defaultTab: {
      defaultValue: '',
      validate: (value): value is string => value === '' || isTab(value),
      readLegacy() {
        const raw = window.localStorage.getItem(STORAGE_KEY)
        return isTab(raw) ? raw : undefined
      },
      clearLegacy(value) {
        if (window.localStorage.getItem(STORAGE_KEY) === value) window.localStorage.removeItem(STORAGE_KEY)
      },
    },
  })
  ctx.effect(() => preference.dispose, `${NS}: preferences`)
  const t = ctx.locale.bind(NS)
  const plugins = ctx.locale.bind('pluginManager')
  const sidebar = ctx.locale.bind('sidebar')
  ctx.effect(() => register('entry', makeSettings(
    ctx.locale, ctx.slots, preference, t, () => plugins('installedTab'),
  )), `${NS}: settings`)
  ctx.effect(() => listenForLanding(window, {
    panelInfo: ctx.layout.panelInfo,
    pluginLabel: () => plugins('panel'),
    navigationLabel: () => sidebar('panels.label'),
    preference,
  }), `${NS}: landing`)
}
