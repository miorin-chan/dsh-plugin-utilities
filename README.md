# Plugin page tools

[简体中文](README.zh.md)

Open Plugins and return with one shortcut, choose a landing tab and arrange tabs in the order you want.

## Install or migrate

Remove any of `@miorin/dsh-plugin-panel-toggle`, `@miorin/dsh-plugin-entry` and `@miorin/dsh-plugin-tab-order` first.
They share row IDs with this bundle. The bundle keeps your shortcut override and local tab order.
If your DSH profile has no landing tab yet, it imports your previous choice from this browser or desktop app.
Each tool starts enabled on a fresh install.

For a source checkout, build the linked `../../packages/dsh-client-preferences` package first.
Run `pnpm install --frozen-lockfile` in this directory.
In **Plugins → Add plugin**, choose this directory.
Open **Plugin page tools** and leave its main row on.
Use the three individual switches to choose the tools you need.

## Use the tools

- **Plugins panel shortcut** — Press `⌘⇧,` on macOS or `Ctrl+Shift+,` on Windows and Linux.
  Press again to return to the last panel or conversation.
  A dialog keeps keyboard focus.
  If the default is taken, assign **Toggle plugins panel** in **Settings → Keyboard shortcuts**.
- **Plugins landing page** — Choose **Default tab** on this bundle’s page.
  The sidebar opens your selection. An unset choice follows Universe when available, then My plugins.
  A missing tab falls back to My plugins until it returns.
  The first shortcut visit can also select your default.
  Later shortcut visits keep your place, as do direct links to details.
- **Plugin tab order** — Use the double arrow at the right of the tab bar or open this bundle’s page.
  Drag a handle or press Space, move with the arrow keys, and press Enter to drop or Esc to cancel.
  The dashed row places new tabs together. Drag one out to give it a fixed position.
  **Restore defaults** clears the order, including reserved places for missing tabs.
  Your landing tab stays the same.

Clients using the same DSH profile share the landing tab.
Tab order stays local to this browser or desktop app.
Disabling a tool leaves its saved settings intact.
For development, run `pnpm test`, `pnpm run check` and `pnpm pack --dry-run` with the target DSH installation available.

[Project documentation](docs/README.md)
