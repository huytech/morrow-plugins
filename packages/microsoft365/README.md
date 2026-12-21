# Morrow Microsoft 365 Connector

Standalone Microsoft 365 connector for Morrow. The source shares the root pnpm toolchain, but no Desktop or runtime manifest depends on it, so it is not part of app packaging.

## Features

- Microsoft Entra device-code sign-in through MSAL Node.
- Persistent MSAL token cache in the Morrow credentials provider.
- Teams, SharePoint, OneDrive, Outlook Mail, and Calendar tools.
- Optional Planner tools, disabled by default because the Morrow-compatible scope set does not request Planner permissions.
- Dedicated Plugins tab with account controls, configuration import/export, domain toggles, allowlists, and limits.

## Build

From the repository root:

```powershell
.\plugins\build-plugin.ps1 microsoft365
```

Direct build from this directory:

```powershell
node --import tsx --test tests/*.test.ts
node scripts/build.mjs
npm pack --ignore-scripts
```

The output is `huytech-morrow-connector-microsoft365-<version>.tgz` in this directory. Build output, dependencies, screenshots, and tarballs are ignored by the root repository.

## Manual Installation

```powershell
$env:DSH_HOME = "$HOME\.morrow-next"
corepack pnpm --dir ..\..\apps\cli exec tsx src\bin.ts plugin --profile next add .\huytech-morrow-connector-microsoft365-0.1.7.tgz
```

The Entra application must allow public client flows. The plugin uses no client secret. Configuration export never includes access or refresh tokens.

## Upgrade

1. Update the plugin against the current Morrow source APIs.
2. Bump the plugin version.
3. Run `.\plugins\build-plugin.ps1 microsoft365`.
4. Install the new tarball into a test profile.
5. Verify account status, configuration save/import/export, and at least one read-only Graph tool.

Core Morrow upgrades do not install or package this plugin. Rebuild the plugin separately only when its peer APIs change.
The `0.1.7` compatibility contract accepts Morrow/DSH from `0.2.3-alpha.4` through all `1.x` releases, so ordinary app version updates inside that range do not require a plugin release.
