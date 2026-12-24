import type { SettingsPathOpView } from '@deepseek-ai/dsh-api-remotes/client';
export declare const FORM_IDS: {
    readonly shared: "auxiliary-model";
    readonly title: "auxiliary-model-session-title";
    readonly translation: "auxiliary-model-translation";
    readonly timeline: "auxiliary-model-timeline-report";
    readonly review: "auxiliary-model-auto-review";
};
export type FormKey = keyof typeof FORM_IDS;
export type SelectionSource = 'automatic' | 'default' | 'primary' | 'auxiliary' | 'exact';
export interface ModelDraft {
    readonly source: SelectionSource;
    readonly provider: string;
    readonly model: string;
    readonly effort: string;
}
export declare function readSharedDraft(value: Record<string, unknown> | undefined): ModelDraft;
export declare function readTaskDraft(value: Record<string, unknown> | undefined): ModelDraft;
export declare function draftOperations(draft: ModelDraft, shared: boolean): readonly SettingsPathOpView[];
export declare function validateDraft(draft: ModelDraft, label: string): string | undefined;
