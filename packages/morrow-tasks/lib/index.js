import { defineTool } from "@deepseek-ai/dsh-tools";
import { randomBytes, timingSafeEqual, webcrypto } from "node:crypto";
import { credentialRef } from "@deepseek-ai/dsh-credentials";
import { DatabaseSync } from "node:sqlite";
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { Remote, TypertRemoteService, createTypertRemoteInfo } from "@deepseek-ai/dsh-typert-protocol";
import { z } from "zod";
//#region lib/types/cloud.js
const subtle = webcrypto.subtle;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const KDF_ITERATIONS = 6e5;
const CONNECTION_AAD = encoder.encode("morrow-tasks-connection:v1");
const LOCAL_ENVELOPE_AAD = encoder.encode("morrow-tasks-master-key:v1:local");
function encoded(bytes) {
	return Buffer.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)).toString("base64url");
}
function decoded(value) {
	return new Uint8Array(Buffer.from(value, "base64url"));
}
async function request(serverUrl, vaultId, token, path, init = {}) {
	const response = await fetch(new URL(path, `${serverUrl}/`), {
		...init,
		headers: {
			authorization: `Bearer ${token}`,
			"x-vault-id": vaultId,
			...init.body === void 0 ? {} : { "content-type": "application/json" },
			...init.headers
		}
	});
	const body = await response.json();
	if (!response.ok) throw new Error(body.error ?? `cloud_http_${String(response.status)}`);
	return body;
}
async function wrappingKey(password, salt, iterations) {
	const source = await subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveKey"]);
	return await subtle.deriveKey({
		name: "PBKDF2",
		hash: "SHA-256",
		salt,
		iterations
	}, source, {
		name: "AES-GCM",
		length: 256
	}, false, ["encrypt", "decrypt"]);
}
async function wrapMaster(password, master, aad, keyVersion) {
	const salt = randomBytes(16), nonce = randomBytes(12), key = await wrappingKey(password, salt, KDF_ITERATIONS);
	const wrapped = await subtle.encrypt({
		name: "AES-GCM",
		iv: nonce,
		additionalData: aad
	}, key, master);
	return {
		kdfSalt: encoded(salt),
		iterations: KDF_ITERATIONS,
		wrappedKey: encoded(wrapped),
		wrapNonce: encoded(nonce),
		keyVersion
	};
}
async function unwrapMaster(password, envelope, aad) {
	if (envelope.iterations < 21e4 || envelope.iterations > 2e6) throw new Error("unsupported_kdf");
	const key = await wrappingKey(password, decoded(envelope.kdfSalt), envelope.iterations);
	try {
		return new Uint8Array(await subtle.decrypt({
			name: "AES-GCM",
			iv: decoded(envelope.wrapNonce),
			additionalData: aad
		}, key, decoded(envelope.wrappedKey)));
	} catch {
		throw new Error("invalid_master_password");
	}
}
async function encryptConnection(password, payload) {
	if (password.length < 8) throw new Error("master_password_too_short");
	const salt = randomBytes(16), nonce = randomBytes(12), key = await wrappingKey(password, salt, KDF_ITERATIONS);
	const ciphertext = await subtle.encrypt({
		name: "AES-GCM",
		iv: nonce,
		additionalData: CONNECTION_AAD
	}, key, encoder.encode(JSON.stringify(payload)));
	return JSON.stringify({
		format: "morrow-tasks-connection",
		version: 1,
		kdfSalt: encoded(salt),
		iterations: KDF_ITERATIONS,
		nonce: encoded(nonce),
		ciphertext: encoded(ciphertext)
	});
}
async function decryptConnection(password, document) {
	let envelope;
	try {
		envelope = JSON.parse(document);
	} catch {
		throw new Error("connection_file_invalid");
	}
	if (envelope.format !== "morrow-tasks-connection" || envelope.version !== 1 || !Number.isSafeInteger(envelope.iterations) || envelope.iterations < 21e4 || envelope.iterations > 2e6) throw new Error("connection_file_invalid");
	const key = await wrappingKey(password, decoded(envelope.kdfSalt), envelope.iterations);
	let plaintext;
	try {
		plaintext = await subtle.decrypt({
			name: "AES-GCM",
			iv: decoded(envelope.nonce),
			additionalData: CONNECTION_AAD
		}, key, decoded(envelope.ciphertext));
	} catch {
		throw new Error("connection_file_password_invalid");
	}
	const payload = JSON.parse(decoder.decode(plaintext));
	const url = new URL(payload.serverUrl);
	if (url.protocol !== "https:" || !/^[0-9a-f-]{36}$/u.test(payload.vaultId) || typeof payload.token !== "string" || payload.token.length < 32) throw new Error("connection_file_invalid");
	return {
		serverUrl: url.origin,
		vaultId: payload.vaultId,
		token: payload.token
	};
}
var TaskCloud = class {
	store;
	token;
	master;
	keyVersion = 1;
	constructor(store, token) {
		this.store = store;
		this.token = token;
	}
	unlocked() {
		return this.master !== void 0;
	}
	lock() {
		this.master = void 0;
	}
	async unlock(password) {
		const localEnvelope = this.store.localEnvelope();
		let masterBytes = localEnvelope === void 0 ? void 0 : await unwrapMaster(password, localEnvelope, LOCAL_ENVELOPE_AAD);
		let keyVersion = localEnvelope?.keyVersion ?? 1;
		let created = false;
		const config = this.store.cloud(), token = await this.token();
		if ((localEnvelope === void 0 || config?.envelope_configured !== 1) && config?.vault_id != null && token !== void 0) {
			const response = await request(config.server_url, config.vault_id, token, "/v1/vault");
			if (response.envelope === null) {
				masterBytes ??= randomBytes(32);
				const remoteEnvelope = await wrapMaster(password, masterBytes, encoder.encode(`morrow-tasks-master-key:v1:${config.vault_id}`), keyVersion);
				await request(config.server_url, config.vault_id, token, "/v1/vault/envelope", {
					method: "PUT",
					body: JSON.stringify({
						expectedVersion: 0,
						kdfSalt: remoteEnvelope.kdfSalt,
						kdfParams: {
							name: "PBKDF2-SHA256",
							iterations: remoteEnvelope.iterations
						},
						wrappedKey: remoteEnvelope.wrappedKey,
						wrapNonce: remoteEnvelope.wrapNonce,
						keyVersion: remoteEnvelope.keyVersion
					})
				});
				created = true;
			} else {
				if (response.envelope.kdfParams.name !== "PBKDF2-SHA256") throw new Error("unsupported_kdf");
				const remoteEnvelope = {
					kdfSalt: response.envelope.kdfSalt,
					iterations: response.envelope.kdfParams.iterations,
					wrappedKey: response.envelope.wrappedKey,
					wrapNonce: response.envelope.wrapNonce,
					keyVersion: response.envelope.keyVersion
				};
				const remoteBytes = await unwrapMaster(password, remoteEnvelope, encoder.encode(`morrow-tasks-master-key:v1:${config.vault_id}`));
				if (masterBytes !== void 0 && !timingSafeEqual(masterBytes, remoteBytes)) throw new Error("vault_key_mismatch");
				masterBytes = remoteBytes;
				keyVersion = remoteEnvelope.keyVersion;
			}
		}
		masterBytes ??= randomBytes(32);
		if (localEnvelope === void 0) this.store.saveLocalEnvelope(await wrapMaster(password, masterBytes, LOCAL_ENVELOPE_AAD, keyVersion));
		this.master = await subtle.importKey("raw", masterBytes, "AES-GCM", false, ["encrypt", "decrypt"]);
		this.keyVersion = keyVersion;
		let backupPath;
		if (this.store.schemaVersion() < 3) {
			const legacy = this.store.legacyTasks(), records = [], outbox = [];
			for (const task of legacy) {
				records.push(await this.encryptLocal(task, task.deleted, task.remoteRevision, task.dirty));
				if (task.dirty && config?.vault_id != null) outbox.push(await this.encryptRemote(task, task.remoteRevision, task.deleted, config.vault_id));
			}
			backupPath = this.store.migrateLegacy(records, outbox);
		}
		await this.applyPending();
		return {
			envelopeConfigured: config?.vault_id != null,
			created,
			...backupPath === void 0 ? {} : { backupPath }
		};
	}
	async tasks() {
		this.requireUnlocked();
		const values = [];
		for (const record of this.store.encryptedTasks()) if (!record.deleted) values.push(await this.decryptLocal(record));
		return values.sort((left, right) => left.createdAt - right.createdAt);
	}
	async seal(task, deleted, remoteRevision, dirty = true) {
		this.requireUnlocked();
		const local = await this.encryptLocal(task, deleted, remoteRevision, dirty);
		const vaultId = this.store.cloud()?.vault_id;
		const outbox = dirty && vaultId != null ? await this.encryptRemote(task, remoteRevision, deleted, vaultId) : void 0;
		this.store.putEncrypted(local, outbox);
	}
	async prepareOutbox() {
		this.requireUnlocked();
		const vaultId = this.store.cloud()?.vault_id;
		if (vaultId == null) return;
		for (const record of this.store.encryptedTasks()) {
			if (!record.dirty) continue;
			const task = await this.decryptLocal(record);
			this.store.putEncrypted(record, await this.encryptRemote(task, record.remoteRevision, record.deleted, vaultId));
		}
	}
	async sync() {
		const config = this.store.cloud(), token = await this.token();
		if (config?.vault_id == null || token === void 0) throw new Error("cloud_not_configured");
		const pending = this.store.outbox();
		let conflicts = 0;
		if (pending.length > 0) {
			const pushed = await request(config.server_url, config.vault_id, token, "/v1/sync/push", {
				method: "POST",
				body: JSON.stringify({ records: pending })
			});
			for (const accepted of pushed.accepted) this.store.markPushed(accepted.taskId, accepted.revision);
			conflicts = pushed.conflicts.length;
		}
		let cursor = config.cursor, hasMore = true;
		while (hasMore) {
			const pulled = await request(config.server_url, config.vault_id, token, `/v1/sync/pull?cursor=${String(cursor)}&limit=200`);
			for (const record of pulled.records) this.store.queueRemote(record);
			cursor = pulled.cursor;
			hasMore = pulled.hasMore;
		}
		this.store.setCursor(cursor);
		if (this.unlocked()) await this.applyPending();
		return { conflicts };
	}
	async applyPending() {
		this.requireUnlocked();
		for (const remote of this.store.pendingRemote()) {
			const current = this.store.encryptedTask(remote.taskId);
			if (current?.dirty && remote.revision > current.remoteRevision) {
				const original = await this.decryptLocal(current), now = Date.now();
				const copy = {
					...original,
					id: `task_${randomBytes(12).toString("hex")}`,
					title: `${original.title} (conflict copy)`,
					createdAt: now,
					updatedAt: now
				};
				await this.seal(copy, false, 0, true);
			}
			const task = await this.decryptRemote(remote);
			this.store.putEncrypted(await this.encryptLocal(task, remote.deleted, remote.revision, false));
			this.store.clearPendingRemote(remote.taskId, remote.revision);
		}
	}
	async encryptLocal(task, deleted, remoteRevision, dirty) {
		const master = this.requireUnlocked(), nonce = randomBytes(12);
		const aad = encoder.encode(`morrow-tasks-local:v1:${task.id}:${String(this.keyVersion)}`);
		const ciphertext = await subtle.encrypt({
			name: "AES-GCM",
			iv: nonce,
			additionalData: aad
		}, master, encoder.encode(JSON.stringify(task)));
		return {
			id: task.id,
			nonce: encoded(nonce),
			ciphertext: encoded(ciphertext),
			keyVersion: this.keyVersion,
			updatedAt: task.updatedAt,
			deleted,
			remoteRevision,
			dirty
		};
	}
	async decryptLocal(record) {
		const master = this.requireUnlocked();
		const aad = encoder.encode(`morrow-tasks-local:v1:${record.id}:${String(record.keyVersion)}`);
		const plaintext = await subtle.decrypt({
			name: "AES-GCM",
			iv: decoded(record.nonce),
			additionalData: aad
		}, master, decoded(record.ciphertext));
		const task = JSON.parse(decoder.decode(plaintext));
		if (task.id !== record.id) throw new Error("encrypted_task_id_mismatch");
		return task;
	}
	async encryptRemote(task, baseRevision, deleted, vaultId) {
		const master = this.requireUnlocked(), nonce = randomBytes(12), revision = baseRevision + 1;
		const aad = encoder.encode(`${vaultId}:${task.id}:${String(revision)}:${String(this.keyVersion)}`);
		const ciphertext = await subtle.encrypt({
			name: "AES-GCM",
			iv: nonce,
			additionalData: aad
		}, master, encoder.encode(JSON.stringify(task)));
		return {
			taskId: task.id,
			baseRevision,
			keyVersion: this.keyVersion,
			nonce: encoded(nonce),
			ciphertext: encoded(ciphertext),
			updatedAt: task.updatedAt,
			deleted
		};
	}
	async decryptRemote(record) {
		const master = this.requireUnlocked(), vaultId = this.store.cloud()?.vault_id;
		if (vaultId == null) throw new Error("cloud_not_configured");
		const aad = encoder.encode(`${vaultId}:${record.taskId}:${String(record.revision)}:${String(record.keyVersion)}`);
		const plaintext = await subtle.decrypt({
			name: "AES-GCM",
			iv: decoded(record.nonce),
			additionalData: aad
		}, master, decoded(record.ciphertext));
		const task = JSON.parse(decoder.decode(plaintext));
		if (task.id !== record.taskId) throw new Error("encrypted_task_id_mismatch");
		return task;
	}
	requireUnlocked() {
		if (this.master === void 0) throw new Error("tasks_locked");
		return this.master;
	}
};
//#endregion
//#region lib/types/store.js
function defaultDatabasePath() {
	const home = process.env.DSH_HOME;
	if (home === void 0 || home.trim() === "") throw new Error("morrow-tasks requires DSH_HOME");
	return join(resolve(home), "storages", "morrow-tasks", "tasks.sqlite");
}
var TaskStore = class {
	db;
	path;
	version;
	constructor(path = defaultDatabasePath()) {
		this.path = path;
		mkdirSync(dirname(path), { recursive: true });
		this.db = new DatabaseSync(path);
		this.db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON;
      CREATE TABLE IF NOT EXISTS application_meta(application_id TEXT NOT NULL, schema_version INTEGER NOT NULL);
      INSERT INTO application_meta(application_id, schema_version)
        SELECT 'morrow-tasks', 3 WHERE NOT EXISTS (SELECT 1 FROM application_meta);
      CREATE TABLE IF NOT EXISTS cloud_config(
        id INTEGER PRIMARY KEY CHECK(id = 1), server_url TEXT NOT NULL, vault_id TEXT,
        cursor INTEGER NOT NULL DEFAULT 0, last_synced_at INTEGER,
        envelope_configured INTEGER NOT NULL DEFAULT 0, connection_exported INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS vault_envelope(
        id INTEGER PRIMARY KEY CHECK(id = 1), kdf_salt TEXT NOT NULL, iterations INTEGER NOT NULL,
        wrapped_key TEXT NOT NULL, wrap_nonce TEXT NOT NULL, key_version INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sync_outbox(
        task_id TEXT PRIMARY KEY, base_revision INTEGER NOT NULL, key_version INTEGER NOT NULL,
        nonce TEXT NOT NULL, ciphertext TEXT NOT NULL, updated_at INTEGER NOT NULL, deleted INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS pending_remote(
        task_id TEXT PRIMARY KEY, revision INTEGER NOT NULL, key_version INTEGER NOT NULL,
        nonce TEXT NOT NULL, ciphertext TEXT NOT NULL, updated_at INTEGER NOT NULL, deleted INTEGER NOT NULL
      );`);
		const cloudColumns = this.db.prepare("PRAGMA table_info(cloud_config)").all();
		if (!cloudColumns.some((column) => column.name === "envelope_configured")) this.db.exec("ALTER TABLE cloud_config ADD COLUMN envelope_configured INTEGER NOT NULL DEFAULT 0");
		if (!cloudColumns.some((column) => column.name === "connection_exported")) this.db.exec("ALTER TABLE cloud_config ADD COLUMN connection_exported INTEGER NOT NULL DEFAULT 0");
		const application = this.db.prepare("SELECT application_id, schema_version FROM application_meta LIMIT 1").get();
		if (application?.application_id !== "morrow-tasks" || typeof application.schema_version !== "number") throw new Error("morrow-tasks database identity mismatch");
		this.version = application.schema_version;
		if (this.version > 3) throw new Error("morrow-tasks database is newer than this plugin");
		if (this.version === 3) this.createEncryptedTasksTable("tasks");
	}
	close() {
		this.db.close();
	}
	schemaVersion() {
		return this.version;
	}
	legacyTasks() {
		if (this.version >= 3) return [];
		return this.db.prepare("SELECT * FROM tasks ORDER BY created_at").all().map((row) => ({
			id: row.id,
			title: row.title,
			note: row.note,
			due: row.due,
			priority: row.priority,
			category: row.category,
			status: row.status,
			createdAt: row.created_at,
			updatedAt: row.updated_at,
			deleted: row.deleted === 1,
			remoteRevision: row.remote_revision,
			dirty: row.dirty === 1
		}));
	}
	migrateLegacy(records, outbox) {
		if (this.version >= 3) return void 0;
		this.db.exec("PRAGMA wal_checkpoint(FULL)");
		const backupPath = `${this.path}.schema2-${(/* @__PURE__ */ new Date()).toISOString().replaceAll(":", "-").replaceAll(".", "-")}.bak`;
		copyFileSync(this.path, backupPath);
		this.db.exec("BEGIN IMMEDIATE");
		try {
			this.db.exec("DROP TABLE IF EXISTS tasks_v3");
			this.createEncryptedTasksTable("tasks_v3");
			const insertTask = this.db.prepare(`INSERT INTO tasks_v3(id,nonce,ciphertext,key_version,updated_at,deleted,remote_revision,dirty)
        VALUES(?,?,?,?,?,?,?,?)`);
			for (const record of records) insertTask.run(record.id, record.nonce, record.ciphertext, record.keyVersion, record.updatedAt, record.deleted ? 1 : 0, record.remoteRevision, record.dirty ? 1 : 0);
			this.db.exec("DELETE FROM sync_outbox");
			const insertOutbox = this.db.prepare(`INSERT INTO sync_outbox(task_id,base_revision,key_version,nonce,ciphertext,updated_at,deleted)
        VALUES(?,?,?,?,?,?,?)`);
			for (const record of outbox) insertOutbox.run(record.taskId, record.baseRevision, record.keyVersion, record.nonce, record.ciphertext, record.updatedAt, record.deleted ? 1 : 0);
			this.db.exec("DROP TABLE tasks; ALTER TABLE tasks_v3 RENAME TO tasks;");
			this.createEncryptedIndexes();
			this.db.prepare("UPDATE application_meta SET schema_version = 3 WHERE application_id = ?").run("morrow-tasks");
			this.db.exec("COMMIT");
			this.db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
			this.version = 3;
			return backupPath;
		} catch (error) {
			this.db.exec("ROLLBACK");
			throw error;
		}
	}
	encryptedTasks() {
		this.requireEncrypted();
		return this.db.prepare("SELECT * FROM tasks ORDER BY updated_at").all().map(encryptedTask);
	}
	encryptedTask(id) {
		this.requireEncrypted();
		const row = this.db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
		return row === void 0 ? void 0 : encryptedTask(row);
	}
	putEncrypted(record, outbox) {
		this.requireEncrypted();
		this.db.exec("BEGIN IMMEDIATE");
		try {
			this.db.prepare(`INSERT INTO tasks(id,nonce,ciphertext,key_version,updated_at,deleted,remote_revision,dirty)
        VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET nonce=excluded.nonce,ciphertext=excluded.ciphertext,
        key_version=excluded.key_version,updated_at=excluded.updated_at,deleted=excluded.deleted,
        remote_revision=excluded.remote_revision,dirty=excluded.dirty`).run(record.id, record.nonce, record.ciphertext, record.keyVersion, record.updatedAt, record.deleted ? 1 : 0, record.remoteRevision, record.dirty ? 1 : 0);
			if (outbox !== void 0) this.putOutboxStatement(outbox);
			else this.db.prepare("DELETE FROM sync_outbox WHERE task_id = ?").run(record.id);
			this.db.exec("COMMIT");
		} catch (error) {
			this.db.exec("ROLLBACK");
			throw error;
		}
	}
	outbox() {
		return this.db.prepare("SELECT * FROM sync_outbox ORDER BY updated_at LIMIT 100").all().map((row) => ({
			taskId: row.task_id,
			baseRevision: row.base_revision,
			keyVersion: row.key_version,
			nonce: row.nonce,
			ciphertext: row.ciphertext,
			updatedAt: row.updated_at,
			deleted: row.deleted === 1
		}));
	}
	markPushed(id, revision) {
		this.db.exec("BEGIN IMMEDIATE");
		try {
			const outbox = this.db.prepare("SELECT base_revision FROM sync_outbox WHERE task_id = ?").get(id);
			if (outbox !== void 0 && outbox.base_revision + 1 === revision) {
				this.db.prepare("DELETE FROM sync_outbox WHERE task_id = ?").run(id);
				this.db.prepare("UPDATE tasks SET remote_revision = ?, dirty = 0 WHERE id = ?").run(revision, id);
			}
			this.db.exec("COMMIT");
		} catch (error) {
			this.db.exec("ROLLBACK");
			throw error;
		}
	}
	queueRemote(record) {
		this.db.prepare(`INSERT INTO pending_remote(task_id,revision,key_version,nonce,ciphertext,updated_at,deleted)
      VALUES(?,?,?,?,?,?,?) ON CONFLICT(task_id) DO UPDATE SET revision=excluded.revision,key_version=excluded.key_version,
      nonce=excluded.nonce,ciphertext=excluded.ciphertext,updated_at=excluded.updated_at,deleted=excluded.deleted
      WHERE excluded.revision > pending_remote.revision`).run(record.taskId, record.revision, record.keyVersion, record.nonce, record.ciphertext, record.updatedAt, record.deleted ? 1 : 0);
	}
	pendingRemote() {
		return this.db.prepare("SELECT * FROM pending_remote ORDER BY revision").all().map((row) => ({
			taskId: row.task_id,
			revision: row.revision,
			keyVersion: row.key_version,
			nonce: row.nonce,
			ciphertext: row.ciphertext,
			updatedAt: row.updated_at,
			deleted: row.deleted === 1
		}));
	}
	clearPendingRemote(id, revision) {
		this.db.prepare("DELETE FROM pending_remote WHERE task_id = ? AND revision = ?").run(id, revision);
	}
	localEnvelope() {
		const row = this.db.prepare("SELECT kdf_salt,iterations,wrapped_key,wrap_nonce,key_version FROM vault_envelope WHERE id=1").get();
		return row === void 0 ? void 0 : {
			kdfSalt: row.kdf_salt,
			iterations: row.iterations,
			wrappedKey: row.wrapped_key,
			wrapNonce: row.wrap_nonce,
			keyVersion: row.key_version
		};
	}
	saveLocalEnvelope(envelope) {
		this.db.prepare(`INSERT INTO vault_envelope(id,kdf_salt,iterations,wrapped_key,wrap_nonce,key_version) VALUES(1,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET kdf_salt=excluded.kdf_salt,iterations=excluded.iterations,
      wrapped_key=excluded.wrapped_key,wrap_nonce=excluded.wrap_nonce,key_version=excluded.key_version`).run(envelope.kdfSalt, envelope.iterations, envelope.wrappedKey, envelope.wrapNonce, envelope.keyVersion);
	}
	cloud() {
		return this.db.prepare("SELECT server_url,vault_id,cursor,last_synced_at,envelope_configured,connection_exported FROM cloud_config WHERE id=1").get();
	}
	configure(input) {
		this.db.prepare(`INSERT INTO cloud_config(id,server_url,vault_id,cursor,last_synced_at,envelope_configured,connection_exported) VALUES(1,?,?,0,NULL,0,0)
      ON CONFLICT(id) DO UPDATE SET server_url=excluded.server_url,vault_id=excluded.vault_id,
        cursor=CASE WHEN cloud_config.vault_id=excluded.vault_id THEN cloud_config.cursor ELSE 0 END,
        last_synced_at=CASE WHEN cloud_config.vault_id=excluded.vault_id THEN cloud_config.last_synced_at ELSE NULL END,
        envelope_configured=CASE WHEN cloud_config.vault_id=excluded.vault_id THEN cloud_config.envelope_configured ELSE 0 END,
        connection_exported=CASE WHEN cloud_config.vault_id=excluded.vault_id THEN cloud_config.connection_exported ELSE 0 END`).run(input.serverUrl, input.vaultId);
	}
	setEnvelopeConfigured(value) {
		this.db.prepare("UPDATE cloud_config SET envelope_configured=? WHERE id=1").run(value ? 1 : 0);
	}
	setConnectionExported(value) {
		this.db.prepare("UPDATE cloud_config SET connection_exported=? WHERE id=1").run(value ? 1 : 0);
	}
	setCursor(cursor, lastSyncedAt = Date.now()) {
		this.db.prepare("UPDATE cloud_config SET cursor=?, last_synced_at=? WHERE id=1").run(cursor, lastSyncedAt);
	}
	createEncryptedTasksTable(table) {
		this.db.exec(`CREATE TABLE IF NOT EXISTS ${table}(
      id TEXT PRIMARY KEY, nonce TEXT NOT NULL, ciphertext TEXT NOT NULL, key_version INTEGER NOT NULL,
      updated_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0,
      remote_revision INTEGER NOT NULL DEFAULT 0, dirty INTEGER NOT NULL DEFAULT 1
    );`);
		if (table === "tasks") this.createEncryptedIndexes();
	}
	createEncryptedIndexes() {
		this.db.exec(`CREATE INDEX IF NOT EXISTS idx_tasks_dirty ON tasks(dirty, updated_at);
      CREATE INDEX IF NOT EXISTS idx_tasks_updated ON tasks(updated_at);`);
	}
	putOutboxStatement(record) {
		this.db.prepare(`INSERT INTO sync_outbox(task_id,base_revision,key_version,nonce,ciphertext,updated_at,deleted)
      VALUES(?,?,?,?,?,?,?) ON CONFLICT(task_id) DO UPDATE SET base_revision=excluded.base_revision,key_version=excluded.key_version,
      nonce=excluded.nonce,ciphertext=excluded.ciphertext,updated_at=excluded.updated_at,deleted=excluded.deleted`).run(record.taskId, record.baseRevision, record.keyVersion, record.nonce, record.ciphertext, record.updatedAt, record.deleted ? 1 : 0);
	}
	requireEncrypted() {
		if (this.version !== 3) throw new Error("tasks_migration_required");
	}
};
function encryptedTask(row) {
	return {
		id: row.id,
		nonce: row.nonce,
		ciphertext: row.ciphertext,
		keyVersion: row.key_version,
		updatedAt: row.updated_at,
		deleted: row.deleted === 1,
		remoteRevision: row.remote_revision,
		dirty: row.dirty === 1
	};
}
//#endregion
//#region lib/types/controller.js
const TOKEN = credentialRef("MORROW_TASKS_SYNC_TOKEN");
var TasksController = class {
	ctx;
	store = new TaskStore();
	cloud;
	revision = 0;
	phase;
	envelopeConfigured;
	error;
	tasks = [];
	listeners = /* @__PURE__ */ new Set();
	syncQueue = Promise.resolve();
	constructor(ctx) {
		this.ctx = ctx;
		this.cloud = new TaskCloud(this.store, async () => (await this.ctx.credentials.resolve(TOKEN))?.value);
		const config = this.store.cloud();
		this.phase = config?.vault_id == null ? "unconfigured" : "locked";
		this.envelopeConfigured = config?.envelope_configured === 1;
	}
	close() {
		this.tasks = [];
		this.cloud.lock();
		this.store.close();
	}
	snapshot() {
		const config = this.store.cloud(), locked = !this.cloud.unlocked();
		return {
			revision: this.revision,
			locked,
			tasks: locked ? [] : this.tasks,
			cloud: {
				phase: this.phase,
				serverUrl: config?.server_url ?? "https://morrow-tasks-cloud.huynp-dev.workers.dev",
				...config?.vault_id == null ? {} : { vaultId: config.vault_id },
				tokenConfigured: config?.vault_id != null,
				envelopeConfigured: this.envelopeConfigured,
				connectionExported: config?.connection_exported === 1,
				...config?.last_synced_at == null ? {} : { lastSyncedAt: config.last_synced_at },
				...this.error === void 0 ? {} : { error: this.error }
			}
		};
	}
	changed() {
		this.revision += 1;
		for (const listener of this.listeners) listener();
		return this.snapshot();
	}
	waitForChange(revision, signal) {
		if (revision !== this.revision) return Promise.resolve(this.snapshot());
		return new Promise((resolve, reject) => {
			const done = () => {
				cleanup();
				resolve(this.snapshot());
			};
			const aborted = () => {
				cleanup();
				reject(signal.reason ?? /* @__PURE__ */ new Error("aborted"));
			};
			const cleanup = () => {
				this.listeners.delete(done);
				signal.removeEventListener("abort", aborted);
			};
			this.listeners.add(done);
			signal.addEventListener("abort", aborted, { once: true });
		});
	}
	async configure(input) {
		const url = new URL(input.serverUrl);
		if (url.protocol !== "https:" || url.username !== "" || url.password !== "") throw new Error("Cloud server must be an HTTPS URL");
		if (!/^[0-9a-f-]{36}$/u.test(input.vaultId)) throw new Error("Vault ID is invalid");
		if (input.token !== void 0 && input.token.trim() !== "") await this.ctx.credentials.set(TOKEN, input.token.trim());
		if (await this.ctx.credentials.resolve(TOKEN) === void 0) throw new Error("Sync token is required");
		this.tasks = [];
		this.cloud.lock();
		this.store.configure({
			serverUrl: url.origin,
			vaultId: input.vaultId.trim()
		});
		this.phase = "locked";
		this.envelopeConfigured = this.store.cloud()?.envelope_configured === 1;
		this.error = void 0;
		return this.changed();
	}
	async unlock(password) {
		if (password.length < 8) throw new Error("Master password must contain at least 8 characters");
		this.phase = "connecting";
		this.error = void 0;
		this.changed();
		try {
			const result = await this.cloud.unlock(password);
			this.envelopeConfigured = result.envelopeConfigured || this.store.cloud()?.envelope_configured === 1;
			if (result.envelopeConfigured) this.store.setEnvelopeConfigured(true);
			await this.cloud.prepareOutbox();
			this.tasks = await this.cloud.tasks();
			this.phase = this.store.cloud()?.vault_id == null ? "unconfigured" : "connected";
			this.changed();
			if (this.store.cloud()?.vault_id != null) await this.sync();
			return this.snapshot();
		} catch (error) {
			this.tasks = [];
			this.cloud.lock();
			this.phase = "error";
			this.error = error instanceof Error ? error.message : String(error);
			this.changed();
			throw error;
		}
	}
	lock() {
		this.tasks = [];
		this.cloud.lock();
		this.phase = this.store.cloud()?.vault_id == null ? "unconfigured" : "locked";
		this.error = void 0;
		return this.changed();
	}
	async exportConnection(password) {
		const config = this.store.cloud(), token = await this.ctx.credentials.resolve(TOKEN);
		if (config?.vault_id == null || token === void 0 || !this.cloud.unlocked() || !this.envelopeConfigured) throw new Error("cloud_must_be_unlocked_for_export");
		await this.cloud.unlock(password);
		const document = await encryptConnection(password, {
			serverUrl: config.server_url,
			vaultId: config.vault_id,
			token: token.value
		});
		this.store.setConnectionExported(true);
		this.changed();
		return document;
	}
	async importConnection(document, password) {
		const payload = await decryptConnection(password, document);
		await this.configure(payload);
		await this.unlock(password);
		this.store.setConnectionExported(true);
		return this.changed();
	}
	async save(draft) {
		this.requireUnlocked();
		const title = draft.title.trim();
		if (title.length < 1 || title.length > 160) throw new Error("task_title_invalid");
		if (draft.note.length > 1e4) throw new Error("task_note_too_long");
		if (!/^\d{4}-\d{2}-\d{2}$/u.test(draft.due)) throw new Error("task_due_invalid");
		if (draft.dueTime !== void 0 && draft.dueTime !== "" && !/^(?:[01]\d|2[0-3]):[0-5]\d$/u.test(draft.dueTime)) throw new Error("task_due_time_invalid");
		const existing = draft.id === void 0 ? void 0 : this.tasks.find((task) => task.id === draft.id);
		if (draft.id !== void 0 && existing === void 0) throw new Error("task_not_found");
		const now = Date.now(), id = existing?.id ?? `task_${randomBytes(12).toString("hex")}`;
		const dueTime = draft.dueTime === void 0 ? existing?.dueTime : draft.dueTime;
		const task = {
			id,
			title,
			note: draft.note,
			due: draft.due,
			...dueTime === void 0 || dueTime === "" ? {} : { dueTime },
			priority: draft.priority,
			category: draft.category,
			status: existing?.status ?? "open",
			createdAt: existing?.createdAt ?? now,
			updatedAt: now
		};
		const remoteRevision = this.store.encryptedTask(id)?.remoteRevision ?? 0;
		await this.cloud.seal(task, false, remoteRevision);
		this.tasks = existing === void 0 ? [...this.tasks, task] : this.tasks.map((value) => value.id === id ? task : value);
		const result = this.changed();
		this.scheduleSync();
		return result;
	}
	async setStatus(id, status) {
		this.requireUnlocked();
		const existing = this.tasks.find((task) => task.id === id);
		if (existing === void 0) throw new Error("task_not_found");
		const task = {
			...existing,
			status,
			updatedAt: Date.now()
		};
		await this.cloud.seal(task, false, this.store.encryptedTask(id)?.remoteRevision ?? 0);
		this.tasks = this.tasks.map((value) => value.id === id ? task : value);
		const result = this.changed();
		this.scheduleSync();
		return result;
	}
	async delete(id) {
		this.requireUnlocked();
		const existing = this.tasks.find((task) => task.id === id);
		if (existing === void 0) throw new Error("task_not_found");
		const task = {
			...existing,
			updatedAt: Date.now()
		};
		await this.cloud.seal(task, true, this.store.encryptedTask(id)?.remoteRevision ?? 0);
		this.tasks = this.tasks.filter((value) => value.id !== id);
		const result = this.changed();
		this.scheduleSync();
		return result;
	}
	async sync() {
		const operation = this.syncQueue.then(async () => {
			const unlocked = this.cloud.unlocked();
			this.phase = "syncing";
			this.error = void 0;
			this.changed();
			try {
				const result = await this.cloud.sync();
				if (unlocked) this.tasks = await this.cloud.tasks();
				this.phase = unlocked ? "connected" : "locked";
				if (result.conflicts > 0) this.error = `${String(result.conflicts)} conflict requires unlock`;
			} catch (error) {
				this.phase = "error";
				this.error = error instanceof Error ? error.message : String(error);
				throw error;
			} finally {
				this.changed();
			}
		});
		this.syncQueue = operation.then(() => {}, () => {});
		await operation;
		return this.snapshot();
	}
	scheduleSync() {
		if (this.cloud.unlocked() && this.store.cloud()?.vault_id != null) this.sync().catch(() => {});
	}
	requireUnlocked() {
		if (!this.cloud.unlocked()) throw new Error("tasks_locked");
	}
};
//#endregion
//#region lib/types/client/tasks-remote.js
const task = z.strictObject({
	id: z.string(),
	title: z.string(),
	note: z.string(),
	due: z.string(),
	dueTime: z.string().optional(),
	priority: z.enum([
		"high",
		"medium",
		"low"
	]),
	category: z.enum([
		"work",
		"personal",
		"learning"
	]),
	status: z.enum(["open", "completed"]),
	createdAt: z.number(),
	updatedAt: z.number()
});
const cloud = z.strictObject({
	phase: z.enum([
		"unconfigured",
		"locked",
		"connecting",
		"connected",
		"syncing",
		"error"
	]),
	serverUrl: z.string(),
	vaultId: z.string().optional(),
	tokenConfigured: z.boolean(),
	envelopeConfigured: z.boolean(),
	connectionExported: z.boolean(),
	lastSyncedAt: z.number().optional(),
	error: z.string().optional()
});
const snapshot = z.strictObject({
	revision: z.number().int().nonnegative(),
	locked: z.boolean(),
	tasks: z.array(task),
	cloud
});
const snapshotCodec = {
	mode: "strict",
	typeSymbol: "@huytech/morrow-tasks/client#TasksSnapshot",
	create: () => snapshot,
	jsonSchema: {
		type: "object",
		properties: {
			revision: { type: "number" },
			locked: { type: "boolean" },
			tasks: { type: "array" },
			cloud: { type: "object" }
		},
		required: [
			"revision",
			"locked",
			"tasks",
			"cloud"
		],
		additionalProperties: true
	}
};
const stringCodec = {
	mode: "strict",
	typeSymbol: "string",
	create: () => z.string(),
	jsonSchema: { type: "string" }
};
const statusCodec = {
	mode: "strict",
	typeSymbol: "TaskStatus",
	create: () => z.enum(["open", "completed"]),
	jsonSchema: {
		type: "string",
		enum: ["open", "completed"]
	}
};
const draftSchema = z.strictObject({
	id: z.string().optional(),
	title: z.string(),
	note: z.string(),
	due: z.string(),
	dueTime: z.string().optional(),
	priority: z.enum([
		"high",
		"medium",
		"low"
	]),
	category: z.enum([
		"work",
		"personal",
		"learning"
	])
});
const draftCodec = {
	mode: "strict",
	typeSymbol: "TaskDraft",
	create: () => draftSchema,
	jsonSchema: {
		type: "object",
		properties: {
			id: { type: "string" },
			title: { type: "string" },
			note: { type: "string" },
			due: { type: "string" },
			dueTime: { type: "string" },
			priority: { type: "string" },
			category: { type: "string" }
		},
		required: [
			"title",
			"note",
			"due",
			"priority",
			"category"
		],
		additionalProperties: false
	}
};
const configSchema = z.strictObject({
	serverUrl: z.string(),
	vaultId: z.string(),
	token: z.string().optional()
});
const configCodec = {
	mode: "strict",
	typeSymbol: "CloudConfigurationInput",
	create: () => configSchema,
	jsonSchema: {
		type: "object",
		properties: {
			serverUrl: { type: "string" },
			vaultId: { type: "string" },
			token: { type: "string" }
		},
		required: ["serverUrl", "vaultId"],
		additionalProperties: false
	}
};
const tasksRemote = createTypertRemoteInfo({
	package: "@huytech/morrow-tasks",
	methods: {
		"morrowTasks/watch": {
			service: "morrowTasks",
			mode: "stream",
			invocation: { kind: "direct" },
			parameters: [],
			cancellation: { parameter: "signal" },
			result: snapshotCodec
		},
		"morrowTasks/save": {
			service: "morrowTasks",
			invocation: { kind: "direct" },
			parameters: [{
				name: "draft",
				source: "json",
				codec: draftCodec,
				strictCodec: draftCodec
			}],
			result: snapshotCodec
		},
		"morrowTasks/setStatus": {
			service: "morrowTasks",
			invocation: { kind: "direct" },
			parameters: [{
				name: "id",
				source: "json",
				codec: stringCodec,
				strictCodec: stringCodec
			}, {
				name: "status",
				source: "json",
				codec: statusCodec,
				strictCodec: statusCodec
			}],
			result: snapshotCodec
		},
		"morrowTasks/delete": {
			service: "morrowTasks",
			invocation: { kind: "direct" },
			parameters: [{
				name: "id",
				source: "json",
				codec: stringCodec,
				strictCodec: stringCodec
			}],
			result: snapshotCodec
		},
		"morrowTasks/configure": {
			service: "morrowTasks",
			invocation: { kind: "direct" },
			parameters: [{
				name: "input",
				source: "json",
				codec: configCodec,
				strictCodec: configCodec
			}],
			result: snapshotCodec
		},
		"morrowTasks/unlock": {
			service: "morrowTasks",
			invocation: { kind: "direct" },
			parameters: [{
				name: "password",
				source: "json",
				codec: stringCodec,
				strictCodec: stringCodec
			}],
			result: snapshotCodec
		},
		"morrowTasks/lock": {
			service: "morrowTasks",
			invocation: { kind: "direct" },
			parameters: [],
			result: snapshotCodec
		},
		"morrowTasks/sync": {
			service: "morrowTasks",
			invocation: { kind: "direct" },
			parameters: [],
			result: snapshotCodec
		},
		"morrowTasks/exportConnection": {
			service: "morrowTasks",
			invocation: { kind: "direct" },
			parameters: [{
				name: "password",
				source: "json",
				codec: stringCodec,
				strictCodec: stringCodec
			}],
			result: stringCodec
		},
		"morrowTasks/importConnection": {
			service: "morrowTasks",
			invocation: { kind: "direct" },
			parameters: [{
				name: "document",
				source: "json",
				codec: stringCodec,
				strictCodec: stringCodec
			}, {
				name: "password",
				source: "json",
				codec: stringCodec,
				strictCodec: stringCodec
			}],
			result: snapshotCodec
		}
	}
}, z);
//#endregion
//#region lib/types/remote.js
var __runInitializers = function(thisArg, initializers, value) {
	var useValue = arguments.length > 2;
	for (var i = 0; i < initializers.length; i++) value = useValue ? initializers[i].call(thisArg, value) : initializers[i].call(thisArg);
	return useValue ? value : void 0;
};
var __esDecorate = function(ctor, descriptorIn, decorators, contextIn, initializers, extraInitializers) {
	function accept(f) {
		if (f !== void 0 && typeof f !== "function") throw new TypeError("Function expected");
		return f;
	}
	var kind = contextIn.kind, key = kind === "getter" ? "get" : kind === "setter" ? "set" : "value";
	var target = !descriptorIn && ctor ? contextIn["static"] ? ctor : ctor.prototype : null;
	var descriptor = descriptorIn || (target ? Object.getOwnPropertyDescriptor(target, contextIn.name) : {});
	var _, done = false;
	for (var i = decorators.length - 1; i >= 0; i--) {
		var context = {};
		for (var p in contextIn) context[p] = p === "access" ? {} : contextIn[p];
		for (var p in contextIn.access) context.access[p] = contextIn.access[p];
		context.addInitializer = function(f) {
			if (done) throw new TypeError("Cannot add initializers after decoration has completed");
			extraInitializers.push(accept(f || null));
		};
		var result = (0, decorators[i])(kind === "accessor" ? {
			get: descriptor.get,
			set: descriptor.set
		} : descriptor[key], context);
		if (kind === "accessor") {
			if (result === void 0) continue;
			if (result === null || typeof result !== "object") throw new TypeError("Object expected");
			if (_ = accept(result.get)) descriptor.get = _;
			if (_ = accept(result.set)) descriptor.set = _;
			if (_ = accept(result.init)) initializers.unshift(_);
		} else if (_ = accept(result)) if (kind === "field") initializers.unshift(_);
		else descriptor[key] = _;
	}
	if (target) Object.defineProperty(target, contextIn.name, descriptor);
	done = true;
};
const TASKS_TYPERT = {
	package: "@huytech/morrow-tasks",
	face: "host",
	schemas: [],
	model: {
		services: [],
		events: [],
		objects: []
	},
	invocations: tasksRemote.descriptors
};
let TasksRemoteService = (() => {
	let _classSuper = TypertRemoteService;
	let _instanceExtraInitializers = [];
	let _watch_decorators;
	let _save_decorators;
	let _setStatus_decorators;
	let _delete_decorators;
	let _configure_decorators;
	let _unlock_decorators;
	let _lock_decorators;
	let _sync_decorators;
	let _exportConnection_decorators;
	let _importConnection_decorators;
	return class TasksRemoteService extends _classSuper {
		static {
			const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
			_watch_decorators = [Remote({ mode: "stream" })];
			_save_decorators = [Remote];
			_setStatus_decorators = [Remote];
			_delete_decorators = [Remote];
			_configure_decorators = [Remote];
			_unlock_decorators = [Remote];
			_lock_decorators = [Remote];
			_sync_decorators = [Remote];
			_exportConnection_decorators = [Remote];
			_importConnection_decorators = [Remote];
			__esDecorate(this, null, _watch_decorators, {
				kind: "method",
				name: "watch",
				static: false,
				private: false,
				access: {
					has: (obj) => "watch" in obj,
					get: (obj) => obj.watch
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _save_decorators, {
				kind: "method",
				name: "save",
				static: false,
				private: false,
				access: {
					has: (obj) => "save" in obj,
					get: (obj) => obj.save
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _setStatus_decorators, {
				kind: "method",
				name: "setStatus",
				static: false,
				private: false,
				access: {
					has: (obj) => "setStatus" in obj,
					get: (obj) => obj.setStatus
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _delete_decorators, {
				kind: "method",
				name: "delete",
				static: false,
				private: false,
				access: {
					has: (obj) => "delete" in obj,
					get: (obj) => obj.delete
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _configure_decorators, {
				kind: "method",
				name: "configure",
				static: false,
				private: false,
				access: {
					has: (obj) => "configure" in obj,
					get: (obj) => obj.configure
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _unlock_decorators, {
				kind: "method",
				name: "unlock",
				static: false,
				private: false,
				access: {
					has: (obj) => "unlock" in obj,
					get: (obj) => obj.unlock
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _lock_decorators, {
				kind: "method",
				name: "lock",
				static: false,
				private: false,
				access: {
					has: (obj) => "lock" in obj,
					get: (obj) => obj.lock
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _sync_decorators, {
				kind: "method",
				name: "sync",
				static: false,
				private: false,
				access: {
					has: (obj) => "sync" in obj,
					get: (obj) => obj.sync
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _exportConnection_decorators, {
				kind: "method",
				name: "exportConnection",
				static: false,
				private: false,
				access: {
					has: (obj) => "exportConnection" in obj,
					get: (obj) => obj.exportConnection
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _importConnection_decorators, {
				kind: "method",
				name: "importConnection",
				static: false,
				private: false,
				access: {
					has: (obj) => "importConnection" in obj,
					get: (obj) => obj.importConnection
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			if (_metadata) Object.defineProperty(this, Symbol.metadata, {
				enumerable: true,
				configurable: true,
				writable: true,
				value: _metadata
			});
		}
		controller = __runInitializers(this, _instanceExtraInitializers);
		constructor(ctx, controller) {
			super(ctx, "morrowTasks");
			this.controller = controller;
		}
		async *watch(signal) {
			let snapshot = this.controller.snapshot();
			while (!signal.aborted) {
				yield snapshot;
				snapshot = await this.controller.waitForChange(snapshot.revision, signal);
			}
		}
		save(draft) {
			return this.controller.save(draft);
		}
		setStatus(id, status) {
			return this.controller.setStatus(id, status);
		}
		delete(id) {
			return this.controller.delete(id);
		}
		configure(input) {
			return this.controller.configure(input);
		}
		unlock(password) {
			return this.controller.unlock(password);
		}
		lock() {
			return this.controller.lock();
		}
		sync() {
			return this.controller.sync();
		}
		exportConnection(password) {
			return this.controller.exportConnection(password);
		}
		importConnection(document, password) {
			return this.controller.importConnection(document, password);
		}
	};
})();
//#endregion
//#region lib/types/index.js
const name = "morrow-tasks";
const inject = [
	"credentials",
	"tools",
	"typert"
];
const output = {
	schema: {
		type: "object",
		additionalProperties: true
	},
	render: (_args, value) => [{
		type: "text",
		text: JSON.stringify(value)
	}]
};
function wire(value) {
	return JSON.parse(JSON.stringify(value));
}
function apply(ctx) {
	const controller = new TasksController(ctx);
	ctx.effect(() => ctx.typert.register(TASKS_TYPERT), "morrow-tasks: remote contract");
	new TasksRemoteService(ctx, controller);
	ctx.effect(() => () => {
		controller.close();
	}, "morrow-tasks: sqlite and master key");
	const register = (tool) => ctx.effect(() => ctx.tools.register(tool), `morrow-tasks: ${tool.name}`);
	register(defineTool({
		name: "tasks_list",
		deferLoading: true,
		host: "independent",
		description: "List the user’s Morrow tasks only while the encrypted task vault is unlocked. If it is locked, report tasks_locked and ask the user to unlock Tasks in Morrow.",
		parameters: {
			status: {
				type: "string",
				enum: ["open", "completed"]
			},
			due: { type: "string" }
		},
		output,
		execute: async (args) => {
			const snapshot = controller.snapshot();
			if (snapshot.locked) throw new Error("tasks_locked");
			return wire({
				tasks: snapshot.tasks.filter((task) => (args.status === void 0 || task.status === args.status) && (args.due === void 0 || task.due === args.due)),
				cloud: snapshot.cloud
			});
		}
	}));
	register(defineTool({
		name: "tasks_sync_status",
		deferLoading: true,
		host: "independent",
		description: "Report whether Morrow Tasks cloud sync is unconfigured, locked, connected, syncing, or in error. This tool does not unlock cloud or expose credentials.",
		parameters: {},
		output,
		execute: async () => wire({ cloud: controller.snapshot().cloud })
	}));
	register(defineTool({
		name: "tasks_create",
		deferLoading: true,
		host: "independent",
		description: "Create a Morrow task only when the user explicitly asks to add, track, remember as a task, or schedule work. The encrypted task vault must be unlocked; never claim a task was saved after tasks_locked.",
		parameters: {
			title: {
				type: "string",
				required: true
			},
			note: { type: "string" },
			due: {
				type: "string",
				required: true
			},
			dueTime: { type: "string" },
			priority: {
				type: "string",
				enum: [
					"high",
					"medium",
					"low"
				]
			},
			category: {
				type: "string",
				enum: [
					"work",
					"personal",
					"learning"
				]
			}
		},
		output,
		execute: async (args) => wire(controller.save({
			title: String(args.title),
			note: String(args.note ?? ""),
			due: String(args.due),
			...args.dueTime === void 0 ? {} : { dueTime: String(args.dueTime) },
			priority: args.priority ?? "medium",
			category: args.category ?? "work"
		}))
	}));
	register(defineTool({
		name: "tasks_update",
		deferLoading: true,
		host: "independent",
		description: "Update one task after the user identifies it clearly. If several tasks could match, list them and ask instead of guessing. The encrypted task vault must be unlocked.",
		parameters: {
			id: {
				type: "string",
				required: true
			},
			title: {
				type: "string",
				required: true
			},
			note: { type: "string" },
			due: {
				type: "string",
				required: true
			},
			dueTime: { type: "string" },
			priority: {
				type: "string",
				required: true,
				enum: [
					"high",
					"medium",
					"low"
				]
			},
			category: {
				type: "string",
				required: true,
				enum: [
					"work",
					"personal",
					"learning"
				]
			}
		},
		output,
		execute: async (args) => wire(controller.save({
			id: String(args.id),
			title: String(args.title),
			note: String(args.note ?? ""),
			due: String(args.due),
			...args.dueTime === void 0 ? {} : { dueTime: String(args.dueTime) },
			priority: args.priority,
			category: args.category
		}))
	}));
	register(defineTool({
		name: "tasks_complete",
		deferLoading: true,
		host: "independent",
		description: "Mark one clearly identified task complete or reopen it, only at the user’s request. The encrypted task vault must be unlocked.",
		parameters: {
			id: {
				type: "string",
				required: true
			},
			completed: {
				type: "boolean",
				required: true
			}
		},
		output,
		execute: async (args) => wire(controller.setStatus(String(args.id), args.completed === true ? "completed" : "open"))
	}));
	register(defineTool({
		name: "tasks_delete",
		deferLoading: true,
		host: "independent",
		description: "Delete one clearly identified task only when the user explicitly asks to delete it. This is destructive, requires an unlocked task vault, and should not be inferred.",
		parameters: { id: {
			type: "string",
			required: true
		} },
		output,
		execute: async (args) => wire(controller.delete(String(args.id)))
	}));
}
//#endregion
export { apply, inject, name };
