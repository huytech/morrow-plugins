# Morrow Codex Subagent

Thin Morrow distribution of upstream `@deepseek-ai/dsh-subagent-codex`.

The package stages the compiled upstream provider without changing its protocol or run lifecycle. It uses the official Codex app-server payload, starts only when `subagent_codex` is called, and keeps native Codex authentication and configuration authoritative.

Morrow owns only the package name and Profile bundle patch. The provider implementation remains traceable through `lib/upstream.json`.
