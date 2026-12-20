---
name: Project task state transitions are one-way for CANCELLED
description: markFollowUpTaskObsolete / cancellation cannot be undone; verify staleness before retracting
---

# CANCELLED project tasks are terminal

`markFollowUpTaskObsolete` (and any cancellation) moves a task to `CANCELLED`,
which is terminal. You CANNOT reopen it:
- `markTaskInProgress` fails: "cannot report working from state CANCELLED".
- `mark_task_complete` fails: "cannot report done from state CANCELLED".
- The only recovery is to recreate equivalent tasks via `bulkCreateProjectTasks`
  (they come back in PROPOSED state, with new refs, and the original description
  is lost — a cancelled task's `description` reads back as null).

**Why:** During the Summer-removal work I retracted follow-ups #6/#7 assuming
they were summer-related, but they were about the demo catalogue/seed data
(unrelated). They could not be un-cancelled; I had to recreate them as #8/#9.

**How to apply:** Before calling `markFollowUpTaskObsolete`, fetch the task
(`getProjectTask`) and confirm from its title/description that it is genuinely
stale. Never retract by assumption.

Also note: if the *assigned* parent task is already CANCELLED (e.g. the user
cancelled a "build X" task and instead asked to "remove X"), `mark_task_complete`
will fail — there is no active task to close. Just finish with a summary; the
platform still commits.
