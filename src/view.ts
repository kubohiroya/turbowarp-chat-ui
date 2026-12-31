import type {Action, Area, ChatHost, ChatView, Choice, EventSource, Line, Result, Speaker, Surface} from './api.js';
import {Interaction} from './interaction.js';
import {color, fail, Model, ok, valid} from './model.js';

type Group = {views: Map<string, Conversation>; active?: Conversation};
const groups = new WeakMap<ChatHost, Group>();

export function createChatView(host: ChatHost, id: string): Conversation {
  if (!valid(id)) throw new TypeError('INVALID_VIEW');
  const group: Group = groups.get(host) ?? {views: new Map()};
  groups.set(host, group);
  const view = group.views.get(id) ?? new Conversation(host, id, group);
  group.views.set(id, view);
  return view;
}

export function viewCapability(host: ChatHost) {
  return {id:'chat.view', available:typeof host.mount === 'function'};
}

export function disposeViews(host: ChatHost) {
  for (const view of groups.get(host)?.views.values() ?? []) view.dispose();
}

export class Conversation implements ChatView {
  private readonly model: Model;
  private readonly interaction = new Interaction();
  private readonly listeners = new Set<(text: string) => void>();
  private readonly bindings = new Map<Action, {source: object; port: EventSource; off: () => void}>();
  private surface: Surface | undefined;
  private area: Area = 'full';
  private title = '';
  private background = '#f5f3f9';
  private input: string | undefined;
  private disposed = false;
  lastNotificationError = '';
  revision = 0;

  constructor(private host: ChatHost, readonly id: string, private group: Group) {
    this.model = new Model(host);
  }

  private render = () => {
    if (!this.surface) return;
    this.surface.render({
      area: this.area, title: this.title, background: this.background,
      entries: this.history(), input: this.input, choices: structuredClone(this.interaction.choices),
      typing: Array.from(this.model.typing, id => this.model.speakers.get(id)!.name)
    });
  };
  private update(result: Result<void>) {
    if (result.ok) this.render();
    return result;
  }
  configure(options: {title?: string; background?: string}) {
    if (this.disposed) return fail('CANCELLED');
    if (options.background !== undefined && !color(options.background)) return fail('INVALID_COLOR');
    if (options.title !== undefined && typeof options.title !== 'string') return fail('INVALID_TITLE');
    this.title = options.title ?? this.title;
    this.background = options.background ?? this.background;
    return this.update(ok(undefined));
  }
  setSpeaker(speaker: Speaker) {
    return this.disposed ? fail('CANCELLED') : this.update(this.model.speaker(speaker));
  }
  getSpeaker(id: string) {
    const speaker = this.model.speakers.get(id);
    return speaker && {...speaker};
  }
  show(area: Area) {
    if (this.disposed) return fail('CANCELLED');
    if (!['full','top','bottom'].includes(area)) return fail('INVALID_AREA');
    if (!this.surface) {
      const surface = this.host.mount?.({
        submit: text => {
          if (this.surface !== surface || this.input === undefined || !valid(text)) return;
          this.notify('input', {text});
          for (const fn of [...this.listeners]) fn(text);
        },
        advance: id => {
          if (this.surface !== surface || !this.interaction.advance(id)) return;
          this.notify(id === undefined ? 'continue' : 'choice', id === undefined ? {} : {choiceId: id});
        }
      });
      if (!surface) return fail('UNAVAILABLE');
      this.group.active?.hide();
      this.group.active = this;
      this.surface = surface;
    }
    this.area = area;
    return this.update(ok(undefined));
  }
  hide() {
    this.revision++;
    if (this.group.active === this) delete this.group.active;
    this.surface?.dispose();
    this.surface = undefined;
    this.interaction.cancel();
  }
  append(line: Line) {
    return this.disposed ? fail('CANCELLED') : this.update(this.model.append(line));
  }
  say(line: Omit<Line, 'id'>) {
    return this.append({...line, id: this.model.allocateId()});
  }
  divider(text: string) {
    if (this.disposed) return fail('CANCELLED');
    if (typeof text !== 'string') return fail('INVALID_LINE');
    this.model.push({kind: 'divider', text});
    return this.update(ok(undefined));
  }
  typing(id: string, active: boolean) {
    if (this.disposed) return fail('CANCELLED');
    if (!this.model.speakers.has(id)) return fail('UNKNOWN_SPEAKER');
    if (active) this.model.typing.add(id);
    else this.model.typing.delete(id);
    return this.update(ok(undefined));
  }
  async waitForContinue(signal: AbortSignal) {
    if (!this.surface) return fail('HIDDEN');
    const result = await this.interaction.wait([], signal, this.render);
    return result.ok ? ok(undefined) : result;
  }
  async choose(items: readonly Choice[], signal: AbortSignal) {
    if (!this.surface) return fail('HIDDEN');
    if (!items?.length) return fail('INVALID_CHOICE');
    return this.interaction.wait(items, signal, this.render);
  }
  setInput(enabled: boolean, placeholder = '') {
    this.input = enabled ? placeholder : undefined;
    this.render();
  }
  onInput(fn: (text: string) => void) {
    if (!this.disposed) this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }
  bindViewEvent(kind: Action, event: unknown, port = this.host.events?.()) {
    if (this.disposed || !port) return fail('UNAVAILABLE');
    if (!['input','choice','continue'].includes(kind)) return fail('INVALID_ACTION');
    const source = {};
    const result = port.bind(source, event);
    if (!result.ok) return result;
    this.bindings.get(kind)?.off();
    const off = () => {
      if (this.bindings.get(kind)?.source !== source) return;
      this.bindings.delete(kind);
      result.value();
    };
    this.bindings.set(kind, {source, port, off});
    return ok(off);
  }
  private notify(kind: Action, extra: Record<string, string>) {
    this.lastNotificationError = '';
    const bound = this.bindings.get(kind);
    if (!bound) return;
    const {full, unavailable} = bound.port.tryEmit(bound.source, {viewId: this.id, ...extra});
    this.lastNotificationError = full ? 'FULL' : unavailable ? 'UNAVAILABLE' : '';
    if (this.lastNotificationError) this.host.report?.(this.lastNotificationError);
  }
  history() { return structuredClone(this.model.entries); }
  clear() {
    this.revision++;
    this.model.clear();
    this.interaction.cancel();
    this.render();
  }
  reset() {
    this.hide();
    this.clear();
    this.model.speakers.clear();
    this.input = undefined;
    this.title = '';
    this.background = '#f5f3f9';
    this.lastNotificationError = '';
    for (const binding of this.bindings.values()) binding.off();
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.reset();
    this.listeners.clear();
    this.group.views.delete(this.id);
  }
}
