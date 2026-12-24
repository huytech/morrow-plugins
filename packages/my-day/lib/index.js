import z from "@deepseek-ai/schemastery";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { PublicClientApplication } from "@azure/msal-node";
import { CodeChallengeMethod, OAuth2Client } from "google-auth-library";
import { credentialKey } from "@deepseek-ai/dsh-credentials";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Remote, TypertRemoteService, createTypertRemoteInfo } from "@deepseek-ai/dsh-typert-protocol";
import { z as z$1 } from "zod";
//#region lib/types/config.js
const DEFAULT_MICROSOFT_SCOPES = [
	"User.Read",
	"offline_access",
	"Mail.Read",
	"Mail.ReadWrite",
	"Mail.Send",
	"Calendars.Read",
	"Calendars.ReadWrite",
	"Sites.Read.All",
	"Sites.ReadWrite.All",
	"Files.Read.All",
	"Files.ReadWrite.All",
	"Team.ReadBasic.All",
	"Channel.ReadBasic.All",
	"ChannelMessage.Read.All",
	"ChannelMessage.Send",
	"Chat.Read",
	"ChatMessage.Send"
].join(" ");
const Config = z.object({
	enabled: z.boolean().default(false).volatile(),
	scanIntervalMinutes: z.number().min(15).max(240).default(30).volatile(),
	lookbackHours: z.number().min(1).max(168).default(24).volatile(),
	maxItems: z.number().min(5).max(50).default(20).volatile(),
	microsoftEnabled: z.boolean().default(true).volatile(),
	microsoftTeamsEnabled: z.boolean().default(true).volatile(),
	microsoftTenantId: z.string().default("organizations").volatile(),
	microsoftClientId: z.string().default("").volatile(),
	microsoftScopes: z.string().default(DEFAULT_MICROSOFT_SCOPES).volatile(),
	googleEnabled: z.boolean().default(true).volatile(),
	googleOAuthFileName: z.string().default("").volatile(),
	googleProjectId: z.string().default("").volatile(),
	googleClientId: z.string().default("").volatile(),
	notificationsEnabled: z.boolean().default(true).volatile()
});
function settings$1(config) {
	return {
		enabled: config.enabled.get(),
		scanIntervalMinutes: config.scanIntervalMinutes.get(),
		lookbackHours: config.lookbackHours.get(),
		maxItems: config.maxItems.get(),
		microsoftEnabled: config.microsoftEnabled.get(),
		microsoftTeamsEnabled: config.microsoftTeamsEnabled.get(),
		microsoftTenantId: config.microsoftTenantId.get(),
		microsoftClientId: config.microsoftClientId.get(),
		microsoftScopes: DEFAULT_MICROSOFT_SCOPES,
		googleEnabled: config.googleEnabled.get(),
		googleOAuthFileName: config.googleOAuthFileName.get(),
		googleProjectId: config.googleProjectId.get(),
		googleClientId: config.googleClientId.get(),
		notificationsEnabled: config.notificationsEnabled.get()
	};
}
//#endregion
//#region lib/types/auth.js
const MICROSOFT_CACHE = credentialKey("morrow-my-day", "microsoft-token-cache");
const GOOGLE_TOKEN = credentialKey("morrow-my-day", "google-oauth-token");
const GOOGLE_SECRET = credentialKey("morrow-my-day", "google-oauth-client-secret");
const CALLBACK_PATH = "/oauth2/callback";
function object(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
function microsoftCache(record) {
	const value = record?.kind === "grant" ? object(record.payload) : void 0;
	return value && typeof value.cache === "string" && typeof value.clientId === "string" && typeof value.tenantId === "string" ? value : void 0;
}
function googlePayload(record) {
	const value = record?.kind === "grant" ? object(record.payload) : void 0;
	if (!value || typeof value.clientId !== "string") return void 0;
	if (Array.isArray(value.accounts)) {
		const accounts = value.accounts.flatMap((raw) => {
			const row = object(raw);
			return row && typeof row.id === "string" && typeof row.label === "string" && object(row.credentials) ? [{
				id: row.id,
				label: row.label,
				credentials: row.credentials
			}] : [];
		});
		return {
			clientId: value.clientId,
			accounts
		};
	}
	if (object(value.credentials)) {
		const label = typeof value.label === "string" && value.label ? value.label : "Google";
		return {
			clientId: value.clientId,
			accounts: [{
				id: label.toLocaleLowerCase("en-US"),
				label,
				credentials: value.credentials
			}]
		};
	}
	return {
		clientId: value.clientId,
		accounts: []
	};
}
function parseGoogleOAuth(document, fileName) {
	let root;
	try {
		root = object(JSON.parse(document)) ?? {};
	} catch {
		throw new Error("Google OAuth file is not valid JSON.");
	}
	if (root.web !== void 0) throw new Error("Choose a Google OAuth client created as a Desktop app.");
	const installed = object(root.installed);
	if (!installed) throw new Error("The Google OAuth file has no installed client.");
	const required = (name) => {
		const value = installed[name];
		if (typeof value !== "string" || value.trim() === "") throw new Error(`The Google OAuth file has no ${name}.`);
		return value.trim();
	};
	return {
		fileName,
		clientId: required("client_id"),
		clientSecret: required("client_secret"),
		projectId: typeof installed.project_id === "string" ? installed.project_id.trim() : ""
	};
}
var MicrosoftAuth = class {
	ctx;
	settings;
	app;
	identity = "";
	constructor(ctx, settings) {
		this.ctx = ctx;
		this.settings = settings;
	}
	configured() {
		return this.settings().microsoftClientId.trim() !== "";
	}
	async accountInfos() {
		return this.configured() ? await this.application().getTokenCache().getAllAccounts() : [];
	}
	async accounts() {
		return (await this.accountInfos()).map((account) => ({
			id: account.homeAccountId,
			label: account.name || account.username || account.homeAccountId
		}));
	}
	async token(accountId, signal, scopes) {
		const current = this.settings(), account = (await this.accountInfos()).find((candidate) => candidate.homeAccountId === accountId);
		if (!account) throw new Error("Microsoft is not connected in My Day.");
		signal?.throwIfAborted();
		return (await this.application().acquireTokenSilent({
			account,
			scopes: [...scopes ?? microsoftScopes(current)]
		})).accessToken;
	}
	async connect(onNotice, signal) {
		const request = {
			scopes: microsoftScopes(this.settings()),
			cancel: false,
			deviceCodeCallback: (info) => {
				onNotice({
					userCode: info.userCode,
					verificationUri: info.verificationUri
				});
			}
		};
		const abort = () => {
			request.cancel = true;
		};
		signal.addEventListener("abort", abort, { once: true });
		try {
			const result = await this.application().acquireTokenByDeviceCode(request);
			if (!result) throw new Error("Microsoft login ended without an account.");
			const account = result.account;
			if (!account) throw new Error("Microsoft login returned no account identity.");
			return {
				id: account.homeAccountId,
				label: account.name || account.username || account.homeAccountId
			};
		} finally {
			signal.removeEventListener("abort", abort);
		}
	}
	async signOut(accountId) {
		if (!this.configured()) return;
		const account = (await this.accountInfos()).find((candidate) => candidate.homeAccountId === accountId);
		if (account) await this.application().getTokenCache().removeAccount(account);
		if ((await this.accountInfos()).length === 0) await this.ctx.credentials.deleteRecord(MICROSOFT_CACHE);
	}
	application() {
		const current = this.settings(), identity = `${current.microsoftClientId}\0${current.microsoftTenantId}`;
		if (this.app && this.identity === identity) return this.app;
		if (!current.microsoftClientId.trim()) throw new Error("Microsoft Client ID is required.");
		const cachePlugin = {
			beforeCacheAccess: async (context) => {
				const payload = microsoftCache(await this.ctx.credentials.readRecord(MICROSOFT_CACHE));
				if (payload?.clientId === current.microsoftClientId && payload.tenantId === current.microsoftTenantId) context.tokenCache.deserialize(payload.cache);
			},
			afterCacheAccess: async (context) => {
				if (!context.cacheHasChanged) return;
				await this.ctx.credentials.modifyRecord(MICROSOFT_CACHE, async () => ({
					kind: "grant",
					payload: {
						cache: context.tokenCache.serialize(),
						clientId: current.microsoftClientId,
						tenantId: current.microsoftTenantId
					}
				}));
			}
		};
		this.identity = identity;
		this.app = new PublicClientApplication({
			auth: {
				clientId: current.microsoftClientId,
				authority: `https://login.microsoftonline.com/${encodeURIComponent(current.microsoftTenantId)}`
			},
			cache: { cachePlugin }
		});
		return this.app;
	}
};
var GoogleAuth = class {
	ctx;
	settings;
	constructor(ctx, settings) {
		this.ctx = ctx;
		this.settings = settings;
	}
	configured() {
		return this.settings().googleClientId.trim() !== "";
	}
	async accounts() {
		const payload = googlePayload(await this.ctx.credentials.readRecord(GOOGLE_TOKEN));
		return payload?.clientId === this.settings().googleClientId ? payload.accounts.map(({ id, label }) => ({
			id,
			label
		})) : [];
	}
	async saveClientSecret(secret) {
		await this.ctx.credentials.modifyRecord(GOOGLE_SECRET, async () => ({
			kind: "grant",
			payload: { secret }
		}));
	}
	async secret() {
		const record = await this.ctx.credentials.readRecord(GOOGLE_SECRET);
		const payload = object(record?.kind === "grant" ? record.payload : void 0);
		if (!payload || typeof payload.secret !== "string" || payload.secret === "") throw new Error("Import a Google OAuth Desktop JSON file.");
		return payload.secret;
	}
	async token(accountId, signal) {
		const current = this.settings(), payload = googlePayload(await this.ctx.credentials.readRecord(GOOGLE_TOKEN));
		if (!payload || payload.clientId !== current.googleClientId) throw new Error("Google is not connected in My Day.");
		const account = payload.accounts.find((candidate) => candidate.id === accountId);
		if (!account) throw new Error("The selected Google account is not connected in My Day.");
		const client = new OAuth2Client(current.googleClientId, await this.secret());
		client.setCredentials(account.credentials);
		const result = await client.getAccessToken();
		signal?.throwIfAborted();
		const token = typeof result === "string" ? result : result.token;
		if (!token) throw new Error("Google returned no access token.");
		await this.persist(account.id, account.label, {
			...account.credentials,
			...client.credentials
		});
		return token;
	}
	async connect(onNotice, signal) {
		const current = this.settings(), secret = await this.secret();
		if (!current.googleClientId.trim()) throw new Error("Import a Google OAuth Desktop JSON file.");
		const server = createServer();
		await listen(server);
		const redirectUri = `http://127.0.0.1:${String(server.address().port)}${CALLBACK_PATH}`;
		const client = new OAuth2Client(current.googleClientId, secret, redirectUri);
		const verifier = await client.generateCodeVerifierAsync(), state = randomUUID();
		onNotice({ authorizationUrl: client.generateAuthUrl({
			access_type: "offline",
			prompt: "consent select_account",
			state,
			scope: [
				"openid",
				"email",
				"profile",
				"https://www.googleapis.com/auth/gmail.readonly",
				"https://www.googleapis.com/auth/calendar.readonly"
			],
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
			if (!access) throw new Error("Google returned no access token.");
			const identity = await googleIdentity(access, signal);
			await this.persist(identity.id, identity.label, result.tokens);
			return identity;
		} finally {
			await close(server);
		}
	}
	async signOut(accountId) {
		await this.ctx.credentials.modifyRecord(GOOGLE_TOKEN, async (current) => {
			const payload = googlePayload(current);
			if (!payload) return void 0;
			const accounts = payload.accounts.filter((account) => account.id !== accountId);
			return accounts.length === 0 ? void 0 : {
				kind: "grant",
				payload: {
					...payload,
					accounts
				}
			};
		});
	}
	async persist(id, label, credentials) {
		const clientId = this.settings().googleClientId;
		await this.ctx.credentials.modifyRecord(GOOGLE_TOKEN, async (current) => {
			const previous = googlePayload(current), accounts = previous?.clientId === clientId ? previous.accounts : [];
			const next = {
				id,
				label,
				credentials: {
					...accounts.find((account) => account.id === id)?.credentials ?? {},
					...credentials
				}
			};
			return {
				kind: "grant",
				payload: {
					clientId,
					accounts: [...accounts.filter((account) => account.id !== id), next]
				}
			};
		});
	}
};
function microsoftScopes(settings) {
	return DEFAULT_MICROSOFT_SCOPES.split(" ");
}
function microsoftMailScopes(settings) {
	return [
		"User.Read",
		"offline_access",
		"Mail.Read",
		"Calendars.Read"
	];
}
function microsoftTeamsScopes() {
	return [
		"User.Read",
		"offline_access",
		"Chat.Read",
		"Team.ReadBasic.All",
		"Channel.ReadBasic.All",
		"ChannelMessage.Read.All"
	];
}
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
	if (server.listening) await new Promise((resolve) => {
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
			error === void 0 ? resolve(code) : reject(error);
		};
		const aborted = () => {
			finish(signal.reason ?? /* @__PURE__ */ new Error("Google sign-in cancelled."));
		};
		const timer = setTimeout(() => {
			finish(/* @__PURE__ */ new Error("Google sign-in timed out."));
		}, 5 * 6e4);
		signal.addEventListener("abort", aborted, { once: true });
		server.on("request", (request, response) => {
			const url = new URL(request.url ?? "/", "http://127.0.0.1");
			if (url.pathname !== CALLBACK_PATH) {
				response.writeHead(404).end();
				return;
			}
			const code = url.searchParams.get("code"), returned = url.searchParams.get("state"), failure = url.searchParams.get("error");
			if (failure || returned !== state || !code) {
				response.writeHead(400, { "content-type": "text/html; charset=utf-8" }).end("<p>Google authorization failed. Return to Morrow.</p>");
				finish(new Error(failure ?? "Google OAuth state did not match."));
				return;
			}
			response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end("<p>Google account connected. You can return to Morrow.</p>", () => {
				finish(void 0, code);
			});
		});
	});
}
async function googleIdentity(token, signal) {
	const response = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
		headers: { Authorization: `Bearer ${token}` },
		signal
	});
	if (!response.ok) throw new Error(`Google user info failed with HTTP ${String(response.status)}.`);
	const value = object(await response.json()) ?? {};
	const label = typeof value.email === "string" ? value.email : typeof value.name === "string" ? value.name : "Google";
	return {
		id: label.toLocaleLowerCase("en-US"),
		label
	};
}
//#endregion
//#region lib/types/collector.js
function record(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
function text(value) {
	return typeof value === "string" && value.trim() ? value.trim() : void 0;
}
function compact(value, max = 900) {
	return (value ?? "").replace(/\s+/gu, " ").trim().slice(0, max);
}
async function json(url, token, signal) {
	const response = await fetch(url, {
		headers: {
			Authorization: `Bearer ${token}`,
			Accept: "application/json"
		},
		signal
	});
	if (!response.ok) throw new Error(`${new URL(url).hostname} failed with HTTP ${String(response.status)}.`);
	return record(await response.json()) ?? {};
}
async function collectMicrosoft(auth, settings, signal, account, deltaLink) {
	if (!settings.microsoftEnabled || !auth.configured()) return {
		items: [],
		cursor: deltaLink ?? ""
	};
	const token = await auth.token(account.id, signal, microsoftMailScopes(settings)), items = [];
	const calendarWork = collectMicrosoftCalendar(token, settings, account, signal);
	let next = validMicrosoftDelta(deltaLink) ? deltaLink : void 0;
	if (!next) {
		const initial = new URL("https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages/delta");
		initial.searchParams.set("$select", "id,subject,from,receivedDateTime,isRead,bodyPreview,importance,webLink");
		initial.searchParams.set("$filter", `receivedDateTime ge ${(/* @__PURE__ */ new Date(Date.now() - settings.lookbackHours * 36e5)).toISOString()}`);
		initial.searchParams.set("$orderby", "receivedDateTime desc");
		initial.searchParams.set("$top", String(settings.maxItems));
		next = initial.toString();
	}
	let nextCursor = deltaLink ?? "";
	while (next) {
		const page = await json(next, token, signal);
		for (const raw of Array.isArray(page.value) ? page.value : []) {
			const row = record(raw);
			if (!row || record(row["@removed"])) continue;
			const from = record(record(row.from)?.emailAddress), id = text(row.id), title = text(row.subject), timestamp = text(row.receivedDateTime);
			if (!id || !title || !timestamp) continue;
			items.push({
				id: `microsoft:${account.id}:mail:${id}`,
				source: "microsoft",
				accountId: account.id,
				accountLabel: account.label,
				kind: "email",
				category: "information",
				title,
				summary: compact(text(row.bodyPreview)),
				timestamp,
				sender: text(from?.name) ?? text(from?.address),
				url: text(row.webLink),
				unread: row.isRead === false,
				importance: text(row.importance)
			});
		}
		const pageNext = text(page["@odata.nextLink"]), pageDelta = text(page["@odata.deltaLink"]);
		if (pageNext) next = pageNext;
		else {
			if (pageDelta) nextCursor = pageDelta;
			next = void 0;
		}
	}
	items.push(...await calendarWork);
	if (!nextCursor) throw new Error("Microsoft Graph did not return a deltaLink.");
	return {
		items,
		cursor: nextCursor
	};
}
async function collectMicrosoftTeams(auth, settings, signal, account, cursor) {
	if (!settings.microsoftEnabled || !settings.microsoftTeamsEnabled || !auth.configured()) return {
		items: [],
		cursor: cursor ?? ""
	};
	const token = await auth.token(account.id, signal, microsoftTeamsScopes()), startedAt = (/* @__PURE__ */ new Date()).toISOString();
	const lookback = (/* @__PURE__ */ new Date(Date.now() - settings.lookbackHours * 36e5)).toISOString();
	const since = validTeamsCursor(cursor) ? (/* @__PURE__ */ new Date(Date.parse(cursor) - 12e4)).toISOString() : lookback;
	const [chatItems, channelItems] = await Promise.all([collectTeamsChats(token, settings, account, since, signal), collectTeamsChannels(token, settings, account, since, signal)]);
	return {
		items: deduplicate([...chatItems, ...channelItems]).slice(0, settings.maxItems * 2),
		cursor: startedAt
	};
}
async function collectGoogle(auth, settings, signal, account, historyId) {
	if (!settings.googleEnabled || !auth.configured()) return {
		items: [],
		cursor: historyId ?? ""
	};
	const token = await auth.token(account.id, signal), items = [];
	const calendarWork = collectGoogleCalendar(token, settings, account, signal);
	let ids = [], nextCursor = validGoogleHistory(historyId) ? historyId : "";
	if (validGoogleHistory(historyId)) {
		const incremental = await googleHistory(token, historyId, signal);
		if (incremental) {
			ids = incremental.ids.slice(0, settings.maxItems);
			nextCursor = incremental.historyId;
		} else nextCursor = "";
	}
	if (!nextCursor) {
		const listUrl = new URL("https://gmail.googleapis.com/gmail/v1/users/me/messages");
		const days = Math.max(1, Math.ceil(settings.lookbackHours / 24));
		listUrl.searchParams.set("maxResults", String(settings.maxItems));
		listUrl.searchParams.set("q", `newer_than:${String(days)}d -category:promotions -category:social`);
		const list = await json(listUrl, token, signal);
		ids = (Array.isArray(list.messages) ? list.messages : []).flatMap((raw) => {
			const id = text(record(raw)?.id);
			return id ? [id] : [];
		}).slice(0, settings.maxItems);
		nextCursor = text((await json("https://gmail.googleapis.com/gmail/v1/users/me/profile", token, signal)).historyId) ?? "";
	}
	const mailItems = await mapLimited(ids, 4, async (id) => {
		const detailUrl = new URL(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}`);
		detailUrl.searchParams.set("format", "metadata");
		for (const header of [
			"From",
			"Subject",
			"Date"
		]) detailUrl.searchParams.append("metadataHeaders", header);
		const detail = await json(detailUrl, token, signal), payload = record(detail.payload);
		const headers = /* @__PURE__ */ new Map();
		for (const rawHeader of Array.isArray(payload?.headers) ? payload.headers : []) {
			const header = record(rawHeader), name = text(header?.name), value = text(header?.value);
			if (name && value) headers.set(name.toLowerCase(), value);
		}
		if ((Array.isArray(detail.labelIds) ? detail.labelIds.filter((value) => typeof value === "string") : []).some((label) => [
			"CATEGORY_PROMOTIONS",
			"CATEGORY_SOCIAL",
			"SPAM",
			"TRASH"
		].includes(label))) return void 0;
		const internal = typeof detail.internalDate === "string" ? Number(detail.internalDate) : NaN;
		const title = headers.get("subject") ?? "(No subject)", timestamp = Number.isFinite(internal) ? new Date(internal).toISOString() : new Date(headers.get("date") ?? Date.now()).toISOString();
		return {
			id: `google:${account.id}:mail:${id}`,
			source: "google",
			accountId: account.id,
			accountLabel: account.label,
			kind: "email",
			category: "information",
			title,
			summary: compact(text(detail.snippet)),
			timestamp,
			sender: headers.get("from"),
			unread: Array.isArray(detail.labelIds) && detail.labelIds.includes("UNREAD"),
			url: `https://mail.google.com/mail/u/0/#inbox/${id}`
		};
	});
	items.push(...mailItems.filter((item) => item !== void 0));
	if (!nextCursor) throw new Error("Gmail did not return a historyId.");
	items.push(...await calendarWork);
	return {
		items,
		cursor: nextCursor
	};
}
function deduplicate(items) {
	const seen = /* @__PURE__ */ new Set(), result = [];
	for (const item of [...items].sort((a, b) => b.timestamp.localeCompare(a.timestamp))) {
		const key = `${item.kind}\0${item.title.toLocaleLowerCase()}\0${item.timestamp.slice(0, 13)}`;
		if (seen.has(key)) continue;
		seen.add(key);
		result.push(item);
	}
	return result;
}
async function collectMicrosoftCalendar(token, settings, account, signal) {
	const start = /* @__PURE__ */ new Date(), end = new Date(start.getTime() + 36 * 36e5), calendar = new URL("https://graph.microsoft.com/v1.0/me/calendarView");
	calendar.searchParams.set("startDateTime", start.toISOString());
	calendar.searchParams.set("endDateTime", end.toISOString());
	calendar.searchParams.set("$top", String(settings.maxItems));
	calendar.searchParams.set("$orderby", "start/dateTime");
	calendar.searchParams.set("$select", "id,subject,start,end,organizer,location,webLink,isCancelled");
	const page = await json(calendar, token, signal), result = [];
	for (const raw of Array.isArray(page.value) ? page.value : []) {
		const row = record(raw);
		if (!row || row.isCancelled === true) continue;
		const timestamp = text(record(row.start)?.dateTime), id = text(row.id), title = text(row.subject);
		if (!id || !title || !timestamp) continue;
		const organizer = record(record(row.organizer)?.emailAddress), location = text(record(row.location)?.displayName);
		result.push({
			id: `microsoft:${account.id}:event:${id}`,
			source: "microsoft",
			accountId: account.id,
			accountLabel: account.label,
			kind: "event",
			category: "schedule",
			title,
			summary: compact([text(organizer?.name), location].filter(Boolean).join(" · ")),
			timestamp,
			sender: text(organizer?.name) ?? text(organizer?.address),
			url: text(row.webLink)
		});
	}
	return result;
}
async function collectGoogleCalendar(token, settings, account, signal) {
	const calendar = new URL("https://www.googleapis.com/calendar/v3/calendars/primary/events");
	calendar.searchParams.set("timeMin", (/* @__PURE__ */ new Date()).toISOString());
	calendar.searchParams.set("timeMax", new Date(Date.now() + 36 * 36e5).toISOString());
	calendar.searchParams.set("maxResults", String(settings.maxItems));
	calendar.searchParams.set("singleEvents", "true");
	calendar.searchParams.set("orderBy", "startTime");
	const page = await json(calendar, token, signal), result = [];
	for (const raw of Array.isArray(page.items) ? page.items : []) {
		const row = record(raw);
		if (!row || row.status === "cancelled") continue;
		const id = text(row.id), title = text(row.summary), timestamp = text(record(row.start)?.dateTime) ?? text(record(row.start)?.date);
		if (!id || !title || !timestamp) continue;
		result.push({
			id: `google:${account.id}:event:${id}`,
			source: "google",
			accountId: account.id,
			accountLabel: account.label,
			kind: "event",
			category: "schedule",
			title,
			summary: compact([text(row.organizer && record(row.organizer)?.displayName), text(row.location)].filter(Boolean).join(" · ")),
			timestamp,
			sender: text(record(row.organizer)?.displayName) ?? text(record(row.organizer)?.email),
			url: text(row.htmlLink)
		});
	}
	return result;
}
async function collectTeamsChats(token, settings, account, since, signal) {
	const listUrl = new URL("https://graph.microsoft.com/v1.0/me/chats");
	listUrl.searchParams.set("$top", String(Math.min(20, settings.maxItems)));
	listUrl.searchParams.set("$expand", "lastMessagePreview");
	listUrl.searchParams.set("$orderby", "lastMessagePreview/createdDateTime desc");
	const page = await json(listUrl, token, signal);
	return (await mapLimited((Array.isArray(page.value) ? page.value : []).flatMap((raw) => {
		const row = record(raw), id = text(row?.id), updated = text(record(row?.lastMessagePreview)?.createdDateTime) ?? text(row?.lastUpdatedDateTime);
		return row && id && (!updated || updated >= since) ? [{
			id,
			topic: text(row.topic),
			chatType: text(row.chatType)
		}] : [];
	}).slice(0, Math.min(20, settings.maxItems)), 4, async (chat) => {
		const url = new URL(`https://graph.microsoft.com/v1.0/chats/${encodeURIComponent(chat.id)}/messages`);
		url.searchParams.set("$top", String(Math.min(50, settings.maxItems)));
		const messages = await json(url, token, signal), title = chat.topic ?? (chat.chatType === "meeting" ? "Teams meeting chat" : chat.chatType === "oneOnOne" ? "Teams chat" : "Teams group chat");
		return (Array.isArray(messages.value) ? messages.value : []).flatMap((raw) => {
			const item = teamsItem(record(raw), {
				id: `chat:${chat.id}`,
				title,
				account
			}, since);
			return item ? [item] : [];
		});
	})).flat().sort((left, right) => right.timestamp.localeCompare(left.timestamp)).slice(0, settings.maxItems);
}
async function collectTeamsChannels(token, settings, account, since, signal) {
	const teamsPage = await json(new URL("https://graph.microsoft.com/v1.0/me/joinedTeams"), token, signal);
	return (await mapLimited((await mapLimited((Array.isArray(teamsPage.value) ? teamsPage.value : []).flatMap((raw) => {
		const row = record(raw), id = text(row?.id), label = text(row?.displayName);
		return id && label ? [{
			id,
			label
		}] : [];
	}).slice(0, Math.min(12, settings.maxItems)), 4, async (team) => {
		const url = new URL(`https://graph.microsoft.com/v1.0/teams/${encodeURIComponent(team.id)}/channels`);
		url.searchParams.set("$select", "id,displayName");
		const page = await json(url, token, signal);
		return (Array.isArray(page.value) ? page.value : []).flatMap((raw) => {
			const row = record(raw), id = text(row?.id), label = text(row?.displayName);
			return id && label ? [{
				id,
				label,
				team
			}] : [];
		});
	})).flat().slice(0, Math.min(24, settings.maxItems * 2)), 4, async (channel) => {
		const url = new URL(`https://graph.microsoft.com/v1.0/teams/${encodeURIComponent(channel.team.id)}/channels/${encodeURIComponent(channel.id)}/messages`);
		url.searchParams.set("$top", String(Math.min(50, settings.maxItems)));
		url.searchParams.set("$expand", "replies");
		const page = await json(url, token, signal), result = [];
		for (const raw of Array.isArray(page.value) ? page.value : []) {
			const row = record(raw), item = teamsItem(row, {
				id: `channel:${channel.team.id}:${channel.id}`,
				title: `${channel.team.label} · ${channel.label}`,
				account
			}, since);
			if (item) result.push(item);
			for (const reply of Array.isArray(row?.replies) ? row.replies : []) {
				const replyItem = teamsItem(record(reply), {
					id: `channel:${channel.team.id}:${channel.id}`,
					title: `${channel.team.label} · ${channel.label}`,
					account
				}, since);
				if (replyItem) result.push(replyItem);
			}
		}
		return result;
	})).flat().sort((left, right) => right.timestamp.localeCompare(left.timestamp)).slice(0, settings.maxItems);
}
function teamsItem(row, context, since) {
	if (!row || row.deletedDateTime || text(row.messageType) && text(row.messageType) !== "message") return void 0;
	const id = text(row.id), timestamp = text(row.lastModifiedDateTime) ?? text(row.createdDateTime), content = plainTeamsText(text(record(row.body)?.content));
	if (!id || !timestamp || timestamp < since || !content) return void 0;
	const from = record(row.from), sender = text(record(from?.user)?.displayName) ?? text(record(from?.application)?.displayName);
	const subject = text(row.subject), title = subject ? `${context.title}: ${subject}` : context.title;
	return {
		id: `teams:${context.account.id}:${context.id}:${id}`,
		source: "teams",
		accountId: context.account.id,
		accountLabel: context.account.label,
		kind: "message",
		category: "information",
		title,
		summary: content,
		timestamp,
		sender,
		url: text(row.webUrl)
	};
}
function plainTeamsText(value) {
	if (!value) return "";
	let output = "", insideTag = false;
	for (const character of value) {
		if (character === "<") {
			insideTag = true;
			output += " ";
			continue;
		}
		if (character === ">") {
			insideTag = false;
			output += " ";
			continue;
		}
		if (!insideTag) output += character;
	}
	return compact(output.replaceAll("&nbsp;", " ").replaceAll("&amp;", "&").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", "\"").replaceAll("&#39;", "'"));
}
async function mapLimited(values, limit, operation) {
	const result = new Array(values.length);
	let next = 0;
	const worker = async () => {
		while (next < values.length) {
			const index = next++;
			result[index] = await operation(values[index]);
		}
	};
	await Promise.all(Array.from({ length: Math.min(Math.max(1, limit), values.length) }, worker));
	return result;
}
function validMicrosoftDelta(value) {
	if (!value) return false;
	try {
		const url = new URL(value);
		return url.protocol === "https:" && url.hostname === "graph.microsoft.com" && url.pathname.includes("/messages/delta");
	} catch {
		return false;
	}
}
function validGoogleHistory(value) {
	return typeof value === "string" && value.length > 0 && [...value].every((character) => character >= "0" && character <= "9");
}
function validTeamsCursor(value) {
	return typeof value === "string" && value.length >= 20 && Number.isFinite(Date.parse(value));
}
async function googleHistory(token, startHistoryId, signal) {
	const ids = /* @__PURE__ */ new Set();
	let next = new URL("https://gmail.googleapis.com/gmail/v1/users/me/history"), latest = startHistoryId;
	next.searchParams.set("startHistoryId", startHistoryId);
	next.searchParams.append("historyTypes", "messageAdded");
	next.searchParams.set("maxResults", "500");
	while (next) {
		const response = await fetch(next, {
			headers: {
				Authorization: `Bearer ${token}`,
				Accept: "application/json"
			},
			signal
		});
		if (response.status === 404) return void 0;
		if (!response.ok) throw new Error(`gmail.googleapis.com failed with HTTP ${String(response.status)}.`);
		const page = record(await response.json()) ?? {};
		latest = text(page.historyId) ?? latest;
		for (const raw of Array.isArray(page.history) ? page.history : []) {
			const history = record(raw);
			for (const addition of Array.isArray(history?.messagesAdded) ? history.messagesAdded : []) {
				const id = text(record(record(addition)?.message)?.id);
				if (id) ids.add(id);
			}
		}
		const tokenValue = text(page.nextPageToken);
		if (!tokenValue) break;
		const following = new URL(next);
		following.searchParams.set("pageToken", tokenValue);
		next = following;
	}
	return {
		ids: [...ids],
		historyId: latest
	};
}
//#endregion
//#region lib/types/store.js
function databasePath() {
	const home = process.env.DSH_HOME;
	if (!home?.trim()) throw new Error("Morrow My Day requires DSH_HOME.");
	return join(resolve(home), "storages", "morrow-my-day", "my-day.sqlite");
}
var MyDayStore = class {
	db;
	constructor(path = databasePath()) {
		mkdirSync(dirname(path), { recursive: true });
		this.db = new DatabaseSync(path);
		this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS state(key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS history(id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL, value TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS idx_my_day_history_created ON history(created_at DESC);`);
	}
	load() {
		const row = this.db.prepare("SELECT value FROM state WHERE key='snapshot'").get();
		if (!row) return void 0;
		try {
			return JSON.parse(row.value);
		} catch {
			return;
		}
	}
	loadCursors() {
		const row = this.db.prepare("SELECT value FROM state WHERE key='cursors'").get();
		if (!row) return {};
		try {
			return JSON.parse(row.value);
		} catch {
			return {};
		}
	}
	saveCursors(cursors) {
		this.db.prepare("INSERT INTO state(key,value) VALUES('cursors',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify(cursors));
	}
	loadAnalysisVersion() {
		const row = this.db.prepare("SELECT value FROM state WHERE key='analysis-version'").get();
		return row === void 0 ? 0 : Number(row.value) || 0;
	}
	saveAnalysisVersion(version) {
		this.db.prepare("INSERT INTO state(key,value) VALUES('analysis-version',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(String(version));
	}
	save(snapshot) {
		const value = JSON.stringify(snapshot);
		this.db.prepare("INSERT INTO state(key,value) VALUES('snapshot',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(value);
		if (snapshot.lastScanAt) {
			this.db.prepare("INSERT INTO history(created_at,value) VALUES(?,?)").run(snapshot.lastScanAt, value);
			this.db.prepare("DELETE FROM history WHERE id NOT IN (SELECT id FROM history ORDER BY id DESC LIMIT 30)").run();
		}
	}
	close() {
		this.db.close();
	}
};
//#endregion
//#region lib/types/controller.js
const ANALYSIS_VERSION = 2;
const SYSTEM = `You create a concise personal workday briefing from email and calendar metadata. Understand each item semantically; do not classify by isolated keywords. Return only JSON:
{"headline":"one short sentence","items":[{"id":"exact input id","category":"important|action|schedule|information","visibility":"show|hide","summary":"one short useful sentence","reason":"short explanation of the classification"}]}
Mandatory output language: write every headline, summary, and reason in natural concise Vietnamese, even when the source content is English. Preserve proper names and technical identifiers. Use action only when a concrete response or task is reasonably required. Use important for genuine security alerts, deadlines, approvals, or high-impact changes. Hide transient authentication codes, expired one-time notices, newsletters, promotions, and automated noise when they need no user attention. Keep a genuine sign-in alert visible even when it concerns authentication. Keep calendar entries in schedule. Do not invent facts, actions, or urgency.`;
const HEADLINE_SYSTEM = `Write one concise natural Vietnamese headline for a personal workday briefing from already-classified active items. Mention the most important concrete topics. Do not merely count items. Do not invent facts or urgency. Preserve proper names and technical identifiers. Return only JSON: {"headline":"one concise sentence"}.`;
function initial(config) {
	const settings = settings$1(config);
	return {
		revision: 0,
		phase: "idle",
		settings,
		microsoft: {
			phase: settings.microsoftClientId ? "disconnected" : "unconfigured",
			accounts: []
		},
		google: {
			phase: settings.googleClientId ? "disconnected" : "unconfigured",
			accounts: []
		},
		items: [],
		stats: {
			emails: 0,
			messages: 0,
			events: 0,
			important: 0,
			actions: 0
		},
		headline: "Kết nối tài khoản rồi quét ngày làm việc của anh."
	};
}
function parseBriefing(output) {
	const start = output.indexOf("{"), end = output.lastIndexOf("}"), items = /* @__PURE__ */ new Map();
	if (start < 0 || end <= start) return { items };
	try {
		const value = JSON.parse(output.slice(start, end + 1));
		for (const raw of Array.isArray(value.items) ? value.items : []) {
			if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
			const row = raw, category = row.category;
			if (typeof row.id !== "string" || typeof row.summary !== "string" || ![
				"important",
				"action",
				"schedule",
				"information"
			].includes(String(category))) continue;
			items.set(row.id, {
				category,
				summary: row.summary.trim().slice(0, 500),
				visible: row.visibility !== "hide",
				...typeof row.reason === "string" && row.reason.trim() ? { reason: row.reason.trim().slice(0, 500) } : {}
			});
		}
		return {
			headline: typeof value.headline === "string" ? value.headline.trim().slice(0, 240) : void 0,
			items
		};
	} catch {
		return { items };
	}
}
function parseHeadline(output) {
	const start = output.indexOf("{"), end = output.lastIndexOf("}");
	if (start < 0 || end <= start) return void 0;
	try {
		const value = JSON.parse(output.slice(start, end + 1));
		return typeof value.headline === "string" && value.headline.trim() ? value.headline.trim().slice(0, 240) : void 0;
	} catch {
		return;
	}
}
var MyDayController = class {
	ctx;
	config;
	store;
	snapshot;
	listeners = /* @__PURE__ */ new Set();
	timer;
	scanWork;
	lifetime = new AbortController();
	cursors;
	analysisVersion;
	microsoft;
	google;
	constructor(ctx, config, store = new MyDayStore()) {
		this.ctx = ctx;
		this.config = config;
		this.store = store;
		this.snapshot = store.load() ?? initial(config);
		this.snapshot = {
			...this.snapshot,
			settings: settings$1(config),
			phase: "idle",
			error: void 0,
			stats: {
				...this.snapshot.stats,
				messages: this.snapshot.stats.messages ?? 0
			},
			microsoft: {
				...this.snapshot.microsoft,
				accounts: Array.isArray(this.snapshot.microsoft.accounts) ? this.snapshot.microsoft.accounts : []
			},
			google: {
				...this.snapshot.google,
				accounts: Array.isArray(this.snapshot.google.accounts) ? this.snapshot.google.accounts : []
			}
		};
		this.cursors = store.loadCursors();
		this.analysisVersion = store.loadAnalysisVersion();
		this.microsoft = new MicrosoftAuth(ctx, () => settings$1(config));
		this.google = new GoogleAuth(ctx, () => settings$1(config));
	}
	start() {
		const tick = async () => {
			try {
				await this.refreshAccounts();
				if (this.snapshot.settings.enabled && this.connected()) await this.scan();
			} catch (error) {
				this.ctx.logger.warn(`my-day: automatic scan failed: ${String(error)}`);
			} finally {
				this.scheduleNext();
			}
		};
		this.timer = setTimeout(() => {
			tick();
		}, 15e3);
		this.timer.unref?.();
		return async () => {
			if (this.timer) clearTimeout(this.timer);
			this.lifetime.abort();
			await this.scanWork?.catch(() => void 0);
			this.store.close();
		};
	}
	current() {
		return this.snapshot;
	}
	wait(revision, signal) {
		if (this.snapshot.revision !== revision) return Promise.resolve(this.snapshot);
		return new Promise((resolve, reject) => {
			const changed = () => {
				cleanup();
				resolve(this.snapshot);
			}, aborted = () => {
				cleanup();
				reject(signal.reason);
			};
			const cleanup = () => {
				this.listeners.delete(changed);
				signal.removeEventListener("abort", aborted);
			};
			this.listeners.add(changed);
			signal.addEventListener("abort", aborted, { once: true });
		});
	}
	async saveSettings(input) {
		await this.ctx.settings.update("morrow-my-day", input);
		this.update({ settings: settings$1(this.config) });
		await this.refreshAccounts();
		return this.snapshot;
	}
	async importGoogle(input) {
		const fields = parseGoogleOAuth(input.document, input.fileName);
		await this.google.saveClientSecret(fields.clientSecret);
		await this.ctx.settings.update("morrow-my-day", {
			googleOAuthFileName: fields.fileName,
			googleProjectId: fields.projectId,
			googleClientId: fields.clientId
		});
		this.update({
			settings: settings$1(this.config),
			google: {
				phase: "disconnected",
				accounts: []
			}
		});
		return this.snapshot;
	}
	async importExisting(source) {
		const descriptor = this.ctx.settings.describe().find((row) => row.ns === (source === "microsoft" ? "microsoft365" : "google-workspace"));
		const value = descriptor?.value !== null && typeof descriptor?.value === "object" && !Array.isArray(descriptor.value) ? descriptor.value : void 0;
		if (!value) throw new Error(source === "microsoft" ? "No Microsoft 365 configuration is available." : "No Google Workspace configuration is available.");
		if (source === "microsoft") {
			if (typeof value.clientId !== "string" || value.clientId.trim() === "") throw new Error("The Microsoft 365 configuration has no Client ID.");
			await this.ctx.settings.update("morrow-my-day", {
				microsoftTenantId: typeof value.tenantId === "string" ? value.tenantId : "organizations",
				microsoftClientId: value.clientId,
				microsoftScopes: DEFAULT_MICROSOFT_SCOPES
			});
		} else {
			if (typeof value.clientId !== "string" || value.clientId.trim() === "" || typeof value.clientSecret !== "string" || value.clientSecret.trim() === "") throw new Error("The Google Workspace configuration has no reusable OAuth Desktop client.");
			await this.google.saveClientSecret(value.clientSecret);
			await this.ctx.settings.update("morrow-my-day", {
				googleOAuthFileName: typeof value.oauthFileName === "string" ? value.oauthFileName : "Imported from Google Workspace",
				googleProjectId: typeof value.projectId === "string" ? value.projectId : "",
				googleClientId: value.clientId
			});
		}
		this.update({ settings: settings$1(this.config) });
		await this.refreshAccounts();
		return this.snapshot;
	}
	async connectMicrosoft() {
		const existing = this.snapshot.microsoft.accounts;
		this.update({ microsoft: {
			phase: "connecting",
			accounts: existing
		} });
		try {
			await this.microsoft.connect((notice) => {
				this.update({ microsoft: {
					phase: "connecting",
					accounts: existing,
					code: notice.userCode,
					authorizationUrl: notice.verificationUri
				} });
			}, this.lifetime.signal);
			const accounts = await this.microsoft.accounts();
			this.update({ microsoft: {
				phase: "connected",
				accounts
			} });
		} catch (error) {
			this.update({ microsoft: {
				phase: "error",
				accounts: existing,
				error: String(error)
			} });
			throw error;
		}
		return this.snapshot;
	}
	async connectGoogle() {
		const existing = this.snapshot.google.accounts;
		this.update({ google: {
			phase: "connecting",
			accounts: existing
		} });
		try {
			await this.google.connect((notice) => {
				this.update({ google: {
					phase: "connecting",
					accounts: existing,
					authorizationUrl: notice.authorizationUrl
				} });
			}, this.lifetime.signal);
			const accounts = await this.google.accounts();
			this.update({ google: {
				phase: "connected",
				accounts
			} });
		} catch (error) {
			this.update({ google: {
				phase: "error",
				accounts: existing,
				error: String(error)
			} });
			throw error;
		}
		return this.snapshot;
	}
	async disconnectMicrosoft(accountId) {
		await this.microsoft.signOut(accountId);
		const accounts = await this.microsoft.accounts();
		this.update({ microsoft: {
			phase: accounts.length ? "connected" : "disconnected",
			accounts
		} });
		return this.snapshot;
	}
	async disconnectGoogle(accountId) {
		await this.google.signOut(accountId);
		const accounts = await this.google.accounts();
		this.update({ google: {
			phase: accounts.length ? "connected" : "disconnected",
			accounts
		} });
		return this.snapshot;
	}
	async refreshAccounts() {
		const settings = settings$1(this.config);
		const microsoftAccounts = settings.microsoftClientId ? await this.microsoft.accounts() : [];
		const googleAccounts = settings.googleClientId ? await this.google.accounts() : [];
		const microsoft = !settings.microsoftClientId ? {
			phase: "unconfigured",
			accounts: []
		} : {
			phase: microsoftAccounts.length ? "connected" : "disconnected",
			accounts: microsoftAccounts
		};
		const google = !settings.googleClientId ? {
			phase: "unconfigured",
			accounts: []
		} : {
			phase: googleAccounts.length ? "connected" : "disconnected",
			accounts: googleAccounts
		};
		this.update({
			settings,
			microsoft,
			google
		}, false);
		return this.snapshot;
	}
	scan() {
		if (this.scanWork) return this.scanWork;
		const work = this.scanNow().finally(() => {
			if (this.scanWork === work) this.scanWork = void 0;
		});
		this.scanWork = work;
		return work;
	}
	async scanNow() {
		const settings = settings$1(this.config), signal = this.lifetime.signal, needsReanalysis = this.analysisVersion !== ANALYSIS_VERSION;
		this.update({
			phase: "scanning",
			settings,
			error: void 0
		});
		try {
			const work = [];
			for (const account of this.snapshot.microsoft.accounts) {
				const mailSource = `microsoft:${account.id}:mail`;
				work.push({
					source: mailSource,
					run: () => collectMicrosoft(this.microsoft, settings, signal, account, needsReanalysis ? void 0 : this.cursors[mailSource])
				});
				if (settings.microsoftTeamsEnabled) {
					const teamsSource = `microsoft:${account.id}:teams`;
					work.push({
						source: teamsSource,
						run: () => collectMicrosoftTeams(this.microsoft, settings, signal, account, needsReanalysis ? void 0 : this.cursors[teamsSource])
					});
				}
			}
			for (const account of this.snapshot.google.accounts) {
				const source = `google:${account.id}:gmail`;
				work.push({
					source,
					run: () => collectGoogle(this.google, settings, signal, account, needsReanalysis ? void 0 : this.cursors[source])
				});
			}
			const settled = await runLimited(work, 4);
			const failures = settled.filter((row) => row.status === "rejected");
			const batches = settled.flatMap((row) => row.status === "fulfilled" ? [row.value] : []);
			let nextCursors = this.cursors;
			for (const { source, batch } of batches) nextCursors = {
				...nextCursors,
				[source]: batch.cursor
			};
			const items = deduplicate(batches.flatMap((row) => row.batch.items)).slice(0, settings.maxItems * 2);
			let analysisSucceeded = true;
			const briefing = await this.summarize(items, signal).catch((error) => {
				analysisSucceeded = false;
				this.ctx.logger.warn(`my-day: model summary failed: ${String(error)}`);
				return {
					headline: void 0,
					items: /* @__PURE__ */ new Map()
				};
			});
			if (!needsReanalysis || analysisSucceeded) {
				this.cursors = nextCursors;
				this.store.saveCursors(this.cursors);
				if (needsReanalysis) {
					this.analysisVersion = ANALYSIS_VERSION;
					this.store.saveAnalysisVersion(ANALYSIS_VERSION);
				}
			}
			const now = /* @__PURE__ */ new Date(), nextScanAt = new Date(now.getTime() + settings.scanIntervalMinutes * 6e4).toISOString();
			const merged = new Map(needsReanalysis ? [] : this.snapshot.items.map((item) => [item.id, item]));
			for (const item of items) {
				const value = briefing.items.get(item.id);
				if (value?.visible === false) {
					merged.delete(item.id);
					continue;
				}
				merged.set(item.id, {
					...item,
					...value === void 0 ? {} : {
						category: value.category,
						summary: value.summary || item.summary,
						reason: value.reason
					}
				});
			}
			const cutoff = now.getTime() - settings.lookbackHours * 36e5;
			const enriched = [...merged.values()].filter((item) => {
				const time = Date.parse(item.timestamp);
				return Number.isFinite(time) && (item.kind === "event" ? time >= now.getTime() - 36e5 : time >= cutoff);
			}).sort((left, right) => right.timestamp.localeCompare(left.timestamp)).slice(0, settings.maxItems * 4);
			const stats = statsOf(enriched);
			const error = failures.length === 0 ? void 0 : failures.map((row) => String(row.reason)).join(" | ");
			const headline = await this.summarizeHeadline(enriched, signal).catch((headlineError) => {
				this.ctx.logger.warn(`my-day: headline summary failed: ${String(headlineError)}`);
			}) ?? resolveHeadline(this.snapshot.headline, briefing.headline, items.length, sameItemIds(this.snapshot.items, enriched), stats);
			this.update({
				phase: error ? "error" : "idle",
				items: enriched,
				stats,
				headline,
				lastScanAt: now.toISOString(),
				nextScanAt,
				error
			});
			this.store.save(this.snapshot);
			return this.snapshot;
		} catch (error) {
			this.update({
				phase: "error",
				error: error instanceof Error ? error.message : String(error)
			});
			throw error;
		}
	}
	async summarize(items, signal) {
		if (items.length === 0) return {
			headline: "Hiện chưa có nội dung nào cần anh chú ý.",
			items: /* @__PURE__ */ new Map()
		};
		const route = this.ctx.agentDefaultModel.currentSelection(), input = `Hãy phân loại dữ liệu sau và viết toàn bộ headline, summary, reason bằng tiếng Việt tự nhiên, ngắn gọn.\n${JSON.stringify(items.map(({ id, source, kind, title, summary, timestamp, sender, unread, importance }) => ({
			id,
			source,
			kind,
			title,
			summary,
			timestamp,
			sender,
			unread,
			importance
		})))}`;
		let output = "";
		for await (const chunk of this.ctx.llm.stream({
			provider: route.provider,
			model: route.model,
			...route.reasoningEffort === void 0 ? {} : { reasoningEffort: route.reasoningEffort },
			system: SYSTEM,
			messages: [{
				role: "user",
				content: [{
					type: "text",
					text: input
				}]
			}],
			purpose: "morrow-my-day",
			maxTokens: 1800,
			signal
		})) if (chunk.type === "text-delta") output += chunk.text;
		else if (chunk.type === "block-end" && chunk.block?.type === "text" && output === "") output += chunk.block.text;
		else if (chunk.type === "finish" && chunk.reason.kind === "error") throw new Error("My Day model request failed.");
		const briefing = parseBriefing(output);
		if (!briefing.headline || briefing.items.size === 0) throw new Error("My Day model returned an invalid briefing.");
		return briefing;
	}
	async summarizeHeadline(items, signal) {
		if (items.length === 0) return "Hiện chưa có nội dung nào cần anh chú ý.";
		const route = this.ctx.agentDefaultModel.currentSelection();
		const input = JSON.stringify(items.map(({ category, title, summary, reason, timestamp, accountLabel }) => ({
			category,
			title,
			summary,
			reason,
			timestamp,
			accountLabel
		})));
		let output = "";
		for await (const chunk of this.ctx.llm.stream({
			provider: route.provider,
			model: route.model,
			...route.reasoningEffort === void 0 ? {} : { reasoningEffort: route.reasoningEffort },
			system: HEADLINE_SYSTEM,
			messages: [{
				role: "user",
				content: [{
					type: "text",
					text: input
				}]
			}],
			purpose: "morrow-my-day",
			maxTokens: 220,
			signal
		})) if (chunk.type === "text-delta") output += chunk.text;
		else if (chunk.type === "block-end" && chunk.block?.type === "text" && output === "") output += chunk.block.text;
		else if (chunk.type === "finish" && chunk.reason.kind === "error") throw new Error("My Day headline request failed.");
		const headline = parseHeadline(output);
		if (!headline) throw new Error("My Day headline request returned invalid output.");
		return headline;
	}
	connected() {
		return this.snapshot.microsoft.accounts.length > 0 || this.snapshot.google.accounts.length > 0;
	}
	scheduleNext() {
		if (this.lifetime.signal.aborted) return;
		if (this.timer) clearTimeout(this.timer);
		this.timer = setTimeout(() => {
			this.refreshAccounts().then(() => this.snapshot.settings.enabled && this.connected() ? this.scan() : void 0).catch((error) => {
				this.ctx.logger.warn(`my-day: automatic scan failed: ${String(error)}`);
			}).finally(() => {
				this.scheduleNext();
			});
		}, Math.max(15, settings$1(this.config).scanIntervalMinutes) * 6e4);
		this.timer.unref?.();
	}
	update(patch, notify = true) {
		this.snapshot = {
			...this.snapshot,
			...patch,
			revision: this.snapshot.revision + 1
		};
		if (notify) for (const listener of this.listeners) listener();
	}
};
function fallbackHeadline(stats) {
	if (stats.important || stats.actions) return `Có ${String(stats.important + stats.actions)} nội dung có thể cần anh chú ý.`;
	if (stats.events) return `Anh có ${String(stats.events)} sự kiện sắp tới và chưa có email khẩn.`;
	return "Hiện chưa có nội dung nào cần anh chú ý.";
}
function resolveHeadline(previous, candidate, fetchedCount, sameItems, stats) {
	if (fetchedCount > 0) return candidate ?? fallbackHeadline(stats);
	const contradictsStats = (stats.important > 0 || stats.actions > 0 || stats.events > 0) && ["Hiện chưa có nội dung nào cần anh chú ý.", "Nothing urgent is waiting right now."].includes(previous);
	return sameItems && !contradictsStats ? previous : fallbackHeadline(stats);
}
function sameItemIds(previous, current) {
	if (previous.length !== current.length) return false;
	const ids = new Set(previous.map((item) => item.id));
	return current.every((item) => ids.has(item.id));
}
function statsOf(items) {
	return {
		emails: items.filter((item) => item.kind === "email").length,
		messages: items.filter((item) => item.kind === "message").length,
		events: items.filter((item) => item.kind === "event").length,
		important: items.filter((item) => item.category === "important").length,
		actions: items.filter((item) => item.category === "action").length
	};
}
async function runLimited(work, limit) {
	const results = new Array(work.length);
	let next = 0;
	const worker = async () => {
		while (next < work.length) {
			const index = next++;
			const entry = work[index];
			try {
				results[index] = {
					status: "fulfilled",
					value: {
						source: entry.source,
						batch: await entry.run()
					}
				};
			} catch (reason) {
				results[index] = {
					status: "rejected",
					reason
				};
			}
		}
	};
	await Promise.all(Array.from({ length: Math.min(Math.max(1, limit), work.length) }, worker));
	return results;
}
//#endregion
//#region lib/types/client/my-day-remote.js
const settings = z$1.strictObject({
	enabled: z$1.boolean(),
	scanIntervalMinutes: z$1.number(),
	lookbackHours: z$1.number(),
	maxItems: z$1.number(),
	microsoftEnabled: z$1.boolean(),
	microsoftTeamsEnabled: z$1.boolean(),
	microsoftTenantId: z$1.string(),
	microsoftClientId: z$1.string(),
	microsoftScopes: z$1.string(),
	googleEnabled: z$1.boolean(),
	googleOAuthFileName: z$1.string(),
	googleProjectId: z$1.string(),
	googleClientId: z$1.string(),
	notificationsEnabled: z$1.boolean()
});
const account = z$1.strictObject({
	phase: z$1.enum([
		"unconfigured",
		"disconnected",
		"connecting",
		"connected",
		"error"
	]),
	accounts: z$1.array(z$1.strictObject({
		id: z$1.string(),
		label: z$1.string()
	})),
	code: z$1.string().optional(),
	authorizationUrl: z$1.string().optional(),
	error: z$1.string().optional()
});
const item = z$1.strictObject({
	id: z$1.string(),
	source: z$1.enum([
		"microsoft",
		"google",
		"teams"
	]),
	kind: z$1.enum([
		"email",
		"event",
		"message"
	]),
	category: z$1.enum([
		"important",
		"action",
		"schedule",
		"information"
	]),
	title: z$1.string(),
	summary: z$1.string(),
	timestamp: z$1.string(),
	reason: z$1.string().optional(),
	accountId: z$1.string().optional(),
	accountLabel: z$1.string().optional(),
	sender: z$1.string().optional(),
	url: z$1.string().optional(),
	unread: z$1.boolean().optional(),
	importance: z$1.string().optional()
});
const snapshot = z$1.strictObject({
	revision: z$1.number(),
	phase: z$1.enum([
		"idle",
		"scanning",
		"error"
	]),
	settings,
	microsoft: account,
	google: account,
	items: z$1.array(item),
	stats: z$1.strictObject({
		emails: z$1.number(),
		messages: z$1.number(),
		events: z$1.number(),
		important: z$1.number(),
		actions: z$1.number()
	}),
	headline: z$1.string(),
	lastScanAt: z$1.string().optional(),
	nextScanAt: z$1.string().optional(),
	error: z$1.string().optional()
});
const codec = (schema, symbol) => ({
	mode: "strict",
	typeSymbol: symbol,
	create: () => schema,
	jsonSchema: {
		type: "object",
		additionalProperties: true
	}
});
const snapshotCodec = codec(snapshot, "@huytech/morrow-my-day/client#MyDaySnapshot");
const settingsCodec = codec(settings, "@huytech/morrow-my-day#MyDaySettingsInput");
const googleImportCodec = codec(z$1.strictObject({
	fileName: z$1.string(),
	document: z$1.string()
}), "@huytech/morrow-my-day#GoogleOAuthImport");
const stringCodec = {
	mode: "strict",
	typeSymbol: "string",
	create: () => z$1.string(),
	jsonSchema: { type: "string" }
};
const sourceSchema = z$1.enum(["microsoft", "google"]);
const sourceCodec = {
	mode: "strict",
	typeSymbol: "@huytech/morrow-my-day#ExistingConfigSource",
	create: () => sourceSchema,
	jsonSchema: {
		type: "string",
		enum: ["microsoft", "google"]
	}
};
const myDayRemote = createTypertRemoteInfo({
	package: "@huytech/morrow-my-day",
	methods: {
		"morrowMyDay/watch": {
			service: "morrowMyDay",
			mode: "stream",
			invocation: { kind: "direct" },
			parameters: [],
			cancellation: { parameter: "signal" },
			result: snapshotCodec
		},
		"morrowMyDay/saveSettings": {
			service: "morrowMyDay",
			invocation: { kind: "direct" },
			parameters: [{
				name: "input",
				source: "json",
				codec: settingsCodec,
				strictCodec: settingsCodec
			}],
			result: snapshotCodec
		},
		"morrowMyDay/importGoogle": {
			service: "morrowMyDay",
			invocation: { kind: "direct" },
			parameters: [{
				name: "input",
				source: "json",
				codec: googleImportCodec,
				strictCodec: googleImportCodec
			}],
			result: snapshotCodec
		},
		"morrowMyDay/importExisting": {
			service: "morrowMyDay",
			invocation: { kind: "direct" },
			parameters: [{
				name: "source",
				source: "json",
				codec: sourceCodec,
				strictCodec: sourceCodec
			}],
			result: snapshotCodec
		},
		"morrowMyDay/connectMicrosoft": {
			service: "morrowMyDay",
			invocation: { kind: "direct" },
			parameters: [],
			result: snapshotCodec
		},
		"morrowMyDay/connectGoogle": {
			service: "morrowMyDay",
			invocation: { kind: "direct" },
			parameters: [],
			result: snapshotCodec
		},
		"morrowMyDay/disconnectMicrosoft": {
			service: "morrowMyDay",
			invocation: { kind: "direct" },
			parameters: [{
				name: "accountId",
				source: "json",
				codec: stringCodec,
				strictCodec: stringCodec
			}],
			result: snapshotCodec
		},
		"morrowMyDay/disconnectGoogle": {
			service: "morrowMyDay",
			invocation: { kind: "direct" },
			parameters: [{
				name: "accountId",
				source: "json",
				codec: stringCodec,
				strictCodec: stringCodec
			}],
			result: snapshotCodec
		},
		"morrowMyDay/scan": {
			service: "morrowMyDay",
			invocation: { kind: "direct" },
			parameters: [],
			result: snapshotCodec
		},
		"morrowMyDay/refreshAccounts": {
			service: "morrowMyDay",
			invocation: { kind: "direct" },
			parameters: [],
			result: snapshotCodec
		}
	}
}, z$1);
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
const MY_DAY_TYPERT = {
	package: "@huytech/morrow-my-day",
	face: "host",
	schemas: [],
	model: {
		services: [],
		events: [],
		objects: []
	},
	invocations: myDayRemote.descriptors
};
let MyDayRemoteService = (() => {
	let _classSuper = TypertRemoteService;
	let _instanceExtraInitializers = [];
	let _watch_decorators;
	let _saveSettings_decorators;
	let _importGoogle_decorators;
	let _importExisting_decorators;
	let _connectMicrosoft_decorators;
	let _connectGoogle_decorators;
	let _disconnectMicrosoft_decorators;
	let _disconnectGoogle_decorators;
	let _scan_decorators;
	let _refreshAccounts_decorators;
	return class MyDayRemoteService extends _classSuper {
		static {
			const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
			_watch_decorators = [Remote({ mode: "stream" })];
			_saveSettings_decorators = [Remote];
			_importGoogle_decorators = [Remote];
			_importExisting_decorators = [Remote];
			_connectMicrosoft_decorators = [Remote];
			_connectGoogle_decorators = [Remote];
			_disconnectMicrosoft_decorators = [Remote];
			_disconnectGoogle_decorators = [Remote];
			_scan_decorators = [Remote];
			_refreshAccounts_decorators = [Remote];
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
			__esDecorate(this, null, _saveSettings_decorators, {
				kind: "method",
				name: "saveSettings",
				static: false,
				private: false,
				access: {
					has: (obj) => "saveSettings" in obj,
					get: (obj) => obj.saveSettings
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _importGoogle_decorators, {
				kind: "method",
				name: "importGoogle",
				static: false,
				private: false,
				access: {
					has: (obj) => "importGoogle" in obj,
					get: (obj) => obj.importGoogle
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _importExisting_decorators, {
				kind: "method",
				name: "importExisting",
				static: false,
				private: false,
				access: {
					has: (obj) => "importExisting" in obj,
					get: (obj) => obj.importExisting
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _connectMicrosoft_decorators, {
				kind: "method",
				name: "connectMicrosoft",
				static: false,
				private: false,
				access: {
					has: (obj) => "connectMicrosoft" in obj,
					get: (obj) => obj.connectMicrosoft
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _connectGoogle_decorators, {
				kind: "method",
				name: "connectGoogle",
				static: false,
				private: false,
				access: {
					has: (obj) => "connectGoogle" in obj,
					get: (obj) => obj.connectGoogle
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _disconnectMicrosoft_decorators, {
				kind: "method",
				name: "disconnectMicrosoft",
				static: false,
				private: false,
				access: {
					has: (obj) => "disconnectMicrosoft" in obj,
					get: (obj) => obj.disconnectMicrosoft
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _disconnectGoogle_decorators, {
				kind: "method",
				name: "disconnectGoogle",
				static: false,
				private: false,
				access: {
					has: (obj) => "disconnectGoogle" in obj,
					get: (obj) => obj.disconnectGoogle
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _scan_decorators, {
				kind: "method",
				name: "scan",
				static: false,
				private: false,
				access: {
					has: (obj) => "scan" in obj,
					get: (obj) => obj.scan
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _refreshAccounts_decorators, {
				kind: "method",
				name: "refreshAccounts",
				static: false,
				private: false,
				access: {
					has: (obj) => "refreshAccounts" in obj,
					get: (obj) => obj.refreshAccounts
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
			super(ctx, "morrowMyDay");
			this.controller = controller;
		}
		async *watch(signal) {
			let snapshot = this.controller.current();
			while (!signal.aborted) {
				yield snapshot;
				snapshot = await this.controller.wait(snapshot.revision, signal);
			}
		}
		saveSettings(input) {
			return this.controller.saveSettings(input);
		}
		importGoogle(input) {
			return this.controller.importGoogle(input);
		}
		importExisting(source) {
			return this.controller.importExisting(source);
		}
		connectMicrosoft() {
			return this.controller.connectMicrosoft();
		}
		connectGoogle() {
			return this.controller.connectGoogle();
		}
		disconnectMicrosoft(accountId) {
			return this.controller.disconnectMicrosoft(accountId);
		}
		disconnectGoogle(accountId) {
			return this.controller.disconnectGoogle(accountId);
		}
		scan() {
			return this.controller.scan();
		}
		refreshAccounts() {
			return this.controller.refreshAccounts();
		}
	};
})();
//#endregion
//#region lib/types/index.js
const name = "morrow-my-day";
const inject = [
	"credentials",
	"settings",
	"llm",
	"agentDefaultModel",
	"typert"
];
function apply(ctx, config) {
	ctx.effect(() => ctx.settings.configure({ auto: false }), "my-day: custom configuration");
	const controller = new MyDayController(ctx, config);
	ctx.effect(() => controller.start(), "my-day: scanner");
	ctx.effect(() => ctx.typert.register(MY_DAY_TYPERT), "my-day: remote contract");
	new MyDayRemoteService(ctx, controller);
	controller.refreshAccounts().catch((error) => {
		ctx.logger.warn(`my-day: account refresh failed: ${String(error)}`);
	});
}
//#endregion
export { Config, apply, inject, name };
