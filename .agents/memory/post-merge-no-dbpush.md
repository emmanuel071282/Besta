---
name: Post-merge script must not run db:push
description: Why scripts/post-merge.sh installs deps only and never runs drizzle db:push
---

# Post-merge script: npm install only, never db:push

`scripts/post-merge.sh` (the post-merge setup script configured in `.replit`
`[postMerge]`) should only run `npm install`. It must NOT run
`npm run db:push` / `drizzle-kit push` (even with `--force` / `yes ""`).

**Why:** This project has intentional schema drift. All schema changes are
applied via idempotent startup migrations (`ALTER TABLE ... IF NOT EXISTS`) that
run when the app boots. Post-merge reconciliation already restarts running
workflows, so those startup migrations run automatically — db:push is redundant.
Worse, `db:push` against the drifted schema prompts/hangs and risks destructive
changes; it previously caused post-merge setup to time out / cancel.

**How to apply:** When editing the post-merge script or debugging a post-merge
setup failure, keep it to dependency install (+ build if ever needed). Never add
db:push. Schema reconciliation happens on workflow restart, not here.
