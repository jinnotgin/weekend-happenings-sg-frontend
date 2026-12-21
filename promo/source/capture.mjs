import { chromium } from 'playwright';
import fs from 'node:fs';
const FPS = 60, SLOW = 0.5; // record at half speed, retime to real time
const b = await chromium.launch();
const only = process.argv[2];
const mobile = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const desktop = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 };
const W = (p, ms) => p.waitForTimeout(ms / SLOW);

async function clip(name, opts, fn) {
  if (only && only !== name) return;
  const ctx = await b.newContext(opts.ctx);
  const p = await ctx.newPage();
  await p.goto('http://localhost:5199/');
  await p.waitForTimeout(4500);
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', { playbackRate: SLOW });
  const frames = [];
  cdp.on('Page.screencastFrame', (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 93 });
  const wall0 = Date.now() / 1000;
  await fn(p, cdp);
  const wall = Date.now() / 1000 - wall0;
  await cdp.send('Page.stopScreencast');
  await ctx.close();
  const dir = `clips60/${name}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const start = frames[0].t, n = Math.floor(wall * SLOW * FPS);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = start + i / FPS / SLOW;
    while (j + 1 < frames.length && frames[j + 1].t <= t) j++;
    fs.writeFileSync(`${dir}/${String(i).padStart(4, '0')}.jpg`, Buffer.from(frames[j].data, 'base64'));
  }
  console.log(name, n, 'out frames,', (frames.length / (wall * SLOW)).toFixed(0), 'unique fps (real-time)');
}
async function swipe(cdp, x1, y1, x2, y2, steps = 24, dur = 260) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y: y1 }] });
  for (let i = 1; i <= steps; i++) { const k = i / steps; await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x1 + (x2 - x1) * k, y: y1 + (y2 - y1) * k }] }); await new Promise(r => setTimeout(r, dur / SLOW / steps)); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
async function smoothScroll(p, total, ms) { const steps = Math.round(ms / SLOW / 16); for (let i = 0; i < steps; i++) { const k = (1 - Math.cos(Math.PI * (i + 1) / steps)) / 2 - (1 - Math.cos(Math.PI * i / steps)) / 2; await p.mouse.wheel(0, total * k); await p.waitForTimeout(16); } }

await clip('feed', { ctx: mobile }, async (p) => { await W(p, 500); await smoothScroll(p, 900, 3200); await W(p, 500); });
await clip('sheet', { ctx: mobile }, async (p, cdp) => {
  await W(p, 400); await p.mouse.click(200, 795); await W(p, 1300);
  await swipe(cdp, 330, 260, 60, 270); await W(p, 900);
  await swipe(cdp, 330, 260, 60, 270); await W(p, 900);
});
await clip('saves', { ctx: mobile }, async (p) => {
  await W(p, 500); const stars = p.locator('button[aria-label="Save"]');
  await stars.nth(0).click(); await W(p, 650); await stars.nth(1).click(); await W(p, 650); await stars.nth(2).click(); await W(p, 900);
  await p.locator('header a:has-text("Saved")').click(); await W(p, 2000);
});
await clip('search', { ctx: mobile }, async (p) => {
  await W(p, 400); const inp = p.locator('#event-search'); await inp.click(); await W(p, 300);
  await inp.pressSequentially('Bayfront', { delay: 140 / SLOW }); await W(p, 1500);
});
await clip('desktop', { ctx: desktop }, async (p) => {
  await p.mouse.move(700, 600); await W(p, 300);
  await p.mouse.move(1085, 200, { steps: 40 }); await W(p, 1200);
  await p.mouse.move(700, 650, { steps: 30 }); await W(p, 300);
  await smoothScroll(p, 420, 1400); await W(p, 400);
});
await b.close();
