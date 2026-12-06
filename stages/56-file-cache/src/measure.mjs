// Этап 56: замер старта /play.html — запросы /game/* и /music/*, байты по сети, время до меню, до первой провинции и до Realm.
// Холодный старт — новый профиль браузера; повторный — тот же профиль, браузер перезапущен (HTTP-кэш и IndexedDB сохраняются).
//   node stages/56-file-cache/src/measure.mjs <адрес, напр. http://localhost:5188> <метка> [повторов=1]
// Профили — work/56-file-cache/profiles/<метка>-N (пересоздаются). Печатает JSON строками (одна на старт) — их сводит research.md.
// Байты — encodedDataLength CDP (что пришло по сети, с заголовками); из дискового кэша — fromDiskCache (по сети 0).
import { createRequire } from 'node:module';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const port = resolve(here, '../../../port');
const { chromium } = createRequire(join(port, 'package.json'))('@playwright/test');

const base = process.argv[2] ?? 'http://localhost:5188';
const tag = process.argv[3] ?? 'run';
const runs = Number(process.argv[4] ?? 1);
const work = join(homedir(), 'workspace/theocracy/work/56-file-cache/profiles');

const kindOf = u => { const p = new URL(u).pathname; return p.startsWith('/game/') ? 'game' : p.startsWith('/music/') ? 'music' : 'other'; };

async function start(profile, label) {
  const ctx = await chromium.launchPersistentContext(profile, { viewport: { width: 1000, height: 800 }, args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = ctx.pages()[0] ?? await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  // THROTTLE=<кбит/с>,<задержка мс> — сеть «как у человека» (CDP emulateNetworkConditions); без — localhost как есть
  if (process.env.THROTTLE) {
    const [kbps, lat] = process.env.THROTTLE.split(',').map(Number);
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: lat, downloadThroughput: kbps * 128, uploadThroughput: kbps * 128 });
  }
  const reqs = new Map(); // requestId → {url, kind, phase, bytes, cache}
  let phase = 'menu';
  cdp.on('Network.requestWillBeSent', e => reqs.set(e.requestId, { url: e.request.url, kind: kindOf(e.request.url), phase, bytes: 0, cache: false }));
  cdp.on('Network.responseReceived', e => { const r = reqs.get(e.requestId); if (r) r.cache = !!(e.response.fromDiskCache || e.response.fromServiceWorker || e.response.fromPrefetchCache); });
  cdp.on('Network.requestServedFromCache', e => { const r = reqs.get(e.requestId); if (r) r.cache = true; });
  cdp.on('Network.loadingFinished', e => { const r = reqs.get(e.requestId); if (r) r.bytes = e.encodedDataLength; });
  cdp.on('Network.dataReceived', e => { const r = reqs.get(e.requestId); if (r && !r.done) r.stream = (r.stream ?? 0) + e.encodedDataLength; });
  const t0 = Date.now();
  await page.goto(base + '/play.html?classic');
  await page.locator('#state[data-screen="menu"]').waitFor({ timeout: 300_000 });
  const tMenu = Date.now() - t0;
  // Prophecy → Enter (= Ok) → провинция 25 (вход с загрузкой файлов провинции)
  phase = 'province';
  const box = await page.locator('#screen').boundingBox();
  const t1 = Date.now();
  // клик как в tests/e2e/game.spec.ts: движение, кадр (фокус кнопки), нажатие, отпускание
  await page.mouse.move(box.x + 60.5 * box.width / 800, box.y + 261.5 * box.height / 600);
  await page.waitForTimeout(150);
  await page.mouse.down();
  await page.waitForTimeout(100);
  await page.mouse.up();
  await page.locator('#state[data-screen="intro"]').waitFor({ timeout: 60_000 });
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => { const t = window.theo, s = t.game?.state.screen; return !!t.shell.prov && s?.kind === 'province'; }, null, { timeout: 300_000, polling: 50 });
  const tProv = Date.now() - t1, tProvAbs = Date.now() - t0;
  phase = 'realm';
  const t2 = Date.now();
  await page.keyboard.press('Escape');
  await page.locator('#state[data-screen="realm"]').waitFor({ timeout: 300_000 });
  await page.evaluate(() => window.theo.settled());
  const tRealm = Date.now() - t2;
  await page.waitForTimeout(1500); // хвосты (музыка, фоновые чтения) — только для счёта запросов, не для времени
  const sum = (ph, kind) => {
    const xs = [...reqs.values()].filter(r => (!ph || r.phase === ph) && r.kind === kind);
    const net = xs.filter(r => !r.cache);
    return { req: xs.length, net: net.length, cached: xs.length - net.length, kb: Math.round(net.reduce((a, r) => a + (r.bytes || r.stream || 0), 0) / 1024) };
  };
  const out = { label, base, throttle: process.env.THROTTLE ?? null, ms: { menu: tMenu, provinceFromClick: tProv, provinceFromOpen: tProvAbs, realm: tRealm },
    menu: { game: sum('menu', 'game'), music: sum('menu', 'music'), other: sum('menu', 'other') },
    province: { game: sum('province', 'game'), music: sum('province', 'music') },
    realm: { game: sum('realm', 'game'), music: sum('realm', 'music') },
    cacheLine: await page.locator('#cache-line').textContent({ timeout: 1000 }).catch(() => null) };
  await ctx.close();
  return out;
}

for (let i = 0; i < runs; i++) {
  const profile = join(work, `${tag}-${i}`);
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(profile, { recursive: true });
  console.log(JSON.stringify(await start(profile, `${tag} холодный #${i}`)));
  console.log(JSON.stringify(await start(profile, `${tag} повторный #${i}`)));
}
