import { extensionConfig } from './config.js';
import definitions from './block-definitions.json' with { type: 'json' };
import { fail, ok, valid } from './model.js';
import { domHost } from './renderer.js';
import { createChatView } from './view.js';
const eventsKey = Symbol.for('@kubohiroya/turbowarp-events/events/v1');
const symbolsKey = Symbol.for('@kubohiroya/turbowarp-named-values/symbols/v1');
// VM.clear() disposes targets but reuses registered extensions for the next project.
const lifecycle = ['PROJECT_STOP_ALL', 'PROJECT_START', 'PROJECT_LOADED', 'RUNTIME_DISPOSED'];
const text = (value) => String(value ?? '');
export class ChatUIExtension {
    constructor(scratch, api, host) {
        this.scratch = scratch;
        this.api = api;
        this.views = new Map();
        this.inputs = new WeakMap();
        this.selectedByThread = new WeakMap();
        this.callbacks = [];
        this.errors = new WeakMap();
        this.waiting = new Map();
        this.versions = new WeakMap();
        this.nextId = 0;
        this.prune = () => {
            const threads = this.scratch.vm?.runtime.threads;
            if (!threads || !this.waiting.size)
                return;
            for (const [thread, controller] of this.waiting) {
                if (!threads.includes(thread))
                    controller.abort();
            }
        };
        this.reset = () => {
            for (const controller of this.waiting.values())
                controller.abort();
            this.waiting.clear();
            this.callbacks.splice(0).forEach(off => off());
            for (const view of this.views.values()) {
                if (view !== this.api)
                    view.dispose();
                else if (view.reset)
                    view.reset();
                else {
                    view.hide();
                    view.clear();
                    view.setInput(false);
                }
            }
            this.views.clear();
            this.inputs = new WeakMap();
            this.selectedByThread = new WeakMap();
            this.errors = new WeakMap();
        };
        this.dispose = () => {
            this.reset();
            const vm = this.scratch.vm?.runtime;
            const off = vm?.off ?? vm?.removeListener;
            for (const name of lifecycle)
                off?.call(vm, name, this.reset);
            off?.call(vm, 'AFTER_EXECUTE', this.prune);
        };
        const vm = scratch.vm?.runtime;
        const display = scratch.renderer ?? vm?.renderer;
        const resolveAsset = (id) => {
            for (const target of vm?.targets ?? []) {
                const costume = target.getCostumes?.().find(c => c.assetId === id);
                if (costume?.asset?.encodeDataURI)
                    return costume.asset.encodeDataURI();
            }
        };
        this.host = host ?? (display?.addOverlay ? domHost(display, this.japanese, {}, resolveAsset) : {});
        for (const name of lifecycle)
            vm?.on?.(name, this.reset);
        vm?.on?.('AFTER_EXECUTE', this.prune);
    }
    get japanese() { return this.scratch.translate.language?.split('-')[0] === 'ja'; }
    opcode(local) {
        return this.scratch.extensions.projectOpcode?.(local) ?? extensionConfig.id + '_' + local;
    }
    symbols() {
        const runtime = this.scratch.vm?.runtime;
        const symbols = runtime && Reflect.get(runtime, symbolsKey);
        if (symbols?.registerMenu && this.provider !== symbols) {
            this.provider = symbols;
            symbols.registerMenu({ opcode: this.opcode('menu_events'), field: 'events', use: 'event' });
        }
        return symbols;
    }
    // Resolve script values only. Menu syntax such as "id:name" is also a valid external ID.
    id(raw) {
        const object = typeof raw === 'object' && raw !== null;
        if (object || (typeof raw === 'string' && raw.startsWith('{'))) {
            const symbols = this.symbols();
            const found = symbols?.resolve?.(raw);
            if (symbols && found) {
                const value = symbols.valueOf(found.id);
                if (object || raw === value)
                    return found.kind === 'symbol' && found.use === 'general' ? value : '';
            }
            // Retain object references from hosts without a symbol provider.
            if (object) {
                const key = Reflect.get(raw, '$symbol');
                return valid(key) ? '@symbol:' + key : '';
            }
        }
        const value = text(raw);
        return value.startsWith('@') ? '@' + value : value;
    }
    eventMenu() {
        const symbols = this.symbols();
        const vm = this.scratch.vm;
        const target = vm?.editingTarget ?? vm?.runtime.getEditingTarget?.();
        const items = target && symbols?.menuItems?.(target.id, 'event');
        return items?.length ? items : [{ text: this.japanese ? 'イベントなし' : '(no events)', value: '' }];
    }
    getInfo() {
        this.symbols();
        const labels = {
            full: '全体', top: '上半分', bottom: '下半分', left: '左', right: '右', on: '表示', off: '非表示',
            input: '入力', choice: '選択', continue: '次へ', index: '番号', label: '項目', id: 'ID', text: '本文',
            speakerId: '話者ID', name: '話者名', asset: '素材', alt: '代替文', caption: '説明'
        };
        return {
            id: extensionConfig.id,
            name: this.japanese ? '会話画面' : this.scratch.translate(definitions.extensionName),
            docsURI: extensionConfig.docsURI, blockIconURI: extensionConfig.blockIconURI,
            menus: Object.fromEntries(Object.entries(definitions.menus).map(([name, menu]) => [name, { ...menu, items: this.japanese && Array.isArray(menu.items)
                        ? menu.items.map(value => ({ value, text: labels[value] ?? value })) : menu.items }])),
            blocks: definitions.blocks.map(block => ({
                opcode: block.opcode,
                ...(block.blockType === 'EVENT' ? { isEdgeActivated: false } : {}),
                blockType: this.scratch.BlockType[block.blockType] ?? 'event',
                text: this.japanese ? block.ja : this.scratch.translate(block.text),
                arguments: Object.fromEntries(Object.entries(block.arguments).map(([name, arg]) => [name, { ...arg, type: this.scratch.ArgumentType[arg.type] }]))
            }))
        };
    }
    hasProvider() { return !!this.api || !!this.host.mount; }
    result(thread, result) {
        if (result.ok)
            this.errors.delete(thread);
        else
            this.errors.set(thread, result.code);
    }
    lastError(_, u) { return this.errors.get(u.thread) ?? ''; }
    view(a, u) {
        const view = this.views.get(this.id(a.VIEW));
        this.result(u.thread, view ? ok(view) : fail('UNKNOWN_VIEW'));
        return view;
    }
    apply(a, u, fn) {
        const view = this.view(a, u);
        if (view)
            this.result(u.thread, fn(view) ?? ok(undefined));
    }
    input(view, text) {
        const runtime = this.scratch.vm?.runtime;
        if (!runtime)
            return;
        const opcode = this.opcode('whenInput');
        const attach = (thread) => {
            this.inputs.set(thread, { view, text });
            const error = this.views.get(view)?.lastNotificationError;
            if (error)
                this.errors.set(thread, error);
        };
        const engine = runtime.getThreadExecutionPort?.();
        if (engine && runtime.targets) {
            for (const target of runtime.targets) {
                for (const block of target.blocks?.getScripts() ?? []) {
                    if (target.blocks?.getBlock(block)?.opcode === opcode)
                        attach(engine.startScript(block, target));
                }
            }
        }
        else
            runtime.startHats?.(opcode)?.forEach(attach);
    }
    createView(a, { thread }) {
        const key = this.id(a.VIEW);
        if (!valid(key))
            return this.result(thread, fail('INVALID_VIEW'));
        if (!this.views.has(key)) {
            if (this.api && this.views.size)
                return this.result(thread, fail('UNAVAILABLE'));
            const view = this.api ?? createChatView(this.host, key);
            this.views.set(key, view);
            this.callbacks.push(view.onInput(value => this.input(key, value)));
        }
        this.result(thread, ok(undefined));
    }
    showView(a, u) { this.apply(a, u, v => v.show(a.AREA)); }
    hideView(a, u) { this.apply(a, u, v => this.invalidate(v, false)); }
    clear(a, u) { this.apply(a, u, v => this.invalidate(v, true)); }
    revision(view) {
        return view.revision ?? this.versions.get(view) ?? 0;
    }
    invalidate(view, clear) {
        this.versions.set(view, this.revision(view) + 1);
        if (clear)
            view.clear();
        else
            view.hide();
    }
    setTitle(a, u) { this.apply(a, u, v => v.configure({ title: text(a.TEXT) })); }
    setBackground(a, u) { this.apply(a, u, v => v.configure({ background: text(a.COLOR) })); }
    setSpeaker(a, u) {
        this.apply(a, u, v => v.setSpeaker({ id: this.id(a.SPEAKER), name: text(a.NAME), side: a.SIDE }));
    }
    style(a, u, values) {
        this.apply(a, u, v => {
            const speaker = v.getSpeaker?.(this.id(a.SPEAKER));
            return speaker ? v.setSpeaker({ ...speaker, ...values }) : fail('UNKNOWN_SPEAKER');
        });
    }
    setPortrait(a, u) { this.style(a, u, { portrait: text(a.ASSET) }); }
    setColor(a, u) { this.style(a, u, { color: text(a.COLOR) }); }
    post(v, a, figure = false) {
        const line = { speakerId: this.id(a.SPEAKER), text: text(a.TEXT),
            ...(figure && { figure: { asset: text(a.ASSET), alt: text(a.ALT) } }) };
        return v.say?.(line) ?? v.append({ ...line, id: 'auto-' + ++this.nextId });
    }
    say(a, u) { this.apply(a, u, v => this.post(v, a)); }
    postFigure(a, u) { this.apply(a, u, v => this.post(v, a, true)); }
    appendById(a, u) {
        this.apply(a, u, v => v.append({ id: this.id(a.ID), speakerId: this.id(a.SPEAKER), text: text(a.TEXT) }));
    }
    divider(a, u) { this.apply(a, u, v => v.divider(text(a.TEXT))); }
    typing(a, u) { this.apply(a, u, v => v.typing(this.id(a.SPEAKER), a.STATE === 'on')); }
    setInput(a, u) { this.apply(a, u, v => v.setInput(a.STATE === 'on', text(a.TEXT))); }
    inputText(_, u) { return this.inputs.get(u.thread)?.text ?? ''; }
    inputView(_, u) { return this.inputs.get(u.thread)?.view ?? ''; }
    history(a, u) {
        const view = this.view(a, u);
        return view ? JSON.stringify({ version: 1, entries: view.history() }) : '';
    }
    lines(a, u) {
        return this.view(a, u)?.history().flatMap(entry => entry.kind === 'line' ? [entry] : []);
    }
    count(a, u) { return this.lines(a, u)?.length ?? ''; }
    lineField(a, u) {
        const lines = this.lines(a, u);
        if (!lines)
            return '';
        const entry = lines[Number(a.INDEX) - 1];
        if (!entry) {
            this.errors.set(u.thread, 'OUT_OF_RANGE');
            return '';
        }
        const { line, speaker } = entry;
        const fields = new Map(Object.entries({ text: line.text, speakerId: speaker.id, name: speaker.name,
            id: line.id, asset: line.figure?.asset, alt: line.figure?.alt, caption: line.figure?.caption }));
        if (!fields.has(text(a.FIELD)))
            this.errors.set(u.thread, 'INVALID_FIELD');
        return fields.get(text(a.FIELD)) ?? '';
    }
    bindViewEvent(a, u) {
        this.apply(a, u, v => {
            const runtime = this.scratch.vm?.runtime;
            const port = runtime && Reflect.get(runtime, eventsKey)?.forTarget?.(u.target);
            const kind = a.KIND;
            const result = port && !this.api ? v.bindViewEvent(kind, a.EVENT, port) : v.bindViewEvent(kind, a.EVENT);
            if (result.ok && this.api)
                this.callbacks.push(result.value);
            return result;
        });
    }
    sayAndWait(a, u) { return this.wait(a, u, false); }
    choose(a, u) { return this.wait(a, u, true); }
    async wait(a, u, choose) {
        const { thread } = u;
        const view = this.view(a, u);
        this.selectedByThread.delete(thread);
        if (!view)
            return;
        if (this.waiting.has(thread))
            return this.result(thread, fail('BUSY'));
        const items = [a.FIRST, a.SECOND].map((value, i) => ({ id: String(i + 1), label: text(value) }));
        const version = this.revision(view);
        const controller = new AbortController();
        this.waiting.set(thread, controller);
        try {
            if (!choose) {
                const line = this.post(view, a);
                if (!line.ok)
                    return this.result(thread, line);
            }
            const result = choose ? await view.choose(items, controller.signal) : await view.waitForContinue(controller.signal);
            if (this.waiting.get(thread) !== controller)
                return;
            if (this.revision(view) !== version)
                return this.result(thread, fail('CANCELLED'));
            this.result(thread, result);
            if (result.ok && choose) {
                const index = items.findIndex(item => item.id === result.value);
                const item = items[index];
                if (item)
                    this.selectedByThread.set(thread, { ...item, index: index + 1, view, version });
            }
            const error = view.lastNotificationError;
            if (result.ok && error)
                this.errors.set(thread, error);
        }
        finally {
            if (this.waiting.get(thread) === controller)
                this.waiting.delete(thread);
        }
    }
    selected(a, u) {
        const choice = this.selectedByThread.get(u.thread);
        if (!choice || this.revision(choice.view) !== choice.version)
            return '';
        return a.PART === 'index' ? choice.index : a.PART === 'id' ? choice.id : choice.label;
    }
}
