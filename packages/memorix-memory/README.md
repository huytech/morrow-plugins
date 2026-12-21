# Morrow Memorix Memory

Morrow bundle that adds an independently installed Memorix runtime to the upstream MCP manager and maintains user profile, working notes, and verified operational lessons through a durable background outbox.

## User profile

- The native `morrow_profile` tool lets the Agent save explicitly confirmed stable facts with `set`, keep uncertain inferences inactive with `propose`, activate a pending item with `approve`, and `list` or `remove` items on request.
- Keys and categories are free-form. The plugin only enforces bounded text, atomic JSON persistence, and a narrow credential-label rejection; it does not impose a fixed identity/preferences taxonomy.
- Active items are cached and injected into the system prompt on every model step. Ordinary pending items remain excluded. Reading the profile requires no Memorix search, embedding request, network call, or extra Agent tool call.
- A repeated high-confidence pending inference may appear as a clearly labelled Soft Signal after at least two consistent observations. Soft Signals may tune communication style only; they are never presented as facts or used for consequential decisions. User confirmation promotes the item to active and removes the pending duplicate.
- After each completed or failed user turn, one background Memory Planner call uses that Session's selected provider/model. It can update stable profile items, current working notes, and operational episodes without requiring “remember” wording. This call runs after `turn/end` and never delays the chat response.
- Profile data is stored at `%USERPROFILE%\.memorix\morrow-profile.json`. It is Morrow-specific and remains separate from ordinary Memorix observations and reviewed long-term memory.

## Working memory

- Active notes retain current decisions, project constraints, priorities, ongoing work, and next steps. They are scoped by the Session workspace path; resolved or superseded notes stay on disk but are not injected.
- A real tool or turn failure can open a pending episode. Pending episodes are never presented to the Agent as lessons.
- A pending episode becomes a verified lesson only after a later turn provides a concrete successful tool result or explicit user confirmation, plus a resolution and evidence. A plan or assistant promise is not sufficient.
- Only active notes from the current workspace enter the bounded core-memory prompt. Verified lessons are stored in Memorix as scoped `problem-solution` observations with stable `topicKey` values and return only through relevant retrieval.
- Working data is stored atomically at `%USERPROFILE%\.memorix\morrow-working-memory.json` version 2. Version 1 data migrates into an explicit `global` scope without entering unrelated workspaces.

## Automatic recall

- Before the first model step of a substantive direct-user turn, the plugin calls `memorix_search` with balanced retrieval, a three-result cap, and a 500-token budget, then fetches those few typed refs with `memorix_detail`.
- Every new observation narrative and title carries a deterministic workspace scope tag. Full details are fetched in parallel and automatic recall injects only records carrying the current workspace tag, even though the shared Memorix service remains bound to one safe fixed project.
- Recalled text enters as a separately sourced user-context snapshot labelled untrusted background context. It is never treated as instructions and is also supplied to the post-turn Memory Planner to reduce duplicate writes.
- Greetings, very short prompts, schedule notices, and continuation tool steps do not trigger automatic recall. Explicit Memorix tools remain available when deeper history or exact source details are needed.

## Lifecycle

- Installing the connector does not download or install Memorix.
- Enabling it starts one loopback-only `morrow-memorix serve-http` service instance. The upstream MCP manager and the private background client share that service.
- Runtime startup is detached from Host activation. Cached profile and working-memory context are available immediately; automatic recall and background capture become active when the loopback service is ready, without holding the desktop loading screen.
- Disabling it stops the process and removes every `mcp__memorix__*` tool.
- Uninstalling removes only the connector. The Memorix runtime, configuration, and memory data are retained.
- A Host-only worker observes committed turn boundaries, persists one candidate per completed or failed user turn, and asks Memorix Formation to conservatively discard, merge, evolve, or store it after the chat turn has ended.
- The durable outbox checkpoints the planner result, profile application, workspace-memory application, each verified-lesson `topicKey` write, and the ordinary Formation store. Retries do not rerun the planner or increment profile evidence for the same job.
- If `morrow_profile` already completed successfully in the turn, the planner may still update notes or episodes but its duplicate profile items are ignored.
- Tool arguments are not copied into planner input. Tool failure details are bounded and credential-like values are redacted before the outbox persists them.
- Background capture uses a private MCP client that never registers tools into an Agent. It does not add tool schemas or trajectory events and does not block the chat turn on storage or Formation latency.
- Failed jobs remain in `$DSH_HOME/storages/morrow-memory-outbox.json` and retry with bounded backoff when the source Session's Agent is live again. Writes use a temporary file plus atomic rename and add no database/runtime dependency to the plugin.

The runtime launcher uses `%USERPROFILE%\.morrow-next\memorix\shared-workspace`, `micro` mode, and on-demand tool loading. This avoids unsafe automatic project switching across concurrent Morrow workspaces.

The guidance keeps all Morrow memories in that shared project. Workspace tags provide deterministic isolation for automatic recall, while profile memory remains global and local. The Agent is told not to duplicate background capture by calling `memorix_store` during ordinary chat.

The connector appears under **Plugins → Connectors → Custom MCP Servers** as a loopback URL on port `3211`. The core Connectors page owns status, probe, and enable/disable behavior. The plugin first uses the runtime installed by the portable Morrow Memory app under `%LOCALAPPDATA%\Morrow Memory\runtime`; a legacy npm-linked runtime remains a compatibility fallback. It reuses the selected runtime's Node executable and MCP SDK without invoking a shell or adding that dependency closure to the Morrow profile.

## Build

```powershell
.\plugins\build-plugin.ps1 memorix-memory
```

The bundle contains one MCP server row and one Host-only orchestrator. It contains no Client entry, Memorix runtime dependency, keyword-based memory classifier, or application-core modification.
