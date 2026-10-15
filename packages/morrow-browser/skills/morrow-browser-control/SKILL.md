---
name: morrow-browser-control
description: Default browser-control skill for Morrow. Use whenever the user asks to use the browser, Chrome, open a website, inspect a web page, or automate a logged-in browser session without explicitly naming another browser integration. Route the work through the mcp__morrow-browser__ tools.
---

# Morrow Browser Control

Use Morrow Browser as the default browser-control surface in this app.

- Use only tools whose names start with `mcp__morrow-browser__` for ordinary browser or Chrome requests.
- Do not invoke `chrome-control`, `control-chrome`, or another browser skill unless the user explicitly names that integration.
- Start with `browser_status`. Use `browser_find_tab` when the user identifies a site or page, otherwise inspect `browser_tabs`.
- Select the best existing tab without activating it. Open a new tab only when no suitable tab exists or the user asks for a new tab.
- Selecting, reading, or finishing work on a tab must not navigate or reload it. Call `browser_navigate` only when the requested destination differs from the tab's current URL.
- Prefer `browser_dom_snapshot` before acting. It returns compact `dom...` refs plus role, name, label, placeholder, test id, geometry, and actionability. Use `browser_snapshot` only when DOM evidence is insufficient.
- Construct locators only from attributes present in the latest snapshot. Prefer test id, label or placeholder, then scoped role plus accessible name.
- Prefer `browser_locate` followed by `browser_click_locator` or `browser_fill_locator`. A locator must resolve to exactly one visible, enabled, unobscured target. Use `withinRef` to scope repeated controls to the correct container.
- When two or more deterministic actions are already known, prefer one `browser_batch` call instead of returning to the model after every click, fill, key press, scroll, wait, or targeted check. Keep `stopOnError` enabled unless later steps are independent.
- `browser_batch` waits for DOM stability after mutating actions and may safely recover a stale `withinRef` only when the unscoped semantic locator still resolves to one actionable target. Inspect every per-step `ok`, `stability`, and `recoveredScope` result.
- Use `browser_click_text` only as a compatibility fallback. Use `browser_click` refs for unnamed controls or when a fresh snapshot proves the exact ref.
- After navigation or an action that changes the page, wait for expected text when possible and take a fresh snapshot.
- Read `changed`, `moved`, the acted-on target, and compact post-action observation. If the expected state did not change, take a fresh DOM snapshot and change strategy. Never claim success only because an input event was dispatched.
- Use `browser_find_text` for targeted checks instead of dumping a full snapshot and searching a spill file.
- When reading older chat history, scroll the message list upward with a negative `deltaY`, confirm `moved: true`, then use `browser_find_text` for the target date or text. Continue only while the scroll position changes.
- Use `browser_drag` only with two refs from the latest snapshot. Verify the source and target are visible before dragging, then inspect the returned observation instead of assuming the drop succeeded.
- Keep the controlled tab in the background unless the user asks to bring it forward.
- Never claim a page was read or changed when the corresponding browser tool failed.
