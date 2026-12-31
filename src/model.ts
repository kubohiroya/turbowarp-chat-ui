import type {ChatHost, Entry, Line, Result, Run, Speaker} from './api.js';

export const ok = <T>(value: T) => ({ok: true as const, value});
export const fail = (code: string) => ({ok: false as const, code});
export const valid = (text: unknown): text is string => typeof text === 'string' && text.trim() !== '';
export const color = (value: string) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
export function image(host: ChatHost, id: string) {
  if (!valid(id)) return;
  const url = host.resolveAsset?.(id);
  if (url && /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/]+=*$/i.test(url)) return url;
}

function cleanRun(run: Run): Run | undefined {
  if (run?.type === 'ruby' && valid(run.base) && valid(run.reading)) {
    return {type: 'ruby', base: run.base, reading: run.reading};
  }
  if (run?.type !== 'text' || typeof run.text !== 'string' ||
    (run.bold !== undefined && typeof run.bold !== 'boolean') ||
    (run.color !== undefined && !color(run.color))) return;
  return {type: 'text', text: run.text, ...(run.bold && {bold: true}), ...(run.color && {color: run.color})};
}

export class Model {
  readonly speakers = new Map<string, Speaker>();
  readonly typing = new Set<string>();
  readonly entries: Entry[] = [];
  private readonly ids = new Map<string, string>();
  private next = 0;

  constructor(private host: ChatHost) {}
  allocateId() {
    let id: string;
    do { id = 'line-' + ++this.next; } while (this.ids.has(id));
    return id;
  }
  speaker(s: Speaker): Result<void> {
    if (!valid(s?.id) || !valid(s.name) || !['left','right'].includes(s.side)) return fail('INVALID_SPEAKER');
    if (s.color !== undefined && !color(s.color)) return fail('INVALID_COLOR');
    if (s.portrait !== undefined && !image(this.host, s.portrait)) return fail('UNKNOWN_ASSET');
    this.speakers.set(s.id, {id: s.id, name: s.name, side: s.side,
      ...(s.color && {color: s.color}), ...(s.portrait && {portrait: s.portrait})});
    return ok(undefined);
  }
  append(raw: Line): Result<void> {
    if (!valid(raw?.id) || typeof raw.text !== 'string') return fail('INVALID_LINE');
    const speaker = this.speakers.get(raw.speakerId);
    if (!speaker) return fail('UNKNOWN_SPEAKER');
    const line: Line = {id: raw.id, speakerId: raw.speakerId, text: raw.text};
    if (raw.runs !== undefined) {
      if (!Array.isArray(raw.runs)) return fail('INVALID_RUN');
      const runs: Run[] = [];
      for (const rawRun of raw.runs) {
        const run = cleanRun(rawRun);
        if (!run) return fail('INVALID_RUN');
        runs.push(run);
      }
      line.runs = runs;
    }
    const f = raw.figure;
    if (f !== undefined) {
      if (!valid(f?.alt) || (f.caption !== undefined && typeof f.caption !== 'string')) return fail('INVALID_FIGURE');
      if (!image(this.host, f.asset)) return fail('UNKNOWN_ASSET');
      line.figure = {asset: f.asset, alt: f.alt, ...(f.caption && {caption: f.caption})};
    }
    const key = JSON.stringify(line);
    const old = this.ids.get(line.id);
    if (old !== undefined) return old === key ? ok(undefined) : fail('ID_CONFLICT');
    this.ids.set(line.id, key);
    this.push({kind: 'line', line, speaker: {...speaker}});
    this.typing.delete(line.speakerId);
    return ok(undefined);
  }
  push(entry: Entry) {
    this.entries.push(entry);
    if (this.entries.length > 500) {
      const first = this.entries.shift();
      if (first?.kind === 'line') this.ids.delete(first.line.id);
    }
  }
  clear() {
    this.entries.length = 0;
    this.ids.clear();
    this.typing.clear();
  }
}
