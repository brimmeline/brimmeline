# Brimmeline CLI

A cognitive warm-up tool for the terminal, built as a local-first companion to
[brimmeline.com](https://brimmeline.com). It ships nine exercises (including full-passage
Paced read aloud via `brimmeline --read FILE` or stdin), six routines, custom
sequences, compact session history, optional before-and-after reaction time, and a live
Braille Chladni plate. It runs offline by default with zero third-party runtime dependencies,
exchanges v2 session backups with the web app, and supports optional opt-in cross-device
session sync with a Brimmeline Polar lifetime key.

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

## Or run a release ZIP directly

Download `brimmeline-cli-v0.5.0.zip` (or the latest release) from GitHub Releases, unzip it, and run with **Node.js 24+**:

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
