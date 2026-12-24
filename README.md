# Morrow Plugins

Public distribution repository for optional Morrow plugins.

This repository contains installable runtime packages, plugin documentation, icons, licenses, and the public Plugin Market index. The private Morrow application source, credentials, user configuration, and personal data are not published here.

## Catalog

Morrow reads `plugin-index.json` from the default branch. Every listed version points to an immutable commit and package directory in this repository.

## Packages

- Microsoft 365
- Google Workspace
- MemOS Memory
- Memorix Memory
- Image Generator
- Agy ACP Subagent
- Codex Subagent
- Claude Code Subagent
- Assistant Inbox
- My Day
- Pixel Office
- Morrow Follow-ups
- Morrow Pet
- LAN Share

Packages are installed only when selected in Morrow. Merely loading the catalog does not add plugin runtime cost to the app.

Packages installed from a pinned Git catalog entry can be upgraded from **Discover** when a newer compatible version in the same repository and package directory is published. Local `file:` and `.tgz` installs must be migrated to a market entry once before Discover can update them.
