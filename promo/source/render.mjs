import { chromium } from 'playwright';
import fs from 'node:fs';
const mode = process.argv[2] || 'preview';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('file://' + process.cwd() + '/' + (process.env.COMP || 'comp.html') + '');
await p.evaluate(() => window.ready);
if (mode === 'preview') {
  const ts = process.argv.slice(3).map(Number);
  fs.mkdirSync('prev', { recursive: true });
  for (const t of ts) { await p.evaluate(t => renderAt(t), t); await p.screenshot({ path: `prev/t${t}.jpg`, type: 'jpeg', quality: 80 }); }
} else {
  const FPS = Number(process.env.FPS || 30), DUR = Number(process.argv[3] || 45.5);
  fs.rmSync('frames', { recursive: true, force: true }); fs.mkdirSync('frames');
  for (let i = 0; i < Math.round(DUR * FPS); i++) {
    await p.evaluate(t => renderAt(t), i / FPS);
    await p.screenshot({ path: `frames/${String(i).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 94 });
    if (i % 150 === 0) console.log('frame', i);
  }
}
await b.close();
