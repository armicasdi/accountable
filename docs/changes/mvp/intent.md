# Intent: the Accountable MVP

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## Proposed outcome

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. This first version, the MVP, is a complete sales CRM for one person, running on their own computer. Think of it as a private Salesforce that does the everyday CRM essentials really well. It should feel sharp, modern and professional, and be a pleasure to use.

### Five sections

- **Dashboard**, the landing page: how sales are going at a glance. Deals won and revenue won month by month, grouped by actual close date, the open pipeline and its expected revenue (each deal's value times its probability of close), a sales funnel showing the current total deal value in each open stage, recent activity, and the follow-ups that are coming up or overdue. It should be visually stunning, with at least a line chart, a bar chart and a visual of the pipeline. Which figures each one shows, and how, is the designer's call.
- **Organizations**: the companies we do business with. Open one to see its contacts and deals.
- **Contacts**: the people we deal with, including leads and customers, with a filter by status. Open one to see their organization and a timeline of everything that has happened with them.
- **Deals**: the potential sales, with each one's stage, value and close date. Open one to see its details and its timeline. A deal still open after its expected close date stands out, in the table and on its pipeline card.
- **Pipeline**: the deals as cards on a board, one column per stage. Drag a card to another column to change the deal's stage, or within a column to change its place; a card can be dropped anywhere in a column, and it stays where it was dropped. A new deal can be added straight into a column, at that stage. The board shows the total value and expected revenue of the deals still open, each column shows its own, and the figures change as soon as a card moves.

Every table has a search box, columns you can sort by clicking their headings, a way to add a new record, and edit and delete on each row. That's how we add a new deal, a new lead or a new customer. Before deleting, show which linked records and history will be removed and which links will be cleared, then ask for confirmation. Deleting an organization also deletes its contacts, deals and their history. Deleting a contact removes its own activity history and clears its link as the main contact on any deal. Those deals and their histories remain. Deleting a deal removes its own activity and stage-change history.

From any contact or deal you can log an activity (a note, call or email) and give it a follow-up date. A follow-up shows on the dashboard as a task until it's marked done. Activities can be edited and deleted too. When a deal moves to another stage, including Won or Lost, an entry such as "Moved from Proposal to Negotiation" appears in its timeline and in the dashboard's recent activity by itself.

### Four kinds of record

- **Organization**: a company we do business with. Name, website, industry and notes. Every organization belongs to the single local user profile. An organization has many contacts and many deals.
- **Contact**: a person we deal with. Name, email, phone, job title, a required organization, and a status (lead, qualified or customer). A lead is a contact with the lead status, so there's no separate list of leads.
- **Deal**: a potential sale. Name, a required organization, an optional main contact from that same organization, stage (New, Qualified, Proposal, Negotiation, Won or Lost), value in US dollars, probability of close and expected close date. When a deal moves to Won or Lost, record the date of the move as its actual close date. Each stage has a usual probability of close, and a deal takes its new stage's probability when it moves. A probability set by hand is kept until the stage changes.
- **Activity**: something that happened, or needs to happen, with a contact or deal. Type (note, call or email), the contact or deal it relates to, a description and when it happened, and optionally a follow-up date and whether it's done.

### Sample data

Accountable comes with realistic sample data, so every screen looks alive the first time it starts: organizations across several industries, contacts at every status, deals at every stage (including deals won and lost over the past months, deals expected to close in the months ahead and a few running late), and activities with some follow-ups due soon and some overdue.

### Look and feel

The look follows Accountable's brand guidelines, which take priority over any general design guidance. The MVP is light mode, designed for a laptop or desktop screen.

## Affected users and systems

- A salesperson at a small business uses Accountable on their own computer every day. In their first session, they should be able to review pending follow-ups, log a call and move a deal forward. The salesperson can edit the single local profile that owns all organizations. No sign-in is required. The rest of the sales team joins later.
- No other systems are involved yet.

## Constraints

- The technology in `docs/TECH_STACK.md`.
- On a new Mac, Linux or Windows computer, one documented command installs Node.js, Python, uv and all project dependencies, then starts Accountable locally. After setup, one documented command starts the app, and the app can be used without an internet connection.
- Every change is kept: it's still there after a browser refresh, and every time the app starts it shows every change made before.
- One documented command resets the data to the sample data, to start again from scratch.
- Not in the MVP: sign-in, user accounts or several users; a dark mode or a layout for phones; AI features; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data.

## Success criteria

1. On a new Mac, Linux or Windows computer, a non-technical user can run the documented setup command, which installs the required tools and project dependencies and starts Accountable. They can open the dashboard in Chrome and see sample data on every screen. On a subsequent start, they can use the app offline.
2. Organizations, contacts (leads, qualified contacts and customers) and deals can each be added, found by searching, sorted, edited and deleted from their tables, and every change is still there after a refresh and after a restart. The deletion prompt explains the impact before confirmation. Deleting an organization removes its contacts, deals and their history. Deleting a contact clears the main-contact link on deals and removes the contact's history while preserving those deals and their histories. Deleting a deal removes its history. The reset command brings back the sample data.
3. Contacts can be filtered by status, and each record's page shows the records it's linked to. The single local profile can be edited. Every organization belongs to that profile. A contact or deal requires an organization, a deal can be saved without a main contact, and selecting a main contact from a different organization is rejected.
4. Dragging a deal to another column on the pipeline changes its stage and its probability of close, and the deals list shows both. A card dropped anywhere in a column, including higher or lower in its own column, stays there after a refresh. The board's and the columns' totals and expected revenue change as soon as the card moves. A deal added in a column starts at that stage, and late deals stand out.
5. An activity or follow-up logged on a contact or deal appears in its timeline, newest first, and so does an entry for each change of stage. Follow-ups show on the dashboard as upcoming or overdue until they're marked done.
6. Each open stage in the dashboard funnel shows the sum of its current deal values. Marking a deal Won or Lost records its actual close date and removes its value from the open funnel. A won deal counts toward the deal count and revenue in its actual close month. A new follow-up appears on the dashboard.
7. Every screen is sharp, modern and professional, and follows the brand. The dashboard is visually stunning, with a line chart, a bar chart and a visual of the pipeline.
8. A non-technical user completes the first-session workflow in Chrome: review pending follow-ups, log a call and move a deal forward on the pipeline.
9. Automated tests pass. A manual end-to-end pass in Chrome on each of Mac, Linux and Windows covers all five sections and every action above, includes a visual check of each screen, and produces no browser console errors.

## Open questions

- Sign-in, several people sharing the same data, and a record of who did what are for a later intent.
- Making Accountable available to people beyond the computer it runs on is for later too.
