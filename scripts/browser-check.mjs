import assert from 'node:assert/strict';
import { serve } from './serve.mjs';
import { connectCdp, launchChrome, openPage, sleep } from './cdp.mjs';

const { server, origin } = await serve(0, '/');
const browser = await launchChrome(1440, 900);

async function shutdown(code) {
  await browser.cleanup();
  server.close();
  process.exit(code);
}

process.on('unhandledRejection', async (error) => {
  console.error(error);
  await shutdown(1);
});

try {
  const cdp = await connectCdp(browser.webSocketDebuggerUrl);
  const page = await openPage(cdp, origin, 1440, 900);

  // Console errors, page exceptions and anything the CSP refuses are collected
  // from a clean reload, so problems during load are caught as well.
  const consoleErrors = [];
  cdp.listeners.push((message) => {
    if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
      consoleErrors.push(`${message.params.entry.text} ${message.params.entry.url || ''}`.trim());
    }
    if (message.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    }
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      consoleErrors.push('console.error');
    }
  });
  await page.page('Runtime.enable');
  await page.page('Log.enable');
  const waitReady = () => page.evaluate(`new Promise((resolve) => {
    const started = Date.now();
    (function check() {
      if (window.__scamshieldReady && document.readyState === 'complete') return resolve(true);
      if (Date.now() - started > 8000) return resolve(false);
      setTimeout(check, 80);
    })();
  })`);
  await page.page('Page.reload', { ignoreCache: true });
  await sleep(700);
  assert.equal(await waitReady(), true, 'the reloaded page never became ready');
  await sleep(350);

  const initial = await page.evaluate(`(() => {
    const state = window.__scamshield.getState();
    return {
      score: state.analysis.verdict.score,
      tactics: document.querySelectorAll('.tactic-card').length,
      marks: document.querySelectorAll('mark').length,
      unevaluated: state.analysis.unevaluated.length,
      verdict: state.analysis.verdict.label,
      resources: performance.getEntriesByType('resource').map((item) => item.name),
    };
  })()`);
  assert.equal(initial.score, 43);
  assert.equal(initial.tactics, 8);
  assert.ok(initial.marks >= 4, `expected highlighted evidence, got ${initial.marks}`);
  assert.equal(initial.unevaluated, 2);
  assert.doesNotMatch(initial.verdict.toLowerCase(), /\bsafe\b/);
  assert.ok(initial.resources.every((url) => url.startsWith(origin) || url.startsWith('data:')), 'only same-origin resources may load');

  // One-click comparison above the fold: each tile loads its message, and the
  // tile in the analyzer is the only one pressed.
  const readJudge = () => page.evaluate(`(() => {
    const state = window.__scamshield.getState();
    return {
      score: state.analysis.verdict.score,
      label: state.analysis.verdict.label,
      loaded: state.loadedSampleId,
      sample: document.querySelector('#sample-select').value,
      pressed: [...document.querySelectorAll('.judge-tile')].map((tile) => tile.getAttribute('aria-pressed')).join(','),
      copy: document.querySelector('#judge-demo').textContent,
      tiles: [...document.querySelectorAll('.judge-tile')].map((tile) => ({
        id: tile.dataset.sampleId,
        score: tile.querySelector('.judge-number').textContent,
        state: tile.querySelector('.judge-state').textContent,
      })),
    };
  })()`);
  const judgeStart = await readJudge();
  assert.equal(judgeStart.tiles.length, 2);
  assert.deepEqual(judgeStart.tiles.map((tile) => [tile.id, tile.score]), [['bank-account-lock', '43'], ['school-pickup-change', '0']]);
  assert.equal(judgeStart.pressed, 'true,false');
  assert.equal(judgeStart.tiles[0].state, 'In the analyzer');
  assert.doesNotMatch(judgeStart.copy, /\bsafe\b/i, 'the comparison must not call a message safe');

  await page.click('[data-sample-id="school-pickup-change"]');
  const judgeNotice = await readJudge();
  assert.equal(judgeNotice.score, 0);
  assert.match(judgeNotice.label, /unverified/);
  assert.equal(judgeNotice.loaded, 'school-pickup-change');
  assert.equal(judgeNotice.sample, 'school-pickup-change');
  assert.equal(judgeNotice.pressed, 'false,true');
  assert.equal(judgeNotice.tiles[1].state, 'In the analyzer');

  await page.click('[data-sample-id="bank-account-lock"]');
  const judgeScam = await readJudge();
  assert.equal(judgeScam.score, 43);
  assert.equal(judgeScam.pressed, 'true,false');
  assert.equal(judgeScam.loaded, 'bank-account-lock');

  // Editing the message means it is no longer the sample, so no tile is pressed.
  await page.evaluate(`(() => {
    const body = document.querySelector('#message-body');
    body.value = body.value + ' Thanks.';
    document.querySelector('#analyzer-form').requestSubmit();
  })()`);
  const judgeEdited = await readJudge();
  assert.equal(judgeEdited.loaded, null);
  assert.equal(judgeEdited.pressed, 'false,false');
  await page.click('[data-sample-id="bank-account-lock"]');
  assert.equal((await readJudge()).pressed, 'true,false');

  await page.click('#mode-drill');
  await sleep(250);
  const drillVisible = await page.evaluate(`(() => ({
    hidden: document.querySelector('#drill-section').hidden,
    buttons: document.querySelectorAll('.drill-choice').length,
    analyzerHidden: document.querySelector('#analyzer-form').hidden,
  }))()`);
  assert.equal(drillVisible.hidden, false);
  assert.equal(drillVisible.buttons, 6);
  assert.equal(drillVisible.analyzerHidden, true);

  for (const tactic of ['urgency-pressure', 'payment-rail-switch', 'family-emergency-script']) {
    await page.click(`#drill-tactics label:has(input[value="${tactic}"])`);
  }
  await page.click('[data-category="scam"]');
  await page.click('#grade-drill');
  await sleep(250);
  const grade = await page.evaluate(`(() => {
    const state = window.__scamshield.getState();
    return {
      score: state.drillGrade && state.drillGrade.score,
      text: document.querySelector('#grade-panel').textContent,
      selected: state.drillSelections.length,
    };
  })()`);
  assert.equal(grade.score, 100);
  assert.equal(grade.selected, 3);
  assert.match(grade.text, /False alarms: none/);

  await page.click('#mode-analyze');
  await sleep(220);
  const analyzerVisible = await page.evaluate(`(() => ({
    formHidden: document.querySelector('#analyzer-form').hidden,
    drillHidden: document.querySelector('#drill-section').hidden,
  }))()`);
  assert.equal(analyzerVisible.formHidden, false);
  assert.equal(analyzerVisible.drillHidden, true);

  await page.page('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await sleep(450);
  const mobile = await page.evaluate(`(() => ({
    width: innerWidth,
    overflow: document.documentElement.scrollWidth > innerWidth + 1,
    title: document.querySelector('h1').getBoundingClientRect().width,
  }))()`);
  assert.equal(mobile.width, 390);
  assert.equal(mobile.overflow, false, 'mobile layout has horizontal overflow');
  assert.ok(mobile.title > 180, 'mobile title is visible');
  const mobileJudge = await page.evaluate(`(() => {
    const tiles = [...document.querySelectorAll('.judge-tile')].map((tile) => tile.getBoundingClientRect());
    return {
      stacked: tiles.length === 2 && tiles[1].top >= tiles[0].bottom,
      inside: tiles.every((box) => box.left >= 0 && box.right <= innerWidth),
      state: document.querySelector('.judge-state').textContent,
    };
  })()`);
  assert.equal(mobileJudge.stacked, true, 'comparison tiles should stack on a phone');
  assert.equal(mobileJudge.inside, true, 'comparison tiles should fit a phone screen');

  assert.deepEqual(consoleErrors, [], 'the page logged console errors');

  cdp.ws.close();
  console.log('browser-check passed');
  await shutdown(0);
} catch (error) {
  console.error(error);
  await shutdown(1);
}
