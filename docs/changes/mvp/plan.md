# Accountable MVP implementation plan

## Files that change

These are the original planned implementation paths. See the [MVP intent](intent.md), [current product specification](../../spec.md), [tech stack](../../TECH_STACK.md), and [Follow-up desk](../../mockups/follow-up-desk.html).

| Path | Planned work |
| --- | --- |
| `package.json`, `package-lock.json`, `pyproject.toml`, `uv.lock` | Define the npm workspace and Python 3.12 project, lock dependencies, and expose `npm run dev`, `npm test`, and `npm run seed`. |
| `scripts/` | Add bootstrap entry points for macOS/Linux and Windows, and portable launch, test, and seed runners where needed. |
| `backend/` | Add the FastAPI entry point, request and response schemas, SQLAlchemy Core schema and transactions, CRM routes, shared stage and reporting rules, and sample data initialization and reset. |
| `backend/tests/` | Add pytest coverage with temporary SQLite databases and a controlled clock. |
| `frontend/` | Add the React and Vite workspace, JSON API client, navigation and profile form, three record lists and detail views, timelines, pipeline board, and dashboard. Add brand styles and locally bundled fonts with license notices. Use established table, chart, and sortable drag-and-drop libraries. |
| `frontend/src/` test files and Vitest configuration | Test the UI behaviors and data formatting alongside the components that own them. |
| `e2e/` | Add Playwright Test configuration, browser tests, and an isolated app launcher that uses installed Google Chrome and disposable SQLite data. |
| `.gitignore`, `docs/STATUS.md` | Keep runtime databases and test output out of source control. Document setup, offline startup, test and reset steps, and the verification completed on each operating system. |

## Order of work

### Phase 1 — Toolchain and local startup

- Resolve the Node.js version pin within the range in the stack document, then establish the root npm workspace, React/Vite frontend, and Python 3.12/uv FastAPI backend. Launch both on loopback with `npm run dev`. Confirm that the frontend can reach the backend through its local JSON API.
- Validate the installer approach early on clean macOS, Linux, and Windows environments. Each OS gets one documented command that can start with the operating system's own shell, installs missing runtimes and locked dependencies, then launches the app. A later invocation of `npm run dev` uses installed dependencies offline.
- Establish the unified test runner, including process cleanup and a temporary database path for the browser suite. Add the branded navigation shell and identify the libraries and font assets needed by later phases.

### Phase 2 — Data model and sample data

- Define the local profile, organizations, contacts, deals, activities, and stage history in SQLite. Enable foreign keys for every connection. Store USD in integer cents, keep calendar dates separate from event timestamps, and centralize the current local date for lateness, follow-ups, close dates, and reports.
- Implement database initialization and a transactional reset. On first startup, create the single profile and populate multiple industries, every contact status and deal stage, open and late deals, closed deals across past months, and recent activities with overdue and upcoming follow-ups. Anchor sample dates to seed time. Reopening an existing database preserves edits.
- Add unit tests for schema constraints, seed coverage, persistence, reset, and the test database boundary. Verify that restarting the backend opens the same application database.

### Phase 3 — Records, profile, and activities

- Implement profile editing and organization, contact, and deal CRUD through the JSON API. Enforce required organization links and restrict the optional main contact to the deal's organization. For edits, enforce the same constraints on existing links.
- Implement deletion impact previews and compare the preview with the current affected records at confirmation. Apply removals and cleared links together. Organization deletion cascades to its records and history, contact deletion clears the main-contact link while retaining deals and their history, and deal deletion removes its own history.
- Build the searchable, sortable lists, contact status filter, related-record links, reusable create/edit forms, and deletion dialogs. Add loading, empty, and error states. Display deal lateness in the Deals table.
- Build the contact and deal timelines, activity create/edit/delete actions, and follow-up completion. Test these flows against the real API and verify that changes survive refresh before building the dashboard.

### Phase 4 — Stage transitions and pipeline

- Implement one backend operation for stage and position changes and reuse its transition rules from deal editing. Store the destination stage, probability, exact order, actual close date, and generated history in one transaction. Same-column reordering changes only position. Apply the default probability on stage change and keep manual overrides until the next transition. Set the actual close date on entry into Won or Lost and clear it on reopening.
- Build the selected six-column board with a summary strip, labeled lane totals, Late indicators, and add actions for each stage. Support drops before, between, and after cards and into empty columns. Provide keyboard stage and position controls. Show totals immediately after a move, reconcile with the API response, and restore the previous board with an error message if the save fails.
- Connect stage history to the deal timeline and verify cross-column moves, same-column sorting, and stage changes made from the deal form before adding reporting.

### Phase 5 — Dashboard and release verification

- Build dashboard queries over the saved deals and activities. Return open value and weighted revenue, value by open stage, six local-calendar months of Won counts and full revenue by actual close date, and the pending follow-ups and recent activity. Keep date and value rules consistent with the pipeline.
- Implement Follow-up desk with the metrics and recent activity on the left and a larger follow-up panel on the right, with the three charts below. Wire **Log a call**, **View pipeline**, related-record links, and follow-up completion. Offer an accessible table or text view for monthly chart data.
- Run all automated tests and the manual Chrome acceptance pass. Compare the dashboard and pipeline to the chosen screenshot. Finish the setup and reset documentation in `docs/STATUS.md` and record results by OS.

## Risks

| Risk | Mitigation |
| --- | --- |
| First-time setup requires native tools and may hit package installation permissions, PATH refresh, or shell differences. | Prove setup in Phase 1. Pin a Node.js release before locking dependencies. Detect existing supported tools, report installer failures clearly, and verify launch from the same command after installation on each OS. |
| Cascading deletes, an outdated preview, or a seed reset could remove unexpected records. | Check the impact again at confirmation, commit deletions and reset transactionally, and document that reset replaces local CRM data. Use a disposable database for every automated reset and destructive test. |
| Failed or overlapping board saves can leave the card order, stage history, or financial totals inconsistent. | Use a shared transactional move operation, serialize in-flight board writes, and reconcile with the committed order and totals. Exercise invalid moves and failed saves. |
| Date and rounding differences can put a deal in the wrong month or show conflicting totals. | Share backend calculations and the local calendar boundary. Test today, month rollover, closing and reopening, and rounding only after summing weighted values. |
| Mockup fonts fall back locally, and dense stage columns or color-only cues can hide important information. | Bundle the three brand font families and verify them offline. Check legibility, contrast, keyboard focus, chart data access, and board scrolling in Chrome at laptop sizes. |

## Proof

Run all automated checks through `npm test`. The browser suite starts and stops its own frontend and backend processes and uses a separate database. Use controlled dates and known records for assertions.

**Backend unit and database tests · pytest**

- Verify profile ownership, required fields and organization links, allowed statuses and stage values, valid probabilities and amounts, and optional same-organization main contact. Reject updates and reassignments that would invalidate existing links.
- Verify deletion impact, stale-preview rejection, the organization/contact/deal cascade differences, preserved deal history after deleting its main contact, and rollback on failure.
- Verify stage defaults and override behavior, creation in a closed stage, moves into Won and Lost, reopening and closing again, exact persisted ordering, one generated event for a stage change, and no generated event for a same-stage reorder or initial creation.
- Verify activity ownership, editing and deletion, newest-first timeline order, follow-ups due today versus overdue, and completion retaining timeline history. Verify dashboard recent activity includes both logged activity and generated stage changes.
- Verify funnel and pipeline totals, weighted rounding, six ordered months including zero months, actual close month bucketing, closed deals leaving open totals, and reopening removing a deal from won totals. Verify Late only applies to open deals past their expected close date.
- Verify first-run seeding, persistence across connections and app startup, and reset restoring representative sample data while replacing edits only in the target database.

**Frontend unit tests · Vitest**

- Verify search and sorting use the relevant name, email, numeric, and date fields, and the contact status filter composes with search.
- Verify the deal form filters eligible main contacts and clears an invalid selection when the organization changes. Verify field errors preserve typed values and deletion dialogs show removals and cleared links.
- Verify insertion before, between, and after cards, empty-lane moves, optimistic lane and board totals, rollback on failure, and a visible Late label when applicable.
- Verify follow-up groups, due-today and completed states, visible date and USD formats, and chart values available as text or table rows.

**End-to-end tests · Playwright Test in Chrome**

1. Start with a new test database and reach all five sections. Review pending follow-ups, log a call, move a deal forward, and verify the timeline and dashboard reflect the changes.
2. Create, search, sort, edit and delete organizations, contacts and deals through their tables. Filter the contact statuses, navigate related-record links, and edit the local profile. Verify required organization and allowed main-contact selections.
3. Cancel a delete and verify records are preserved. Confirm each deletion type on independent fixtures, checking preview contents and which links and history remain.
4. Create a deal in a specific lane. Drag before, between, and after cards, reorder within a lane, and drop into an empty lane. Move a card through the keyboard controls. Verify order after refresh, probability in Deals, updated totals, and Late labels on the board and in Deals.
5. Add, edit and delete an activity on a contact and on a deal. Verify follow-up dates and completion on the dashboard, newest-first timelines, and generated stage entries in both feeds.
6. Move deals to Won and Lost from known fixtures. Verify close dates, removal from the open funnel, and the won charts' count and revenue in the actual close month. Verify a reopened deal returns to the open totals.
7. Refresh and restart against the same test database to verify edits and ordering survive. Reset that database and verify sample data returns. Fail the main workflows if the browser reports page or console errors.

**Manual acceptance · Chrome on macOS, Linux, and Windows**

- On each clean OS, run the documented one-command setup and verify sample data across all five sections. Disconnect from the internet, start the app again, and verify the main workflow, charts, and local font loading. Run the reset command on disposable data and check the restored sample state.
- Exercise the workflows described in the [product specification](../../spec.md), check the Chrome console for errors, and visually review every screen. Compare the dashboard and pipeline against the [selected screenshot](../../mockups/follow-up-desk.png).
- Observe a non-technical user's first session in Chrome. Success means they review pending follow-ups, log a call, and move a deal forward on the pipeline.
