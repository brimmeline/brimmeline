# brimmeline — Brimmeline in the terminal

An ANSI TUI companion to [brimmeline.com](https://brimmeline.com). It uses the **same engine**
(`app/src/core/`) for the nine exercises, all six routines, the session runner, optional
before-and-after reaction time, and v2 session backups. The CLI has no third-party runtime
dependencies and works offline by default. Polar activation and cross-device session sync are optional.

## Install

```sh
# Try immediately with Node.js 24+
npx brimmeline

# Or install globally with npm
npm install -g brimmeline

# Or install with Homebrew (macOS & Linux)
brew install brimmeline/tap/brimmeline
```

Then run `brimmeline`. The launcher opens on **Exercises** with a live Chladni plate. Use **←/→** to
switch to **Routines**, **P** to open the live Plate controls menu (shaders including `Beads ·•` and
high-DPI `Retina`, presets, `n`/`m` modes, kick and scatter), or **?** for the full key reference.

## Requirements

- Node.js 24 or newer. The built file uses only `node:` built-ins.
- A terminal with truecolor (24-bit) support and a font with Unicode Braille (U+2800–U+28FF) and
  box-drawing glyphs. iTerm2, WezTerm, Kitty, Ghostty, Alacritty, Windows Terminal, GNOME Terminal and
  tmux (with `Tc`/`RGB`) all work.
- A window of at least 60×20. The live plate appears beside the launcher at 100×24 and larger.

## Build and run

From a source checkout or staged source candidate, use the lockfile to install the build tool.
You do not need to install the web app:

```sh
cd tui
npm ci                         # installs the pinned Rolldown build dependency
npm run build                  # → dist/brimmeline.mjs
node dist/brimmeline.mjs        # launch
./dist/brimmeline.mjs --help
```

Only Node is required to run the resulting `brimmeline.mjs`. The file does not need the source
checkout or any `node_modules` directory.

To put `brimmeline` on your `PATH`, symlink the built file, e.g.
`ln -s "$PWD/dist/brimmeline.mjs" ~/.local/bin/brimmeline`.

### Non-interactive commands

| Command | What it does |
| --- | --- |
| `brimmeline --version` | Print the version |
| `brimmeline --help` | Usage (`--help keys` for full keyboard reference) |
| `brimmeline NAME` | Direct launch by exercise number/name or routine id (e.g. `brimmeline 4`, `brimmeline breath`, `brimmeline wake-up`) |
| `brimmeline --routine ID` | Jump straight into a routine (`1`–`6` or `find-words`, `wake-up`, `settle-down`, `hold-thought`, `clear-the-fog`, `before-a-call`) |
| `brimmeline --exercise ID` | Jump straight into an exercise (`1`–`9` or `arithmetic`, `association`, `rotation`, `breath`, `synthesis`, `fluency`, `rhetoric`, `vigilance`, `diction`) |
| `brimmeline --zen [SPEC]` | Open straight into the interactive Chladni plate (`0..4`, `scatter`, or `n,m`) |
| `brimmeline --plate [SPEC]` | Print a settled art-only Chladni plate and exit |
| `brimmeline --last` | Print the compact scrollback receipt stamp for your last session |
| `brimmeline --read FILE` | Read a UTF-8 text or Markdown file in `Nº 09: DICTION` |
| `brimmeline --rex-init` | Print the self-contained [Rex](#rex) Lua module (`brimmeline.lua`) |
| `brimmeline --plate-demo [=0..4 \| scatter \| n,m]` | Settle a plate off-screen, print it as Braille with stats, and exit (good CI smoke test; colour only on a TTY) |
| `brimmeline --export > backup.json` | Write every session as a web-app–compatible v2 backup |
| `brimmeline --import backup.json` | Merge a backup exported from the web app (by session id) |
| `brimmeline --activate [KEY]` | Activate this device, turn on auto-sync and merge sessions |
| `brimmeline --sync` | Sync once, including when auto-sync is off |
| `brimmeline --sync-status` | Read the masked license, auto-sync setting and local session count offline |
| `brimmeline --deactivate` | Release the Polar device slot and disable sync |
| `--style STYLE` | Plate shader: `dots` (`Beads ·•`), `retina` (pixel), `braille`, `sparse`, `ascii` (`G` cycles and saves) |
| `--data-dir DIR` | Use another data directory |
| `--light` / `--dark` | Start in Daylight or Night |
| `--kitty-plate` / `--no-kitty-plate` | Enable or disable Kitty Graphics (`Retina`) plate support (auto-detected in Rex, Kitty, Ghostty, WezTerm) |
| `--no-color` / `NO_COLOR=1` | Plain plate demo output |

## Rex

Brimmeline ships with a native [Rex](https://www.superlogical.com/rex) integration (`tui/rex/brimmeline.lua`)
and automatically renders a high-DPI **Kitty Graphics Chladni plate** inside Rex panes on macOS and iOS
(with automatic Unicode Braille fallback in other terminals).

### Setup

1. Install `brimmeline` with Homebrew or npm (above), then generate the Rex Lua module:

   ```sh
   mkdir -p ~/.config/rex
   brimmeline --rex-init > ~/.config/rex/brimmeline.lua
   ```

2. Load it in `~/.config/rex/init.lua`:

   ```lua
   require("brimmeline").setup()
   ```

3. Reload Rex:

   ```sh
   rex config reload
   ```

### What it adds to Rex

- **Floating warm-up toggle (`ctrl+space>b`):** Opens Brimmeline in a centered floating Rex pane over
  your workspace and toggles/minimizes it on repeat presses. Quitting Brimmeline closes the popup automatically.
- **Command Palette actions for all 6 routines + Zen plate:** `Brimmeline: Rº 01 Find My Words` through
  `Rº 06 Before a Call`, plus `Brimmeline: Zen Chladni Plate`.
- **Read selected file in Diction (`Brimmeline: Read Selected File in Diction`):** Opens the text or
  Markdown file selected in a Rex file browser directly in `Nº 09: DICTION` beside your current pane.

### Sessions and cross-device sync

The Rex floating pane runs the same `brimmeline` binary and shares the same `~/.config/brimmeline/`
data folder as any regular terminal on that machine — so sessions recorded in the floating pane and
in standard terminals share one local history automatically, even offline.

If you have a Brimmeline Polar lifetime key (up to 10 devices), activating it once on that machine
(**U** in the launcher or `brimmeline --activate`) syncs sessions bidirectionally across:

- the Rex floating pane and any terminal on that machine,
- [brimmeline.com](https://brimmeline.com) in desktop browsers and mobile Safari / Home Screen PWA, and
- any other machines you activate.

If your Rex server runs on a remote host (such as a Linux dev VM) while you view it from Rex on Mac
or iPhone, `brimmeline` runs on that remote host. Activating your key on that host uses 1 of your 10
device slots and syncs those remote Rex sessions with your browser and phone as well.

### Options

```lua
require("brimmeline").setup({
  bin = "brimmeline",                 -- binary path if not on login PATH
  key = "ctrl+space>b",               -- set to false to disable the default shortcut
  bounds = { 0.08, 0.08, 0.84, 0.84 },-- floating pane { x, y, width, height }
  theme = nil,                        -- "dark", "light", or nil (saved Brimmeline preference)
  kitty_plate = true,                 -- false to force Unicode Braille instead of Kitty graphics
  split_diction = true,               -- open selected file in a right split (false = floating)
})
```

## Keys

Ctrl+C quits from anywhere. Ctrl+T toggles the theme from anywhere, and **T** does the same on any
screen that isn't taking typed text or using T as a bound answer key.

### Custom layouts, readline & Vim mode

Press **?** then **C** from the launcher to open **Keyboard settings** (saved in
`~/.config/brimmeline/preferences.json`):

- **Layout presets (`1–4`):** QWERTY, Colemak, Dvorak, and Numpad grid, or remap Nº 03: ROTATION
  (9 keys), Left / Right (2 keys), and Choices (4 keys) individually (`G`, `L`, `C`), or reset (`R`).
- **Vim navigation (`V`):** On by default. Use `h/j/k/l` for left/down/up/right where available.
  With Vim off, **K** kicks the plate and **H** toggles Zen keys without Shift.
- **Readline navigation:** In menus, `Ctrl+P/N` moves up/down, `Ctrl+B/F` moves left/right,
  and `Ctrl+A/E` jumps to the first/last item.
- **Readline text editing:** `Ctrl+A/E` moves to the start/end, `Ctrl+B/F` moves one character
  left/right, and `Alt+B/F` moves one word left/right. `Ctrl+U` erases to the start, `Ctrl+K`
  erases to the end, and `Ctrl+W` erases the previous word. During active text input,
  `Ctrl+F` moves right instead of finishing early.

### Launcher

| Key | Action |
| --- | --- |
| ← → | Switch Exercises / Routines |
| ↑ ↓ (Tab / Shift+Tab) | Move through the current list |
| Enter / Space | Start the highlighted item |
| 1-9 | Start a numbered exercise in Exercises |
| 1–6 | Start a numbered routine in Routines |
| A | Add the highlighted exercise to the custom sequence |
| S | Name and save the custom sequence (appears in Routines) |
| Backspace | Remove the last exercise from the sequence (or delete a saved sequence in Routines) |
| R | Run the custom sequence |
| ? | Show or hide the launcher keys |
| B | Toggle before/after reaction time |
| U | Open Sync & license |
| Y | Open saved sessions, the reaction chart and routine stats |
| Z | Plate-only Zen mode |
| [ ] | Previous or next plate mode (presets 0–4, then Scatter) |
| Shift+K | Kick the plate |
| T | Night ⇄ Daylight |
| Q / Esc | Quit |

### Plate-only Zen mode (Z)

| Key | Action |
| --- | --- |
| 0 – 4 | Preset modes (2,1) (3,1) (4,2) (6,2) (8,3) |
| S | Scatter (undriven, uniform sand) |
| ← → | n, the number of nodal diameters (1–12) |
| ↑ ↓ | m, the number of nodal rings (1–5) |
| [ ] | Cycle presets and Scatter |
| Shift+K / Space / Enter | Kick |
| Shift+H | Hide or show the key bar |
| Z / Q / Esc | Back to the launcher |

### In every exercise

| Key | Action |
| --- | --- |
| Space | Continue when an instruction card appears between parts. The next part waits for you |
| Tab | Skip to next: save this exercise (marked partial if unfinished) and continue |
| Ctrl+F | Finish warm-up early: save this exercise and skip the rest of the routine (to the after reaction-time test, if on) |
| Enter | Continue once the exercise has finished |
| Esc, Esc | Leave the run without saving |

### The exercises

| Exercise | Keys |
| --- | --- |
| Nº 01: ARITHMETIC | Space starts or reveals; J K L choose. M switches to Estimate (F/J or 1/2). E toggles typing answers directly. Ends with one untimed problem |
| Nº 02: ASSOCIATION | Space starts. Type one word that pairs before or after all three clues, then press Enter. Ctrl+R reveals if stuck (240 puzzles) |
| Nº 03: ROTATION | 1–3 switches Easy (3×3), Medium (4×4), or Hard (5×5). Space starts and hides the shape; Q W E / A S D / Z X C or arrows + Space/Enter mark where it lands |
| Nº 04: BREATH | 1 / 2 switches Energize or Settle; read the safety note, press Space to begin seated or resume, P to pause; optional Space tap on inhales |
| Nº 05: SYNTHESIS | Space plays/pauses the pacer, ↑/↓ ±5 WPM, N switches passage (40 passages), O speeds up 5% per sentence. Summarize in one sentence (≤18 words) or press Enter on an empty line if spoken aloud; Ctrl+R peeks |
| Nº 06: FLUENCY | Type or Space to start; Enter adds an entry, ← → edit, Ctrl+U erases left. Round 2 scores semantic distance (0–100) across 40k offline words; ↑ ↓ scroll Round 3 ideas |
| Nº 07: RHETORIC | Space starts, opens five choices while keeping the main claim visible, and advances. 1–5 picks an answer, P peeks (160 arguments) |
| Nº 08: VIGILANCE | 1–3 sets starting speed, C switches Symbols / Hi-Lo cards. Space starts counting, stops on the exact target, and advances review |
| Nº 09: DICTION | Space plays or pauses while reading aloud. ↑ ↓ change pace, ← restarts the sentence, A toggles auto-ramp (+5 WPM / 45 words), N cycles ten built-in passages |

### Routines

On the Routines tab, press the matching number to start. The arrows show exercise numbers in order.

- Rº 01: FIND MY WORDS
- Rº 02: WAKE UP
- Rº 03: SETTLE DOWN
- Rº 04: HOLD A THOUGHT
- Rº 05: CLEAR THE FOG
- Rº 06: BEFORE A CALL

### Nº 09: DICTION

Press **9** in Exercises to choose from ten long passages (600–800 words each).
Read aloud as the moving highlight guides you through the full passage. Adjust the
pace by 5 WPM (100 to 280) with ↑ ↓, Vim k/j or Ctrl+P/N. Auto-ramp adds 5 WPM
every 45 words. Use ←, Vim h or Ctrl+B to restart the sentence. Ctrl+F finishes
early, and Enter continues once the passage completes. The summary counts words
highlighted, including repeats, and excludes pauses from active time.

Use `brimmeline --read FILE` to open your own UTF-8 text or Markdown directly.
The first heading supplies the title when available. Otherwise a file uses its
name without the extension. N is disabled for custom text.

```sh
brimmeline --read article.txt
brimmeline --read notes.md
pbpaste | brimmeline --read -
```

The last command reads the macOS clipboard through stdin. Piped input requires
a controlling terminal at `/dev/tty` for the keyboard controls.

### Nº 06: FLUENCY scoring

In Round 2, start with any word, then enter words or multi-word phrases as
different in meaning as possible from all words entered so far. A live meter
checks each new entry against **every earlier Round 2 word** (not just the one
before it). The **semantic distance score (0–100)** averages the semantic distance
comparing every word against every other distinct recognized Round 2 entry. Higher
scores mean your whole list is farther apart in meaning. You need at least three
recognized entries.

Scoring runs offline using 40,000 bundled GloVe word vectors. A phrase counts as
one entry, combining its recognized words. No text is sent to a scoring service.

### Before/after reaction time (optional, B)

Press **B** before you start an exercise, routine, or sequence to measure two-choice reaction time
before and after your warm-up (a simple gauge of alertness). Press **Space** to start each test:
three practice trials and twelve scored ones. Press **F** when an L appears on the left and **J**
when an R appears on the right. Press **S** to skip a test. Finish compares median reaction times
only if each test has at least four valid correct responses. Wider panes also show a chart
(○ before, ● after).

### Finish

If the results don't all fit, press **↑/↓** to review them or **Home/End** to jump to the start or
end. Narrow windows show compact results; wider windows keep the score cards. Review works before
and after saving. Press **1–5** to rate and save, or **Enter** to save without rating.

### Session history (Y)

Press **Y** from the launcher or saved Finish screen. **Sessions** shows saved results, newest first, including exercise
metrics and readiness ratings. Use **↑/↓** or **PgUp/PgDn** to browse. Use **←/→** to switch to
**Reaction** for the latest valid before/after comparisons, or **Routines** for run counts and
median changes. **Y** or **Esc** returns to the launcher. With **--data-dir DIR**, History uses that folder.

## Optional Polar license and session sync

**Offline by default.** You can use the exercises, view history, and import or export sessions
without a license. Opening **U** from the launcher or running `--sync-status` makes no request.

To connect this device, press **U**, paste your Polar key into the masked field and press **Enter**.
Activation sends the key and a device label containing your hostname. It enables auto-sync and
immediately merges local sessions with sessions from browsers and phones using the same key.
Each sync sends the key, activation ID and local v2 session records to Brimmeline. Sessions merge
by ID. Your preferences stay local.

- **S** syncs once. **O** or **Space** toggles automatic sync. With an active license and auto-sync
  on, the TUI syncs in the background at startup and after each saved session.
- **D** twice releases this device's Polar slot and disables sync. Local history stays intact.
  **Esc** returns to the launcher.
- If a request fails, check the status under **U** and retry with **S** when online.
  If activation succeeded but the first sync failed, the device is already activated.

For scripts, set `BRIMMELINE_LICENSE_KEY` and run `brimmeline --activate`. Setting the variable
alone does nothing. Both `--activate KEY` and `--activate=KEY` work, but command arguments may
appear in shell history or process listings. Prefer **U** for interactive use.

Requests use Node's built-in fetch and default to `https://brimmeline.com`. Only set
`BRIMMELINE_SYNC_URL` to a trusted HTTPS origin or a local development server on
`http://localhost` or `http://127.0.0.1` (optional port). That service receives the credentials
and session data. Redirects are rejected.

## Your data

Sessions and preferences live in `~/.config/brimmeline/` (or `$XDG_CONFIG_HOME/brimmeline`, or
`$BRIMMELINE_HOME`):

- `sessions.json` has the same text the web app keeps under `localStorage["dialled.sessions"]`, which
  is `exportSessionsJson()`: `{ "schemaVersion": 2, "sessions": [SessionRecord, …] }`. It **is** a
  web-app backup. Import it in the browser, or drop a browser backup here (or use `--import`).
- `license.json` stores the active key in plain text and the Polar activation ID. Keep it private.
  The session export excludes it. Deactivation clears the credentials.
- `preferences.json` holds the web app's `UserPreferences`, normalized by the same core code.

Writes are atomic (temp file + rename), with mode `0600` in a `0700` directory.

## The plate

In terminals that support the Kitty Graphics Protocol (Rex on macOS and iOS, Kitty, Ghostty, and
WezTerm), `src/kittyPlate.ts` renders a high-DPI brushed-steel or aluminum disc with 6,400
antialiased sand grains via `node:zlib` (disable with `--no-kitty-plate`). Everywhere else,
`src/braillePlate.ts` simulates 3,200 sand grains on a circular plate driven by the web app's exact
standing-wave field `J_n(kr)·cos(nθ)` (`app/src/core/chladniModes.ts`). Grains drift viscously down
the gradient of the squared amplitude to the nodal lines, with the same velocity blending as the web
app's Canvas renderer. The circle is projected at the web plate's viewing angle onto a Braille
dot grid, with terminal cell proportions taken into account. Short ASCII tool marks and reflected
light give the steel its engraved finish. The thin rim shows the tilt; actual proportions vary
with your font and terminal settings.

After each excitation (mode change, scatter or kick), the drive anneals and the sand settles in about
2.5 s. The plate then sleeps. `advance()` becomes a no-op and the app arms no timers, so an idle
launcher uses 0% CPU.

## Tests

```sh
cd tui
node --test                      # or: npm test
```

- `src/braillePlate.test.ts` covers the Braille bit layout, the plate projection, the field matching
  the Bessel zeros, settling on the nodal lines for every preset, the sleep contract, determinism,
  steppers, cycling, kick and the canvas output.
- `src/storage.test.ts` covers data-dir precedence, atomic private writes, and a full
  `createRun → completeDrill → toRecord → appendSession` round trip. It also checks that `sessions.json`
  matches `exportSessionsJson` byte for byte, two-way import with the web app, legacy normalization,
  and rejection of invalid records.
- `src/routineScreens.test.ts` checks that all six routines reach Finish and save v2 records, that
  nine exercise number keys work on Exercises, routine number keys work on Routines, and custom
  sequences save from the compact launcher. It also checks scrolling and resizing Finish, and drill timing for Nº 04: BREATH,
  Nº 01: ARITHMETIC, Nº 02: ASSOCIATION, and Nº 08: VIGILANCE.

`app/src/core` uses bundler-style extensionless imports. `src/testHooks.ts` registers a small
`node:module` resolve hook so the tests run on Node's native TypeScript support.

## Layout

```
tui/
  package.json          brimmeline · bin brimmeline → dist/brimmeline.mjs · no dependencies
  package-lock.json     locked build-only dependencies
  scripts/build.mjs     Rolldown → one executable ESM file and a module-boundary check
  scripts/stage-release.mjs  stage a local source candidate in a new directory
  src/index.ts          CLI flags, non-TTY commands, signal-safe startup
  src/app.ts            terminal lifecycle, on-demand frame scheduler, session-run state machine
  src/ansi.ts           cell canvas + diffing truecolor renderer (synchronized output, alt screen)
  src/braillePlate.ts   Braille raster + Chladni grain simulation + forged-steel drawing
  src/kittyPlate.ts     high-DPI Kitty Graphics Chladni plate renderer (auto in Rex/Kitty/Ghostty)
  src/rexIntegration.ts direct launch flags and embedded --rex-init Lua module
  rex/brimmeline.lua    Rex floating-pane toggle, Command Palette routines, and Diction file action
  src/storage.ts        FileStorage (StorageLike) over ~/.config/brimmeline
  src/core.ts           the single bridge to app/src/core
  src/screens/          launcher, zen, history, probe, readiness, finish, and one file per drill
```
