// Run against the host's own scratch-vm and thread execution port after building.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {env} from 'node:process';
import {setImmediate} from 'node:timers/promises';
import {log} from 'node:console';
import {createExtension} from '../lib-module/bundle-module.js';

const require = createRequire(import.meta.url);
const source = path => require(env.SCRATCH_VM_PATH + '/src/' + path);
const VM = source('virtual-machine');
const Sprite = source('sprites/sprite');
const Blocks = source('engine/blocks');
const {createThreadExecutionPort} = require(env.LOADER_DIR + '/thread-execution.js');

for (const enabled of [false, true]) {
  const vm = new VM();
  const runtime = vm.runtime;
  vm.setCompilerOptions({enabled});
  const port = createThreadExecutionPort(runtime, {
    execute: source('engine/execute'), compilerExecute: source('compiler/jsexecute'),
    compatBlockUtility: source('compiler/compat-block-utility')
  });
  runtime.getThreadExecutionPort = () => port;
  const blocks = new Blocks(runtime);
  const sprite = new Sprite(blocks, runtime);
  sprite.name = 'Cat';
  const target = sprite.createClone();
  runtime.targets.push(target);
  const scratch = {
    vm, extensions: {unsandboxed: true}, BlockType: source('extension-support/block-type'),
    ArgumentType: source('extension-support/argument-type'), translate: t => t, Cast: source('util/cast')
  };
  let actions, scene;
  const extension = createExtension(scratch, undefined, {
    mount(ui) {
      actions = ui;
      return {render(next) { scene = next; }, dispose() { scene = undefined; }};
    }
  });
  const registration = vm.extensionManager._registerInternalExtension(extension);
  vm.extensionManager._loadedExtensions.set(extension.getInfo().id, registration);
  const opcode = name => extension.getInfo().id + '_' + name;
  const block = (id, opcode, parent, next, fields = {}, inputs = {}, shadow = false) =>
    blocks.createBlock({id, opcode, parent, next, fields, inputs, topLevel: !parent, shadow, x: 0, y: 0});
  const literals = (parent, values) => Object.fromEntries(Object.entries(values).map(([name, value]) => {
    const id = parent + '-' + name;
    block(id, 'text', parent, null, {TEXT: {name: 'TEXT', value}}, {}, true);
    return [name, {name, block: id, shadow: id}];
  }));
  const record = (id, parent, next, reporter, args = {}) => {
    target.createVariable(id, id, 'list', false);
    const value = id + '-value';
    block(id, 'data_addtolist', parent, next, {LIST: {name: 'LIST', value: id, id, variableType: 'list'}},
      {ITEM: {name: 'ITEM', block: value, shadow: null}});
    block(value, opcode(reporter), id, null, {}, literals(value, args));
    return target.variables[id].value;
  };
  const step = async ticks => {
    for (let i = 0; i < ticks; i++) {
      runtime._step();
      await setImmediate();
    }
  };

  // Force both input handlers to yield before reading their own payload.
  block('input', opcode('whenInput'), null, 'wait');
  block('wait', 'control_wait', 'input', 'texts', {}, literals('wait', {DURATION: '0'}));
  const texts = record('texts', 'wait', 'views', 'inputText');
  const views = record('views', 'texts', 'foreign', 'inputView');
  const foreign = record('foreign', 'views', null, 'selected', {PART: 'label'});

  // A different thread waits on the same view while the two input hats run.
  block('start', 'event_whenflagclicked', null, 'pick');
  block('pick', opcode('choose'), 'start', 'labels', {},
    literals('pick', {VIEW: 'class', FIRST: 'Yes', SECOND: 'No'}));
  const labels = record('labels', 'pick', 'indices', 'selected', {PART: 'label'});
  const indices = record('indices', 'labels', null, 'selected', {PART: 'index'});

  const util = {target, thread: {}};
  extension.createView({VIEW: 'class'}, util);
  extension.showView({VIEW: 'class', AREA: 'full'}, util);
  extension.setInput({VIEW: 'class', STATE: 'on', TEXT: 'message'}, util);
  const picking = port.startScript('start', target);
  assert.equal(Boolean(picking.isCompiled), enabled);
  await step(2);
  assert.deepEqual(scene.choices, [{id: '1', label: 'Yes'}, {id: '2', label: 'No'}]);
  actions.submit('first');
  actions.submit('次の入力');
  assert.equal(runtime.threads.length, 3);
  assert.ok(runtime.threads.every(thread => Boolean(thread.isCompiled) === enabled));
  await step(6);
  assert.deepEqual(texts, ['first', '次の入力']);
  assert.deepEqual(views, ['class', 'class']);
  assert.deepEqual(labels, []);
  actions.advance('2');
  actions.advance('1');
  await step(6);
  assert.deepEqual(labels, ['No']);
  assert.deepEqual(indices, [2]);
  actions.submit('after choice');
  await step(6);
  assert.deepEqual(texts, ['first', '次の入力', 'after choice']);
  assert.deepEqual(foreign, ['', '', '']);

  port.startScript('start', target);
  await step(2);
  assert.equal(scene.choices.length, 2);
  runtime.stopAll();
  actions.advance('1');
  actions.submit('stale');
  await step(3);
  assert.equal(scene, undefined);
  assert.deepEqual(labels, ['No']);
  assert.equal(texts.length, 3);
  assert.equal(runtime.threads.length, 0);
  vm.clear();
  assert.equal(vm.extensionManager.isExtensionLoaded(extension.getInfo().id),true);
  extension.createView({VIEW: 'class'}, util);
  extension.showView({VIEW: 'class', AREA: 'full'}, util);
  assert.equal(scene.area,'full');
  runtime.stopAll();
  assert.equal(scene,undefined);
  extension.dispose();
  vm.quit();
  log('Chat UI overlapping input, choice isolation and stop passed with compiler enabled:', enabled);
}
