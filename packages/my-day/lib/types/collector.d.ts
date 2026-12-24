import { type ConnectedIdentity, type GoogleAuth, type MicrosoftAuth } from './auth.ts';
import type { MyDayItem, MyDaySettings } from './types.ts';
export interface CollectionBatch {
    items: MyDayItem[];
    cursor: string;
}
declare function compact(value?: string, max?: number): string;
export declare function collectMicrosoft(auth: MicrosoftAuth, settings: MyDaySettings, signal: AbortSignal, account: ConnectedIdentity, deltaLink?: string): Promise<CollectionBatch>;
export declare function collectMicrosoftTeams(auth: MicrosoftAuth, settings: MyDaySettings, signal: AbortSignal, account: ConnectedIdentity, cursor?: string): Promise<CollectionBatch>;
export declare function collectGoogle(auth: GoogleAuth, settings: MyDaySettings, signal: AbortSignal, account: ConnectedIdentity, historyId?: string): Promise<CollectionBatch>;
export declare function deduplicate(items: readonly MyDayItem[]): MyDayItem[];
declare function teamsItem(row: Record<string, unknown> | undefined, context: {
    id: string;
    title: string;
    account: ConnectedIdentity;
}, since: string): MyDayItem | undefined;
declare function plainTeamsText(value?: string): string;
declare function validMicrosoftDelta(value?: string): value is string;
declare function validGoogleHistory(value?: string): value is string;
declare function validTeamsCursor(value?: string): value is string;
export declare const collectorTesting: {
    deduplicate: typeof deduplicate;
    compact: typeof compact;
    plainTeamsText: typeof plainTeamsText;
    teamsItem: typeof teamsItem;
    validMicrosoftDelta: typeof validMicrosoftDelta;
    validGoogleHistory: typeof validGoogleHistory;
    validTeamsCursor: typeof validTeamsCursor;
};
export {};
