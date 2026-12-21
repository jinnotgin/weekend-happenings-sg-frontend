import fs from 'node:fs';
const SR = 44100, DUR = 54.8, N = Math.floor(SR * DUR);
const L = new Float32Array(N), R = new Float32Array(N);
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const add = (i, v, pan = 0) => { if (i >= 0 && i < N) { L[i] += v * (1 - pan) ; R[i] += v * (1 + pan); } };
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const BPM = 104, B = 60 / BPM;

function tone(t0, f, d, amp, { type = 'pluck', pan = 0, a = 0.005 } = {}) {
  const s0 = Math.floor(t0 * SR), n = Math.floor(d * SR);
  for (let k = 0; k < n; k++) {
    const t = k / SR; const env = Math.min(1, t / a) * (type === 'pad' ? Math.min(1, (d - t) / 0.6) : Math.exp(-t * (type === 'bell' ? 3.2 : 6)));
    let v = Math.sin(2 * Math.PI * f * t);
    if (type === 'pluck') v += 0.35 * Math.sin(4 * Math.PI * f * t) * Math.exp(-t * 10);
    if (type === 'bell') v += 0.4 * Math.sin(2 * Math.PI * f * 2.76 * t) * Math.exp(-t * 6) + 0.2 * Math.sin(2 * Math.PI * f * 5.4 * t) * Math.exp(-t * 9);
    if (type === 'pad') v = 0.6 * Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(2 * Math.PI * f * 1.003 * t) + 0.15 * Math.sin(4 * Math.PI * f * t);
    add(s0 + k, v * env * amp, pan);
  }
}
function kick(t0, amp = .55) { const s0 = Math.floor(t0 * SR); let ph = 0; for (let k = 0; k < SR * .35; k++) { const t = k / SR; const f = 48 + 110 * Math.exp(-t * 30); ph += 2 * Math.PI * f / SR; add(s0 + k, Math.sin(ph) * Math.exp(-t * 9) * amp); } }
function noise(t0, d, amp, decay, hp = 0.8, pan = 0) { const s0 = Math.floor(t0 * SR); let prev = 0, lp = 0; for (let k = 0; k < SR * d; k++) { const t = k / SR; const x = rnd(); const h = x - prev * hp; prev = x; add(s0 + k, h * Math.exp(-t * decay) * amp, pan); } }
function whoosh(t0, d, amp = .18) { const s0 = Math.floor(t0 * SR), n = Math.floor(d * SR); let lp = 0; for (let k = 0; k < n; k++) { const p = k / n; const env = Math.sin(Math.PI * p) ** 2; const c = 0.02 + 0.25 * p; lp += c * (rnd() - lp); add(s0 + k, lp * env * amp * 3, (p - .5) * .6); } }
function blip(t0, f0, f1, d, amp) { const s0 = Math.floor(t0 * SR); let ph = 0; for (let k = 0; k < SR * d; k++) { const t = k / SR; const f = f0 + (f1 - f0) * Math.min(1, t / d); ph += 2 * Math.PI * f / SR; add(s0 + k, Math.sin(ph) * Math.exp(-t * 18) * amp); } }

const T = { b1: .5, b2: 1.5, b3: 2.45, typing: 3.3, link: 4.35, fly: 6.8, draw: 7.55, drop: 8.15, word: 8.95, sheet: 12.1, desk: 37.7, finale: 42.2, end: 49.1 };
const FEAT_IN = [12.65, 19.45, 26.05, 32.65], SWITCH = [19, 25.6, 32.2];
const CH = [[62, 66, 69, 74], [59, 62, 66, 71], [55, 59, 62, 67], [57, 61, 64, 69]];
const BASS = [38, 35, 43, 45];
const bars = Math.ceil(DUR / (4 * B));
const inBeat = (t) => (t >= T.sheet && t < T.finale - .2) || (t >= T.finale && t < T.end);
for (let bar = 0; bar < bars; bar++) {
  const t0 = bar * 4 * B; const ch = CH[bar % 4];
  for (let s = 0; s < 8; s++) {
    const t = t0 + s * B / 2; if (t > DUR - .3) break;
    if (t >= T.finale - .2 && t < T.finale) continue;
    const quiet = t < T.sheet || t >= T.end;
    tone(t, mtof(ch[[0, 2, 1, 3, 2, 1, 3, 2][s]] + 12), .45, quiet ? .065 : .08, { pan: s % 2 ? .3 : -.3 });
  }
  for (let q = 0; q < 4; q++) { const t = t0 + q * B; if (!inBeat(t)) continue; kick(t, .38); noise(t + B / 2, .06, .045, 60, .95, .2); if (q % 2) noise(t, .18, .08, 22, .6); }
  if (inBeat(t0)) { tone(t0, mtof(BASS[bar % 4]), 4 * B * .9, .16, { a: .01 }); tone(t0 + 2.5 * B, mtof(BASS[bar % 4]), B, .1); }
  tone(t0, mtof(ch[0]), 4 * B, inBeat(t0) ? .03 : .05, { type: 'pad', a: .4 });
  if (t0 >= T.end - 1) tone(t0, mtof(ch[2] + 12), 4 * B, .025, { type: 'pad', a: .5 });
}
// chat
[T.b1, T.b2, T.b3].forEach(t => blip(t, 700, 1100, .12, .22));
for (let k = 0; k < 5; k++) noise(T.typing + .05 + k * .2, .03, .04, 120, .9);
blip(T.link, 520, 1300, .2, .26);
// logo reveal
whoosh(T.fly - .1, 1.0, .24);
noise(T.draw, .6, .05, 5, .3);
blip(T.drop, 1400, 500, .2, .2);                 // dot falling
kick(T.drop + .28, .7); noise(T.drop + .28, .5, .09, 6, .5); // landing thump
[74, 78, 81, 86].forEach((m, i) => tone(T.drop + .3 + i * .04, mtof(m), 1.8, .07, { type: 'bell' }));
for (let i = 0; i < 3; i++) blip(T.word + .35 + i * .1, 900 + i * 120, 1200 + i * 120, .06, .035); // doodles ease in
[.75, 1.2, 1.65].forEach((o, k) => blip(T.link + o, 700 + k * 120, 1100 + k * 120, .08, .11)); // reactions pop in
for (let i = 0; i < 14; i++) blip(T.word + i * .04, 1200 + i * 25, 1500 + i * 25, .03, .035);
whoosh(T.sheet - .15, 1.0, .22);
// features
FEAT_IN.forEach(t => tone(t, mtof(81), 1.0, .07, { type: 'bell' }));
tone(T.desk + .2, mtof(86), 1.0, .06, { type: 'bell' });
[...SWITCH, T.desk].forEach(t => whoosh(t, 1.0, .17));
[.66, 1.7, 2.74].forEach((o, k) => { blip(25.85 + o, 600, 1400, .16, .22); tone(25.9 + o, mtof(83 + k * 4), .5, .06, { type: 'bell' }); });
blip(25.85 + 4.1, 900, 1000, .05, .12);
for (let k = 0; k < 8; k++) noise(32.45 + .96 + k * .2, .025, .07, 160, .95, .4);
// finale
whoosh(T.finale - .2, .8, .25); kick(T.finale, .6); noise(T.finale, .5, .08, 6, .5);
{ let t = T.finale + .95, d = .44; for (let k = 0; k < 13; k++) { blip(t, 900 + k * 60, 1200 + k * 60, .05, .1); if (k < 10) noise(t, .07, .06, 45, .5, (k % 2 ? .3 : -.3)); t += d; d *= .85; }
  const stop = t; kick(stop, .65); noise(stop, .4, .07, 7, .5); [74, 78, 81, 86].forEach((m, i) => tone(stop + i * .03, mtof(m), 1.6, .07, { type: 'bell' })); noise(stop + .3, .35, .06, 8, .3); }
// end card
whoosh(T.end - .1, .8, .18); noise(T.end + .45, .6, .05, 5, .3); blip(T.end + 1.05, 1400, 500, .2, .18); kick(T.end + 1.3, .5);
tone(T.end + 1.32, mtof(86), 1.6, .08, { type: 'bell' });
blip(T.end + 1.6, 700, 1100, .12, .2); blip(T.end + 2.4, 800, 1250, .12, .2); blip(T.end + 3.5, 500, 1500, .22, .25);
// master: fade + soft clip
const fadeIn = .3, fadeOut = 2.2;
const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { const t = i / SR; const g = Math.min(1, t / fadeIn, (DUR - t) / fadeOut); const c = (x) => Math.max(-32767, Math.min(32767, Math.round(Math.tanh(x * g * 1.1) * 30000))); buf.writeInt16LE(c(L[i]), 44 + i * 4); buf.writeInt16LE(c(R[i]), 46 + i * 4); }
fs.writeFileSync('music3.wav', buf); console.log('ok');
