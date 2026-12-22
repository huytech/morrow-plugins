# Morrow Codex Subagent

Thin Morrow distribution of upstream `@deepseek-ai/dsh-subagent-codex`.

The package stages the compiled upstream provider without changing its protocol or run lifecycle. It uses the official Codex app-server payload, starts only when `subagent_codex` is called, and keeps native Codex authentication and configuration authoritative.

Morrow owns only the package name and Profile bundle patch. The provider implementation remains traceable through `lib/upstream.json`.

Authentication is stored in the portable per-user directory `~/.codex-morrow`. Morrow exposes the package-local Codex CLI through `morrow codex login` and `morrow codex status`, so interactive authentication runs in the user's terminal instead of through chat slash commands.

## Upgrade boundary

`lib/provider.js` is always staged from the upstream `@deepseek-ai/dsh-subagent-codex` build without edits. Morrow-specific home selection and human commands live in the small wrapper and command modules beside it, so an upstream refresh replaces only the provider artifact.
