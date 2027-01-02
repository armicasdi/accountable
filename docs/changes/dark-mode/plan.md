# Plan for dark mode

## Files that change

| File                                                                               | Planned change                                                                                                                                               |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `frontend/src/theme.ts` (new), `frontend/src/main.tsx`                             | Read and save the browser preference through one shared module. Apply the saved mode to the document root before mounting React.                             |
| `frontend/src/app.tsx`                                                             | Add a keyboard-accessible dark mode toggle beside the profile editor in the shared sidebar. Keep it available while the workspace loads or reports an error. |
| `frontend/src/styles.css`                                                          | Define both palettes in a single set of CSS tokens. Apply them to page surfaces, text, controls, focus states, dialogs, backdrops, and messages.             |
| `frontend/src/dashboard.tsx`, `frontend/src/pipeline.tsx`, `frontend/src/model.ts` | Use the shared tokens for Recharts and pipeline stage colors. Remove the separate color values from the data model.                                          |
| `frontend/src/theme.test.ts` (new), `frontend/src/crm.test.tsx`                    | Cover preference handling and the shared sidebar toggle with Vitest.                                                                                         |
| `e2e/crm.spec.ts`                                                                  | Add a Playwright test for switching modes and restoring the choice after a reload.                                                                           |
| `docs/changes/dark-mode/`, `docs/STATUS.md`                                        | Save the four required screenshots in the change folder and record the verification results in project status.                                               |

Use the existing browser storage, CSS, React, Recharts, and test tools. No new dependencies are needed.

## Order of work

1. **Phase 1 — Capture the light baseline and define the tokens.** Capture the Dashboard and Pipeline with seeded data at 1536 × 900. Inventory CSS and inline chart and stage colors. Preserve the existing light values and add the brand's deep blue page, black panels and cards, and Sea Mist text for dark mode.
2. **Phase 2 — Wire the shared toggle and persistence.** Read the saved choice from local storage before mounting React. Default to light for a new browser or an unreadable or invalid preference. Update the root mode and the toggle's accessible state immediately on activation, and save the choice for future visits. Keep the toggle usable for the current session if the browser blocks storage.
3. **Phase 3 — Apply the tokens across the app.** Cover all five sections, record details, charts, native controls, dialogs and backdrops, and loading, validation, and error messages. Verify dark mode text contrast against the actual backgrounds, including chart labels, status badges, and messages.
4. **Phase 4 — Verify and record.** Run the tests in Proof, compare light mode against the baseline, and save the Dashboard and Pipeline screenshots in both modes. Update project status with the results.

## Risks

- **Light mode drift.** Moving literal colors into tokens can change opacity, chart highlights, or stage colors. Compare both light screenshots with the baseline using the same viewport and seeded data.
- **Wrong mode on startup.** Applying the preference after render can show a flash of light mode. Apply the saved mode before React mounts and inspect a cold load with dark mode saved.
- **Contrast on alerts and charts.** White on brand Cerulean and Raspberry falls below 4.5:1 for normal-sized text. Use compliant dark mode text and background pairs, and check SVG labels and any translucent backgrounds using their rendered colors.
- **Surfaces missed by the palette.** Recharts, native dialogs, and browser form controls can retain light colors. Inspect chart labels and marks, dialog backdrops, inputs, and error messages in dark mode.
- **Existing check failure.** Gitleaks reports a potential API key in Git history. Track its resolution separately so `npm run check` can satisfy the acceptance criterion.

## Proof

- **Unit tests (Vitest).** Verify light mode for missing or invalid preferences, restoration of saved light and dark values, saving both choices, and graceful handling of unavailable browser storage. Verify that activating the sidebar toggle updates its accessible state and applies the selected mode.
- **End-to-end test (Playwright).** Start with a fresh browser context configured to prefer dark and verify that Accountable opens in light mode. Use the sidebar toggle to switch to dark, confirm the new appearance on Dashboard and Pipeline, open a record detail page, and reload it. Verify the toggle and dark appearance persist. Switch back to light, reload, and confirm the light choice is restored.
- **Manual verification.** Close and reopen Chrome with the same test browser profile to confirm persistence across a browser restart. Visit all five sections and review record details, chart labels, a dialog, and a validation or error message in dark mode. Check WCAG 2.2 AA text contrast for the rendered foreground and background pairs.
- **Screenshots.** Save `dashboard-light.png`, `dashboard-dark.png`, `pipeline-light.png`, and `pipeline-dark.png` in `docs/changes/dark-mode/`.
- **Acceptance check.** Run `npm run check` from the repository root and record the result.
