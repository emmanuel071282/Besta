---
name: Schema migrations
description: How DB schema changes must be applied in this project (BESTA e-commerce)
---

# Schema migrations

All schema changes are applied through **idempotent startup migrations** in `server/index.ts`
(a sequence of `db.execute(sql\`ALTER TABLE ... ADD COLUMN IF NOT EXISTS ...\`)` /
`CREATE [UNIQUE] INDEX IF NOT EXISTS ...` / `CREATE TABLE IF NOT EXISTS ...`, each with a
`.catch()` that logs and continues).

**Rule:** NEVER run `drizzle-kit db:push` (or `npm run db:push`) and do not add it to
`scripts/post-merge.sh` (which only runs `npm install`). The deployed production DB at
bestafashion.in has drift; `db:push` could be destructive.

**Why:** Production schema has drifted from the Drizzle schema, so the automated diff/push
path is unsafe. The startup-migration approach is additive and safe to run on every boot.

**How to apply:** To add a column/index/table, append a new idempotent `db.execute` block in
`server/index.ts` near the other migrations (around the ALTER TABLE block). Keep `shared/schema.ts`
in sync for types, but rely on the startup migration — not `db:push` — to actually apply it.
