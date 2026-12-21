import { chromium } from 'playwright';
const [a, z] = process.argv.slice(2).map(Number);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.goto('file://' + process.cwd() + '/' + (process.env.COMP || 'comp.html') + ''); await p.evaluate(() => window.ready);
for (let i = a; i <= z; i++) { await p.evaluate(t => renderAt(t), i / Number(process.env.FPS || 30)); await p.screenshot({ path: `frames/${String(i).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 94 }); }
await b.close();
