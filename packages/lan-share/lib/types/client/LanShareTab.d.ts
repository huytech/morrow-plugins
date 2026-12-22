import { type ReactNode } from 'react';
import type { InjectFace, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { LanShareSnapshot } from '../types.ts';
import type { LanShareLocaleKey } from './locales.ts';
export interface LanShareFace {
    model: {
        subscribe(listener: () => void): () => void;
        getSnapshot(): LanShareSnapshot;
    };
    start: () => Promise<void>;
    stop: () => Promise<void>;
    regenerate: () => Promise<void>;
    setText: (text: string) => Promise<void>;
    uploadFiles: (files: readonly File[], progress: (current: number, total: number) => void) => Promise<void>;
    t: (key: LanShareLocaleKey) => string;
}
type Props = PropsRuntime<'main'> & InjectFace<LanShareFace>;
export declare function LanShareTab(props: Props): ReactNode;
export {};
