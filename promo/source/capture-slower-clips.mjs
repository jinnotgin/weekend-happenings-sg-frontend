import { chromium } from 'playwright';
import fs from 'node:fs';
const FPS = 60, SLOW = 0.5; // record at half speed, retime to real time
const b = await chromium.launch();
const only = process.argv[2];
const mobile = { viewport: { width: 390, height: 790 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const desktop = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 };
const W = (p, ms) => p.waitForTimeout(ms / SLOW);

async function clip(name, opts, fn) {
  if (only && only !== name) return;
  const ctx = await b.newContext(opts.ctx);
  const p = await ctx.newPage();
  // demo data: drop events without a thumbnail; optionally move one event to the front
  await p.route('**/events.json*', async (route) => {
    const res = await route.fetch(); let data = (await res.json()).filter((e) => e.thumbnail);
    if (opts.swap) { const [x, y] = opts.swap.map((tt) => data.findIndex((e) => e.title === tt)); if (x >= 0 && y >= 0) [data[x], data[y]] = [data[y], data[x]]; }
    await route.fulfill({ response: res, json: data });
  });
  await p.goto('http://localhost:5199/');
  await p.waitForTimeout(4500);
  const cdp = await ctx.newCDPSession(p);
  if (opts.pre) await opts.pre(p, cdp); // unrecorded warm-up
  if (opts.settle) await p.waitForTimeout(opts.settle);
  await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', { playbackRate: SLOW });
  const frames = [];
  cdp.on('Page.screencastFrame', (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 93 });
  const wall0 = Date.now() / 1000; globalThis.T0 = wall0;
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
await clip('sheet', { ctx: mobile, swap: ['Snoopy Pop-Up Library', 'Pop after Pop: Art Around Us'],
  // preload and decode every gallery photo before recording, so the first swipe doesn't wait on a download
  pre: async (p) => {
    const names = ['79d2d0a5990f48a177be6dd2-1600.webp', '79d2d0a5990f48a177be6dd2-960.webp', '79d2d0a5990f48a177be6dd2-480.webp', '1251a5bae9498d6e425ff3a3-1600.webp', '38622b7dacb43926aaf731c2-1600.webp', '45252a5b4c898b972a183f21-1600.webp', 'd6206a2a12d775e027403dd9-1600.webp'];
    await p.evaluate(async (ns) => { window.__keep = []; await Promise.all(ns.map(async (n) => { const im = new Image(); im.src = '/__data/latest/' + n; window.__keep.push(im); await im.decode().catch(() => {}); })); }, names);
  } }, async (p, cdp) => {
  await W(p, 400); await p.getByText('Snoopy Pop-Up Library', { exact: true }).first().click(); await W(p, 1500);
  await swipe(cdp, 330, 260, 60, 270); await W(p, 1400);
  await swipe(cdp, 330, 260, 60, 270); await W(p, 1400);
  await swipe(cdp, 330, 260, 60, 270); await W(p, 1200);
});
await clip('saves', { ctx: mobile }, async (p) => {
  await W(p, 600); const stars = p.locator('button[aria-label="Save"]:visible');
  // star rows 1, 3 and 4; starred rows drop out of the "Save" locator, so the indices are 0, 1, 1
  const boxes = []; for (const k of [0, 2, 3]) boxes.push(await stars.nth(k).boundingBox());
  console.log('STARS', JSON.stringify(boxes));
  await stars.nth(0).click(); await W(p, 1000); await stars.nth(1).click(); await W(p, 1000); await stars.nth(1).click(); await W(p, 1300);
  await p.locator('header a:has-text("Saved")').click(); await W(p, 2400);
});
await clip('search', { ctx: mobile }, async (p) => {
  await W(p, 500); const inp = p.locator('#event-search'); await inp.click(); await W(p, 400);
  // type one letter at a time and log the app's own result count, so the sticker can follow it exactly
  const counts = [];
  const read = () => p.evaluate(() => Number((document.body.innerText.match(/·\s*(\d+) events/) || [])[1]));
  counts.push([0, await read()]);
  for (const ch of 'Bayfront') {
    await p.keyboard.type(ch); const at = (Date.now() / 1000 - globalThis.T0) * SLOW;
    await W(p, 120); counts.push([+at.toFixed(3), await read()]); await W(p, 70);
  }
  await W(p, 2600);
  fs.writeFileSync('search_counts.json', JSON.stringify(counts)); console.log('COUNTS', JSON.stringify(counts));
});
// cursor parked in the empty side margin (no hover effects), recording starts once the page has settled
await clip('desktop', { ctx: desktop, settle: 2500, pre: async (p) => { await p.mouse.move(40, 700); } }, async (p) => {
  await W(p, 1300);
  await smoothScroll(p, 640, 2000); await W(p, 700);
  await smoothScroll(p, 640, 2000); await W(p, 900);
});
await b.close();
