// Этап 53, заход 2 (валидатор, V53-13): ввод посреди выезда боковой панели на широком кадре. Панель стоит у правого края кадра
// (640 + сдвиг выезда + dx, dx = W − 800), а не на месте классики: всё, что складывает сдвиг выезда и dx (регионы — wide-edges,
// `covered` в shell.ts, подсказка — hover-help.ts, курсор — cursors.ts), проверяется здесь по точкам:
// - точка над панелью (классика x ↔ широкий x + dx) — то же, что у классики: рамка не начинается, та же подсказка, тот же курсор;
// - точка карты между классическим местом панели и настоящим ([640 + сдвиг, 640 + сдвиг + dx)) — карта: рамка начинается
//   (та же точка мира), подсказка и курсор — как у той же точки при закрытой панели (окно карты начинается с x = 0 — та же
//   точка мира).
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { centerShift } from '../src/app/web-mode.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { regionsOf, shellInput, type ProvCam, type ShellHit } from '../src/app/shell.ts';
import { patrolCommandAt } from '../src/app/panels/patrol.ts';
import { soundListenerOf } from '../src/app/sound.ts';

const files = diskFiles();
const ENTER = 0x48, SPACE = 0x51, KEY_B = 0x0d; // число: eKeyCode
const DT = 16667; // число: кадр 60 Гц
const PANEL_X = 640; // число: место боковой панели оригинала (SIDE_AT.x)
const key = (a: AppSession, code: number) => { a.input({ kind: 'key', code, qualifier: 0 }); a.tick(0); };

/** Партия Prophecy, провинция 25, выделен герой 768 (у панели людей — кнопки), панель открыта и стоит; классика или веб W. */
async function session(w?: number): Promise<AppSession> {
  const app = await AppSession.open(files, {}, {}, undefined, undefined, { mode: w ? 'web' : 'classic' });
  if (w) app.resize(w);
  const r = app.lay.menu.buttons.find(b => b.id === 'single')!.rect, cx = centerShift(app.frameWidth());
  for (const kind of ['move', 'down', 'up'] as const) { app.input({ kind, x: r.x + 5 + cx, y: r.y + 5, button: 0 }); app.tick(0); } // число: внутрь кнопки
  key(app, ENTER); await app.settled(); app.tick(0);
  app.shell = { ...app.shell, prov: { ...app.shell.prov!, selectedMen: [768], selSlots: [768] } }; // число: герой провинции 25
  if (!app.shell.prov!.panel) key(app, SPACE);
  for (let i = 0; i < 60 && app.shell.prov?.slide; i++) app.tick(DT); // число: 1 с
  return app;
}

interface Probe { help: string | null | undefined; ptr: unknown; drag: { x: number; y: number } | null; orders: unknown[]; acts: string[] }
/** Камера cam, курсор в (x, y): подсказка и курсор; затем нажатие левой — начало рамки (точка мира или null). Оболочка — назад. */
function probe(a: AppSession, cam: ProvCam, x: number, y: number): Probe {
  const keep = a.shell;
  a.shell = { ...keep, prov: cam, pointer: { x, y }, mouseDown: false };
  a.input({ kind: 'move', x, y });
  const help = a.hoverHelp(), ptr = a.provPointerOf(a.shell);
  const n0 = a.log.length;
  a.input({ kind: 'down', x, y, button: 0 });
  const drag = a.shell.prov?.input?.drag ?? null, acts = a.log.slice(n0).map(e => JSON.stringify(e)); // действия нажатия (постройка, отказ)
  // правая кнопка: приказ выделенным (герой) — команды в «трубу» сессии (ядру — в начале кадра провинции)
  const pp = a as unknown as { pipe: unknown[] };
  a.shell = { ...keep, prov: cam, pointer: { x, y }, mouseDown: false }; pp.pipe = [];
  a.input({ kind: 'down', x, y, button: 2 }); // число: правая кнопка
  const orders = [...pp.pipe];
  pp.pipe = [];
  a.shell = keep;
  return { help: help === undefined ? undefined : help?.id ?? null, ptr, drag, orders, acts };
}

/** Только левое нажатие — чистым shellInput (без сессии: её состояние между точками не меняется): действия и начало рамки. */
function press(a: AppSession, cam: ProvCam, x: number, y: number): { acts: string[]; drag: { x: number; y: number } | null } {
  const hit = (a as unknown as { hit(): ShellHit }).hit();
  const r = shellInput({ ...a.shell, prov: cam, pointer: { x, y }, mouseDown: false }, { kind: 'down', x, y, button: 0 }, a.lay, a.frames, hit);
  return { acts: r.actions.map(e => JSON.stringify(e)), drag: r.state.prov?.input?.drag ?? null };
}

/** Та же камера с закрытой боковой панелью (и её ребёнок закрыт — как после выезда). */
const shut = (c: ProvCam): ProvCam => ({ ...c, panel: false, ...(c.panels ? { panels: { ...c.panels, side: { ...c.panels.side, open: false } } } : {}) });

const OFFS = [1, 20, 40, 80, 120, 159]; // число: сдвиги выезда внутри пути 0xa0
const ROWS = [60, 200, 330, 450, 540]; // число: строки окна карты и панели (полоса — до 30, низ — 576)

describe('W 1066 и 1422: ввод посреди выезда боковой панели — панель у правого края кадра', () => {
  for (const W of [1066, 1422]) { // число: W матрицы 1280×720 и 2560×1080
    it(`W ${W}: над панелью — как классика (+dx); карта между классическим и настоящим местом панели — карта`, async () => {
      const c = await session(), w = await session(W), dx = W - 800; // число: добавка ширины
      let panelPts = 0, mapPts = 0, panelDrag = 0;
      for (const off of OFFS) {
        const mid = (a: AppSession): ProvCam => ({ ...a.shell.prov!, panel: true, slide: { off, anim: true } });
        const closed = (a: AppSession): ProvCam => { const { slide: _s, ...rest } = a.shell.prov!; void _s; return shut(rest); };
        for (const y of ROWS) {
          // над панелью: классика x ↔ широкий x + dx
          for (let x = PANEL_X + off; x < 800; x += 3) { // число: шаг по столбцам
            const pc = probe(c, mid(c), x, y), pw = probe(w, mid(w), x + dx, y);
            expect(pw, `W ${W} сдвиг ${off} точка ${x}+dx,${y}`).toEqual(pc);
            panelPts++; if (!pc.drag) panelDrag++;
          }
          // карта правее классического места панели, левее настоящего: та же точка мира, что при закрытой панели
          for (let x = PANEL_X + off; x < PANEL_X + off + dx; x += 7) { // число: шаг по столбцам
            const pm = probe(w, mid(w), x, y), pz = probe(w, closed(w), x, y);
            expect(pm.drag, `W ${W} сдвиг ${off} карта ${x},${y}`).not.toBeNull();
            // приказ правой кнопкой — есть (повтор того же приказа сессия может не слать — сравниваются только остальные поля)
            expect(pm.orders.length, `W ${W} сдвиг ${off} приказ ${x},${y}`).toBeGreaterThan(0);
            expect({ ...pm, orders: null }, `W ${W} сдвиг ${off} карта ${x},${y}`).toEqual({ ...pz, orders: null });
            // патруль правой кнопкой: та же команда (та же клетка), что при закрытой панели
            const who = { tribe: 0, province: 25 }; // число: игрок, провинция 25
            if (y >= 30 && y < 576) expect(patrolCommandAt(mid(w), { x, y }, who), `патруль ${x},${y}`).toEqual(patrolCommandAt(closed(w), { x, y }, who)); // число: окно карты по y
            if (y >= 30 && y < 576) expect(patrolCommandAt(mid(w), { x, y }, who)).not.toBeNull(); // число: то же
            mapPts++;
          }
          // над панелью патруля нет (вне окна карты), как у классики
          expect(patrolCommandAt(mid(w), { x: PANEL_X + off + dx + 5, y }, { tribe: 0, province: 25 })).toBeNull(); // число: внутрь панели
        }
        // слушатель звука — окно карты посреди выезда: 640 + сдвиг + dx
        for (const a of [c, w]) {
          const l = soundListenerOf({ ...a.shell, prov: mid(a) })!;
          expect(l.w, `W ${W} сдвиг ${off}`).toBe(PANEL_X + off + (a === w ? dx : 0));
        }
      }
      expect(panelPts).toBeGreaterThan(500); // число: точек над панелью
      expect(panelDrag).toBeGreaterThan(panelPts / 2); // над панелью рамка не начинается (кроме строк выше/ниже панели)
      expect(mapPts).toBeGreaterThan(500); // число: точек карты
    }, 240_000);

    it(`W ${W} и классика: кадр посреди выезда — панель с содержимым (дети панели людей) сдвинута как целое`, async () => {
      for (const a of [await session(), await session(W)]) {
        const fw = a.frameWidth(), d = fw - 800; // число: добавка ширины (классика — 0)
        const open = { ...a.shell.prov! }; delete (open as { slide?: unknown }).slide;
        a.shell = { ...a.shell, prov: open };
        const f0 = a.render(), ref = new Uint16Array(f0.px);
        let rows = 0;
        for (const off of OFFS) {
          a.shell = { ...a.shell, prov: { ...open, panel: true, slide: { off, anim: true } } };
          const f = a.render();
          for (let y = 30; y < 530; y += 5) { // число: строки панели выше нижнего правого угла (он и нижняя полоса стоят на месте)
            const row = f.px.subarray(y * fw + PANEL_X + off + d, (y + 1) * fw), was = ref.subarray(y * fw + PANEL_X + d, y * fw + fw - off);
            expect([...row], `W ${fw} сдвиг ${off} строка ${y}`).toEqual([...was]);
            rows++;
          }
        }
        a.shell = { ...a.shell, prov: open };
        expect(rows).toBeGreaterThan(100); // число: строк
      }
    }, 120_000);

    it(`W ${W}: постройка «в руке» посреди выезда — щелчок по карте левее настоящей панели ставит, как при закрытой панели`, async () => {
      const w = await session(W), dx = W - 800; // число: добавка ширины
      key(w, KEY_B); for (let i = 0; i < 60 && w.shell.prov?.slide; i++) w.tick(DT); // число: панель построек; 1 с
      const hit = (w as unknown as { hit(): ShellHit }).hit();
      const b = regionsOf(w.shell, w.lay, hit).find(r => /^build-\d+$/.test(r.id))!;
      for (const kind of ['move', 'down', 'up'] as const) { w.input({ kind, x: b.rect.x + (b.rect.w >> 1), y: b.rect.y + (b.rect.h >> 1), button: 0 }); w.tick(0); }
      expect(w.shell.prov!.panels!.placing).not.toBeNull();
      w.input({ kind: 'move', x: 300, y: 300 }); w.tick(0); // число: курсор с кнопки на карту — фокус кнопки снят (кадр)
      expect(w.shell.buttons.focus ?? null).toBeNull();
      let builds = 0;
      for (const off of OFFS) {
        const mid: ProvCam = { ...w.shell.prov!, panel: true, slide: { off, anim: true } };
        const { slide: _s, ...rest } = w.shell.prov!; void _s;
        const closed = shut(rest);
        for (const y of ROWS) for (let x = PANEL_X + off; x < PANEL_X + off + dx; x += 11) { // число: шаг по столбцам
          const pm = press(w, mid, x, y), pz = press(w, closed, x, y);
          expect(pm.acts, `W ${W} сдвиг ${off} постройка ${x},${y}`).toEqual(pz.acts);
          expect(pm.drag, `W ${W} сдвиг ${off} постройка ${x},${y}`).toEqual(pz.drag);
          builds += pm.acts.filter(a => a.includes('"build"')).length;
        }
      }
      expect(builds).toBeGreaterThan(0); // хоть где-то место годно — постройка ставится
    }, 240_000);
  }
});
