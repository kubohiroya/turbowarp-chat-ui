import {expect,it,vi} from 'vitest';
import {createChatView,disposeViews,type Actions,type ChatHost,type Scene} from '../src/bundle-module.js';

const teacher = {id:'a', name:'先生',side:'left' as const};
const line = {speakerId:'a',id:'one',text:'水'};
const choices = [{id:'a',label:'yes'},{id:'b',label:'no'}];
function setup() {
  let scene!: Scene;
  let actions!: Actions;
  const dispose = vi.fn();
  const host: ChatHost = {
    mount(input) {
      actions = input;
      return {render(s) {scene = s;},dispose};
    },
    resolveAsset: id => id === 'ice' ? 'data:image/png;base64,QQ==' : 'https://example.org/a.png'
  };
  const view = createChatView(host,'class');
  view.setSpeaker(teacher);
  return {view,host,dispose,scene:()=>scene,actions:()=>actions,signal:new AbortController().signal};
}

it('snapshots speaker, allowed runs and asset references without retaining live objects', () => {
  const {view,scene} = setup();
  const rich = {...line,runs:[{type:'ruby' as const,base:'水',reading:'みず'}],figure:{asset:'ice',alt:'氷'}};
  view.show('bottom');
  view.typing('a',true);
  expect(scene().typing).toEqual(['先生']);
  expect(view.history()).toEqual([]);
  expect(view.append(rich).ok).toBe(true);
  expect(scene().typing).toEqual([]);
  view.setSpeaker({...teacher,portrait:'ice',side:'right',name:'先生2'});
  expect(view.append(rich).ok).toBe(true);
  expect(view.append({...line,text:'other'})).toMatchObject({code:'ID_CONFLICT'});
  rich.runs[0]!.base = 'X';
  view.history().splice(0);
  expect(view.history()).toMatchObject([{speaker:teacher,line:{runs:[{base:'水'}],figure:{asset:'ice'}}}]);
  expect(JSON.stringify(view.history())).not.toContain('base64');
  expect(view.say({speakerId:'a',text:'次'}).ok).toBe(true);
  expect(view.history()[1]).toMatchObject({speaker:{portrait:'ice',side:'right'}});
});

it('rejects unsafe styles, missing alt text and non-local assets before mutation', () => {
  const {view} = setup();
  expect(view.configure({background:'url(https://example.org)'}).ok).toBe(false);
  expect(view.setSpeaker({...teacher, color:'red;'}).ok).toBe(false);
  expect(view.append({...line,figure:{asset:'unknown',alt:'fig'}})).toMatchObject({code:'UNKNOWN_ASSET'});
  expect(view.append({...line,figure:{asset:'ice',alt:' '}}).ok).toBe(false);
  expect(view.append({...line,runs:[{type:'text',text:'hello',color:'url(x)'}]}).ok).toBe(false);
  expect(view.history()).toEqual([]);
  expect(createChatView({},'v').show('full')).toMatchObject({code:'UNAVAILABLE'});
  expect(() => createChatView({},' ')).toThrow('INVALID_VIEW');
});

it('evicts IDs and dividers with the oldest history entries', () => {
  const {view} = setup();
  view.append(line);
  view.divider('new');
  for (let i=0;i<499;i++) view.say({speakerId:'a',text:String(i)});
  expect(view.history()).toHaveLength(500);
  expect(view.history()[0]?.kind).toBe('divider');
  expect(view.append({...line,text:'reused'}).ok).toBe(true);
  expect(view.history()[0]?.kind).toBe('line');
});

it('retains history but cancels only the active wait on a screen switch', async () => {
  const {view,host,actions,signal,dispose} = setup();
  expect(createChatView(host,'class')).toBe(view);
  expect(await view.waitForContinue(signal)).toMatchObject({code:'HIDDEN'});
  view.append(line);
  view.show('full');
  const old = actions();
  const wait = view.choose(choices,signal);
  expect(await view.waitForContinue(signal)).toMatchObject({code:'BUSY'});
  createChatView(host,'room').show('top');
  expect(await wait).toMatchObject({code:'CANCELLED'});
  view.show('bottom');
  expect(view.history()).toHaveLength(1);
  const second = view.choose(choices,signal);
  old.advance('a');
  actions().advance('b');
  expect(await second).toEqual({ok:true,value:'b'});
  disposeViews(host);
  expect(dispose).toHaveBeenCalledTimes(3);
  expect(view.history()).toEqual([]);
  expect(view.show('full').ok).toBe(false);
});

it('signals, clear and late clicks do not complete a subsequent choice', async () => {
  const {view,actions,signal} = setup();
  view.show('full');
  const controller = new AbortController();
  const waiting = view.waitForContinue(controller.signal);
  controller.abort();
  expect(await waiting).toMatchObject({code:'CANCELLED'});
  const choose = view.choose(choices,signal);
  actions().advance();
  view.clear();
  expect(await choose).toMatchObject({code:'CANCELLED'});
  expect(await view.choose([choices[0]!,choices[0]!],signal)).toMatchObject({code:'INVALID_CHOICE'});
  const next = view.waitForContinue(signal);
  actions().advance();
  expect(await next).toEqual({ok:true,value:undefined});
});

it('forwards confirmed input once, reports queue pressure and releases replaced sources', () => {
  const {view,actions} = setup();
  const input = vi.fn(), off = vi.fn();
  const port = {
    bind: () => ({ok:true as const,value:off}),
    tryEmit: vi.fn(() => ({accepted:1,full:1,unavailable:0}))
  };
  view.show('full');
  view.onInput(input);
  actions().submit('ignored');
  view.setInput(true);
  view.bindViewEvent('input','event',port);
  view.bindViewEvent('input','event',port);
  actions().submit('hi');
  expect(input).toHaveBeenCalledTimes(1);
  expect(port.tryEmit).toHaveBeenCalledExactlyOnceWith(expect.anything(),{viewId:'class',text:'hi'});
  expect(view.lastNotificationError).toBe('FULL');
  view.dispose();
  actions().submit('late');
  expect(input).toHaveBeenCalledTimes(1);
  expect(off).toHaveBeenCalledTimes(2);
});
