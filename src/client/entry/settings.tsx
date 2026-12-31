import { useEffect, useId, useState, useSyncExternalStore } from 'react'
import type { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import type { PluginConfigViewProps } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { Button, IconChevronDownOutlineRegular, Menu } from '@deepseek-ai/dsh-client-ui-primitives'
import type { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { KnobRow, KnobsPanel, type KnobFeedback } from '@miorin/dsh-plugin-knobs-ui'
import { INSTALLED, UNIVERSE, type EntryPreference } from './landing.js'
import type { LABELS } from './labels.js'

type Labels = (key: keyof typeof LABELS.en) => string

const SCOPE = '@miorin/dsh-plugin-entry'

export function makeSettings(
  locale: LocaleRuntime, slots: SlotRegistry, preference: EntryPreference, t: Labels, installedLabel: () => string,
) {
  const subscribe = (listener: () => void) => slots.subscribe('plugins.tab', listener)
  const version = () => slots.getVersion('plugins.tab')
  const subscribeLocale = (listener: () => void) => locale.subscribe(listener)
  const localeRevision = () => locale.getSnapshot().revision

  function DefaultTabSetting() {
    useSyncExternalStore(subscribe, version)
    useSyncExternalStore(subscribeLocale, localeRevision)
    const id = useId()
    const { defaultTab } = useSyncExternalStore(preference.subscribe, preference.getSnapshot)
    const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
    const [open, setOpen] = useState(false)
    const disabled = !preference.isWritable() || saveState === 'saving'
    useEffect(() => {
      setSaveState(state => state === 'saving' ? state : 'idle')
    }, [defaultTab])
    const installed = installedLabel()
    const tabs = slots.entries('plugins.tab').flatMap(({ options }) => {
      if (options.id === undefined || options.id === INSTALLED) return []
      const label = typeof options.label === 'function' ? options.label() : options.label
      return [{ id: options.id, label: label || options.id }]
    })
    const preferred = defaultTab || (tabs.some(tab => tab.id === UNIVERSE) ? UNIVERSE : INSTALLED)
    const selectedTab = tabs.find(tab => tab.id === preferred)
    const unavailable = preferred !== INSTALLED && selectedTab === undefined
    const currentLabel = preferred === INSTALLED
      ? installed
      : selectedTab?.label ?? t('previousTab')
    const feedbackId = `${id}-status`
    const status = !preference.isReady() ? 'unavailable' : !preference.isWritable() ? 'readOnly' : saveState
    const feedback: KnobFeedback | undefined = (() => {
      if (saveState === 'error') return { id: feedbackId, text: t('error'), tone: 'alert' }
      if (status !== 'idle' && status !== 'saved') return { id: feedbackId, text: t(status) }
      if (unavailable) return { id: feedbackId, text: t('fallback').replace('{tab}', installed) }
      if (status === 'saved') return { id: feedbackId, text: t('saved') }
    })()
    const items = [
      { id: INSTALLED, label: installed },
      ...tabs.map(tab => ({ id: tab.id, label: tab.label })),
      ...(unavailable ? [{ id: preferred, label: t('previousTab'), disabled: true }] : []),
    ]
    return <KnobsPanel scope={SCOPE} className="dsh-entry-settings">
      <KnobRow
        title={t('heading')}
        titleFor={id}
        description={t('summary')}
        descriptionId={`${id}-help`}
        feedback={feedback}
        control={
          <Menu
            open={open && !disabled}
            onClose={() => { setOpen(false) }}
            portal
            align="end"
            autoFocus
            selectedId={preferred}
            items={items}
            onSelect={async next => {
              setOpen(false)
              if (next !== INSTALLED && !tabs.some(tab => tab.id === next)) return
              if (disabled) return
              setSaveState('saving')
              const success = await preference.set('defaultTab', next)
              setSaveState(success ? 'saved' : 'error')
            }}
            anchor={
              <Button
                id={id}
                variant="outline"
                size="sm"
                className="dsh-entry-settings-trigger"
                data-dsh-plugin-entry-trigger=""
                data-value={preferred}
                aria-haspopup="menu"
                disabled={disabled}
                aria-expanded={open && !disabled}
                aria-describedby={`${id}-help${feedback === undefined ? '' : ` ${feedbackId}`}`}
                onClick={() => { setOpen(value => !value) }}
              >
                <span>{currentLabel}</span>
                <IconChevronDownOutlineRegular size={12} aria-hidden="true" />
              </Button>
            }
          />
        }
      />
    </KnobsPanel>
  }

  return function Settings({ view }: PluginConfigViewProps) {
    return view === 'page' ? <DefaultTabSetting /> : null
  }
}
