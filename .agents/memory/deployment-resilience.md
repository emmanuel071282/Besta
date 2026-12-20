---
name: Deployment crash-loop resilience
description: Why startup must never throw before httpServer.listen() (BESTA prod on autoscale)
---

# Deployment crash-loop resilience

The autoscale deployment health check requires the app to bind PORT and answer
`GET /`. If the Node process exits before `httpServer.listen()` runs, the deploy
crash-loops and publishing fails (the live site keeps serving the previous build,
or goes down).

**Rule:** every startup step in the async IIFE in `server/index.ts` that can throw
(DB migrations, CREATE TABLE blocks, `registerRoutes`, `serveStatic`/`setupVite`)
MUST be wrapped so it logs-and-continues. An unhandled promise rejection in that
IIFE terminates the process with exit code 1 → crash loop. The DDL is idempotent,
so "log and continue, retry next boot" is safe.

**Why:** a real incident — the production Postgres (an external Neon endpoint) was
temporarily *disabled* ("The endpoint has been disabled. Enable it using the API
and retry."). One unguarded `CREATE TABLE` in startup rejected the IIFE, the
process exited 1, and the whole deployment crash-looped → user "couldn't
republish". Dev kept working because dev tolerates the same errors at runtime.

**How to apply:** when adding startup DB/init work, add `.catch()` or a `try/catch`
around it; never let it bubble to the top of the IIFE. Distinguish log noise:
`signal: terminated` in deployment logs is NORMAL autoscale scale-down, not a
crash — only `exit status 1` + `crash loop detected` is the failure.

Note: this project uses an external Neon DB (not Replit-managed PG), so the
Replit publish-time schema-diff flow does NOT apply; schema is managed by the
idempotent startup migrations (see schema-migrations.md).
