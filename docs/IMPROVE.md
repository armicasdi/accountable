# Improve the harness

Run this pass at Deploy, after the review fixes and before the merge.

1. Review the findings, the person's corrections, and the check results. Identify which problems the checks missed.
2. For each mistake that has happened twice, find the earlier occurrence and compare the test coverage for both cases. If a tool can catch the mistake, extend an existing check where possible. Otherwise, add the correction to [AGENTS.md](../AGENTS.md) or [REVIEW.md](REVIEW.md), or suggest a change to [STANDARD.md](STANDARD.md) for the person to make.
3. Remove obsolete guidance and references from the harness.
4. As the last edit, update this file with what would make the next pass more effective. Run `npm run check` to verify the result.
