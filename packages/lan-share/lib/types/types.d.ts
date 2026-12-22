export type LanSharePhase = 'stopped' | 'starting' | 'running' | 'error';
export interface LanShareSnapshot {
    revision: number;
    phase: LanSharePhase;
    folder?: string;
    folderName?: string;
    address?: string;
    otp?: string;
    expiresAt?: string;
    text: string;
    downloads: number;
    files: LanFileEntry[];
    lastAccessAt?: string;
    error?: string;
}
export interface LanFileEntry {
    name: string;
    path: string;
    kind: 'file' | 'directory';
    size?: number;
    modifiedAt?: string;
}
