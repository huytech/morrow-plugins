export interface OAuthClientFields {
    oauthFileName: string;
    projectId: string;
    clientId: string;
    clientSecret: string;
    authUri: string;
    tokenUri: string;
}
export declare function exportableSettings(value: Record<string, unknown>): Record<string, unknown>;
export declare function parseOAuthClientJson(value: unknown, fileName?: string): OAuthClientFields;
