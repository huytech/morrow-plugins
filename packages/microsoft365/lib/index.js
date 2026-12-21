import z from "@deepseek-ai/schemastery";
import { PublicClientApplication } from "@azure/msal-node";
import { credentialKey } from "@deepseek-ai/dsh-credentials";
import { defineTool } from "@deepseek-ai/dsh-tools";
//#region lib/types/config.js
const DEFAULT_SCOPES = [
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
	tenantId: z.string().default("organizations").volatile(),
	clientId: z.string().default("").volatile(),
	delegatedScopes: z.string().default(DEFAULT_SCOPES).volatile(),
	authorityUrl: z.string().default("https://login.microsoftonline.com").volatile(),
	graphBaseUrl: z.string().default("https://graph.microsoft.com/v1.0").volatile(),
	writeEnabled: z.boolean().default(true).volatile(),
	teamsEnabled: z.boolean().default(true).volatile(),
	sharePointEnabled: z.boolean().default(true).volatile(),
	oneDriveEnabled: z.boolean().default(true).volatile(),
	plannerEnabled: z.boolean().default(false).volatile(),
	mailEnabled: z.boolean().default(true).volatile(),
	calendarEnabled: z.boolean().default(true).volatile(),
	allowedSiteIds: z.array(z.string()).default([]).volatile(),
	allowedTeamIds: z.array(z.string()).default([]).volatile(),
	allowedChatIds: z.array(z.string()).default([]).volatile(),
	allowedPlannerPlanIds: z.array(z.string()).default([]).volatile(),
	maxItems: z.number().min(1).max(200).default(50).volatile(),
	maxTextChars: z.number().min(1e3).max(2e5).default(3e4).volatile()
});
function scopes(config) {
	return [...new Set(config.delegatedScopes.split(/[\s,]+/u).map((value) => value.trim()).filter(Boolean))];
}
function validateConfig(config) {
	if (config.clientId.trim() === "") throw new Error("Microsoft 365 Client ID is required. Open Plugins > Microsoft 365 > Configure.");
	for (const [name, raw] of [["authorityUrl", config.authorityUrl], ["graphBaseUrl", config.graphBaseUrl]]) {
		let url;
		try {
			url = new URL(raw);
		} catch {
			throw new Error(`${name} must be a valid HTTPS URL.`);
		}
		if (url.protocol !== "https:" || url.username !== "" || url.password !== "") throw new Error(`${name} must be an HTTPS URL without credentials.`);
	}
	if (scopes(config).length === 0) throw new Error("Microsoft 365 delegated scopes cannot be empty.");
}
//#endregion
//#region lib/types/auth.js
const CACHE_KEY = credentialKey("morrow-microsoft365", "token-cache");
function payloadOf(record) {
	if (record?.kind !== "grant" || typeof record.payload !== "object" || record.payload === null || Array.isArray(record.payload)) return void 0;
	const value = record.payload;
	return typeof value.cache === "string" && typeof value.clientId === "string" && typeof value.tenantId === "string" && typeof value.authorityUrl === "string" ? value : void 0;
}
var Microsoft365Auth = class {
	ctx;
	config;
	app;
	identity = "";
	login;
	constructor(ctx, config) {
		this.ctx = ctx;
		this.config = config;
	}
	configured() {
		return this.config().clientId.trim() !== "";
	}
	async accounts() {
		return this.configured() ? await this.application().getTokenCache().getAllAccounts() : [];
	}
	async acquireToken(signal) {
		const config = this.config();
		validateConfig(config);
		const app = this.application(), account = (await app.getTokenCache().getAllAccounts())[0];
		if (account === void 0) throw new Error("Microsoft 365 is not connected. Open the Microsoft 365 plugin and connect an account.");
		signal?.throwIfAborted();
		return await app.acquireTokenSilent({
			account,
			scopes: scopes(config)
		});
	}
	async connect(onCode, signal) {
		if (this.login !== void 0) return await this.login;
		const config = this.config();
		validateConfig(config);
		const request = {
			scopes: scopes(config),
			cancel: false,
			deviceCodeCallback: (info) => {
				onCode({
					userCode: info.userCode,
					verificationUri: info.verificationUri,
					message: info.message
				});
			}
		};
		const abort = () => {
			request.cancel = true;
		};
		signal.addEventListener("abort", abort, { once: true });
		const task = this.application().acquireTokenByDeviceCode(request).then((result) => {
			if (result === null) throw new Error("Microsoft 365 login ended without an account.");
			return result;
		}).finally(() => {
			signal.removeEventListener("abort", abort);
		});
		this.login = task;
		try {
			return await task;
		} finally {
			if (this.login === task) this.login = void 0;
		}
	}
	async signOut() {
		if (this.configured()) for (const account of await this.application().getTokenCache().getAllAccounts()) await this.application().getTokenCache().removeAccount(account);
		await this.ctx.credentials.deleteRecord(CACHE_KEY);
	}
	application() {
		const config = this.config(), authorityUrl = config.authorityUrl.replace(/\/+$/u, "");
		const identity = `${config.clientId}\0${config.tenantId}\0${authorityUrl}`;
		if (this.app !== void 0 && identity === this.identity) return this.app;
		const cachePlugin = {
			beforeCacheAccess: async (context) => {
				const payload = payloadOf(await this.ctx.credentials.readRecord(CACHE_KEY));
				if (payload !== void 0 && payload.clientId === config.clientId && payload.tenantId === config.tenantId && payload.authorityUrl === authorityUrl) context.tokenCache.deserialize(payload.cache);
			},
			afterCacheAccess: async (context) => {
				if (!context.cacheHasChanged) return;
				const payload = {
					cache: context.tokenCache.serialize(),
					clientId: config.clientId,
					tenantId: config.tenantId,
					authorityUrl
				};
				await this.ctx.credentials.modifyRecord(CACHE_KEY, async () => ({
					kind: "grant",
					payload
				}));
			}
		};
		this.identity = identity;
		this.app = new PublicClientApplication({
			auth: {
				clientId: config.clientId,
				authority: `${authorityUrl}/${encodeURIComponent(config.tenantId)}`
			},
			cache: { cachePlugin }
		});
		return this.app;
	}
};
//#endregion
//#region lib/types/account.js
const localized = (en, zh) => ({
	en,
	zh
});
const copy = {
	title: localized("Microsoft 365 account", "Microsoft 365 账号"),
	hint: localized("Delegated Microsoft Graph account used by this plugin.", "此插件使用的 Microsoft Graph 委托账号。"),
	activation: {
		title: localized("Connect Microsoft 365", "连接 Microsoft 365"),
		body: localized("Configure Tenant ID and Client ID, then connect your Microsoft 365 account.", "请先配置 Tenant ID 与 Client ID，再连接 Microsoft 365 账号。"),
		connect: localized("Connect Microsoft 365", "连接 Microsoft 365")
	}
};
var Microsoft365Account = class {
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
		if (this.current?.id === id) this.current.controller.abort(/* @__PURE__ */ new Error("Microsoft 365 operation cancelled"));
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
				const account = (await this.auth.accounts())[0];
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
			const result = await this.auth.connect((notice) => {
				this.publishLogin(id, notice);
			}, controller.signal);
			this.publish({
				account: accountState(result.account),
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
			account: {
				state: "authorizing",
				userCode: notice.userCode
			},
			operation: {
				id,
				kind: "connect",
				phase: "authorizing",
				cancellable: true,
				authorizationUrl: notice.verificationUri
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
	return account === null ? { state: "disconnected" } : {
		state: "connected",
		...account.username === "" ? {} : { username: account.username },
		...account.name === void 0 || account.name === "" ? {} : { name: account.name }
	};
}
function present(view) {
	const account = view.account;
	const failure = view.result?.outcome === "failed" ? {
		text: localized("Microsoft 365 operation failed. Review the configuration and try again.", "Microsoft 365 操作失败，请检查配置后重试。"),
		details: [view.result.failure ?? "Unknown error"]
	} : void 0;
	if (view.operation !== void 0) return {
		phase: "connecting",
		status: localized(account.state === "authorizing" && account.userCode ? "Enter this one-time code on the Microsoft sign-in page." : "Working with Microsoft 365…", account.state === "authorizing" && account.userCode ? "请在 Microsoft 登录页面输入此一次性代码。" : "正在处理 Microsoft 365…"),
		buttons: view.operation.cancellable ? [{
			label: localized("Cancel", "取消"),
			variant: "ghost",
			command: { kind: "cancel" }
		}] : [],
		notes: account.state === "authorizing" && account.userCode ? [{
			text: localized(account.userCode, account.userCode),
			button: {
				label: localized("Open Microsoft", "打开 Microsoft"),
				variant: "primary",
				command: { kind: "open" }
			}
		}] : [],
		...failure === void 0 ? {} : { failure }
	};
	switch (account.state) {
		case "unconfigured": return {
			phase: "unavailable",
			status: localized("Configure Tenant ID and Client ID first.", "请先配置 Tenant ID 与 Client ID。"),
			buttons: [],
			notes: [],
			...failure === void 0 ? {} : { failure }
		};
		case "disconnected": return {
			phase: "disconnected",
			status: localized("Not connected", "未连接"),
			badge: localized("Not connected", "未连接"),
			connect: {
				kind: "start",
				operation: "connect"
			},
			buttons: [{
				label: localized("Connect", "连接"),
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
			status: localized(account.name ?? account.username ?? "Connected", account.name ?? account.username ?? "已连接"),
			badge: localized("Connected", "已连接"),
			buttons: [{
				label: localized("Sign out", "退出登录"),
				command: {
					kind: "start",
					operation: "sign-out"
				},
				confirm: {
					title: localized("Sign out of Microsoft 365?", "退出 Microsoft 365？"),
					body: localized("This removes the delegated token cache stored by this plugin.", "这将删除此插件保存的委托令牌缓存。"),
					label: localized("Sign out", "退出登录")
				}
			}],
			notes: account.username ? [{ text: localized(account.username, account.username) }] : [],
			...failure === void 0 ? {} : { failure }
		};
		case "authorizing": return {
			phase: "connecting",
			status: localized("Waiting for Microsoft authorization", "等待 Microsoft 授权"),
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
		notice: localized("Microsoft 365 connected", "Microsoft 365 已连接")
	},
	{
		kind: "sign-out",
		notice: localized("Signed out of Microsoft 365", "已退出 Microsoft 365")
	}
];
//#endregion
//#region lib/types/graph.js
var MicrosoftGraph = class {
	auth;
	config;
	constructor(auth, config) {
		this.auth = auth;
		this.config = config;
	}
	async request(method, path, options = {}) {
		const token = await this.auth.acquireToken(options.signal);
		const url = path.startsWith("https://") ? new URL(path) : new URL(path.replace(/^\//u, ""), `${this.config().graphBaseUrl.replace(/\/+$/u, "")}/`);
		const headers = {
			Authorization: `Bearer ${token.accessToken}`,
			Accept: "application/json",
			...options.headers
		};
		if (options.contentType !== void 0) headers["Content-Type"] = options.contentType;
		else if (options.body !== void 0) headers["Content-Type"] = "application/json";
		const response = await fetch(url, {
			method,
			headers,
			...options.signal === void 0 ? {} : { signal: options.signal },
			...options.rawBody !== void 0 ? { body: options.rawBody } : options.body === void 0 ? {} : { body: JSON.stringify(options.body) }
		});
		if (!response.ok) {
			const text = await response.text().catch(() => "");
			throw new Error(`Microsoft Graph ${method} ${url.pathname} failed with HTTP ${response.status}: ${text.slice(0, 1e3) || response.statusText}`);
		}
		if (response.status === 204) return null;
		return (response.headers.get("content-type") ?? "").includes("json") ? await response.json() : await response.text();
	}
	async list(path, signal) {
		const rows = [], limit = this.config().maxItems;
		let next = path;
		while (next !== void 0 && rows.length < limit) {
			const page = await this.request("GET", next, { signal });
			rows.push(...(Array.isArray(page.value) ? page.value : []).slice(0, limit - rows.length));
			next = typeof page["@odata.nextLink"] === "string" ? page["@odata.nextLink"] : void 0;
		}
		return rows;
	}
};
function required(args, name) {
	const value = args[name];
	if (typeof value !== "string" || value.trim() === "") throw new Error(`${name} is required.`);
	return value.trim();
}
function objectArg(args, name) {
	const value = args[name];
	if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(`${name} must be an object.`);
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
	description: "Microsoft Graph request body."
};
const json = (value) => value;
function ensureDomain(enabled, name) {
	if (!enabled) throw new Error(`${name} tools are disabled in Microsoft 365 configuration.`);
}
function ensureWrite(config) {
	if (!config.writeEnabled) throw new Error("Microsoft 365 write operations are disabled in configuration.");
}
function allowed(id, ids, label) {
	if (ids.length > 0 && !ids.includes(id)) throw new Error(`${label} is outside the configured allowlist.`);
	return id;
}
//#endregion
//#region lib/types/tools/teams.js
function registerTeams(ctx, graph, config) {
	ctx.tools.register(defineTool({
		name: "m365_teams",
		deferLoading: true,
		environment: "independent",
		description: "Read and write Microsoft Teams channels, channel messages, chats, and chat messages through delegated Microsoft Graph.",
		parameters: {
			action: action([
				"list_teams",
				"list_channels",
				"list_channel_messages",
				"send_channel_message",
				"list_chats",
				"list_chat_messages",
				"send_chat_message"
			]),
			team_id: string("Team ID."),
			channel_id: string("Channel ID."),
			chat_id: string("Chat ID."),
			content: string("Message content."),
			content_type: {
				type: "string",
				enum: ["html", "text"],
				description: "Message body type."
			}
		},
		output,
		async execute(args, exec) {
			const cfg = config();
			ensureDomain(cfg.teamsEnabled, "Teams");
			switch (args.action) {
				case "list_teams": return json({ value: await graph.list("/me/joinedTeams", exec.signal) });
				case "list_channels": {
					const team = allowed(required(args, "team_id"), cfg.allowedTeamIds, "team_id");
					return json({ value: await graph.list(`/teams/${encodeURIComponent(team)}/channels`, exec.signal) });
				}
				case "list_channel_messages": {
					const team = allowed(required(args, "team_id"), cfg.allowedTeamIds, "team_id");
					return json({ value: await graph.list(`/teams/${encodeURIComponent(team)}/channels/${encodeURIComponent(required(args, "channel_id"))}/messages`, exec.signal) });
				}
				case "send_channel_message": {
					ensureWrite(cfg);
					const team = allowed(required(args, "team_id"), cfg.allowedTeamIds, "team_id");
					return json(await graph.request("POST", `/teams/${encodeURIComponent(team)}/channels/${encodeURIComponent(required(args, "channel_id"))}/messages`, {
						body: { body: {
							content: required(args, "content"),
							contentType: args.content_type ?? "html"
						} },
						signal: exec.signal
					}));
				}
				case "list_chats": return json({ value: await graph.list("/me/chats", exec.signal) });
				case "list_chat_messages": {
					const chat = allowed(required(args, "chat_id"), cfg.allowedChatIds, "chat_id");
					return json({ value: await graph.list(`/chats/${encodeURIComponent(chat)}/messages`, exec.signal) });
				}
				case "send_chat_message": {
					ensureWrite(cfg);
					const chat = allowed(required(args, "chat_id"), cfg.allowedChatIds, "chat_id");
					return json(await graph.request("POST", `/chats/${encodeURIComponent(chat)}/messages`, {
						body: { body: {
							content: required(args, "content"),
							contentType: args.content_type ?? "html"
						} },
						signal: exec.signal
					}));
				}
			}
		}
	}));
}
//#endregion
//#region lib/types/tools/sharepoint.js
function registerSharePoint(ctx, graph, config) {
	ctx.tools.register(defineTool({
		name: "m365_sharepoint",
		deferLoading: true,
		environment: "independent",
		description: "Read and write SharePoint sites, drives, files, folders, lists, and list items through delegated Microsoft Graph.",
		parameters: {
			action: action([
				"search_sites",
				"get_site",
				"list_drives",
				"list_children",
				"get_item",
				"download_text",
				"upload_text",
				"create_folder",
				"delete_item",
				"list_lists",
				"list_list_items",
				"create_list_item",
				"update_list_item"
			]),
			query: string("Search query."),
			site_id: string("Site ID."),
			drive_id: string("Drive ID."),
			item_id: string("Drive item ID."),
			parent_id: string("Parent item ID; root when omitted."),
			name: string("File or folder name."),
			content: string("UTF-8 text content."),
			list_id: string("List ID."),
			list_item_id: string("List item ID."),
			fields: body
		},
		output,
		async execute(args, exec) {
			const cfg = config();
			ensureDomain(cfg.sharePointEnabled, "SharePoint");
			const site = args.site_id ? allowed(String(args.site_id), cfg.allowedSiteIds, "site_id") : void 0;
			switch (args.action) {
				case "search_sites": return json({ value: await graph.list(`/sites?search=${encodeURIComponent(required(args, "query"))}`, exec.signal) });
				case "get_site": return json(await graph.request("GET", `/sites/${encodeURIComponent(site ?? required(args, "site_id"))}`, { signal: exec.signal }));
				case "list_drives": return json({ value: await graph.list(`/sites/${encodeURIComponent(site ?? required(args, "site_id"))}/drives`, exec.signal) });
				case "list_children": {
					const parent = args.parent_id ? `items/${encodeURIComponent(String(args.parent_id))}` : "root";
					return json({ value: await graph.list(`/drives/${encodeURIComponent(required(args, "drive_id"))}/${parent}/children`, exec.signal) });
				}
				case "get_item": return json(await graph.request("GET", `/drives/${encodeURIComponent(required(args, "drive_id"))}/items/${encodeURIComponent(required(args, "item_id"))}`, { signal: exec.signal }));
				case "download_text": {
					const value = await graph.request("GET", `/drives/${encodeURIComponent(required(args, "drive_id"))}/items/${encodeURIComponent(required(args, "item_id"))}/content`, { signal: exec.signal });
					return json({
						text: String(value).slice(0, cfg.maxTextChars),
						truncated: String(value).length > cfg.maxTextChars
					});
				}
				case "upload_text": {
					ensureWrite(cfg);
					const parent = args.parent_id ? `items/${encodeURIComponent(String(args.parent_id))}` : "root";
					return json(await graph.request("PUT", `/drives/${encodeURIComponent(required(args, "drive_id"))}/${parent}:/${encodeURIComponent(required(args, "name"))}:/content`, {
						rawBody: required(args, "content"),
						contentType: "text/plain; charset=utf-8",
						signal: exec.signal
					}));
				}
				case "create_folder": {
					ensureWrite(cfg);
					const parent = args.parent_id ? `items/${encodeURIComponent(String(args.parent_id))}` : "root";
					return json(await graph.request("POST", `/drives/${encodeURIComponent(required(args, "drive_id"))}/${parent}/children`, {
						body: {
							name: required(args, "name"),
							folder: {},
							"@microsoft.graph.conflictBehavior": "rename"
						},
						signal: exec.signal
					}));
				}
				case "delete_item":
					ensureWrite(cfg);
					return json({
						deleted: true,
						result: await graph.request("DELETE", `/drives/${encodeURIComponent(required(args, "drive_id"))}/items/${encodeURIComponent(required(args, "item_id"))}`, { signal: exec.signal })
					});
				case "list_lists": return json({ value: await graph.list(`/sites/${encodeURIComponent(site ?? required(args, "site_id"))}/lists`, exec.signal) });
				case "list_list_items": return json({ value: await graph.list(`/sites/${encodeURIComponent(site ?? required(args, "site_id"))}/lists/${encodeURIComponent(required(args, "list_id"))}/items?expand=fields`, exec.signal) });
				case "create_list_item":
					ensureWrite(cfg);
					return json(await graph.request("POST", `/sites/${encodeURIComponent(site ?? required(args, "site_id"))}/lists/${encodeURIComponent(required(args, "list_id"))}/items`, {
						body: { fields: objectArg(args, "fields") },
						signal: exec.signal
					}));
				case "update_list_item":
					ensureWrite(cfg);
					return json(await graph.request("PATCH", `/sites/${encodeURIComponent(site ?? required(args, "site_id"))}/lists/${encodeURIComponent(required(args, "list_id"))}/items/${encodeURIComponent(required(args, "list_item_id"))}/fields`, {
						body: objectArg(args, "fields"),
						signal: exec.signal
					}));
			}
		}
	}));
}
//#endregion
//#region lib/types/tools/onedrive.js
function registerOneDrive(ctx, graph, config) {
	ctx.tools.register(defineTool({
		name: "m365_onedrive",
		deferLoading: true,
		environment: "independent",
		description: "Read and write the connected Microsoft 365 user OneDrive.",
		parameters: {
			action: action([
				"list_root",
				"list_children",
				"search",
				"get_item",
				"download_text",
				"upload_text",
				"create_folder",
				"delete_item"
			]),
			item_id: string("Drive item ID."),
			parent_id: string("Parent item ID."),
			query: string("Search query."),
			name: string("File or folder name."),
			content: string("UTF-8 text content.")
		},
		output,
		async execute(args, exec) {
			const cfg = config();
			ensureDomain(cfg.oneDriveEnabled, "OneDrive");
			switch (args.action) {
				case "list_root": return json({ value: await graph.list("/me/drive/root/children", exec.signal) });
				case "list_children": return json({ value: await graph.list(`/me/drive/items/${encodeURIComponent(required(args, "item_id"))}/children`, exec.signal) });
				case "search": return json({ value: await graph.list(`/me/drive/root/search(q='${encodeURIComponent(required(args, "query"))}')`, exec.signal) });
				case "get_item": return json(await graph.request("GET", `/me/drive/items/${encodeURIComponent(required(args, "item_id"))}`, { signal: exec.signal }));
				case "download_text": {
					const value = await graph.request("GET", `/me/drive/items/${encodeURIComponent(required(args, "item_id"))}/content`, { signal: exec.signal });
					return json({
						text: String(value).slice(0, cfg.maxTextChars),
						truncated: String(value).length > cfg.maxTextChars
					});
				}
				case "upload_text": {
					ensureWrite(cfg);
					const parent = args.parent_id ? `items/${encodeURIComponent(String(args.parent_id))}` : "root";
					return json(await graph.request("PUT", `/me/drive/${parent}:/${encodeURIComponent(required(args, "name"))}:/content`, {
						rawBody: required(args, "content"),
						contentType: "text/plain; charset=utf-8",
						signal: exec.signal
					}));
				}
				case "create_folder": {
					ensureWrite(cfg);
					const parent = args.parent_id ? `items/${encodeURIComponent(String(args.parent_id))}` : "root";
					return json(await graph.request("POST", `/me/drive/${parent}/children`, {
						body: {
							name: required(args, "name"),
							folder: {},
							"@microsoft.graph.conflictBehavior": "rename"
						},
						signal: exec.signal
					}));
				}
				case "delete_item":
					ensureWrite(cfg);
					return json({
						deleted: true,
						result: await graph.request("DELETE", `/me/drive/items/${encodeURIComponent(required(args, "item_id"))}`, { signal: exec.signal })
					});
			}
		}
	}));
}
//#endregion
//#region lib/types/tools/planner.js
function registerPlanner(ctx, graph, config) {
	ctx.tools.register(defineTool({
		name: "m365_planner",
		deferLoading: true,
		environment: "independent",
		description: "Read and write Microsoft Planner plans, buckets, and tasks through delegated Microsoft Graph.",
		parameters: {
			action: action([
				"list_my_tasks",
				"list_buckets",
				"list_tasks",
				"create_task",
				"update_task",
				"delete_task"
			]),
			plan_id: string("Planner plan ID."),
			bucket_id: string("Planner bucket ID."),
			task_id: string("Planner task ID."),
			title: string("Task title."),
			etag: string("Current @odata.etag for update/delete."),
			body
		},
		output,
		async execute(args, exec) {
			const cfg = config();
			ensureDomain(cfg.plannerEnabled, "Planner");
			const plan = args.plan_id ? allowed(String(args.plan_id), cfg.allowedPlannerPlanIds, "plan_id") : void 0;
			switch (args.action) {
				case "list_my_tasks": return json({ value: await graph.list("/me/planner/tasks", exec.signal) });
				case "list_buckets": return json({ value: await graph.list(`/planner/plans/${encodeURIComponent(plan ?? required(args, "plan_id"))}/buckets`, exec.signal) });
				case "list_tasks": return json({ value: await graph.list(`/planner/plans/${encodeURIComponent(plan ?? required(args, "plan_id"))}/tasks`, exec.signal) });
				case "create_task": {
					ensureWrite(cfg);
					const extra = typeof args.body === "object" && args.body !== null && !Array.isArray(args.body) ? args.body : {};
					return json(await graph.request("POST", "/planner/tasks", {
						body: {
							planId: plan ?? required(args, "plan_id"),
							bucketId: required(args, "bucket_id"),
							title: required(args, "title"),
							...extra
						},
						signal: exec.signal
					}));
				}
				case "update_task":
					ensureWrite(cfg);
					return json(await graph.request("PATCH", `/planner/tasks/${encodeURIComponent(required(args, "task_id"))}`, {
						body: objectArg(args, "body"),
						headers: { "If-Match": required(args, "etag") },
						signal: exec.signal
					}));
				case "delete_task":
					ensureWrite(cfg);
					return json({
						deleted: true,
						result: await graph.request("DELETE", `/planner/tasks/${encodeURIComponent(required(args, "task_id"))}`, {
							headers: { "If-Match": required(args, "etag") },
							signal: exec.signal
						})
					});
			}
		}
	}));
}
//#endregion
//#region lib/types/tools/mail.js
function registerMail(ctx, graph, config) {
	ctx.tools.register(defineTool({
		name: "m365_mail",
		deferLoading: true,
		environment: "independent",
		description: "Read and write Outlook mail and send messages through delegated Microsoft Graph.",
		parameters: {
			action: action([
				"list_messages",
				"get_message",
				"send_mail",
				"mark_read",
				"delete_message"
			]),
			message_id: string("Message ID."),
			subject: string("Mail subject."),
			content: string("Mail body."),
			content_type: {
				type: "string",
				enum: ["HTML", "Text"],
				description: "Mail body type."
			},
			to: {
				type: "array",
				items: { type: "string" },
				description: "Recipient email addresses."
			}
		},
		output,
		async execute(args, exec) {
			const cfg = config();
			ensureDomain(cfg.mailEnabled, "Mail");
			switch (args.action) {
				case "list_messages": return json({ value: await graph.list("/me/messages?$orderby=receivedDateTime desc", exec.signal) });
				case "get_message": return json(await graph.request("GET", `/me/messages/${encodeURIComponent(required(args, "message_id"))}`, { signal: exec.signal }));
				case "send_mail": {
					ensureWrite(cfg);
					const recipients = Array.isArray(args.to) ? args.to.filter((value) => typeof value === "string" && value !== "") : [];
					if (recipients.length === 0) throw new Error("to must contain at least one recipient.");
					return json({
						sent: true,
						result: await graph.request("POST", "/me/sendMail", {
							body: {
								message: {
									subject: required(args, "subject"),
									body: {
										contentType: args.content_type ?? "HTML",
										content: required(args, "content")
									},
									toRecipients: recipients.map((address) => ({ emailAddress: { address } }))
								},
								saveToSentItems: true
							},
							signal: exec.signal
						})
					});
				}
				case "mark_read":
					ensureWrite(cfg);
					return json(await graph.request("PATCH", `/me/messages/${encodeURIComponent(required(args, "message_id"))}`, {
						body: { isRead: true },
						signal: exec.signal
					}));
				case "delete_message":
					ensureWrite(cfg);
					return json({
						deleted: true,
						result: await graph.request("DELETE", `/me/messages/${encodeURIComponent(required(args, "message_id"))}`, { signal: exec.signal })
					});
			}
		}
	}));
}
//#endregion
//#region lib/types/tools/calendar.js
function registerCalendar(ctx, graph, config) {
	ctx.tools.register(defineTool({
		name: "m365_calendar",
		deferLoading: true,
		environment: "independent",
		description: "Read and write Outlook calendar events through delegated Microsoft Graph.",
		parameters: {
			action: action([
				"list_events",
				"get_event",
				"create_event",
				"update_event",
				"delete_event"
			]),
			event_id: string("Event ID."),
			body
		},
		output,
		async execute(args, exec) {
			const cfg = config();
			ensureDomain(cfg.calendarEnabled, "Calendar");
			switch (args.action) {
				case "list_events": return json({ value: await graph.list("/me/events?$orderby=start/dateTime", exec.signal) });
				case "get_event": return json(await graph.request("GET", `/me/events/${encodeURIComponent(required(args, "event_id"))}`, { signal: exec.signal }));
				case "create_event":
					ensureWrite(cfg);
					return json(await graph.request("POST", "/me/events", {
						body: objectArg(args, "body"),
						signal: exec.signal
					}));
				case "update_event":
					ensureWrite(cfg);
					return json(await graph.request("PATCH", `/me/events/${encodeURIComponent(required(args, "event_id"))}`, {
						body: objectArg(args, "body"),
						signal: exec.signal
					}));
				case "delete_event":
					ensureWrite(cfg);
					return json({
						deleted: true,
						result: await graph.request("DELETE", `/me/events/${encodeURIComponent(required(args, "event_id"))}`, { signal: exec.signal })
					});
			}
		}
	}));
}
//#endregion
//#region lib/types/tools/index.js
function registerTools(ctx, graph, config) {
	ctx.tools.register(defineTool({
		name: "m365_status",
		environment: "independent",
		description: "Inspect Microsoft 365 connector configuration without making a Graph request.",
		parameters: {},
		output,
		async execute() {
			const current = config();
			return json({
				configured: current.clientId.trim() !== "",
				writeEnabled: current.writeEnabled,
				domains: {
					teams: current.teamsEnabled,
					sharePoint: current.sharePointEnabled,
					oneDrive: current.oneDriveEnabled,
					planner: current.plannerEnabled,
					mail: current.mailEnabled,
					calendar: current.calendarEnabled
				}
			});
		}
	}));
	registerTeams(ctx, graph, config);
	registerSharePoint(ctx, graph, config);
	registerOneDrive(ctx, graph, config);
	registerPlanner(ctx, graph, config);
	registerMail(ctx, graph, config);
	registerCalendar(ctx, graph, config);
}
//#endregion
//#region lib/types/index.js
const name = "microsoft365";
const inject = [
	"credentials",
	"tools",
	"systemPrompt"
];
const PACKAGE_NAME = "@huytech/morrow-connector-microsoft365";
function apply(ctx, config) {
	const current = () => ({
		tenantId: config.tenantId.get(),
		clientId: config.clientId.get(),
		delegatedScopes: config.delegatedScopes.get(),
		authorityUrl: config.authorityUrl.get(),
		graphBaseUrl: config.graphBaseUrl.get(),
		writeEnabled: config.writeEnabled.get(),
		teamsEnabled: config.teamsEnabled.get(),
		sharePointEnabled: config.sharePointEnabled.get(),
		oneDriveEnabled: config.oneDriveEnabled.get(),
		plannerEnabled: config.plannerEnabled.get(),
		mailEnabled: config.mailEnabled.get(),
		calendarEnabled: config.calendarEnabled.get(),
		allowedSiteIds: config.allowedSiteIds.get(),
		allowedTeamIds: config.allowedTeamIds.get(),
		allowedChatIds: config.allowedChatIds.get(),
		allowedPlannerPlanIds: config.allowedPlannerPlanIds.get(),
		maxItems: config.maxItems.get(),
		maxTextChars: config.maxTextChars.get()
	});
	const auth = new Microsoft365Auth(ctx, current), graph = new MicrosoftGraph(auth, current);
	const account = new Microsoft365Account(auth);
	registerTools(ctx, graph, current);
	ctx.systemPrompt.section({
		name: "microsoft365",
		order: ctx.systemPrompt.getSectionOrder("MCP_SERVERS"),
		text: "Tools named `m365_*` use the Microsoft 365 account connected in Plugins. First-person requests such as “my Teams” or “my files” refer to that connected account. Use write operations only when the user explicitly asks to create, send, update, upload, or delete something."
	});
	ctx.inject(["connectorAccounts"], (scope) => {
		scope.effect(() => scope.connectorAccounts.register({
			key: PACKAGE_NAME,
			packageName: PACKAGE_NAME,
			source: account,
			operations: accountOperations,
			copy,
			present
		}), "microsoft365: Plugins page account");
	});
}
//#endregion
export { Config, apply, inject, name };
