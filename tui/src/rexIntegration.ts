/**
 * Native Rex workspace integration:
 *  - Resolves CLI `--routine` and `--exercise` shorthand flags
 *  - Emits the self-contained `brimmeline.lua` module via `brimmeline --rex-init`
 */
import { ACTIVE_DRILL_IDS, ROUTINES, type RoutineId, type StateShifterDrillId } from './core.ts';

const EXERCISE_ALIASES: Record<string, StateShifterDrillId> = {
  '1': 'velocity-rush', arithmetic: 'velocity-rush', 'velocity-rush': 'velocity-rush',
  '2': 'quick-connections', association: 'quick-connections', 'quick-connections': 'quick-connections',
  '3': 'spatial-grid', rotation: 'spatial-grid', 'spatial-grid': 'spatial-grid',
  '4': 'ignition', breath: 'ignition', ignition: 'ignition',
  '5': 'read-retell', synthesis: 'read-retell', 'read-retell': 'read-retell',
  '6': 'babble-burst', fluency: 'babble-burst', 'babble-burst': 'babble-burst',
  '7': 'impromptu-brief', rhetoric: 'impromptu-brief', 'impromptu-brief': 'impromptu-brief',
  '8': 'running-count', vigilance: 'running-count', 'running-count': 'running-count',
  '9': 'reading', diction: 'reading', reading: 'reading',
};

export function resolveRoutineArg(raw: string): RoutineId {
  const key = raw.trim().toLowerCase();
  const byShortcut = ROUTINES.find((r) => r.shortcutKey === key || r.id === key);
  if (byShortcut) return byShortcut.id;
  const ids = ROUTINES.map((r) => r.id).join(', ');
  throw new Error(`Unknown routine "${raw}". Choose 1-6 or one of: ${ids}.`);
}

export function resolveExerciseArg(raw: string): StateShifterDrillId {
  const key = raw.trim().toLowerCase();
  const found = EXERCISE_ALIASES[key];
  if (found && ACTIVE_DRILL_IDS.includes(found)) return found;
  throw new Error(
    `Unknown exercise "${raw}". Choose 1-9 or one of: arithmetic, association, rotation, breath, synthesis, fluency, rhetoric, vigilance, diction.`,
  );
}

export const REX_LUA_MODULE = `-- Brimmeline integration for Rex (https://brimmeline.com)
--
-- Install:
--   brimmeline --rex-init > ~/.config/rex/brimmeline.lua
--
-- Then in ~/.config/rex/init.lua:
--   require("brimmeline").setup()
--
-- Reload with:
--   rex config reload

local M = {}

local TERMINAL_FLAVOR = "com.superlogical.terminal.shell"
local FS_BROWSER_FLAVOR = "com.superlogical.fs.browser"
local FLOATING_LABEL = "brimmeline"

local ROUTINES = {
  { action = "brimmeline_find_words", id = "find-words", title = "Brimmeline: Rº 01 Find My Words (4 min)", desc = "Get words moving before writing or speaking." },
  { action = "brimmeline_wake_up", id = "wake-up", title = "Brimmeline: Rº 02 Wake Up (3 min)", desc = "Arithmetic and association for slow mornings." },
  { action = "brimmeline_settle_down", id = "settle-down", title = "Brimmeline: Rº 03 Settle Down (4 min)", desc = "Rotation and synthesis when attention is scattered." },
  { action = "brimmeline_hold_thought", id = "hold-thought", title = "Brimmeline: Rº 04 Hold a Thought (3 min)", desc = "Vigilance and rotation for working memory." },
  { action = "brimmeline_clear_the_fog", id = "clear-the-fog", title = "Brimmeline: Rº 05 Clear the Fog (4 min)", desc = "Breath, fluency, and rotation for an afternoon reset." },
  { action = "brimmeline_before_a_call", id = "before-a-call", title = "Brimmeline: Rº 06 Before a Call (5 min)", desc = "Synthesis and rhetoric before a meeting or pitch." },
}

local cfg = {
  bin = "brimmeline",
  key = "ctrl+space>b",
  bounds = { 0.08, 0.08, 0.84, 0.84 },
  theme = nil,
  kitty_plate = true,
  split_diction = true,
}

local floating_layers = {}

local function build_command(extra_args)
  local cmd = { cfg.bin }
  if cfg.theme == "dark" or cfg.theme == "light" then
    cmd[#cmd + 1] = "--" .. cfg.theme
  end
  if cfg.kitty_plate == false then
    cmd[#cmd + 1] = "--no-kitty-plate"
  end
  if extra_args then
    for _, arg in ipairs(extra_args) do
      cmd[#cmd + 1] = arg
    end
  end
  return cmd
end

local function get_active_window()
  local view, err = rex.session.view({})
  if not view then return nil, err end
  for _, win in ipairs(view.windows or {}) do
    if win.window_id == view.active_window_id then
      return win, view
    end
  end
  return nil, "active window not found"
end

local function find_floating_layer(win)
  for _, layer in ipairs(win.layers or {}) do
    if layer.kind == "floating" then
      if layer.layer_id and floating_layers[layer.layer_id] then
        return layer
      end
      for _, blk in ipairs(layer.blocks or {}) do
        if blk.label == FLOATING_LABEL and blk.flavor == TERMINAL_FLAVOR then
          return layer
        end
      end
    end
  end
  return nil
end

local function open_floating(extra_args, label)
  local win, err = get_active_window()
  if not win then
    rex.log("warn", "brimmeline: " .. tostring(err))
    return
  end
  local result, lerr = rex.session.new_layer({
    window_id = win.window_id,
    bounds = cfg.bounds,
    focus = true,
    layout = rex.layout.block({
      flavor = TERMINAL_FLAVOR,
      label = label or FLOATING_LABEL,
      options = {
        command = build_command(extra_args),
        exit = { on_completion = true },
      },
    }),
  })
  if not result then
    rex.log("error", "brimmeline: failed to open floating pane: " .. tostring(lerr))
    return
  end
  if result.layer_id and (not label or label == FLOATING_LABEL) then
    floating_layers[result.layer_id] = true
  end
end

local function toggle_floating()
  local win, err = get_active_window()
  if not win then
    rex.log("warn", "brimmeline: " .. tostring(err))
    return
  end
  local layer = find_floating_layer(win)
  if not layer then
    open_floating(nil, FLOATING_LABEL)
    return
  end
  local minimized = layer.state == "minimized"
  local ok, serr = rex.session.set_layer_state({
    layer_id = layer.layer_id,
    state = minimized and "normal" or "minimized",
    focus = minimized,
  })
  if not ok then
    rex.log("warn", "brimmeline: toggle failed: " .. tostring(serr))
  end
end

local function find_selected_file(win)
  -- Look for a Rex file browser block in the active window and ask for its selection.
  for _, layer in ipairs(win.layers or {}) do
    for _, blk in ipairs(layer.blocks or {}) do
      if blk.flavor == FS_BROWSER_FLAVOR and blk.block_id then
        local ok, res = pcall(function()
          return rex.block.call(blk.block_id, "selected", {})
        end)
        if ok and type(res) == "table" and type(res.path) == "string" and res.path ~= "" then
          if res.kind == nil or res.kind == "file" then
            return res.path
          end
        end
      end
    end
  end
  return nil
end

local function read_selected_in_diction()
  local win, err = get_active_window()
  if not win then
    rex.log("warn", "brimmeline: " .. tostring(err))
    return
  end
  local path = find_selected_file(win)
  if not path then
    rex.log("info", "brimmeline: select a text or Markdown file in a Rex file browser first, or run brimmeline --read FILE")
    return
  end
  local extra = { "--read", path }
  if cfg.split_diction and win.focused_block_id then
    local ok, serr = rex.call("session.new_split", {
      block_id = win.focused_block_id,
      direction = "right",
      focus = true,
      layout = rex.layout.block({
        flavor = TERMINAL_FLAVOR,
        label = "brimmeline-diction",
        options = {
          command = build_command(extra),
          exit = { on_completion = true },
        },
      }),
    })
    if ok then return end
    rex.log("warn", "brimmeline: split failed (" .. tostring(serr) .. "), opening floating pane")
  end
  open_floating(extra, "brimmeline-diction")
end

function M.setup(opts)
  if type(opts) == "table" then
    if type(opts.bin) == "string" and opts.bin ~= "" then cfg.bin = opts.bin end
    if opts.key ~= nil then cfg.key = opts.key end
    if type(opts.bounds) == "table" and #opts.bounds == 4 then cfg.bounds = opts.bounds end
    if opts.theme == "dark" or opts.theme == "light" then cfg.theme = opts.theme end
    if opts.kitty_plate ~= nil then cfg.kitty_plate = opts.kitty_plate end
    if opts.split_diction ~= nil then cfg.split_diction = opts.split_diction end
  end

  rex.action({
    name = "brimmeline_toggle",
    title = "Brimmeline: Toggle Warm-Up",
    description = "Toggle a floating Brimmeline cognitive warm-up pane.",
    run = toggle_floating,
  })

  rex.action({
    name = "brimmeline_zen",
    title = "Brimmeline: Zen Chladni Plate",
    description = "Open the interactive Chladni plate in a floating pane.",
    run = function()
      open_floating({ "--zen" }, "brimmeline-zen")
    end,
  })

  rex.action({
    name = "brimmeline_read_selected",
    title = "Brimmeline: Read Selected File in Diction",
    description = "Open the selected text or Markdown file in Nº 09: DICTION.",
    run = read_selected_in_diction,
  })

  for _, r in ipairs(ROUTINES) do
    rex.action({
      name = r.action,
      title = r.title,
      description = r.desc,
      run = function()
        open_floating({ "--routine", r.id }, "brimmeline-" .. r.id)
      end,
    })
  end

  if type(cfg.key) == "string" and cfg.key ~= "" then
    rex.bind(cfg.key, "brimmeline_toggle")
  end
end

return M
`;
