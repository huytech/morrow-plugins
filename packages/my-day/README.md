# Morrow My Day

Standalone proactive workday scanner for Morrow. It owns its Microsoft and Google OAuth connections, reads mail, calendars, Microsoft Teams chats and joined-team channels, stores bounded local snapshots, and uses the model provider already selected in Morrow to produce a concise Vietnamese briefing.

- No dependency on another `@huytech/morrow-*` plugin.
- Microsoft consent uses the fixed full delegated scope set shared with the standalone Microsoft 365 connector, including mail/calendar/file/site write and message-send permissions. Runtime collection still requests source-specific read tokens. Google remains read-only. Tenant consent policy may require administrator approval.
- No background chat Session and no Agent Loop modification.
- Changed items use one classification request, followed by one bounded active-snapshot headline request. A no-change scan uses only the headline request.
- Automatic scans run only while Morrow is open.
- Teams polling is bounded to 20 recent chats, 12 joined teams, 24 channels, and four concurrent message requests. It has an independent cursor and failure boundary from Outlook Mail/Calendar.

Install or update it from Morrow's **Discover** tab. The package contains runtime artifacts only; source and tests are maintained in the private Morrow repository.
