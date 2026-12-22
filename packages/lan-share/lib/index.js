import { Remote, TypertRemoteService, createTypertRemoteInfo } from "@deepseek-ai/dsh-typert-protocol";
import { z } from "zod";
import { createReadStream } from "node:fs";
import { lstat, mkdir, open, readdir, realpath, stat, unlink } from "node:fs/promises";
import { createServer } from "node:http";
import { createSocket } from "node:dgram";
import { homedir, networkInterfaces } from "node:os";
import { basename, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
//#region lib/types/client/lan-share-remote.js
const phase = z.enum([
	"stopped",
	"starting",
	"running",
	"error"
]);
const fileEntry = z.strictObject({
	name: z.string(),
	path: z.string(),
	kind: z.enum(["file", "directory"]),
	size: z.number().optional(),
	modifiedAt: z.string().optional()
});
const snapshot = z.strictObject({
	revision: z.number().int().nonnegative(),
	phase,
	folder: z.string().optional(),
	folderName: z.string().optional(),
	address: z.string().optional(),
	otp: z.string().optional(),
	expiresAt: z.string().optional(),
	text: z.string(),
	downloads: z.number().int().nonnegative(),
	files: z.array(fileEntry),
	lastAccessAt: z.string().optional(),
	error: z.string().optional()
});
const snapshotCodec = {
	mode: "strict",
	typeSymbol: "@huytech/morrow-lan-share/client#LanShareSnapshot",
	create: () => snapshot,
	jsonSchema: {
		type: "object",
		properties: {
			revision: { type: "number" },
			phase: { type: "string" },
			text: { type: "string" },
			downloads: { type: "number" },
			files: { type: "array" }
		},
		required: [
			"revision",
			"phase",
			"text",
			"downloads",
			"files"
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
const numberCodec = {
	mode: "strict",
	typeSymbol: "number",
	create: () => z.number(),
	jsonSchema: { type: "number" }
};
const lanShareRemote = createTypertRemoteInfo({
	package: "@huytech/morrow-lan-share",
	methods: {
		"lanShare/watch": {
			service: "lanShare",
			mode: "stream",
			invocation: { kind: "direct" },
			parameters: [],
			cancellation: { parameter: "signal" },
			result: snapshotCodec
		},
		"lanShare/start": {
			service: "lanShare",
			invocation: { kind: "direct" },
			parameters: [{
				name: "folder",
				source: "json",
				codec: stringCodec,
				strictCodec: stringCodec
			}],
			result: snapshotCodec
		},
		"lanShare/stop": {
			service: "lanShare",
			invocation: { kind: "direct" },
			parameters: [],
			result: snapshotCodec
		},
		"lanShare/regenerate": {
			service: "lanShare",
			invocation: { kind: "direct" },
			parameters: [],
			result: snapshotCodec
		},
		"lanShare/setText": {
			service: "lanShare",
			invocation: { kind: "direct" },
			parameters: [{
				name: "text",
				source: "json",
				codec: stringCodec,
				strictCodec: stringCodec
			}],
			result: snapshotCodec
		},
		"lanShare/beginUpload": {
			service: "lanShare",
			invocation: { kind: "direct" },
			parameters: [{
				name: "name",
				source: "json",
				codec: stringCodec,
				strictCodec: stringCodec
			}, {
				name: "size",
				source: "json",
				codec: numberCodec,
				strictCodec: numberCodec
			}],
			result: stringCodec
		},
		"lanShare/uploadChunk": {
			service: "lanShare",
			invocation: { kind: "direct" },
			parameters: [{
				name: "id",
				source: "json",
				codec: stringCodec,
				strictCodec: stringCodec
			}, {
				name: "encoded",
				source: "json",
				codec: stringCodec,
				strictCodec: stringCodec
			}],
			result: numberCodec
		},
		"lanShare/finishUpload": {
			service: "lanShare",
			invocation: { kind: "direct" },
			parameters: [{
				name: "id",
				source: "json",
				codec: stringCodec,
				strictCodec: stringCodec
			}],
			result: snapshotCodec
		},
		"lanShare/cancelUpload": {
			service: "lanShare",
			invocation: { kind: "direct" },
			parameters: [{
				name: "id",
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
const LAN_SHARE_TYPERT = {
	package: "@huytech/morrow-lan-share",
	face: "host",
	schemas: [],
	model: {
		services: [],
		events: [],
		objects: []
	},
	invocations: lanShareRemote.descriptors
};
let LanShareService = (() => {
	let _classSuper = TypertRemoteService;
	let _instanceExtraInitializers = [];
	let _watch_decorators;
	let _start_decorators;
	let _stop_decorators;
	let _regenerate_decorators;
	let _setText_decorators;
	let _beginUpload_decorators;
	let _uploadChunk_decorators;
	let _finishUpload_decorators;
	let _cancelUpload_decorators;
	return class LanShareService extends _classSuper {
		static {
			const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
			_watch_decorators = [Remote({ mode: "stream" })];
			_start_decorators = [Remote];
			_stop_decorators = [Remote];
			_regenerate_decorators = [Remote];
			_setText_decorators = [Remote];
			_beginUpload_decorators = [Remote];
			_uploadChunk_decorators = [Remote];
			_finishUpload_decorators = [Remote];
			_cancelUpload_decorators = [Remote];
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
			__esDecorate(this, null, _start_decorators, {
				kind: "method",
				name: "start",
				static: false,
				private: false,
				access: {
					has: (obj) => "start" in obj,
					get: (obj) => obj.start
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _stop_decorators, {
				kind: "method",
				name: "stop",
				static: false,
				private: false,
				access: {
					has: (obj) => "stop" in obj,
					get: (obj) => obj.stop
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _regenerate_decorators, {
				kind: "method",
				name: "regenerate",
				static: false,
				private: false,
				access: {
					has: (obj) => "regenerate" in obj,
					get: (obj) => obj.regenerate
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _setText_decorators, {
				kind: "method",
				name: "setText",
				static: false,
				private: false,
				access: {
					has: (obj) => "setText" in obj,
					get: (obj) => obj.setText
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _beginUpload_decorators, {
				kind: "method",
				name: "beginUpload",
				static: false,
				private: false,
				access: {
					has: (obj) => "beginUpload" in obj,
					get: (obj) => obj.beginUpload
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _uploadChunk_decorators, {
				kind: "method",
				name: "uploadChunk",
				static: false,
				private: false,
				access: {
					has: (obj) => "uploadChunk" in obj,
					get: (obj) => obj.uploadChunk
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _finishUpload_decorators, {
				kind: "method",
				name: "finishUpload",
				static: false,
				private: false,
				access: {
					has: (obj) => "finishUpload" in obj,
					get: (obj) => obj.finishUpload
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _cancelUpload_decorators, {
				kind: "method",
				name: "cancelUpload",
				static: false,
				private: false,
				access: {
					has: (obj) => "cancelUpload" in obj,
					get: (obj) => obj.cancelUpload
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
			super(ctx, "lanShare");
			this.controller = controller;
		}
		async *watch(signal) {
			let snapshot = this.controller.snapshot();
			while (!signal.aborted) {
				yield snapshot;
				snapshot = await this.controller.waitForChange(snapshot.revision, signal);
			}
		}
		start(folder) {
			return this.controller.start(folder);
		}
		stop() {
			return this.controller.stop();
		}
		regenerate() {
			return this.controller.regenerate();
		}
		setText(text) {
			return this.controller.setText(text);
		}
		beginUpload(name, size) {
			return this.controller.beginUpload(name, size);
		}
		uploadChunk(id, encoded) {
			return this.controller.uploadChunk(id, encoded);
		}
		finishUpload(id) {
			return this.controller.finishUpload(id);
		}
		cancelUpload(id) {
			return this.controller.cancelUpload(id);
		}
	};
})();
//#endregion
//#region lib/types/page.js
const LAN_PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#10264d"><title>Morrow LAN Share</title><style>
:root{color-scheme:light;--navy:#10264d;--navy-2:#17335f;--ink:#182033;--muted:#687083;--line:#e4e7ec;--paper:#fff;--canvas:#f4f6f8;--soft:#f7f8fa;--gold:#f5b940;--gold-soft:#fff6df;--green:#15835d;--danger:#b42318}
*{box-sizing:border-box}html{background:var(--canvas)}body{margin:0;color:var(--ink);font-family:Inter,"Segoe UI",Arial,sans-serif;line-height:1.45;-webkit-font-smoothing:antialiased}button,input,textarea{font:inherit}button,a{touch-action:manipulation}.shell{max-width:680px;margin:0 auto;min-height:100dvh;background:var(--paper);box-shadow:0 0 36px #1820330c}.topbar{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:18px 22px;background:var(--navy);color:#fff}.brand{display:flex;align-items:center;gap:11px;min-width:0}.mark{position:relative;display:grid;place-items:center;width:38px;height:38px;flex:0 0 auto}.mark svg{display:block;width:38px;height:38px}.brand strong{display:block;font-size:15px;line-height:1.2;font-weight:700}.brand span{display:block;margin-top:2px;color:#cbd5e4;font-size:11px}.secure{display:flex;align-items:center;gap:6px;color:#dbe3ef;font-size:11px;white-space:nowrap}.secure svg{width:14px;height:14px;color:var(--gold)}
.content{padding:26px 22px 44px}.auth{max-width:410px;margin:22px auto 0}.authIntro{text-align:center;margin-bottom:24px}.authSymbol{display:grid;place-items:center;width:54px;height:54px;margin:0 auto 17px;border-radius:16px;background:var(--gold-soft);color:var(--navy)}.authSymbol svg{width:27px;height:27px}h1{font-size:24px;line-height:1.2;letter-spacing:0;margin:0 0 8px;font-weight:720}h2{font-size:15px;line-height:1.3;letter-spacing:0;margin:0;font-weight:700}.lead{margin:0 auto;color:var(--muted);max-width:36ch;font-size:13px}.field{display:grid;gap:7px}.label{font-size:12px;font-weight:600;color:#414a5c}input,textarea{width:100%;border:1px solid #d7dce4;border-radius:8px;background:#fff;color:var(--ink);outline:none;transition:border-color .15s,box-shadow .15s}input:focus,textarea:focus{border-color:#cf9a22;box-shadow:0 0 0 3px #f5b9402e}#otp{text-align:center;font-size:26px;font-weight:750;letter-spacing:8px;padding:12px 10px;font-variant-numeric:tabular-nums}#otp::placeholder{color:#abb1bd}.button{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:38px;border-radius:8px;padding:8px 12px;border:1px solid transparent;font-size:13px;font-weight:650;cursor:pointer;transition:background .15s,border-color .15s,transform .08s}.button:active{transform:translateY(1px)}.button svg{width:16px;height:16px;flex:0 0 auto}.primary{background:var(--navy);color:#fff}.primary:hover{background:var(--navy-2)}.secondary{background:#fff;border-color:#d9dee6;color:var(--ink)}.secondary:hover{background:var(--soft)}.loginAction{width:100%;margin-top:11px;min-height:44px}.error{color:var(--danger);font-size:12px;min-height:18px;margin:8px 0 0}.hidden{display:none!important}
.shareHead{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;padding-bottom:21px}.shareTitle{min-width:0}.shareTitle h1{overflow-wrap:anywhere}.path{margin:4px 0 0;font-size:11px;color:var(--muted);overflow-wrap:anywhere}.status{display:inline-flex;align-items:center;gap:7px;flex:0 0 auto;margin-top:3px;color:var(--green);font-size:12px;font-weight:600}.dot{width:7px;height:7px;border-radius:50%;background:var(--green);box-shadow:0 0 0 3px #15835d18}.tool{padding:19px 0;border-top:1px solid var(--line)}.toolHead{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:11px}.titleWithIcon{display:flex;align-items:center;gap:9px}.titleIcon{display:grid;place-items:center;width:28px;height:28px;border-radius:7px;background:var(--gold-soft);color:var(--navy)}.titleIcon svg{width:15px;height:15px}textarea{min-height:102px;padding:11px 12px;resize:vertical;line-height:1.5;font-size:13px}.textActions,.fileActions{display:flex;align-items:center;gap:8px}.textActions{justify-content:space-between;margin-top:9px}.textHint{color:var(--muted);font-size:11px}.files{display:grid}.file{display:grid;grid-template-columns:34px minmax(0,1fr) 36px;gap:10px;align-items:center;min-height:56px;padding:9px 0;border-bottom:1px solid var(--line)}.file:last-child{border-bottom:0}.file button{border:0;background:transparent;padding:0;text-align:left;color:var(--ink);cursor:pointer;min-width:0}.kind{display:grid;place-items:center;width:32px;height:32px;border-radius:7px;background:var(--soft);color:#596276}.kind svg{width:17px;height:17px}.kind.fileKind{font-size:8px;font-weight:750;text-transform:uppercase;letter-spacing:0;overflow:hidden}.name{font-size:13px;font-weight:620;line-height:1.35;overflow-wrap:anywhere}.meta{color:var(--muted);font-size:10px;margin-top:2px}.download{display:grid;place-items:center;width:34px;height:34px;border-radius:8px;color:var(--navy);text-decoration:none}.download:hover{background:var(--gold-soft)}.download svg{width:17px;height:17px}.empty{padding:28px 0;color:var(--muted);font-size:12px;text-align:center}.toast{position:fixed;left:50%;bottom:max(20px,env(safe-area-inset-bottom));z-index:10;display:flex;align-items:center;gap:7px;transform:translate(-50%,8px);width:max-content;max-width:calc(100vw - 32px);padding:9px 13px;border-radius:8px;background:var(--navy);box-shadow:0 8px 24px #10264d2e;color:#fff;font-size:12px;font-weight:600;opacity:0;pointer-events:none;transition:opacity .18s,transform .18s}.toast:before{content:'\\2713';display:grid;place-items:center;width:16px;height:16px;border-radius:50%;background:var(--gold);color:var(--navy);font-size:10px;font-weight:800}.toast.show{opacity:1;transform:translate(-50%,0)}
@media(max-width:520px){html{background:#fff}.shell{box-shadow:none}.topbar{padding:15px 16px}.mark,.mark svg{width:34px;height:34px}.secure span{display:none}.content{padding:21px 16px 34px}.auth{margin-top:12px}.authIntro{margin-bottom:20px}.authSymbol{width:50px;height:50px;margin-bottom:15px}h1{font-size:21px}.shareHead{padding-bottom:17px}.tool{padding:17px 0}.toolHead{margin-bottom:9px}.file{grid-template-columns:32px minmax(0,1fr) 34px;gap:9px}.kind{width:30px;height:30px}.textHint{display:none}}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important}}
</style></head><body><main class="shell">
<header class="topbar"><div class="brand"><div class="mark" aria-hidden="true"><svg viewBox="0 0 64 64"><circle cx="32" cy="19" r="8" fill="#F5B940"/><path d="M8 46 20 25c2-3.5 6.5-4.3 9.5-1.7L32 25l-8 7.3L12 48c-1.6 2.1-4.8.1-4-2Z" fill="#FFF7E7"/><path d="m56 46-12-21c-2-3.5-6.5-4.3-9.5-1.7L32 25l8 7.3L52 48c1.6 2.1 4.8.1 4-2Z" fill="#FFF7E7"/><path d="m32 27 10 21H22Z" fill="#FFF7E7"/></svg></div><div><strong>Morrow Share</strong><span>Files and text on your local network</span></div></div><div class="secure"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg><span>Private session</span></div></header>
<div class="content"><section id="login" class="auth"><div class="authIntro"><div class="authSymbol"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 9h.01M11 9h.01M15 9h.01M7 13h.01M11 13h.01M15 13h.01" stroke-linecap="round" stroke-width="3"/></svg></div><h1>Enter sharing code</h1><p class="lead">Use the six-digit code shown in Morrow. The connection closes when sharing stops.</p></div>
<form id="loginForm"><div class="field"><label class="label" for="otp">Sharing code</label><input id="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="000 000"></div><button class="button primary loginAction" type="submit">Open share<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 18 6-6-6-6"/></svg></button><p class="error" id="loginError"></p></form></section>
<section id="app" class="hidden"><div class="shareHead"><div class="shareTitle"><h1 id="folder">Shared folder</h1><p class="path" id="expires"></p></div><span class="status"><span class="dot"></span>Connected</span></div>
<section class="tool"><div class="toolHead"><div class="titleWithIcon"><span class="titleIcon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 5h16v12H8l-4 3Z"/></svg></span><h2>Shared text</h2></div><button class="button secondary" id="copyText" type="button" title="Copy shared text"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>Copy</button></div><textarea id="sharedText" placeholder="Paste a code, link, note, or short text"></textarea><div class="textActions"><span class="textHint">Visible to connected devices</span><button class="button primary" id="saveText" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M20 7 9 18l-5-5"/></svg>Update text</button></div><p class="error" id="textError"></p></section>
<section class="tool" id="fileTool"><div class="toolHead"><div class="titleWithIcon"><span class="titleIcon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 6h7l2 2h9v10H3Z"/></svg></span><div><h2>Files</h2><p class="path" id="currentPath">Shared folder</p></div></div><div class="fileActions"><button class="button secondary hidden" id="back" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="m15 18-6-6 6-6"/></svg>Back</button><button class="button primary" id="upload" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 16V4m-5 5 5-5 5 5M5 20h14"/></svg>Upload</button><input class="hidden" id="uploadInput" type="file" multiple></div></div><div class="files" id="files"></div></section></section></div>
<div class="toast" id="toast" role="status" aria-live="polite"></div></main><script>
const login=document.getElementById('login'),app=document.getElementById('app'),otp=document.getElementById('otp'),loginError=document.getElementById('loginError'),sharedText=document.getElementById('sharedText'),textError=document.getElementById('textError'),files=document.getElementById('files'),back=document.getElementById('back'),currentPath=document.getElementById('currentPath'),fileTool=document.getElementById('fileTool'),upload=document.getElementById('upload'),uploadInput=document.getElementById('uploadInput'),toast=document.getElementById('toast');let path='',toastTimer,pickerOpen=false;
const icons={folder:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 6h7l2 2h9v10H3Z"/></svg>',download:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3v12m-5-5 5 5 5-5M5 21h14"/></svg>'};
async function request(url,options){const response=await fetch(url,Object.assign({headers:{'Content-Type':'application/json'}},options||{}));const body=await response.json().catch(()=>({}));if(!response.ok)throw new Error(body.error||'Request failed');return body}
function notify(message){clearTimeout(toastTimer);toast.textContent=message;toast.classList.add('show');toastTimer=setTimeout(()=>toast.classList.remove('show'),2200)}
function showApp(state){login.classList.add('hidden');app.classList.remove('hidden');document.getElementById('folder').textContent=state.folderName||'Shared text';document.getElementById('expires').textContent=state.expiresAt?'Available until '+new Date(state.expiresAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'';if(document.activeElement!==sharedText)sharedText.value=state.text||'';fileTool.classList.toggle('hidden',!state.hasFolder);if(state.hasFolder)loadFiles(path)}
document.getElementById('loginForm').addEventListener('submit',async event=>{event.preventDefault();loginError.textContent='';try{showApp(await request('/api/login',{method:'POST',body:JSON.stringify({otp:otp.value})}))}catch(error){loginError.textContent=error.message}})
document.getElementById('saveText').addEventListener('click',async()=>{textError.textContent='';try{const state=await request('/api/text',{method:'POST',body:JSON.stringify({text:sharedText.value})});sharedText.value=state.text||'';notify('Shared text updated')}catch(error){textError.textContent=error.message;notify(error.message)}})
document.getElementById('copyText').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(sharedText.value)}catch{sharedText.select();document.execCommand('copy')}notify('Copied to clipboard')})
back.addEventListener('click',()=>{const parts=path.split('/').filter(Boolean);parts.pop();loadFiles(parts.join('/'))})
upload.addEventListener('click',()=>{pickerOpen=true;uploadInput.click()})
uploadInput.addEventListener('change',()=>{const selected=[...uploadInput.files];uploadInput.value='';setTimeout(()=>{pickerOpen=false;if(selected.length)void uploadSelected(selected)},500)})
window.addEventListener('focus',()=>{if(pickerOpen)setTimeout(()=>{if(!uploadInput.files.length)pickerOpen=false},700)})
async function uploadSelected(selected){upload.disabled=true;try{for(let index=0;index<selected.length;index++){notify('Uploading '+String(index+1)+' of '+String(selected.length));const file=selected[index];const response=await fetch('/api/upload?path='+encodeURIComponent(path),{method:'POST',headers:{'X-File-Name':encodeURIComponent(file.name)},body:file});const body=await response.json().catch(()=>({}));if(!response.ok)throw new Error(body.error||'Upload failed')}await loadFiles(path);notify(selected.length===1?'File uploaded':String(selected.length)+' files uploaded')}catch(error){notify(error.message)}finally{upload.disabled=false}}
async function loadFiles(next){try{const data=await request('/api/list?path='+encodeURIComponent(next));path=next;currentPath.textContent=path||'Shared folder';back.classList.toggle('hidden',!path);files.replaceChildren();if(!data.entries.length){const empty=document.createElement('div');empty.className='empty';empty.textContent='No files in this folder';files.append(empty);return}for(const entry of data.entries){const row=document.createElement('div');row.className='file';const kind=document.createElement('span');kind.className='kind';if(entry.kind==='directory')kind.innerHTML=icons.folder;else{kind.classList.add('fileKind');kind.textContent=fileKind(entry.name)}const left=document.createElement(entry.kind==='directory'?'button':'div');const name=document.createElement('div');name.className='name';name.textContent=entry.name;const meta=document.createElement('div');meta.className='meta';meta.textContent=entry.kind==='directory'?'Folder':formatBytes(entry.size||0);left.append(name,meta);if(entry.kind==='directory')left.addEventListener('click',()=>loadFiles(entry.path));row.append(kind,left);if(entry.kind==='file'){const link=document.createElement('a');link.className='download';link.title='Download '+entry.name;link.setAttribute('aria-label','Download '+entry.name);link.innerHTML=icons.download;link.href='/download?path='+encodeURIComponent(entry.path);row.append(link)}else row.append(document.createElement('span'));files.append(row)}}catch(error){files.replaceChildren();const empty=document.createElement('div');empty.className='empty';empty.textContent=error.message;files.append(empty)}}
function fileKind(name){const at=name.lastIndexOf('.');return at>0?name.slice(at+1,at+5):'FILE'}
function formatBytes(value){if(value<1024)return value+' B';if(value<1048576)return (value/1024).toFixed(1)+' KB';if(value<1073741824)return (value/1048576).toFixed(1)+' MB';return (value/1073741824).toFixed(1)+' GB'}
async function boot(){try{const state=await request('/api/status');if(state.authenticated)showApp(state)}catch{}setInterval(async()=>{if(app.classList.contains('hidden')||pickerOpen||upload.disabled||document.hidden)return;try{const state=await request('/api/status');if(document.activeElement!==sharedText)sharedText.value=state.text||'';if(state.hasFolder)await loadFiles(path)}catch{}},2000)}boot();
<\/script></body></html>`;
//#endregion
//#region lib/types/server.js
const MAX_TEXT = 64 * 1024;
const MAX_BODY = 96 * 1024;
const MAX_ENTRIES = 1e3;
const MAX_UPLOAD = 1024 * 1024 * 1024;
const DEFAULT_DURATION = 3600 * 1e3;
const COOKIE = "morrow_lan_share";
function privateLanAddresses(source = networkInterfaces()) {
	const values = [];
	for (const entries of Object.values(source)) for (const entry of entries ?? []) {
		if (entry.family !== "IPv4" || entry.internal || !isPrivateIpv4(entry.address)) continue;
		if (!values.includes(entry.address)) values.push(entry.address);
	}
	return values.sort((a, b) => addressRank(a) - addressRank(b) || a.localeCompare(b));
}
async function discoverLanAddress() {
	return await new Promise((accept) => {
		const socket = createSocket("udp4");
		const done = (value) => {
			socket.close();
			accept(value);
		};
		socket.once("error", () => {
			done();
		});
		socket.connect(53, "1.1.1.1", () => {
			const address = socket.address();
			done(typeof address === "object" && isPrivateIpv4(address.address) ? address.address : void 0);
		});
	}) ?? privateLanAddresses().find((address) => !address.endsWith(".1")) ?? privateLanAddresses()[0];
}
function isPrivateIpv4(address) {
	const parts = address.split(".").map(Number);
	if (parts.length !== 4 || parts.some((value) => !Number.isInteger(value) || value < 0 || value > 255)) return false;
	return parts[0] === 10 || parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31 || parts[0] === 192 && parts[1] === 168;
}
function addressRank(address) {
	if (address.startsWith("192.168.")) return 0;
	if (address.startsWith("10.")) return 1;
	return 2;
}
var OtpGuard = class {
	now;
	attempts = /* @__PURE__ */ new Map();
	constructor(now = Date.now) {
		this.now = now;
	}
	allowed(address) {
		return (this.attempts.get(address)?.blockedUntil ?? 0) <= this.now();
	}
	success(address) {
		this.attempts.delete(address);
	}
	failure(address) {
		const now = this.now();
		const current = this.attempts.get(address);
		const state = current === void 0 || now - current.windowStartedAt > 5 * 6e4 ? {
			failures: 1,
			windowStartedAt: now,
			blockedUntil: 0
		} : {
			...current,
			failures: current.failures + 1
		};
		if (state.failures >= 5) state.blockedUntil = now + 10 * 6e4;
		this.attempts.set(address, state);
	}
	clear() {
		this.attempts.clear();
	}
};
async function resolveSharedPath(root, requested) {
	if (requested.includes("\0") || isAbsolute(requested)) throw new Error("invalid path");
	const segments = requested.replaceAll("\\", "/").split("/").filter(Boolean);
	if (segments.some((segment) => segment === "..")) throw new Error("invalid path");
	const target = await realpath(resolve(root, ...segments));
	const local = relative(root, target);
	if (local === ".." || local.startsWith(`..${sep}`) || isAbsolute(local)) throw new Error("path escapes shared folder");
	return target;
}
var LanShareController = class {
	current = {
		revision: 0,
		phase: "stopped",
		text: "",
		downloads: 0,
		files: []
	};
	waiters = /* @__PURE__ */ new Set();
	sessions = /* @__PURE__ */ new Set();
	uploads = /* @__PURE__ */ new Map();
	guard;
	options;
	server;
	root;
	stopTimer;
	constructor(options = {}) {
		this.options = {
			address: options.address ?? discoverLanAddress,
			durationMs: options.durationMs ?? DEFAULT_DURATION,
			now: options.now ?? Date.now,
			otp: options.otp ?? (() => String(randomInt(0, 1e6)).padStart(6, "0")),
			shareFolder: options.shareFolder ?? defaultShareFolder,
			token: options.token ?? (() => randomBytes(24).toString("base64url"))
		};
		this.guard = new OtpGuard(this.options.now);
	}
	snapshot() {
		return this.current;
	}
	async waitForChange(revision, signal) {
		if (this.current.revision !== revision) return this.current;
		await new Promise((accept, reject) => {
			const changed = () => {
				cleanup();
				accept();
			};
			const aborted = () => {
				cleanup();
				reject(signal.reason ?? /* @__PURE__ */ new Error("LAN Share stream stopped"));
			};
			const cleanup = () => {
				this.waiters.delete(changed);
				signal.removeEventListener("abort", aborted);
			};
			this.waiters.add(changed);
			signal.addEventListener("abort", aborted, { once: true });
		});
		return this.current;
	}
	async start(folder) {
		await this.stop();
		this.update({
			phase: "starting",
			text: "",
			downloads: 0,
			files: [],
			error: void 0
		});
		try {
			const selected = folder.trim() || await this.options.shareFolder();
			this.update({
				folder: selected,
				folderName: basename(selected)
			});
			await mkdir(selected, { recursive: true });
			const root = await realpath(selected);
			if (!(await stat(root)).isDirectory()) throw new Error("The share path is not a folder.");
			const address = await this.options.address();
			if (address === void 0) throw new Error("No private LAN IPv4 address is available.");
			this.root = root;
			this.server = createServer((request, response) => {
				this.handle(request, response);
			});
			this.server.on("clientError", (_error, socket) => {
				socket.end("HTTP/1.1 400 Bad Request\r\n\r\n");
			});
			await new Promise((accept, reject) => {
				this.server.once("error", reject);
				this.server.listen(0, address, () => {
					this.server.off("error", reject);
					accept();
				});
			});
			const port = this.server.address().port;
			const expiresAt = new Date(this.options.now() + this.options.durationMs).toISOString();
			this.update({
				phase: "running",
				folder: root,
				folderName: basename(root),
				address: `http://${address}:${String(port)}/`,
				otp: this.options.otp(),
				expiresAt,
				text: "",
				downloads: 0,
				files: (await directoryEntries(root, root)).slice(0, 100),
				error: void 0
			});
			this.stopTimer = setTimeout(() => {
				this.stop();
			}, this.options.durationMs);
			this.stopTimer.unref?.();
			return this.current;
		} catch (error) {
			await this.closeServer();
			this.update({
				phase: "error",
				error: error instanceof Error ? error.message : String(error)
			});
			return this.current;
		}
	}
	async stop() {
		if (this.stopTimer !== void 0) clearTimeout(this.stopTimer);
		this.stopTimer = void 0;
		await this.closeServer();
		await Promise.all([...this.uploads.keys()].map((id) => this.cancelUpload(id)));
		this.root = void 0;
		this.sessions.clear();
		this.guard.clear();
		this.update({
			phase: "stopped",
			folder: void 0,
			folderName: void 0,
			address: void 0,
			otp: void 0,
			expiresAt: void 0,
			text: "",
			downloads: 0,
			files: [],
			lastAccessAt: void 0,
			error: void 0
		});
		return this.current;
	}
	async regenerate() {
		if (this.current.phase !== "running") return this.current;
		this.sessions.clear();
		this.guard.clear();
		this.update({ otp: this.options.otp() });
		return this.current;
	}
	setText(text) {
		if (Buffer.byteLength(text, "utf8") > MAX_TEXT) throw new Error("Shared text is limited to 64 KB.");
		this.update({ text });
		return this.current;
	}
	async beginUpload(name, size) {
		if (this.root === void 0 || this.current.phase !== "running") throw new Error("Start sharing before uploading files.");
		if (!validUploadName(name)) throw new Error("File name is not valid.");
		if (!Number.isSafeInteger(size) || size < 0 || size > MAX_UPLOAD) throw new Error("Files are limited to 1 GB.");
		const reserved = await reserveUpload(this.root, name);
		const id = randomBytes(18).toString("base64url");
		this.uploads.set(id, {
			expected: size,
			handle: reserved.handle,
			path: reserved.path,
			received: 0
		});
		return id;
	}
	async uploadChunk(id, encoded) {
		const upload = this.uploads.get(id);
		if (upload === void 0) throw new Error("Upload is no longer active.");
		const bytes = Buffer.from(encoded, "base64");
		if (bytes.length > 512 * 1024 || upload.received + bytes.length > upload.expected) throw new Error("Upload data is invalid.");
		await upload.handle.write(bytes);
		upload.received += bytes.length;
		return upload.received;
	}
	async finishUpload(id) {
		const upload = this.uploads.get(id);
		if (upload === void 0) throw new Error("Upload is no longer active.");
		if (upload.received !== upload.expected) {
			await this.cancelUpload(id);
			throw new Error("Upload did not finish.");
		}
		this.uploads.delete(id);
		await upload.handle.close();
		await this.refreshFiles();
		return this.current;
	}
	async cancelUpload(id) {
		const upload = this.uploads.get(id);
		if (upload === void 0) return this.current;
		this.uploads.delete(id);
		await upload.handle.close().catch(() => void 0);
		await unlink(upload.path).catch(() => void 0);
		return this.current;
	}
	update(change) {
		this.current = {
			...this.current,
			...change,
			revision: this.current.revision + 1
		};
		for (const waiter of [...this.waiters]) waiter();
	}
	async refreshFiles() {
		if (this.root === void 0) return;
		this.update({ files: (await directoryEntries(this.root, this.root)).slice(0, 100) });
	}
	async closeServer() {
		const server = this.server;
		this.server = void 0;
		if (server === void 0 || !server.listening) return;
		await new Promise((accept) => {
			server.close(() => {
				accept();
			});
			server.closeAllConnections?.();
		});
	}
	async handle(request, response) {
		try {
			const url = new URL(request.url ?? "/", this.current.address ?? "http://127.0.0.1/");
			if (request.method === "GET" && url.pathname === "/") return sendHtml(response, LAN_PAGE);
			if (request.method === "POST" && url.pathname === "/api/login") return this.login(request, response);
			if (!this.authenticated(request)) return sendJson(response, 401, { authenticated: false });
			this.update({ lastAccessAt: new Date(this.options.now()).toISOString() });
			if (request.method === "GET" && url.pathname === "/api/status") return sendJson(response, 200, this.publicState());
			if (request.method === "GET" && url.pathname === "/api/list") return this.list(url.searchParams.get("path") ?? "", response);
			if (request.method === "POST" && url.pathname === "/api/upload") return this.upload(request, url.searchParams.get("path") ?? "", response);
			if (request.method === "POST" && url.pathname === "/api/text") {
				const body = await readJson(request);
				if (typeof body.text !== "string") return sendJson(response, 400, { error: "Text is required." });
				this.setText(body.text);
				return sendJson(response, 200, this.publicState());
			}
			if (request.method === "GET" && url.pathname === "/download") return this.download(url.searchParams.get("path") ?? "", response);
			sendJson(response, 404, { error: "Not found." });
		} catch (error) {
			sendJson(response, 400, { error: error instanceof Error ? error.message : String(error) });
		}
	}
	async login(request, response) {
		const address = clientAddress(request);
		if (!this.guard.allowed(address)) return sendJson(response, 429, { error: "Too many attempts. Try again later." });
		const body = await readJson(request);
		const supplied = typeof body.otp === "string" ? body.otp.replaceAll(" ", "") : "";
		const expected = this.current.otp ?? "";
		if (!(supplied.length === expected.length && timingSafeEqual(Buffer.from(supplied), Buffer.from(expected)))) {
			this.guard.failure(address);
			return sendJson(response, 401, { error: "Incorrect code." });
		}
		this.guard.success(address);
		const token = this.options.token();
		this.sessions.add(token);
		response.setHeader("Set-Cookie", `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/`);
		sendJson(response, 200, this.publicState());
	}
	authenticated(request) {
		const cookie = request.headers.cookie?.split(";").map((value) => value.trim()).find((value) => value.startsWith(`${COOKIE}=`));
		return cookie !== void 0 && this.sessions.has(cookie.slice(17));
	}
	publicState() {
		return {
			authenticated: true,
			hasFolder: this.root !== void 0,
			folderName: this.current.folderName,
			text: this.current.text,
			expiresAt: this.current.expiresAt,
			downloads: this.current.downloads
		};
	}
	async list(requested, response) {
		if (this.root === void 0) return sendJson(response, 200, {
			path: "",
			entries: []
		});
		const target = await resolveSharedPath(this.root, requested);
		if (!(await stat(target)).isDirectory()) throw new Error("Not a folder.");
		sendJson(response, 200, {
			path: requested,
			entries: await directoryEntries(this.root, target)
		});
	}
	async download(requested, response) {
		if (this.root === void 0) throw new Error("Sharing is not active.");
		const target = await resolveSharedPath(this.root, requested);
		const details = await stat(target);
		if (!details.isFile()) throw new Error("Not a file.");
		response.writeHead(200, {
			"Content-Type": mimeType(target),
			"Content-Length": details.size,
			"Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(basename(target))}`,
			"Cache-Control": "no-store",
			"X-Content-Type-Options": "nosniff"
		});
		createReadStream(target).pipe(response);
		this.update({ downloads: this.current.downloads + 1 });
	}
	async upload(request, requested, response) {
		if (this.root === void 0) throw new Error("Folder sharing is not active.");
		const directory = await resolveSharedPath(this.root, requested);
		if (!(await stat(directory)).isDirectory()) throw new Error("Upload destination is not a folder.");
		const rawName = request.headers["x-file-name"];
		if (typeof rawName !== "string") throw new Error("File name is required.");
		const name = decodeURIComponent(rawName);
		if (!validUploadName(name)) throw new Error("File name is not valid.");
		const declared = Number(request.headers["content-length"] ?? 0);
		if (Number.isFinite(declared) && declared > MAX_UPLOAD) throw new Error("Files are limited to 1 GB.");
		const reserved = await reserveUpload(directory, name);
		let size = 0;
		const limiter = new Transform({ transform(chunk, _encoding, callback) {
			size += chunk.length;
			callback(size > MAX_UPLOAD ? /* @__PURE__ */ new Error("Files are limited to 1 GB.") : void 0, chunk);
		} });
		try {
			await pipeline(request, limiter, reserved.handle.createWriteStream());
			await this.refreshFiles();
			sendJson(response, 201, {
				name: reserved.name,
				size
			});
		} catch (error) {
			await reserved.handle.close().catch(() => void 0);
			await unlink(reserved.path).catch(() => void 0);
			throw error;
		}
	}
};
function validUploadName(name) {
	return name.length > 0 && name.length <= 240 && name === basename(name) && name !== "." && name !== ".." && !/[<>:"/\\|?*\u0000-\u001f]/u.test(name) && !/[. ]$/u.test(name);
}
async function reserveUpload(directory, requestedName) {
	const extension = extname(requestedName);
	const stem = requestedName.slice(0, requestedName.length - extension.length);
	for (let index = 0; index < 1e3; index++) {
		const name = index === 0 ? requestedName : `${stem} (${String(index)})${extension}`;
		const path = resolve(directory, name);
		try {
			return {
				handle: await open(path, "wx"),
				name,
				path
			};
		} catch (error) {
			if (error.code !== "EEXIST") throw error;
		}
	}
	throw new Error("Too many files have the same name.");
}
async function directoryEntries(root, target) {
	const entries = [];
	for (const item of (await readdir(target, { withFileTypes: true })).slice(0, MAX_ENTRIES)) {
		if (item.isSymbolicLink() || !item.isDirectory() && !item.isFile()) continue;
		const full = resolve(target, item.name);
		const details = await lstat(full);
		const path = relative(root, full).split(sep).join("/");
		entries.push({
			name: item.name,
			path,
			kind: item.isDirectory() ? "directory" : "file",
			...item.isFile() ? { size: details.size } : {},
			modifiedAt: details.mtime.toISOString()
		});
	}
	return entries.sort((a, b) => a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "directory" ? -1 : 1);
}
async function defaultShareFolder() {
	const path = join(homedir(), "Downloads", "Morrow Share");
	await mkdir(path, { recursive: true });
	return path;
}
function clientAddress(request) {
	return request.socket.remoteAddress?.replace(/^::ffff:/u, "") ?? "unknown";
}
async function readJson(request) {
	const chunks = [];
	let size = 0;
	for await (const chunk of request) {
		const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
		size += buffer.length;
		if (size > MAX_BODY) throw new Error("Request is too large.");
		chunks.push(buffer);
	}
	return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}
function securityHeaders(response) {
	response.setHeader("Cache-Control", "no-store");
	response.setHeader("X-Content-Type-Options", "nosniff");
	response.setHeader("X-Frame-Options", "DENY");
	response.setHeader("Referrer-Policy", "no-referrer");
	response.setHeader("Content-Security-Policy", "default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'");
}
function sendJson(response, status, value) {
	securityHeaders(response);
	const body = JSON.stringify(value);
	response.writeHead(status, {
		"Content-Type": "application/json; charset=utf-8",
		"Content-Length": Buffer.byteLength(body)
	});
	response.end(body);
}
function sendHtml(response, body) {
	securityHeaders(response);
	response.writeHead(200, {
		"Content-Type": "text/html; charset=utf-8",
		"Content-Length": Buffer.byteLength(body)
	});
	response.end(body);
}
function mimeType(path) {
	return {
		".txt": "text/plain; charset=utf-8",
		".pdf": "application/pdf",
		".png": "image/png",
		".jpg": "image/jpeg",
		".jpeg": "image/jpeg",
		".gif": "image/gif",
		".webp": "image/webp",
		".mp4": "video/mp4",
		".mp3": "audio/mpeg",
		".zip": "application/zip",
		".json": "application/json"
	}[extname(path).toLowerCase()] ?? "application/octet-stream";
}
//#endregion
//#region lib/types/index.js
const name = "morrow-lan-share";
const inject = ["typert"];
function apply(ctx) {
	const controller = new LanShareController();
	ctx.effect(() => ctx.typert.register(LAN_SHARE_TYPERT), "lan-share: remote contract");
	new LanShareService(ctx, controller);
	ctx.effect(() => async () => {
		await controller.stop();
	}, "lan-share: stop server");
}
//#endregion
export { apply, inject, name };
