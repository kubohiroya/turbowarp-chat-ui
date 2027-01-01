import {EventEmitter} from 'node:events';
import {describe, expect, it, vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {parseExtensionBuildSettings} from '@kubohiroya/turbowarp-extension-manifest/build-profile';
import {bundleModuleMetadata, createExtension, createChatView, type ChatView, type ScratchApi} from '../src/bundle-module.js';
import {extensionConfig} from '../src/config.js';
import definitions from '../src/block-definitions.json' with {type: 'json'};

function host(language: string): ScratchApi {
  return {
    extensions: {unsandboxed: false, register: vi.fn()},
    BlockType: {COMMAND: 'command', REPORTER: 'reporter', BOOLEAN: 'Boolean', HAT: 'hat'},
    ArgumentType: {STRING: 'string', NUMBER: 'number', BOOLEAN: 'Boolean'},
    Cast: {toString: String, toNumber: Number, toBoolean: Boolean},
    translate: Object.assign((message: string | {default: string}) =>
      typeof message === 'string' ? message : message.default, {language})
  };
}

describe('Chat UI', () => {
  it('matches the build settings, block definition and icon', () => {
    expect(parseExtensionBuildSettings(extensionConfig).id).toBe('kubohiroyachatui');
    expect(bundleModuleMetadata.id).toBe(extensionConfig.id);
    expect(extensionConfig.blockIconURI).toBe('data:image/svg+xml;base64,' +
      readFileSync('assets/block-icon.svg').toString('base64'));
    const scratch = host('en');
    const instance = createExtension(scratch);
    expect(scratch.extensions.register).not.toHaveBeenCalled();
    expect(instance.getInfo().blocks).toHaveLength(27);
    expect(instance.getInfo().blocks.find(b => b.opcode === 'whenInput')).toMatchObject({
      blockType:'event', isEdgeActivated:false
    });
    expect(instance.getInfo().blocks[0]).toEqual({
      opcode: 'hasProvider', blockType: 'Boolean', text: definitions.blocks[0]!.text, arguments: {}
    });
    expect(instance.hasProvider()).toBe(false);
  });

  it('keeps provider state per instance and never calls it during inspection', () => {
    const provider = new Proxy({} as ChatView, {get() { throw Error('unexpected provider access'); }});
    const scratch = host('ja-JP');
    const connected = createExtension(scratch, provider);
    expect(connected.getInfo().name).toBe('会話画面');
    expect(connected.getInfo().blocks[0]?.text).toBe('会話画面 API に接続している');
    expect(connected.api).toBe(provider);
    expect(connected.hasProvider()).toBe(true);
    expect(createExtension(scratch).hasProvider()).toBe(false);
  });
});

it('resolves symbols separately from literal IDs and clears selections across screen changes', async () => {
  let pick!: (id?:string) => void;
  const ext = createExtension(host('ja'), undefined, {mount(actions) {
    pick = actions.advance;
    return {render: vi.fn(), dispose: vi.fn()};
  }});
  const u = {target:{id:'stage'},thread:{}};
  const a = {VIEW:'v', SPEAKER:{$symbol:'t'}, NAME:'先生', SIDE:'left', TEXT:'yes', AREA:'full'};
  ext.createView(a,u);
  ext.setSpeaker(a,u);
  ext.say(a,u);
  ext.divider(a,u);
  ext.say({...a,SPEAKER:'@symbol:t'},u);
  expect(ext.lastError({},u)).toBe('UNKNOWN_SPEAKER');
  expect(ext.count(a,u)).toBe(1);
  expect(JSON.parse(ext.history(a,u)).entries).toHaveLength(2);
  expect(ext.lineField({...a,INDEX:1,FIELD:'name'},u)).toBe('先生');
  expect(ext.lineField({...a,INDEX:0,FIELD:'name'},u)).toBe('');
  expect(ext.lastError({},u)).toBe('OUT_OF_RANGE');
  ext.showView(a,u);
  const pending = ext.choose({...a,FIRST:'Yes',SECOND:'No'},u);
  pick('1');
  await pending;
  expect(ext.selected({PART:'index'},u)).toBe(1);
  const next = {...a,VIEW:'v2'};
  ext.createView(next,u);
  ext.showView(next,u);
  expect(ext.selected({PART:'index'},u)).toBe('');
  ext.dispose();
});

it('uses the current Named Values script identity, distinct from event and literal IDs', () => {
  const scratch = host('ja');
  const target = {id:'sprite'};
  const runtime = {getEditingTarget: () => target};
  scratch.vm = {runtime};
  const ext = createExtension(scratch);
  const u = {target,thread:{}};
  const valueOf = (id: string) => JSON.stringify({$symbol:id});
  const general = {id:'x', kind:'symbol', use:'general', name:'Teacher'};
  const event = {id:'y', kind:'symbol', use:'event', name:'Update'};
  const registerMenu = vi.fn();
  const menuItems = vi.fn(() => [{text:event.name, value:event.id + ':' + event.name}]);
  const resolveFor = vi.fn((raw: unknown, {callerTargetId, use}: {callerTargetId: string; use?: string}) => {
    const key = raw && typeof raw === 'object' ? Reflect.get(raw,'$symbol') : typeof raw === 'string' && raw.startsWith('{"') ? JSON.parse(raw).$symbol : undefined;
    const value = [general,event].find(({id}) => id === key);
    const code = !key ? 'INVALID_SYMBOL' : !value ? 'NOT_FOUND' : callerTargetId !== 'sprite' ? 'OUT_OF_SCOPE' : value.use !== use ? 'WRONG_USE' : '';
    return code ? {ok:false,code} : {ok:true,value};
  });
  expect(ext.eventMenu()[0]?.value).toBe('');
  Reflect.set(runtime, Symbol.for('@kubohiroya/turbowarp-named-values/symbols/v1'),
    {valueOf, registerMenu, menuItems, resolveFor});
  expect(ext.eventMenu()).toEqual([{text:'Update',value:'y:Update'}]);
  expect(menuItems).toHaveBeenCalledWith('sprite','event');
  const args = {VIEW:valueOf('x'), SPEAKER:{$symbol:'x'}, ID:valueOf('x'), NAME:'Teacher', SIDE:'left', TEXT:'ok'};
  ext.createView(args,u);
  ext.setSpeaker(args,u);
  general.name = 'Mentor';
  ext.appendById({...args, VIEW:{$symbol:'x'}, SPEAKER:valueOf('x')},u);
  ext.appendById({...args, ID:{$symbol:'x'}},u);
  expect(ext.count(args,u)).toBe(1);
  expect(ext.lineField({...args,INDEX:1,FIELD:'speakerId'},u)).toBe(valueOf('x'));
  expect(ext.lineField({...args,INDEX:1,FIELD:'id'},u)).toBe(valueOf('x'));
  for (const SPEAKER of ['x','x:Teacher','Teacher','@symbol:x']) {
    ext.say({...args,SPEAKER},u);
    expect(ext.lastError({},u)).toBe('UNKNOWN_SPEAKER');
    expect(resolveFor).not.toHaveBeenCalledWith(SPEAKER, expect.anything());
  }
  ext.setSpeaker({...args,SPEAKER:valueOf('y')},u);
  expect(ext.lastError({},u)).toBe('INVALID_SPEAKER');
  // Named Values decides which sprite may use a symbol.
  ext.setSpeaker({...args,VIEW:'v'},{...u,target:{id:'other'}});
  expect(ext.lastError({},u)).toBe('UNKNOWN_VIEW');
  ext.createView(args,{...u,target:{id:'other'}});
  expect(ext.lastError({},u)).toBe('INVALID_VIEW');
  expect(registerMenu).toHaveBeenCalledTimes(1);
  ext.dispose();
});

it('resets and reuses an injected view on project changes until explicit teardown', () => {
  const runtime = new EventEmitter();
  const scratch = host('en');
  scratch.vm = {runtime};
  const render = vi.fn(), off = vi.fn();
  const view = createChatView({mount:() => ({render, dispose:vi.fn()})},'one');
  const ext = createExtension(scratch,view);
  const u = {target:{id:'stage'}, thread:{}};
  const a = {VIEW:'one', AREA:'full', SPEAKER:'t', NAME:'teacher', SIDE:'left', TEXT:'private'};
  ext.createView(a,u);
  ext.setSpeaker(a,u);
  ext.setTitle(a,u);
  ext.say(a,u);
  view.setInput(true,'draft');
  view.bindViewEvent('input','event',{bind:() => ({ok:true,value:off}),tryEmit:vi.fn()});
  runtime.emit('RUNTIME_DISPOSED');
  expect(off).toHaveBeenCalledTimes(1);
  ext.createView(a,u);
  ext.showView(a,u);
  expect(render.mock.calls.at(-1)?.[0]).toMatchObject({input:undefined,title:'',entries:[]});
  ext.say(a,u);
  expect(ext.lastError({},u)).toBe('UNKNOWN_SPEAKER');
  runtime.emit('PROJECT_STOP_ALL');
  ext.showView(a,u);
  expect(ext.lastError({},u)).toBe('UNKNOWN_VIEW');
  ext.dispose();
  expect(runtime.listenerCount('RUNTIME_DISPOSED')).toBe(0);
  view.dispose();
});
