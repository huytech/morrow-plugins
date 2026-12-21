import z from '@deepseek-ai/schemastery';
import type { Volatile } from '@deepseek-ai/cordis';
import type { AssistantInboxRecord } from './types.ts';
export interface Config {
    records: Volatile<AssistantInboxRecord[]>;
}
export declare const Config: z<Schemastery.ObjectS<NoInfer<{
    records: z<NoInfer<({
        id?: string | null | undefined;
        sessionId?: string | null | undefined;
        kind?: "email_briefing" | "reminder" | "alert" | null | undefined;
        title?: string | null | undefined;
        summary?: string | null | undefined;
        status?: "active" | "done" | "dismissed" | null | undefined;
        createdAt?: string | null | undefined;
        updatedAt?: string | null | undefined;
        entries?: ({
            id?: string | null | undefined;
            priority?: "low" | "normal" | "high" | "urgent" | null | undefined;
            title?: string | null | undefined;
            summary?: string | null | undefined;
            sender?: string | null | undefined;
            suggestedAction?: string | null | undefined;
            dueAt?: string | null | undefined;
            sources?: ({
                provider?: "gmail" | "outlook" | "other" | null | undefined;
                account?: string | null | undefined;
                reference?: string | null | undefined;
            } & import("@deepseek-ai/cosmokit").Dict)[] | null | undefined;
        } & import("@deepseek-ai/cosmokit").Dict)[] | null | undefined;
    } & import("@deepseek-ai/cosmokit").Dict)[]>, NoInfer<Schemastery.ObjectT<NoInfer<{
        id: z<string, string, "defined">;
        sessionId: z<string, string, "plain">;
        kind: z<"email_briefing" | "reminder" | "alert", "email_briefing" | "reminder" | "alert", "defined">;
        title: z<string, string, "defined">;
        summary: z<string, string, "defined">;
        status: z<"active" | "done" | "dismissed", "active" | "done" | "dismissed", "defined">;
        createdAt: z<string, string, "defined">;
        updatedAt: z<string, string, "defined">;
        entries: z<({
            id?: string | null | undefined;
            priority?: "low" | "normal" | "high" | "urgent" | null | undefined;
            title?: string | null | undefined;
            summary?: string | null | undefined;
            sender?: string | null | undefined;
            suggestedAction?: string | null | undefined;
            dueAt?: string | null | undefined;
            sources?: ({
                provider?: "gmail" | "outlook" | "other" | null | undefined;
                account?: string | null | undefined;
                reference?: string | null | undefined;
            } & import("@deepseek-ai/cosmokit").Dict)[] | null | undefined;
        } & import("@deepseek-ai/cosmokit").Dict)[], Schemastery.ObjectT<NoInfer<{
            id: z<string, string, "defined">;
            priority: z<"low" | "normal" | "high" | "urgent", "low" | "normal" | "high" | "urgent", "defined">;
            title: z<string, string, "defined">;
            summary: z<string, string, "defined">;
            sender: z<string, string, "plain">;
            suggestedAction: z<string, string, "plain">;
            dueAt: z<string, string, "plain">;
            sources: z<({
                provider?: "gmail" | "outlook" | "other" | null | undefined;
                account?: string | null | undefined;
                reference?: string | null | undefined;
            } & import("@deepseek-ai/cosmokit").Dict)[], Schemastery.ObjectT<NoInfer<{
                provider: z<"gmail" | "outlook" | "other", "gmail" | "outlook" | "other", "defined">;
                account: z<string, string, "plain">;
                reference: z<string, string, "plain">;
            }>>[], "defined">;
        }>>[], "defined">;
    }>>[]>, "volatile-defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    records: z<NoInfer<({
        id?: string | null | undefined;
        sessionId?: string | null | undefined;
        kind?: "email_briefing" | "reminder" | "alert" | null | undefined;
        title?: string | null | undefined;
        summary?: string | null | undefined;
        status?: "active" | "done" | "dismissed" | null | undefined;
        createdAt?: string | null | undefined;
        updatedAt?: string | null | undefined;
        entries?: ({
            id?: string | null | undefined;
            priority?: "low" | "normal" | "high" | "urgent" | null | undefined;
            title?: string | null | undefined;
            summary?: string | null | undefined;
            sender?: string | null | undefined;
            suggestedAction?: string | null | undefined;
            dueAt?: string | null | undefined;
            sources?: ({
                provider?: "gmail" | "outlook" | "other" | null | undefined;
                account?: string | null | undefined;
                reference?: string | null | undefined;
            } & import("@deepseek-ai/cosmokit").Dict)[] | null | undefined;
        } & import("@deepseek-ai/cosmokit").Dict)[] | null | undefined;
    } & import("@deepseek-ai/cosmokit").Dict)[]>, NoInfer<Schemastery.ObjectT<NoInfer<{
        id: z<string, string, "defined">;
        sessionId: z<string, string, "plain">;
        kind: z<"email_briefing" | "reminder" | "alert", "email_briefing" | "reminder" | "alert", "defined">;
        title: z<string, string, "defined">;
        summary: z<string, string, "defined">;
        status: z<"active" | "done" | "dismissed", "active" | "done" | "dismissed", "defined">;
        createdAt: z<string, string, "defined">;
        updatedAt: z<string, string, "defined">;
        entries: z<({
            id?: string | null | undefined;
            priority?: "low" | "normal" | "high" | "urgent" | null | undefined;
            title?: string | null | undefined;
            summary?: string | null | undefined;
            sender?: string | null | undefined;
            suggestedAction?: string | null | undefined;
            dueAt?: string | null | undefined;
            sources?: ({
                provider?: "gmail" | "outlook" | "other" | null | undefined;
                account?: string | null | undefined;
                reference?: string | null | undefined;
            } & import("@deepseek-ai/cosmokit").Dict)[] | null | undefined;
        } & import("@deepseek-ai/cosmokit").Dict)[], Schemastery.ObjectT<NoInfer<{
            id: z<string, string, "defined">;
            priority: z<"low" | "normal" | "high" | "urgent", "low" | "normal" | "high" | "urgent", "defined">;
            title: z<string, string, "defined">;
            summary: z<string, string, "defined">;
            sender: z<string, string, "plain">;
            suggestedAction: z<string, string, "plain">;
            dueAt: z<string, string, "plain">;
            sources: z<({
                provider?: "gmail" | "outlook" | "other" | null | undefined;
                account?: string | null | undefined;
                reference?: string | null | undefined;
            } & import("@deepseek-ai/cosmokit").Dict)[], Schemastery.ObjectT<NoInfer<{
                provider: z<"gmail" | "outlook" | "other", "gmail" | "outlook" | "other", "defined">;
                account: z<string, string, "plain">;
                reference: z<string, string, "plain">;
            }>>[], "defined">;
        }>>[], "defined">;
    }>>[]>, "volatile-defined">;
}>>, "plain">;
