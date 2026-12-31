import {describe, expect, it, vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {parseExtensionBuildSettings} from '@kubohiroya/turbowarp-extension-manifest/build-profile';
import {bundleModuleMetadata, createExtension, type ChatView, type ScratchApi} from '../src/bundle-module.js';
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
