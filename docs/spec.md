# Accountable product specification

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes, and people's heads. The salesperson needs one place to see which companies the business deals with, who its contacts are, what's in the sales pipeline, what happened last with a customer, and what needs doing next.

## Product scope

Accountable is a sales CRM for one person on their own computer. It opens in a desktop browser without sign-in. One editable local profile owns all organizations. The left navigation links to Dashboard, Organizations, Contacts, Deals, and Pipeline, with the profile editor at the bottom. All deal amounts are in US dollars. The app bundles its Instrument Sans, Instrument Serif, and JetBrains Mono fonts locally.

## Appearance

Light mode is the default. A toggle in the left sidebar near the profile editor switches between light and dark mode on every page, including record detail pages. The app saves the choice in the current browser and restores it after reloads and browser restarts. If browser storage is blocked, the app opens in light mode and the toggle still works until the page is reloaded or closed. The device's appearance setting has no effect on the app's mode.

The toggle is the only visual change to the existing light design. Dark mode uses a deep blue page background (`#04232E`), black panels and cards, and Sea Mist (`#CDD8DB`) as the main text color. Charts, dialogs, and messages follow the selected mode. Dark mode text meets WCAG 2.2 AA contrast requirements, including chart labels and messages. Both modes use a shared set of color tokens.

## Dashboard

- The Dashboard is the landing page. It shows the local date, open pipeline value and expected revenue, recent activity, and a larger follow-up panel. **View pipeline** opens the board. **Log a call** opens a form for recording a call against a contact or deal.
- **Follow-ups** shows the pending count and lists incomplete dated activities under Overdue or Upcoming, earliest due first within each group. Upcoming includes items due today. Each item shows the task, related record, due date, and a control to mark it done.
- **Recent activity** shows the eight latest entries across logged activities and deal stage changes, newest first, with links to the related records.
- **Won revenue** uses an area chart and **Deals won** uses a bar chart. Both show the current month and the preceding five calendar months in order, including zero months. Each chart provides a table of monthly values. The **Open funnel** shows a horizontal bar and labeled total for each open stage.
- Won revenue and won counts include deals currently in Won, grouped by actual close month. Revenue is the full deal value. The open funnel sums current deal values by open stage. Reopening a won deal removes it from the won figures and returns it to the open figures.

## Organizations, contacts, and deals

Each section has a searchable table, initially sorted by name, with sortable data columns and an add action. Rows provide Edit and Delete actions, and the record name opens a detail page with its own Edit and Delete actions. Forms retain entered values on validation errors. If the record saves but the workspace fails to refresh, the app offers to reload the view without submitting the edit again.

| Record | Fields and relationships |
| --- | --- |
| Organization | Required name, optional industry, website, and notes. Each belongs to the local profile. The detail page shows its fields and links to its contacts and deals. |
| Contact | Required name, organization, and status. Email, phone, and job title are optional. The table filters by Lead, Qualified, or Customer, or shows all statuses. The detail page links to the organization and shows the contact's activity timeline. |
| Deal | Required name, organization, stage, USD value, and expected close date. Each deal has a close probability and a saved position in its stage. The optional main contact must belong to the same organization. The detail page links to the organization and main contact and shows both close dates and the deal timeline. |

The deal form offers contacts from the selected organization and clears the main contact if the organization changes and the selection is no longer valid. The app rejects moving a contact to another organization while the contact is listed as the main contact on a deal. A deal edit based on outdated deal details is rejected and asks the user to reload before editing again.

Before deletion, a confirmation dialog lists the affected records and history, plus any main-contact links that will be cleared. Cancel keeps the data as it was. If the preview is stale at confirmation, the app refreshes it for review. The delete and its effects are saved together.

- Deleting an organization removes its contacts and deals, their activities, and the deals' stage history.
- Deleting a contact removes its own activities and clears its main-contact links on deals. Those deals and their history remain.
- Deleting a deal removes its activities and stage history.
- Deleting an activity removes its follow-up along with it.

## Pipeline

The Pipeline board has six columns in order. New, Qualified, Proposal, and Negotiation are open stages. Won and Lost are closed stages. The board scrolls horizontally, and each lane's cards scroll within the lane. Each lane header shows deal count, value, and expected value. The summary strip shows those figures for the open stages together.

Cards link to deal details and show the name, organization, value, and expected close date. An open deal is **Late** when its expected close date is before today. The label appears on its card, in the Deals table, and on the deal detail page.

- The board header's **Add deal** defaults to New. Each column's **Add deal** defaults to that column's stage. A new deal is appended to its selected stage.
- Drag a card before another card, to the end of a column, or into an empty column. The keyboard-accessible **Move** dialog offers the same choice of stage and position. The app saves the order across refreshes and restarts. A same-stage move changes only position. Changing the stage in the deal editor appends the deal to the destination column.
- During a card move, the board updates its order and totals immediately, then uses the saved result from the server. If the save fails, the board restores its prior state and shows an error.
- The stage defaults for close probability are New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100%, and Lost 0%. Probability is a whole percentage from 0 to 100. A user can override it at creation or while editing a deal within its current stage. A stage change applies the new stage's default.
- Creating or moving a deal into Won or Lost sets the actual close date to the current local date. Reopening clears it. Moving between two different stages records a timestamped history entry, such as “Moved from Proposal to Negotiation”. Initial creation and same-stage reordering create no stage history.
- Deal value is stored as nonnegative integer cents, up to US$9,999,999,999.99 per deal. Expected revenue is the sum of each deal's value multiplied by its close probability, rounded to the nearest cent after summing. The board summary and Dashboard open metrics use only open deals. Each lane's totals use the deals in that lane.

## Activities and follow-ups

A contact or deal can have its own Note, Call, and Email activities. Each activity belongs to exactly one record and has a description, an occurrence time that defaults to now, and an optional follow-up date. Timelines show activities newest first. Deal timelines also include generated stage changes. Logged activities can be edited or deleted from the timeline.

A dated follow-up starts open. The user can mark it done from the Dashboard or its timeline. It then leaves the pending list and the timeline retains the activity and shows it as done. Editing the activity while keeping the same follow-up date preserves its completion state. Changing the date opens a follow-up for the new date, and clearing the date removes the follow-up. Follow-up due dates, deal lateness, actual close dates, and reporting months use the application's local calendar.

## Local operation and data

- The browser uses a local JSON API. The app binds to loopback, accepts local hostnames, and requires the app's write header. Browser writes with a supplied origin must match the request's origin. The API validates record relationships and saves changes to SQLite. Saved records and board order survive browser refreshes and app restarts.
- A new database is populated with sample organizations across industries, contacts in every status, deals at every stage, and activity history. Dates are relative to initialization or reset, so the data includes earlier wins and losses, upcoming and late deals, and upcoming and overdue follow-ups.
- First setup installs the runtimes and dependencies with internet access. Once installed, `npm run dev` starts the app offline. With the app stopped, `npm run seed` replaces local data, including the profile, with sample data. See [setup and verification](STATUS.md#setup-and-daily-use) and the [technology stack](TECH_STACK.md).
