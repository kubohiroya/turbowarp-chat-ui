import type { ChatHost, Entry, Line, Result, Speaker } from './api.js';
export declare const ok: <T>(value: T) => {
    ok: true;
    value: T;
};
export declare const fail: (code: string) => {
    ok: false;
    code: string;
};
export declare const valid: (text: unknown) => text is string;
export declare const color: (value: string) => boolean;
export declare function image(host: ChatHost, id: string): string | undefined;
export declare class Model {
    private host;
    readonly speakers: Map<string, Speaker>;
    readonly typing: Set<string>;
    readonly entries: Entry[];
    private readonly ids;
    private next;
    constructor(host: ChatHost);
    allocateId(): string;
    speaker(s: Speaker): Result<void>;
    append(raw: Line): Result<void>;
    push(entry: Entry): void;
    clear(): void;
}
