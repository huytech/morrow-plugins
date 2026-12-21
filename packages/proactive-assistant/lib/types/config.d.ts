import z from '@deepseek-ai/schemastery';
import type { Volatile } from '@deepseek-ai/cordis';
import type { ProactiveCommitment } from './types.ts';
export interface Config {
    commitments: Volatile<ProactiveCommitment[]>;
}
export declare const Config: z<Schemastery.ObjectS<NoInfer<{
    commitments: z<NoInfer<({
        key?: string | null | undefined;
        title?: string | null | undefined;
        summary?: string | null | undefined;
        nextAction?: string | null | undefined;
        dueAt?: string | null | undefined;
        status?: "active" | "done" | "dismissed" | null | undefined;
        confidence?: number | null | undefined;
        sessionId?: string | null | undefined;
        createdAt?: string | null | undefined;
        updatedAt?: string | null | undefined;
        lastNotifiedAt?: string | null | undefined;
        resolution?: "completed" | "cancelled" | "superseded" | null | undefined;
        resolvedAt?: string | null | undefined;
        nextCheckAt?: string | null | undefined;
        checkInNotifiedAt?: string | null | undefined;
        checkInNotificationChannel?: "pet" | "native" | "window" | null | undefined;
        scheduleId?: string | null | undefined;
    } & import("@deepseek-ai/cosmokit").Dict)[]>, NoInfer<Schemastery.ObjectT<NoInfer<{
        key: z<string, string, "defined">;
        title: z<string, string, "defined">;
        summary: z<string, string, "defined">;
        nextAction: z<string, string, "plain">;
        dueAt: z<string, string, "plain">;
        status: z<"active" | "done" | "dismissed", "active" | "done" | "dismissed", "defined">;
        confidence: z<number, number, "defined">;
        sessionId: z<string, string, "defined">;
        createdAt: z<string, string, "defined">;
        updatedAt: z<string, string, "defined">;
        lastNotifiedAt: z<string, string, "plain">;
        resolution: z<"completed" | "cancelled" | "superseded", "completed" | "cancelled" | "superseded", "plain">;
        resolvedAt: z<string, string, "plain">;
        nextCheckAt: z<string, string, "plain">;
        checkInNotifiedAt: z<string, string, "plain">;
        checkInNotificationChannel: z<"pet" | "native" | "window", "pet" | "native" | "window", "plain">;
        scheduleId: z<string, string, "plain">;
    }>>[]>, "volatile-defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    commitments: z<NoInfer<({
        key?: string | null | undefined;
        title?: string | null | undefined;
        summary?: string | null | undefined;
        nextAction?: string | null | undefined;
        dueAt?: string | null | undefined;
        status?: "active" | "done" | "dismissed" | null | undefined;
        confidence?: number | null | undefined;
        sessionId?: string | null | undefined;
        createdAt?: string | null | undefined;
        updatedAt?: string | null | undefined;
        lastNotifiedAt?: string | null | undefined;
        resolution?: "completed" | "cancelled" | "superseded" | null | undefined;
        resolvedAt?: string | null | undefined;
        nextCheckAt?: string | null | undefined;
        checkInNotifiedAt?: string | null | undefined;
        checkInNotificationChannel?: "pet" | "native" | "window" | null | undefined;
        scheduleId?: string | null | undefined;
    } & import("@deepseek-ai/cosmokit").Dict)[]>, NoInfer<Schemastery.ObjectT<NoInfer<{
        key: z<string, string, "defined">;
        title: z<string, string, "defined">;
        summary: z<string, string, "defined">;
        nextAction: z<string, string, "plain">;
        dueAt: z<string, string, "plain">;
        status: z<"active" | "done" | "dismissed", "active" | "done" | "dismissed", "defined">;
        confidence: z<number, number, "defined">;
        sessionId: z<string, string, "defined">;
        createdAt: z<string, string, "defined">;
        updatedAt: z<string, string, "defined">;
        lastNotifiedAt: z<string, string, "plain">;
        resolution: z<"completed" | "cancelled" | "superseded", "completed" | "cancelled" | "superseded", "plain">;
        resolvedAt: z<string, string, "plain">;
        nextCheckAt: z<string, string, "plain">;
        checkInNotifiedAt: z<string, string, "plain">;
        checkInNotificationChannel: z<"pet" | "native" | "window", "pet" | "native" | "window", "plain">;
        scheduleId: z<string, string, "plain">;
    }>>[]>, "volatile-defined">;
}>>, "plain">;
