#!/bin/bash
set -e

# Install any new dependencies introduced by the merged task.
npm install

# NOTE: Do NOT run `drizzle db:push` here. This project has intentional schema
# drift and applies schema changes ONLY via idempotent startup migrations
# (ALTER TABLE ... IF NOT EXISTS), which run automatically when the workflow
# restarts during post-merge reconciliation. Running db:push would prompt on the
# drifted schema (hanging the setup) and risk destructive changes.
