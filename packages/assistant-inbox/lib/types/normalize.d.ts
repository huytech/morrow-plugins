import type { AssistantInboxRecord, AssistantPublishInput } from './types.ts';
export declare function normalizePublishInput(value: unknown, now?: Date, sessionId?: string): AssistantInboxRecord;
export declare function publishInputOf(args: Record<string, unknown>): AssistantPublishInput;
