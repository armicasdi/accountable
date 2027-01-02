# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- Read `docs/spec.md` first. It describes the product as it exists today. Update it when product behavior changes.
- Keep each change's `intent.md` and `plan.md` in `docs/changes/<branch name>/`. Read only the folder for the current change.
- Follow the [project standards](docs/STANDARD.md).
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far

## Working on Accountable

- Use the `brand` skill for UI work. Accountable's brand takes precedence over general design guidance.
- Use npm for the frontend and uv for Python. Use `npm run dev` to start the app. Follow `docs/TECH_STACK.md` for the stack and commands.
- Run `npm run check` from the repo root before finishing a change. It runs formatting, lint, type, and secret checks, then `npm test`. Use `npm run check:quick` to skip Playwright and `npm run format` to fix formatting.
- `npm test` runs pytest and Vitest with an 80% unit coverage minimum for each stack, then Playwright in Chrome. Playwright starts its own app processes with an isolated database.
- At Deploy, follow [docs/IMPROVE.md](docs/IMPROVE.md) after the review fixes and before the merge.

Update `docs/STATUS.md` when you finish a piece of work
