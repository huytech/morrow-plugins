# Morrow Claude Code Subagent

Thin Morrow distribution of upstream `@deepseek-ai/dsh-subagent-claude-code`.

The package stages the compiled upstream provider without changing its SDK integration or run lifecycle. It uses the official Claude Agent SDK payload, starts only when `subagent_claude_code` is called, and keeps native Claude settings and authentication authoritative.

Morrow owns only the package name and Profile bundle patch. The provider implementation remains traceable through `lib/upstream.json`.
