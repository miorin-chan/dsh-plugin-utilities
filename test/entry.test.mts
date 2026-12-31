import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ILayout, MainPanelId, PanelInfo } from '@deepseek-ai/dsh-client-ui-layout/client'
import {
  assertEightLocaleParity,
  createMemoryStorage,
  createObservableSource,
  createTestConfigForm,
  createTestContext,
  loadClientBundle,
} from '@miorin/dsh-plugin-test-kit'

const { plugin } = loadClientBundle(new URL('../client.js', import.meta.url), {
  expectedId: '@miorin/dsh-plugin-utilities',
})

const PLUGINS_PANEL = 'plugins' as MainPanelId

const oldKey = '@miorin/dsh-plugin-entry/default-tab'

function fixture({ initialPanel = null as MainPanelId | null, loading = false, legacy = undefined as string | undefined } = {}) {
  const localStorage = createMemoryStorage(legacy === undefined ? {} : { [oldKey]: legacy })
  const panelInfo = createObservableSource<PanelInfo>({ activePanelId: initialPanel })
  const layout: Pick<ILayout, 'panelInfo'> = { panelInfo }
  const queue = new Map<number, () => void>()
  let nextFrame = 0
  let listener: ((e: object) => void) | undefined
  let active = initialPanel === PLUGINS_PANEL
  let open = initialPanel === PLUGINS_PANEL
  let detail = false
  let tabsMounted = true
  let localAvailable = true
  let universeAvailable = true
  let selected = 'installed'
  const clicked: string[] = []
  const tab = (name: string) => ({
    id: `:r0:-${name}`, disabled: false,
    getAttribute: () => String(name === selected),
    click: () => { clicked.push(name); selected = name },
  })
  const panel = {
    querySelector(selector: string) {
      if (selector.includes('[data-plugin-detail]')) return detail ? {} : null
      if (selector.includes('[role="tablist"]')) {
        return tabsMounted ? {
          querySelectorAll: () => [tab('installed'), ...(localAvailable ? [tab('local')] : []),
            ...(universeAvailable ? [tab('dsh-atlas-universe')] : []), tab('discover')],
        } : null
      }
      return null
    },
  }
  const win = {
    localStorage,
    requestAnimationFrame(fn: () => void) { queue.set(++nextFrame, fn); return nextFrame },
    cancelAnimationFrame: (id: number) => queue.delete(id),
    document: {
      addEventListener(type: string, fn: typeof listener, capture: boolean) {
        assert.equal(type, 'click'); assert.equal(capture, true); listener = fn
      },
      removeEventListener(type: string, fn: typeof listener, capture: boolean) {
        assert.equal(type, 'click'); assert.equal(capture, true); assert.equal(listener, fn); listener = undefined
      },
      querySelector: () => open ? panel : null,
    },
  }
  const ctx = createTestContext({ activeLocale: 'en', services: { layout }, strictConfigForms: true })
  const form = ctx.configForms.register('dsh-plugin-entry', createTestConfigForm({ defaultTab: '' }, {
    status: loading ? 'loading' : 'ready', revision: 8,
  }))
  const releaseHostLocales = [
    ctx.locale.register('pluginManager', { en: { panel: 'Plugins', installedTab: 'Installed' } }),
    ctx.locale.register('sidebar', { en: { 'panels.label': 'Panels' } }),
  ]
  const prevWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', { value: win, configurable: true, writable: true })
  plugin.mountTools(ctx)(['entry'])
  assertEightLocaleParity(ctx.locale.getNamespace('dsh-plugin-entry'))
  return {
    clicked, ctx, localStorage, panelInfo, form,
    choose(defaultTab: string) {
      form.publish({ status: 'ready', value: { defaultTab }, user: { defaultTab } })
    },
    click({ label = 'Plugins', navigation = 'Panels', trusted = true } = {}) {
      const button = {
        isConnected: true,
        closest: () => ({ getAttribute: () => navigation }),
        getAttribute: (name: string) => name === 'aria-label' ? label : active ? 'page' : null,
      }
      listener?.({ isTrusted: trusted, button: 0, target: { closest: () => button } })
    },
    frame() {
      const callbacks = [...queue.values()]
      queue.clear()
      for (const fn of callbacks) fn()
    },
    open({ asDetail = false, hasTabs = !asDetail, current = 'installed', hasLocal = true, hasUniverse = true } = {}) {
      active = true; open = true; detail = asDetail; tabsMounted = hasTabs; selected = current; localAvailable = hasLocal
      universeAvailable = hasUniverse
      panelInfo.set({ activePanelId: PLUGINS_PANEL })
    },
    leave(nextPanel: MainPanelId | null = null) {
      active = false; open = false
      panelInfo.set({ activePanelId: nextPanel })
    },
    dispose() {
      ctx.disposeSync()
      if (prevWindow !== undefined) Object.defineProperty(globalThis, 'window', prevWindow)
      else Reflect.deleteProperty(globalThis, 'window')
    },
    assertClean() {
      for (const release of releaseHostLocales) release()
      ctx.assertClean([panelInfo])
    },
    get listening() { return listener !== undefined },
  }
}

test('launch selects the configured tab after the native panel opens', () => {
  const app = fixture()
  app.choose('local')
  app.click()
  app.frame()
  assert.deepEqual(app.clicked, [])
  app.open()
  app.frame()
  assert.deepEqual(app.clicked, ['local'])
})

test('tab strip may mount one frame after the panel', () => {
  const app = fixture()
  app.choose('local')
  app.click()
  app.open({ hasTabs: false })
  app.frame()
  app.open({ hasTabs: true })
  app.frame()
  assert.deepEqual(app.clicked, ['local'])
})

test('missing tab falls back to Installed without rewriting the preference', () => {
  const app = fixture()
  app.choose('local')
  app.click()
  app.open({ current: 'discover', hasLocal: false })
  app.frame()
  assert.deepEqual(app.clicked, ['installed'])
  assert.equal(app.form.getSnapshot().value?.defaultTab, 'local')
})

test('no saved choice follows Universe availability without writing a preference', () => {
  for (const hasUniverse of [true, false]) {
    const app = fixture()
    app.click()
    app.open({ current: 'discover', hasUniverse })
    app.frame()
    assert.deepEqual(app.clicked, [hasUniverse ? 'dsh-atlas-universe' : 'installed'])
    assert.equal(app.form.getSnapshot().value?.defaultTab, '')
  }
})

test('explicit Installed wins over an available Universe on reentry', () => {
  const app = fixture()
  app.choose('installed')
  app.click()
  app.open({ current: 'discover' })
  app.frame()
  assert.deepEqual(app.clicked, ['installed'])
  assert.equal(app.form.getSnapshot().value?.defaultTab, 'installed')
})

test('disabled Universe falls back to Installed and retains an explicit Universe choice', () => {
  const app = fixture()
  app.choose('dsh-atlas-universe')
  app.click()
  app.open({ current: 'local', hasUniverse: false })
  app.frame()
  assert.deepEqual(app.clicked, ['installed'])
  assert.equal(app.form.getSnapshot().value?.defaultTab, 'dsh-atlas-universe')
})

test('initial non-sidebar entry selects default tab, later ones keep state, sidebar clicks still override', () => {
  const app = fixture()
  app.choose('local')
  app.open()
  app.frame()
  assert.deepEqual(app.clicked, ['local'])

  app.leave()
  app.open({ current: 'discover' })
  app.frame()
  assert.deepEqual(app.clicked, ['local'])

  app.leave()
  app.click()
  app.open({ current: 'discover' })
  app.frame()
  assert.deepEqual(app.clicked, ['local', 'local'])
})

test('initial non-sidebar entry follows Universe when no preference is saved', () => {
  const app = fixture()
  app.open()
  app.frame()
  assert.deepEqual(app.clicked, ['dsh-atlas-universe'])
  assert.equal(app.form.getSnapshot().value?.defaultTab, '')
})

test('other entry points, fake clicks, and clicks while already active do not redirect', () => {
  for (const input of [{ label: 'Other' }, { navigation: 'Other' }, { trusted: false }]) {
    const app = fixture({ initialPanel: PLUGINS_PANEL })
    app.choose('local')
    app.leave()
    app.click(input)
    app.open()
    app.frame()
    app.click()
    app.frame()
    assert.deepEqual(app.clicked, [])
  }
})

test('rejected initial non-sidebar entries do not redirect', () => {
  const startedInPlugins = fixture({ initialPanel: PLUGINS_PANEL })
  startedInPlugins.choose('local')
  startedInPlugins.frame()
  startedInPlugins.leave()
  startedInPlugins.open()
  startedInPlugins.frame()
  assert.deepEqual(startedInPlugins.clicked, [])

  const detailDeepLink = fixture()
  detailDeepLink.choose('local')
  detailDeepLink.open({ asDetail: true, hasTabs: true })
  detailDeepLink.frame()
  assert.deepEqual(detailDeepLink.clicked, [])

  const preselectedTab = fixture()
  preselectedTab.choose('local')
  preselectedTab.open({ current: 'discover' })
  preselectedTab.frame()
  assert.deepEqual(preselectedTab.clicked, [])

  const leftBeforeFrame = fixture()
  leftBeforeFrame.choose('local')
  leftBeforeFrame.open()
  leftBeforeFrame.leave()
  leftBeforeFrame.frame()
  assert.deepEqual(leftBeforeFrame.clicked, [])
})

test('does not switch a details view or override a later manual click', () => {
  for (const mode of ['detail', 'click']) {
    const app = fixture()
    app.choose('local')
    app.click()
    app.open({ asDetail: mode === 'detail' })
    if (mode === 'click') app.click({ label: 'Other' })
    app.frame()
    assert.deepEqual(app.clicked, [])
  }
})

test('unload removes the settings and launcher and cancels pending navigation', () => {
  const app = fixture()
  app.choose('local')
  assert.equal(app.ctx.locale.hasNamespace('dsh-plugin-entry'), true)
  assert.equal(app.ctx.slots.require('plugins.bundle.config').options.key, '@miorin/dsh-plugin-utilities')
  app.click()
  app.dispose()
  app.open()
  app.frame()
  assert.deepEqual(app.clicked, [])
  assert.equal(app.ctx.locale.hasNamespace('dsh-plugin-entry'), false)
  assert.equal(app.ctx.slots.size, 0)
  app.assertClean()
  assert.equal(app.listening, false)
})

test('late profile readiness refines provisional navigation only until the user moves', () => {
  for (const action of ['wait', 'click', 'keyboard', 'detail', 'leave', 'dispose']) {
    const app = fixture({ loading: true })
    app.open()
    app.frame()
    assert.deepEqual(app.clicked, ['dsh-atlas-universe'])
    if (action === 'click') app.click({ label: 'Other' })
    if (action === 'keyboard') app.open({ current: 'discover' })
    if (action === 'detail') app.open({ asDetail: true, hasTabs: true })
    if (action === 'leave') app.leave()
    if (action === 'dispose') app.dispose()
    app.choose('local')
    app.frame()
    app.choose('discover')
    app.frame()
    assert.deepEqual(app.clicked, action === 'wait' ? ['dsh-atlas-universe', 'local'] : ['dsh-atlas-universe'], action)
    if (action !== 'dispose') app.dispose()
    app.assertClean()
  }
})

test('explicit Installed beats a local choice already shown during sidebar launch', () => {
  const app = fixture({ loading: true, legacy: 'local' })
  app.click()
  app.open()
  app.frame()
  app.choose('installed')
  app.frame()
  assert.deepEqual(app.clicked, ['local', 'installed'])
  assert.deepEqual(app.form.writes, [])
  assert.equal(app.localStorage.getItem(oldKey), 'local')
  app.dispose()
  app.assertClean()
})

test('empty and malformed legacy tab IDs do not create profile overrides', () => {
  for (const legacy of ['', '  ']) {
    const app = fixture({ legacy })
    assert.deepEqual(app.form.writes, [])
    app.dispose()
    app.assertClean()
  }
})
