# Project status

## Codex setup

The Week 1 Day 2 repository setup is complete. Open this checkout in Codex and trust it to load the shared permissions, `npm install` and `uv sync` rules, and Playwright MCP server. In the CLI, use `/mcp` to see `playwright` and `/skills` to see `brand` and `frontend-design`.

Follow the [course's Codex guide](../course/coding_agents/codex.md) for CLI sign-in and personal settings.

## Accountable MVP

The MVP implementation includes the five CRM sections, local profile, SQLite persistence, sample data, and the automated test suites. The dashboard and pipeline follow the [Follow-up desk mockup](mockups/follow-up-desk.html).

The [product specification](spec.md) describes the current app. The original [MVP intent](changes/mvp/intent.md) and [implementation plan](changes/mvp/plan.md) are in the MVP change folder. Future changes use a folder named for their branch, and reviews flag behavior missing from the product spec.

The agent guide and review policy reference `docs/STANDARD.md` for project standards.

The agent guide calls for the [harness improvement procedure](IMPROVE.md) at Deploy, after review fixes and before the merge.

### Setup and daily use

Run the setup command from the repo root with internet access. It installs any missing runtimes, installs project dependencies, and starts Accountable. Open [Accountable in Chrome](http://127.0.0.1:5173).

| Operating system | First setup | Later offline starts |
| --- | --- | --- |
| macOS or Linux | `sh scripts/setup.sh` | `sh scripts/setup.sh --start` |
| Windows | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/setup.ps1` | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/setup.ps1 -StartOnly` |

With Node.js 24 on your PATH, `npm run dev` also starts the installed app offline. Data lives in `.accountable-data/accountable.sqlite3`. Run `npm run seed` with the app stopped to replace that database's CRM records with sample data. Run `npm test` with Google Chrome installed to run pytest, Vitest, and Playwright against separate test databases.

### Verification

Run `npm run check` to verify formatting, lint rules, the complexity limit of 15, frontend and backend types, secrets, and tests. Run `npm run check:quick` for the same checks without Playwright. Run `npm run format` to apply Prettier and Ruff formatting.

Install [Gitleaks](https://github.com/gitleaks/gitleaks#installing) 8.19 or later on PATH for both check commands. Gitleaks scans Git history, staged changes, and working-tree files that Git tracks or would include. The Git-ignored local `.env` stays out of the scan, and staged or tracked copies are scanned.

Both check commands enforce at least 80% unit coverage in each stack. Vitest checks statements, branches, functions, and lines independently. Pytest checks combined statement and branch coverage. Playwright requires Google Chrome.

GitHub Actions runs the `check` job on every branch push. It scans Git history with Gitleaks before setting up Node.js and uv, then runs `npm run check` with the runner's Google Chrome. If the check fails and Playwright produced an HTML report, the job uploads it as an artifact.

### Git and Codex hooks

The npm install sets up Lefthook. Run `npx --no-install lefthook install` from the repo root to install it in an existing checkout. Before each commit, Lefthook formats and restages supported staged files, checks lint and types, and scans the Git index with Gitleaks. Tests are skipped.

Review and trust the project hooks in Codex under **Settings → Hooks**, or with `/hooks` in the CLI. At the end of a turn the Stop hook runs `npm run check:quick`. On failure it gives Codex the diagnostics and one continuation to fix them. The next Stop allows the turn to finish.

The PreToolUse hook blocks patches targeting `.env` and direct references to it in matched shell and filesystem tool calls. Keep the project's Codex permission profile enabled for filesystem enforcement. Tool hooks see the submitted arguments, so dynamically computed paths and tool paths outside hook coverage rely on the sandbox.

The review fixes validate browser write origins, reject stale deal edits, and allow retrying a failed refresh after a successful save. The regression tests cover those cases and verify that the deal constraints test reaches the API.

Playwright compared the live dashboard and pipeline with Follow-up desk at 1536 × 900. The dashboard charts now align with the reference, and the activity feed scrolls within its panel. Deal lists scroll within the pipeline lanes so their add actions stay visible. A Playwright drag check verified targeting an earlier position in a scrolled lane with the save intercepted. The [dashboard](screenshots/dashboard.png) and [pipeline](screenshots/pipeline.png) captures had no browser console errors.

Clean-machine setup and offline startup in Chrome on macOS, Linux, and Windows and the observed first-session workflow for a non-technical user are pending.

## Dark mode

The [dark mode intent](changes/dark-mode/intent.md), [implementation plan](changes/dark-mode/plan.md), and [product specification](spec.md#appearance) describe the sidebar toggle and the saved browser preference. Chrome verification covered reloads, a browser restart with the same profile, all five sections, record details, chart labels and a tooltip, and a dialog with an error message. The sampled dark mode text exceeded 4.5:1 contrast.

The 1536 × 900 light captures matched the baseline outside the toggle. Screenshots are available for the Dashboard in [light](changes/dark-mode/dashboard-light.png) and [dark](changes/dark-mode/dashboard-dark.png), and for the Pipeline in [light](changes/dark-mode/pipeline-light.png) and [dark](changes/dark-mode/pipeline-dark.png).

Review fixes keep the sidebar controls reachable in short desktop windows and apply the saved theme before the first paint. Playwright covers both cases. The Deploy harness pass also added a check that the Pipeline's Add deal action stays fully visible when a lane's cards overflow.

`npm run check` passed, including 9 backend unit tests, 19 frontend unit tests, and 11 Playwright tests. The history, index, and working-tree secret scans passed. The `.gitleaksignore` entry covers the single intentional fake-key finding in commit `b1d20a45` on the `make-it-fail` branch.
