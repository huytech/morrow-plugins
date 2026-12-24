import type { MyDaySnapshot } from './types.ts';
export type MyDayCursors = Record<string, string>;
export declare class MyDayStore {
    private readonly db;
    constructor(path?: string);
    load(): MyDaySnapshot | undefined;
    loadCursors(): MyDayCursors;
    saveCursors(cursors: MyDayCursors): void;
    loadAnalysisVersion(): number;
    saveAnalysisVersion(version: number): void;
    save(snapshot: MyDaySnapshot): void;
    close(): void;
}
