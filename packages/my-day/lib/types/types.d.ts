export type MyDaySource = 'microsoft' | 'google' | 'teams';
export type MyDayKind = 'email' | 'event' | 'message';
export type MyDayCategory = 'important' | 'action' | 'schedule' | 'information';
export type AccountPhase = 'unconfigured' | 'disconnected' | 'connecting' | 'connected' | 'error';
export type ScanPhase = 'idle' | 'scanning' | 'error';
export interface MyDayItem {
    id: string;
    source: MyDaySource;
    kind: MyDayKind;
    category: MyDayCategory;
    title: string;
    summary: string;
    reason?: string;
    timestamp: string;
    accountId?: string;
    accountLabel?: string;
    sender?: string;
    url?: string;
    unread?: boolean;
    importance?: string;
}
export interface MyDayAccount {
    id: string;
    label: string;
}
export interface AccountState {
    phase: AccountPhase;
    accounts: MyDayAccount[];
    code?: string;
    authorizationUrl?: string;
    error?: string;
}
export interface MyDaySettings {
    enabled: boolean;
    scanIntervalMinutes: number;
    lookbackHours: number;
    maxItems: number;
    microsoftEnabled: boolean;
    microsoftTeamsEnabled: boolean;
    microsoftTenantId: string;
    microsoftClientId: string;
    microsoftScopes: string;
    googleEnabled: boolean;
    googleOAuthFileName: string;
    googleProjectId: string;
    googleClientId: string;
    notificationsEnabled: boolean;
}
export interface MyDayStats {
    emails: number;
    messages: number;
    events: number;
    important: number;
    actions: number;
}
export interface MyDaySnapshot {
    revision: number;
    phase: ScanPhase;
    settings: MyDaySettings;
    microsoft: AccountState;
    google: AccountState;
    items: MyDayItem[];
    stats: MyDayStats;
    headline: string;
    lastScanAt?: string;
    nextScanAt?: string;
    error?: string;
}
export interface MyDaySettingsInput extends MyDaySettings {
}
export interface GoogleOAuthImport {
    fileName: string;
    document: string;
}
export type ExistingConfigSource = 'microsoft' | 'google';
