# Morrow Modern Emoji

Standalone Client plugin that supplies a modern color emoji fallback for Morrow on older Windows systems. It changes no agent prompt, model output, Host service, task loop, or Morrow core package.

The plugin ships the official Google Fonts WOFF2 subsets for Noto Color Emoji. CSS `unicode-range` declarations let Chromium load only the subset needed by text currently on screen. Ordinary Vietnamese and Latin text continues to use the configured Morrow text font.

Disable or uninstall the plugin to return immediately to the operating system's emoji coverage.
