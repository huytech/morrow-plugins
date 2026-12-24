import { type ReactNode } from 'react';
import type { MyDaySettings, MyDaySnapshot } from '../types.ts';
import type { MyDayLocaleKey } from './locales.ts';
export interface MyDayFace {
    model: {
        subscribe(listener: () => void): () => void;
        getSnapshot(): MyDaySnapshot;
    };
    scan(): Promise<void>;
    save(settings: MyDaySettings): Promise<void>;
    importGoogle(fileName: string, document: string): Promise<void>;
    importExisting(source: 'microsoft' | 'google'): Promise<void>;
    connectMicrosoft(): Promise<void>;
    connectGoogle(): Promise<void>;
    disconnectMicrosoft(accountId: string): Promise<void>;
    disconnectGoogle(accountId: string): Promise<void>;
    refreshAccounts(): Promise<void>;
    t(key: MyDayLocaleKey): string;
}
export declare function MyDayPage({ face }: {
    face: MyDayFace;
}): ReactNode;
export declare function MyDayConfiguration({ face }: {
    face: MyDayFace;
}): ReactNode;
