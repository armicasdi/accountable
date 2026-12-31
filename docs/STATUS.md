# Project status

## Codex setup

The Week 1 Day 2 repository setup is complete. Open this checkout in Codex and trust it to load the shared permissions, `npm install` and `uv sync` rules, and Playwright MCP server. In the CLI, use `/mcp` to see `playwright` and `/skills` to see `brand` and `frontend-design`.

Follow the [course's Codex guide](../course/coding_agents/codex.md) for CLI sign-in and personal settings.

## Accountable MVP

The MVP implementation includes the five CRM sections, local profile, SQLite persistence, sample data, and the automated test suites. The dashboard and pipeline follow the [Follow-up desk mockup](mockups/follow-up-desk.html). See the [intent](intent.md), [specification](spec.md), and [implementation plan](plan.md).

### Setup and daily use

Run the setup command from the repo root with internet access. It installs any missing runtimes, installs project dependencies, and starts Accountable. Open [Accountable in Chrome](http://127.0.0.1:5173).

| Operating system | First setup | Later offline starts |
| --- | --- | --- |
| macOS or Linux | `sh scripts/setup.sh` | `sh scripts/setup.sh --start` |
| Windows | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/setup.ps1` | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/setup.ps1 -StartOnly` |

With Node.js 24 on your PATH, `npm run dev` also starts the installed app offline. Data lives in `.accountable-data/accountable.sqlite3`. Run `npm run seed` with the app stopped to replace that database's CRM records with sample data. Run `npm test` with Google Chrome installed to run pytest, Vitest, and Playwright against separate test databases.

### Verification

Python source compilation, Node launcher syntax, and standalone checks for pipeline moves and USD formatting passed. Dependencies and both lockfiles are now present, and the app was started from the user's terminal. TypeScript checking passed, and all seven Vitest tests passed with `node node_modules/vitest/vitest.mjs run --root frontend --configLoader runner`.

`npm test` attempts pytest, Vitest, and Playwright in sequence and exits nonzero if any suite fails. The sandboxed run could not start the Python interpreter used by pytest and the Playwright test server. Its default Vitest config loader also hit a filesystem access error.

Playwright compared the live dashboard and pipeline with Follow-up desk at 1536 × 900. The dashboard charts now align with the reference, and the activity feed scrolls within its panel. Deal lists scroll within the pipeline lanes so their add actions stay visible. A Playwright drag check verified targeting an earlier position in a scrolled lane with the save intercepted. The [dashboard](screenshots/dashboard.png) and [pipeline](screenshots/pipeline.png) captures had no browser console errors.

Clean-machine setup and offline startup in Chrome on macOS, Linux, and Windows and the observed first-session workflow for a non-technical user are pending.
