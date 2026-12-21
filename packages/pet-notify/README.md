# Morrow Pet Notify

Standalone Windows desktop companion for Morrow. The DSH Host plugin owns one
portable WPF helper and sends state changes over redirected standard input. Mori
keeps the approved illustrated robot artwork and adds continuous breathing,
tilt, bounce, wave, jump, blink and error recovery transforms around its state
frames, avoiding the rigid stop-motion behavior of the first preview.

States:

- `turn/start` and `step/start` -> thinking
- `tool/call` -> working
- `tool/result` -> thinking
- `approval/asked` -> attention
- `approval/decided` -> working or idle
- `assistant/message` -> speaking
- completed `turn/end` -> done, then idle
- failed `turn/end` -> error, then idle
- completed scheduled turn -> schedule-completed toast, then idle
- failed scheduled turn -> schedule-failed toast, then idle
- due Proactive Assistant Follow-up -> reminder toast, without a Session turn

The Follow-ups integration is optional. Pet exposes a local `morrowPetNotify` service while mounted; Proactive Assistant falls back to the Morrow window notification channel when that service is absent.

Schedule detection uses the upstream `agent/inbox/claimed` event and its exact
turn number. Schedule-management notices injected while creating or editing a
task are not claims and therefore never produce a completion toast.
The claimed reminder's canonical JSON metadata identifies its task id; the
plugin resolves the stored title from the local Schedule catalog and displays
`Done: <title>` or `Failed: <title>` without reading the reminder prompt.

The helper is lifecycle-bound to Morrow. It opens no port, reads no Session
content, writes no telemetry, calls no model, and polls no file. Drag the pet to
move it and right-click it to return to the bottom-right corner. Mori remains visible while Morrow is active,
matching the usual always-available desktop-pet behavior. Its native tool-window
style keeps the companion out of the Windows taskbar and Alt+Tab switcher.
Hovering Mori adds a smoothly eased 60fps idle lift, head tilt and hand wave
without overriding active Session animations. The higher cadence runs only
during hover transitions; ordinary idle keeps its lower-power cadence.

Thinking, working, speaking, attention, completion and error actions keep their
original indicators and animation. Notifications are an additional cloud-shaped
surface containing a short localized message; the existing action icon remains
unchanged. The cloud body and its short head-anchored tail are one geometry, and
the message is centered inside a dedicated safe area with a two-line limit.
Cloud and pet share one transparent companion window, so they move as
one composition with no tracking gap. The window expands toward available screen
space while a toast is visible, then collapses back to pet size. After 90 seconds
of idle time Mori sits down and sleeps; the next Session event or a click/drag
wakes it immediately.

Build with:

```powershell
.\plugins\build-plugin.ps1 pet-notify
```

The helper follows the transparent WPF companion approach used by Sumikko
Mascot. The recolored robot frame set is derived from Herdr Mascot's illustrated
robot pack. See `THIRD-PARTY-NOTICES.md`.
