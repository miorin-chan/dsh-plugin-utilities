import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { createElement } from 'react'
import { act, create } from 'react-test-renderer'
import {
  createMemoryStorage, createObservableSource, createTestConfigForm, createTestContext, loadClientBundle,
} from '@miorin/dsh-plugin-test-kit'
import * as host from '@miorin/dsh-plugin-utilities'
import * as landing from '@miorin/dsh-plugin-utilities/entry'
import * as order from '@miorin/dsh-plugin-utilities/tab-order'
import * as shortcut from '@miorin/dsh-plugin-utilities/panel-toggle'

const { plugin } = loadClientBundle(new URL('../client.js', import.meta.url), {
  expectedId: '@miorin/dsh-plugin-utilities',
})

globalThis.IS_REACT_ACT_ENVIRONMENT = true

test('only the entry row exposes the live default tab and keeps automatic selection distinct', () => {
  for (const row of [host, shortcut, order]) assert.equal(row.Config, undefined)
  const validate = (input: unknown) => landing.Config['~standard'].validate(input)
  assert.equal(validate({}).value.defaultTab.get(), '')
  assert.equal(validate({ defaultTab: 'installed' }).value.defaultTab.get(), 'installed')
  const rejected = validate({ defaultTab: false })
  assert.equal(rejected.value, undefined)
  assert.ok(rejected.issues.some(issue => issue.path.includes('defaultTab')))
})

test('the native rows expose only active tools and support overlapping reloads', async () => {
  let route
  const server = createTestContext({ services: { connection: { fetch: { register(value) {
    route = value
    return () => { route = undefined }
  } } } } })
  host.apply(server)
  const read = async () => (await route.fetch(new Request(`http://localhost${route.path}`))).json()
  const activate = row => server.inject(row.inject, row.apply)
  assert.equal(route.path, '/api/dsh-plugin-utilities.rows')
  assert.deepEqual(await read(), [])
  const first = activate(landing)
  activate(shortcut)
  activate(order)
  const second = activate(landing)
  first.dispose()
  assert.deepEqual((await read()).sort(), ['entry', 'panel-toggle', 'tab-order'])
  second.dispose()
  assert.deepEqual(await read(), ['panel-toggle', 'tab-order'])
  await server.dispose()
  assert.ok(!route)
})

test('a hot toggle keeps the other editor, shortcut and saved preferences intact', async t => {
  const panelInfo = createObservableSource({ activePanelId: null })
  const commands = new Set()
  const ctx = createTestContext({ services: {
    layout: { panelInfo },
    shortcuts: { register(command) { commands.add(command); return () => { commands.delete(command) } } },
  } })
  const form = ctx.configForms.register('dsh-plugin-entry', createTestConfigForm({ defaultTab: '' }))
  const storage = createMemoryStorage({ '@miorin/dsh-plugin-entry/default-tab': 'installed' })
  globalThis.window = Object.assign(new EventTarget(), { document: new EventTarget(), localStorage: storage })
  const release = ctx.locale.register('pluginManager', { en: { installedTab: 'Installed' } })
  const reconcile = plugin.mountTools(ctx)
  const rows = ['panel-toggle', 'entry', 'tab-order']
  reconcile(rows)
  let tree
  t.after(async () => {
    await act(async () => { tree?.unmount() })
    release()
    ctx.disposeSync()
    delete globalThis.window
    ctx.assertClean([panelInfo])
  })
  const config = ctx.slots.require('plugins.bundle.config')
  await act(async () => { tree = create(createElement(config.component, { view: 'page' })) })
  const editor = () => tree.root.findAllByProps({ 'data-tab-order': '' })
  const trigger = () => tree.root.findAllByProps({ 'data-dsh-plugin-entry-trigger': '' })
  const [original] = editor()
  const [command] = commands
  assert.ok(original)
  assert.equal(command.id, 'plugins.panel.toggle')
  assert.equal(trigger()[0].props['data-value'], 'installed')
  await act(async () => reconcile(['panel-toggle', 'tab-order']))
  assert.equal(trigger().length, 0)
  assert.ok(editor()[0] === original)
  assert.ok(commands.has(command))
  await act(async () => reconcile(['entry']))
  assert.equal(commands.size, 0)
  assert.equal(editor().length, 0)
  assert.equal(trigger()[0].props['data-value'], 'installed')
  assert.deepEqual(form.writes, [{
    kind: 'mutate', expectedRevision: 1, ops: [{ op: 'set', path: ['defaultTab'], value: 'installed' }],
  }])
  assert.deepEqual(storage.snapshot(), {})
})

test('newer snapshots win, an invalid snapshot preserves state and disposal cancels pending work', async t => {
  const pending = []
  let changed
  const panelInfo = createObservableSource({ activePanelId: null })
  const ctx = createTestContext({ services: {
    remote: { $on(event, listener) {
      assert.equal(event, 'plugin-manager/changed')
      changed = listener
      return () => { changed = undefined }
    } },
    layout: { panelInfo },
    shortcuts: { register() { return () => {} } },
  } })
  globalThis.__DSH_TRANSPORT__ = { fetch(path, { signal }) {
    assert.equal(path, '/api/dsh-plugin-utilities.rows')
    return new Promise(resolve => pending.push({ signal, send: data => resolve(Response.json(data)) }))
  } }
  t.after(() => { delete globalThis.__DSH_TRANSPORT__ })
  const warnings = t.mock.method(console, 'warn', () => {})
  const active = () => ctx.locale.hasNamespace('dsh-plugin-panel-toggle')
  plugin.apply(ctx)
  changed()
  assert.equal(pending[0].signal.aborted, true)
  assert.equal(pending[1].signal.aborted, false)
  pending[1].send(['panel-toggle'])
  await setImmediate()
  assert.equal(active(), true)
  pending[0].send([])
  await setImmediate()
  assert.equal(active(), true)
  ctx.emit('connection/reset')
  pending[2].send(['unknown'])
  await setImmediate()
  assert.equal(warnings.mock.callCount(), 1)
  assert.equal(active(), true)
  changed()
  ctx.disposeSync()
  assert.equal(changed, undefined)
  assert.equal(pending[3].signal.aborted, true)
  pending[3].send(['panel-toggle'])
  await setImmediate()
  assert.equal(active(), false)
  ctx.assertClean([panelInfo])
})

test('the default tab menu waits for the profile and rolls back a refused choice without touching layout', async t => {
  const panelInfo = createObservableSource({ activePanelId: null })
  const ctx = createTestContext({ activeLocale: 'en', services: { layout: { panelInfo } }, strictConfigForms: true })
  const form = ctx.configForms.register('dsh-plugin-entry', createTestConfigForm({ defaultTab: '' }, { status: 'loading' }))
  const layout = { '@miorin/dsh-plugin-tab-order/layout': '{"order":["installed"]}' }
  const storage = createMemoryStorage(layout)
  storage.setBlocked(true)
  globalThis.window = Object.assign(new EventTarget(), { document: new EventTarget(), localStorage: storage })
  const release = ctx.locale.register('pluginManager', { en: { installedTab: 'Installed' } })
  const removeTab = ctx.slots.register({ name: 'plugins.tab', id: 'dsh-atlas-universe', label: 'Universe' }, () => null)
  plugin.mountTools(ctx)(['entry'])
  let tree
  t.after(async () => {
    await act(async () => { tree?.unmount() })
    release()
    removeTab()
    ctx.disposeSync()
    delete globalThis.window
    ctx.assertClean([panelInfo])
  })
  const config = ctx.slots.require('plugins.bundle.config')
  await act(async () => { tree = create(createElement(config.component, { view: 'page' })) })
  const button = () => tree.root.findAllByProps({ 'data-dsh-plugin-entry-trigger': '' })[0]
  const chooseInstalled = async () => {
    await act(async () => button().props.onClick())
    await act(async () => { tree.root.findAllByProps({ role: 'menuitem' })[0].props.onClick() })
  }
  assert.equal(button().props.disabled, true)
  await act(async () => form.publish({ status: 'ready', writable: false }))
  assert.equal(button().props.disabled, true)
  await act(async () => form.setWritable(true))
  assert.equal(button().props['data-value'], 'dsh-atlas-universe')
  form.setRejectWrites(true)
  await chooseInstalled()
  assert.equal(button().props['data-value'], 'dsh-atlas-universe')
  assert.ok(tree.root.findAllByProps({ role: 'alert' }).some(el => el.children.includes('Could not save the default tab.')))
  form.setRejectWrites(false)
  await chooseInstalled()
  assert.equal(button().props['data-value'], 'installed')
  assert.deepEqual(form.getSnapshot().user, { defaultTab: 'installed' })
  assert.ok(tree.root.findAllByProps({ role: 'status' }).some(el => el.children.includes('Saved')))
  await act(async () => form.replaceValue({ defaultTab: 'dsh-atlas-universe' }))
  assert.equal(button().props['data-value'], 'dsh-atlas-universe')
  assert.ok(!tree.root.findAllByProps({ role: 'status' }).some(el => el.children.includes('Saved')))
  storage.setBlocked(false)
  assert.deepEqual(storage.snapshot(), layout)
})
