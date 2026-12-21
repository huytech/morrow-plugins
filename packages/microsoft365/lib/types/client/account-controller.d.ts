import type { Context } from '@deepseek-ai/cordis';
import { type SnapshotStore } from '@deepseek-ai/dsh-client-store';
import type { ConnectorAccountEntry } from '@deepseek-ai/dsh-client-ui-connector-account/types';
export interface Microsoft365AccountState {
    readonly entry: ConnectorAccountEntry | undefined;
    readonly linked: boolean;
    readonly pending: boolean;
    readonly error: string | undefined;
}
export interface Microsoft365AccountFace {
    hooks: {
        microsoft365Account: SnapshotStore<Microsoft365AccountState>;
    };
    readonly start: (operation: 'check' | 'connect' | 'sign-out') => Promise<void>;
    readonly cancel: () => Promise<void>;
    readonly resolveText: Context['locale']['resolveText'];
}
export declare class Microsoft365AccountController {
    private readonly ctx;
    private readonly key;
    private readonly state;
    private readonly stream;
    private readonly observing;
    private disposed;
    constructor(ctx: Context, key: string);
    face(): Microsoft365AccountFace;
    dispose(): Promise<void>;
    private observe;
    private patch;
}
