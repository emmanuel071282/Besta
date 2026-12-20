---
name: testing setup
description: How automated tests are run in this repo (no jest/vitest) and a gotcha that hangs the runner.
---

# Running tests in this repo

There is no jest/vitest and `package.json` has no `test` script (and must not be
edited). Tests use Node's built-in runner via tsx:

`npx tsx --test --test-force-exit <file.test.ts>`

Registered as the `test` validation command.

**`--test-force-exit` is required.** Any test that imports server code (e.g.
`server/routes.ts`) transitively imports `server/db.ts`, which constructs a pg
`Pool`. That keeps the event loop alive, so the runner hangs after tests pass
unless you force exit.

**Why:** seed-safety test (`server/__tests__/seed.test.ts`) hung on a clean pass
until the flag was added.

**How to apply:** when adding a new `*.test.ts` that pulls in server modules,
run it with `--test-force-exit`, or close the pool yourself.
