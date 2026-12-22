# Morrow Codex Subagent

Thin Morrow distribution of upstream `@deepseek-ai/dsh-subagent-codex`.

The package stages the compiled upstream provider without changing its protocol or run lifecycle. It uses the official Codex app-server payload, starts only when `subagent_codex` is called, and keeps native Codex authentication and configuration authoritative.

Morrow owns only the package name and Profile bundle patch. The provider implementation remains traceable through `lib/upstream.json`.

The bundle also registers `/codex-login` and `/codex-status`. Authentication is stored in the portable per-user directory `~/.codex-morrow`; the login command stages a small PowerShell script there and launches it in a normal visible window with the Codex CLI shipped with this plugin.

On Windows, `/codex-status` also shows a native status dialog so the result remains visible even when the current chat client has not refreshed its generic command node yet.

## Upgrade boundary

`lib/provider.js` is always staged from the upstream `@deepseek-ai/dsh-subagent-codex` build without edits. Morrow-specific home selection and human commands live in the small wrapper and command modules beside it, so an upstream refresh replaces only the provider artifact.
