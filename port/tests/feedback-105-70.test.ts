// Этап 105, замечание человека 70 (stages/105-sliders-commander/out/research-70.md): «если я открываю информацию о провинции с
// окна Realm, то там невозможно управлять бегунками». БАГ ПОРТА: ползунки работ наместника (cVOJobWindow) в Province Info,
// открытом с Realm, рисовались, но ввода не имели — jobSliderInput звала только провинция (app/shell.ts), окна Realm
// (app/panels/realm.ts panelsInput) — нет. У оригинала окно одно: построитель FUN_0807b7e0 общий для провинции, карты Realm и
// Transportation Panel. Путь человека тем же кодом страницы (AppSession): built/econ-governor (наместник включён, работы по
// 20 %) → .tsg → Load → Realm → Info → щелчок по городу 25 → мышь по ползункам. Против эталона — feedback-105-70-oracle.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { AppSession } from '../src/app/session.ts';
import { saveGame, type Command, type Province } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { createFrame, type Frame } from '../src/view/index.ts';
import { INFO_PANEL, JOB_FILES, JOB_WIN, jobKnobBound, jobKnobX, jobSliderPercent, jobSliderWeight } from '../src/view/panels/index.ts';
import { paintRealmPanels, realmPanelRegions, realmPanelStack } from '../src/app/panels/realm.ts';
import type { ModeId } from '../src/app/web-mode.ts';
import { keyCodeOf } from '../src/input/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const HOME = 25, LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }, TOWN = { x: 421, y: 352 }; // число: Halls of Freedom; Load, слот 1; город 25 на карте
const LEFT = 0, RIGHT = 2, GRAB = 6; // число: кнопки мыши; точка взятия в бегунке 13×13
const HUMAN = `${process.env.HOME}/workspace/theocracy/work/human-saves/save02.tsg`;
const src: StateSource = { files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null };
const cat = buildCatalog(readOracleDescs(), []);

const ev = (app: AppSession, e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
const shift = (app: AppSession, p: Pt): Pt => ({ x: p.x + (app.frameWidth() - 800) / 2, y: p.y }); // число: окна Realm — картинка 800 по центру
const move = (app: AppSession, p: Pt) => ev(app, { kind: 'move', ...shift(app, p) });
const down = (app: AppSession, p: Pt, button = LEFT) => ev(app, { kind: 'down', ...shift(app, p), button });
const up = (app: AppSession, p: Pt, button = LEFT) => ev(app, { kind: 'up', ...shift(app, p), button });
async function click(app: AppSession, p: Pt, button = LEFT) { move(app, p); down(app, p, button); up(app, p, button); await app.settled(); app.tick(0); }

async function loaded(bytes: Uint8Array, mode: ModeId): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, undefined, undefined, { mode });
  await app.importSave(bytes, 0);
  await click(app, LOAD); await click(app, SLOT1);
  expect(app.shell.screen).toBe('realm');
  return app;
}
const governor = async (mode: ModeId) => loaded(saveGame(await cat.find(x => x.id === 'built/econ-governor')!.load(src)), mode);
const rp = (app: AppSession) => app.shell.realmPanels!;
const prov = (app: AppSession, i = HOME): Province => app.game!.state.save.game.realm.provinces.items[i]!;
const job = (app: AppSession, k: number, i = HOME) => prov(app, i).jobs.find(j => j.type === k)!;
const on = (app: AppSession) => prov(app).jobs.filter(j => j.unk10).map(j => j.type);
const sent = (app: AppSession, n = 0) => app.log.filter((a): a is { type: 'command'; command: Command } => a.type === 'command').slice(n).map(a => a.command);
const width = (app: AppSession) => app.realmPanelCtx()!.res.image(JOB_FILES.knob).width;
const knob = (app: AppSession, k: number, i = HOME): Pt => ({ x: JOB_WIN.x + jobKnobX(job(app, k, i).value, width(app)) + GRAB, y: JOB_WIN.y + k * JOB_WIN.dy + GRAB });
/** Вес, который шлёт ползунок с бегунком в x = to − точка взятия. */
const weightAt = (app: AppSession, to: number) => { const w = width(app); return jobSliderWeight(jobSliderPercent(jobKnobBound(to - JOB_WIN.x - GRAB, w), w)); };
/** Вес после SetJobKeepSum: посланный ± остаток усечения сумм (по единице на работу, ✅ e7-govslide). */
const near = (v: number, want: number, what: string) => expect(Math.abs(v - want), `${what}: ${v} против ${want}`).toBeLessThan(9); // число: работ 9
const frameOf = (app: AppSession): Frame => { const f = createFrame(); paintRealmPanels(f, rp(app), app.realmPanelCtx()!, null); return f; };
function row(f: Frame, k: number): number[] {
  const o: number[] = [];
  for (let y = 0; y < 13; y++) for (let x = 0; x < JOB_WIN.w; x++) o.push(f.px[(JOB_WIN.y + k * JOB_WIN.dy + y) * f.width + JOB_WIN.x + x]!); // число: бегунок 13
  return o;
}
/** Кнопка Info верхней полосы (клавиша i — в широком Realm полоса разрезана) → щелчок по городу. */
async function openInfo(app: AppSession, at = TOWN) {
  move(app, { x: 400, y: 300 }); ev(app, { kind: 'key', code: keyCodeOf('i'), qualifier: 0 });
  await click(app, at);
}
async function button(app: AppSession, id: string) {
  const r = realmPanelRegions(rp(app), app.realmPanelCtx()!)!.find(g => g.id === id)!.rect;
  await click(app, { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
}

describe.each(['classic', 'web'] as const)('замечание 70: ползунки работ в Province Info с Realm (%s)', mode => {
  it('каждый включённый ползунок берётся и ведётся: вес работы — по месту бегунка, прочие пересчитаны; отпущен — не едет', async () => {
    const app = await governor(mode);
    await openInfo(app);
    expect(rp(app).info).toBe(HOME);
    expect(on(app).length).toBeGreaterThanOrEqual(5); // число: работ у состояния
    for (const k of on(app)) {
      const at = knob(app, k), before = prov(app).jobs.map(j => j.value), f0 = row(frameOf(app), k);
      const to = { x: at.x > JOB_WIN.x + 41 ? at.x - 25 : at.x + 25, y: at.y + 40 }; // число: середина дорожки, сдвиг; указатель ушёл с ползунка — бегунок взят
      const n = sent(app).length;
      move(app, at); down(app, at);
      expect(rp(app).jobDrag?.job, `работа ${k}`).toBe(k);
      expect(sent(app).length, 'нажатие без движения весов не меняет ✅ p10-press').toBe(n);
      move(app, to);
      const cs = sent(app, n);
      expect(cs.at(-1), `работа ${k}`).toEqual({ type: 'jobSlider', tribe: 0, province: HOME, job: k, value: weightAt(app, to.x) });
      near(job(app, k).value, weightAt(app, to.x), `работа ${k}`);
      expect(prov(app).jobs.map(j => j.value)).not.toEqual(before);
      expect(row(frameOf(app), k), 'бегунок перерисован').not.toEqual(f0);
      up(app, to);
      expect(rp(app).jobDrag ?? null).toBeNull();
      const m = sent(app).length;
      move(app, { x: to.x + 9, y: to.y }); // число: сдвиг после отпускания
      expect(sent(app).length).toBe(m);
    }
    expect(app.log.filter(e => e.type === 'unhandled')).toEqual([]);
  }, 300_000);

  it('щелчок по дорожке — ничего; правая кнопка — замок: вид и Job.flag, запертый не берётся; выключить наместника и закрыть окно — вид снят', async () => {
    const app = await governor(mode);
    await openInfo(app);
    const k = on(app)[0]!, n = sent(app).length;
    await click(app, { x: JOB_WIN.x + 75, y: JOB_WIN.y + k * JOB_WIN.dy + GRAB }); // число: дорожка правее бегунка
    expect(sent(app).length).toBe(n);
    const f0 = row(frameOf(app), k), at = knob(app, k);
    await click(app, at, RIGHT);
    expect(sent(app, n)).toEqual([{ type: 'jobLock', tribe: 0, province: HOME, jobs: [k] }]);
    expect(job(app, k).flag).toBe(true);
    expect(rp(app).jobLock?.shown).toEqual([k]);
    expect(row(frameOf(app), k), 'запертый бегунок — Alfa').not.toEqual(f0);
    move(app, at); down(app, at); move(app, { x: at.x + 30, y: at.y }); up(app, { x: at.x + 30, y: at.y }); // число: сдвиг
    expect(sent(app).length).toBe(n + 1);
    // наместник выключен: вид замков снят (FUN_08084130), Job.flag — UnlockAll экономики
    await button(app, 'info-governor');
    expect(prov(app).governorOn).toBeFalsy();
    expect(rp(app).jobLock?.shown).toEqual([]);
    expect(job(app, k).flag).toBe(false);
    await button(app, 'info-governor');
    await click(app, at, RIGHT);
    expect(rp(app).jobLock?.shown).toEqual([k]);
    await button(app, 'info-ok');
    expect(rp(app).info).toBeNull();
    expect([rp(app).jobLock ?? null, rp(app).jobDrag ?? null]).toEqual([null, null]); // окно работ — локальный объект построителя
    // снова открыть: Job.flag живёт в провинции — ползунок показан запертым и не берётся (построитель 0x807c1a0…) ✅ p6-open
    await openInfo(app);
    expect(job(app, k).flag).toBe(true);
    expect(row(frameOf(app), k)).not.toEqual(f0);
    const m = sent(app).length;
    move(app, at); down(app, at); move(app, { x: at.x + 30, y: at.y }); up(app, { x: at.x + 30, y: at.y }); // число: сдвиг
    expect(sent(app).length).toBe(m);
    await click(app, at, RIGHT); // отпереть — как у только что запертого
    expect([job(app, k).flag, rp(app).jobLock?.shown]).toEqual([false, []]);
    expect(row(frameOf(app), k)).toEqual(f0);
  }, 300_000);

  it('Province Info поверх Transportation Panel (tradeInfo) — те же ползунки; под Storage Limit — не берутся', async () => {
    const app = await governor(mode);
    await openInfo(app);
    app.shell = { ...app.shell, realmPanels: { ...rp(app), info: null, tradeInfo: HOME } }; // путь через отряд — сценарий save02 против эталона
    expect(realmPanelStack(rp(app)).at(-1)!.panel).toBe(INFO_PANEL);
    const k = on(app)[1]!, at = knob(app, k), to = { x: at.x + 20, y: at.y }; // число: сдвиг
    move(app, at); down(app, at); move(app, to); up(app, to);
    near(job(app, k).value, weightAt(app, to.x), `работа ${k}`);
    await button(app, 'info-limit');
    expect(rp(app).tradeStorage).toBeTruthy();
    const n = sent(app).length, b = knob(app, k);
    move(app, b); down(app, b); move(app, { x: b.x - 15, y: b.y }); up(app, { x: b.x - 15, y: b.y }); // число: сдвиг
    expect(sent(app).length).toBe(n);
  }, 300_000);
});

describe.skipIf(!existsSync(HUMAN))('замечание 70: сохранение человека save02', () => {
  it.each([[0, { x: 237, y: 108 }], [10, { x: 593, y: 243 }]] as const)('провинция %i: все включённые ползунки ведутся', async (p, at) => {
    const app = await loaded(new Uint8Array(readFileSync(HUMAN)), 'web');
    await openInfo(app, at);
    expect(rp(app).info).toBe(p);
    for (const k of prov(app, p).jobs.filter(j => j.unk10).map(j => j.type)) {
      const a = knob(app, k, p), to = { x: a.x > JOB_WIN.x + 41 ? a.x - 25 : a.x + 25, y: a.y }; // число: сдвиг
      move(app, a); down(app, a); move(app, to); up(app, to);
      near(job(app, k, p).value, weightAt(app, to.x), `работа ${k}`);
    }
  }, 300_000);
});
