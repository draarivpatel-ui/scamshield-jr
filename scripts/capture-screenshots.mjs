import { mkdirSync, writeFileSync } from 'node:fs';
import { serve } from './serve.mjs';
import { connectCdp, launchChrome, openPage, sleep } from './cdp.mjs';

const WIDTH = 1440;
const HEIGHT = 900;
const outDir = new URL('../assets/', import.meta.url);
const docsDir = new URL('../docs/', import.meta.url);
mkdirSync(outDir, { recursive: true });
mkdirSync(docsDir, { recursive: true });

const { server, origin } = await serve(0, '/');
const browser = await launchChrome(WIDTH, HEIGHT);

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
  const page = await openPage(cdp, origin, WIDTH, HEIGHT);
  await page.evaluate(`new Promise((resolve) => {
    const started = Date.now();
    (function check() {
      if (window.__scamshieldReady && document.fonts.status === 'loaded') return resolve(true);
      if (Date.now() - started > 9000) return resolve(false);
      setTimeout(check, 90);
    })();
  })`);
  await sleep(450);

  // A clip lets the browser rasterize one region straight to a target pixel
  // size, which is how the 1200x630 social card keeps its type sharp.
  const capture = async (name, dir = outDir, clip = undefined) => {
    const shot = await page.page('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, ...(clip ? { clip } : {}) });
    writeFileSync(new URL(name, dir), Buffer.from(shot.data, 'base64'));
    console.log(`captured ${dir === docsDir ? 'docs' : 'assets'}/${name}`);
  };
  const settle = async (ms = 520) => {
    await sleep(ms);
    await page.evaluate(`document.fonts.ready.then(() => true)`);
  };

  await page.evaluate(`scrollTo(0, 0)`);
  await capture('analyzer-1440x900.png');

  await page.evaluate(`window.__scamshield.loadSample('lookalike-payment')`);
  await sleep(420);
  await page.evaluate(`document.querySelector('#evidence-title').scrollIntoView({ block: 'start' }); scrollBy(0, -18)`);
  await sleep(360);
  await capture('evidence-1440x900.png');

  await page.evaluate(`window.__scamshield.setMode('drill')`);
  await sleep(260);
  await page.evaluate(`window.__scamshield.selectDrill('family-bail-secret')`);
  await sleep(220);
  await page.evaluate(`window.__scamshield.markDrillTactics(['urgency-pressure', 'payment-rail-switch', 'family-emergency-script'])`);
  await page.evaluate(`window.__scamshield.chooseDrillCategory('scam')`);
  await page.evaluate(`window.__scamshield.gradeCurrentDrill()`);
  await sleep(300);
  await page.evaluate(`document.querySelector('#drill-title').scrollIntoView({ block: 'start' }); scrollBy(0, -18)`);
  await sleep(300);
  await capture('drill-1440x900.png');

  // The one-click comparison above the fold, one screenshot per side.
  await page.evaluate(`window.__scamshield.setMode('analyze'); window.__scamshield.loadSample('bank-account-lock'); scrollTo(0, 0)`);
  await settle();
  await capture('judge-demo-scam-1440x900.png', docsDir);

  await page.click('[data-sample-id="school-pickup-change"]');
  await page.evaluate(`scrollTo(0, 0)`);
  await settle();
  await capture('judge-demo-notice-1440x900.png', docsDir);

  await page.evaluate(`window.__scamshield.loadSample('bank-account-lock')`);
  await settle(300);
  await page.evaluate(`document.querySelector('#evidence-title').scrollIntoView({ block: 'start' }); scrollBy(0, -18)`);
  await settle(360);
  await capture('evidence-notebook-1440x900.png', docsDir);

  // Social card: the first screen at 1200x630.
  await page.evaluate(`scrollTo(0, 0)`);
  await settle(300);
  await capture('og-preview.png', docsDir, { x: 0, y: 0, width: WIDTH, height: WIDTH * 630 / 1200, scale: 1200 / WIDTH });

  // Guard rails: the captures must be of a clean page.
  const overflow = await page.evaluate(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
  if (overflow > 0) throw new Error(`horizontal overflow of ${overflow}px at ${WIDTH}px`);

  cdp.ws.close();
  await shutdown(0);
} catch (error) {
  console.error(error);
  await shutdown(1);
}
