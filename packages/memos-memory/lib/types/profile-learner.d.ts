import type { LlmClient } from "@memtensor/memos-local-plugin/dist/core/llm/types.js";
import type { ProfileCandidate } from "./profile-store.js";
import { MorrowProfileStore } from "./profile-store.js";
export interface CapturedProfileTurn {
    sessionId: string;
    turn: number;
    traceId: string;
    userText: string;
    assistantText: string;
}
export declare function parseProfileCandidates(value: unknown): ProfileCandidate[];
export declare class BackgroundProfileLearner {
    private readonly llm;
    private readonly store;
    private readonly onWarn;
    private readonly onChanged?;
    private queue;
    private readonly abort;
    constructor(llm: LlmClient, store: MorrowProfileStore, onWarn: (message: string, error?: unknown) => void, onChanged?: ((items: ReturnType<MorrowProfileStore["all"]>) => Promise<void>) | undefined);
    enqueue(turn: CapturedProfileTurn): void;
    dispose(): Promise<void>;
    flush(): Promise<void>;
    private learn;
}
/** Avoid a background profile-model call for exact greetings and acknowledgements. */
export declare function shouldLearnProfileTurn(userText: string): boolean;
