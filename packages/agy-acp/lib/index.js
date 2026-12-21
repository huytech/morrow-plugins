import { Context } from "@deepseek-ai/cordis";
import { ToolContextUnavailableError, defineTool } from "@deepseek-ai/dsh-tools";
import z from "@deepseek-ai/schemastery";
//#region lib/types/config.js
const run = z.object({
	runId: z.string().required(),
	childId: z.string().required(),
	parentSessionId: z.string().required(),
	status: z.union([
		"running",
		"done",
		"failed",
		"canceled"
	]).required(),
	startedAt: z.number().required(),
	endedAt: z.number(),
	stopReason: z.string()
});
const Config = z.object({ runs: z.array(run).max(24).default([]).volatile() });
function terminalStatus(stopReason) {
	if (stopReason === "completed") return "done";
	if (stopReason === "aborted") return "canceled";
	return "failed";
}
function startAgyRun(current, info, startedAt) {
	return [{
		runId: info.runId,
		childId: info.id,
		parentSessionId: info.parentSessionId,
		status: "running",
		startedAt
	}, ...current.filter((item) => item.runId !== info.runId)].slice(0, 24);
}
function endAgyRun(current, info, endedAt) {
	const previous = current.find((item) => item.runId === info.runId);
	const emptyOutput = info.stopReason === "completed" && (info.lastAssistantMessage?.length ?? 0) === 0;
	return [{
		runId: info.runId,
		childId: info.id,
		parentSessionId: info.parentSessionId,
		status: emptyOutput ? "failed" : terminalStatus(info.stopReason),
		startedAt: previous?.startedAt ?? endedAt,
		endedAt,
		stopReason: emptyOutput ? "empty-output" : info.stopReason
	}, ...current.filter((item) => item.runId !== info.runId)].slice(0, 24);
}
//#endregion
//#region lib/types/index.js
const name = "agy-activity";
const inject = [
	"settings",
	"tools",
	"subagents"
];
function apply(ctx, _config) {
	ctx.effect(() => ctx.settings.configure({ auto: false }), "agy-activity: internal state");
	let runs = [];
	let writes = Promise.resolve();
	const publish = () => {
		const snapshot = runs.map((run) => ({ ...run }));
		writes = writes.then(async () => {
			await ctx.settings.update("agy-activity", { runs: snapshot });
		}).catch((error) => {
			ctx.logger.warn(`agy-activity: failed to publish lifecycle state: ${error instanceof Error ? error.message : String(error)}`);
		});
	};
	publish();
	const lifecycle = ctx[Context.root] ?? ctx;
	ctx.effect(() => lifecycle.on("subagent/start", (info) => {
		if (info.provider !== "agy" || info.local) return;
		runs = startAgyRun(runs, info, Date.now());
		publish();
	}), "agy-activity: start lifecycle");
	ctx.effect(() => lifecycle.on("subagent/end", (info) => {
		if (info.provider !== "agy" || info.local) return;
		runs = endAgyRun(runs, info, Date.now());
		publish();
	}), "agy-activity: end lifecycle");
	ctx.effect(() => ctx.tools.register(defineTool({
		name: "agy_status",
		host: "independent",
		description: "Inspect external Agy runs for the current Session. list_agents intentionally omits external ACP tasks, so use agy_status when the user asks whether Agy is still running or a completion notice appears delayed. This tool is read-only; do not poll it while waiting.",
		parameters: {},
		isConcurrencySafe: () => true,
		output: {
			schema: {
				type: "object",
				additionalProperties: false,
				properties: { runs: {
					type: "array",
					required: true,
					items: {
						type: "object",
						additionalProperties: false,
						properties: {
							runId: {
								type: "string",
								required: true
							},
							childId: {
								type: "string",
								required: true
							},
							status: {
								type: "string",
								required: true,
								enum: [
									"running",
									"done",
									"failed",
									"canceled"
								]
							},
							elapsedMs: {
								type: "number",
								required: true
							},
							stopReason: { type: "string" }
						}
					}
				} }
			},
			render: (_args, value) => [{
				type: "text",
				text: value.runs.length === 0 ? "No Agy runs are recorded for this Session in the current app process." : value.runs.map((run) => `${run.runId} [${run.status}] child=${run.childId} elapsedMs=${run.elapsedMs}${run.stopReason === void 0 ? "" : ` stopReason=${run.stopReason}`}`).join("\n")
			}]
		},
		async execute(_args, exec) {
			if (!exec.agent) throw new ToolContextUnavailableError("agy_status requires a calling agent");
			const now = Date.now();
			return { runs: runs.filter((run) => run.parentSessionId === String(exec.agent?.session.id)).map((run) => ({
				runId: run.runId,
				childId: run.childId,
				status: run.status,
				elapsedMs: Math.max(0, (run.endedAt ?? now) - run.startedAt),
				...run.stopReason === void 0 ? {} : { stopReason: run.stopReason }
			})) };
		}
	})), "agy-activity: status tool");
	ctx.effect(() => ctx.tools.register(defineTool({
		name: "agy_cancel",
		host: "independent",
		description: "Cancel one running external Agy task in the current Session. Use only when the user explicitly asks to stop or cancel Agy. Omit run_id to cancel the newest running Agy task.",
		parameters: { run_id: {
			type: "string",
			description: "Lifecycle run id from agy_status. Omit for the newest running task."
		} },
		output: {
			schema: {
				type: "object",
				additionalProperties: false,
				properties: {
					accepted: {
						type: "boolean",
						required: true
					},
					runId: { type: "string" },
					reason: { type: "string" }
				}
			},
			render: (_args, value) => [{
				type: "text",
				text: value.accepted ? `Cancellation requested for Agy run ${value.runId}.` : `No Agy run was canceled: ${value.reason ?? "not found"}.`
			}]
		},
		async execute(args, exec) {
			if (!exec.agent) throw new ToolContextUnavailableError("agy_cancel requires a calling agent");
			const requested = typeof args.run_id === "string" ? args.run_id : void 0;
			const candidate = runs.find((run) => run.parentSessionId === String(exec.agent?.session.id) && run.status === "running" && (requested === void 0 || run.runId === requested));
			if (candidate === void 0) return {
				accepted: false,
				reason: "no matching running Agy task"
			};
			ctx.subagents.interrupt(candidate.childId, { kind: "user" });
			return {
				accepted: true,
				runId: candidate.runId
			};
		}
	})), "agy-activity: cancel tool");
	ctx.effect(() => async () => {
		await writes;
	}, "agy-activity: lifecycle writes");
}
//#endregion
export { Config, apply, inject, name };
