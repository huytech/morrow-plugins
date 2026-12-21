# Morrow Assistant Inbox

Standalone structured inbox for results produced by scheduled or interactive Agents. The plugin is connector-neutral: Gmail, Outlook, and other integrations publish the same bounded record shape through `morrow_assistant_publish`.

## MVP behavior

- Publishes `email_briefing`, `reminder`, and `alert` records as durable Tool calls in the owning Session.
- Keeps the Turn compact by using the upstream generic Tool status row; the full briefing is shown only in Assistant.
- Keeps the newest 60 briefing records in the plugin's volatile profile settings and shows them in the main **Assistant** sidebar panel beside Pixel Office.
- Supports Needs attention, Completed, Dismissed, Restore, and Open conversation actions.
- Treats Gmail, Outlook, and other source references as display metadata. It does not open links or execute source-provided actions.
- Adds no timer, polling loop, model call, connector dependency, or telemetry.

The Agent or Schedule prompt should explicitly tell the Agent to call `morrow_assistant_publish` after preparing a structured result.

## Build

```powershell
.\plugins\build-plugin.ps1 assistant-inbox
```
