import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve('playtest-screenshots');
fs.mkdirSync(OUT_DIR, { recursive: true });

const HEADED = process.argv.includes('--headed');
const TARGET_URL = process.env.PLAYTEST_URL || null;
const TEST_PORT = 3210;

async function isReachable(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1200) });
    return res.ok;
  } catch {
    return false;
  }
}

async function launchBrowser() {
  const args = [
    '--ignore-gpu-blocklist',
    '--use-gl=angle',
    '--enable-unsafe-swiftshader',
    '--enable-webgl',
    ...(HEADED ? [] : ['--use-angle=swiftshader-webgl']),
  ];

  // Try system Chrome first if present (avoids extra download), else bundled Playwright Chromium
  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const attempts = fs.existsSync(chromePath)
    ? [{ channel: 'chrome' }, {}]
    : [{}, { channel: 'chrome' }];

  let lastErr = null;
  for (const extra of attempts) {
    try {
      return await chromium.launch({ headless: !HEADED, args, ...extra });
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

async function main() {
  let srv = null;
  let url = TARGET_URL;

  if (!url) {
    if (await isReachable('http://localhost:5173')) {
      url = 'http://localhost:5173';
    } else if (await isReachable('http://localhost:3000/health')) {
      url = 'http://localhost:3000';
    } else {
      if (!fs.existsSync(path.resolve('dist/index.html'))) {
        throw new Error('dist/index.html not found. Run "npm run build" first or start "npm run dev".');
      }
      srv = spawn(process.execPath, ['server.js'], {
        env: { ...process.env, PORT: String(TEST_PORT) },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      url = `http://localhost:${TEST_PORT}`;
      let ready = false;
      for (let i = 0; i < 30; i++) {
        if (await isReachable(`${url}/health`)) {
          ready = true;
          break;
        }
        await new Promise((r) => setTimeout(r, 200));
      }
      if (!ready) throw new Error(`Local server failed to start at ${url}`);
    }
  }

  console.log(`[playtest] Target: ${url} (${HEADED ? 'headed GPU' : 'headless SwiftShader'})`);
  const browser = await launchBrowser();
  const consoleLogs = [];
  const pageErrors = [];
  const badResponses = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();

    page.on('console', (msg) => {
      const entry = `[${msg.type()}] ${msg.text()}`;
      consoleLogs.push(entry);
      if (msg.type() === 'error' || msg.type() === 'warning') {
        console.log('PAGE LOG:', entry);
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
      console.error('PAGE ERROR:', err.message);
    });
    page.on('response', (res) => {
      if (res.status() >= 400) {
        badResponses.push(`${res.status()} ${res.url()}`);
        console.log('HTTP ERROR:', res.status(), res.url());
      }
    });

    await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForFunction(() => window.__VPM_CAMPUS_READY === true, { timeout: 25000 });
    await page.waitForTimeout(1200);

    // 1. Join modal + WebGL context check
    const loaderError = await page.evaluate(() => {
      const m = document.getElementById('assetLoaderModal');
      return m?.classList.contains('is-error') ? document.getElementById('assetLoaderError')?.textContent : null;
    });
    if (loaderError) {
      await page.screenshot({ path: path.join(OUT_DIR, 'playtest-error.png') });
      throw new Error(`Asset loader / WebGL error: ${loaderError}`);
    }
    const glInfo = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      if (!c) return { ok: false, reason: 'no canvas' };
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return { ok: false, reason: 'no gl context' };
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        ok: true,
        width: c.width,
        height: c.height,
        renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        version: gl.getParameter(gl.VERSION),
      };
    });
    console.log('[playtest] WebGL Info:', glInfo);
    await page.screenshot({ path: path.join(OUT_DIR, '01-join-modal.png') });

    // 2. Enter campus
    await page.fill('#mpNameInput', 'QA-Tester');
    await page.click('#mpJoinButton');
    await page.waitForTimeout(1400);
    await page.screenshot({ path: 'playtest-frame.png' });

    const initHud = await page.evaluate(() => ({
      cleanHud: document.body.classList.contains('clean-hud'),
      pos: document.getElementById('posLabel')?.textContent,
      time: document.getElementById('timeLabel')?.textContent,
      invSlots: document.querySelectorAll('[data-inv-slot]').length,
      hudDisplay: getComputedStyle(document.getElementById('hud')).display,
      gfxResVal: document.getElementById('gfxResolutionVal')?.textContent,
      gfxResInput: document.getElementById('gfxResolutionInput')?.value,
    }));
    console.log('[playtest] Initial state:', initHud);

    // 3. Toggle Hide UI off (H) -> verify 6 inventory slots, controls gap, & OSM debug hidden
    await page.keyboard.press('KeyH');
    await page.waitForTimeout(400);
    const hudOverlap = await page.evaluate(() => {
      const c = document.getElementById('controls').getBoundingClientRect();
      const inv = document.getElementById('inventoryBar').getBoundingClientRect();
      return { controlsRight: Math.round(c.right), invLeft: Math.round(inv.left), overlapPx: Math.round(Math.max(0, c.right - inv.left)) };
    });
    console.log('[playtest] Desktop controls vs inventoryBar:', hudOverlap);
    await page.screenshot({ path: path.join(OUT_DIR, '02-hud-6slots.png') });

    // 4. Move forward with Shift+W and verify coordinates change
    const posBefore = await page.textContent('#posLabel');
    await page.keyboard.down('ShiftLeft');
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(1200);
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ShiftLeft');
    await page.waitForTimeout(400);
    const posAfter = await page.textContent('#posLabel');
    console.log(`[playtest] Movement pos: ${posBefore} -> ${posAfter}`);
    await page.screenshot({ path: 'playtest-after-move.png' });

    // 5. Key-repeat check on KeyT (hold 500ms should advance time by 1 step, not strobe!)
    const timeBefore = await page.textContent('#timeLabel');
    await page.keyboard.down('KeyT');
    await page.waitForTimeout(550);
    await page.keyboard.up('KeyT');
    await page.waitForTimeout(1300);
    const timeAfterHoldT = await page.textContent('#timeLabel');
    console.log(`[playtest] KeyT hold check: ${timeBefore} -> ${timeAfterHoldT}`);

    // Cycle to Golden Hour & Evening and capture
    for (let i = 0; i < 4; i++) {
      const label = await page.textContent('#timeLabel');
      if (label === 'Golden Hour') {
        await page.waitForTimeout(1200);
        await page.screenshot({ path: path.join(OUT_DIR, '03-golden-hour.png') });
      } else if (label === 'Night' || label === 'Evening') {
        await page.waitForTimeout(1200);
        await page.screenshot({ path: path.join(OUT_DIR, '04-evening.png') });
        break;
      }
      await page.keyboard.press('KeyT');
      await page.waitForTimeout(1350);
    }

    // 6. Escape opens Pause -> enable Bloom Glow -> Escape closes Pause!
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    const pauseCheck = await page.evaluate(() => {
      const sec = document.querySelector('#pauseMenu section');
      return {
        open: document.getElementById('pauseMenu')?.classList.contains('visible'),
        sfxVol: document.getElementById('settingAudioVolVal')?.textContent,
        scrollHeight: sec?.scrollHeight,
        clientHeight: sec?.clientHeight,
        overflows: sec ? sec.scrollHeight > sec.clientHeight + 2 : false,
      };
    });
    const pauseOpened = pauseCheck.open;
    console.log('[playtest] Pause check:', pauseCheck);
    await page.screenshot({ path: path.join(OUT_DIR, '05-pause-settings.png') });

    await page.check('#gfxBloomEnabled');
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    const pauseClosedByEsc = await page.evaluate(() => !document.getElementById('pauseMenu')?.classList.contains('visible'));
    console.log(`[playtest] Pause Escape open=${pauseOpened}, closeByEsc=${pauseClosedByEsc}`);
    await page.screenshot({ path: path.join(OUT_DIR, '06-evening-bloom.png') });

    // Disable bloom again to keep subsequent captures clean/fast
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    await page.uncheck('#gfxBloomEnabled');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);

    // 7. Mini-games modal check
    await page.keyboard.press('KeyM');
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(OUT_DIR, '07-minigames-modal.png') });
    const mgHit = await page.evaluate(() => {
      const btn = document.getElementById('mgFbBlueBtn');
      const r = btn.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return { btnTop: r.top, hitTag: hit?.tagName, hitId: hit?.id, hitClass: hit?.className, scrollTop: document.querySelector('.mg-card')?.scrollTop };
    });
    console.log('[playtest] Mini-game button hit-test:', mgHit);
    try {
      await page.click('#mgFbBlueBtn', { timeout: 5000 });
    } catch {
      // Fallback under software WebGL where backdrop-filter + scrolling stalls Playwright synthetic clicks
      await page.evaluate(() => document.getElementById('mgFbBlueBtn')?.click());
    }
    await page.waitForTimeout(500);
    await page.keyboard.press('KeyM');
    await page.waitForTimeout(250);
    try {
      await page.click('#mgFbStartMatchBtn', { timeout: 5000 });
    } catch {
      await page.evaluate(() => document.getElementById('mgFbStartMatchBtn')?.click());
    }
    await page.waitForTimeout(900);
    const mgHudText = await page.textContent('#mgHud');
    console.log('[playtest] Football HUD:', mgHudText?.trim());
    await page.screenshot({ path: path.join(OUT_DIR, '08-turf-football.png') });

    // 8. Mobile portrait (390x844) & landscape (844x390) layout checks
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const mPage = await mobileCtx.newPage();
    mPage.on('pageerror', (err) => pageErrors.push(`[mobile] ${err.message}`));
    await mPage.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
    await mPage.waitForFunction(() => window.__VPM_CAMPUS_READY === true, { timeout: 25000 });
    await mPage.waitForTimeout(900);
    await mPage.fill('#mpNameInput', 'Phone-QA');
    await mPage.click('#mpJoinButton');
    await mPage.waitForTimeout(1000);
    await mPage.click('#mobileHudRestoreBtn');
    await mPage.waitForTimeout(500);
    const portraitOverlap = await mPage.evaluate(() => {
      const b = document.getElementById('badge').getBoundingClientRect();
      const q = document.getElementById('mobileQuickBar').getBoundingClientRect();
      const inter = !(b.right <= q.left || b.left >= q.right || b.bottom <= q.top || b.top >= q.bottom);
      return { badgeBottom: Math.round(b.bottom), quickBarTop: Math.round(q.top), overlaps: inter };
    });
    console.log('[playtest] Mobile portrait badge vs quickBar:', portraitOverlap);
    await mPage.screenshot({ path: path.join(OUT_DIR, '09-mobile-portrait.png') });

    await mPage.setViewportSize({ width: 844, height: 390 });
    await mPage.waitForTimeout(600);
    const landOverlap = await mPage.evaluate(() => {
      const b = document.getElementById('badge').getBoundingClientRect();
      const q = document.getElementById('mobileQuickBar').getBoundingClientRect();
      const inter = !(b.right <= q.left || b.left >= q.right || b.bottom <= q.top || b.top >= q.bottom);
      return { badgeBottom: Math.round(b.bottom), quickBarTop: Math.round(q.top), overlaps: inter };
    });
    console.log('[playtest] Mobile landscape badge vs quickBar:', landOverlap);
    await mPage.screenshot({ path: path.join(OUT_DIR, '10-mobile-landscape.png') });
    await mobileCtx.close();

    console.log(`[playtest] Summary: console=${consoleLogs.length}, pageErrors=${pageErrors.length}, badResponses=${badResponses.length}`);
    if (pageErrors.length) console.log('[playtest] Page errors:', pageErrors);
    if (badResponses.length) console.log('[playtest] Bad responses:', badResponses);
  } finally {
    await browser.close();
    if (srv) {
      srv.kill('SIGTERM');
      await new Promise((r) => srv.once('exit', r));
    }
  }
}

main().catch((err) => {
  console.error('[playtest] FAILED:', err);
  process.exit(1);
});
