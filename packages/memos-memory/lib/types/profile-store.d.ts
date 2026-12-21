export type ProfileStatus = "active" | "pending";
export interface ProfileItem {
    id: string;
    key: string;
    value: string;
    category: string;
    status: ProfileStatus;
    reason: string;
    confidence: number;
    evidenceCount: number;
    lastEvidenceId?: string;
    createdAt: string;
    updatedAt: string;
}
export interface ProfileCandidate {
    key: string;
    value: string;
    category: string;
    status: ProfileStatus;
    reason: string;
    confidence: number;
    action?: "upsert" | "remove";
}
declare function secretLike(candidate: Pick<ProfileCandidate, "key" | "category" | "value">): boolean;
declare function normalize(candidate: ProfileCandidate): ProfileCandidate;
declare function validItem(value: unknown): value is ProfileItem;
export declare class MorrowProfileStore {
    readonly path: string;
    private readonly maxItems;
    private backfillComplete;
    static open(path: string, maxItems?: number): Promise<MorrowProfileStore>;
    private readonly items;
    private writes;
    constructor(path: string, maxItems?: number, items?: readonly ProfileItem[], backfillComplete?: boolean);
    all(status?: ProfileStatus | "all"): ProfileItem[];
    apply(candidates: readonly ProfileCandidate[], evidenceId: string): Promise<void>;
    promptText(maxChars?: number): string;
    close(): Promise<void>;
    needsBackfill(): boolean;
    markBackfillComplete(): Promise<void>;
    private trim;
    private persist;
}
export declare const profileStoreTesting: {
    normalize: typeof normalize;
    secretLike: typeof secretLike;
    validItem: typeof validItem;
};
export {};
