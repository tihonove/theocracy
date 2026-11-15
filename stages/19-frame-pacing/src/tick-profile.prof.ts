// Профиль тяжёлого такта (этап 19, пункт 2): /play.html без браузера — AppSession с PLAY_MODULES, Prophecy → провинция 25,
// свой человек ходит туда-обратно на 4 клетки (как feedback-timing.spec.ts), такты по 16 667 мкс. Меряет app.tick на кадрах
// провинции и снимает профиль CPU (node:inspector) — TICK_PROF_OUT/<метка>.cpuprofile и <метка>.json.
// TICK_PROF_SEC — секунд игры (по умолчанию 35), TICK_PROF_SEED — сдвиг: столько тактов по 16 667 мкс до первого приказа
// (в браузере момент приказа гуляет — проверка, от него ли «тяжёлый/лёгкий» прогон).
import { it } from 'vitest';
import { Session } from 'node:inspector/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { AppSession } from '../../../port/src/app/session.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../../../port/src/registry.ts';
import { click, key } from '../../../port/tests/lib/port-saves.ts';

const SEC = Number(process.env.TICK_PROF_SEC ?? 35);
const SEEDS = (process.env.TICK_PROF_SEEDS ?? '0').split(',').map(Number);
/** Тактов по 16 667 мкс между Ok заставки и концом загрузки файлов провинции (в браузере вход грузит файлы, а такты идут). */
const LOADS = (process.env.TICK_PROF_LOAD ?? '0').split(',').map(Number);
const PROFILE = process.env.TICK_PROF_CPU !== '0';
const OUT = process.env.TICK_PROF_OUT ?? join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '19-frame-pacing/profile');
const DT = 16667; // число: кадр монитора 60 Гц, мкс
const q = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]; };

for (const load of LOADS) for (const seed of SEEDS) it(`провинция 25, ходит туда-обратно, загрузка ${load} тактов, сдвиг ${seed}`, async () => {
  const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
  const b = app.lay.menu.buttons.find(x => x.id === 'single')!.rect;
  click(app, { x: b.x + (b.w >> 1), y: b.y + (b.h >> 1) }); await app.settled(); app.tick(0); // Prophecy → заставка (партия создана)
  const day0 = app.game!.state.save.game.realm.day;
  key(app, 0x48); // число: Return — Ok заставки → вход в 25 (файлы грузятся в pending)
  for (let i = 0; i < load; i++) app.tick(DT); // такты, пока файлы не догрузились (синхронно: pending стоит)
  await app.settled(); app.tick(0);
  const days = app.game!.state.save.game.realm.day - day0;
  for (let i = 0; i < seed; i++) app.tick(DT);
  const c = app.shell.prov!, p = app.game!.state.save.game.realm.provinces.items[25];
  const men = [...p.men[0]!.groups.flatMap(g => [g.leader, ...g.members]), ...p.men[0]!.singles];
  const w = c.panel ? 640 : 800; // число: окно карты с панелью / без
  const pick = men.filter(m => m.building === 0 && m.cur[0] > 0 && [26, 1, 6].includes(m.caste)) // число: касты как в спеке
    .map(m => ({ m, sx: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - c.view.x, sy: m.y * 10 - c.view.y + 30 })) // число: клетка 32×20
    .find(x => x.sx > 200 && x.sx < w - 200 && x.sy > 180 && x.sy < 450)!;
  const ck = (x: number, y: number, button = 0) => { app.input({ kind: 'move', x, y }); app.tick(DT); app.input({ kind: 'down', x, y, button, qualifier: 0 }); app.tick(DT); app.input({ kind: 'up', x, y, button, qualifier: 0 }); app.tick(DT); };
  ck(pick.sx, pick.sy - 10);
  const sess = new Session();
  if (PROFILE) { sess.connect(); await sess.post('Profiler.enable'); await sess.post('Profiler.setSamplingInterval', { interval: 200 }); await sess.post('Profiler.start'); }
  const onFrame: number[] = [], off: number[] = [], perFrame: { frame: number; ms: number; hostiles: boolean }[] = [];
  const away = pick.sx - 128; // число: 4 клетки левее
  let there = true, since = 0, t = 0;
  const order = (sx: number) => { ck(sx, pick.sy, 2); }; // число: правая кнопка
  order(away);
  const total = Math.round(SEC * 1e6 / DT);
  for (let i = 0; i < total; i++, t += DT) {
    const sc = app.game!.state.screen as { frames: number };
    const f0 = sc.frames, t0 = performance.now();
    app.tick(DT);
    const ms = performance.now() - t0;
    if ((app.game!.state.screen as { frames: number }).frames !== f0) { onFrame.push(ms); perFrame.push({ frame: f0 + 1, ms, hostiles: false }); } else off.push(ms);
    if (i % 30 === 0) { // раз в 0,5 с — дошёл или 15 с без толку — обратно
      const m = men.find(x => x.index === pick.m.index)!, cmd = there ? { x: Math.floor((away + c.view.x) / 32), y: pick.m.y } : { x: pick.m.x, y: pick.m.y };
      if (Math.abs(m.x - cmd.x) <= 1 || t - since > 15e6) { there = !there; order(there ? away : pick.sx); since = t; }
    }
  }
  mkdirSync(OUT, { recursive: true });
  const tag = `load${load}-seed${seed}`;
  if (PROFILE) { const { profile } = await sess.post('Profiler.stop'); writeFileSync(join(OUT, `${tag}.cpuprofile`), JSON.stringify(profile)); sess.disconnect(); }
  const pr = app.game!.state.save.game.realm.provinces.items[25];
  const tribes = pr.men.map((l, k) => l ? [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles].filter(m => m.cur[0] > 0).length : 0);
  const r = { load, seed, days, liveBySide: tribes, edgeFramed: app.game!.state.edgeFramed, frames: onFrame.length, tickOnFrame: { median: q(onFrame, 0.5), p95: q(onFrame, 0.95), mean: onFrame.reduce((a, b) => a + b, 0) / onFrame.length },
    tickOff: { median: q(off, 0.5), p95: q(off, 0.95) }, bySeventh: Array.from({ length: 7 }, (_, k) => q(onFrame.slice(k * onFrame.length / 7, (k + 1) * onFrame.length / 7), 0.5)) };
  writeFileSync(join(OUT, `${tag}.json`), JSON.stringify({ ...r, perFrame }, null, 0));
  console.log(JSON.stringify(r));
});
