export type ProactiveStatus = 'active' | 'done' | 'dismissed';
export type ProactiveResolution = 'completed' | 'cancelled' | 'superseded';
export interface ProactiveCommitment {
    key: string;
    title: string;
    summary: string;
    nextAction?: string;
    dueAt?: string;
    status: ProactiveStatus;
    confidence: number;
    sessionId: string;
    createdAt: string;
    updatedAt: string;
    lastNotifiedAt?: string;
    resolution?: ProactiveResolution;
    resolvedAt?: string;
    nextCheckAt?: string;
    checkInNotifiedAt?: string;
    checkInNotificationChannel?: 'pet' | 'native' | 'window';
    scheduleId?: string;
}
export interface ProactiveConfigValue {
    commitments: ProactiveCommitment[];
}
export interface ProactiveSnapshot {
    revision: number;
    commitments: ProactiveCommitment[];
}
