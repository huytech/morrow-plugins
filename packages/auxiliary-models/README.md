# Morrow Auxiliary Models

Client-only settings for the upstream DSH auxiliary-model service. It selects models already configured in Morrow for session titles, translation, Timeline reports, and Auto Review.

The plugin stores no credentials, starts no Host service, performs no background work, and does not change Agent Loop behavior. Removing it leaves the saved upstream settings in place; clearing a field in the page restores the upstream default.

Morrow supplies all Client APIs at runtime. They are optional peers so installing this plugin never downloads a second copy of Morrow core packages.
