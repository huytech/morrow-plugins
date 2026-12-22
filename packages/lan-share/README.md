# Morrow LAN Share

Lightweight file and text transfer between Morrow and devices on the same trusted local network.

- Binds one concrete private IPv4 address only while sharing is active.
- Uses a six-digit OTP, an HTTP-only session cookie, and per-IP attempt throttling.
- Creates and shares `%USERPROFILE%\\Downloads\\Morrow Share` automatically, avoiding OneDrive-backed Documents defaults.
- Accepts multi-file uploads from Morrow and the mobile web page. Morrow sends 256 KB chunks and mobile uploads stream directly to disk, so whole files are not retained in memory.
- Limits each upload to 1 GB, rejects path traversal and symlink escape, and keeps existing files by adding a numeric suffix instead of overwriting them.
- Allows authenticated devices to browse folders and download files without rename or delete operations.
- Keeps shared text in memory and clears it when sharing stops.
- Stops automatically after 60 minutes and when the plugin unloads.
