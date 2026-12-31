import type { ILayout, MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import { hasAnyModifier } from '@miorin/dsh-client-micro-ui/keyboard'
import type { ProfilePreferences } from '@miorin/dsh-client-preferences/profile'

/** Sidebar and initial-entry adapter for DSH. */
export const INSTALLED = 'installed'
export const UNIVERSE = 'dsh-atlas-universe'
const PLUGINS_PANEL = 'plugins' as MainPanelId
const TABLIST_SELECTOR = '[data-plugin-header-part="tabs"] [role="tablist"]'
const DETAIL_SELECTOR = '[data-plugin-loading], [data-plugin-detail], [data-plugin-row-detail], [data-plugin-item-detail], [data-plugin-section-detail]'

export interface EntrySettings { defaultTab: string }
export type EntryPreference = ProfilePreferences<EntrySettings>

interface LandingOptions {
  panelInfo: ILayout['panelInfo']
  pluginLabel(): string
  navigationLabel(): string
  preference: EntryPreference
}

type LandingTrigger =
  | { readonly kind: 'sidebar'; readonly event: MouseEvent; readonly button: Element }
  | { readonly kind: 'initial' }
  | { readonly kind: 'confirmed'; readonly provisionalId: string }

/**
 * Apply the configured default tab on the sidebar launcher's inactive -> active click
 * and on the window's first transition into the Plugins panel (when not opening a detail).
 */
export function listenForLanding(win: Window, options: LandingOptions): () => void {
  const activePanel = (): MainPanelId | null => {
    try {
      const active = options.panelInfo.getSnapshot()?.activePanelId
      return typeof active === 'string' ? active as MainPanelId : null
    } catch {
      return null
    }
  }

  let wasInPlugins = activePanel() === PLUGINS_PANEL
  let hasEnteredPlugins = wasInPlugins
  let frame: number | undefined
  let pending: LandingTrigger | undefined

  const cancel = () => {
    if (frame !== undefined) win.cancelAnimationFrame(frame)
    frame = undefined
    pending = undefined
  }

  // SidebarRoot's PanelRow commits the panel change through its own click handler, and
  // ctx.layout.selectPanel updates panelInfo before React mounts PluginManagerPage.
  // PluginManagerPage supplies the tablist and `<useId>-<tab id>` button IDs.
  // Give the normal render two frames, then drop the intent, even on a changed DOM.
  const apply = (trigger: LandingTrigger, retry: boolean) => {
    frame = undefined
    const panel = win.document.querySelector('[data-plugin-panel]')
    switch (trigger.kind) {
      case 'sidebar':
        if (trigger.event.defaultPrevented || !trigger.button.isConnected) {
          pending = undefined
          return
        }
        if (trigger.button.getAttribute('aria-current') !== 'page' || panel == null) {
          if (retry) frame = win.requestAnimationFrame(() => apply(trigger, false))
          else pending = undefined
          return
        }
        break
      case 'confirmed':
      case 'initial':
        if (activePanel() !== PLUGINS_PANEL) {
          pending = undefined
          return
        }
        if (panel == null) {
          if (retry) frame = win.requestAnimationFrame(() => apply(trigger, false))
          else pending = undefined
          return
        }
        if (panel.querySelector(DETAIL_SELECTOR) != null) {
          pending = undefined
          return
        }
        break
    }
    const tablist = panel.querySelector(TABLIST_SELECTOR)
    if (tablist == null) {
      // Details and single-tab lists have no tablist. A late list render gets one more frame.
      if (retry) frame = win.requestAnimationFrame(() => apply(trigger, false))
      else pending = undefined
      return
    }
    pending = undefined
    const tabs = [...tablist.querySelectorAll<HTMLButtonElement>('button[role="tab"]')]
    const installed = tabs[0]
    if (installed === undefined || !installed.id.endsWith(`-${INSTALLED}`)) return
    if (trigger.kind === 'initial' && installed.getAttribute('aria-selected') !== 'true') return
    // A late Host reply only refines our own provisional choice, never a manual tab change.
    if (trigger.kind === 'confirmed' && !tabs.some(tab =>
      tab.id === trigger.provisionalId && tab.getAttribute('aria-selected') === 'true')) return
    const prefix = installed.id.slice(0, -INSTALLED.length)
    const targetId = prefix + (options.preference.getSnapshot().defaultTab || UNIVERSE)
    const desired = tabs.find(tab => tab.id === targetId && !tab.disabled) ?? installed
    if (desired.disabled) return
    if (!options.preference.isReady()) pending = { kind: 'confirmed', provisionalId: desired.id }
    if (desired.getAttribute('aria-selected') === 'false') desired.click()
  }

  const schedule = (trigger: LandingTrigger) => {
    cancel()
    pending = trigger
    frame = win.requestAnimationFrame(() => apply(trigger, true))
  }

  const onClick = (event: MouseEvent) => {
    if (!event.isTrusted) return
    cancel()
    if (event.button !== 0 || hasAnyModifier(event)) return
    const target = event.target as Element | null
    const button = target?.closest?.('button[aria-label]')
    if (button == null || button.getAttribute('aria-label') !== options.pluginLabel()
      || button.closest('nav[aria-label]')?.getAttribute('aria-label') !== options.navigationLabel()
      || button.getAttribute('aria-current') === 'page') return
    schedule({ kind: 'sidebar', event, button })
  }

  const onPanelChange = () => {
    const inPlugins = activePanel() === PLUGINS_PANEL
    if (!inPlugins) {
      wasInPlugins = false
      if (pending?.kind !== 'sidebar') cancel()
      return
    }
    if (wasInPlugins) return
    wasInPlugins = true
    const isFirstEntry = !hasEnteredPlugins
    hasEnteredPlugins = true
    if (isFirstEntry && pending?.kind !== 'sidebar') schedule({ kind: 'initial' })
  }

  const stop = options.preference.subscribe(() => {
    if (pending?.kind === 'confirmed' && frame === undefined && options.preference.isReady()) schedule(pending)
  })
  let unsubscribe: (() => void) | undefined
  try {
    unsubscribe = options.panelInfo.subscribe(onPanelChange)
  } catch {
    unsubscribe = undefined
  }
  win.document.addEventListener('click', onClick, true)
  return () => {
    cancel()
    stop()
    unsubscribe?.()
    win.document.removeEventListener('click', onClick, true)
  }
}
