import type { Action, Area, ChatHost, ChatView, Choice, EventSource, Line, Result, Speaker } from './api.js';
type Group = {
    views: Map<string, Conversation>;
    active?: Conversation;
};
export declare function createChatView(host: ChatHost, id: string): Conversation;
export declare function viewCapability(host: ChatHost): {
    id: string;
    available: boolean;
};
export declare function disposeViews(host: ChatHost): void;
export declare class Conversation implements ChatView {
    private host;
    readonly id: string;
    private group;
    private readonly model;
    private readonly interaction;
    private readonly listeners;
    private readonly bindings;
    private surface;
    private area;
    private title;
    private background;
    private input;
    private disposed;
    lastNotificationError: string;
    revision: number;
    constructor(host: ChatHost, id: string, group: Group);
    private render;
    private update;
    configure(options: {
        title?: string;
        background?: string;
    }): Result<void>;
    setSpeaker(speaker: Speaker): Result<void>;
    getSpeaker(id: string): {
        id: string;
        name: string;
        side: "left" | "right";
        portrait?: string;
        color?: string;
    } | undefined;
    show(area: Area): Result<void>;
    hide(): void;
    append(line: Line): Result<void>;
    say(line: Omit<Line, 'id'>): Result<void>;
    divider(text: string): Result<void>;
    typing(id: string, active: boolean): Result<void>;
    waitForContinue(signal: AbortSignal): Promise<{
        ok: false;
        code: string;
    } | {
        ok: true;
        value: undefined;
    }>;
    choose(items: readonly Choice[], signal: AbortSignal): Promise<Result<string>>;
    setInput(enabled: boolean, placeholder?: string): void;
    onInput(fn: (text: string) => void): () => void;
    bindViewEvent(kind: Action, event: unknown, port?: EventSource | undefined): {
        ok: false;
        code: string;
    } | {
        ok: true;
        value: () => void;
    };
    private notify;
    history(): import("./api.js").Entry[];
    clear(): void;
    reset(): void;
    dispose(): void;
}
export {};
