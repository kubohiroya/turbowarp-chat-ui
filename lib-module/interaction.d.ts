import type { Choice, Result } from './api.js';
export declare class Interaction {
    private pending?;
    get choices(): Choice[] | undefined;
    wait(items: readonly Choice[], signal: AbortSignal, render: () => void): Promise<Result<string>>;
    advance(id?: string): boolean;
    cancel(): void;
}
