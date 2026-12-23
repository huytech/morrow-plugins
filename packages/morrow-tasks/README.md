# Morrow Tasks

Local-first task vault backed by SQLite, optional client-side encrypted Cloudflare synchronization, and agent tools. Task content is ciphertext both locally and in the cloud. Unlocking keeps the master key and decrypted task collection in process memory only; locking clears both and blocks content tools. The plugin remains standalone and does not modify the Morrow core.

Tasks require a due date and may include an optional `HH:mm` due time. Older encrypted or migrated tasks without a time remain valid.

## Lock boundary

- SQLite stores task payloads as AES-GCM ciphertext plus operational sync metadata.
- Lock clears the master key and decrypted task collection from Host memory.
- Content tools return `tasks_locked`; `tasks_sync_status` remains available.
- Prepared ciphertext may still sync while locked. Pulled ciphertext waits for the next unlock before it is applied locally.

## Schema migration

The first successful unlock upgrades plaintext schema 2 to encrypted schema 3. The plugin checkpoints SQLite, writes a timestamped `.bak`, encrypts every row, swaps tables in one transaction, enables secure deletion, and truncates WAL. A failed encryption or transaction leaves schema 2 in place.

Manual Lock and Morrow exit currently clear the key. Timed and Windows-session auto-lock remain separate follow-up work so the plugin does not add a Desktop/core dependency.
