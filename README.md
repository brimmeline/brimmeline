# Brimmeline CLI

A cognitive warm-up tool for the terminal, built as a local-first companion to
[brimmeline.com](https://brimmeline.com). It ships nine exercises (including full-passage
Nº 09: DICTION via `brimmeline --read FILE` or stdin), six routines, custom
sequences, compact session history, optional before-and-after reaction time, a native
[Rex](#rex) integration, and a live Chladni plate (Kitty Graphics in Rex, Kitty, Ghostty,
and WezTerm; Unicode Braille everywhere else). It runs offline by default with zero
third-party runtime dependencies, exchanges v2 session backups with the web app, and
supports optional opt-in cross-device session sync with a Brimmeline Polar lifetime key.

![Brimmeline CLI demo](docs/demo-cli.gif)

## Install

**Homebrew (macOS & Linux):**

```sh
brew install brimmeline/tap/brimmeline
brimmeline
```

**npm (Node.js 24+, macOS / Linux / Windows):**

```sh
npx brimmeline
# or install globally:
npm install -g brimmeline
```

## Rex

Brimmeline integrates directly with [Rex](https://www.superlogical.com/rex) via
[tui/rex/brimmeline.lua](tui/rex/brimmeline.lua) and automatically renders a high-DPI
**Kitty Graphics Chladni plate** inside Rex panes on macOS and iOS.

1. Install `brimmeline` above, then write the Rex Lua module:

   ```sh
   mkdir -p ~/.config/rex
   brimmeline --rex-init > ~/.config/rex/brimmeline.lua
   ```

2. Add one line to `~/.config/rex/init.lua` and run `rex config reload`:

   ```lua
   require("brimmeline").setup()
   ```

What it adds:
- **Floating warm-up popup (`ctrl+space>b`):** Toggle Brimmeline in a centered floating Rex
  layer over your workspace; quitting closes the popup automatically.
- **Command Palette actions:** Launch any of the six routines (`Rº 01 Find My Words` through
  `Rº 06 Before a Call`) or the standalone **Zen Chladni Plate** directly.
- **Read selected file in Diction:** Open the file selected in a Rex file browser straight
  into `Nº 09: DICTION` beside your current pane.

**Sessions & cross-device sync:** The Rex floating pane runs the same `brimmeline` CLI
binary and shares `~/.config/brimmeline/` with any regular terminal on that machine (even
offline). If you activate a Brimmeline Polar lifetime key once on that machine (`U` in the
launcher or `brimmeline --activate`), sessions sync bidirectionally across the Rex floating
pane, standard terminals, [brimmeline.com](https://brimmeline.com) on desktop and mobile
Safari / Home Screen PWA, and up to 10 devices total. If your Rex server runs on a remote
host (such as a Linux dev VM) while you view it from Mac or iPhone, `brimmeline` runs on
that remote host — activating your key there uses 1 of your 10 device slots and syncs those
sessions with your browser and phone too.

See [tui/README.md#rex](tui/README.md#rex) for configuration options (`key`, `bounds`,
`theme`, `kitty_plate`, `split_diction`).

## Or run a release ZIP directly

Download `brimmeline-cli-v0.8.0.zip` (or the latest release) from GitHub Releases, unzip it, and run with **Node.js 24+**:

```sh
node brimmeline.mjs
```

## Build from source

Use Node.js 24 or newer and a truecolor terminal at least 60 columns by 20 rows (100×24+
to display the live Chladni plate beside the launcher). The build uses Rolldown; the
resulting executable uses only Node built-ins.

```sh
cd tui
npm ci
npm test
npm run build
node dist/brimmeline.mjs
```

See the [CLI guide](tui/README.md) for controls, terminal requirements, and backups. This
repository contains the terminal companion and its shared exercise engine, not the web app.

## License

The CLI and shared code in this repo are under the [MIT License](LICENSE). The license does
not cover the Brimmeline name or brand assets, nor separately sourced reading excerpts. See
[content sources](tui/CONTENT_SOURCES.md) for the reading credits and adaptations.
