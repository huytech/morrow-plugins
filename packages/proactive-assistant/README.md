# Morrow Proactive Assistant

Standalone, removable proactive-assistant trial for Morrow. It observes completed direct-user turns in the background and tracks explicit reminders, monitoring requests, follow-ups, cancellations, and durable pending obligations.

- Uses the current conversation provider and model; it has no separate AI credential.
- Does not block the visible chat response.
- Publishes due check-ins without waking an Agent or appending a Session message. An optional Pet service is preferred when available; otherwise the Morrow client uses the Window Notification API.
- Exposes at most eight active items as bounded, untrusted global context so relevant Follow-ups are understood in every Session.
- Removes legacy one-shot Schedules created by versions before `0.5.0` during startup.
- Skips exact greetings and acknowledgements.
- Stores follow-ups in `$DSH_HOME/storages/proactive-assistant/followups.sqlite` using Node's built-in SQLite runtime.
- Keeps one local database connection, performs no database polling or reminder model calls, and streams snapshots to the open UI.
- Never sends mail, posts content, spends money, or executes connector actions.
- Adds no native package, service process, dependency to Morrow Desktop/Web/Agent Loop, or dependency on Assistant Inbox.
