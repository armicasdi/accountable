# Plan

1. Configure the frontend and backend tools and minimum unit-test coverage.
2. Run all checks through the existing cross-platform npm runner, with an option to skip browser tests.
3. Fix findings, add unit coverage for existing behavior, and document and verify the commands.
4. Install and test the Lefthook pre-commit hook in a disposable checkout, including partially staged files.
5. Add and test the Codex Stop and PreToolUse hooks with success, failure, and continuation inputs.
6. Add a push workflow that scans Git history first, then runs the full check and uploads any failure report.
