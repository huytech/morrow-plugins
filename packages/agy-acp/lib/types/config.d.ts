import type { Volatile } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import type { AgyRunRecord } from './types.ts';
export interface Config {
    runs: Volatile<AgyRunRecord[]>;
}
export declare const Config: z<Schemastery.ObjectS<NoInfer<{
    runs: z<NoInfer<({
        runId?: string | null | undefined;
        childId?: string | null | undefined;
        parentSessionId?: string | null | undefined;
        status?: "running" | "done" | "failed" | "canceled" | null | undefined;
        startedAt?: number | null | undefined;
        endedAt?: number | null | undefined;
        stopReason?: string | null | undefined;
    } & import("@deepseek-ai/cosmokit").Dict)[]>, NoInfer<Schemastery.ObjectT<NoInfer<{
        runId: z<string, string, "defined">;
        childId: z<string, string, "defined">;
        parentSessionId: z<string, string, "defined">;
        status: z<"running" | "done" | "failed" | "canceled", "running" | "done" | "failed" | "canceled", "defined">;
        startedAt: z<number, number, "defined">;
        endedAt: z<number, number, "plain">;
        stopReason: z<string, string, "plain">;
    }>>[]>, "volatile-defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    runs: z<NoInfer<({
        runId?: string | null | undefined;
        childId?: string | null | undefined;
        parentSessionId?: string | null | undefined;
        status?: "running" | "done" | "failed" | "canceled" | null | undefined;
        startedAt?: number | null | undefined;
        endedAt?: number | null | undefined;
        stopReason?: string | null | undefined;
    } & import("@deepseek-ai/cosmokit").Dict)[]>, NoInfer<Schemastery.ObjectT<NoInfer<{
        runId: z<string, string, "defined">;
        childId: z<string, string, "defined">;
        parentSessionId: z<string, string, "defined">;
        status: z<"running" | "done" | "failed" | "canceled", "running" | "done" | "failed" | "canceled", "defined">;
        startedAt: z<number, number, "defined">;
        endedAt: z<number, number, "plain">;
        stopReason: z<string, string, "plain">;
    }>>[]>, "volatile-defined">;
}>>, "plain">;
