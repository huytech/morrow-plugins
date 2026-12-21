import type { ResolvedConfig } from '../config.ts';
type JsonValue = null | boolean | number | string | JsonValue[] | {
    [key: string]: JsonValue;
};
export declare const output: {
    schema: {
        type: "json";
    };
    render: (_args: unknown, value: unknown) => {
        type: "text";
        text: string;
    }[];
};
export declare const action: <const T extends readonly string[]>(values: T) => {
    type: "string";
    required: true;
    enum: T;
    description: string;
};
export declare const string: (description: string) => {
    type: "string";
    description: string;
};
export declare const body: {
    type: "object";
    additionalProperties: boolean;
    description: string;
};
export declare const json: (value: unknown) => JsonValue;
export declare function ensureDomain(enabled: boolean, name: string): void;
export declare function ensureWrite(config: ResolvedConfig): void;
export declare function strings(value: unknown): string[];
export declare function base64Url(value: string): string;
export {};
