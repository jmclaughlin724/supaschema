# Verify a CLI change

Build with `npm run build`. Run `npm run fixture:diff` against the checked-in basic fixture. Inspect the emitted SQL against the intended change. Use `npm run fixture:verify` for migration replay and `npm run corpus:check` for corpus changes when an isolated local database is available.

For a negative probe, run `node dist/cli.js explain SUPA_NONEXISTENT` and inspect the exit and diagnostic. For a changed command, also supply invalid input to that command and verify the destination remains unchanged. Keep generated outputs in a private temporary directory. Do not use production credentials.
