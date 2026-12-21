export type AssistantInboxKind = 'email_briefing' | 'reminder' | 'alert';
export type AssistantInboxPriority = 'low' | 'normal' | 'high' | 'urgent';
export type AssistantInboxStatus = 'active' | 'done' | 'dismissed';
export type AssistantSourceProvider = 'gmail' | 'outlook' | 'other';
export interface AssistantInboxSource {
    provider: AssistantSourceProvider;
    account?: string;
    reference?: string;
}
export interface AssistantInboxEntry {
    id: string;
    priority: AssistantInboxPriority;
    title: string;
    summary: string;
    sender?: string;
    suggestedAction?: string;
    dueAt?: string;
    sources: AssistantInboxSource[];
}
export interface AssistantInboxRecord {
    id: string;
    sessionId?: string;
    kind: AssistantInboxKind;
    title: string;
    summary: string;
    status: AssistantInboxStatus;
    createdAt: string;
    updatedAt: string;
    entries: AssistantInboxEntry[];
}
export interface AssistantInboxView {
    records: AssistantInboxRecord[];
    counts: {
        active: number;
        done: number;
        dismissed: number;
    };
}
export interface AssistantInboxConfigValue {
    records: AssistantInboxRecord[];
}
export interface AssistantPublishInput {
    kind: AssistantInboxKind;
    title: string;
    summary: string;
    items: Array<{
        priority: AssistantInboxPriority;
        title: string;
        summary: string;
        sender?: string;
        suggestedAction?: string;
        dueAt?: string;
        sources?: AssistantInboxSource[];
    }>;
}
