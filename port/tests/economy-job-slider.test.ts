// Этап 15, кусок В: ползунок работ наместника в Province Info (/play.html, economy=original).
//   Ввод — app/panels/input.ts jobSliderInput; геометрия — view/panels/province/info-windows.ts (cVOLittleDragBox::Process
//   0x8082b60, cVODragBox::Bound 0x82cf590 / GetXX 0x82cf720, cVOLittleSlider::Notify 0x80832a0, cVOJobWindow::Notify 0x8084370).
//   Нажатие на бегунке — ничего ✅ (e105-sliders, этап 105), ведение мышью → команда jobSlider в такте → веса работ изменились (SetJobKeepSum экономики),
//   сумма весов включённых работ сохранена; бегунок перерисован по состоянию.
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, type Command, type GameState, type Province } from '../src/core/index.ts';
import { R } from '../src/economy/index.ts';
import { AppSession } from '../src/app/session.ts';
import { INFO_HOTKEY } from '../src/app/panels.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import {
  BLD_PANEL, INFO_PANEL, JOB_FILES, JOB_WIN, jobKnobAt, jobKnobBound, jobKnobX, jobSliderPercent, jobSliderWeight, panelRegions,
} from '../src/view/panels/index.ts';
import { restSide } from './lib/side-rest.ts'; // этап 24: панель в покое (выезд — 12 кадров провинции)

const files = diskFiles();
const PROV = 25; // число: Halls of Freedom — провинция новой партии
const SUM = 10000; // число: сумма весов работ (cJobHandler, сотые доли процента) — governor-jobs.md
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
function click(app: AppSession, p: { x: number; y: number }) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button: 0 }); app.tick(0);
  app.input({ kind: 'up', ...p, button: 0 }); app.tick(0); restSide(app);
}
const key = (app: AppSession, code: number) => { app.input({ kind: 'key', code, qualifier: 0 }); app.tick(0); restSide(app); };
const prov = (st: GameState): Province => st.save.game.realm.provinces.items[PROV]!;
const commands = (app: AppSession) => app.log.filter((a): a is { type: 'command'; command: Command } => a.type === 'command').map(a => a.command);
const weights = (p: Province) => p.jobs.filter(j => j.unk10).map(j => [j.type, j.value]);

/** Новая партия → дворец → Governor (казна — правкой склада, как в economy-panels.test.ts) → Province Info → наместник включён. */
async function governed(): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  click(app, center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect));
  key(app, 0x48); // число: Enter — Ok заставки
  await app.settled(); app.tick(0);
  click(app, { x: 320, y: 282 }); // число: храм (дворец) новой партии — targets.json panels-new этапа 14
  const p = prov(app.game!.state);
  const store = p.buildings.find(b => b.stock[R.jewel] > 0) ?? p.buildings.find(b => b.type === BUILDING_TYPES.indexOf('Store1'))!;
  store.stock[R.jewel] += app.params.EGY_DB_GOVERNOR_ARA;
  click(app, center(panelRegions(BLD_PANEL, app.panelCtx()!).find(r => r.id === 'bld-governor')!.rect)); app.tick(0);
  key(app, INFO_HOTKEY);
  click(app, center(panelRegions(INFO_PANEL, app.panelCtx()!).find(r => r.id === 'info-governor')!.rect)); app.tick(0);
  expect(p.governorOn).toBeTruthy();
  return app;
}

describe('ползунок работ наместника (Province Info)', () => {
  it('геометрия: Bound, GetXX → проценты, вес ×100; положение бегунка по весу ↔ проценты', () => {
    const w = 12; // число: ширина бегунка для проверки формул (картинка gomboc.raw — в тесте ниже)
    expect(jobKnobBound(-5, w)).toBe(0);
    expect(jobKnobBound(500, w)).toBe(JOB_WIN.range - w);
    expect(jobSliderPercent(0, w)).toBe(0);
    expect(jobSliderPercent(JOB_WIN.range - w, w)).toBe(100);
    expect(jobSliderPercent(35, w)).toBe(Math.trunc(((Math.trunc((35 * 0xffff) / (JOB_WIN.range - w)) & 0xffff) * 100) / 0xffff)); // число: GetXX, Notify
    expect(jobSliderWeight(37)).toBe(3700);
    // положение по весу (FUN_08084180) и обратно (GetXX) — с усечением: на 0…2 процента меньше (оригинал: первое движение
    // взятого бегунка шлёт это значение)
    for (const v of [0, 2500, 3333, 5000, 10000]) {
      const back = jobSliderPercent(jobKnobX(v, w), w);
      expect(back).toBeLessThanOrEqual(Math.trunc(v / 100));
      expect(back).toBeGreaterThanOrEqual(Math.trunc(v / 100) - 2); // число: усечение двух делений
    }
  });

  it('нажатие и ведение → команда jobSlider в такте → веса изменились, сумма сохранена, бегунок по состоянию', async () => {
    const app = await governed();
    const p = prov(app.game!.state);
    const ctx = app.panelCtx()!, kw = ctx.res.image(JOB_FILES.knob).width, kh = ctx.res.image(JOB_FILES.knob).height;
    const enabled = p.jobs.filter(j => j.unk10 && !j.flag);
    expect(enabled.length).toBeGreaterThanOrEqual(2);
    const sum0 = enabled.reduce((a, j) => a + j.value, 0);
    expect(sum0).toBeLessThanOrEqual(SUM);
    const job = enabled[0]!, w0 = weights(p);
    const at = { x: JOB_WIN.x + jobKnobX(job.value, kw) + (kw >> 1), y: JOB_WIN.y + job.type * JOB_WIN.dy + (kh >> 1) };
    expect(jobKnobAt(ctx, at.x, at.y)?.job).toBe(job.type);
    const n0 = commands(app).length;
    // навести на бегунок; нажать, вести вправо на 30 пикс., отпустить — в одном такте
    app.input({ kind: 'move', ...at }); app.tick(0); // кадр: фокус кнопок — под курсором (не на кнопке наместника)
    app.input({ kind: 'down', ...at, button: 0 });
    const to = { x: at.x + 30, y: at.y }; // число: сдвиг мышью (своё — любой внутри дорожки)
    app.input({ kind: 'move', ...to });
    app.input({ kind: 'up', ...to, button: 0 });
    app.tick(0);
    const sent = commands(app).slice(n0).filter(c => c.type === 'jobSlider');
    expect(sent).toHaveLength(1);
    const want = jobSliderWeight(jobSliderPercent(jobKnobBound(jobKnobX(w0.find(([t]) => t === job.type)![1]!, kw) + 30, kw), kw));
    expect(sent[0]).toEqual({ type: 'jobSlider', tribe: 0, province: PROV, job: job.type, value: want });
    expect(app.log.filter(e => e.type === 'unhandled' && (e as { command: Command }).command.type === 'jobSlider')).toEqual([]);
    expect(weights(p)).not.toEqual(w0);
    expect(p.jobs.find(j => j.type === job.type)!.value).toBe(want);
    // сумма весов включённых незапертых — 10000 ± усечение пропорции (SetJobKeepSum: trunc(v·left/rest) по каждой)
    const sum1 = p.jobs.filter(j => j.unk10 && !j.flag).reduce((a, j) => a + j.value, 0);
    expect(sum1).toBeLessThanOrEqual(SUM);
    expect(SUM - sum1).toBeLessThan(enabled.length);
    // бегунок перерисован по состоянию: под новым положением — тот же ползунок
    const kx = jobKnobX(want, kw);
    expect(jobKnobAt(app.panelCtx()!, JOB_WIN.x + kx + 1, at.y)?.job).toBe(job.type);
    // отпущен: дальнейшее движение команд не шлёт
    const n1 = commands(app).length;
    app.input({ kind: 'move', x: to.x + 10, y: to.y }); app.tick(0);
    expect(commands(app).length).toBe(n1);
  });

  it('без наместника (выключен) бегунков нет — нажатие не шлёт команд', async () => {
    const app = await governed();
    click(app, center(panelRegions(INFO_PANEL, app.panelCtx()!).find(r => r.id === 'info-governor')!.rect)); app.tick(0);
    const p = prov(app.game!.state);
    expect(p.governorOn).toBeFalsy();
    const job = p.jobs.find(j => j.unk10)!;
    const n0 = commands(app).length;
    click(app, { x: JOB_WIN.x + 2, y: JOB_WIN.y + job.type * JOB_WIN.dy + 2 });
    expect(commands(app).slice(n0).filter(c => c.type === 'jobSlider')).toEqual([]);
  });
});
