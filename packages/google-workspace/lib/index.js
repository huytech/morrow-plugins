import z from "@deepseek-ai/schemastery";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { CodeChallengeMethod, OAuth2Client } from "google-auth-library";
import { credentialKey } from "@deepseek-ai/dsh-credentials";
import { defineTool } from "@deepseek-ai/dsh-tools";
//#region lib/types/config.js
const Config = z.object({
	oauthFileName: z.string().default("").volatile(),
	projectId: z.string().default("").volatile(),
	clientId: z.string().default("").volatile(),
	clientSecret: z.string().default("").volatile(),
	authUri: z.string().default("https://accounts.google.com/o/oauth2/auth").volatile(),
	tokenUri: z.string().default("https://oauth2.googleapis.com/token").volatile(),
	permissionMode: z.string().default("read-only").volatile(),
	gmailEnabled: z.boolean().default(true).volatile(),
	calendarEnabled: z.boolean().default(true).volatile(),
	driveEnabled: z.boolean().default(true).volatile(),
	contactsEnabled: z.boolean().default(true).volatile(),
	tasksEnabled: z.boolean().default(true).volatile(),
	maxItems: z.number().min(1).max(200).default(50).volatile(),
	maxTextChars: z.number().min(1e3).max(2e5).default(3e4).volatile()
});
function validateConfig(config) {
	if (config.clientId.trim() === "" || config.clientSecret.trim() === "") throw new Error("Choose a Google OAuth Desktop client JSON in Plugins > Google Workspace.");
	if (config.permissionMode !== "read-only" && config.permissionMode !== "read-write") throw new Error("Google permission mode is invalid.");
	if (![
		config.gmailEnabled,
		config.calendarEnabled,
		config.driveEnabled,
		config.contactsEnabled,
		config.tasksEnabled
	].some(Boolean)) throw new Error("Enable at least one Google service.");
}
function scopes(config) {
	const write = config.permissionMode === "read-write";
	const values = [
		"openid",
		"email",
		"profile"
	];
	if (config.gmailEnabled) values.push(write ? "https://www.googleapis.com/auth/gmail.modify" : "https://www.googleapis.com/auth/gmail.readonly");
	if (config.gmailEnabled && write) values.push("https://www.googleapis.com/auth/gmail.send");
	if (config.calendarEnabled) values.push(write ? "https://www.googleapis.com/auth/calendar.events" : "https://www.googleapis.com/auth/calendar.readonly");
	if (config.driveEnabled) values.push("https://www.googleapis.com/auth/drive.readonly");
	if (config.driveEnabled && write) values.push("https://www.googleapis.com/auth/drive.file");
	if (config.contactsEnabled) values.push(write ? "https://www.googleapis.com/auth/contacts" : "https://www.googleapis.com/auth/contacts.readonly");
	if (config.tasksEnabled) values.push(write ? "https://www.googleapis.com/auth/tasks" : "https://www.googleapis.com/auth/tasks.readonly");
	return [...new Set(values)];
}
//#endregion
//#region lib/types/auth.js
const TOKEN_KEY = credentialKey("morrow-google-workspace", "oauth-token");
const CALLBACK_PATH = "/oauth2/callback";
const LOGIN_TIMEOUT_MS = 5 * 6e4;
function payloadOf(record) {
	if (record?.kind !== "grant" || typeof record.payload !== "object" || record.payload === null || Array.isArray(record.payload)) return void 0;
	const value = record.payload;
	if (typeof value.clientId !== "string" || typeof value.scopeKey !== "string" || typeof value.credentials !== "object" || value.credentials === null || Array.isArray(value.credentials)) return void 0;
	const account = typeof value.account === "object" && value.account !== null && !Array.isArray(value.account) ? value.account : void 0;
	return {
		clientId: value.clientId,
		scopeKey: value.scopeKey,
		credentials: value.credentials,
		...account === void 0 ? {} : { account }
	};
}
var GoogleWorkspaceAuth = class {
	ctx;
	config;
	login;
	access;
	constructor(ctx, config) {
		this.ctx = ctx;
		this.config = config;
	}
	configured() {
		return this.config().clientId.trim() !== "" && this.config().clientSecret.trim() !== "";
	}
	async account() {
		const payload = payloadOf(await this.ctx.credentials.readRecord(TOKEN_KEY));
		const config = this.config();
		return payload?.clientId === config.clientId && payload.scopeKey === scopeKey(config) ? payload.account : void 0;
	}
	async acquireToken(signal) {
		if (this.access !== void 0) return await this.access;
		const task = this.acquireTokenOnce(signal);
		this.access = task;
		try {
			return await task;
		} finally {
			if (this.access === task) this.access = void 0;
		}
	}
	async connect(onNotice, signal) {
		if (this.login !== void 0) return await this.login;
		const task = this.connectOnce(onNotice, signal);
		this.login = task;
		try {
			return await task;
		} finally {
			if (this.login === task) this.login = void 0;
		}
	}
	async signOut() {
		await this.ctx.credentials.deleteRecord(TOKEN_KEY);
	}
	async acquireTokenOnce(signal) {
		const config = this.config();
		validateConfig(config);
		signal?.throwIfAborted();
		const payload = payloadOf(await this.ctx.credentials.readRecord(TOKEN_KEY));
		if (payload === void 0 || payload.clientId !== config.clientId || payload.scopeKey !== scopeKey(config)) throw new Error("Google Workspace is not connected for the current permissions. Open Plugins > Google Workspace and sign in again.");
		const client = new OAuth2Client(config.clientId, config.clientSecret);
		client.setCredentials(payload.credentials);
		try {
			const result = await client.getAccessToken();
			signal?.throwIfAborted();
			const token = typeof result === "string" ? result : result.token;
			if (token === null || token === void 0 || token === "") throw new Error("Google returned no access token.");
			await this.persist(config.clientId, scopeKey(config), {
				...payload.credentials,
				...client.credentials
			}, payload.account);
			return token;
		} catch (error) {
			throw new Error("Google authorization expired or was revoked. Sign in again from Plugins > Google Workspace. " + (error instanceof Error ? error.message : String(error)));
		}
	}
	async connectOnce(onNotice, signal) {
		const config = this.config();
		validateConfig(config);
		signal.throwIfAborted();
		const server = createServer();
		await listen(server);
		const port = server.address().port;
		const redirectUri = "http://127.0.0.1:" + String(port) + CALLBACK_PATH;
		const client = new OAuth2Client(config.clientId, config.clientSecret, redirectUri);
		const verifier = await client.generateCodeVerifierAsync(), state = randomUUID();
		onNotice({ authorizationUrl: client.generateAuthUrl({
			access_type: "offline",
			prompt: "consent select_account",
			scope: scopes(config),
			state,
			code_challenge_method: CodeChallengeMethod.S256,
			code_challenge: verifier.codeChallenge
		}) });
		try {
			const code = await waitForCallback(server, state, signal);
			const result = await client.getToken({
				code,
				codeVerifier: verifier.codeVerifier,
				redirect_uri: redirectUri
			});
			client.setCredentials(result.tokens);
			const access = result.tokens.access_token ?? (await client.getAccessToken()).token;
			if (access === null || access === void 0 || access === "") throw new Error("Google returned no access token.");
			const account = await fetchAccount(access, signal);
			await this.persist(config.clientId, scopeKey(config), result.tokens, account);
			return account;
		} finally {
			await close(server);
		}
	}
	async persist(clientId, scopesId, credentials, account) {
		await this.ctx.credentials.modifyRecord(TOKEN_KEY, async (current) => {
			const previous = payloadOf(current);
			const compatible = previous?.clientId === clientId && previous.scopeKey === scopesId;
			return {
				kind: "grant",
				payload: {
					clientId,
					scopeKey: scopesId,
					credentials: {
						...compatible ? previous.credentials : {},
						...credentials
					},
					account: account ?? (compatible ? previous.account : void 0)
				}
			};
		});
	}
};
async function listen(server) {
	await new Promise((resolve, reject) => {
		const error = (reason) => {
			reject(reason);
		};
		server.once("error", error);
		server.listen(0, "127.0.0.1", () => {
			server.off("error", error);
			resolve();
		});
	});
}
async function close(server) {
	if (!server.listening) return;
	await new Promise((resolve) => {
		server.close(() => {
			resolve();
		});
		server.closeAllConnections();
	});
}
function waitForCallback(server, state, signal) {
	return new Promise((resolve, reject) => {
		let settled = false;
		const finish = (error, code) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			signal.removeEventListener("abort", aborted);
			server.removeAllListeners("request");
			if (error !== void 0) reject(error);
			else resolve(code);
		};
		const aborted = () => {
			finish(signal.reason ?? /* @__PURE__ */ new Error("Google sign-in cancelled"));
		};
		const timer = setTimeout(() => {
			finish(/* @__PURE__ */ new Error("Google sign-in timed out."));
		}, LOGIN_TIMEOUT_MS);
		signal.addEventListener("abort", aborted, { once: true });
		server.on("request", (request, response) => {
			const url = new URL(request.url ?? "/", "http://127.0.0.1");
			if (url.pathname !== CALLBACK_PATH) {
				response.writeHead(404).end();
				return;
			}
			const oauthError = url.searchParams.get("error"), returnedState = url.searchParams.get("state"), code = url.searchParams.get("code");
			if (oauthError !== null || returnedState !== state || code === null) {
				const error = new Error(oauthError ?? (returnedState !== state ? "Google OAuth state did not match." : "Google returned no authorization code."));
				response.writeHead(400, {
					"content-type": "text/html; charset=utf-8",
					connection: "close"
				}).end("<!doctype html><title>Morrow</title><p>Google authorization failed. Return to Morrow.</p>", () => {
					finish(error);
				});
				return;
			}
			response.writeHead(200, {
				"content-type": "text/html; charset=utf-8",
				connection: "close"
			}).end("<!doctype html><title>Morrow</title><p>Google account connected. You can return to Morrow.</p>", () => {
				finish(void 0, code);
			});
		});
	});
}
async function fetchAccount(accessToken, signal) {
	const response = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
		headers: { Authorization: "Bearer " + accessToken },
		signal
	});
	if (!response.ok) throw new Error("Google user info failed with HTTP " + String(response.status) + ".");
	const value = await response.json();
	return {
		...typeof value.email === "string" ? { email: value.email } : {},
		...typeof value.name === "string" ? { name: value.name } : {},
		...typeof value.picture === "string" ? { picture: value.picture } : {}
	};
}
function scopeKey(config) {
	return scopes(config).join(" ");
}
//#endregion
//#region lib/types/account.js
const localized = (en, vi) => ({
	en,
	vi
});
const copy = {
	title: localized("Google Workspace account", "Tài khoản Google Workspace"),
	hint: localized("Personal Google account used by this plugin.", "Tài khoản Google cá nhân được plugin sử dụng."),
	activation: {
		title: localized("Connect Google Workspace", "Kết nối Google Workspace"),
		body: localized("Choose a Google OAuth Desktop JSON, then sign in.", "Chọn file JSON Google OAuth Desktop rồi đăng nhập."),
		connect: localized("Connect Google", "Kết nối Google")
	}
};
var GoogleWorkspaceAccount = class {
	auth;
	view = { account: { state: "disconnected" } };
	listeners = /* @__PURE__ */ new Set();
	current;
	constructor(auth) {
		this.auth = auth;
		this.refresh();
	}
	snapshot() {
		return this.view;
	}
	observe(listener) {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	}
	refresh() {
		if (this.current === void 0) this.start("check");
	}
	start(kind) {
		if (this.current !== void 0) return this.current.id;
		const id = crypto.randomUUID(), controller = new AbortController();
		this.current = {
			id,
			controller
		};
		this.perform(kind, id, controller).catch((error) => {
			this.finish(id, kind, "failed", error instanceof Error ? error.message : String(error));
		});
		return id;
	}
	async cancel(id) {
		if (this.current?.id === id) this.current.controller.abort(/* @__PURE__ */ new Error("Google Workspace operation cancelled"));
	}
	async perform(kind, id, controller) {
		if (kind === "check") {
			this.publish({
				account: this.view.account,
				operation: {
					id,
					kind,
					phase: "checking",
					cancellable: false
				}
			});
			if (!this.auth.configured()) this.publish({ account: { state: "unconfigured" } });
			else {
				const account = await this.auth.account();
				this.publish({ account: account === void 0 ? { state: "disconnected" } : accountState(account) });
			}
			this.finish(id, kind, "succeeded");
			return;
		}
		if (kind === "connect") {
			this.publish({
				account: { state: "authorizing" },
				operation: {
					id,
					kind,
					phase: "authorizing",
					cancellable: true
				}
			});
			const account = await this.auth.connect((notice) => {
				this.publishLogin(id, notice);
			}, controller.signal);
			this.publish({
				account: accountState(account),
				operation: {
					id,
					kind,
					phase: "checking",
					cancellable: false
				}
			});
			this.finish(id, kind, "succeeded");
			return;
		}
		this.publish({
			account: this.view.account,
			operation: {
				id,
				kind,
				phase: "signing-out",
				cancellable: false
			}
		});
		await this.auth.signOut();
		this.publish({ account: this.auth.configured() ? { state: "disconnected" } : { state: "unconfigured" } });
		this.finish(id, kind, "succeeded");
	}
	publishLogin(id, notice) {
		if (this.current?.id !== id) return;
		this.publish({
			account: { state: "authorizing" },
			operation: {
				id,
				kind: "connect",
				phase: "authorizing",
				cancellable: true,
				authorizationUrl: notice.authorizationUrl
			}
		});
	}
	finish(id, kind, outcome, failure) {
		if (this.current?.id !== id) return;
		this.current = void 0;
		this.publish({
			account: this.view.account,
			result: {
				id,
				kind,
				outcome,
				...failure === void 0 ? {} : { failure }
			}
		});
	}
	publish(view) {
		this.view = view;
		for (const listener of this.listeners) listener();
	}
};
function accountState(account) {
	return {
		state: "connected",
		...account.email === void 0 ? {} : { email: account.email },
		...account.name === void 0 ? {} : { name: account.name }
	};
}
function present(view) {
	const account = view.account;
	const failure = view.result?.outcome === "failed" ? {
		text: localized("Google operation failed. Review the configuration and try again.", "Thao tác Google thất bại. Kiểm tra cấu hình rồi thử lại."),
		details: [view.result.failure ?? "Unknown error"]
	} : void 0;
	if (view.operation !== void 0) return {
		phase: "connecting",
		status: localized("Waiting for Google authorization…", "Đang chờ Google cấp quyền…"),
		buttons: view.operation.cancellable ? [{
			label: localized("Cancel", "Hủy"),
			variant: "ghost",
			command: { kind: "cancel" }
		}] : [],
		notes: [],
		...failure === void 0 ? {} : { failure }
	};
	switch (account.state) {
		case "unconfigured": return {
			phase: "unavailable",
			status: localized("Choose an OAuth Desktop JSON first.", "Hãy chọn file JSON OAuth Desktop trước."),
			buttons: [],
			notes: [],
			...failure === void 0 ? {} : { failure }
		};
		case "disconnected": return {
			phase: "disconnected",
			status: localized("Not connected", "Chưa kết nối"),
			badge: localized("Not connected", "Chưa kết nối"),
			connect: {
				kind: "start",
				operation: "connect"
			},
			buttons: [{
				label: localized("Connect", "Kết nối"),
				variant: "primary",
				command: {
					kind: "start",
					operation: "connect"
				}
			}],
			notes: [],
			...failure === void 0 ? {} : { failure }
		};
		case "connected": return {
			phase: "connected",
			status: localized(account.name ?? account.email ?? "Connected", account.name ?? account.email ?? "Đã kết nối"),
			badge: localized("Connected", "Đã kết nối"),
			buttons: [{
				label: localized("Sign out", "Đăng xuất"),
				command: {
					kind: "start",
					operation: "sign-out"
				},
				confirm: {
					title: localized("Sign out of Google?", "Đăng xuất Google?"),
					body: localized("This removes the locally stored Google token.", "Thao tác này xóa token Google lưu trên máy."),
					label: localized("Sign out", "Đăng xuất")
				}
			}],
			notes: account.email ? [{ text: localized(account.email, account.email) }] : [],
			...failure === void 0 ? {} : { failure }
		};
		case "authorizing": return {
			phase: "connecting",
			status: localized("Waiting for Google authorization", "Đang chờ Google cấp quyền"),
			buttons: [],
			notes: [],
			...failure === void 0 ? {} : { failure }
		};
	}
}
const accountOperations = [
	{ kind: "check" },
	{
		kind: "connect",
		notice: localized("Google Workspace connected", "Đã kết nối Google Workspace")
	},
	{
		kind: "sign-out",
		notice: localized("Signed out of Google Workspace", "Đã đăng xuất Google Workspace")
	}
];
//#endregion
//#region lib/types/google.js
var GoogleWorkspaceApi = class {
	auth;
	config;
	constructor(auth, config) {
		this.auth = auth;
		this.config = config;
	}
	async request(method, url, options = {}) {
		const token = await this.auth.acquireToken(options.signal);
		const target = typeof url === "string" ? new URL(url) : url;
		const headers = {
			Authorization: "Bearer " + token,
			Accept: "application/json"
		};
		if (options.contentType !== void 0) headers["Content-Type"] = options.contentType;
		else if (options.body !== void 0) headers["Content-Type"] = "application/json";
		const response = await fetch(target, {
			method,
			headers,
			...options.signal === void 0 ? {} : { signal: options.signal },
			...options.rawBody !== void 0 ? { body: options.rawBody } : options.body === void 0 ? {} : { body: JSON.stringify(options.body) }
		});
		if (!response.ok) {
			const text = await response.text().catch(() => "");
			throw new Error("Google API " + method + " " + target.pathname + " failed with HTTP " + String(response.status) + ": " + (text.slice(0, 1e3) || response.statusText));
		}
		if (response.status === 204) return null;
		return (response.headers.get("content-type") ?? "").includes("json") ? await response.json() : await response.text();
	}
	async list(url, field, pageSizeName = "maxResults", signal) {
		const rows = [], limit = this.config().maxItems;
		let pageToken;
		while (rows.length < limit) {
			const current = new URL(url);
			current.searchParams.set(pageSizeName, String(Math.min(100, limit - rows.length)));
			if (pageToken !== void 0) current.searchParams.set("pageToken", pageToken);
			const page = await this.request("GET", current, { signal });
			const values = page[field];
			if (Array.isArray(values)) rows.push(...values.slice(0, limit - rows.length));
			pageToken = typeof page.nextPageToken === "string" ? page.nextPageToken : void 0;
			if (pageToken === void 0) break;
		}
		return rows;
	}
};
function required(args, name) {
	const value = args[name];
	if (typeof value !== "string" || value.trim() === "") throw new Error(name + " is required.");
	return value.trim();
}
function objectArg(args, name) {
	const value = args[name];
	if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(name + " must be an object.");
	return value;
}
//#endregion
//#region lib/types/tools/helpers.js
const output = {
	schema: { type: "json" },
	render: (_args, value) => [{
		type: "text",
		text: JSON.stringify(value, null, 2)
	}]
};
const action = (values) => ({
	type: "string",
	required: true,
	enum: values,
	description: "Operation to perform."
});
const string = (description) => ({
	type: "string",
	description
});
const body = {
	type: "object",
	additionalProperties: true,
	description: "Google API request body."
};
const json = (value) => value;
function ensureDomain(enabled, name) {
	if (!enabled) throw new Error(name + " tools are disabled in Google Workspace configuration.");
}
function ensureWrite(config) {
	if (config.permissionMode !== "read-write") throw new Error("Google Workspace write operations are disabled in configuration.");
}
function strings(value) {
	return Array.isArray(value) ? value.filter((item) => typeof item === "string" && item.trim() !== "").map((item) => item.trim()) : [];
}
function base64Url(value) {
	return Buffer.from(value, "utf8").toString("base64url");
}
//#endregion
//#region lib/types/tools/gmail.js
function registerGmail(ctx, api, config) {
	ctx.tools.register(defineTool({
		name: "google_gmail",
		deferLoading: true,
		environment: "independent",
		description: "Search, read, label, and send Gmail messages through the connected Google account.",
		parameters: {
			action: action([
				"search_messages",
				"get_message",
				"send_message",
				"mark_read",
				"trash_message"
			]),
			query: string("Gmail search query."),
			message_id: string("Gmail message ID."),
			to: {
				type: "array",
				items: { type: "string" },
				description: "Recipient email addresses."
			},
			cc: {
				type: "array",
				items: { type: "string" },
				description: "CC email addresses."
			},
			subject: string("Message subject."),
			content: string("Plain-text message body.")
		},
		output,
		async execute(args, exec) {
			const cfg = config();
			ensureDomain(cfg.gmailEnabled, "Gmail");
			switch (args.action) {
				case "search_messages": {
					const url = new URL("https://gmail.googleapis.com/gmail/v1/users/me/messages");
					if (typeof args.query === "string" && args.query.trim() !== "") url.searchParams.set("q", args.query.trim());
					return json({ messages: await api.list(url, "messages", "maxResults", exec.signal) });
				}
				case "get_message": return json(await api.request("GET", "https://gmail.googleapis.com/gmail/v1/users/me/messages/" + encodeURIComponent(required(args, "message_id")) + "?format=full", { signal: exec.signal }));
				case "send_message": {
					ensureWrite(cfg);
					const to = strings(args.to);
					if (to.length === 0) throw new Error("to must contain at least one recipient.");
					const headers = [
						"To: " + to.join(", "),
						...strings(args.cc).length === 0 ? [] : ["Cc: " + strings(args.cc).join(", ")],
						"Subject: " + required(args, "subject"),
						"MIME-Version: 1.0",
						"Content-Type: text/plain; charset=UTF-8",
						"",
						required(args, "content")
					];
					return json(await api.request("POST", "https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
						body: { raw: base64Url(headers.join("\r\n")) },
						signal: exec.signal
					}));
				}
				case "mark_read":
					ensureWrite(cfg);
					return json(await api.request("POST", "https://gmail.googleapis.com/gmail/v1/users/me/messages/" + encodeURIComponent(required(args, "message_id")) + "/modify", {
						body: { removeLabelIds: ["UNREAD"] },
						signal: exec.signal
					}));
				case "trash_message":
					ensureWrite(cfg);
					return json(await api.request("POST", "https://gmail.googleapis.com/gmail/v1/users/me/messages/" + encodeURIComponent(required(args, "message_id")) + "/trash", { signal: exec.signal }));
			}
		}
	}));
}
//#endregion
//#region lib/types/tools/calendar.js
const CALENDAR = "https://www.googleapis.com/calendar/v3/calendars/";
function registerCalendar(ctx, api, config) {
	ctx.tools.register(defineTool({
		name: "google_calendar",
		deferLoading: true,
		environment: "independent",
		description: "Read and write Google Calendar events through the connected Google account.",
		parameters: {
			action: action([
				"list_events",
				"get_event",
				"create_event",
				"update_event",
				"delete_event"
			]),
			calendar_id: string("Calendar ID. Defaults to primary."),
			event_id: string("Event ID."),
			time_min: string("ISO start time."),
			time_max: string("ISO end time."),
			body
		},
		output,
		async execute(args, exec) {
			const cfg = config();
			ensureDomain(cfg.calendarEnabled, "Calendar");
			const events = CALENDAR + encodeURIComponent(typeof args.calendar_id === "string" && args.calendar_id.trim() !== "" ? args.calendar_id.trim() : "primary") + "/events";
			switch (args.action) {
				case "list_events": {
					const url = new URL(events);
					url.searchParams.set("singleEvents", "true");
					url.searchParams.set("orderBy", "startTime");
					if (typeof args.time_min === "string" && args.time_min !== "") url.searchParams.set("timeMin", args.time_min);
					if (typeof args.time_max === "string" && args.time_max !== "") url.searchParams.set("timeMax", args.time_max);
					return json({ items: await api.list(url, "items", "maxResults", exec.signal) });
				}
				case "get_event": return json(await api.request("GET", events + "/" + encodeURIComponent(required(args, "event_id")), { signal: exec.signal }));
				case "create_event":
					ensureWrite(cfg);
					return json(await api.request("POST", events, {
						body: objectArg(args, "body"),
						signal: exec.signal
					}));
				case "update_event":
					ensureWrite(cfg);
					return json(await api.request("PATCH", events + "/" + encodeURIComponent(required(args, "event_id")), {
						body: objectArg(args, "body"),
						signal: exec.signal
					}));
				case "delete_event":
					ensureWrite(cfg);
					return json({
						deleted: true,
						result: await api.request("DELETE", events + "/" + encodeURIComponent(required(args, "event_id")), { signal: exec.signal })
					});
			}
		}
	}));
}
//#endregion
//#region lib/types/tools/drive.js
const DRIVE = "https://www.googleapis.com/drive/v3/files";
function registerDrive(ctx, api, config) {
	ctx.tools.register(defineTool({
		name: "google_drive",
		deferLoading: true,
		environment: "independent",
		description: "Search, inspect, read, create, and remove Google Drive files available to the connected account.",
		parameters: {
			action: action([
				"list_files",
				"search",
				"get_file",
				"download_text",
				"upload_text",
				"create_folder",
				"delete_file"
			]),
			file_id: string("Drive file ID."),
			query: string("Drive search text."),
			name: string("File or folder name."),
			content: string("UTF-8 text content."),
			parent_id: string("Optional parent folder ID.")
		},
		output,
		async execute(args, exec) {
			const cfg = config();
			ensureDomain(cfg.driveEnabled, "Drive");
			switch (args.action) {
				case "list_files": return json({ files: await listFiles(api, void 0, cfg.maxItems, exec.signal) });
				case "search": return json({ files: await listFiles(api, "name contains '" + escapeQuery(required(args, "query")) + "'", cfg.maxItems, exec.signal) });
				case "get_file": return json(await metadata(api, required(args, "file_id"), exec.signal));
				case "download_text": return json(await downloadText(api, required(args, "file_id"), cfg.maxTextChars, exec.signal));
				case "upload_text":
					ensureWrite(cfg);
					return json(await uploadText(api, required(args, "name"), required(args, "content"), optional(args.parent_id), exec.signal));
				case "create_folder":
					ensureWrite(cfg);
					return json(await api.request("POST", DRIVE, {
						body: {
							name: required(args, "name"),
							mimeType: "application/vnd.google-apps.folder",
							...optional(args.parent_id) === void 0 ? {} : { parents: [optional(args.parent_id)] }
						},
						signal: exec.signal
					}));
				case "delete_file":
					ensureWrite(cfg);
					return json({
						deleted: true,
						result: await api.request("DELETE", "https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(required(args, "file_id")), { signal: exec.signal })
					});
			}
		}
	}));
}
async function listFiles(api, query, limit, signal) {
	const url = new URL(DRIVE);
	url.searchParams.set("pageSize", String(Math.min(100, limit)));
	url.searchParams.set("fields", "nextPageToken,files(id,name,mimeType,size,modifiedTime,parents,webViewLink)");
	if (query !== void 0) url.searchParams.set("q", query + " and trashed = false");
	return await api.list(url, "files", "pageSize", signal);
}
async function metadata(api, id, signal) {
	return await api.request("GET", "https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(id) + "?fields=id,name,mimeType,size,modifiedTime,parents,webViewLink", { signal });
}
async function downloadText(api, id, limit, signal) {
	const info = await metadata(api, id, signal), mime = String(info.mimeType ?? "");
	const url = mime === "application/vnd.google-apps.document" ? "https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(id) + "/export?mimeType=text%2Fplain" : mime === "application/vnd.google-apps.spreadsheet" ? "https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(id) + "/export?mimeType=text%2Fcsv" : "https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(id) + "?alt=media";
	const value = String(await api.request("GET", url, { signal }));
	return {
		file: info,
		text: value.slice(0, limit),
		truncated: value.length > limit
	};
}
async function uploadText(api, name, content, parent, signal) {
	const boundary = "morrow_google_" + crypto.randomUUID().replaceAll("-", "");
	const metadata = JSON.stringify({
		name,
		mimeType: "text/plain",
		...parent === void 0 ? {} : { parents: [parent] }
	});
	const raw = "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + metadata + "\r\n--" + boundary + "\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n" + content + "\r\n--" + boundary + "--";
	return await api.request("POST", "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart", {
		rawBody: raw,
		contentType: "multipart/related; boundary=" + boundary,
		signal
	});
}
function escapeQuery(value) {
	return value.replaceAll("\\", "\\\\").replaceAll("'", "\\'");
}
function optional(value) {
	return typeof value === "string" && value.trim() !== "" ? value.trim() : void 0;
}
//#endregion
//#region lib/types/tools/contacts.js
const PEOPLE = "https://people.googleapis.com/v1/";
const FIELDS = "names,emailAddresses,phoneNumbers,organizations,metadata";
function registerContacts(ctx, api, config) {
	ctx.tools.register(defineTool({
		name: "google_contacts",
		deferLoading: true,
		environment: "independent",
		description: "Read and manage Google Contacts through the People API.",
		parameters: {
			action: action([
				"list_contacts",
				"get_contact",
				"create_contact",
				"update_contact",
				"delete_contact"
			]),
			resource_name: string("People API resource name, such as people/c123."),
			etag: string("Contact etag for updates."),
			body
		},
		output,
		async execute(args, exec) {
			const cfg = config();
			ensureDomain(cfg.contactsEnabled, "Contacts");
			switch (args.action) {
				case "list_contacts": {
					const url = new URL("https://people.googleapis.com/v1/people/me/connections");
					url.searchParams.set("personFields", FIELDS);
					url.searchParams.set("sortOrder", "LAST_NAME_ASCENDING");
					return json({ connections: await api.list(url, "connections", "pageSize", exec.signal) });
				}
				case "get_contact": return json(await api.request("GET", PEOPLE + required(args, "resource_name") + "?personFields=names%2CemailAddresses%2CphoneNumbers%2Corganizations%2Cmetadata", { signal: exec.signal }));
				case "create_contact":
					ensureWrite(cfg);
					return json(await api.request("POST", "https://people.googleapis.com/v1/people:createContact", {
						body: objectArg(args, "body"),
						signal: exec.signal
					}));
				case "update_contact": {
					ensureWrite(cfg);
					const value = objectArg(args, "body");
					const fields = Object.keys(value).filter((key) => key !== "etag");
					if (fields.length === 0) throw new Error("body must contain at least one contact field.");
					return json(await api.request("PATCH", PEOPLE + required(args, "resource_name") + ":updateContact?updatePersonFields=" + encodeURIComponent(fields.join(",")), {
						body: {
							...value,
							etag: typeof args.etag === "string" && args.etag !== "" ? args.etag : value.etag
						},
						signal: exec.signal
					}));
				}
				case "delete_contact":
					ensureWrite(cfg);
					return json({
						deleted: true,
						result: await api.request("DELETE", PEOPLE + required(args, "resource_name") + ":deleteContact", { signal: exec.signal })
					});
			}
		}
	}));
}
//#endregion
//#region lib/types/tools/tasks.js
function registerTasks(ctx, api, config) {
	ctx.tools.register(defineTool({
		name: "google_tasks",
		deferLoading: true,
		environment: "independent",
		description: "Read and manage Google Tasks lists and tasks.",
		parameters: {
			action: action([
				"list_tasklists",
				"list_tasks",
				"get_task",
				"create_task",
				"update_task",
				"delete_task"
			]),
			tasklist_id: string("Task list ID."),
			task_id: string("Task ID."),
			body
		},
		output,
		async execute(args, exec) {
			const cfg = config();
			ensureDomain(cfg.tasksEnabled, "Tasks");
			switch (args.action) {
				case "list_tasklists": return json({ items: await api.list(new URL("https://tasks.googleapis.com/tasks/v1/users/@me/lists"), "items", "maxResults", exec.signal) });
				case "list_tasks": return json({ items: await api.list(new URL("https://tasks.googleapis.com/tasks/v1/lists/" + encodeURIComponent(required(args, "tasklist_id")) + "/tasks?showCompleted=true&showHidden=true"), "items", "maxResults", exec.signal) });
				case "get_task": return json(await api.request("GET", taskUrl(args), { signal: exec.signal }));
				case "create_task":
					ensureWrite(cfg);
					return json(await api.request("POST", "https://tasks.googleapis.com/tasks/v1/lists/" + encodeURIComponent(required(args, "tasklist_id")) + "/tasks", {
						body: objectArg(args, "body"),
						signal: exec.signal
					}));
				case "update_task":
					ensureWrite(cfg);
					return json(await api.request("PATCH", taskUrl(args), {
						body: objectArg(args, "body"),
						signal: exec.signal
					}));
				case "delete_task":
					ensureWrite(cfg);
					return json({
						deleted: true,
						result: await api.request("DELETE", taskUrl(args), { signal: exec.signal })
					});
			}
		}
	}));
}
function taskUrl(args) {
	return "https://tasks.googleapis.com/tasks/v1/lists/" + encodeURIComponent(required(args, "tasklist_id")) + "/tasks/" + encodeURIComponent(required(args, "task_id"));
}
//#endregion
//#region lib/types/tools/index.js
function registerTools(ctx, api, config) {
	ctx.tools.register(defineTool({
		name: "google_status",
		environment: "independent",
		description: "Inspect Google Workspace connector configuration without making a Google API request.",
		parameters: {},
		output,
		async execute() {
			const current = config();
			return json({
				configured: current.clientId.trim() !== "",
				permissionMode: current.permissionMode,
				projectId: current.projectId,
				services: {
					gmail: current.gmailEnabled,
					calendar: current.calendarEnabled,
					drive: current.driveEnabled,
					contacts: current.contactsEnabled,
					tasks: current.tasksEnabled
				}
			});
		}
	}));
	registerGmail(ctx, api, config);
	registerCalendar(ctx, api, config);
	registerDrive(ctx, api, config);
	registerContacts(ctx, api, config);
	registerTasks(ctx, api, config);
}
//#endregion
//#region lib/types/index.js
const name = "google-workspace";
const inject = [
	"credentials",
	"tools",
	"systemPrompt"
];
const PACKAGE_NAME = "@huytech/morrow-connector-google-workspace";
function apply(ctx, config) {
	const current = () => ({
		oauthFileName: config.oauthFileName.get(),
		projectId: config.projectId.get(),
		clientId: config.clientId.get(),
		clientSecret: config.clientSecret.get(),
		authUri: config.authUri.get(),
		tokenUri: config.tokenUri.get(),
		permissionMode: config.permissionMode.get(),
		gmailEnabled: config.gmailEnabled.get(),
		calendarEnabled: config.calendarEnabled.get(),
		driveEnabled: config.driveEnabled.get(),
		contactsEnabled: config.contactsEnabled.get(),
		tasksEnabled: config.tasksEnabled.get(),
		maxItems: config.maxItems.get(),
		maxTextChars: config.maxTextChars.get()
	});
	const auth = new GoogleWorkspaceAuth(ctx, current), api = new GoogleWorkspaceApi(auth, current);
	const account = new GoogleWorkspaceAccount(auth);
	registerTools(ctx, api, current);
	ctx.systemPrompt.section({
		name: "google-workspace",
		order: ctx.systemPrompt.getSectionOrder("MCP_SERVERS"),
		text: "Tools named google_* use the personal Google account connected in Plugins. Use write operations only when the user explicitly asks to send, create, update, upload, label, trash, or delete something."
	});
	ctx.inject(["connectorAccounts"], (scope) => {
		scope.effect(() => scope.connectorAccounts.register({
			key: PACKAGE_NAME,
			packageName: PACKAGE_NAME,
			source: account,
			operations: accountOperations,
			copy,
			present
		}), "google-workspace: Plugins page account");
	});
}
//#endregion
export { Config, apply, inject, name };
