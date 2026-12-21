import type { ProactiveStore } from './store.ts';
export declare function proactiveContext(store: Pick<ProactiveStore, 'list'>): string;
export declare const proactiveContextTesting: {
    MAX_CONTEXT_ITEMS: number;
    MAX_CONTEXT_CHARS: number;
};
