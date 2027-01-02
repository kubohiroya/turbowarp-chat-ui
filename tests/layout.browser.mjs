/* global process, window, document, AbortController */
// Serve the built ESM files in memory. Any other request fails this test.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {URL, fileURLToPath} from 'node:url';
const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const browser = await chromium.launch({headless:true});
try {
  const page = await browser.newPage({viewport:{width:480,height:360}});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.href === 'https://lesson.test/') return route.fulfill({contentType:'text/html',
      body:'<script type="importmap">{"imports":{"@kubohiroya/turbowarp-runtime-adapter/extension":"/runtime.js"}}</script>' +
        '<body style="position:relative;margin:0;width:480px;height:360px"></body>'});
    if (url.href === 'https://lesson.test/runtime.js') return route.fulfill({contentType:'text/javascript',
      path:fileURLToPath(import.meta.resolve('@kubohiroya/turbowarp-runtime-adapter/extension'))});
    if (url.origin === 'https://lesson.test' && /^\/[a-z-]+\.js$/.test(url.pathname)) {
      return route.fulfill({contentType:'text/javascript',
        path:fileURLToPath(new URL('../lib-module'+url.pathname,import.meta.url))});
    }
    errors.push(url.href);
    return route.abort();
  });
  await page.goto('https://lesson.test/');
  await page.evaluate(async () => {
    const {domHost} = await import('/renderer.js');
    const {createChatView} = await import('/view.js');
    window.rect = {x:10,y:30,width:420,height:260};
    window.boxes = [];
    window.keys = [];
    window.guide = true;
    document.addEventListener('keydown',e => window.keys.push(e.key));
    document.addEventListener('keyup',e => window.keys.push('up:'+e.key));
    const host = domHost({addOverlay: el => document.body.append(el),removeOverlay: el => el.remove()},true,{
      visible: () => window.rect,
      occupied: rect => { window.boxes.push(rect); if (rect) window.resizeView(); },
      onResize: resize => { window.resizeView = resize; return () => { window.released = true; }; },
      claimKey: () => !window.guide
    }, () => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=');
    const view = window.view = createChatView(host,'class');
    view.setSpeaker({id:'t',name:'先生',side:'left'});
    view.setSpeaker({id:'s',name:'先生',side:'right'});
    view.append({id:'1',speakerId:'t',text:'氷',runs:[{type:'ruby',base:'氷',reading:'こおり'}],
      figure:{asset:'ice',alt:'Ice'}});
    view.append({id:'2',speakerId:'s',text:'0℃'});
    view.show('bottom');
  });
  const box = async expected => {
    assert.deepEqual(await page.locator('section').boundingBox(), expected);
    assert.deepEqual(await page.evaluate(() => window.boxes.at(-1)),expected);
  };
  await box({x:10,y:160,width:420,height:130});
  await page.evaluate(() => {window.rect={x:-20,y:0,width:520,height:500};window.resizeView();window.view.show('top');});
  await box({x:0,y:0,width:480,height:180});
  await page.evaluate(() => {window.rect.width=0;window.resizeView();});
  await box(null);
  await page.evaluate(() => {window.rect.width=520;window.resizeView();window.view.hide();window.view.show('full');});
  await box({x:0,y:0,width:480,height:360});
  assert.deepEqual(await page.evaluate(() => window.view.history().map(e=>e.speaker.id)),['t','s']);
  assert.equal(await page.locator('ruby rt').innerText(),'こおり');
  assert.equal(await page.getByAltText('Ice').count(),1);
  await page.evaluate(() => {
    window.pending = window.view.waitForContinue(new AbortController().signal);
    window.view.setInput(true);
    return new Promise(resolve => window.requestAnimationFrame(()=>resolve()));
  });
  await page.keyboard.press('Space');
  assert.deepEqual(await page.evaluate(() => window.keys),[' ','up: ']);
  await page.locator('input').fill('answer');
  await page.keyboard.press('Space');
  assert.deepEqual(await page.evaluate(() => window.keys),[' ','up: ']);
  // An empty recording or stage viewport may temporarily hide a mounted view.
  assert.deepEqual(await page.evaluate(() => {
    const inputs = [];
    const off = window.view.onInput(text => inputs.push(text));
    window.rect.width = 0;
    window.resizeView();
    document.querySelector('form').requestSubmit();
    [...document.querySelectorAll('button')].find(el => el.textContent === '次へ').click();
    window.rect.width = 520;
    window.resizeView();
    off();
    return inputs;
  }), []);
  assert.equal(await page.getByRole('button',{name:'次へ'}).count(),1);
  await page.evaluate(() => {window.guide=false;document.querySelector('section').focus();});
  await page.keyboard.press('Space');
  assert.equal(await page.getByRole('button',{name:'次へ'}).count(),0);
  assert.equal(await page.evaluate(async () => (await window.pending).ok),true);
  assert.deepEqual(await page.evaluate(() => window.keys),[' ','up: ']);
  await page.getByAltText('Ice').click();
  await page.evaluate(() => window.view.clear());
  assert.equal(await page.locator('img').count(),0);
  await page.evaluate(() => {window.released=false;window.view.dispose();window.resizeView();});
  assert.deepEqual(await page.evaluate(() => [window.released,window.boxes.at(-1)]),[true,null]);
  // The parent keeps its logical dimensions when the stage changes its clipping frame.
  await page.evaluate(async () => {
    const {domHost} = await import('/renderer.js');
    const {createChatView} = await import('/view.js');
    document.body.dataset.guiStage = 'true';
    const host = domHost({addOverlay: el => document.body.append(el),removeOverlay: el => el.remove()});
    window.clipped = createChatView(host, 'clip');
    window.clipped.show('bottom');
  });
  const chat = page.locator('[data-tw-chat-ui]');
  const clip = value => page.evaluate(v => {
    if (v === null) delete document.body.dataset.plusStageClip;
    else document.body.dataset.plusStageClip = v;
  }, value);
  await clip('0.2890625 0 0.421875 1');
  assert.deepEqual(await chat.boundingBox(), {x:138.75, y:180, width:202.5, height:180});
  await clip('0 0.125 1 0.75');
  assert.deepEqual(await chat.boundingBox(), {x:0, y:180, width:480, height:135});
  await clip('0 0 0 0');
  assert.equal(await chat.isVisible(), false);
  await clip(null);
  assert.deepEqual(await chat.boundingBox(), {x:0, y:180, width:480, height:180});
  await page.evaluate(() => window.clipped.dispose());
  assert.equal(await chat.count(), 0);
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
