import { type NetworkInterfaceInfo } from 'node:os';
import type { LanShareSnapshot } from './types.ts';
interface ControllerOptions {
    address?: () => Promise<string | undefined>;
    durationMs?: number;
    now?: () => number;
    otp?: () => string;
    shareFolder?: () => Promise<string>;
    token?: () => string;
}
export declare function privateLanAddresses(source?: NodeJS.Dict<NetworkInterfaceInfo[]>): string[];
export declare function discoverLanAddress(): Promise<string | undefined>;
declare function isPrivateIpv4(address: string): boolean;
export declare class OtpGuard {
    private readonly now;
    private readonly attempts;
    constructor(now?: () => number);
    allowed(address: string): boolean;
    success(address: string): void;
    failure(address: string): void;
    clear(): void;
}
export declare function resolveSharedPath(root: string, requested: string): Promise<string>;
export declare class LanShareController {
    private current;
    private readonly waiters;
    private readonly sessions;
    private readonly uploads;
    private readonly guard;
    private readonly options;
    private server?;
    private root?;
    private stopTimer?;
    constructor(options?: ControllerOptions);
    snapshot(): LanShareSnapshot;
    waitForChange(revision: number, signal: AbortSignal): Promise<LanShareSnapshot>;
    start(folder: string): Promise<LanShareSnapshot>;
    stop(): Promise<LanShareSnapshot>;
    regenerate(): Promise<LanShareSnapshot>;
    setText(text: string): LanShareSnapshot;
    beginUpload(name: string, size: number): Promise<string>;
    uploadChunk(id: string, encoded: string): Promise<number>;
    finishUpload(id: string): Promise<LanShareSnapshot>;
    cancelUpload(id: string): Promise<LanShareSnapshot>;
    private update;
    private refreshFiles;
    private closeServer;
    private handle;
    private login;
    private authenticated;
    private publicState;
    private list;
    private download;
    private upload;
}
export declare function defaultShareFolder(): Promise<string>;
export declare const lanShareTesting: {
    isPrivateIpv4: typeof isPrivateIpv4;
};
export {};
