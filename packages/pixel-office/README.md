# Morrow Pixel Office

A standalone fixed-pixel office tower for **Morrow 1.x**, adapted from `Thunderunruly/agent-office`: all sessions become one building you can watch and click through.

The source remains outside Morrow's Desktop and Host dependency closures. Installing or removing the tarball changes only the selected user profile.

> One tower = all workspaces · one floor = one workspace · one office on a floor = one session (one agent team)
> **A lit floor means work in progress.**

[![npm](https://img.shields.io/npm/v/dsh-pixel-office)](https://www.npmjs.com/package/dsh-pixel-office)
[![license](https://img.shields.io/github/license/Thunderunruly/agent-office?color=blue)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/Thunderunruly/agent-office?style=flat)](https://github.com/Thunderunruly/agent-office)
[![DSH](https://img.shields.io/badge/DSH-0.2.1--rc.3%2B-5B4CF0)](https://github.com/deepseek-ai/deepseek-harness)

English | [简体中文](README.zh-CN.md)

## What it looks like

| All view — the tower | Workspace floor — the offices |
| --- | --- |
| ![All view: one office tower, every floor is a workspace](docs/screenshots/city-day.png) | ![Workspace view: fixed-size glass offices, one per session](docs/screenshots/building-day.png) |

| Session room — the team | At night |
| --- | --- |
| ![Session view: lead office and the open office](docs/screenshots/room-day.png) | ![Night mode with lit windows](docs/screenshots/city-night.png) |

## Features

- **Sidebar entry next to your other panels** — a pixel tower icon opens the office page.
- **Three zoom levels**: the whole tower (all workspaces) → one workspace floor (all of its offices) → one session room (the team). Breadcrumbs and `Esc` walk back up.
- **Live data, no refresh**: subscribes to the host's `sessions.list` / `workspaces.list` snapshots, so running state, titles, team size, todo progress and recent work update in place.
- **Lights mean work**: floor status strips, office windows and desk lamps follow each session's `running` flag; day/night is automatic (07:00–19:00 is day) or switchable.
- **Agent Teams aware**: the `agentTeam` projection (lead + teammates) is used when present; when a projection is missing the roster is derived from the session graph (`parentId` children), so future orchestrators such as Super-agent workers show up as staff too. The main session gets the private office, teammates and subagents sit in the open office.
- **Click-through**: click a floor → workspace, click an office → room, click a character → open that session; `Esc` goes up one level.
- **Fixed-pixel world**: every object has a constant pixel size (floor 32, tower 420 wide, office 210×150, room core 760×488). Resizing the window reveals more or less of the office instead of stretching it; when a page no longer fits, the pixel pager on the elevator shaft flips pages.
- **Host-native chrome**: the page frames use the host's own `Button`, `SegmentedControl`, `Modal` and `Tooltip` where available (with a self-contained fallback), so light/dark themes and future DSH skins keep working.

## Install

Requires Morrow/DSH **1.0.8 or newer in the 1.x family**.

1. **From npm** (recommended):

   ```sh
   dsh plugin --profile next add ./huytech-morrow-pixel-office-0.1.3.tgz
   ```

2. **From this repository** (source install):

   ```sh
   .\plugins\build-plugin.ps1 pixel-office
   ```

   then install the absolute folder through DSH's plugin manager:

   ```text
   install_bundle <absolute-path-to-huytech-morrow-pixel-office-0.1.3.tgz>
   ```

3. **Local development folder**: rebuild `client.js` with `node scripts/build.mjs`, reinstall the tarball, and refresh the window.

After installation, refresh the DSH window once so the client bundle enters the boot graph. Later client changes hot-reload in place.

## Usage

1. Click the tower icon in the left sidebar.
2. In the **All view**, each floor is a workspace; lit offices on that floor are working sessions. Click a floor to enter it.
3. In the **workspace view**, each glass office is a session: the lead's big desk plus the team's workstations. Click an office to enter the room.
4. In the **session room**, the lead sits in the private office on the right; teammates and subagents work in the open office. Click anyone to open that session.
5. Use the day/night switch at the top, or Settings → General → **Pixel office display**; the wheel / arrow keys / the pixel pager on the elevator shaft flip pages when the view has more floors or offices than fit.

## How it works

A bundle with a Host half and a Client half:

- `index.js` — Host entry; the current version only keeps the bundle shape stable for future Super-agent adapters.
- `client.js` — the browser module: subscribes to the session/workspace snapshots, folds them into an `OfficeModel` (workspace → floors → staff), then paints three fixed-pixel scenes on one canvas (responsive only in how much is visible). React owns the page chrome; the canvas owns the world.
- `cordis.patch.yml` — the bundle patch that inserts the plugin row.

No build system: `scripts/build.mjs` concatenates the owned sources in `src/` into the single-file Client module. `scripts/verify.mjs` runs the model and all scenes offline over several viewports, pages and day/night states.

## Privacy

- Only reads session metadata the host already exposes to Client plugins (titles, running state, update time, cwd, parent session, team projection, and the compact work/todo projection).
- Never reads session log files, never writes session logs, makes no network requests and carries no telemetry.
- One `localStorage` key: `dsh.pixel-office.display.v1` (day/night preference).

## Super-agent compatibility

The office models "who is working" as a generic session graph instead of hard-coding one multi-agent implementation:

- team leads (Agent Teams `lead`, and future `router`/`captain`/`boss` roles) sit in the boss office;
- team-member projections, or child sessions whose `parentId` points at the session (subagents, Super-agent workers) sit at desks in the open office;
- role normalization and staff derivation live in `src/model.js`, so a new host projection or role field only needs a small adapter there; the scenes and UI consume `OfficeModel` and never know where it came from.

## Known limitations

- The open office shows up to 6 seats; extra members appear as a “more members” chip.
- Read-only visualization: no approving permissions or sending messages from inside the room.
- Narrow windows expand the logical canvas so the complete room core remains visible instead of being cropped.
- Visual verification happens against a running DSH page; the plugin ships no preview page of its own.

## Development

```powershell
cd agent-office
node scripts/build.mjs --check   # syntax / manifest / policy checks
node scripts/verify.mjs          # offline model + scene contract verification
node scripts/build.mjs           # emit client.js (refresh the DSH window afterwards)
```

Source layout and the frozen scene contracts are documented in [docs/SPEC.md](docs/SPEC.md). The release checklist (git tag, plugin-market PR, optional npm publish) is in [docs/RELEASING.md](docs/RELEASING.md).

## Disclaimer

An independent Morrow adaptation, not a DeepSeek official product. Original work © 2026 Thunderunruly under the MIT license; see `UPSTREAM.md`.

## License

[MIT](LICENSE) © 2026 Thunderunruly
