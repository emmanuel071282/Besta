---
name: Portable npm lockfiles
description: Keep npm lockfiles installable outside Replit while retaining integrity checks.
---

Replit’s package firewall can write private-network tarball URLs into generated lockfiles.

**Why:** Those URLs are unreachable in standard CI and contributor environments, even though package integrity hashes remain valid.

**How to apply:** Ensure committed lockfiles do not depend on private-network registry hosts.