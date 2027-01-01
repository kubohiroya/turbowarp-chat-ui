import { failure as fail, success as ok } from '@kubohiroya/turbowarp-runtime-adapter/extension';
import type { ChatHost, Entry, Line, Result, Speaker } from './api.js';
export { fail, ok };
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
