import { type RemoteResult } from '@deepseek-ai/dsh-typert-protocol';
import type { ExistingConfigSource, GoogleOAuthImport, MyDaySettingsInput, MyDaySnapshot } from '../types.ts';
export declare const myDayRemote: import("@deepseek-ai/dsh-typert-protocol").TypertRemoteInfo<Readonly<Record<string, import("@deepseek-ai/dsh-typert-protocol").TypertRemoteMethod<object, unknown, "unary", never, unknown> | import("@deepseek-ai/dsh-typert-protocol").TypertRemoteMethod<object, unknown, "stream", unknown, unknown>>>>;
export interface MyDayRemoteNamespace {
    watch(signal: AbortSignal): AsyncIterable<MyDaySnapshot>;
    saveSettings(input: MyDaySettingsInput): Promise<RemoteResult<MyDaySnapshot>>;
    importGoogle(input: GoogleOAuthImport): Promise<RemoteResult<MyDaySnapshot>>;
    importExisting(source: ExistingConfigSource): Promise<RemoteResult<MyDaySnapshot>>;
    connectMicrosoft(): Promise<RemoteResult<MyDaySnapshot>>;
    connectGoogle(): Promise<RemoteResult<MyDaySnapshot>>;
    disconnectMicrosoft(accountId: string): Promise<RemoteResult<MyDaySnapshot>>;
    disconnectGoogle(accountId: string): Promise<RemoteResult<MyDaySnapshot>>;
    scan(): Promise<RemoteResult<MyDaySnapshot>>;
    refreshAccounts(): Promise<RemoteResult<MyDaySnapshot>>;
}
declare module '@deepseek-ai/dsh-typert-protocol' {
    interface TypertRemoteMap {
        'morrowMyDay/watch': MyDayRemoteNamespace['watch'];
        'morrowMyDay/saveSettings': MyDayRemoteNamespace['saveSettings'];
        'morrowMyDay/importGoogle': MyDayRemoteNamespace['importGoogle'];
        'morrowMyDay/connectMicrosoft': MyDayRemoteNamespace['connectMicrosoft'];
        'morrowMyDay/importExisting': MyDayRemoteNamespace['importExisting'];
        'morrowMyDay/connectGoogle': MyDayRemoteNamespace['connectGoogle'];
        'morrowMyDay/disconnectMicrosoft': MyDayRemoteNamespace['disconnectMicrosoft'];
        'morrowMyDay/disconnectGoogle': MyDayRemoteNamespace['disconnectGoogle'];
        'morrowMyDay/scan': MyDayRemoteNamespace['scan'];
        'morrowMyDay/refreshAccounts': MyDayRemoteNamespace['refreshAccounts'];
    }
    interface TypertRemoteNamespaceMap {
        morrowMyDay: MyDayRemoteNamespace;
    }
}
export default myDayRemote;
