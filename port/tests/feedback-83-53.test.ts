// Этап 83, замечание человека 53 (stages/83-feedback-20/out/research-53.md): «странно себя ведут клики на добавление, удаление
// юнитов в режиме губернатора — как будто слишком быстрые, слишком медленные». БАГ ПОРТА: ящики cVOValueBox ▲/▼ с разгоном
// (обучение Province Info — доступно только при наместнике; Trash, Storage Limit, груз Tharm1) шагали раз в кадр браузера —
// темп зависел от частоты монитора и нагрузки (замер: Province Info большой провинции — 6–10 кадров/с, 2 с удержания ▲ = +5…6;
// малой — 60 кадров/с, +633). Теперь кадр окна — по часам с фиксированным периодом (web-mode.ts REPEAT_CLOCK, догон при
// длинном такте): число шагов за удержание — функция времени удержания, не частоты тактов.
// Тем же кодом страницы игры (AppSession, ввод — события мыши), классика и веб-режим; такты — разной частоты (монитор 144 / 60 /
// 30 Гц, нагрузка 10 Гц, рваные). М1 («+/−» людей в постройке, повтор по кадрам провинции) — тем же путём: таблица удержаний.
import { describe, expect, it, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { AppSession } from '../src/app/session.ts';
import { REPEAT_CLOCK, type ModeId } from '../src/app/web-mode.ts';
import { BUILDING_TYPES, saveGame, type Building, type Province } from '../src/core/index.ts';
import { clockFrames } from '../src/input/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { panelRegions } from '../src/view/panels/panel.ts';
import { BLD_PANEL, INFO_HOTKEY, INFO_PANEL, storagePanel } from '../src/view/panels/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { restSide } from './lib/side-rest.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const P = REPEAT_CLOCK.windowFrameUs;
const PROV_FRAME = 83_333; // число: кадр провинции, мкс (core/time.ts PROVINCE_FRAME_US)
const HOME = 25, SLAVE = 25, RIGHT = 2; // число: Halls of Freedom, каста раба, правая кнопка
const HOME_ON_REALM = { x: 421, y: 352 }, LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }; // число: 25 на карте Realm, Load, слот 1
const MIB_ADD = 'mib-202'; // число: cVOBldMIB, третий слот (раб): 0xc6 + 2·2 «+»
const HOLDS = [100, 200, 300, 500, 800, 1000, 1500, 2000]; // число: мс удержания (критерий 1 этапа)
/** Такты: монитор 144 / 60 / 30 Гц, нагрузка 10 Гц, рваные 5…120 мс (как Province Info большой провинции под нагрузкой). */
const PATTERNS: Record<string, (i: number) => number> = {
  '144 Гц': () => 6944, '60 Гц': () => 16667, '30 Гц': () => 33333, '10 Гц': () => 100000, // число: мкс такта
  'рваные': i => [5000, 120000, 16667, 47000, 8000, 90000, 33000][i % 7]!, // число: мкс — подбор: короче и длиннее периода
};

/** М2: сумма шагов cVOValueBox::vslot2 за F кадров (кадр нажатия — 1-й) + 1 за отпускание над кнопкой (Notify 0x80806a0). */
function m2(F: number): number {
  let d = 40, w = 4, v = 0; // число: vslot2 0x8080740 — d = 0x28, w = 4
  for (let i = 0; i < F; i++) { const old = w; w -= 1; if (old === 0) { d = Math.max(1, Math.floor(9 * d / 10)); w = Math.floor(d / 10); v += Math.floor(20 / (d + 1)) + 1; } } // число: то же
  return v + 1;
}
const m1 = (F: number) => 1 + Math.max(0, F - 5); // число: a = 5 — SetRepeatValues(5, 750, 40, 3000), cVOBldMIB ctor 0x80e0b00

const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
let schoolBytes: Uint8Array;
beforeAll(async () => { schoolBytes = saveGame(await cat.find(e => e.id === 'built/fb37-school-built')!.load(src)); }, 600_000);

const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const ev = (app: AppSession, e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
function click(app: AppSession, p: Pt, button = 0) { ev(app, { kind: 'move', ...p }); ev(app, { kind: 'down', ...p, button }); ev(app, { kind: 'up', ...p, button }); }
const prov = (app: AppSession): Province => app.game!.state.save.game.realm.provinces.items[HOME]!;
const schoolOf = (p: Province): Building => p.buildings.find(b => b.type === BUILDING_TYPES.indexOf('School1'))!;
const pframes = (app: AppSession) => { const sc = app.game!.state.screen; return sc.kind === 'province' ? sc.frames : -1; };

/** fb37-school-built → Load → 25 → щелчок по школе (панель постройки). */
async function atSchool(mode: ModeId): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, undefined, undefined, { mode });
  await app.importSave(schoolBytes, 0);
  click(app, LOAD); await app.settled(); app.tick(0);
  click(app, SLOT1); await app.settled(); app.tick(0);
  click(app, HOME_ON_REALM, RIGHT); await app.settled(); app.tick(0);
  const v = app.shell.prov!.view, b = schoolOf(prov(app));
  click(app, { x: b.x * 96 + 48 - (b.y & 1 ? 48 : 0) + 96 - v.x, y: (b.y + 1) * 30 - v.y + 30 }); // число: центр клетки (x + 1, y + 1) следа
  expect(app.shell.prov!.selectedBuilding).toBe(b.index);
  return app;
}

/** Зажать мышь в точке на holdMs: такты по шаблону (последний — до ровно holdMs), отпускание. Возвращает кадров окна и провинции. */
function hold(app: AppSession, p: Pt, holdMs: number, dt: (i: number) => number): { win: number; prov: number } {
  ev(app, { kind: 'move', ...p });
  const w0 = app.windowFrames, f0 = pframes(app);
  app.input({ kind: 'down', ...p, button: 0 });
  for (let t = 0, i = 0, T = holdMs * 1000; t < T; i++) { const d = Math.min(dt(i), T - t); app.tick(d); t += d; } // число: мкс в мс
  const r = { win: app.windowFrames - w0, prov: pframes(app) - f0 };
  ev(app, { kind: 'up', ...p, button: 0 });
  return r;
}
/** Фаза часов окна — на границе кадра (остаток 0): число кадров за удержание H — ровно ⌊H / P⌋. */
const phase0 = (app: AppSession) => { if (app.windowAccUs) app.tick(P - app.windowAccUs); expect(app.windowAccUs).toBe(0); };

describe('часы кадров окна (input/repeat.ts clockFrames): кадров — по времени, не по числу тактов', () => {
  it.each(Object.keys(PATTERNS))('такты «%s»: за H мс — ⌊H / P⌋ кадров (фаза 0)', name => {
    for (const H of HOLDS) {
      let acc = 0, n = 0;
      for (let t = 0, i = 0, T = H * 1000; t < T; i++) { const d = Math.min(PATTERNS[name]!(i), T - t); const c = clockFrames(acc, d, P); acc = c.accUs; n += c.frames; t += d; } // число: мкс в мс
      expect(n, `H = ${H}`).toBe(Math.floor(H * 1000 / P)); // число: мкс в мс
    }
  });
  it('dt = 0 — ни одного кадра; длинный такт — догон (несколько кадров)', () => {
    expect(clockFrames(5, 0, P)).toEqual({ frames: 0, accUs: 5 });
    expect(clockFrames(0, 5 * P + 3, P)).toEqual({ frames: 5, accUs: 3 });
  });
});

describe('М2 (обучение, Trash, Storage Limit — cVOValueBox): удержание → шагов — одна таблица при любой частоте тактов', () => {
  // Storage Limit Province Info — тот же ящик cVOValueBox (vslot2), что обучение и Trash; у fb37 наместника нет — обучение
  // недоступно (у человека оно открыто: наместник в save01 — research-53.md); ход кнопок у всех ящиков один (buttonsBoxFrame)
  const want = HOLDS.map(H => ({ H, F: Math.floor(H * 1000 / P), d: m2(Math.floor(H * 1000 / P)) })); // число: мкс в мс
  for (const mode of ['classic', 'web'] as const) {
    it(`${mode}: ▲ Storage Limit при тактах 144 / 60 / 30 / 10 Гц и рваных — Δ = m2(⌊H / P⌋)`, async () => {
      const app = await atSchool(mode);
      ev(app, { kind: 'key', code: INFO_HOTKEY, qualifier: 0 });
      click(app, center(panelRegions(INFO_PANEL, app.panelCtx()!).find(r => r.id === 'info-limit')!.rect));
      const st = () => app.shell.prov!.panels!.storage!;
      const reg = (id: string) => center(panelRegions(storagePanel(st()), app.panelCtx()!).find(g => g.id === id)!.rect);
      const up = reg('sto-up-0'), down = reg('sto-down-0');
      const table: Record<string, number[]> = {}, back: Record<string, number[]> = {};
      for (const [name, dt] of Object.entries(PATTERNS)) {
        table[name] = []; back[name] = [];
        for (const { H, F } of want) {
          phase0(app);
          const v0 = st().limits[0]!, r = hold(app, up, H, dt);
          expect(r.win, `${name}, H = ${H}`).toBe(F);
          const v1 = st().limits[0]!;
          table[name]!.push(v1 - v0);
          phase0(app);
          hold(app, down, H, dt); // ▼ тем же удержанием — обратно (значение не упирается в пределы)
          back[name]!.push(v1 - st().limits[0]!);
        }
      }
      // до правки (шаг на такт): 2 с при 10 Гц — +6, при 144 Гц — +2 789; после — +930 при любых тактах (research-53.md)
      for (const name of Object.keys(PATTERNS)) { expect(table[name], name).toEqual(want.map(w => w.d)); expect(back[name], `${name} ▼`).toEqual(want.map(w => w.d)); }
    }, 600_000);
  }
});

describe('М1 («+» людей в постройке, cVOBldMIB): удержание → сообщений 1 + max(0, F − 5), F — кадров провинции (12/с)', () => {
  for (const mode of ['classic', 'web'] as const) {
    it(`${mode}: такты 144 / 60 / 30 Гц — F ≈ H / 83,3 мс; 10 Гц и рваные — F меньше (провинция медленнее); сообщений = m1(F)`, async () => {
      const app = await atSchool(mode);
      restSide(app);
      const plus = center(panelRegions(BLD_PANEL, app.panelCtx()!).find(r => r.id === MIB_ADD)!.rect);
      const sent = () => app.log.filter(a => 'type' in a && a.type === 'command' && 'command' in a && (a.command as { type: string }).type === 'assignMen').length;
      for (const [name, dt] of Object.entries(PATTERNS)) {
        // такты дольше кадра провинции (10 Гц, рваные до 120 мс) — сама провинция идёт медленнее (кадр не догоняется, как у
        // ограничителя cProvince::Do): люди, бой и М1 — по её кадрам вместе, сообщений по-прежнему m1(F) (решено без человека)
        const slow = name === '10 Гц' || name === 'рваные';
        for (const H of HOLDS) {
          const n0 = sent(), r = hold(app, plus, H, dt);
          for (let k = 0; k < 2; k++) app.tick(PROV_FRAME + 1); // кадр без нажатия: k = 0
          expect(sent() - n0, `${name}, H = ${H}, F = ${r.prov}`).toBe(m1(r.prov));
          if (slow) expect(r.prov, `${name}, H = ${H}`).toBeLessThanOrEqual(Math.ceil(H * 1000 / PROV_FRAME) + 1); // число: мкс в мс
          else expect(Math.abs(r.prov - H * 1000 / PROV_FRAME), `${name}, H = ${H}`).toBeLessThanOrEqual(1.5); // число: кадр ± фаза и правило «ближайший такт»
        }
      }
    }, 600_000);
  }
});
