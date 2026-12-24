import type { Context } from '@deepseek-ai/cordis';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import type { TypertContribution } from '@deepseek-ai/dsh-typert-registry/types';
import type { ExistingConfigSource, GoogleOAuthImport, MyDaySettingsInput, MyDaySnapshot } from './types.ts';
import type { MyDayController } from './controller.ts';
export declare const MY_DAY_TYPERT: TypertContribution;
declare module '@deepseek-ai/cordis' {
    interface Context {
        morrowMyDay: MyDayRemoteService;
    }
}
export declare class MyDayRemoteService extends TypertRemoteService {
    private readonly controller;
    constructor(ctx: Context, controller: MyDayController);
    watch(signal: AbortSignal): AsyncIterable<MyDaySnapshot>;
    saveSettings(input: MyDaySettingsInput): Promise<MyDaySnapshot>;
    importGoogle(input: GoogleOAuthImport): Promise<MyDaySnapshot>;
    importExisting(source: ExistingConfigSource): Promise<MyDaySnapshot>;
    connectMicrosoft(): Promise<MyDaySnapshot>;
    connectGoogle(): Promise<MyDaySnapshot>;
    disconnectMicrosoft(accountId: string): Promise<MyDaySnapshot>;
    disconnectGoogle(accountId: string): Promise<MyDaySnapshot>;
    scan(): Promise<MyDaySnapshot>;
    refreshAccounts(): Promise<MyDaySnapshot>;
}
