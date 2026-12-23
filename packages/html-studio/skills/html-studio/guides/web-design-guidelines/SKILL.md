---
name: web-design-guidelines
description: Review implemented web UI against the packaged Web Interface Guidelines snapshot.
metadata:
  author: HuyTech
  version: "1.0.0"
---

# Web Design Guidelines Review

Use this guide after implementation when the user asks to review a page, audit accessibility, check UX, or verify web-interface quality.

1. Read [references/command.md](references/command.md) completely.
2. Read the files or paths the user asked to review.
3. Apply every relevant rule from the packaged snapshot.
4. Lead with concrete findings in `file:line` form, ordered by severity.
5. Separate confirmed defects from recommendations that depend on product context.

The bundled rule snapshot comes from `vercel-labs/web-interface-guidelines` commit `434b7f91364665f2f733b310ec54809bf8f37937`. Its SHA-256 is `d246b026f4f29b5823a9cc857f9edf3d2507002e055e32040cadeaf3b38e0234` and its MIT license is packaged under `THIRD-PARTY-LICENSES` at the plugin root.

Do not fetch replacement rules during an ordinary review. Updating the snapshot is a plugin-maintenance task that requires provenance, hash, license, tests, and a new plugin version.
