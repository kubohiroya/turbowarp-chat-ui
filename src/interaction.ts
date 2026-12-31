import type {Choice, Result} from './api.js';
import {fail, ok, valid} from './model.js';

export class Interaction {
  private pending?: {items: Choice[]; finish(result: Result<string>): void} | undefined;
  get choices() { return this.pending?.items; }

  wait(items: readonly Choice[], signal: AbortSignal, render: () => void): Promise<Result<string>> {
    if (signal.aborted) return Promise.resolve(fail('CANCELLED'));
    if (this.pending) return Promise.resolve(fail('BUSY'));
    if (!Array.isArray(items) || items.some(item => !valid(item?.id) || !valid(item.label)) ||
      new Set(items.map(item => item.id)).size !== items.length) return Promise.resolve(fail('INVALID_CHOICE'));
    return new Promise(resolve => {
      const abort = () => finish(fail('CANCELLED'));
      const finish = (result: Result<string>) => {
        if (this.pending?.finish !== finish) return;
        this.pending = undefined;
        signal.removeEventListener('abort', abort);
        resolve(result);
        render();
      };
      this.pending = {items: items.map(({id,label}) => ({id,label})), finish};
      signal.addEventListener('abort', abort, {once: true});
      render();
    });
  }
  advance(id?: string) {
    const wait = this.pending;
    if (!wait || (wait.items.length ? !wait.items.some(i => i.id === id) : id !== undefined)) return false;
    wait.finish(ok(id ?? ''));
    return true;
  }
  cancel() { this.pending?.finish(fail('CANCELLED')); }
}
