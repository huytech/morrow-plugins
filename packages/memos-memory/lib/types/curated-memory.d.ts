import type { ProfileItem } from "./profile-store.js";
declare const SECTION_NAMES: readonly ["Facts", "Preferences", "Commitments"];
type MemorySection = typeof SECTION_NAMES[number];
declare function sectionFor(category: string): MemorySection;
declare function replaceManagedBlock(document: string, section: MemorySection, lines: readonly string[]): string;
declare function boundedMemoryPrompt(document: string, maxChars: number): string;
/** Human-readable, bounded prompt surfaces backed by the existing profile learner. */
export declare class CuratedMemoryFiles {
    readonly soulPath: string;
    readonly memoryPath: string;
    private soulCache;
    private memoryCache;
    static open(root: string): Promise<CuratedMemoryFiles>;
    private soulStamp;
    private memoryStamp;
    private constructor();
    soulPrompt(maxChars?: number): string;
    memoryPrompt(maxChars?: number): string;
    syncProfile(items: readonly ProfileItem[]): Promise<void>;
    private cached;
    private refresh;
    private fileStamp;
}
export declare const curatedMemoryTesting: {
    boundedMemoryPrompt: typeof boundedMemoryPrompt;
    sectionFor: typeof sectionFor;
    replaceManagedBlock: typeof replaceManagedBlock;
};
export {};
