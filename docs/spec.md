# Accountable MVP specification

## Concerns

- **Setup on a clean computer.** `npm run dev` requires Node.js, so first-time setup needs an entry point that uses tools already present on the operating system. The setup command may differ by platform. During implementation, verify runtime installation, permissions, and PATH handling on clean macOS, Linux, and Windows environments. First-time setup requires internet access to obtain the runtimes and dependencies.
- **Node.js version.** The bootstrap pins Node.js 24.14.0 and accepts an installed Node.js 24.x runtime. Verify startup and tests on the supported operating systems.
- **Permanent deletion and reset.** Company deletion can remove several records and their history. The delete dialog must show the current impact before confirmation. The reset command must be documented as replacing the local CRM data with sample data.
- **Offline branding and contrast.** Bundle the brand fonts locally and verify that the interface and charts load without internet access. Check contrast for small text, controls, and chart labels, especially where the bright brand colors are used.

## Product scope

Accountable is a local, single-user sales CRM for a salesperson at a small business. A non-technical user should finish their first session in Chrome having reviewed pending follow-ups, logged a call, and moved a deal forward. New installations open on a populated dashboard.

The five sections are Dashboard, Organizations, Contacts, Deals, and Pipeline. One editable local profile owns all organizations. The MVP excludes sign-in, user accounts, shared access, audit by user, remote access, dark mode, a mobile layout, AI, email/calendar/phone integrations, additional currencies, reports beyond the dashboard, tags, custom fields, editable stages, and import/export.

Sources for the requirements and implementation constraints are the [MVP intent](intent.md), [tech stack](TECH_STACK.md), and [Accountable brand skill](../.agents/skills/brand/SKILL.md).

## Interface design

**Selected design — Follow-up desk.** Use this mockup as the visual reference for the dashboard and pipeline. The user selected this concept, which gives pending follow-ups the largest panel and puts recent activity immediately beside it. That arrangement puts the first-session workflow within easy reach. [Interactive mockup](mockups/follow-up-desk.html) · [Playwright screenshot](mockups/follow-up-desk.png)

Use a persistent left navigation rail with the five sections in the order above. Put the local profile entry at the bottom of the rail and open it in a small form. At laptop widths, keep the page heading and primary action in view. Give the pipeline its own horizontal scroll area so columns and drop targets keep a usable width.

Use a light `#F0F4F5` canvas, rounded white panels and cards, and Midnight `#073B4C` ink. Use Instrument Sans for headings and body, Instrument Serif sparingly for accent text, and JetBrains Mono for numbers and identifiers. Use Sea Green `#06D6A0` for primary actions, Marigold `#FFC145` for secondary emphasis, and Coral `#F78C6B` for tertiary emphasis, all with Midnight text. For adjacent chart series, follow that sequence and add Cerulean `#118AB2` fourth and Raspberry `#EF476F` fifth. Use Cerulean for information and Raspberry for alerts. Use contrast-checked tones for small text and for white text on colored fills. Avoid outlined panels, one-sided panel borders, top-of-page rules, and heavy gradients.

Write in plain business English with short action labels. Show currency with every amount, such as **US$12,500**. Pair color with text or another visible cue for status and lateness. Forms and dialogs have labeled fields, visible focus, and keyboard navigation. Provide a keyboard-accessible way to move and reorder pipeline cards, and show chart values in an accessible text or table view.

### Dashboard

- On the desktop layout, place open pipeline value and expected revenue side by side at the upper left, with **Recent activity** directly below them. Place the wider **Follow-ups** panel to their right, spanning the height of both panels. Put **View pipeline** and **Log a call** in the page header and make **Log a call** the primary action.
- Show the pending count in **Follow-ups**. Split unfinished items into Overdue and Upcoming, with the earliest dates first in each group. Upcoming includes items due today. Each row shows the task, related contact or deal, due date, and a mark-done control, and links to the related record. Show recent logged activity and deal-stage changes newest first, with links to their records.
- Put three analytics panels beneath the work area, from left to right: **Won revenue** as a line chart, **Deals won** as a bar chart, and **Open funnel** as horizontal bars with each stage and total labeled. Both monthly charts show the current month and the preceding five calendar months in order, including months with zero results. Give empty sections a short message and show zero values where there is no data.

### Organizations, Contacts, and Deals

- Each section has a searchable table, sortable data columns, an add action, and per-row Edit and Delete actions. Search matches visible identifying fields such as the record name, associated organization, and contact email. Sort numbers and dates by their underlying values. Use linked lists on detail pages for related records.
- Organization rows show name, industry, and website. The detail page shows its notes, contacts, and deals.
- Contact rows show name, organization, status, email, phone, and job title. Filter by Lead, Qualified, or Customer, with an All statuses option. The detail page links to the organization and shows the contact’s timeline.
- Deal rows show name, organization, stage, value, probability, and expected close date. Mark a late open deal with a visible **Late** label in the table and on its pipeline card. The detail page links to the organization and optional main contact and shows close dates and the deal timeline.
- Reuse forms for create and edit. In the deal form, offer main contacts belonging to the selected organization. If the organization changes, clear the proposed contact selection when it no longer matches. Keep entered values visible when validation fails. Show loading, empty, and save-error states with a clear way to continue.
- Before deletion, show the selected record, the affected linked records and history, and any links that will be cleared. Cancel keeps the data as it was. Confirm applies the deletion as one operation. Keep the dialog open on failure and refresh the impact if the affected records changed while it was open.

### Pipeline

- Use the Follow-up desk’s compact six-column board in this order: New, Qualified, Proposal, Negotiation, Won, and Lost. On each neutral lane, use a white header with a colored stage dot, deal count, value, and expected value. Stack white deal cards underneath with the deal name, organization, value, expected close date, and any Late label. Open the deal from its card and place the per-stage **Add deal** action at the bottom of each lane.
- Drop before, between, or after cards, including into an empty column. Persist both the selected stage and exact position. A same-column move changes position only. Cross-column moves update the probability and stage history. Any stage edit made through the deal form uses the same transition rules and appends the deal to the destination column. A deal added from a column starts at that stage and is appended there.
- Put the primary **Add deal** action in the page header. Use a summary strip above the board for the open deal count, open value, and expected revenue across the four open stages. Label Won and Lost separately from the open totals. Recalculate the visible totals immediately on a card move, reconcile with the saved result, and restore the previous order and totals with an error message if the save fails.

### Timelines and activities

- From a contact or deal, log a Note, Call, or Email. Capture a description and when it happened, defaulting to now, with an optional follow-up date. Show activities and deal stage changes in newest-first order. Provide Edit and Delete on logged activities. Stage changes are generated by the app and appear on the deal timeline and in dashboard recent activity.
- A dated follow-up starts open and can be marked done on the dashboard or from its activity. Marking done removes it from pending follow-ups while retaining the activity in the timeline. Editing its date updates the dashboard. Deleting the activity also removes its follow-up.

## Data and business rules

| Entity | Fields and relationships |
| --- | --- |
| Local profile | One persistent row with an editable display name. Owns every organization. |
| Organization | ID, profile ID, name, website, industry, notes. One organization can have many contacts and deals. |
| Contact | ID, organization ID, name, email, phone, job title, status. Status is Lead, Qualified, or Customer. |
| Deal | ID, organization ID, optional main contact ID, name, stage, USD value, close probability, expected close date, actual close date, and position within its stage. |
| Activity | ID, exactly one contact or deal, type, description, occurred-at timestamp, optional follow-up date, and completion state. |
| Stage change | ID, deal ID, previous stage, new stage, and timestamp. Generated history linked to its deal. |

- Require organization, contact, and deal names, a contact status, and a deal stage, nonnegative USD value, probability from 0 to 100 percent, and expected close date. Require activity type, description, and occurrence time. Store monetary values in integer cents. Enforce required relationships and same-organization main contact on the backend, including edits that would otherwise leave an invalid link. Reject a contact reassignment while it is a main contact for a deal in its former organization.
- Delete an organization with its contacts, deals, and their history. Delete a contact with its own activities and clear its main-contact link on deals, preserving those deals and their history. Delete a deal with its activities and stage changes.
- Set deal probability to the selected stage default at creation unless the form supplies an override. The proposed defaults are New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100%, and Lost 0%. Preserve a manual override until the next stage change, which applies the destination default. On a stage edit, save the new default before allowing a subsequent override.
- Entering Won or Lost sets actual close date to the current local calendar date, including when a deal is created in a closed stage. Reopening clears actual close date. A later close records a new date. Creation creates no stage-change event. Every move between different stages creates one event, with a description such as “Moved from Proposal to Negotiation”.
- A deal is late when it is open and its expected close date is earlier than the current local date. An unfinished follow-up is overdue when its date is earlier than today. Use the same local calendar for these comparisons and monthly revenue buckets.
- Open pipeline value is the sum of open deal values. Expected revenue is the sum of each deal’s value multiplied by its probability divided by 100. Round the displayed result to cents after summing. The dashboard funnel sums current deal values by open stage. Monthly performance counts deals currently Won and sums their full values in their actual close month. Closed deals leave the open aggregates. Reopened deals leave the closed aggregates.

## Application design

- React and TypeScript in `frontend/`, built with Vite. Use established libraries for searchable, sortable tables, accessible charts, and sortable drag and drop. Package fonts and other runtime assets with the app.
- FastAPI on Python 3.12 with uv, serving a JSON API to the frontend. Expose read and update operations for the local profile, CRUD for organizations, contacts, deals and activities, a completion action for follow-ups, and reads for timelines, deletion impact, and dashboard data. Use a single deal-move operation for drop and keyboard reorder, with the destination stage and target position. Return the committed board order and totals after a move.
- Use a local SQLite file with SQLAlchemy Core and enforced foreign keys. Keep the backend authoritative for validation, dates, and calculations. Commit stage, probability, position, actual close date, and history together. Make cascades and seed reset transactional. Reload saved data from the backend after refresh or restart. Bind development services to loopback for local access.
- Use an npm workspace rooted at the repo with `frontend/` as a workspace. Keep `pyproject.toml` and `uv.lock` at the root. Document one setup command per supported OS that installs Node.js, Python, uv, and app dependencies, then runs the app. Document `npm run dev` for subsequent offline starts, `npm run seed` for resetting local data, and `npm test` for verification.
- A new database is seeded automatically. Generate plausible organizations across industries, every contact status and deal stage, won and lost deals across prior months, upcoming and late deals, logged activities, and soon-due and overdue follow-ups. Anchor sample dates to setup or reset so the intended states are visible. Subsequent starts preserve existing data.

## Acceptance and verification

| Area | Evidence required |
| --- | --- |
| Setup and persistence | On clean macOS, Linux, and Windows, run the documented setup command and see sample data throughout the app in Chrome. Disconnect from the internet, restart, and repeat the main workflow. Check edits after refresh and restart, then verify the reset command restores sample data. |
| Records and profile | Add, search, sort, edit and delete organizations, contacts, and deals. Filter each contact status. Follow related-record links and edit the local profile. Verify required organizations, optional main contact and rejection of a contact from another organization. |
| Deletion | Cancel a deletion without changing data. Verify previews and confirm each deletion type, checking cascaded history and preserved deal history after deleting a contact. |
| Pipeline | Create from a column. Move between stages and move cards before, between, and after other cards and into an empty column. Verify persisted positions, stage probability in Deals, ordering-only moves, immediate totals, and Late labels on cards and in the table. |
| Activities and follow-ups | Add, edit and delete an activity on a contact and on a deal. Check newest-first order, generated changes in both feeds, follow-up date changes, upcoming and overdue states, and completion. |
| Dashboard | Verify the line chart, bar chart and funnel against known data. Check open-stage sums, probability-weighted revenue, actual close dates for Won and Lost, and the correct month for won counts and revenue. |
| First session and visual review | Observe a non-technical user review pending follow-ups, log a call, and move a deal forward in their first session. Compare the dashboard and pipeline in Chrome against the selected Follow-up desk screenshot. Review all screens for brand fidelity, legibility, and a clear path through the workflow. |
| Test runs | Run `npm test` using Vitest, pytest, and Playwright Test with installed Google Chrome and an isolated test database. Playwright starts its own app processes. Complete the manual end-to-end pass in Chrome on each supported OS across all five sections and their actions with no browser console errors. |
