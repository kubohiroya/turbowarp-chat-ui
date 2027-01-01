import {describeExtension, isJapanese, listen, projectBoundaries, projectOpcode, startHats} from '@kubohiroya/turbowarp-runtime-adapter/extension';
import {eventMenu, eventMenus, resolveSymbol, symbolsOf} from '@kubohiroya/turbowarp-runtime-adapter/ports';
import {extensionConfig} from './config.js';
import definitions from './block-definitions.json' with {type: 'json'};
import type {ScratchApi, Target, TurboWarpExtension} from './runtime-api.js';
import type {Action, Area, ChatHost, ChatView, EventSource, Result, Speaker} from './api.js';
import {fail, ok, valid} from './model.js';
import {domHost} from './renderer.js';
import {createChatView, type Conversation} from './view.js';

type Utility = {thread: object; target: Target};
type Args = Record<string, unknown>;
type Selection = {version: number;index: number; label: string; id: string; view: ChatView};
const eventsKey = Symbol.for('@kubohiroya/turbowarp-events/events/v1');
const text = (value: unknown) => String(value ?? '');

export class ChatUIExtension implements TurboWarpExtension {
  private host: ChatHost;
  private views = new Map<string, ChatView>();
  private inputs = new WeakMap<object, {view: string; text: string}>();
  private selectedByThread = new WeakMap<object, Selection>();
  private callbacks: (() => void)[] = [];
  private errors = new WeakMap<object, string>();
  private waiting = new Map<object, AbortController>();
  private versions = new WeakMap<ChatView, number>();
  private nextId = 0;
  private readonly menus: ReturnType<typeof eventMenus>;
  private stop: () => void = () => undefined;

  constructor(private readonly scratch: ScratchApi, readonly api?: ChatView, host?: ChatHost) {
    this.menus = eventMenus([{opcode: this.opcode('menu_events'), field: 'events'}]);
    const vm = scratch.vm?.runtime;
    const display = scratch.renderer ?? vm?.renderer;
    const resolveAsset = (id: string) => {
      for (const target of vm?.targets ?? []) {
        const costume = target.getCostumes?.().find(c => c.assetId === id);
        if (costume?.asset?.encodeDataURI) return costume.asset.encodeDataURI();
      }
    };
    this.host = host ?? (display?.addOverlay ? domHost(display, this.japanese, {}, resolveAsset) : {});
    this.stop = listen(vm, {...projectBoundaries(this.reset), AFTER_EXECUTE: this.prune});
  }

  private prune = () => {
    const threads = this.scratch.vm?.runtime.threads;
    if (!threads || !this.waiting.size) return;
    for (const [thread, controller] of this.waiting) {
      if (!threads.includes(thread)) controller.abort();
    }
  };
  private reset = () => {
    for (const controller of this.waiting.values()) controller.abort();
    this.waiting.clear();
    this.callbacks.splice(0).forEach(off => off());
    for (const view of this.views.values()) {
      if (view !== this.api) view.dispose();
      else if (view.reset) view.reset();
      else { view.hide(); view.clear(); view.setInput(false); }
    }
    this.views.clear();
    this.inputs = new WeakMap();
    this.selectedByThread = new WeakMap();
    this.errors = new WeakMap();
  };
  dispose = () => {
    this.reset();
    this.stop();
  };

  private get japanese() { return isJapanese(this.scratch); }
  private opcode(local: string) {
    return projectOpcode(this.scratch, extensionConfig.id, local);
  }
  /** What a script gives as an ID. Menu syntax such as "id:name" is also a valid external ID, so it stays as it is. */
  private id(raw: unknown, {target}: Utility): string {
    const object = typeof raw === 'object' && raw !== null;
    if (object || (typeof raw === 'string' && raw.startsWith('{'))) {
      const runtime = this.scratch.vm?.runtime;
      const found = resolveSymbol(runtime, raw, {callerTargetId: target?.id ?? '', use: 'general'});
      if (found.ok) return symbolsOf(runtime)?.valueOf(found.value.id) ?? '';
      // Text that only looks like a symbol is an ID of its own. A symbol that the script may not use is none.
      if (!['UNAVAILABLE', 'INVALID_SYMBOL', 'NOT_FOUND'].includes(found.code)) return '';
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
    this.menus(this.scratch.vm?.runtime);
    return eventMenu(this.scratch);
  }
  getInfo() {
    this.menus(this.scratch.vm?.runtime);
    const labels: Record<string, string> = {
      full:'全体', top:'上半分', bottom:'下半分', left:'左', right:'右', on:'表示', off:'非表示',
      input:'入力', choice:'選択', continue:'次へ', index:'番号', label:'項目', id:'ID', text:'本文',
      speakerId:'話者ID', name:'話者名', asset:'素材', alt:'代替文', caption:'説明'
    };
    return {
      ...describeExtension(this.scratch, extensionConfig, definitions, '会話画面'),
      menus: Object.fromEntries(Object.entries(definitions.menus).map(([name, menu]) =>
        [name, {...menu, items: this.japanese && Array.isArray(menu.items)
          ? menu.items.map(value => ({value, text:labels[value] ?? value})) : menu.items}]))
    };
  }

  hasProvider() { return !!this.api || !!this.host.mount; }
  private result(thread: object, result: Result<unknown>) {
    if (result.ok) this.errors.delete(thread);
    else this.errors.set(thread, result.code);
  }
  lastError(_: Args, u: Utility) { return this.errors.get(u.thread) ?? ''; }
  private view(a: Args, u: Utility) {
    const view = this.views.get(this.id(a.VIEW, u));
    this.result(u.thread, view ? ok(view) : fail('UNKNOWN_VIEW'));
    return view;
  }
  private apply(a: Args, u: Utility, fn: (v: ChatView) => Result<unknown> | void) {
    const view = this.view(a, u);
    if (view) this.result(u.thread, fn(view) ?? ok(undefined));
  }
  private input(view: string, text: string) {
    const runtime = this.scratch.vm?.runtime;
    if (!runtime) return;
    const opcode = this.opcode('whenInput');
    const attach = (thread: object) => {
      this.inputs.set(thread, {view,text});
      const error = (this.views.get(view) as Conversation)?.lastNotificationError;
      if (error) this.errors.set(thread, error);
    };
    startHats(runtime, opcode, undefined, attach);
  }
  createView(a: Args, u: Utility) {
    const {thread} = u;
    const key = this.id(a.VIEW, u);
    if (!valid(key)) return this.result(thread, fail('INVALID_VIEW'));
    if (!this.views.has(key)) {
      if (this.api && this.views.size) return this.result(thread, fail('UNAVAILABLE'));
      const view = this.api ?? createChatView(this.host,key);
      this.views.set(key, view);
      this.callbacks.push(view.onInput(value => this.input(key, value)));
    }
    this.result(thread, ok(undefined));
  }
  showView(a: Args,u: Utility) { this.apply(a,u,v => v.show(a.AREA as Area)); }
  hideView(a: Args,u: Utility) { this.apply(a,u,v => this.invalidate(v, false)); }
  clear(a: Args,u: Utility) { this.apply(a,u,v => this.invalidate(v, true)); }
  private revision(view: ChatView) {
    return (view as Conversation).revision ?? this.versions.get(view) ?? 0;
  }
  private invalidate(view: ChatView, clear: boolean) {
    this.versions.set(view, this.revision(view) + 1);
    if (clear) view.clear();
    else view.hide();
  }
  setTitle(a: Args,u: Utility) { this.apply(a,u,v => v.configure({title:text(a.TEXT)})); }
  setBackground(a: Args,u: Utility) { this.apply(a,u,v => v.configure({background:text(a.COLOR)})); }
  setSpeaker(a: Args,u: Utility) {
    this.apply(a,u,v => v.setSpeaker({id:this.id(a.SPEAKER, u), name:text(a.NAME), side:a.SIDE as Speaker['side']}));
  }
  private style(a: Args,u: Utility, values: Partial<Speaker>) {
    this.apply(a,u,v => {
      const speaker = (v as Conversation).getSpeaker?.(this.id(a.SPEAKER, u));
      return speaker ? v.setSpeaker({...speaker, ...values}) : fail('UNKNOWN_SPEAKER');
    });
  }
  setPortrait(a: Args,u: Utility) { this.style(a,u,{portrait:text(a.ASSET)}); }
  setColor(a: Args,u: Utility) { this.style(a,u,{color:text(a.COLOR)}); }
  private post(v: ChatView,a: Args,u: Utility, figure = false) {
    const line = {speakerId:this.id(a.SPEAKER, u),text:text(a.TEXT),
      ...(figure && {figure:{asset:text(a.ASSET),alt:text(a.ALT)}})};
    return (v as Conversation).say?.(line) ?? v.append({...line,id:'auto-' + ++this.nextId});
  }
  say(a: Args,u: Utility) { this.apply(a,u,v => this.post(v,a,u)); }
  postFigure(a: Args,u: Utility) { this.apply(a,u,v => this.post(v,a,u,true)); }
  appendById(a: Args,u: Utility) {
    this.apply(a,u,v => v.append({id:this.id(a.ID, u),speakerId:this.id(a.SPEAKER, u),text:text(a.TEXT)}));
  }
  divider(a: Args,u: Utility) { this.apply(a,u,v => v.divider(text(a.TEXT))); }
  typing(a: Args,u: Utility) { this.apply(a,u,v => v.typing(this.id(a.SPEAKER, u),a.STATE === 'on')); }
  setInput(a: Args,u: Utility) { this.apply(a,u,v => v.setInput(a.STATE === 'on',text(a.TEXT))); }
  inputText(_: Args,u: Utility) { return this.inputs.get(u.thread)?.text ?? ''; }
  inputView(_: Args,u: Utility) { return this.inputs.get(u.thread)?.view ?? ''; }
  history(a: Args,u: Utility) {
    const view = this.view(a,u);
    return view ? JSON.stringify({version:1,entries:view.history()}) : '';
  }
  private lines(a: Args,u: Utility) {
    return this.view(a,u)?.history().flatMap(entry => entry.kind === 'line' ? [entry] : []);
  }
  count(a: Args,u: Utility) { return this.lines(a,u)?.length ?? ''; }
  lineField(a: Args,u: Utility) {
    const lines = this.lines(a,u);
    if (!lines) return '';
    const entry = lines[Number(a.INDEX) - 1];
    if (!entry) { this.errors.set(u.thread,'OUT_OF_RANGE'); return ''; }
    const {line,speaker} = entry;
    const fields = new Map(Object.entries({text:line.text, speakerId:speaker.id, name:speaker.name,
      id:line.id, asset:line.figure?.asset, alt:line.figure?.alt, caption:line.figure?.caption}));
    if (!fields.has(text(a.FIELD))) this.errors.set(u.thread,'INVALID_FIELD');
    return fields.get(text(a.FIELD)) ?? '';
  }
  bindViewEvent(a: Args,u: Utility) {
    this.apply(a,u,v => {
      const runtime = this.scratch.vm?.runtime;
      const port: EventSource | undefined = runtime && Reflect.get(runtime, eventsKey)?.forTarget?.(u.target);
      const kind = a.KIND as Action;
      const result = port && !this.api ? (v as Conversation).bindViewEvent(kind,a.EVENT,port) : v.bindViewEvent(kind,a.EVENT);
      if (result.ok && this.api) this.callbacks.push(result.value);
      return result;
    });
  }
  sayAndWait(a: Args,u: Utility) { return this.wait(a,u,false); }
  choose(a: Args,u: Utility) { return this.wait(a,u,true); }
  private async wait(a: Args,u: Utility, choose: boolean) {
    const {thread} = u;
    const view = this.view(a,u);
    this.selectedByThread.delete(thread);
    if (!view) return;
    if (this.waiting.has(thread)) return this.result(thread,fail('BUSY'));
    const items = [a.FIRST,a.SECOND].map((value,i) => ({id:String(i+1),label:text(value)}));
    const version = this.revision(view);
    const controller = new AbortController();
    this.waiting.set(thread,controller);
    try {
      if (!choose) {
        const line = this.post(view,a,u);
        if (!line.ok) return this.result(thread,line);
      }
      const result = choose ? await view.choose(items,controller.signal) : await view.waitForContinue(controller.signal);
      if (this.waiting.get(thread) !== controller) return;
      if (this.revision(view) !== version) return this.result(thread,fail('CANCELLED'));
      this.result(thread,result);
      if (result.ok && choose) {
        const index = items.findIndex(item => item.id === result.value);
        const item = items[index];
        if (item) this.selectedByThread.set(thread,{...item,index:index+1,view,version});
      }
      const error = (view as Conversation).lastNotificationError;
      if (result.ok && error) this.errors.set(thread,error);
    } finally {
      if (this.waiting.get(thread) === controller) this.waiting.delete(thread);
    }
  }
  selected(a: Args,u: Utility) {
    const choice = this.selectedByThread.get(u.thread);
    if (!choice || this.revision(choice.view) !== choice.version) return '';
    return a.PART === 'index' ? choice.index : a.PART === 'id' ? choice.id : choice.label;
  }
}
