# Morrow MemOS Memory

This standalone bundle adapts the official `@memtensor/memos-local-plugin`
DeepSeek Harness boundary to the current Morrow host family. It does not copy
or replace MemOS MemoryCore, retrieval, capture, reflection, SQLite, embedding,
or Viewer code.

## Runtime model

- MemOS starts and stops with the enabled Morrow profile.
- MemoryCore and the local Viewer run inside the Host process, matching the
  official adapter architecture.
- Local embeddings retain the official MemOS child-process isolation.
- The default runtime data directory is `%DSH_HOME%/memos-plugin`.
- The local Viewer listens on `http://127.0.0.1:18801` by default.
- The bundled Morrow defaults enable compound memory and disable MemOS
  telemetry.
- Background memory calls use the configured gateway credential through DSH's
  credential service; the API key is held only in resolved runtime memory and
  is never written into MemOS config or the plugin artifact.

Do not enable this plugin and `@huytech/morrow-memory-memorix` in the same
profile. Both perform automatic recall and background capture.

## Morrow policy

Version `0.4.2` keeps the foreground path deterministic: no extra LLM call is
made before the conversation model. Retrieval uses MemOS's own ranker with one
result per tier, a strict relative threshold, no threshold bypass, and at most
three bounded untrusted context snippets. Compound capture continues in the
background through the dedicated memory model.

The default bundle targets the existing Morrow gateway:

```yaml
compoundMode: true
telemetryEnabled: false
memoryEndpoint: https://ai-gateway.ttgvn.com/v1
memoryCredentialRef: GATEWAY_API_KEY
memoryModel: gpt-5.6-terra
embeddingEndpoint: https://api.voyageai.com/v1
embeddingProvider: custom-api
embeddingCredentialRef: MEMOS_EMBEDDING_API_KEY
embeddingModel: voyage-4
embeddingDimensions: 1024
skillEvolverEndpoint: https://ai-gateway.ttgvn.com/v1
skillEvolverCredentialRef: GATEWAY_API_KEY
skillEvolverModel: gpt-5.6-terra
```

Change these names only when the corresponding provider/model/credential is
already configured and verified in Morrow. Restart Morrow after changing the
plugin row or `%DSH_HOME%/memos-plugin/config.yaml`.

Open **Plugins > MemOS** to edit Embedding, Summary/L3, and Skill Evolver
models. Embedding can use the isolated local `Xenova/all-MiniLM-L6-v2` model
without a key, or an OpenAI-compatible endpoint, model, dimensions, and API
key. The local model downloads once to the MemOS model cache and its Windows
child process stops after five idle minutes. Morrow pins Local to that reviewed
model even if a stale Viewer form still contains a cloud model name. Summary/L3
and Skill Evolver can select a provider/model already configured in Morrow or
use a custom API; API key fields appear only for custom APIs. Saving updates
the profile and synchronizes the non-secret values to
`%DSH_HOME%/memos-plugin/config.yaml`; restart Morrow before expecting the
running MemoryCore to use the new models.

After changing embedding providers or dimensions for an existing database,
restart Morrow and use the official Viewer embedding-maintenance action to
repair or rebuild vectors. Fresh installations do not need this step. MemOS
keeps the original text while rebuilding; this bundle does not implement a
parallel migration algorithm.

The **Configuration backup** section exports the portable plugin settings,
the API keys referenced by those settings, `SOUL.md`, and `MEMORY.md` as one
`.morrow-memory` file. The
Host derives an AES-256-GCM key from the supplied password with scrypt; raw keys
and curated file contents never enter ConfigForm, browser state, the exported
JSON envelope, or logs.
Import decrypts and validates in the Host, applies non-secret settings through
the normal Settings form, then atomically writes credentials and curated files.
Version 1 backups remain accepted and leave existing Soul/Memory files intact.
Machine-specific `home` paths and the full MemOS database remain excluded.

The Viewer reads model labels from `config.yaml`. Morrow writes only the
non-secret Summary, Skill Evolver/L3, and Embedding provider/model settings to
that file. Their API keys stay in DSH credentials and are injected into the
resolved MemOS runtime config at startup.

## User profile learning

After MemOS captures a completed turn, the adapter runs one additional Summary
completion in the background to extract durable user facts, preferences,
standing instructions, recurring workflows, and corrections. Direct user
statements become active profile items; unconfirmed work-style inferences stay
pending and require repeated evidence before they can tune responses. Secrets
and sensitive inferred traits are rejected.

The bounded profile lives at `%DSH_HOME%/memos-plugin/morrow-profile.json`.
Profile learning does not block the chat turn, but it does add one background
Summary-model call after captured substantive turns. A first-run backfill
processes at most 24 recent MemOS traces once; the completion marker is written
only after that queue drains.

## Curated Soul and Memory files

- The adapter creates `%DSH_HOME%/memos-plugin/SOUL.md` and `MEMORY.md` on first start. `SOUL.md` is a deliberately edited operating character file: it is injected into the system prompt but background learning never rewrites it.
- `MEMORY.md` exposes active profile items as human-readable **Facts**, **Preferences**, and **Commitments**. Managed blocks are updated atomically after the existing background profile call; manual notes outside those blocks are preserved.
- The files are cached and reloaded only when their timestamp or size changes. No new process, embedding call, or second background LLM call is added.
- Exact greetings and acknowledgements skip the profile-model call. MemOS may still retain the ordinary turn trace for episodic continuity, but disposable social text is not promoted into curated memory.

## Build

```powershell
.\plugins\build-plugin.ps1 memos-memory
```

Install the resulting tarball only in a disposable profile first. Native
dependency build approvals must follow the reviewed MemOS policy; do not
approve every pending package automatically.

Version `0.6.6` bundles the reviewed MemOS runtime dependency into the plugin
tarball so a new Morrow profile does not need profile-specific approval for
MemOS's transitive installation scripts. This package is intentionally larger
than the source-only releases through `0.6.5`, but its first installation is
deterministic on a machine without a warmed pnpm store.

Git-backed Plugin Market releases must use `scripts/public-manifest.mjs` when
copying this package to the public runtime repository. The public Git tree does
not commit `node_modules`, so its manifest must omit `bundledDependencies` and
let pnpm resolve `@memtensor/memos-local-plugin` from npm. Keeping the bundled
declaration in a Git package without the bundled files creates a small package
that appears installed but cannot start MemOS after a clean uninstall.

## Recovery after a failed update or uninstall

Public Git release `0.6.9` could leave MemOS appearing installed without its
runtime after a clean uninstall. Release `0.6.10` repairs that package layout
and can upgrade the incomplete installation directly; do not delete the MemOS
data directory.

1. Exit Morrow completely and confirm Task Manager has no `Morrow.exe` process.
2. Start Morrow, open **Discover**, refresh the catalog, and update or install
   **MemOS Memory 0.6.10** or newer.
3. Allow the first installation to finish. It downloads roughly 430 MB of
   runtime dependencies and can take longer than an ordinary plugin update.
4. Restart Morrow, open **Plugins > MemOS**, and use **Open Viewer** to verify
   the local service.

If Discover still reports the old package as installed, exit Morrow and run
this command from PowerShell or Command Prompt:

```powershell
morrow plugin --profile next add "git+https://github.com/huytech/morrow-plugins.git#1e01e04a78976a01cfe5ba282a0c2f1fe92f40c5&path:/packages/memos-memory" --config.auto-install-peers=false
```

This command replaces the broken package files but preserves
`%DSH_HOME%/memos-plugin`, including the SQLite database, `SOUL.md`,
`MEMORY.md`, and model configuration. Do not manually remove that data folder
unless the intention is to erase long-term memory.

## Upgrade

Update the pinned MemOS dependency only after reviewing its release notes,
running this plugin's tests, installing into a disposable profile, and testing
startup, recall, background capture, Viewer access, and graceful shutdown.
