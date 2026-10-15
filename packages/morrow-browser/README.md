# Morrow Browser

Morrow Browser is an optional Morrow plugin that launches a package-local MCP server through Morrow's built-in `@deepseek-ai/dsh-mcp-client`. Its Chrome extension connects automatically and lets the agent list, open, close, and select Chrome tabs before attaching Chrome DevTools Protocol to the selected target.

The plugin registers both the bundled `morrow-browser-control` skill and a system-prompt routing policy. Generic requests such as “use the browser”, “open Chrome”, or “read this website” are routed to Morrow Browser by default instead of an unrelated Chrome-control skill. An explicitly named integration still takes precedence. The policy also forbids navigation merely to select, inspect, or finish work on an existing tab.

## Use

1. Install and enable the plugin in Morrow, then restart if requested.
2. Open Chrome extensions, enable Developer mode, and load the packaged `extension` directory unpacked.
3. The extension connects to the local bridge automatically. The agent may open a new tab or select an existing HTTP(S) tab. The popup only manages the bridge connection; it does not select a tab.

The tools appear in Morrow under the `mcp__morrow-browser__` prefix. The agent can find and control a tab by title or URL without activating it, or open a new foreground or background tab. The 1.0 DOM runtime produces compact per-snapshot refs and supports strict locators by role, accessible name, text, label, placeholder, test id, and scoped container. Locator actions refuse zero, ambiguous, hidden, disabled, or obscured targets and return compact post-action observations. Accessibility refs remain available as a fallback. Typing, key presses, verified scrolling, ref-to-ref dragging, and screenshots use Chrome DevTools Protocol rather than user-gesture-dependent extension APIs. CDP mouse actions render a solid Morrow-accent virtual cursor in the controlled page without moving the user's operating-system pointer.

For deterministic multi-step work, `browser_batch` executes up to 20 click, fill, key, scroll, wait, text-check, or DOM-snapshot steps in one model round trip. Mutating steps wait briefly for DOM stability before continuing. If a scoped locator ref becomes stale, click and fill retry without that scope only when the existing strict locator rules still resolve one safe target.

The bridge listens only on `127.0.0.1`. It accepts WebSocket connections only from a Chrome extension origin. The agent can discover and switch tabs, while the debugger remains attached to only one selected tab at a time. The bridge stops with the plugin's MCP client process.

The default bridge URL is `ws://127.0.0.1:8766`, separate from the original TTG Browser MCP default on port `8765`.

The plugin launches its server with Morrow's bundled Node runtime. A custom `nodeExecutable` may be supplied in the bundle row only for deployments that do not expose that runtime layout.
