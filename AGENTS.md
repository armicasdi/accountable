# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/intent.md`: what we're building
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far

## Working on Accountable

- Use the `brand` skill for UI work. Accountable's brand takes precedence over general design guidance.
- Use npm for the frontend and uv for Python. Use `npm run dev` to start the app. Follow `docs/TECH_STACK.md` for the stack and commands.
- Run `npm test` from the repo root to verify changes. It runs the pytest and Vitest unit suites and the Playwright end-to-end suite in Chrome, continues after suite failures, and exits nonzero if any suite fails. Playwright starts its own app processes with an isolated database.

Update `docs/STATUS.md` when you finish a piece of work
