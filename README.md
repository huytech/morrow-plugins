# Morrow Plugins

Optional Morrow plugin packages.

This repository keeps each plugin as an independently installable package so the app can show separate plugin toggles in Settings. Product SDKs and Windows x64 binaries are bundled into the plugin tarballs; Morrow/DSH runtime packages stay external and are provided by the running app.

## Packages

- `@huynp/morrow-subagent-codex`
- `@huynp/morrow-subagent-claude-code`
- `@deepseek-ai/dsh-morrow-browser`

## Build

```sh
pnpm install --ignore-scripts --no-optional --config.node-linker=hoisted
pnpm run build
pnpm run pack:tgz
```

Tarballs are emitted inside each package directory.
