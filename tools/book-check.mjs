// Checks the book of spells (src/book.js) in the sandbox, by the keys and the mouse and then by a pretend controller.
// There are not yet more spells than keys, nor more than a page of them, and the book is made for when there are: so
// it is looked at here with the staff left eight keys and four spells to a page (?keys=8&leaf=4), and then as the
// game has it. That Tab brings it up and all but stops the world; that his list holds every spell, so many to a
// page, and those carried hang under the book on ribbons, each with its key; that the point of light is moved by the
// mouse and his study is of what it is on, in his own hand, with its circle, his drawing and his margins; that the
// wheel and a click at the list's foot turn the page and take nothing; that a number key ties the spell pointed at to
// that key, and two carried change places; that a spell with no key, taken up (by a click, by a press carried to a
// key, or by letting Tab go on it), brings up the wheel of keys to ask which, and a key clicked or pressed ties it
// there and takes it up, and a click away, the right button or Tab is never mind; that the right button held on a
// spell holds that wheel up, and the light flicked to a key and let go ties it there with the book left open; that
// what is carried has its key on its bead in his list, and nothing else is hung there; that the keys and the wheel
// in play go by what is carried; that Tab, the right button and a menu put it away with nothing taken; that the book
// is the same book in a smaller window; that every spell of the game's own has his drawing, and one without has a
// word instead; that what is carried is kept from one visit to the next; and, on a pad, that a shoulder struck is a
// step and held on is the book, the right stick points, the d-pad turns the page, a trigger held on a spell is the
// wheel of keys, and where that wheel asks, the stick toward a key and the bottom button is yes, and the right
// button never mind.
//   node tools/book-check.mjs [--stills] [--size 1600x900]
// Serves dist/ itself, headless and muted. Stills go to shots/book-*.jpg. `CHROME` names the browser to use, and
// `ANGLE` how it draws (d3d11 as a rule; gl on Linux).
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';

guard(chromium);
const here = resolve(fileURLToPath(import.meta.url), '..', '..'), root = resolve(here, 'dist'), out = resolve(here, 'shots');
const args = process.argv.slice(2), flag = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const stills = args.includes('--stills'), [W, H] = flag('size', '1600x900').split('x').map(Number);
if (stills) mkdirSync(out, { recursive: true });
const types = { '.webp': 'image/webp', '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.ogg': 'audio/ogg', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.ttf': 'font/ttf', '.txt': 'text/plain' };
const server = createServer((req, res) => {
  let file = normalize(join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!file.startsWith(root) || !existsSync(file)) return void res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
  createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/?sandbox&nomusic`, FEW = '&keys=8&leaf=4';
const b = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', `--use-angle=${process.env.ANGLE ?? 'd3d11'}`, '--enable-gpu', '--enable-unsafe-webgpu'] });
let bad = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`); if (!ok) bad++; };
const B = { south: 0, east: 1, west: 2, north: 3, l1: 4, r1: 5, l2: 6, r2: 7, start: 9, left: 14, right: 15 };
// (what a keyboard calls the keys spells are carried on, in their order)
const CODES = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'];
const errors = (page) => page.on('pageerror', (e) => { console.log('pageerror', e.message.slice(0, 300)); bad++; });
const begin = async (page, url, by) => { await page.goto(url); await page.waitForFunction(() => window.lab?.ready, null, { timeout: 180000 }); await page.waitForTimeout(300); await by(); await page.waitForTimeout(1500); };
// what the page says of itself
const state = (page) => page.evaluate(() => {
  const L = window.lab, K = L.book, S = L.spells, R = document.querySelector('#book .pg.r'), notes = [...(R?.querySelectorAll('.note') ?? [])].filter((n) => !n.hidden);
  return {
    shown: K.shown, sticky: K.sticky, at: K.at, pace: K.pace, leaf: K.leaf, leaves: K.leaves, hand: S.selected, bar: [...S.bar], yaw: L.walker.yaw, now: L.air.uniforms.uNow.value, thrown: S.busy, holding: S.cast.holding,
    // his study: the name at its head, what it does and how, his margins, which ribbon, his drawing, the circle
    name: R?.querySelector('.h')?.textContent ?? '', says: R?.querySelector('.says')?.textContent ?? '', how: R?.querySelectorAll('.how > div').length ?? 0, notes: notes.length,
    ribbon: notes.some((n) => n.textContent === 'tied to ribbon') ? R.querySelector('.num')?.textContent ?? '' : '', undrawn: notes.some((n) => n.textContent.startsWith('(not drawn yet')),
    drawn: Boolean(R?.querySelector('img.drawing')?.naturalWidth), circle: (R?.querySelector('.circle canvas')?.width ?? 0) > 0,
    // his list, and those on their ribbons
    ents: [...document.querySelectorAll('#book .ent .nm')].map((n) => n.textContent), ringed: document.querySelector('#book .ent.on .nm')?.textContent ?? '', ways: [...document.querySelectorAll('#book .leafward')].map((e) => Number(e.dataset.by)),
    hangs: document.querySelectorAll('#book .hang').length, low: [...document.querySelectorAll('#book .hang')].findIndex((h) => h.classList.contains('on')), beads: [...document.querySelectorAll('#book .hang .spell i')].map((i) => i.textContent).join(''),
    hangArt: [...document.querySelectorAll('#book .hang .spell img')].map((m) => m.getAttribute('src')), tip: document.querySelector('#book .tip')?.textContent ?? '',
    // his hand (the face) and his letters (the runes as he writes them)
    quill: [...document.fonts].some((f) => f.family.replace(/['"]/g, '') === 'Small Magic Hand' && f.status === 'loaded'), penned: K.penned, lines: document.querySelectorAll('#book canvas.runes').length,
    wide: document.querySelector('#book .nb')?.getBoundingClientRect().width ?? 0,
    // which of his list have a key on their bead (the carried), and the wheel of keys: its keys, whether it is up, whether it asks and waits, the key the light is on, what its slip says
    marks: [...document.querySelectorAll('#book .ent')].filter((e) => e.querySelector('.spell i')?.textContent).map((e) => e.querySelector('.nm').textContent), keys: [...document.querySelectorAll('#book .ent .spell i')].map((i) => i.textContent).join(''), hung: document.querySelectorAll('#book .ent .rib, #book .stain').length,
    wheelKeys: [...document.querySelectorAll('#book .wheel .key')].map((k) => k.textContent).join(''), stones: document.querySelectorAll('#book .wheel .stone').length,
    pointed: K.pointed, wheeled: K.wheeled, asking: K.asking, picked: K.picked, rise: L.walker.vel.y, speed: Math.hypot(L.walker.vel.x, L.walker.vel.z), slip: [...document.querySelectorAll('#book .wheel .slip .note')].map((n) => n.textContent).join(' ').trim(),
    menu: !document.getElementById('lobby').hidden && !document.getElementById('lobby').classList.contains('gone'), bar0: getComputedStyle(document.getElementById('spells')).visibility,
    hud: [...document.querySelectorAll('#spells .spell img')].map((m) => m.getAttribute('src')), hudKeys: [...document.querySelectorAll('#spells .spell i')].map((i) => i.textContent).join(''),
  };
});
// The point of light moved onto a thing in the book: a spell of his list by its name (the page turned by the wheel
// until it is on it: on through the pages, and then back through them), a ribbon ("key 3"), or a way on or back at
// the list's foot ("on", "back"). Says whether it got there.
const onto = async (page, name) => {
  const key = /^key (\d+)$/.exec(name);
  let way = 1;
  for (let turn = 0; turn < 16; turn++) {
    const where = await page.evaluate(([name, key]) => {
      const K = window.lab.book;
      const el = key ? document.querySelectorAll('#book .hang .spell')[Number(key) - 1] : name === 'on' || name === 'back' ? document.querySelector(`#book .leafward[data-by="${name === 'on' ? 1 : -1}"]`)
        : [...document.querySelectorAll('#book .ent')].find((c) => c.querySelector('.nm').textContent === name)?.querySelector('.spell');
      if (!el) return key || name === 'on' || name === 'back' ? 'none' : `leaf ${K.leaf} of ${K.leaves}`;
      const r = el.getBoundingClientRect(), at = K.point;
      window.dispatchEvent(new MouseEvent('mousemove', { movementX: Math.round(r.left + r.width / 2 - at.x), movementY: Math.round(r.top + r.height / 2 - at.y) }));
      return 'there';
    }, [name, key?.[1] ?? null]);
    if (where === 'there') { await page.waitForTimeout(350); return true; }
    if (where === 'none') return false;
    const [, leaf, leaves] = /leaf (\d+) of (\d+)/.exec(where).map(Number);
    if (way > 0 && leaf >= leaves - 1) way = -1; else if (way < 0 && leaf <= 0) way = 1;
    await page.mouse.wheel(0, way * 100); await page.waitForTimeout(260);
  }
  return false;
};
const art = (src) => Number(/(\d+)\.webp$/.exec(src)?.[1] ?? 0);
// The light flicked from the middle of the wheel of keys toward a key (`slot`: which, as the bar counts them; the first is at the wheel's head, and on round as a clock goes).
const flick = (page, slot, far = 11) => page.evaluate(([slot, far]) => { const n = document.querySelectorAll('#book .wheel .stone').length, u = document.querySelector('#book .nb').getBoundingClientRect().width / 157, a = ((-90 + slot * (360 / n)) * Math.PI) / 180; window.dispatchEvent(new MouseEvent('mousemove', { movementX: Math.round(Math.cos(a) * far * u), movementY: Math.round(Math.sin(a) * far * u) })); }, [slot, far]);
// The light moved onto a key of the wheel of keys, wherever it was.
const toKey = (page, slot, far = 11) => page.evaluate(([slot, far]) => { const K = window.lab.book, n = document.querySelectorAll('#book .wheel .stone').length, u = document.querySelector('#book .nb').getBoundingClientRect().width / 157, w = document.querySelector('#book .wheel').getBoundingClientRect(), a = ((-90 + slot * (360 / n)) * Math.PI) / 180, at = K.point; window.dispatchEvent(new MouseEvent('mousemove', { movementX: Math.round(w.left + Math.cos(a) * far * u - at.x), movementY: Math.round(w.top + Math.sin(a) * far * u - at.y) })); }, [slot, far]);
// The light moved off every spell, onto the bare paper of the right-hand page.
const off = (page) => page.evaluate(() => { const at = window.lab.book.point; window.dispatchEvent(new MouseEvent('mousemove', { movementX: Math.round(innerWidth * 0.66 - at.x), movementY: Math.round(innerHeight * 0.3 - at.y) })); });
try {
  // ---- by the keys and the mouse, the staff left eight keys and four spells to a page: three spells have no key, and the list is three pages ----
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  errors(p);
  // (and his drawing of Zenith kept from this page, to see a spell he has not drawn)
  await p.route('**/book/study-zenith.webp', (r) => r.abort());
  const shot = async (name, page = p) => { if (stills) await page.screenshot({ path: join(out, `book-${name}.jpg`), quality: 92 }); };
  await begin(p, `${base}&nopad${FEW}`, () => p.mouse.click(W / 2, H / 2));
  let s = await state(p);
  const all = await p.evaluate(() => window.lab.book.leaves);
  check(s.leaves === 3 && s.hangs === 8 && s.beads === '12345678' && s.hudKeys === '12345678', `with eight keys and four to a page the book has ${all} pages to its list, and the eight carried hang on ribbons, keyed ${s.beads}, as the bar has them`);
  check(!s.shown && s.pace > 0.99, 'it is not up until it is asked for, and the world goes at its own pace');
  check(s.quill && s.penned, 'his hand has come (the face), and the runes are written with his pen');

  await p.keyboard.down('Tab'); await p.waitForTimeout(60); await p.keyboard.up('Tab'); await p.waitForTimeout(700);
  s = await state(p);
  const later = await (async () => { await p.waitForTimeout(500); return state(p); })();
  check(s.shown && s.sticky && s.name === 'Fire' && s.ringed === 'Fire' && s.low === 0, `Tab struck brings it up, and it stays up: his study is of the spell in hand (${s.name}), ringed in his list, its ribbon hanging lowest`);
  check(s.ents.length === 4 && s.ents[0] === 'Fire' && s.leaf === 0 && s.ways.join() === '1', `his list is open at its first page, four spells to it (${s.ents.join(', ')}), with a way on at its foot`);
  check(s.marks.length === 4 && s.keys === '1234' && s.hung === 0, `those carried have their keys on their beads in his list (${s.keys}), and nothing else is hung or ringed on the page`);
  check(s.pace < 0.08 && later.now - s.now < 0.06, `the world all but stops under it (${(later.now - s.now).toFixed(3)} s of its time in half a second)`);
  check(s.bar0 === 'hidden' && s.tip.length > 0, `the spell bar is put away while it is up, and how to choose is said ("${s.tip}")`);
  await p.waitForFunction(() => document.querySelector('#book img.drawing')?.naturalWidth > 0, null, { timeout: 5000 }).catch(() => {});
  s = await state(p);
  check(s.says.length > 20 && s.how >= 2 && s.circle && s.drawn && !s.undrawn && s.notes >= 8 && s.lines >= 3 && s.ribbon === '1', `his study says what it does and how (${s.how} steps), with its circle, his drawing, his margins (${s.notes} scrawls, ${s.lines} lines of his own letters), and its ribbon (${s.ribbon})`);
  await shot('1-open');

  // the wheel turns the page of his list, and takes nothing
  await p.mouse.wheel(0, 100); await p.waitForTimeout(300);
  s = await state(p);
  check(s.leaf === 1 && s.ents.length === 4 && !s.ents.includes('Fire') && s.hand === 0 && s.ways.join() === '-1,1', `the wheel turns the page (to ${s.leaf + 1}: ${s.ents[0]} and on), there are ways back and on at its foot, and no spell is changed`);
  await p.mouse.wheel(0, -100); await p.waitForTimeout(300);
  check((await state(p)).leaf === 0, 'and the wheel the other way turns it back');
  check(await onto(p, 'Zenith'), 'the point of light is moved onto a spell on the last page (the pages turned to it)');
  s = await state(p);
  check(s.name === 'Zenith' && s.ringed === 'Zenith' && s.says.length > 20 && s.hand === 0 && !s.bar.includes(s.at) && s.ribbon === '' && s.marks.length === 0 && s.ways.join() === '-1', `his study is of that now: ${s.name}; it is not carried (no ribbon, and no key on its bead, nor on its neighbours'), and not in hand yet`);
  check(s.undrawn && !s.drawn && s.circle && s.notes >= 8, 'a spell he has not drawn (its picture is kept from this page) has its circle and his margins, and a word where the drawing would be');
  check(Math.abs(s.yaw - later.yaw) < 1e-6, 'the view holds still while it is pointed in');
  await shot('2-last-page');
  const zen = s.at, bar0 = s.bar;
  // a click on a spell that is not carried: it has no key to be taken up by, and the wheel of keys asks which
  const click = async (button = 'left') => { await p.mouse.down({ button }); await p.waitForTimeout(110); await p.mouse.up({ button }); await p.waitForTimeout(350); };
  await click();
  s = await state(p);
  check(s.shown && s.asking && s.picked === -1 && s.at === zen && s.hand === 0 && s.bar.join() === bar0.join() && /which key/.test(s.slip) && s.stones === 8 && s.wheelKeys === '12345678', `a click on a spell that is not carried takes nothing yet: the wheel of keys comes up round it, a key to each of the eight, and asks which ("${s.tip}")`);
  await shot('3-asked');
  // (a click away from the wheel, and the right button, are never mind: the book, left up, stays)
  await off(p); await p.waitForTimeout(150);
  const away = (await state(p)).picked;
  await click();
  s = await state(p);
  check(away === -1 && s.shown && !s.wheeled && s.hand === 0 && s.bar.join() === bar0.join() && s.pointed === zen, 'a click away from the wheel is never mind: nothing is tied or taken, the book stays up, and the light is back on the spell');
  await click(); await toKey(p, 2); await p.waitForTimeout(150);
  const asked3 = await state(p);
  await click('right');
  s = await state(p);
  check(asked3.asking && asked3.picked === 2 && s.shown && !s.wheeled && s.bar.join() === bar0.join(), 'and so is the right button, even with the light on a key');
  // (and a key of it clicked is the answer)
  await click(); await toKey(p, 0); await p.waitForTimeout(200);
  const on1 = await state(p);
  await p.mouse.down(); await p.waitForTimeout(350); const mid = await state(p); await p.mouse.up(); await p.waitForTimeout(600);
  s = await state(p);
  check(on1.asking && on1.picked === 0 && /on 1\./.test(on1.slip) && on1.slip.includes('Fire comes off'), `asked again, the light on the first key, the slip says what will come off ("${on1.slip}")`);
  check(!s.shown && s.hand === zen && s.bar[0] === zen && !s.bar.includes(0) && s.bar.length === 8, 'a click on that key ties the spell there and takes it up: it is in hand, on that key, and the book is shut');
  check(!mid.holding && s.thrown === 0, 'and no click of these is a cast');
  check(s.hud.length === 8 && art(s.hud[0]) === art(s.hangArt[0]) && art(s.hud[0]) === 11 && s.bar0 === 'visible', 'the spell bar is back, with it on its first key, as its ribbon has it');
  check(s.pace > 0.95, `and the world goes on (pace ${s.pace.toFixed(2)})`);

  // in play: the keys and the wheel go by what is carried
  await p.keyboard.press('Digit2'); await p.waitForTimeout(200);
  const two = (await state(p)).hand;
  await p.keyboard.press('Digit1'); await p.waitForTimeout(200);
  s = await state(p);
  check(two === 1 && s.hand === zen, 'in play, 2 is Frost still and 1 is the spell just taken');
  await p.mouse.wheel(0, -100); await p.waitForTimeout(200);
  s = await state(p);
  check(s.hand === s.bar[s.bar.length - 1], 'and the wheel goes round those carried, not every spell there is');
  await p.keyboard.press('Minus'); await p.waitForTimeout(200);
  check((await state(p)).hand === s.hand, 'and a key the staff has not got calls nothing');
  await p.keyboard.press('Digit1'); await p.waitForTimeout(200);

  // a number key ties the spell pointed at to that key; two carried change places
  await p.keyboard.press('Tab'); await p.waitForTimeout(600);
  s = await state(p);
  check(s.shown && s.leaf === 2 && s.name === 'Zenith', 'opened again, the list is at the page of the spell in hand');
  await onto(p, 'Fire');
  const fire = (await state(p)).at;
  await p.keyboard.press('Digit3'); await p.waitForTimeout(300);
  s = await state(p);
  check(s.shown && s.bar[2] === fire && !s.bar.includes(2) && s.hand === zen && s.ribbon === '3', 'in the book, 3 ties the spell pointed at to that key: Fire is on 3 (his study says so), Wind is carried no longer, and the book stays up');
  await shot('4-tied');
  await onto(p, 'key 5');
  const five = (await state(p)).at;
  const six = (await state(p)).bar[5];
  await p.keyboard.press('Digit6'); await p.waitForTimeout(300);
  s = await state(p);
  check(s.bar[5] === five && s.bar[4] === six, 'a spell that is carried, tied to another key, changes places with what was there');

  // a click on the way on turns the page, and takes nothing
  await onto(p, 'Fire');
  check(await onto(p, 'on'), 'the point of light is moved onto the way on, at the foot of his list');
  const hand0 = (await state(p)).hand;
  await click();
  s = await state(p);
  check(s.shown && s.leaf === 1 && s.hand === hand0, 'a click there turns the page: the book stays up, and nothing is taken');
  await onto(p, 'back');
  await click();
  check((await state(p)).leaf === 0, 'and a click on the way back turns it back');

  // the wheel of keys held up: the right button held on a spell, the light flicked to a key, and let go
  await onto(p, 'Wind');
  const wind = (await state(p)).at, before = (await state(p)).bar;
  await p.mouse.down({ button: 'right' }); await p.waitForTimeout(350);
  s = await state(p);
  check(s.shown && s.wheeled && !s.asking && s.picked === -1 && s.name === 'Wind' && !s.bar.includes(wind), 'the right button held on a spell holds the wheel of keys up round it, the light on no key yet');
  await flick(p, 4); await p.waitForTimeout(250);
  s = await state(p);
  check(s.picked === 4 && s.at === wind && /on 5\./.test(s.slip) && s.slip.includes('comes off'), `flicked toward the fifth key the light is on it, and the slip says what will come off ("${s.slip}")`);
  await onto(p, 'Fire');
  check((await state(p)).at === wind, 'while the wheel is up his list is not pointed in: the light gone over another spell changes nothing');
  await toKey(p, 4); await p.waitForTimeout(250);
  await shot('5-wheel');
  await p.mouse.up({ button: 'right' }); await p.waitForTimeout(450);
  s = await state(p);
  check(s.shown && !s.wheeled && s.bar[4] === wind && !s.bar.includes(before[4]) && s.ribbon === '5' && s.marks.includes('Wind'), 'let go, the spell is tied to that key: what was there is carried no longer, his study and his list say so, and the book stays up');
  check(s.pointed === wind, 'and the light is back on the spell it was tied from');
  // (one that is carried, sent to another key: they change places)
  await p.mouse.down({ button: 'right' }); await p.waitForTimeout(300); await flick(p, 1); await p.waitForTimeout(250);
  const sent = await state(p);
  await p.mouse.up({ button: 'right' }); await p.waitForTimeout(450);
  s = await state(p);
  check(/goes to 5\./.test(sent.slip) && s.bar[1] === wind && s.bar[4] === before[1], `a carried one sent to another key changes places with what was there ("${sent.slip}")`);
  // (held and let go with no flick: nothing is tied)
  await p.mouse.down({ button: 'right' }); await p.waitForTimeout(300); const still = await state(p); await p.mouse.up({ button: 'right' }); await p.waitForTimeout(350);
  s = await state(p);
  check(still.wheeled && !s.wheeled && s.shown && s.bar.join() === still.bar.join(), 'held and let go with the light in its middle, nothing is tied, and the book stays up');
  // (a number key while the wheel is up ties at once)
  await p.mouse.down({ button: 'right' }); await p.waitForTimeout(300); await p.keyboard.press('Digit8'); await p.waitForTimeout(300);
  s = await state(p);
  check(!s.wheeled && s.bar[7] === wind && s.shown, 'a number key with the wheel up ties at once, and the wheel is put away');
  await p.mouse.up({ button: 'right' }); await p.waitForTimeout(200);

  // (pressed on a spell with no key, carried to a key and let go: asked and answered in the one move)
  await onto(p, 'Gather');
  const gather = (await state(p)).at;
  await p.mouse.down(); await p.waitForTimeout(200); await toKey(p, 6); await p.waitForTimeout(200);
  const carried = await state(p);
  await p.mouse.up(); await p.waitForTimeout(500);
  s = await state(p);
  check(carried.asking && carried.picked === 6 && !s.shown && s.hand === gather && s.bar[6] === gather && s.thrown === 0, 'pressed on a spell with no key, carried to a key and let go, it is tied there and taken up in the one move');
  const held = gather;
  await p.keyboard.press('Tab'); await p.waitForTimeout(600);

  // the same book in a smaller window
  const wide0 = (await state(p)).wide;
  await p.setViewportSize({ width: 1120, height: 840 }); await p.waitForTimeout(500);
  await onto(p, 'Time');
  s = await state(p);
  check(s.shown && s.name === 'Time' && s.wide < wide0 && s.wide <= 1120, `in a narrower window the book is smaller (${Math.round(wide0)} to ${Math.round(s.wide)} across) and is pointed in as before (${s.name})`);
  await shot('6-narrow');
  await p.setViewportSize({ width: W, height: H }); await p.waitForTimeout(500);

  // put away with nothing taken: by Tab, by the right button, by a menu
  await onto(p, 'key 8');
  await p.keyboard.press('Tab'); await p.waitForTimeout(500);
  s = await state(p);
  check(!s.shown && s.hand === held, 'left up, the book is shut by Tab, and nothing is taken');
  await p.keyboard.press('Tab'); await p.waitForTimeout(500);
  await onto(p, 'key 7'); await off(p); await p.waitForTimeout(200);
  const bare = (await state(p)).pointed;
  await p.mouse.down({ button: 'right' }); await p.waitForTimeout(80); await p.mouse.up({ button: 'right' }); await p.waitForTimeout(500);
  s = await state(p);
  check(bare === -1 && !s.shown && s.hand === held, 'the right button with the light off every spell puts the book away, and nothing is taken');
  // Tab held: point at a ribbon, let go
  await p.keyboard.down('Tab'); await p.waitForTimeout(500);
  s = await state(p);
  check(s.shown && !s.sticky, `Tab held brings it up to be chosen from by letting go ("${s.tip}")`);
  await onto(p, 'key 5');
  const fifth = (await state(p)).at;
  await shot('7-ribbon');
  await p.keyboard.up('Tab'); await p.waitForTimeout(600);
  s = await state(p);
  check(!s.shown && s.hand === fifth && s.hand === s.bar[4], 'let go, the spell pointed at on its ribbon is in hand');
  await p.keyboard.down('Tab'); await p.waitForTimeout(400);
  await onto(p, 'key 2');
  await p.keyboard.press('KeyP'); await p.waitForTimeout(500);
  s = await state(p);
  check(!s.shown && s.menu && s.hand === fifth, 'P stops the game over it: the book is put away with nothing taken, and the menu is up');
  await p.keyboard.up('Tab');
  await p.keyboard.press('KeyP'); await p.waitForTimeout(600);
  s = await state(p);
  check(!s.shown && !s.menu, 'and carried on, the book is not back by itself');
  // Tab held, and let go on a spell that is not carried: the wheel asks which key, and waits; that key pressed answers
  await p.keyboard.down('Tab'); await p.waitForTimeout(400);
  await onto(p, 'Cleave');
  const cleave = (await state(p)).at;
  await p.keyboard.up('Tab'); await p.waitForTimeout(450);
  s = await state(p);
  check(s.shown && s.asking && s.at === cleave && s.hand === fifth && !s.bar.includes(cleave), `Tab let go on a spell that is not carried: the wheel of keys asks which key, and the book waits ("${s.tip}")`);
  await p.keyboard.press('Digit4'); await p.waitForTimeout(500);
  s = await state(p);
  check(!s.shown && s.hand === cleave && s.bar[3] === cleave, 'and that key pressed is the answer: it is tied there and in hand, and the book is shut');
  // (asked so again, Tab is never mind, and so is a click away: with nothing holding the book open, it is shut)
  await p.keyboard.down('Tab'); await p.waitForTimeout(400); await onto(p, 'Singularity'); await p.keyboard.up('Tab'); await p.waitForTimeout(400);
  const asked = await state(p);
  await p.keyboard.press('Tab'); await p.waitForTimeout(450);
  s = await state(p);
  check(asked.asking && !asked.bar.includes(asked.at) && !s.shown && s.hand === cleave && !s.bar.includes(asked.at), 'asked so again, Tab is never mind: the book is shut, and nothing is tied or taken');
  await p.keyboard.down('Tab'); await p.waitForTimeout(400); await onto(p, 'Singularity'); await p.keyboard.up('Tab'); await p.waitForTimeout(400);
  await off(p); await p.waitForTimeout(150);
  await p.mouse.down(); await p.waitForTimeout(110); await p.mouse.up(); await p.waitForTimeout(450);
  s = await state(p);
  check(!s.shown && s.hand === cleave && !s.bar.includes(asked.at) && s.thrown === 0, 'and so is a click away from the wheel: the book is shut with it');
  // the Cleave has the look to itself while its brush is out: Tab does not break in on it
  await p.keyboard.press(CODES[s.bar.indexOf(cleave)]); await p.waitForTimeout(200);
  await p.mouse.down(); await p.waitForTimeout(120); await p.mouse.up(); await p.waitForTimeout(500);
  const brush = await p.evaluate(() => window.lab.spells.cleave?.locked);
  await p.keyboard.down('Tab'); await p.waitForTimeout(400);
  s = await state(p);
  check(brush === true && !s.shown, 'with the Cleave\'s brush out, Tab does not bring the book up');
  await p.keyboard.up('Tab');
  await p.mouse.down({ button: 'right' }); await p.waitForTimeout(80); await p.mouse.up({ button: 'right' }); await p.waitForTimeout(400);
  await p.close();

  // ---- the game as it is: every spell has a key, and he has drawn every one; what is carried is kept from one visit to the next ----
  const k = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  errors(k);
  await begin(k, `${base}&nopad`, () => k.mouse.click(W / 2, H / 2));
  s = await state(k);
  const spells = s.bar.length;
  check(s.leaves === 1 && s.hangs === spells && s.bar.join() === s.bar.map((_, i) => i).join() && s.beads === '1234567890-='.slice(0, spells) && s.hudKeys === s.beads, `as the game is, its list is one page, and every spell (${spells}) is carried, each on its own key (${s.beads}), on the bar too`);
  await k.keyboard.press('Tab'); await k.waitForTimeout(600);
  s = await state(k);
  const own = s.ents;
  check(own.length === spells && s.ways.length === 0 && s.marks.length === spells, `its list has them all (${own.length}), each with its key, and no way on or back`);
  const lacking = [];
  for (const name of own) {
    await onto(k, name);
    await k.waitForFunction(() => document.querySelector('#book img.drawing')?.naturalWidth > 0, null, { timeout: 4000 }).catch(() => {});
    const t = await state(k);
    if (!(t.name === name && t.drawn && !t.undrawn && t.circle && t.notes >= 8 && t.says.length > 20 && t.how >= 1 && t.ribbon)) lacking.push(name);
  }
  check(lacking.length === 0, lacking.length ? `his study is wanting for: ${lacking.join(', ')}` : 'he has a study of every one of them: its circle, his drawing, his margins, its ribbon');
  await shot('8-own', k);
  // (the wheel of keys has a key for each: Fire sent to the last of them changes places with what is there)
  await onto(k, 'Fire');
  await k.mouse.down({ button: 'right' }); await k.waitForTimeout(350); await flick(k, spells - 1); await k.waitForTimeout(250);
  const last = await state(k);
  await shot('9-own-wheel', k);
  await k.mouse.up({ button: 'right' }); await k.waitForTimeout(450);
  s = await state(k);
  check(last.stones === spells && last.wheelKeys === last.beads && last.picked === spells - 1 && s.bar[spells - 1] === 0 && s.bar[0] === spells - 1 && s.shown, `its wheel of keys has a key for each (${last.wheelKeys}), and Fire sent to the last changes places with what was there ("${last.slip}")`);
  await onto(k, 'Gather');
  await k.keyboard.press('Digit2'); await k.waitForTimeout(300);
  // (and every spell having a key, a click takes one up at once)
  await onto(k, 'Time');
  const time = (await state(k)).at;
  await k.mouse.down(); await k.waitForTimeout(110); await k.mouse.up(); await k.waitForTimeout(500);
  const set = (await state(k)).bar;
  s = await state(k);
  check(set[1] === 9 && set[9] === 1, 'Gather tied to 2 changes places with Frost');
  check(!s.shown && s.hand === time && s.thrown === 0, 'and a click on a spell, every one having its key, takes it up at once');
  await k.reload(); await k.waitForFunction(() => window.lab?.ready, null, { timeout: 180000 }); await k.waitForTimeout(300);
  await k.mouse.click(W / 2, H / 2); await k.waitForTimeout(1200);
  s = await state(k);
  check(s.bar.join() === set.join() && art(s.hud[1]) === 10, 'and the page loaded again, the keys are as they were left, on the bar too');
  await k.evaluate(() => { try { localStorage.removeItem('small-magic.bar'); } catch { /* never mind */ } });
  await k.close();

  // ---- by a controller, the staff left eight keys and four spells to a page ----
  const q = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  errors(q);
  await q.addInitScript(() => {
    const pad = { id: 'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
    window.pretend = pad;
    navigator.getGamepads = () => [pad, null, null, null];
  });
  const hold = (name, down = true) => q.evaluate(([i, down]) => { const x = window.pretend.buttons[i]; x.pressed = down; x.touched = down; x.value = down ? 1 : 0; }, [B[name], down]);
  const press = async (name, ms = 90) => { await hold(name, true); await q.waitForTimeout(ms); await hold(name, false); await q.waitForTimeout(120); };
  const stick = (axes) => q.evaluate((axes) => { window.pretend.axes = axes; }, axes);
  // (the right stick pushed toward a thing, a little at a time, until the point of light is on it: a ribbon, or a spell of his list by its name)
  const stickOnto = async (what) => {
    for (let k2 = 0; k2 < 70; k2++) {
      const way = await q.evaluate((what) => { const key = /^key (\d+)$/.exec(what), el = key ? document.querySelectorAll('#book .hang .spell')[Number(key[1]) - 1] : [...document.querySelectorAll('#book .ent')].find((c) => c.querySelector('.nm').textContent === what)?.querySelector('.spell'); if (!el) return null; const K = window.lab.book, r = el.getBoundingClientRect(), at = K.point, x = r.left + r.width / 2 - at.x, y = r.top + r.height / 2 - at.y, far = Math.hypot(x, y) || 1, i = key ? window.lab.spells.bar[Number(key[1]) - 1] : -2; return [x / far, y / far, far, key ? K.pointed === i : far < r.width / 2 - 2]; }, what);
      if (!way) return false;
      if (way[3]) return true;
      await stick([0, 0, way[0], way[1]]); await q.waitForTimeout(Math.max(30, Math.min(160, way[2] / (1.1 * H) * 800))); await stick([0, 0, 0, 0]); await q.waitForTimeout(110);
    }
    return false;
  };
  // (the stick pushed full over toward a key of the wheel)
  const toward = (slot, n) => { const a = ((-90 + slot * (360 / n)) * Math.PI) / 180; return stick([0, 0, Math.cos(a), Math.sin(a)]); };
  await begin(q, `${base}${FEW}`, () => press('south'));
  s = await state(q);
  check(s.hand === 0 && !s.shown, 'a pad begins the sandbox, with the first spell in hand');
  await press('r1');
  s = await state(q);
  check(s.hand === 1 && !s.shown, 'a shoulder struck is a step to the next spell carried, and no book');
  await press('l1'); await press('l1');
  s = await state(q);
  check(s.hand === s.bar[s.bar.length - 1] && !s.shown, 'and the other shoulder a step back, round past the first to the last');
  await press('r1');
  await hold('l1'); await q.waitForTimeout(700);
  s = await state(q);
  check(s.shown && !s.sticky && s.hand === 0, `a shoulder held on brings the book up, and is no step ("${s.tip}")`);
  const there = await stickOnto('key 6');
  await q.waitForTimeout(300);
  s = await state(q);
  check(there && s.at === s.bar[5], `the right stick moves the point of light: onto the sixth ribbon (${s.name}), and it stays there when the stick is let go`);
  await press('right');
  s = await state(q);
  check(s.shown && s.leaf === 1, 'the d-pad turns the page of his list');
  await press('left');
  check((await state(q)).leaf === 0, 'and turns it back');
  await shot('10-pad', q);
  // (the wheel of keys on a pad: a trigger held on a spell, the stick pushed toward a key, the trigger let go)
  { const sixth = (await state(q)).at, was = (await state(q)).bar;
    await hold('r2'); await q.waitForTimeout(350);
    const up = await state(q);
    await toward(2, up.stones); await q.waitForTimeout(250);
    const on3 = await state(q);
    await hold('r2', false); await q.waitForTimeout(60); await stick([0, 0, 0, 0]); await q.waitForTimeout(350);
    s = await state(q);
    check(up.wheeled && on3.picked === 2 && !s.wheeled && s.shown && s.bar[2] === sixth && s.bar[5] === was[2] && !on3.holding && s.thrown === 0, `a trigger held on a spell is its wheel of keys: the stick pushed toward the third key and the trigger let go, it is tied there ("${on3.slip}"), and nothing is cast`);
    check(s.at === sixth, 'and the stick still over as the wheel went moved nothing'); }
  // (the trigger pulled under the book casts nothing)
  const on = (await state(q)).at;
  await hold('r2'); await q.waitForTimeout(300);
  const under = await state(q);
  await hold('r2', false); await q.waitForTimeout(150);
  await hold('l1', false); await q.waitForTimeout(600);
  s = await state(q);
  check(!s.shown && s.hand === on && !under.holding && s.thrown === 0, 'the shoulder let go, what it was on is in hand; and the trigger pulled under the book cast nothing');
  // (the shoulder let go while a trigger is still down: the book is put away, and the trigger casts nothing until it has been let go)
  await q.evaluate(() => window.lab.spells.select(0)); await q.waitForTimeout(200);
  await hold('l1'); await q.waitForTimeout(600);
  await hold('r2'); await q.waitForTimeout(300);
  const wheel2 = await state(q);
  await hold('l1', false); await q.waitForTimeout(500);
  const shut = await state(q);
  await hold('r2', false); await q.waitForTimeout(250);
  await hold('r2'); await q.waitForTimeout(350);
  const cast = await state(q);
  await hold('r2', false); await q.waitForTimeout(300);
  check(wheel2.wheeled && !shut.shown && !shut.holding && shut.thrown === 0 && cast.holding, 'the shoulder let go with a trigger still down puts the book away and casts nothing; the trigger let go and pulled again casts');
  // (a pad taking up a spell that is not carried: the shoulder let go on it, the wheel asks; the stick toward a key and the bottom one of the four is yes)
  await hold('l1'); await q.waitForTimeout(600);
  await press('right'); await press('right');
  const got = await stickOnto('Cleave');
  const cl = (await state(q)).at;
  await hold('l1', false); await q.waitForTimeout(450);
  const padAsked = await state(q);
  check(got && padAsked.shown && padAsked.asking && padAsked.at === cl && !padAsked.bar.includes(cl), `on a pad, the shoulder let go on a spell that is not carried: the wheel of keys asks which key ("${padAsked.tip}")`);
  await toward(7, padAsked.stones); await q.waitForTimeout(250);
  const on8 = await state(q);
  await hold('south'); await q.waitForTimeout(120);
  const yes = await state(q);
  await hold('south', false); await stick([0, 0, 0, 0]); await q.waitForTimeout(450);
  s = await state(q);
  check(on8.picked === 7 && !yes.shown && s.hand === cl && s.bar[7] === cl && Math.abs(yes.rise) < 0.5 && Math.abs(s.rise) < 0.5, 'the stick toward the eighth key and the bottom one of the four is yes: it is tied there and in hand, the book is shut, and nobody jumps');
  await hold('l1'); await q.waitForTimeout(600);
  const got2 = await stickOnto('Gather');
  await hold('l1', false); await q.waitForTimeout(450);
  const padAsked2 = await state(q);
  await hold('east'); await q.waitForTimeout(120);
  const no = await state(q);
  await hold('east', false); await q.waitForTimeout(450);
  s = await state(q);
  check(got2 && padAsked2.asking && !padAsked2.bar.includes(padAsked2.at) && !no.shown && s.hand === cl && !s.bar.includes(padAsked2.at) && no.speed < 1.5 && s.speed < 1.5, 'and the right one is never mind: the book is shut, nothing is tied or taken, and nobody dashes');
  await q.close();
} catch (e) {
  console.log('FAILED:', e.message.slice(0, 600)); bad++;
} finally {
  await b.close();
  server.close();
}
console.log(bad ? `${bad} failed` : 'all as it should be');
process.exit(bad ? 1 : 0);
