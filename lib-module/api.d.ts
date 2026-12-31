export type Speaker = {
    id: string;
    name: string;
    side: 'left' | 'right';
    portrait?: string;
    color?: string;
};
export type Run = {
    type: 'text';
    text: string;
    bold?: boolean;
    color?: string;
} | {
    type: 'ruby';
    base: string;
    reading: string;
};
export type Line = {
    id: string;
    speakerId: string;
    text: string;
    runs?: readonly Run[];
    figure?: {
        asset: string;
        alt: string;
        caption?: string;
    };
};
export type Entry = {
    kind: 'line';
    line: Line;
    speaker: Speaker;
} | {
    kind: 'divider';
    text: string;
};
export type Choice = {
    id: string;
    label: string;
};
export type Result<T> = {
    ok: true;
    value: T;
} | {
    ok: false;
    code: string;
};
export interface ChatView<EventSymbol = unknown> {
    configure(options: {
        title?: string;
        background?: string;
    }): Result<void>;
    setSpeaker(speaker: Speaker): Result<void>;
    show(area: 'full' | 'top' | 'bottom'): Result<void>;
    hide(): void;
    append(line: Line): Result<void>;
    divider(text: string): Result<void>;
    typing(speakerId: string, active: boolean): Result<void>;
    waitForContinue(signal: AbortSignal): Promise<Result<void>>;
    choose(items: readonly Choice[], signal: AbortSignal): Promise<Result<string>>;
    setInput(enabled: boolean, placeholder?: string): void;
    bindViewEvent(kind: 'input' | 'choice' | 'continue', event: EventSymbol): Result<() => void>;
    onInput(fn: (text: string) => void): () => void;
    history(): readonly Entry[];
    clear(): void;
    dispose(): void;
}
