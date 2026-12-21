# Morrow Agy ACP

Standalone profile bundle that connects Morrow's upstream ACP subagent backend to the locally installed `agy` CLI.

Version `0.3.2` is a single-install package. Its tarball bundles the compiled upstream ACP backend that Morrow Desktop does not otherwise retain, while all shared Morrow services still resolve from the running app. No ACP protocol implementation is forked into this plugin.

## Requirements

- Morrow 1.1.2 or newer in the 1.x family.
- Agy CLI installed and authenticated (`agy --version`, `agy login`).
- `agy` available on `PATH`, or set `command` to the absolute `agy.exe` path in the plugin row.

## Behavior

- Registers the subagent provider name `agy` and the model-facing tool `subagent_agy`.
- Starts `agy acp --disable-telemetry` only when a task is delegated to the provider.
- Shows each live run in the Session panel under **Agy subagents**, including elapsed time and terminal completed, failed, or canceled state.
- Adds `agy_status` because upstream `list_agents` intentionally omits external ACP tasks, and `agy_cancel` for explicit user-requested cancellation.
- Uses the current Morrow working directory for the child ACP session.
- Returns only the final Agy answer to the parent conversation. Agy reasoning and tool traffic remain in the child process.
- Uses the upstream ACP process lifecycle and cancellation implementation; this package contains no protocol fork.

The activity bridge listens to upstream `subagent/start` and `subagent/end` lifecycle events. It performs no polling, network request, model call, or background Agy startup. It writes at most one bounded state update per lifecycle edge and clears stale process-local activity when Morrow starts. The upstream Subagents section still retains the external task as history; the Agy section supplies the live execution status that upstream external catalog rows intentionally omit.

The default permission policy is `allow`, so delegated research and coding tasks can use Agy tools without an interactive child prompt. The ACP backend selects the first `allow_once` or `allow_always` option Agy offers; the plugin does not add Agy's broader `--dangerously-skip-permissions` flag. Use `reject` when Agy must be text-only.

## Configuration

Open the `agy-acp` plugin row after installation.

| Field | Default | Purpose |
| --- | --- | --- |
| `providerName` | `agy` | Provider used by the Morrow subagent tool. |
| `command` | `agy` | CLI executable or absolute path to `agy.exe`. |
| `args` | `acp`, `--disable-telemetry` | Agy ACP startup flags. Add `--agent` and an agent name if needed. |
| `permission` | `allow` | Unattended `allow`, or `reject` for text-only work. |
| `disposeEofGraceMs` | `6000` | Cooperative ACP shutdown window. |
| `disposeGraceMs` | `3000` | Failure observation and process termination grace. |

Agy ACP currently chooses its own default model. The generic Harness ACP subagent backend does not set ACP session model options, so this first plugin version does not pretend that Agy is a normal Morrow model provider.

To test it from a Morrow conversation, ask the main agent to call `subagent_agy` with a complete standalone task. The Agy child does not receive the parent conversation, and its final answer returns later through the normal subagent completion notice.

## Build

```powershell
.\plugins\build-plugin.ps1 agy-acp
```

Install the generated tarball manually into the `next` profile. No second provider package is required. The plugin is not bundled into Desktop and adds no weight when it is not installed.
