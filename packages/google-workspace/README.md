# Morrow Google Workspace Connector

Standalone connector for a personal Google account. It is installed manually and remains outside Morrow Desktop, Host, runtime, and official bundle dependency closures.

## Services

- Gmail search, message read, send, mark-read, and trash.
- Google Calendar event read/write.
- Google Drive search, metadata, text export/download, text upload, folder creation, and deletion.
- Google Contacts read/write through the People API.
- Google Tasks lists and task read/write.

## Google Cloud setup

1. Create or select a Google Cloud project.
2. Configure an OAuth consent screen for personal testing and add the intended Google account as a test user.
3. Enable Gmail API, Google Calendar API, Google Drive API, People API, and Google Tasks API.
4. Create an OAuth client ID with application type **Desktop app** and download its JSON file.
5. In Morrow, open **Plugins > Google Workspace**, choose the JSON file, save, and sign in.

The plugin rejects Web application client JSON. Access and refresh tokens are stored in the Morrow credentials provider. Configuration export omits the OAuth client secret and all tokens.

## Build

```powershell
.\plugins\build-plugin.ps1 google-workspace
```

The output is `huytech-morrow-connector-google-workspace-0.1.0.tgz` in this directory.

## Scope

Version `0.1.1` intentionally does not provide advanced Google Docs or Sheets document editing. Drive can export Google Docs as text and Sheets as CSV. Add richer document operations only as separately tested plugin modules.
